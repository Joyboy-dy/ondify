# The align service: places known lyrics on a track (faster-whisper on the processor).
# Built by CI (.github/workflows/release.yml), like the other images:
#   docker build -f deploy/align.Dockerfile --target align -t ondify-align .
# The Whisper model (about 500 MB) is fetched from Hugging Face on the first placing and kept in
# the volume mounted on /models.
FROM python:3.13-slim AS align
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 ALIGN_MODELS_DIR=/models
WORKDIR /app
COPY apps/align/requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY apps/align/main.py apps/align/matching.py ./
RUN useradd --system --uid 1001 align && mkdir /models && chown align /models
USER align
EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=5s --retries=3 \
  CMD ["python", "-c", "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/health')"]
CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8000"]
