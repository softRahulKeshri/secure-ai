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

## Deploy (Google Cloud Run, Singapore)

```bash
bash deploy/create-secrets.sh            # once, or to rotate a secret
bash deploy/deploy.sh build v3           # build the image in Cloud Build
bash deploy/deploy.sh deploy staging v3  # test here first
bash deploy/deploy.sh deploy prod v3
```
