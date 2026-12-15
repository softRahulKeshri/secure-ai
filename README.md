#  AI Dome - Secure AI Gateway

A security layer between users and AI models. It limits usage, hides private
data, blocks attacks, picks the right model and checks every answer.

**Live:** https://ai-dome-858140275028.asia-southeast1.run.app (invite-only sign-up)
**Design:** [docs/HLD.md](docs/HLD.md)

## Run locally

```bash
docker compose up -d db
python -m venv .venv && .venv/bin/pip install -r requirements.txt
cp .env.example .env   # then fill in the values
.venv/bin/alembic upgrade head
.venv/bin/python -m app.cli create-admin
.venv/bin/uvicorn app.main:app --reload            # API on :8000
cd frontend && npm ci && npm run dev               # web app on :5173
```

## Tests

```bash
.venv/bin/python -m unittest -v    # allow/block regression suite in tests/, no database needed
```

Cases the checks get wrong today are listed as known gaps (`BLOCK_GAPS`, `ALLOW_GAPS`). They show as
"expected failure"; once a fix makes one pass it shows as "unexpected success", so move it to the main list.

## Deploy (Google Cloud Run, Singapore)

```bash
git tag v3 && git push origin v3         # GitHub Actions builds it and deploys to staging
bash deploy/deploy.sh promote v3         # after checking staging: same image to production
```

First-time setup, or a change of settings: `bash deploy/create-secrets.sh`, then `bash deploy/deploy.sh deploy staging|prod <tag>`.
