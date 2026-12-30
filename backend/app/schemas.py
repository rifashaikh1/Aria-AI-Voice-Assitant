from typing import List, Literal, Optional
from pydantic import BaseModel, Field


OrderStatus = Literal[
    "Processing",
    "Shipped",
    "Out for Delivery",
    "Delivered",
    "Cancelled",
]

ToneOption = Literal["Friendly", "Formal", "Empathetic"]
LanguageOption = Literal["Auto-detect", "English", "Hindi", "Hinglish"]
ReplyLengthOption = Literal["Short", "Detailed"]


class Order(BaseModel):
    order_id: str
    customer: str
    phone_last4: str
    item: str
    value: int
    payment_method: Literal["Prepaid", "COD"]
    status: OrderStatus
    notes: str


class VoiceSettings(BaseModel):
    speed: float = Field(default=1.0, ge=0.7, le=1.3)
    tone: ToneOption = "Friendly"
    voice: str = "en-IN-NeerjaNeural"
    language: LanguageOption = "Auto-detect"
    reply_length: ReplyLengthOption = "Short"
    custom_instructions: str = ""


class HandoffPayload(BaseModel):
    handoff_id: str
    customer_name: str
    order_id: Optional[str] = None
    reason: str
    summary: str
    timestamp: str


class TranscriptTurn(BaseModel):
    role: Literal["user", "assistant", "tool"]
    text: str
    timestamp: str
    latency_ms: Optional[int] = None
    tool_name: Optional[str] = None


class CallRecord(BaseModel):
    call_id: str
    customer_intent: str
    order_id: Optional[str] = None
    customer_verified: bool = False
    resolution_status: Literal["RESOLVED", "ESCALATED", "UNRESOLVED", "ABANDONED"]
    tools_used: List[str] = Field(default_factory=list)
    handed_off_to_human: bool = False
    language: str = "English"
    customer_sentiment: Literal["POSITIVE", "NEUTRAL", "NEGATIVE"] = "NEUTRAL"
    voice_settings: dict = Field(default_factory=dict)
    call_summary: str = ""
