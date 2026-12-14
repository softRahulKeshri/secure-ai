#!/usr/bin/env bash
# Puts AI Dome's secrets into Google Secret Manager. Run it yourself, from the repo root:
#   bash deploy/create-secrets.sh
# Nothing is printed or written to a file: Neon strings are typed at hidden prompts, the JWT
# secrets are generated here, and the Gemini key and Gmail app password are read from .env.
# Run it again to add a new version of a secret (for example after rotating a password).
set -euo pipefail

PROJECT="${PROJECT:-ai-dome-rk2026}"
REGION="asia-southeast1"
APP_ACCOUNT="ai-dome-run@${PROJECT}.iam.gserviceaccount.com"

# Create the secret if needed, add the value as a new version, let the app read it.
# The value goes in as a function argument: printf is a shell builtin, so it never shows in `ps`.
put_secret() {
  local name="$1" value="$2"
  [[ -n "$value" ]] || { echo "  ✗ $name: empty value, skipped" >&2; return 1; }
  if ! gcloud secrets describe "$name" --project "$PROJECT" >/dev/null 2>&1; then
    gcloud secrets create "$name" --project "$PROJECT" \
      --replication-policy=user-managed --locations="$REGION" >/dev/null
  fi
  printf '%s' "$value" | gcloud secrets versions add "$name" --project "$PROJECT" --data-file=- >/dev/null
  gcloud secrets add-iam-policy-binding "$name" --project "$PROJECT" \
    --member="serviceAccount:${APP_ACCOUNT}" --role=roles/secretmanager.secretAccessor >/dev/null
  echo "  ✓ $name"
}

# Neon gives postgresql://...; SQLAlchemy needs to be told to use psycopg 3
neon_url() {
  local label="$1" url
  read -r -s -p "Paste the Neon ${label} connection string (hidden, then Enter): " url; echo >&2
  url="$(printf '%s' "$url" | tr -d '[:space:]')"
  [[ "$url" == postgres*://* ]] || { echo "That doesn't look like a Postgres connection string." >&2; exit 1; }
  printf '%s' "${url/#postgres*:\/\//postgresql+psycopg://}"
}

from_env() {  # a value from .env, without quotes
  grep -E "^$1=" .env 2>/dev/null | head -1 | cut -d= -f2- | sed -E 's/^"(.*)"$/\1/'
}

echo "Project: $PROJECT, secrets stored in $REGION, readable by $APP_ACCOUNT"
echo

echo "Databases"
main_url="$(neon_url "MAIN (production)")"
staging_url="$(neon_url "STAGING")"
[[ "$main_url" != "$staging_url" ]] || { echo "Main and staging are the same string: copy each branch's own." >&2; exit 1; }
put_secret DATABASE_URL "$main_url" < /dev/null
put_secret DATABASE_URL_STAGING "$staging_url" < /dev/null

echo "Sign-in secrets (fresh random values, one per environment)"
put_secret JWT_SECRET "$(openssl rand -hex 32)" < /dev/null
put_secret JWT_SECRET_STAGING "$(openssl rand -hex 32)" < /dev/null

echo "Gemini key"
key="$(from_env GEMINI_API_KEY)"
if [[ -n "$key" ]]; then
  read -r -p "Use the GEMINI_API_KEY from .env? [Y/n] " answer
  if [[ "${answer:-Y}" =~ ^[Nn] ]]; then key=""; fi
fi
if [[ -z "$key" ]]; then read -r -s -p "Paste the Gemini API key (hidden, then Enter): " key; echo; fi
put_secret GEMINI_API_KEY "$(printf '%s' "$key" | tr -d '[:space:]')" < /dev/null

echo "Gmail app password"
pw="$(from_env SMTP_PASSWORD)"
if [[ -z "$pw" ]]; then read -r -s -p "Paste the Gmail app password (hidden, then Enter): " pw; echo; fi
put_secret SMTP_PASSWORD "$(printf '%s' "$pw" | tr -d '[:space:]')" < /dev/null

unset key pw main_url staging_url
echo
echo "Done. Check with: gcloud secrets list --project $PROJECT"
