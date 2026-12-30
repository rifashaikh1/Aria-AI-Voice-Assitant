from typing import AsyncIterator

import edge_tts

from app.config import AVAILABLE_VOICES


class TTSError(Exception):
    """User-facing error raised when text-to-speech fails."""


VALID_VOICE_IDS = {v["id"] for v in AVAILABLE_VOICES}
DEFAULT_VOICE_ID = AVAILABLE_VOICES[0]["id"]


def speed_to_rate(speed: float) -> str:
    """Convert numeric speed (0.7..1.3) to edge-tts rate string ('-30%'..'+30%')."""
    clamped = max(0.7, min(1.3, float(speed)))
    pct = round((clamped - 1.0) * 100)
    return f"+{pct}%" if pct >= 0 else f"{pct}%"


def resolve_voice(voice_id: str) -> str:
    return voice_id if voice_id in VALID_VOICE_IDS else DEFAULT_VOICE_ID


async def stream_tts_audio(
    text: str,
    voice: str = DEFAULT_VOICE_ID,
    speed: float = 1.0,
) -> AsyncIterator[bytes]:
    """Stream MP3 audio chunks from edge-tts with exact speed control."""
    clean_text = (text or "").strip()
    if not clean_text:
        return

    resolved_voice = resolve_voice(voice)
    rate = speed_to_rate(speed)

    try:
        communicate = edge_tts.Communicate(
            text=clean_text,
            voice=resolved_voice,
            rate=rate,
        )
        async for chunk in communicate.stream():
            if chunk.get("type") == "audio":
                data = chunk.get("data")
                if data:
                    yield data
    except Exception as exc:
        raise TTSError(f"Text-to-speech failed: {exc}") from exc


async def synthesize_tts_bytes(
    text: str,
    voice: str = DEFAULT_VOICE_ID,
    speed: float = 1.0,
) -> bytes:
    """Collect full MP3 bytes (used for voice preview endpoint)."""
    chunks = []
    async for chunk in stream_tts_audio(text=text, voice=voice, speed=speed):
        chunks.append(chunk)
    return b"".join(chunks)
