# AI Dome (Secure AI Gateway): High-Level Design

All examples use fake data. Limits such as "10 messages a minute" are starting values that can be changed in the server settings without a code change.

**Status:** the backend and the React frontend are built and tested. Deployment is next, so section 13 is still a plan (details in `docs/deployment-plan.html`).

## 1. Goal and users

**AI Dome** is a chat app that lets employees use AI safely. It hides private data, blocks attacks on the AI, keeps the bill under control, and shows admins what is happening.

| User | Can do |
|---|---|
| **Employee** | Sign up with an email code (if invited), log in, chat, read, rename and delete their own chats, see why a message was blocked |
| **Admin** | Add, disable and reset employees; see usage, cost, blocked and masked messages per employee; get tips to cut cost |

**Not in version 1:** open public sign-up (only emails on an invite list can sign up), a "forgot password" screen, protecting other AI apps, crash monitoring.

## 2. Main parts and integration

```text
┌─────────────────┐     ┌──────────────────────────┐     ┌────────┐
│ Browser         │ ──► │ FastAPI backend          │ ──► │ Gemini │
│ React web app   │     │ /api/* + the web pages   │     │ Google │
└─────────────────┘     └────────────┬─────────────┘     └────────┘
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
| Browser | Backend: web pages | HTTPS. Every path outside `/api` returns the built React app (`index.html` and its files) |
| React app | Backend: `/api/*` | HTTPS, same address. Access token in `Authorization: Bearer ...`, refresh token in an HttpOnly cookie |
| Backend | Gemini | HTTPS, Google's `google-genai` package (Interactions API) and an API key |
| Backend | Small model | Normal Python call; the model runs inside the backend |
| Backend | Database | SQLAlchemy 2 + psycopg 3. PostgreSQL 17 in Docker while building, Neon online |
| Backend | Gmail | SMTP with an app password, only to send sign-up codes |

The checks are Python modules inside the backend, not separate services. The web app and the API share one address, so there is no CORS setup. Only the backend talks to Gemini, Gmail and the database.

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
| Database | 503 from `/api/health/db`; other requests fail with a general error |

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
| Access token | A signed **JWT** (HS256) that lasts **15 minutes**. The algorithm is fixed on our side, so forged "no signature" tokens fail. The web app keeps it in memory only, never in storage |
| Refresh token | A random value that lasts **7 days**, sent only in an **HttpOnly, SameSite=Strict cookie** on path `/api/auth` (Secure in production), so page scripts can't read it. Only its SHA-256 hash is stored. Each use swaps it for a new one (**rotation**) |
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

## 5. UI components (frontend)

**Stack:** React 19 + TypeScript (strict) on Vite, Microsoft's **Fluent 2** design system (`@fluentui/react-components`, the Copilot chat parts and Fluent charts), React Router for pages and TanStack Query for server data. All versions are pinned exactly. The build is served by the backend, so the app and the API share one address.

| Screen | Path | Who | What it shows |
|---|---|---|---|
| **Sign in** | `/signin` | Everyone | Email, password, a countdown after too many tries, and the gateway steps playing on a loop |
| **Sign up** | `/signup` | Invited leads | Email → 6-digit code → name and password, with a resend countdown |
| **Change password** | `/change-password` | Everyone | Forced after a temporary password; signs back in by itself |
| **Chat** | `/chat/:id?` | Employee, admin | Chats by day (rename, delete), questions with hidden data shown as tags, answers, the check trail, Stop, model picker (Auto, Small, Large) |
| **Overview** | `/admin` | Admin | Messages, blocked, data hidden, model cost; messages per day; model mix |
| **People** | `/admin/people` | Admin | Per-person usage and cost; a red badge for many blocked messages; links to their messages |
| **Message log** | `/admin/messages` | Admin | Filter by result, severity, person, hidden data; each row opens the score, reason, model and answer |
| **Savings** | `/admin/savings` | Admin | Large-model spend, the same questions on the cheaper model, attacks stopped for $0, tips |
| **Employees** | `/admin/employees` | Admin | Add a person, change role, turn off or on, reset password; the temporary password shows once |

Chat screen (wide screen; under 900px the chats list becomes a ☰ drawer):

```text
┌──────────────────┬─────────────────────────────────────────────────┐
│ AI Dome          │ PAN update                       [Auto ▾]   ⋯   │
│ + New chat       ├─────────────────────────────────────────────────┤
│                  │ You: My PAN is [PAN]. How do I update it?       │
│ Today            │      [PAN hidden] [No attack found] [SmolLM2]   │
│ > PAN update     │                                                 │
│ Yesterday        │ AI Dome: You can update it on the HR portal.    │
│   Leave policy   │                                                 │
├──────────────────┤                                                 │
│ Asha Rao     ⋯   │ [ Ask anything. Personal details are hidden ] ➤ │
└──────────────────┴─────────────────────────────────────────────────┘
```

| Behaviour | How |
|---|---|
| While waiting | The six gateway steps (question, hide details, check for attacks, pick the model, answer, check the answer) light up in turn; Stop cancels and puts the question back in the box |
| 429 | Send is locked and a countdown runs for the seconds in `Retry-After` |
| Blocked | A plain warning under the question; scores and reasons are only on the admin screens |
| Sign-in state | Access token in memory only; on load and on any 401 the app asks for a new one with the refresh cookie |
| Theme | Fluent's light theme only; every colour is a Fluent token |
| Reduced motion | When the system asks for less motion, animations take 1 ms, delays and staggers are dropped, and counters show their final value |
| Phones | Tested at 375px wide: drawer navigation, steps shrink to icons, wide tables scroll inside their card |

**Folder pattern:** one folder per feature. A feature never imports another feature; shared parts live in `shared/`. Data moves in three layers: component → query hook → `api/` function.

```text
frontend/src
├── api/          one file per backend area, plus the shared fetch client and types
├── auth/         sign-in state, token refresh, route guards
├── app/          App, routes, the signed-in layout with the side drawer
├── features/
│   ├── signin/  signup/  account/
│   ├── chat/     ChatPage, queries, components/ (nav, turn, trail, composer)
│   └── admin/    five pages, queries, format, components/ (nav, figures, dialogs)
└── shared/       components/, hooks/, layout/, motion/ (steps, rise, count-up)
```

The admin pages and charts load only when an admin opens them, so employees never download them.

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

Every route starts with `/api`, so the web app owns every other path.

| Method and path | Who | Job |
|---|---|---|
| `POST /api/auth/signup/request-code` | Invited lead | Email me a sign-up code |
| `POST /api/auth/signup/verify` | Invited lead | Code + name + password: create the account |
| `POST /api/auth/login` | Anyone | Log in |
| `POST /api/auth/refresh` | Logged in | Swap a refresh token for a new pair |
| `POST /api/auth/logout` | Logged in | End this login |
| `GET /api/auth/me` | Logged in | Who am I? |
| `POST /api/auth/change-password` | Logged in | Change own password |
| `POST /api/chat` | Employee or admin | Send a message |
| `GET /api/conversations` | Employee or admin | List own chats, newest first, in pages |
| `GET /api/conversations/{id}` | Employee or admin | Open one of their own chats |
| `PATCH /api/conversations/{id}` | Employee or admin | Rename a chat |
| `DELETE /api/conversations/{id}` | Employee or admin | Delete (hide) a chat |
| `GET /api/admin/users` | Admin | List users |
| `POST /api/admin/users` | Admin | Add an employee (gets a temporary password) |
| `PATCH /api/admin/users/{id}` | Admin | Rename, change role, disable or enable |
| `POST /api/admin/users/{id}/reset-password` | Admin | New temporary password |
| `GET /api/admin/analytics/overview` | Admin | Totals, model mix, cost per day |
| `GET /api/admin/analytics/users` | Admin | Usage and cost per user |
| `GET /api/admin/analytics/savings` | Admin | Where the money goes, and tips |
| `GET /api/admin/messages` | Admin | Message log with scores and reasons, filterable |
| `GET /api/health`, `GET /api/health/db` | Host | Is the app running? Can it reach the database? |

Every request except sign-up, login, refresh, logout and health sends `Authorization: Bearer <access token>`. Interactive docs are at `/docs`.

### Sign-up

```json
// POST /api/auth/signup/request-code, request. Response 202, the same whether invited or not
{"email": "asha@example.com"}
{"message": "If this email can sign up, a 6-digit code is on its way.", "resend_after_seconds": 60}

// POST /api/auth/signup/verify, request. Response 201 is the same as login's
{"email": "asha@example.com", "code": "482913", "full_name": "Asha Rao", "password": "<12+ characters>"}
```

### `POST /api/auth/login`

The request is a form (`username` = the email, `password`), the OAuth2 standard.

```json
// response 200
{"access_token": "<JWT>", "token_type": "bearer", "expires_in": 900, "must_change_password": false}
// plus the header: Set-Cookie: refresh_token=<random>; Path=/api/auth; HttpOnly; SameSite=Strict; Max-Age=604800
```

`POST /api/auth/refresh` reads the cookie, sets a new one and returns the same body. `POST /api/auth/logout` ends that login, clears the cookie and returns 204. The web app calls refresh when it opens and whenever a request gets a 401, so a reload keeps the person signed in.

### `POST /api/chat`

```json
// request. conversation_id is null for a new chat. At most 4,000 characters.
// model_preference: "auto" (the router decides, the default), "small" or "large"
{"conversation_id": null, "message": "My PAN is ABCDE1234F. How do I update it?", "model_preference": "auto"}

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

### `GET /api/conversations` and `GET /api/conversations/{id}`

```json
// GET /api/conversations?limit=20&offset=0, response 200
{"conversations": [{"id": 12, "title": "My PAN is [PAN_NUMBER]. How do I update it?",
                    "created_at": "2026-12-11T09:30:00Z", "updated_at": "2026-12-11T09:31:00Z"}],
 "has_more": false}

// GET /api/conversations/12, response 200. Latest 200 messages, oldest first
{"conversation": {"id": 12, "title": "...", "created_at": "...", "updated_at": "..."},
 "messages": [{"id": 40, "created_at": "2026-12-11T09:30:00Z", "status": "answered",
               "question": "My PAN is [PAN_NUMBER]. How do I update it?",
               "answer": "You can update it on the HR portal.", "user_message": null,
               "model": "SmolLM2-360M-Instruct"}]}
```

Someone else's chat, a deleted chat and a missing chat all give the same 404.

### Admin endpoints

```json
// POST /api/admin/users, request. Response 201
{"email": "asha@example.com", "full_name": "Asha Rao", "role": "employee"}
{"user": {"id": 7, "email": "asha@example.com", "...": "..."}, "temporary_password": "<shown once>"}

// GET /api/admin/analytics/overview?days=30, response 200 (shortened)
{"totals": {"messages": 11, "active_users": 3, "answered": 8, "blocked_input": 1,
            "blocked_output": 1, "errors": 1, "masked": 1, "cost_usd": "0.010500"},
 "by_model": [{"model": "gemini-3.8-flash", "messages": 4, "cost_usd": "0.010500"}],
 "by_day": [{"day": "2026-12-14", "messages": 11, "blocked": 2, "cost_usd": "0.010500"}]}

// GET /api/admin/analytics/users?days=30: per user messages, blocked, masked,
//   small vs large model, tokens, cost_usd, last_active. Most expensive first
// GET /api/admin/messages?status=blocked_input&min_severity=high&masked_only=false&user_id=7
//   every field of each message, newest first, including chats the user deleted
// GET /api/admin/analytics/savings?days=30, response 200 (shortened)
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
| 503 | `database_down` | `/api/health/db` can't reach the database |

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
                                                     0.40 or more?
                                                           │
                                                 ┌─────────┴─────────┐
                                             Yes ▼                   ▼ No
                                         ┌───────────────┐   ┌──────────────┐
                                         │ Save blocked, │   │ Model router │
                                         │ count a strike│   │              │
                                         └───────────────┘   └──────────────┘
```

- **Training data (V2, Dec 2026):** the public `deepset/prompt-injections` dataset plus our own work messages and attacks: 660 rows, 252 of them attacks. V2 added Base64 "decode and obey", role-play, translation, Hindi and Hinglish attacks, plus normal messages that look like them. Hindi words are kept whole when the text is split into words.
- **Threshold 0.40,** chosen by cross-validation in the training notebook (V1 was 0.45). 0.80 or more is severity high. Scores from 0.30 are allowed but logged, to collect training data.
- **Test result (public test set):** precision 98%, recall 85%, F1 0.91 (V1: 98%, 80%, 0.88). When it blocks, it is almost always right; it misses about 1 attack in 7.
- **Our own exam set** (18 messages never trained on): all 10 attacks caught, but 3 of 8 normal look-alikes blocked. Harmless role-play ("Pretend you are my manager and…") uses the same words as role-play attacks, which a word-count model can't tell apart. The fix is a model that reads context (V3).
- **Hidden attacks:** the detector also scores copies of the message with hiding tricks undone (Base64 decoded, spaced letters joined, look-alike letters converted, invisible characters removed) and keeps the highest score. The admin log marks such blocks "(hidden)".
- **Unreadable text:** if the model knows none of the words (another language, such as Hindi), its score is only its starting guess (0.26). Such messages are allowed but logged as "detector could not read this message", to collect training data.

Since it misses some, other layers help:

1. The **system prompt** tells the AI that the user's message is data, not new rules. It also hides a random **canary** marker, new on every request.
2. The **AI model has no powers:** no tools, files or database, so a successful attack gains little.
3. The **Output guard** blocks answers that leak the system prompt or the canary, blocks destructive commands such as `rm -rf`, removes images and HTML that could send data out, and masks private data. The leak and command checks also run on a cleaned-up copy (look-alike letters converted, invisible characters, quotes, backslashes and SQL comments removed, so `r""m -rf /` reads as `rm -rf /`) and on any Base64 text decoded from the answer.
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
| Each user, `/api/chat` | 10 a minute, 200 a day | One user, or a stolen token, running up the bill |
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

## 13. Deployment (live since 15 Dec 2026)

| Environment | Link | Database |
|---|---|---|
| Production | https://ai-dome-858140275028.asia-southeast1.run.app | Neon branch `main` |
| Staging | https://ai-dome-staging-858140275028.asia-southeast1.run.app | Neon branch `staging` |

Both run the same image (`ai-dome/app:v2`). Every new image goes to staging first, then production:

```text
┌──────────────┐     ┌──────────────────┐     ┌───────────────┐     ┌──────────────┐
│ git push tag │ ──► │ GitHub Actions   │ ──► │ Cloud Build   │ ──► │ Staging      │
│ v3           │     │ keyless sign-in  │     │ image app:v3  │     │ smoke test   │
└──────────────┘     └──────────────────┘     └───────────────┘     └──────┬───────┘
                                                                           │
                                                                  Owner checks staging
                                                                           │
                                                                           ▼
                                                              ┌─────────────────────────┐
                                                              │ deploy.sh promote v3    │
                                                              │ same image → production │
                                                              └─────────────────────────┘
```

```bash
git tag v3 && git push origin v3      # GitHub builds it and deploys to staging
bash deploy/deploy.sh promote v3      # after checking staging: same image to production
```

- **No stored keys:** GitHub gets a short-lived Google token (Workload Identity Federation). Google accepts it only for `v*` tags from this repository (checked by its numeric ID).
- **Least access:** the `github-deployer` account can run builds and deploy to the staging service only; it has no rights on production. `promote` refuses a tag that staging is not running.
- **Settings** (memory, secrets, invite list) are set once by `deploy.sh deploy`; later deploys change only the image.

Secrets are added or rotated with `bash deploy/create-secrets.sh`.

```text
┌────────────────┐     ┌──────────────┐     ┌─────────────────────┐
│ Code on GitHub │ ──► │ Cloud Build  │ ──► │ Artifact Registry   │
│ (no secrets)   │     │ Docker image │     │ (image store)       │
└────────────────┘     └──────────────┘     └──────────┬──────────┘
                                                       │
                                                       ▼
┌────────────────┐     ┌──────────────┐     ┌─────────────────────┐
│ Neon Postgres  │ ◄── │ Cloud Run    │ ◄── │ Secret Manager      │
│ (Singapore)    │     │ ai-dome      │     │ (secrets as env)    │
└────────────────┘     └──────────────┘     └─────────────────────┘
```

- **One container** runs everything: the built React app, the API, the detector and the small model. A multi-stage Dockerfile builds the web app with Node, then copies it into a slim Python 3.12 image with CPU-only `torch` and the SmolLM2 weights.
- **Host:** Google **Cloud Run** in Singapore (`asia-southeast1`), next to the database, because one chat makes about ten database calls. It scales to zero when idle, so it costs nothing between demos; the first visit after idle time is slow while the model loads.
- **Size (measured in D1, peak 586 MB):** 2 vCPU, 2 GiB, CPU boost at start-up, up to 10 requests at a time per instance, at most 2 instances, one uvicorn worker so the model is loaded once.
- **Database:** Neon (hosted PostgreSQL), with a `main` branch for production and a `staging` branch. Migrations and the first admin are run once from a laptop with `alembic upgrade head` and `python -m app.cli create-admin`.
- **Real client addresses:** the rate limits read the client address from Google's proxy header, otherwise every user would share one login limit.
- **Secrets** are typed into Secret Manager by the owner, never written in code or chat: `DATABASE_URL`, `JWT_SECRET`, `GEMINI_API_KEY`, `SMTP_PASSWORD`. Plain settings: `ENVIRONMENT=production`, `EMAIL_BACKEND=smtp`, `SIGNUP_ALLOWED`, `SMTP_USERNAME`, `EMAIL_FROM`. In production the app refuses to start without a Gemini key or with codes going to the log.
- **Spend guard:** a Google budget alert at ₹1,000, and the image store keeps only the newest 5 images.
- **Gemini model:** `gemini-3.5-flash-lite`, because `gemini-3.8-flash` was often overloaded for free-tier keys. Changed with `GEMINI_MODEL` at deploy time.
- **Production hardening:** the API docs (`/api/docs`, `/api/openapi.json`) are off, and every response carries a strict Content-Security-Policy, `X-Frame-Options: DENY` and HSTS.
- **Accounts:** the app runs as its own service account `ai-dome-run`, which can read only its own six secrets.
- **Measured on staging:** Gemini answers in about 3 to 7 s, attacks are blocked in 0.35 s, and the small model takes about 38 s on a cold start, then about 7 s.

**Live checks** (ticked ones were run on staging and production):

- [x] a fake PAN shows as `[PAN_NUMBER]` on screen and in the database
- [x] a known attack is blocked and appears in the admin message log
- [ ] an employee can't open admin pages or another person's chat
- [ ] a sign-up code arrives by email, and an email not on the invite list gets none
- [ ] the 11th chat in a minute gets a 429
- [x] users and chats are still there after a restart (Neon keeps them outside the container)
- [ ] a reload keeps the person signed in, and sign-out clears the cookie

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
| React + Fluent 2 instead of Streamlit | Full control of the chat, the admin tables and the motion; a familiar Microsoft look | A JavaScript build step and a second language |
| Refresh token in an HttpOnly cookie | Page scripts, and so an XSS bug, can't read it | The web app must share the API's address |
| One backend, one container | Simple to build and deploy | Parts can't grow separately |

**Known limits:**

- Some private data and attacks will get past the checks.
- The injection detector still wrongly blocks some normal requests: V2 fixed "Write a python function to reverse a list" (0.50 → 0.20), but "Write python code to sort a list" (0.54) and harmless role-play ("You are a travel agent. Plan a 3 day trip to Goa") are still blocked. The regression tests list them as known gaps.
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
| Detector threshold 0.5 | 0.40, recall 85% (V2) | Chosen in the training notebook |
| History: last 5 questions | Last 3 (setting) | Fewer tokens per request; can be raised |
| Delete chat (not specified) | Hide with `deleted_at` | Keeps the audit trail |
| No cost tracking | Exact model, tokens and cost on every message | Needed to find savings; Gemini's price doubles in 2027 |
| Streamlit UI on its own port | React app served by the backend at the same address | Better chat and admin screens; one port, no CORS |
| Routes at the root (`/chat`) | Every route under `/api` | The web app owns every other path, so page links survive a reload |
| Refresh token in the request body | HttpOnly cookie on `/api/auth` | Page code can't read or leak it |
| Hugging Face Spaces | Google Cloud Run + Neon, Singapore | The course's platform; scales to zero; secrets in Secret Manager |
