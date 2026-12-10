"""Ondify align service: places known lyrics on a track. Internal only, called by the worker."""

from __future__ import annotations

import json
import os
import tempfile
import threading

from fastapi import FastAPI, Form, HTTPException, UploadFile
from faster_whisper import WhisperModel

from matching import Heard, align_lines, language_of, readable

MODEL = os.environ.get("ALIGN_MODEL", "small")
MODELS_DIR = os.environ.get("ALIGN_MODELS_DIR", "/models")

app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)
_model: WhisperModel | None = None
# One song at a time: the server's processor is shared with the rest of the app.
_lock = threading.Lock()


def model() -> WhisperModel:
    global _model
    if _model is None:
        _model = WhisperModel(MODEL, device="cpu", compute_type="int8", download_root=MODELS_DIR)
    return _model


@app.get("/health")
def health() -> dict[str, bool]:
    return {"ok": True}


@app.post("/align")
def align(audio: UploadFile, lines: str = Form(...)) -> dict[str, list[int]]:
    try:
        texts = json.loads(lines)
    except json.JSONDecodeError as error:
        raise HTTPException(400, "lines must be a JSON list of strings") from error
    if not isinstance(texts, list) or not texts or not all(isinstance(t, str) for t in texts):
        raise HTTPException(400, "lines must be a non-empty JSON list of strings")
    if not readable(texts):
        raise HTTPException(422, "these lyrics are in a script the matching cannot read")

    with tempfile.NamedTemporaryFile(suffix=".audio") as file, _lock:
        while chunk := audio.file.read(1024 * 1024):
            file.write(chunk)
        file.flush()
        segments, info = model().transcribe(
            file.name,
            language=language_of(texts),
            word_timestamps=True,
            vad_filter=True,
            condition_on_previous_text=False,
            # The known lyrics steer Whisper towards the right words; it only reads the end.
            initial_prompt=" ".join(texts)[-800:],
        )
        heard = [Heard(word.word, word.start) for segment in segments for word in segment.words or []]
    times, doubts = align_lines(texts, heard, info.duration)
    return {"times": times, "doubts": doubts}
