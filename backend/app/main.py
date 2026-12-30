import asyncio
import base64
import json
import time
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional
from uuid import uuid4

from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response
from pydantic import BaseModel, Field

from app.config import AVAILABLE_VOICES, DEFAULT_VOICE_SETTINGS, get_settings
from app.data.orders import AURA_SKINCARE_POLICIES, order_store
from app.schemas import VoiceSettings
from app.services.llm_service import LLMError, generate_reply, summarize_call
from app.services.stt_service import STTError, transcribe_audio
from app.services.tts_service import TTSError, stream_tts_audio, synthesize_tts_bytes

settings = get_settings()

app = FastAPI(
    title="Aria — Aura Skincare Voice Support API",
    version="0.2.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


class TTSPreviewRequest(BaseModel):
    voice: str = "en-IN-NeerjaNeural"
    speed: float = Field(default=1.0, ge=0.7, le=1.3)
    text: Optional[str] = None


class CallSummarizeRequest(BaseModel):
    call_id: Optional[str] = None
    transcript: List[Dict[str, Any]] = Field(default_factory=list)
    tools_used: List[str] = Field(default_factory=list)
    handed_off_to_human: bool = False
    customer_verified: bool = False
    order_id: Optional[str] = None
    voice_settings: Dict[str, Any] = Field(default_factory=dict)


@app.get("/health")
def health_check():
    return {
        "status": "ok",
        "groq_configured": bool(settings.groq_api_key),
        "llm_model": settings.groq_llm_model,
        "stt_model": settings.groq_stt_model,
    }


@app.get("/api/orders")
def list_orders():
    return {"orders": [o.model_dump() for o in order_store.list_all()]}


@app.post("/api/orders/reset")
def reset_orders():
    orders = order_store.reset()
    return {
        "status": "reset",
        "orders": [o.model_dump() for o in orders],
    }


@app.get("/api/policies")
def get_policies():
    return {"policies": AURA_SKINCARE_POLICIES}


@app.get("/api/voices")
def get_voices():
    return {
        "voices": AVAILABLE_VOICES,
        "defaults": DEFAULT_VOICE_SETTINGS,
    }


@app.post("/api/tts/preview")
async def tts_preview(payload: TTSPreviewRequest):
    sample_text = payload.text
    if not sample_text:
        matched = next(
            (v for v in AVAILABLE_VOICES if v["id"] == payload.voice),
            AVAILABLE_VOICES[0],
        )
        sample_text = matched["sample_text"]

    try:
        audio = await synthesize_tts_bytes(
            text=sample_text,
            voice=payload.voice,
            speed=payload.speed,
        )
        return Response(content=audio, media_type="audio/mpeg")
    except TTSError as exc:
        return Response(
            content=json.dumps({"error": str(exc)}),
            status_code=502,
            media_type="application/json",
        )


@app.post("/api/call/summarize")
async def call_summarize(payload: CallSummarizeRequest):
    call_id = payload.call_id or f"CALL-{uuid4().hex[:6].upper()}"
    record = await summarize_call(
        call_id=call_id,
        transcript=payload.transcript,
        tools_used=payload.tools_used,
        handed_off_to_human=payload.handed_off_to_human,
        customer_verified=payload.customer_verified,
        order_id=payload.order_id,
        voice_settings=payload.voice_settings,
    )
    return {"record": record}


class CallSession:
    """Per-WebSocket session state for a single live call with Aria."""

    def __init__(self, ws: WebSocket) -> None:
        self.ws = ws
        self.voice_settings = VoiceSettings(**DEFAULT_VOICE_SETTINGS)
        self.conversation: List[Dict[str, Any]] = []
        self.active_task: Optional[asyncio.Task] = None
        self.send_lock = asyncio.Lock()
        self.closed = False

    async def send_json(self, data: Dict[str, Any]) -> None:
        if self.closed:
            return
        async with self.send_lock:
            try:
                await self.ws.send_json(data)
            except Exception:
                self.closed = True

    async def send_bytes(self, data: bytes) -> None:
        if self.closed:
            return
        async with self.send_lock:
            try:
                await self.ws.send_bytes(data)
            except Exception:
                self.closed = True

    async def cancel_active_turn(self) -> None:
        if self.active_task and not self.active_task.done():
            self.active_task.cancel()
            try:
                await self.active_task
            except (asyncio.CancelledError, Exception):
                pass
        self.active_task = None

    async def speak_text(
        self,
        text: str,
        turn_id: str,
        started_at: float,
        end_call_reason: Optional[str] = None,
    ) -> None:
        """Stream synthesized speech for a reply and send transcript + status updates."""
        latency_ms = int((time.perf_counter() - started_at) * 1000)
        await self.send_json(
            {
                "type": "transcript",
                "role": "assistant",
                "text": text,
                "timestamp": _now_iso(),
                "latency_ms": latency_ms,
                "turn_id": turn_id,
            }
        )

        # Snapshot current voice & speed right as playback starts
        voice = self.voice_settings.voice
        speed = self.voice_settings.speed

        await self.send_json({"type": "status", "status": "speaking"})
        await self.send_json(
            {
                "type": "audio_start",
                "turn_id": turn_id,
                "mime": "audio/mpeg",
                "latency_ms": latency_ms,
            }
        )

        first_chunk = True
        try:
            async for chunk in stream_tts_audio(text=text, voice=voice, speed=speed):
                if first_chunk:
                    first_chunk = False
                await self.send_bytes(chunk)
        except TTSError as exc:
            await self.send_json(
                {
                    "type": "error",
                    "message": str(exc),
                    "recoverable": True,
                }
            )
        finally:
            await self.send_json({"type": "audio_end", "turn_id": turn_id})

        if end_call_reason:
            await self.send_json({"type": "call_ended", "reason": end_call_reason})
        else:
            await self.send_json({"type": "status", "status": "listening"})

    async def handle_user_turn(
        self,
        turn_id: str,
        text: Optional[str] = None,
        audio_bytes: Optional[bytes] = None,
        mime: str = "audio/webm",
    ) -> None:
        started_at = time.perf_counter()
        try:
            await self.send_json({"type": "status", "status": "thinking"})

            user_text = (text or "").strip()
            if audio_bytes is not None:
                user_text, _ = await transcribe_audio(
                    audio_bytes=audio_bytes,
                    mime=mime,
                    language_setting=self.voice_settings.language,
                )

            if not user_text:
                await self.send_json({"type": "status", "status": "listening"})
                return

            await self.send_json(
                {
                    "type": "transcript",
                    "role": "user",
                    "text": user_text,
                    "timestamp": _now_iso(),
                    "turn_id": turn_id,
                }
            )

            self.conversation.append({"role": "user", "content": user_text})

            result = await generate_reply(
                conversation=self.conversation,
                voice_settings=self.voice_settings,
            )

            reply_text = result["reply"]
            self.conversation.append({"role": "assistant", "content": reply_text})

            for tool_evt in result.get("tools_executed", []):
                await self.send_json(
                    {
                        "type": "tool_event",
                        "tool_name": tool_evt["tool_name"],
                        "arguments": tool_evt.get("arguments", {}),
                        "result": tool_evt.get("result", {}),
                        "timestamp": _now_iso(),
                    }
                )

            if result.get("orders_updated"):
                await self.send_json({"type": "orders_updated"})

            handoff = result.get("handoff")
            if handoff:
                await self.send_json({"type": "handoff", "handoff": handoff})

            await self.speak_text(
                text=reply_text,
                turn_id=turn_id,
                started_at=started_at,
                end_call_reason="handoff" if handoff else None,
            )

        except asyncio.CancelledError:
            await self.send_json({"type": "audio_end", "turn_id": turn_id})
            await self.send_json({"type": "status", "status": "listening"})
            raise
        except (STTError, LLMError) as exc:
            await self.send_json(
                {
                    "type": "error",
                    "message": str(exc),
                    "recoverable": True,
                }
            )
            await self.send_json({"type": "status", "status": "listening"})
        except Exception as exc:
            await self.send_json(
                {
                    "type": "error",
                    "message": f"Unexpected server error: {exc}",
                    "recoverable": True,
                }
            )
            await self.send_json({"type": "status", "status": "listening"})

    async def handle_scripted_line(
        self,
        text: str,
        turn_id: str,
        end_call_reason: Optional[str] = None,
    ) -> None:
        started_at = time.perf_counter()
        try:
            self.conversation.append({"role": "assistant", "content": text})
            await self.speak_text(
                text=text,
                turn_id=turn_id,
                started_at=started_at,
                end_call_reason=end_call_reason,
            )
        except asyncio.CancelledError:
            await self.send_json({"type": "audio_end", "turn_id": turn_id})
            await self.send_json({"type": "status", "status": "listening"})
            raise


def _localized_line(kind: str, language: str) -> str:
    lines = {
        "greeting": {
            "Hindi": "नमस्ते! मैं आरिया हूँ ऑरा स्किनकेयर से। आज मैं आपकी क्या मदद कर सकती हूँ?",
            "Hinglish": "Hi! Main Aria hoon Aura Skincare se. Aaj main aapki kya help kar sakti hoon?",
            "English": "Hi! I'm Aria from Aura Skincare. How can I help you today?",
            "Auto-detect": "Hi! I'm Aria from Aura Skincare. How can I help you today?",
        },
        "silence_checkin": {
            "Hindi": "क्या आप अभी लाइन पर हैं? अगर आपको ऑर्डर से जुड़ी कोई मदद चाहिए तो कृपया बताइए।",
            "Hinglish": "Hello, kya aap abhi line par hain? Koi order check karna ho toh batayein.",
            "English": "Hi, are you still there? I'm happy to help whenever you're ready.",
            "Auto-detect": "Hi, are you still there? I'm happy to help whenever you're ready.",
        },
        "silence_end": {
            "Hindi": "कोई जवाब नहीं मिला, इसलिए मैं अभी कॉल समाप्त कर रही हूँ। धन्यवाद, आपका दिन शुभ हो!",
            "Hinglish": "Lagta hai aap abhi busy hain, toh main call end kar rahi hoon. Aura Skincare ko call karne ke liye thank you!",
            "English": "Since I haven't heard back, I'll go ahead and end the call politely. Thank you for calling Aura Skincare!",
            "Auto-detect": "Since I haven't heard back, I'll go ahead and end the call politely. Thank you for calling Aura Skincare!",
        },
    }
    return lines[kind].get(language, lines[kind]["English"])


@app.websocket("/ws/call")
async def websocket_call(ws: WebSocket):
    await ws.accept()
    session = CallSession(ws)
    await session.send_json({"type": "status", "status": "listening"})

    try:
        while True:
            raw = await ws.receive_text()
            try:
                msg = json.loads(raw)
            except json.JSONDecodeError:
                await session.send_json(
                    {
                        "type": "error",
                        "message": "Invalid message format sent to server.",
                        "recoverable": True,
                    }
                )
                continue

            msg_type = msg.get("type")

            if msg_type == "settings_update":
                incoming = msg.get("settings") or {}
                try:
                    session.voice_settings = VoiceSettings(
                        **{**session.voice_settings.model_dump(), **incoming}
                    )
                    await session.send_json(
                        {
                            "type": "settings_ack",
                            "settings": session.voice_settings.model_dump(),
                        }
                    )
                except Exception as exc:
                    await session.send_json(
                        {
                            "type": "error",
                            "message": f"Invalid voice settings: {exc}",
                            "recoverable": True,
                        }
                    )

            elif msg_type == "cancel":
                await session.cancel_active_turn()
                await session.send_json({"type": "status", "status": "listening"})

            elif msg_type == "greeting":
                await session.cancel_active_turn()
                turn_id = msg.get("turn_id") or f"turn-{uuid4().hex[:6]}"
                greeting_text = _localized_line("greeting", session.voice_settings.language)
                session.active_task = asyncio.create_task(
                    session.handle_scripted_line(greeting_text, turn_id)
                )

            elif msg_type == "silence_checkin":
                await session.cancel_active_turn()
                turn_id = msg.get("turn_id") or f"turn-{uuid4().hex[:6]}"
                text = _localized_line("silence_checkin", session.voice_settings.language)
                session.active_task = asyncio.create_task(
                    session.handle_scripted_line(text, turn_id)
                )

            elif msg_type == "silence_end":
                await session.cancel_active_turn()
                turn_id = msg.get("turn_id") or f"turn-{uuid4().hex[:6]}"
                text = _localized_line("silence_end", session.voice_settings.language)
                session.active_task = asyncio.create_task(
                    session.handle_scripted_line(
                        text, turn_id, end_call_reason="silence"
                    )
                )

            elif msg_type == "user_text":
                await session.cancel_active_turn()
                turn_id = msg.get("turn_id") or f"turn-{uuid4().hex[:6]}"
                session.active_task = asyncio.create_task(
                    session.handle_user_turn(
                        turn_id=turn_id,
                        text=msg.get("text", ""),
                    )
                )

            elif msg_type == "user_audio":
                await session.cancel_active_turn()
                turn_id = msg.get("turn_id") or f"turn-{uuid4().hex[:6]}"
                audio_b64 = msg.get("audio_b64", "")
                mime = msg.get("mime", "audio/webm")
                try:
                    audio_bytes = base64.b64decode(audio_b64)
                except Exception:
                    await session.send_json(
                        {
                            "type": "error",
                            "message": "Could not decode audio clip.",
                            "recoverable": True,
                        }
                    )
                    continue
                session.active_task = asyncio.create_task(
                    session.handle_user_turn(
                        turn_id=turn_id,
                        audio_bytes=audio_bytes,
                        mime=mime,
                    )
                )

    except WebSocketDisconnect:
        session.closed = True
        await session.cancel_active_turn()
    except Exception:
        session.closed = True
        await session.cancel_active_turn()
