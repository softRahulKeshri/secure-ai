#!/usr/bin/env bash
# Build and deploy AI Dome on Google Cloud Run. Run from the repo root.
#   bash deploy/deploy.sh build v1            build the image in Cloud Build (x86), tagged v1
#   bash deploy/deploy.sh deploy staging v1   run image v1 as ai-dome-staging (Neon staging branch)
#   bash deploy/deploy.sh deploy prod v1      run the same image as ai-dome (Neon main branch)
#   bash deploy/deploy.sh promote v3          send a tested staging image to production, image only
# Pushing a v* tag runs the build and the staging deploy in GitHub Actions (.github/workflows).
# Secrets come from Secret Manager (deploy/create-secrets.sh). The few plain settings are read
# from .env at deploy time, so no personal address is committed to the repo.
set -euo pipefail

PROJECT="${PROJECT:-ai-dome-rk2026}"
REGION="asia-southeast1"
IMAGE="${REGION}-docker.pkg.dev/${PROJECT}/ai-dome/app"
APP_ACCOUNT="ai-dome-run@${PROJECT}.iam.gserviceaccount.com"
GEMINI_MODEL="${GEMINI_MODEL:-gemini-3.5-flash-lite}"  # 3.8-flash was overloaded for free-tier keys

from_env() { grep -E "^$1=" .env 2>/dev/null | head -1 | cut -d= -f2- | sed -E 's/^"(.*)"$/\1/'; }

build() {
  local tag="$1"
  # Torch and the model weights make the first build slow; the default 10-minute limit is too short
  gcloud builds submit --project "$PROJECT" --region "$REGION" --tag "${IMAGE}:${tag}" --timeout=40m .
}

deploy() {
  local target="$1" tag="$2" service suffix
  case "$target" in
    staging) service="ai-dome-staging"; suffix="_STAGING" ;;
    prod)    service="ai-dome";         suffix="" ;;
    *) echo "target must be staging or prod" >&2; exit 1 ;;
  esac

  # Plain settings as a YAML file: SIGNUP_ALLOWED has commas, which --set-env-vars would split
  local env_file; env_file="$(mktemp)"; trap 'rm -f "$env_file"' RETURN
  cat > "$env_file" <<YAML
ENVIRONMENT: "production"
EMAIL_BACKEND: "smtp"
SMTP_USERNAME: "$(from_env SMTP_USERNAME)"
EMAIL_FROM: "$(from_env EMAIL_FROM)"
SIGNUP_ALLOWED: "${SIGNUP_ALLOWED:-$(from_env SIGNUP_ALLOWED)}"
GEMINI_MODEL: "${GEMINI_MODEL}"
YAML

  # 2 vCPU / 2 GiB: D1 measured a 586 MB peak. Zero idle instances: free when nobody uses it.
  # At most 2 instances caps the bill. 10 requests at a time per instance; 120 s per request.
  gcloud run deploy "$service" --project "$PROJECT" --region "$REGION" \
    --image "${IMAGE}:${tag}" \
    --service-account "$APP_ACCOUNT" \
    --allow-unauthenticated \
    --cpu 2 --memory 2Gi --cpu-boost \
    --concurrency 10 --min-instances 0 --max-instances 2 --timeout 120 \
    --env-vars-file "$env_file" \
    --set-secrets "DATABASE_URL=DATABASE_URL${suffix}:latest,JWT_SECRET=JWT_SECRET${suffix}:latest,GEMINI_API_KEY=GEMINI_API_KEY:latest,SMTP_PASSWORD=SMTP_PASSWORD:latest" \
    --labels "app=ai-dome,env=${target}"

  gcloud run services describe "$service" --project "$PROJECT" --region "$REGION" --format='value(status.url)'
}

# Production gets exactly the image staging runs; settings and secrets stay as they are
promote() {
  local tag="$1" on_staging
  on_staging="$(gcloud run services describe ai-dome-staging --project "$PROJECT" --region "$REGION" \
    --format='value(spec.template.spec.containers[0].image)')"
  if [[ "$on_staging" != "${IMAGE}:${tag}" ]]; then
    echo "Staging runs ${on_staging##*/}, not app:${tag}. Deploy and check ${tag} on staging first." >&2
    exit 1
  fi
  gcloud run deploy ai-dome --project "$PROJECT" --region "$REGION" --image "${IMAGE}:${tag}"
}

case "${1:-}" in
  build)  build "${2:?give a tag, e.g. v1}" ;;
  deploy) deploy "${2:?staging or prod}" "${3:?give a tag, e.g. v1}" ;;
  promote) promote "${2:?give a tag, e.g. v3}" ;;
  *) sed -n '2,9p' "$0"; exit 1 ;;
esac
