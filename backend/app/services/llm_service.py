import asyncio
import json
from typing import Any, Dict, List, Optional

from groq import Groq

from app.config import get_settings
from app.schemas import VoiceSettings
from app.services.prompt import build_system_prompt
from app.tools.order_tools import TOOL_DEFINITIONS, execute_tool


class LLMError(Exception):
    """User-facing error raised when the LLM call fails."""


def _generate_reply_sync(
    conversation: List[Dict[str, Any]],
    voice_settings: VoiceSettings,
) -> Dict[str, Any]:
    settings = get_settings()
    if not settings.groq_api_key:
        raise LLMError(
            "GROQ_API_KEY is not configured on the server. Add it to backend/.env."
        )

    client = Groq(api_key=settings.groq_api_key)
    system_prompt = build_system_prompt(voice_settings)

    messages: List[Dict[str, Any]] = [
        {"role": "system", "content": system_prompt},
        *conversation,
    ]

    tools_executed: List[Dict[str, Any]] = []
    handoff_payload: Optional[Dict[str, Any]] = None
    orders_updated = False
    verified_order_id: Optional[str] = None
    customer_verified = False

    max_rounds = 4
    try:
        for _ in range(max_rounds):
            response = client.chat.completions.create(
                model=settings.groq_llm_model,
                messages=messages,
                tools=TOOL_DEFINITIONS,
                tool_choice="auto",
                temperature=0.35,
                max_tokens=700 if voice_settings.reply_length == "Short" else 1000,
            )

            msg = response.choices[0].message
            tool_calls = getattr(msg, "tool_calls", None)

            if not tool_calls:
                reply_text = (msg.content or "").strip()
                if not reply_text:
                    reply_text = "I'm sorry, I didn't catch that. Could you please repeat?"
                return {
                    "reply": reply_text,
                    "tools_executed": tools_executed,
                    "handoff": handoff_payload,
                    "orders_updated": orders_updated,
                    "verified_order_id": verified_order_id,
                    "customer_verified": customer_verified,
                }

            # Append assistant message with tool calls to loop context
            messages.append(
                {
                    "role": "assistant",
                    "content": msg.content or "",
                    "tool_calls": [
                        {
                            "id": tc.id,
                            "type": "function",
                            "function": {
                                "name": tc.function.name,
                                "arguments": tc.function.arguments,
                            },
                        }
                        for tc in tool_calls
                    ],
                }
            )

            for tc in tool_calls:
                name = tc.function.name
                try:
                    args = json.loads(tc.function.arguments or "{}")
                except json.JSONDecodeError:
                    args = {}

                result = execute_tool(name, args)
                tools_executed.append(
                    {
                        "tool_name": name,
                        "arguments": args,
                        "result": result,
                    }
                )

                if result.get("verified") is True:
                    customer_verified = True
                    order_obj = result.get("order") or {}
                    if order_obj.get("order_id"):
                        verified_order_id = order_obj["order_id"]

                if name == "cancel_order" and result.get("cancelled") is True:
                    orders_updated = True

                if name == "transfer_to_human" and result.get("handed_off") is True:
                    handoff_payload = result.get("handoff")

                messages.append(
                    {
                        "role": "tool",
                        "tool_call_id": tc.id,
                        "name": name,
                        "content": json.dumps(result),
                    }
                )

        return {
            "reply": "I'm having a little trouble completing that request right now. Would you like me to connect you to a human specialist?",
            "tools_executed": tools_executed,
            "handoff": handoff_payload,
            "orders_updated": orders_updated,
            "verified_order_id": verified_order_id,
            "customer_verified": customer_verified,
        }
    except Exception as exc:
        raise LLMError(f"AI response failed: {exc}") from exc


async def generate_reply(
    conversation: List[Dict[str, Any]],
    voice_settings: VoiceSettings,
) -> Dict[str, Any]:
    return await asyncio.to_thread(_generate_reply_sync, conversation, voice_settings)


def _summarize_call_sync(
    call_id: str,
    transcript: List[Dict[str, Any]],
    tools_used: List[str],
    handed_off_to_human: bool,
    customer_verified: bool,
    order_id: Optional[str],
    voice_settings: Dict[str, Any],
) -> Dict[str, Any]:
    fallback = {
        "call_id": call_id,
        "customer_intent": "GENERAL_INQUIRY",
        "order_id": order_id,
        "customer_verified": customer_verified,
        "resolution_status": "ESCALATED" if handed_off_to_human else "UNRESOLVED",
        "tools_used": list(dict.fromkeys(tools_used)),
        "handed_off_to_human": handed_off_to_human,
        "language": voice_settings.get("language", "English"),
        "customer_sentiment": "NEUTRAL",
        "voice_settings": {
            "speed": voice_settings.get("speed", 1.0),
            "tone": voice_settings.get("tone", "Friendly"),
            "reply_length": voice_settings.get("reply_length", "Short"),
        },
        "call_summary": "Call completed. See transcript for details.",
    }

    settings = get_settings()
    if not settings.groq_api_key or not transcript:
        return fallback

    formatted_transcript = "\n".join(
        f"[{t.get('timestamp', '')}] {t.get('role', 'unknown').upper()}: {t.get('text', '')}"
        for t in transcript
        if t.get("role") in ("user", "assistant")
    )
    if not formatted_transcript.strip():
        return fallback

    client = Groq(api_key=settings.groq_api_key)
    prompt = f"""Analyze this Aura Skincare customer support call transcript and return ONLY a valid JSON object matching this exact schema:
{{
  "customer_intent": "ORDER_STATUS" | "CANCEL_ORDER" | "RETURN_REQUEST" | "DAMAGED_ITEM" | "POLICY_QUESTION" | "HUMAN_ESCALATION" | "OFF_TOPIC" | "GENERAL_INQUIRY",
  "resolution_status": "RESOLVED" | "ESCALATED" | "UNRESOLVED" | "ABANDONED",
  "language": "English" | "Hindi" | "Hinglish",
  "customer_sentiment": "POSITIVE" | "NEUTRAL" | "NEGATIVE",
  "call_summary": "1-2 concise sentences summarizing what the customer wanted and what happened."
}}

Facts from backend:
- tools_used: {json.dumps(list(dict.fromkeys(tools_used)))}
- handed_off_to_human: {str(handed_off_to_human).lower()}
- customer_verified: {str(customer_verified).lower()}
- order_id: {json.dumps(order_id)}

Transcript:
{formatted_transcript}"""

    try:
        response = client.chat.completions.create(
            model=settings.groq_llm_model,
            messages=[
                {
                    "role": "system",
                    "content": "You produce strict JSON call records for a customer support dashboard.",
                },
                {"role": "user", "content": prompt},
            ],
            response_format={"type": "json_object"},
            temperature=0.1,
            max_tokens=700,
        )
        parsed = json.loads(response.choices[0].message.content or "{}")
        fallback["customer_intent"] = parsed.get("customer_intent", fallback["customer_intent"])
        res_status = parsed.get("resolution_status", fallback["resolution_status"])
        if res_status in ("RESOLVED", "ESCALATED", "UNRESOLVED", "ABANDONED"):
            fallback["resolution_status"] = res_status
        if handed_off_to_human:
            fallback["resolution_status"] = "ESCALATED"
        fallback["language"] = parsed.get("language", fallback["language"])
        sentiment = parsed.get("customer_sentiment", fallback["customer_sentiment"])
        if sentiment in ("POSITIVE", "NEUTRAL", "NEGATIVE"):
            fallback["customer_sentiment"] = sentiment
        if parsed.get("call_summary"):
            fallback["call_summary"] = str(parsed["call_summary"]).strip()
        return fallback
    except Exception:
        return fallback


async def summarize_call(
    call_id: str,
    transcript: List[Dict[str, Any]],
    tools_used: List[str],
    handed_off_to_human: bool,
    customer_verified: bool,
    order_id: Optional[str],
    voice_settings: Dict[str, Any],
) -> Dict[str, Any]:
    return await asyncio.to_thread(
        _summarize_call_sync,
        call_id,
        transcript,
        tools_used,
        handed_off_to_human,
        customer_verified,
        order_id,
        voice_settings,
    )
