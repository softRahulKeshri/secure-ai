# AI Dome: one image with the web app, the API, the attack detector and the small model.
# Stage 1 builds the React app with Node; stage 2 is a slim Python image that serves everything.

# ---------- Stage 1: build the web app ----------
FROM node:24-slim AS web
WORKDIR /web
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY frontend/ ./
RUN npm run build

# ---------- Stage 2: the server ----------
FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1 \
    HF_HOME=/opt/hf

WORKDIR /app

# CPU-only torch first, from PyTorch's own index: the default wheel brings ~3 GB of GPU libraries
RUN pip install torch==2.15.0 --index-url https://download.pytorch.org/whl/cpu
COPY requirements.txt .
RUN pip install -r requirements.txt

# Bake the small model's weights into the image, so a cold start never downloads them
ARG SMALL_MODEL_ID=HuggingFaceTB/SmolLM2-360M-Instruct
RUN python -c "from huggingface_hub import snapshot_download; snapshot_download('${SMALL_MODEL_ID}', allow_patterns=['*.json', '*.safetensors', '*.txt', '*.model'])"
# From here on, never reach out to Hugging Face: use only what is in the image
ENV HF_HUB_OFFLINE=1 \
    TRANSFORMERS_OFFLINE=1

# App code, migrations and the trained attack detector
COPY app/ app/
COPY ml/ ml/
COPY migrations/ migrations/
COPY alembic.ini .
COPY --from=web /web/dist frontend/dist

# Run as a normal user, not root
RUN useradd --create-home --uid 10001 aidome && chown -R aidome /app
USER aidome

# Torch starts one thread per CPU it can see, which on Cloud Run is the whole host, not our 2 vCPUs.
# Too many threads fight over 2 CPUs: measured in D1, 2 threads answered in 12-17 s instead of 23 s.
# Keep this equal to the --cpu given to Cloud Run.
ENV OMP_NUM_THREADS=2

# This image runs behind Google's front end: read the caller's address from X-Forwarded-For.
ENV TRUST_PROXY=true

# Cloud Run sends traffic to $PORT (8080). One worker keeps one copy of the model in memory.
ENV PORT=8080
EXPOSE 8080
CMD ["sh", "-c", "exec uvicorn app.main:app --host 0.0.0.0 --port ${PORT} --workers 1"]
