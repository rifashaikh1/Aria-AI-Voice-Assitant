import asyncio
import io
from typing import Optional, Tuple

from groq import Groq

from app.config import get_settings


class STTError(Exception):
    """User-facing error raised when speech-to-text fails."""


def _mime_to_extension(mime: str) -> str:
    m = (mime or "").lower()
    if "wav" in m:
        return "wav"
    if "ogg" in m:
        return "ogg"
    if "mp4" in m or "m4a" in m:
        return "m4a"
    if "mp3" in m or "mpeg" in m:
        return "mp3"
    return "webm"


def _transcribe_sync(
    audio_bytes: bytes,
    mime: str,
    language_setting: str,
) -> Tuple[str, Optional[str]]:
    settings = get_settings()
    if not settings.groq_api_key:
        raise STTError(
            "GROQ_API_KEY is not configured on the server. Add it to backend/.env."
        )

    if not audio_bytes or len(audio_bytes) < 400:
        return "", None

    ext = _mime_to_extension(mime)
    audio_file = io.BytesIO(audio_bytes)
    audio_file.name = f"turn.{ext}"

    client = Groq(api_key=settings.groq_api_key)

    kwargs = {
        "file": (audio_file.name, audio_file.read()),
        "model": settings.groq_stt_model,
        "response_format": "verbose_json",
        "temperature": 0.0,
    }

    # Hints help Whisper pick the right script when user locks language
    if language_setting == "English":
        kwargs["language"] = "en"
    elif language_setting == "Hindi":
        kwargs["language"] = "hi"
    elif language_setting == "Hinglish":
        kwargs["prompt"] = (
            "Aura Skincare customer support call in Hinglish. "
            "Order IDs like ORD-101, ORD-102, ORD-103, ORD-104, ORD-105, ORD-106."
        )
    else:
        kwargs["prompt"] = (
            "Aura Skincare support in English, Hindi, or Hinglish. "
            "Order IDs like ORD-101, ORD-102, ORD-103, ORD-104, ORD-105, ORD-106."
        )

    try:
        result = client.audio.transcriptions.create(**kwargs)
        text = (getattr(result, "text", None) or "").strip()
        detected_lang = getattr(result, "language", None)
        return text, detected_lang
    except Exception as exc:
        raise STTError(f"Speech-to-text failed: {exc}") from exc


async def transcribe_audio(
    audio_bytes: bytes,
    mime: str = "audio/webm",
    language_setting: str = "Auto-detect",
) -> Tuple[str, Optional[str]]:
    """Run Groq Whisper transcription in a worker thread so the event loop stays responsive."""
    return await asyncio.to_thread(
        _transcribe_sync, audio_bytes, mime, language_setting
    )
