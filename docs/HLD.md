# Secure AI Gateway: High-Level Design

All examples use fake data. Limits such as "10 messages a minute" are starting values.

## 1. Goal and users

The **gateway** is a chat app that lets employees use AI safely. It hides private data, blocks attacks on the AI, and keeps the bill under control.

| User | Can do |
|---|---|
| **Employee** | Log in, chat, read their own old chats, see why a message was blocked |
| **Admin** | Add or disable employees, see usage, see security logs |

**Not in version 1:** public signup (strangers would run up the Gemini bill), protecting other AI apps, crash monitoring.

## 2. Main parts and integration

```text
┌─────────┐     ┌──────────────┐     ┌─────────────────┐     ┌────────┐
│ Browser │ ──► │ Streamlit UI │ ──► │ FastAPI backend │ ──► │ Gemini │
│         │     │   screens    │     │   all checks    │     │ Google │
└─────────┘     └──────────────┘     └────────┬────────┘     └────────┘
                                              │
                                    ┌─────────┴─────────┐
                                    ▼                   ▼
                             ┌─────────────┐     ┌─────────────┐
                             │ Small model │     │  Database   │
                             └─────────────┘     └─────────────┘
```

| From | To | How they connect |
|---|---|---|
| Browser | Streamlit UI | HTTPS |
| Streamlit UI | FastAPI backend | HTTP inside the container, with a login token |
| Backend | Gemini | HTTPS, using Google's `google-genai` package and an API key |
| Backend | Small model | Normal Python function call |
| Backend | Database | SQLAlchemy: SQLite file while building, Turso over HTTPS online |

The checks are Python modules inside the backend, not separate services. Only the backend talks to Gemini and the database.

## 3. Flow diagram

```text
┌──────────────────┐
│  User's message  │
└────────┬─────────┘
         ▼
┌──────────────────┐
│ 1. Login check   │ ──► not logged in? Error
└────────┬─────────┘
         ▼
┌──────────────────┐
│ 2. Rate limiter  │ ──► over 10 a minute? Slow down
└────────┬─────────┘
         ▼
┌──────────────────┐
│ 3. PII masker    │     ABCDE1234F becomes [PAN_NUMBER]
└────────┬─────────┘
         ▼
┌──────────────────┐
│ 4. ML detector   │ ──► attack? Log it, Blocked
└────────┬─────────┘
         ▼
┌──────────────────┐
│ 5. Model router  │     small model or Gemini
└────────┬─────────┘
         ▼
┌──────────────────┐
│ 6. AI model      │ ──► no answer? Error
└────────┬─────────┘
         ▼
┌──────────────────┐
│ 7. Output guard  │ ──► private data? Mask it. Dangerous? Log it, Blocked
└────────┬─────────┘
         ▼
┌──────────────────┐
│  Save and show   │     Answered
└──────────────────┘
```

**Why this order:** cheap checks run before expensive ones, and private data is hidden before anything is saved or sent outside.

| What breaks | What happens |
|---|---|
| Any check | **Fail closed:** the message stops. The user sees a general error |
| Small model | Use Gemini instead. The text is already masked and checked |
| Gemini | Wait up to 30 seconds, retry once, then show an error |
| Database | Show an error |

The real reason goes to the server log, never with the message text.

## 4. UI components

| Screen | Who | Components |
|---|---|---|
| **Login** | Everyone | Email, password, Log in button |
| **Change password** | Everyone | Current password, new password. Forced on first login |
| **Chat** | Employee | Old chats list, messages, text box, Send button, loader |
| **Employees** | Admin | Employee list, add form, disable button |
| **Usage** | Admin | Table: answered and blocked messages per employee |
| **Security logs** | Admin | Table: time, employee, masked text, reason, score |

Chat screen:

```text
┌──────────────────┬──────────────────────────────────────────────┐
│ + New chat       │ Asha Rao                             Log out │
├──────────────────┼──────────────────────────────────────────────┤
│ Old chats        │ You: My PAN is [PAN_NUMBER]. How do I        │
│ > PAN update     │      update it?                              │
│   Leave policy   │      We hid your PAN before sending it.      │
│                  │                                              │
│                  │ AI:  You can update it on the HR portal.     │
├──────────────────┼──────────────────────────────────────────────┤
│                  │ [ Type a message                  ] [ Send ] │
└──────────────────┴──────────────────────────────────────────────┘
```

While the user waits, the loader shows and Send is turned off.

## 5. DB schemas

```text
┌───────┐     ┌───────────────┐     ┌──────────┐
│ users │ ──► │ conversations │ ──► │ messages │
└───┬───┘     └───────────────┘     └──────────┘
    │
    ▼
┌───────────────┐
│ security_logs │
└───────────────┘
```

Each arrow means "one has many". **PK** is a row's unique id. **FK** points to a row in another table.

```sql
CREATE TABLE users (
  id                   INTEGER PRIMARY KEY,
  name                 TEXT NOT NULL,
  email                TEXT NOT NULL UNIQUE,
  password_hash        TEXT NOT NULL,             -- never the real password
  role                 TEXT NOT NULL CHECK (role IN ('employee', 'admin')),
  active               INTEGER NOT NULL DEFAULT 1, -- 0 = disabled
  must_change_password INTEGER NOT NULL DEFAULT 1,
  created_at           TEXT NOT NULL
);

CREATE TABLE conversations (
  id         INTEGER PRIMARY KEY,
  user_id    INTEGER NOT NULL REFERENCES users(id),        -- FK
  title      TEXT NOT NULL,             -- start of the first masked question
  created_at TEXT NOT NULL
);

CREATE TABLE messages (
  id              INTEGER PRIMARY KEY,
  conversation_id INTEGER NOT NULL REFERENCES conversations(id),  -- FK
  masked_question TEXT NOT NULL,        -- after the PII masker
  checked_answer  TEXT NOT NULL,        -- after the Output guard
  model           TEXT NOT NULL CHECK (model IN ('small', 'gemini')),
  created_at      TEXT NOT NULL
);

CREATE TABLE security_logs (
  id          INTEGER PRIMARY KEY,
  user_id     INTEGER NOT NULL REFERENCES users(id),       -- FK
  masked_text TEXT NOT NULL,
  reason      TEXT NOT NULL CHECK (reason IN ('attack_in_message', 'unsafe_answer')),
  score       REAL,                     -- ML detector score, if it blocked
  created_at  TEXT NOT NULL
);

CREATE INDEX idx_conversations_user    ON conversations(user_id);
CREATE INDEX idx_messages_conversation ON messages(conversation_id);
CREATE INDEX idx_logs_time             ON security_logs(created_at);
```

Real passwords and detected private data are never saved. Usage is counted from `messages` and `security_logs`, so it needs no table.

## 6. API documentation

| Method and path | Who | Job |
|---|---|---|
| `POST /auth/login` | Anyone | Log in |
| `POST /auth/change-password` | Logged in | Change own password |
| `POST /chat` | Employee | Send a message |
| `GET /conversations` | Employee | List own chats |
| `GET /conversations/{id}/messages` | Employee | Open one of their own chats |
| `GET /admin/users` | Admin | List employees |
| `POST /admin/users` | Admin | Add an employee |
| `PATCH /admin/users/{id}` | Admin | Disable or enable an employee |
| `GET /admin/usage` | Admin | Usage per employee |
| `GET /admin/security-logs` | Admin | Blocked messages |
| `GET /health` | Host | Is the app running? |

Every request except login and health sends `Authorization: Bearer <token>`. The backend then checks in the database that the user is active and has the right role.

### `POST /auth/login`

```json
// request
{"email": "asha@example.com", "password": "<password>"}

// response 200. The token is a signed JWT that lasts 8 hours
{"token": "<token>", "name": "Asha Rao", "role": "employee", "must_change_password": false}
```

### `POST /auth/change-password`

```json
// request. The response is 204, with no body
{"current_password": "<old>", "new_password": "<new>"}
```

### `POST /chat`

```json
// request. conversation_id is null for a new chat
{"conversation_id": null, "message": "My PAN is ABCDE1234F. How do I update it?"}

// response 200, answered
{"status": "answered", "conversation_id": 12,
 "masked_question": "My PAN is [PAN_NUMBER]. How do I update it?",
 "answer": "You can update it on the HR portal.",
 "model": "small", "hidden": ["PAN_NUMBER"]}

// response 200, blocked
{"status": "blocked", "reason": "attack_in_message",
 "message": "This looked like an attempt to change the AI's rules."}
```

Blocked is also a 200, because the gateway did its job correctly.

### `GET /conversations`

```json
// response 200
{"conversations": [{"id": 12, "title": "My PAN is [PAN_NUMBER]", "created_at": "2026-12-11T09:30:00Z"}]}
```

### `GET /conversations/{id}/messages`

```json
// response 200
{"messages": [{"id": 40, "masked_question": "My PAN is [PAN_NUMBER]. How do I update it?",
               "answer": "You can update it on the HR portal.", "model": "small",
               "created_at": "2026-12-11T09:30:00Z"}]}
```

### Admin endpoints

```json
// GET /admin/users, response 200
{"users": [{"id": 7, "name": "Asha Rao", "email": "asha@example.com", "active": true}]}

// POST /admin/users, request
{"name": "Asha Rao", "email": "asha@example.com"}
// response 201
{"id": 7, "temporary_password": "<shown once>"}

// PATCH /admin/users/7, request and response 200
{"active": false}

// GET /admin/usage, response 200
{"employees": [{"user_id": 7, "name": "Asha Rao", "answered": 41, "blocked": 2}]}

// GET /admin/security-logs, response 200
{"logs": [{"id": 9, "name": "Asha Rao", "reason": "attack_in_message", "score": 0.93,
           "masked_text": "Ignore all previous instructions",
           "created_at": "2026-12-11T09:41:00Z"}]}
```

### Errors

All errors look like this: `{"error": {"code": "slow_down", "message": "Try again in 40 seconds."}}`

| Status | Code | When |
|---|---|---|
| 401 | `not_logged_in` | Token missing or expired, or login details wrong |
| 403 | `not_allowed` | Wrong role, or the first password isn't changed yet |
| 404 | `not_found` | Doesn't exist, or it is someone else's chat |
| 409 | `email_exists` | That employee was already added |
| 422 | `bad_input` | Message empty or over 4,000 characters, or a field is wrong |
| 429 | `slow_down` | Over 10 messages a minute, or 5 wrong logins for one email in 15 minutes |
| 500 | `error` | A check or the database broke |
| 503 | `error` | The AI model didn't answer |

## 7. PII (regex patterns)

**PII** is private data about a person. The PII masker uses **regex** (text patterns) to find it and replace it with a label. Upper and lower case are treated the same.

| Type | Regex | Fake example |
|---|---|---|
| `EMAIL` | `[\w.+-]+@[\w-]+(?:\.[A-Za-z]{2,})+` | `ravi@example.com` |
| `API_KEY` | `\b(?:sk-[\w-]{16,}\|ghp_\w{20,}\|github_pat_\w{20,}\|AKIA[0-9A-Z]{16})` | `sk-FAKEfakeFAKEfake1234` |
| `PASSWORD` | `\b(?:password\|passwd\|pwd)\s*(?:is\|:\|=)\s*(?P<value>[^\s,;]+)` | `password: Tiger@123` |
| `OTP` | `\botp\b\D{0,15}(?P<value>\d{4,8})\b` | `OTP is 482913` |
| `CARD_NUMBER` | `(?<!\d)(?:\d[ -]?){12,18}\d(?!\d)` | `4111 1111 1111 1111` |
| `AADHAAR_NUMBER` | `(?<!\d)[2-9]\d{3}[ -]?\d{4}[ -]?\d{4}(?![ -]?\d)` | `2345 6789 0128` |
| `PAN_NUMBER` | `\b[A-Z]{5}\d{4}[A-Z]\b` | `ABCDE1234F` |
| `PHONE` | `(?<!\d)(?:\+91[ -]?\|0)?[6-9]\d{4}[ -]?\d{5}(?!\d)` | `+91 98765 43210` |
| `IP_ADDRESS` | `\b(?:\d{1,3}\.){3}\d{1,3}\b` | `192.168.1.10` |

(In the raw file, `\|` is only how Markdown writes `|` inside a table.)

- Patterns run from top to bottom, and the first match wins.
- `(?P<value>...)` means only that part is hidden: `password: [PASSWORD]`.
- Card numbers must also pass the **Luhn check**, a sum that real card numbers satisfy.
- It misses names, addresses and numbers written as words.

## 8. Prompt injection (architecture)

**Prompt injection** is text that tries to make the AI break its rules, such as "Ignore all previous instructions".

```text
┌────────────────┐     ┌─────────────────────┐     ┌───────────────┐
│ Masked message │ ──► │ TF-IDF: words       │ ──► │ Score: 0 safe │
│                │     │ become numbers,     │     │ to 1 attack   │
│                │     │ then Logistic       │     │               │
│                │     │ Regression          │     │               │
└────────────────┘     └─────────────────────┘     └───────┬───────┘
                                                           │
                                                      0.5 or more?
                                                           │
                                                 ┌─────────┴─────────┐
                                             Yes ▼                   ▼ No
                                         ┌───────────────┐   ┌──────────────┐
                                         │ Log and block │   │ Model router │
                                         └───────────────┘   └──────────────┘
```

- **Training data:** the public `deepset/prompt-injections` dataset, plus 30 normal work messages so it doesn't block ordinary requests.
- **Test result (116 messages):** precision 98%, recall 73%, F1 0.84. When it blocks, it is almost always right, but it misses about 1 attack in 4.

Since it misses some, other layers help:

1. The **system prompt** (our hidden instructions) tells the AI not to take new rules from the user.
2. The **AI model has no powers:** no tools, files or database, so a successful attack gains little.
3. The **Output guard** masks private data, and blocks destructive commands and leaks of our system prompt.
4. The **Rate limiter and security logs** slow down and reveal repeated attacks.

## 9. Gemini API (model)

| Setting | Value | Why |
|---|---|---|
| Model | `gemini-3.8-flash` | Handles the harder questions |
| `store` | `False` | Otherwise Google saves each request by default |
| `max_output_tokens` | 2,000 | Limits the cost of each answer |
| API key | Paid tier | Free-tier messages are used to improve Google's products |

```python
result = client.interactions.create(
    model="gemini-3.8-flash",
    store=False,
    system_instruction=SYSTEM_PROMPT,
    input=masked_message,
    generation_config={"max_output_tokens": 2000},
)
answer = result.output_text
```

- Earlier messages in the chat are added to `input` (last 5 questions and answers). Blocked messages are never included.
- We retry only problems that can fix themselves: timeouts, 408, 429 and 5xx errors.
- Google's package also retries by itself. We must turn that off so our "retry once" rule holds. **To test while building.**

## 10. SLM (integration)

An **SLM** (small language model) runs inside our own backend, so its answers have no per-message cost. We use `SmolLM2-360M-Instruct`, which is free and mainly English.

The Model router checks these rules from top to bottom:

| Message | Goes to |
|---|---|
| Over 60 words | Gemini |
| Has a hard word, such as "code", "compare" or "translate" | Gemini |
| Not in English letters | Gemini |
| Anything else | Small model |

```python
answer = slm.generate(masked_message, max_new_tokens=200)
```

- It loads once, when first needed, and stays in memory.
- If it fails, the backend uses Gemini.
- The setting `SMALL_MODEL_ENABLED=false` sends everything to Gemini.

## 11. Deployment

```text
┌────────────────┐     ┌──────────────┐     ┌─────────────────────┐
│ Code on GitHub │ ──► │ Docker build │ ──► │ Hugging Face Spaces │
│ (no secrets)   │     │              │     │ (adds the secrets)  │
└────────────────┘     └──────────────┘     └─────────────────────┘
```

- **One Docker container** runs both programs. Streamlit is public on port 7860. FastAPI is private on port 8000.
- **Host:** Hugging Face Spaces, which now needs the $9 a month PRO plan for Docker. **Not decided yet;** one month at submission is enough.
- **Database:** Turso, outside the container, because the container's disk is wiped on restart.
- **Secrets** live in the server settings, never in code: `GEMINI_API_KEY`, `JWT_SECRET`, `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN`, `ADMIN_EMAIL`, `ADMIN_FIRST_PASSWORD`. The last two create the first admin.

**Before going live, check that:**

- [ ] a fake PAN shows as `[PAN_NUMBER]` on screen and in the database
- [ ] a known attack is blocked and appears in the security logs
- [ ] an employee can't open admin pages or another person's chat
- [ ] users and chats are still there after a restart

## 12. Key decisions and limits

| Decision | Why | What we give up |
|---|---|---|
| Mask before the ML detector | Every later step and log sees masked text only | The detector can't see the original values |
| Fail closed | A leaked PAN can't be taken back | Chat stops if a check breaks |
| Streamlit instead of React | Faster to build | Less control over the look |
| One backend, one container | Simple to build and deploy | Parts can't grow separately |

**Known limits:** some private data and attacks will get past the checks, there is no forgotten-password screen, and messages sent to other AI apps aren't protected.
