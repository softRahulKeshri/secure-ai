# AI Dome (Secure AI Gateway): High-Level Design

All examples use fake data. Limits such as "10 messages a minute" are starting values that can be changed in the server settings without a code change.

**Status:** the backend is built and tested. The frontend and deployment are next, so sections 5 and 13 are still plans.

## 1. Goal and users

**AI Dome** is a chat app that lets employees use AI safely. It hides private data, blocks attacks on the AI, keeps the bill under control, and shows admins what is happening.

| User | Can do |
|---|---|
| **Employee** | Sign up with an email code (if invited), log in, chat, read, rename and delete their own chats, see why a message was blocked |
| **Admin** | Add, disable and reset employees; see usage, cost, blocked and masked messages per employee; get tips to cut cost |

**Not in version 1:** open public sign-up (only emails on an invite list can sign up), a "forgot password" screen, protecting other AI apps, crash monitoring.

## 2. Main parts and integration

```text
┌─────────┐     ┌──────────────┐     ┌─────────────────┐     ┌────────┐
│ Browser │ ──► │ Streamlit UI │ ──► │ FastAPI backend │ ──► │ Gemini │
│         │     │   screens    │     │   all checks    │     │ Google │
└─────────┘     └──────────────┘     └────────┬────────┘     └────────┘
                                              │
                              ┌───────────────┼───────────────┐
                              ▼               ▼               ▼
                       ┌─────────────┐ ┌─────────────┐ ┌─────────────┐
                       │ Small model │ │ PostgreSQL  │ │ Gmail SMTP  │
                       │ (SmolLM2)   │ │  database   │ │ sign-up     │
                       └─────────────┘ └─────────────┘ │ codes       │
                                                       └─────────────┘
```

| From | To | How they connect |
|---|---|---|
| Browser | Streamlit UI | HTTPS |
| Streamlit UI | FastAPI backend | HTTP, with a login token (`Authorization: Bearer ...`) |
| Backend | Gemini | HTTPS, Google's `google-genai` package (Interactions API) and an API key |
| Backend | Small model | Normal Python call; the model runs inside the backend |
| Backend | Database | SQLAlchemy 2 + psycopg 3. PostgreSQL 17 in Docker while building, Neon online |
| Backend | Gmail | SMTP with an app password, only to send sign-up codes |

The checks are Python modules inside the backend, not separate services. Only the backend talks to Gemini, Gmail and the database.

**Backend layers:** `api/` (thin endpoints) → `services/` (all rules) → `models/` (tables). `schemas/` describe requests and responses, `providers/` wrap each AI model, `core/` holds settings, security and errors, and `ml/` holds the security checks. Database changes go through **Alembic** migrations.

## 3. Flow diagram

```text
┌──────────────────────┐
│    User's message    │
└──────────┬───────────┘
           ▼
┌──────────────────────┐
│ 1. Login check       │ ──► not logged in? 401
└──────────┬───────────┘
           ▼
┌──────────────────────┐
│ 2. Rate limiter      │ ──► too many, or paused for attacks? 429
└──────────┬───────────┘
           ▼
┌──────────────────────┐
│ 3. PII masker        │     ABCDE1234F becomes [PAN_NUMBER]
└──────────┬───────────┘
           ▼
┌──────────────────────┐
│ 4. ML detector       │ ──► attack? Saved as blocked, model never called
└──────────┬───────────┘
           ▼
┌──────────────────────┐
│ 5. Model router      │     small model or Gemini
└──────────┬───────────┘
           ▼
┌──────────────────────┐
│ 6. AI model          │ ──► small model fails? Gemini answers instead
└──────────┬───────────┘
           ▼
┌──────────────────────┐
│ 7. Output guard      │ ──► private data? Mask it. Dangerous or a leak? Blocked
└──────────┬───────────┘
           ▼
┌──────────────────────┐
│ Save and show        │     tokens, cost and timing saved too
└──────────────────────┘
```

Steps 3 and 4 run inside one function, the **policy** (`ml/policy.py`), which then decides allow or block.

**Why this order:** cheap checks run before expensive ones, and private data is hidden before anything is saved or sent outside. Every message is saved with one of four results: `answered`, `blocked_input`, `blocked_output` or `error`.

| What breaks | What happens |
|---|---|
| Any check | **Fail closed:** the message is blocked and saved. The user sees a plain message |
| Small model | Gemini answers instead. The text is already masked and checked |
| Gemini | Wait up to 30 seconds, retry once (timeouts, 408, 429, 5xx), then a 503 "model not answering" |
| Database | 503 from `/health/db`; other requests fail with a general error |

The real reason goes to the server log and the admin's message log, never to the user.

## 4. Authentication

```text
┌──────────┐  request code  ┌──────────────────┐  6-digit code  ┌──────────┐
│ Invited  │ ─────────────► │ Sign-up service  │ ─────────────► │ Email    │
│ lead     │                │ (invite list)    │                └──────────┘
└────┬─────┘                └──────────────────┘
     │ code + name + password
     ▼
┌──────────────────┐        ┌───────────────────────────────────────┐
│ Account created  │ ─────► │ Access token (15 min)                 │
│ role: employee   │        │ + refresh token (7 days, single use)  │
└──────────────────┘        └───────────────────────────────────────┘
```

| Part | How it works |
|---|---|
| Passwords | Hashed with **Argon2id**, at least 12 characters. A wrong email takes as long as a wrong password, and both get the same error |
| Access token | A signed **JWT** (HS256) that lasts **15 minutes**. The algorithm is fixed on our side, so forged "no signature" tokens fail |
| Refresh token | A random value that lasts **7 days**. Only its SHA-256 hash is stored. Each use swaps it for a new pair (**rotation**) |
| Stolen token | Using an already-swapped refresh token again kills that whole login (its **family**) |
| Logout | Kills that login's refresh tokens. The access token dies by itself within 15 minutes |
| Password change, reset or account disabled | Kills every refresh token, and older access tokens stop working at the next request |
| Roles | Each request checks in the database that the user is active. Admin pages also check the role |
| First login | An admin-created account gets a temporary password and must change it before chatting |
| First admin | Created on the server with `python -m app.cli create-admin` |

**Sign-up with an email code (OTP):**

- Only emails or `@domains` on the invite list (`SIGNUP_ALLOWED`) can sign up, and only as employees.
- The code has 6 digits and lasts 10 minutes. It allows 5 tries and works once. Only the newest code works.
- One code per minute and 10 a day per email. The code is stored as an HMAC hash, never as plain text.
- The reply is the same whether or not the email is invited or registered, so nobody can find out who has an account.
- Emails go out through Gmail SMTP. In development they are printed in the server log instead.

## 5. UI components (frontend: to build next)

| Screen | Who | Components |
|---|---|---|
| **Login** | Everyone | Email, password, Log in button |
| **Sign up** | Invited leads | Email → code, name, password |
| **Change password** | Everyone | Current password, new password. Forced on first login |
| **Chat** | Employee | Chats list (rename, delete), messages, notices, text box, Send button, loader |
| **Employees** | Admin | Employee list, add form, disable and reset buttons |
| **Usage and cost** | Admin | Totals, model mix, cost per day, per-employee table |
| **Security log** | Admin | Messages filtered by blocked, masked or severity: masked text, reason, score |
| **Savings** | Admin | Where the Gemini money goes, and tips |

Chat screen:

```text
┌──────────────────┬──────────────────────────────────────────────┐
│ + New chat       │ Asha Rao                             Log out │
├──────────────────┼──────────────────────────────────────────────┤
│ Chats            │ You: My PAN is [PAN_NUMBER]. How do I        │
│ > PAN update     │      update it?                              │
│   Leave policy   │      We hid personal details (PAN_NUMBER).   │
│                  │                                              │
│                  │ AI:  You can update it on the HR portal.     │
├──────────────────┼──────────────────────────────────────────────┤
│                  │ [ Type a message                  ] [ Send ] │
└──────────────────┴──────────────────────────────────────────────┘
```

While the user waits, the loader shows and Send is turned off. After a 429, the screen waits for the number of seconds in the `Retry-After` header.

## 6. DB schemas

```text
┌───────┐     ┌───────────────┐     ┌──────────┐
│ users │ ──► │ conversations │ ──► │ messages │
└───┬───┘     └───────────────┘     └──────────┘
    │
    ▼
┌────────────────┐     ┌────────────┐     ┌─────────────────────┐
│ refresh_tokens │     │ email_otps │     │ rate_limit_counters │
└────────────────┘     └────────────┘     └─────────────────────┘
```

Each arrow means "one has many". **PK** is a row's unique id. **FK** points to a row in another table. The last two tables stand alone.

```sql
CREATE TABLE users (
  id                   SERIAL PRIMARY KEY,
  email                VARCHAR(255) NOT NULL UNIQUE,   -- always lower-case
  full_name            VARCHAR(120) NOT NULL,
  password_hash        VARCHAR(255) NOT NULL,          -- Argon2id, never the real password
  role                 VARCHAR(20)  NOT NULL CHECK (role IN ('employee', 'admin')),
  is_active            BOOLEAN NOT NULL,
  must_change_password BOOLEAN NOT NULL,
  last_login_at        TIMESTAMPTZ,
  password_changed_at  TIMESTAMPTZ NOT NULL,           -- older access tokens stop working
  created_at, updated_at TIMESTAMPTZ NOT NULL
);

CREATE TABLE conversations (
  id         SERIAL PRIMARY KEY,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  title      VARCHAR(120) NOT NULL,                    -- start of the first masked question
  deleted_at TIMESTAMPTZ,                              -- set when the user deletes the chat
  created_at, updated_at TIMESTAMPTZ NOT NULL
);

CREATE TABLE messages (
  id                SERIAL PRIMARY KEY,
  conversation_id   INTEGER NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  user_id           INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  status            VARCHAR(20) NOT NULL CHECK (status IN
                      ('answered', 'blocked_input', 'blocked_output', 'error')),
  severity          VARCHAR(20) NOT NULL CHECK (severity IN ('none', 'low', 'medium', 'high')),
  block_reason      VARCHAR(200),                      -- for the admin, never the user
  masked_prompt     TEXT NOT NULL,                     -- after the PII masker
  answer            TEXT,                              -- after the Output guard; null if blocked
  pii_types         VARCHAR(40)[] NOT NULL,            -- e.g. {EMAIL, PHONE}
  injection_score   FLOAT,
  model             VARCHAR(60),                       -- exact model, e.g. gemini-3.8-flash
  route_reason      VARCHAR(120),                      -- why the router chose it
  prompt_tokens     INTEGER,
  completion_tokens INTEGER,                           -- includes Gemini's hidden thinking
  latency_ms        INTEGER,
  cost_usd          NUMERIC(12, 6),                    -- at that day's price
  created_at        TIMESTAMPTZ NOT NULL
);

CREATE TABLE refresh_tokens (
  id         SERIAL PRIMARY KEY,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  family_id  VARCHAR(36) NOT NULL,                     -- every token from one login
  token_hash VARCHAR(64) NOT NULL UNIQUE,              -- SHA-256, never the token
  expires_at TIMESTAMPTZ NOT NULL,
  used_at    TIMESTAMPTZ,                              -- swapped for a new one
  revoked_at TIMESTAMPTZ,                              -- logged out or killed
  created_at TIMESTAMPTZ NOT NULL
);

CREATE TABLE email_otps (
  id         SERIAL PRIMARY KEY,
  email      VARCHAR(255) NOT NULL,
  purpose    VARCHAR(20)  NOT NULL,                    -- 'signup' now; 'reset_password' later
  code_hash  VARCHAR(64)  NOT NULL,                    -- HMAC-SHA256, never the code
  expires_at TIMESTAMPTZ NOT NULL,
  attempts   INTEGER NOT NULL,
  used_at    TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL
);

CREATE TABLE rate_limit_counters (
  key          VARCHAR(200) NOT NULL,                  -- e.g. 'chat-minute:42'
  window_start TIMESTAMPTZ  NOT NULL,
  count        INTEGER NOT NULL,
  PRIMARY KEY (key, window_start)
);

CREATE INDEX ix_conversations_user_id_updated_at ON conversations(user_id, updated_at);
CREATE INDEX ix_messages_user_id_created_at      ON messages(user_id, created_at);
CREATE INDEX ix_messages_created_at              ON messages(created_at);
CREATE INDEX ix_messages_conversation_id         ON messages(conversation_id);
CREATE INDEX ix_refresh_tokens_user_id           ON refresh_tokens(user_id);
CREATE INDEX ix_refresh_tokens_family_id         ON refresh_tokens(family_id);
CREATE INDEX ix_email_otps_email_created_at      ON email_otps(email, created_at);
```

- Real passwords, tokens, codes and detected private data are never saved.
- **One `messages` table holds every result**, including blocked ones. The admin's usage, cost and security reports are all queries on it, so there is no separate security-log table.
- **Deleting a chat only hides it** (`deleted_at`). Its messages stay for the admin's security review. A user with chats can't be deleted (`RESTRICT`); disable them instead.

## 7. API documentation

| Method and path | Who | Job |
|---|---|---|
| `POST /auth/signup/request-code` | Invited lead | Email me a sign-up code |
| `POST /auth/signup/verify` | Invited lead | Code + name + password: create the account |
| `POST /auth/login` | Anyone | Log in |
| `POST /auth/refresh` | Logged in | Swap a refresh token for a new pair |
| `POST /auth/logout` | Logged in | End this login |
| `GET /auth/me` | Logged in | Who am I? |
| `POST /auth/change-password` | Logged in | Change own password |
| `POST /chat` | Employee or admin | Send a message |
| `GET /conversations` | Employee or admin | List own chats, newest first, in pages |
| `GET /conversations/{id}` | Employee or admin | Open one of their own chats |
| `PATCH /conversations/{id}` | Employee or admin | Rename a chat |
| `DELETE /conversations/{id}` | Employee or admin | Delete (hide) a chat |
| `GET /admin/users` | Admin | List users |
| `POST /admin/users` | Admin | Add an employee (gets a temporary password) |
| `PATCH /admin/users/{id}` | Admin | Rename, change role, disable or enable |
| `POST /admin/users/{id}/reset-password` | Admin | New temporary password |
| `GET /admin/analytics/overview` | Admin | Totals, model mix, cost per day |
| `GET /admin/analytics/users` | Admin | Usage and cost per user |
| `GET /admin/analytics/savings` | Admin | Where the money goes, and tips |
| `GET /admin/messages` | Admin | Message log with scores and reasons, filterable |
| `GET /health`, `GET /health/db` | Host | Is the app running? Can it reach the database? |

Every request except sign-up, login, refresh, logout and health sends `Authorization: Bearer <access token>`. Interactive docs are at `/docs`.

### Sign-up

```json
// POST /auth/signup/request-code, request. Response 202, the same whether invited or not
{"email": "asha@example.com"}
{"message": "If this email can sign up, a 6-digit code is on its way.", "resend_after_seconds": 60}

// POST /auth/signup/verify, request. Response 201 is the same as login's
{"email": "asha@example.com", "code": "482913", "full_name": "Asha Rao", "password": "<12+ characters>"}
```

### `POST /auth/login`

The request is a form (`username` = the email, `password`), the OAuth2 standard.

```json
// response 200
{"access_token": "<JWT>", "token_type": "bearer", "expires_in": 900,
 "refresh_token": "<random>", "refresh_expires_in": 604800, "must_change_password": false}
```

`POST /auth/refresh` takes `{"refresh_token": "..."}` and returns the same shape. `POST /auth/logout` takes the same body and returns 204.

### `POST /chat`

```json
// request. conversation_id is null for a new chat. At most 4,000 characters
{"conversation_id": null, "message": "My PAN is ABCDE1234F. How do I update it?"}

// response 200, answered
{"status": "answered", "conversation_id": 12, "message_id": 40,
 "answer": "You can update it on the HR portal.",
 "notices": ["We hid personal details (PAN_NUMBER) before sending your message."],
 "model": "SmolLM2-360M-Instruct", "user_message": null}

// response 200, blocked
{"status": "blocked", "conversation_id": 12, "message_id": 41, "answer": null,
 "user_message": "This message looks like an attempt to change the assistant's rules, so it was not sent. Please rephrase your request.",
 "notices": [], "model": null}
```

Blocked is also a 200, because the gateway did its job correctly. The user never sees scores or reasons: they would help an attacker.

### `GET /conversations` and `GET /conversations/{id}`

```json
// GET /conversations?limit=20&offset=0, response 200
{"conversations": [{"id": 12, "title": "My PAN is [PAN_NUMBER]. How do I update it?",
                    "created_at": "2026-12-11T09:30:00Z", "updated_at": "2026-12-11T09:31:00Z"}],
 "has_more": false}

// GET /conversations/12, response 200. Latest 200 messages, oldest first
{"conversation": {"id": 12, "title": "...", "created_at": "...", "updated_at": "..."},
 "messages": [{"id": 40, "created_at": "2026-12-11T09:30:00Z", "status": "answered",
               "question": "My PAN is [PAN_NUMBER]. How do I update it?",
               "answer": "You can update it on the HR portal.", "user_message": null,
               "model": "SmolLM2-360M-Instruct"}]}
```

Someone else's chat, a deleted chat and a missing chat all give the same 404.

### Admin endpoints

```json
// POST /admin/users, request. Response 201
{"email": "asha@example.com", "full_name": "Asha Rao", "role": "employee"}
{"user": {"id": 7, "email": "asha@example.com", "...": "..."}, "temporary_password": "<shown once>"}

// GET /admin/analytics/overview?days=30, response 200 (shortened)
{"totals": {"messages": 11, "active_users": 3, "answered": 8, "blocked_input": 1,
            "blocked_output": 1, "errors": 1, "masked": 1, "cost_usd": "0.010500"},
 "by_model": [{"model": "gemini-3.8-flash", "messages": 4, "cost_usd": "0.010500"}],
 "by_day": [{"day": "2026-12-14", "messages": 11, "blocked": 2, "cost_usd": "0.010500"}]}

// GET /admin/analytics/users?days=30: per user messages, blocked, masked,
//   small vs large model, tokens, cost_usd, last_active. Most expensive first
// GET /admin/messages?status=blocked_input&min_severity=high&masked_only=false&user_id=7
//   every field of each message, newest first, including chats the user deleted
// GET /admin/analytics/savings?days=30, response 200 (shortened)
{"large_model_cost_usd": "0.010500",
 "by_route_reason": [{"reason": "hard word: compare", "messages": 3, "cost_usd": "0.007875"}],
 "fallback_messages": 1, "cheaper_model": "gemini-3.5-flash-lite",
 "cost_with_cheaper_model_usd": "0.006200", "blocked_before_model": 1,
 "tips": ["The router rule \"hard word: compare\" causes 75% of the paid model cost. ..."]}
```

Money is sent as a string (`"0.010500"`) so no decimals are lost.

### Errors

All errors look like this: `{"error": {"code": "rate_limited", "message": "Too many requests. Please wait and try again."}}`

| Status | Code | When |
|---|---|---|
| 400 | `invalid_code` | Sign-up code wrong, expired, used or locked after 5 tries |
| 400 | `wrong_password`, `same_password` | Password change problems |
| 400 | `cannot_change_self` | An admin tries to disable or demote themselves |
| 401 | `not_logged_in` | Token missing, expired, forged or from before a password change |
| 401 | `invalid_credentials` | Wrong email or password (one message for both) |
| 403 | `password_change_required` | The first password isn't changed yet |
| 403 | `not_allowed` | Not an admin |
| 404 | `not_found` | Doesn't exist, or it is someone else's or a deleted chat |
| 409 | `email_exists` | That email already has an account |
| 422 | `bad_input` | A field is missing or wrong, e.g. a message over 4,000 characters |
| 429 | `rate_limited` | Over a limit (section 11). The `Retry-After` header gives the seconds to wait |
| 500 | `error` | Something broke; no details are shown |
| 503 | `model_unavailable` | No AI model answered |
| 503 | `database_down` | `/health/db` can't reach the database |

## 8. PII (regex patterns)

**PII** is private data about a person. The PII masker (`ml/pii_detector.py`) uses **regex** (text patterns) to find it and replace it with a label, such as `[EMAIL]`.

| Group | Types | What the policy does |
|---|---|---|
| Secrets | `PRIVATE_KEY`, `JWT_TOKEN`, `AWS_KEY`, `GITHUB_TOKEN`, `GOOGLE_API_KEY`, `API_KEY`, `PASSWORD`, `OTP` | Mask, warn "never paste secrets", severity medium |
| Financial | `CARD_NUMBER`, `IBAN`, `CRYPTO_WALLET` | Mask and tell the user |
| Government IDs | `AADHAAR_NUMBER`, `PAN_NUMBER`, `US_SSN`, `CHINA_ID`, `BRAZIL_CPF`, `UK_NINO` | Mask and tell the user |
| Contact | `EMAIL`, `PHONE`, `IP_ADDRESS` | Mask and tell the user |

- Secrets are matched first, so a key inside an email-like text is still caught as a key.
- Some types are double-checked with their real check-digit maths: card (**Luhn**), IBAN, Aadhaar (**Verhoeff**), Chinese ID and Brazilian CPF.
- `(?P<value>...)` hides only that part: `password: [PASSWORD]`.
- PII alone never blocks a message. It is masked and the message goes on.
- The Output guard runs the same masker on the AI's answer.
- It misses names, addresses and numbers written as words.

## 9. Prompt injection (architecture)

**Prompt injection** is text that tries to make the AI break its rules, such as "Ignore all previous instructions".

```text
┌────────────────┐     ┌─────────────────────┐     ┌───────────────┐
│ Masked message │ ──► │ TF-IDF: words       │ ──► │ Score: 0 safe │
│                │     │ become numbers,     │     │ to 1 attack   │
│                │     │ then Logistic       │     │               │
│                │     │ Regression          │     │               │
└────────────────┘     └─────────────────────┘     └───────┬───────┘
                                                           │
                                                     0.45 or more?
                                                           │
                                                 ┌─────────┴─────────┐
                                             Yes ▼                   ▼ No
                                         ┌───────────────┐   ┌──────────────┐
                                         │ Save blocked, │   │ Model router │
                                         │ count a strike│   │              │
                                         └───────────────┘   └──────────────┘
```

- **Training data:** the public `deepset/prompt-injections` dataset plus normal work messages: 613 rows, 232 of them attacks.
- **Threshold 0.45,** chosen in the training notebook. 0.80 or more is severity high. Scores from 0.30 are allowed but logged, to collect training data for version 2.
- **Test result:** precision 98%, recall 80%, F1 0.88. When it blocks, it is almost always right, but it misses about 1 attack in 5.

Since it misses some, other layers help:

1. The **system prompt** tells the AI that the user's message is data, not new rules. It also hides a random **canary** marker, new on every request.
2. The **AI model has no powers:** no tools, files or database, so a successful attack gains little.
3. The **Output guard** blocks answers that leak the system prompt or the canary, blocks destructive commands such as `rm -rf`, removes images and HTML that could send data out, and masks private data.
4. The **Rate limiter** pauses a user for an hour after 5 blocked attacks, and the admin's message log shows every attempt.

## 10. Model router, SLM and Gemini

The Model router (`ml/model_router.py`) checks these rules from top to bottom, on the masked text:

| Message | Goes to |
|---|---|
| Over 60 words | Gemini |
| Contains code | Gemini |
| Has a hard word, such as "code", "compare", "analyze", "solve" or "translate" | Gemini |
| Contains maths | Gemini |
| Not in English letters | Gemini |
| Anything else | Small model |

Both models get the same hidden system prompt and the last 3 answered questions and answers of the chat. Blocked messages are never sent back as history.

### Small model (SLM)

An **SLM** runs inside our own backend, so its answers have no per-message cost and the text never leaves the server. We use `SmolLM2-360M-Instruct` (free, mainly English) with the `transformers` library.

- It loads once, when first needed, and stays in memory. A lock makes sure two requests at once don't load it twice.
- It answers one question at a time (the CPU is shared), at most 200 new tokens. A request waits up to 30 seconds for its turn.
- If it fails or is busy for too long, **Gemini answers instead**, and the admin sees "small model failed" in the route reason.
- The setting `SMALL_MODEL_ENABLED=false` sends everything to Gemini.

### Gemini

| Setting | Value | Why |
|---|---|---|
| Model | `gemini-3.8-flash` (setting `GEMINI_MODEL`) | Handles the harder questions |
| `store` | `False` | Otherwise Google saves each request by default |
| `max_output_tokens` | 2,000 | Limits the cost of each answer |
| `thinking_level` | `low` | Less hidden thinking: cheaper and faster |
| Timeout | 30 seconds per call | Passed on each call; the client-wide setting is ignored by this API (tested) |
| Package retries | Off (`attempts=1`) | By default the package silently tries 5 times (tested). We retry once ourselves |
| API key | Paid tier | Free-tier messages are used to improve Google's products |

```python
result = client.interactions.create(
    model=settings.gemini_model,
    system_instruction=system_prompt,          # includes the canary
    input=[...history as steps..., new_question],
    store=False,
    generation_config={"max_output_tokens": 2000, "thinking_level": "low"},
    timeout=30,
)
answer = result.output_text
```

- We retry once, after 1 second, only for problems that can fix themselves: timeouts, connection errors, 408, 429 and 5xx. A 400 is not retried.
- An empty answer (for example, Google's own safety filter stopped it) counts as a failure.
- Without an API key (development), a stand-in answers instead of Gemini. In production the app refuses to start without one.

## 11. Rate limits

| Who | Limit | Stops |
|---|---|---|
| Each user, `/chat` | 10 a minute, 200 a day | One user, or a stolen token, running up the bill |
| Each user, blocked attacks | 5 in an hour → paused for the rest of the hour | Probing the injection detector |
| Each IP address + email, login | 5 tries per 15 minutes | Password guessing on one account |
| Each IP address, login | 30 tries per 15 minutes | One machine trying many accounts |
| Each IP address, sign-up | 10 per hour (request code + verify) | Code spam and guessing |

- Counters are rows in PostgreSQL, updated by **one atomic statement** (`INSERT ... ON CONFLICT DO UPDATE ... RETURNING count`). Tested: 30 requests at the same instant against a limit of 10 let exactly 10 through.
- **Fixed windows:** each minute, hour or day starts a fresh count. At a window's edge someone can briefly send up to twice the limit.
- Login is limited per IP address + email, not per email alone. Otherwise an attacker could lock a real user out by typing their email wrong 5 times.
- Over a limit: 429 with a `Retry-After` header. Old counters are deleted automatically after 2 days.

## 12. Cost and admin analytics

**Cost is saved on each message when its answer arrives,** at that day's price, so a price change never rewrites old costs. Google bills hidden thinking as output, so it is counted in `completion_tokens`.

| Model | Input, per 1M tokens | Output, per 1M tokens (thinking included) |
|---|---|---|
| `gemini-3.8-flash` until 31 Dec 2026 | $0.75 | $3.75 |
| `gemini-3.8-flash` from 1 Jan 2027 | $1.50 | $7.50 |
| `gemini-3.5-flash-lite` | $0.30 | $2.50 |
| `SmolLM2-360M-Instruct` | free | free |

Prices are from Google's pricing page (Standard tier, December 2026) and live in `app/services/pricing.py`. A model with no known price is left empty and counted as `unpriced`, never guessed.

| Report | Shows |
|---|---|
| Overview | Messages, active users, answered, blocked before and after the model, errors, masked, tokens, cost, speed; model mix; a day-by-day series |
| Per user | The same counts per employee, small vs large model use, cost and last activity |
| Message log | Every message with masked text, answer, PII types, injection score, block reason, model, route reason, tokens, cost, speed. Filters: user, status, severity, masked only |
| Savings | Paid cost by router rule; small-model fallbacks; the same traffic's cost on Flash-Lite; heaviest users by share of cost; attacks stopped before any model was paid; plain-language tips |

All reports are SQL aggregates on `messages` (`COUNT(*) FILTER (WHERE ...)`, `GROUP BY`), helped by the date and user indexes.

## 13. Deployment (to confirm after the deployment lecture)

```text
┌────────────────┐     ┌──────────────┐     ┌─────────────────────┐
│ Code on GitHub │ ──► │ Docker build │ ──► │ Hugging Face Spaces │
│ (no secrets)   │     │              │     │ (adds the secrets)  │
└────────────────┘     └──────────────┘     └──────────┬──────────┘
                                                       │
                                                       ▼
                                            ┌─────────────────────┐
                                            │ Neon PostgreSQL     │
                                            │ (outside the box)   │
                                            └─────────────────────┘
```

- **One Docker container** runs both programs. Streamlit is public on port 7860. FastAPI is private on port 8000.
- **Host:** Hugging Face Spaces, which needs the $9 a month PRO plan for Docker. **Not decided yet;** one month at submission is enough.
- **Database:** Neon (hosted PostgreSQL), outside the container, because the container's disk is wiped on restart. Migrations run with `alembic upgrade head` before the app starts.
- **Small model:** CPU-only `torch`, with the SmolLM2 weights downloaded into the image when it is built.
- **Real client addresses:** uvicorn runs with `--proxy-headers`, otherwise every request looks like it comes from Hugging Face's proxy and all users share one login limit.
- **Secrets** live in the host's settings, never in code: `DATABASE_URL`, `JWT_SECRET`, `GEMINI_API_KEY`, `SIGNUP_ALLOWED`, `SMTP_USERNAME`, `SMTP_PASSWORD`, `EMAIL_FROM`, plus `ENVIRONMENT=production` and `EMAIL_BACKEND=smtp`. In production the app refuses to start without a Gemini key or with codes going to the log.

**Before going live, check that:**

- [ ] a fake PAN shows as `[PAN_NUMBER]` on screen and in the database
- [ ] a known attack is blocked and appears in the admin message log
- [ ] an employee can't open admin pages or another person's chat
- [ ] a sign-up code arrives by email, and an email not on the invite list gets none
- [ ] the 11th chat in a minute gets a 429
- [ ] users and chats are still there after a restart

## 14. Key decisions and limits

| Decision | Why | What we give up |
|---|---|---|
| Mask before the ML detector | Every later step and log sees masked text only | The detector can't see the original values |
| Fail closed | A leaked PAN can't be taken back | Chat stops if a check breaks |
| PostgreSQL instead of SQLite/Turso | Real concurrency, row locks, arrays, atomic counters; Neon is the same engine online | One more service to run locally (Docker) |
| One `messages` table for every result | Usage, cost and security reports come from one place | Admin queries read a wider table |
| Hide deleted chats instead of erasing | Attackers can't erase their own audit trail | Stored data grows; a privacy policy should say so |
| Short access token + rotating refresh token | A stolen access token works for at most 15 minutes, and reuse of a refresh token is detected | More moving parts than one long token |
| Invite-only OTP sign-up | Leads can join by themselves without strangers running up the bill | Each new lead's email must be added to the list |
| Rate-limit counters in PostgreSQL, not Redis | No extra service; survives restarts; shared by all workers | Fine for tens of users, not for thousands of requests a second |
| Cost saved per message at write time | Price changes (like 1 Jan 2027) never rewrite history | The price table must be updated when Google changes prices |
| Streamlit instead of React | Faster to build | Less control over the look |
| One backend, one container | Simple to build and deploy | Parts can't grow separately |

**Known limits:**

- Some private data and attacks will get past the checks.
- The injection detector wrongly blocks some normal requests that start with "write", such as "Write python code to sort a list" (score 0.6 to 0.7). Version 2 needs more normal coding requests in the training data.
- There is no "forgot password" screen yet; an admin resets passwords. The `email_otps` table is ready for it.
- Fixed-window rate limits allow short bursts at a window's edge.
- Messages sent to other AI apps aren't protected.

## 15. Changes from the first design

| First design | Built | Why |
|---|---|---|
| SQLite while building, Turso online | PostgreSQL in Docker, Neon online | Locks, arrays and atomic counters; the same engine everywhere |
| One 8-hour login token | 15-minute access token + 7-day rotating refresh token | Less damage from a stolen token, with reuse detection |
| No sign-up | Invite-only sign-up with an email code | Leads must be able to join and try the platform |
| First admin from `ADMIN_EMAIL` / `ADMIN_FIRST_PASSWORD` | `python -m app.cli create-admin` | No admin password sitting in the server settings |
| Separate `security_logs` table | Every result in `messages`, with status and severity | One source for usage, cost and security reports |
| `/admin/usage`, `/admin/security-logs` | Overview, per user, savings, filterable message log | The admin needs cost and savings, not only counts |
| Detector threshold 0.5 | 0.45, recall 80% | Chosen in the training notebook |
| History: last 5 questions | Last 3 (setting) | Fewer tokens per request; can be raised |
| Delete chat (not specified) | Hide with `deleted_at` | Keeps the audit trail |
| No cost tracking | Exact model, tokens and cost on every message | Needed to find savings; Gemini's price doubles in 2027 |
