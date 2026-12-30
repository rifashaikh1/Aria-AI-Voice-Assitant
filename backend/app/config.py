import os
from functools import lru_cache
from typing import List

from dotenv import load_dotenv
from pydantic import BaseModel

load_dotenv()


class Settings(BaseModel):
    groq_api_key: str = os.getenv("GROQ_API_KEY", "")
    groq_stt_model: str = os.getenv("GROQ_STT_MODEL", "whisper-large-v3-turbo")
    groq_llm_model: str = os.getenv("GROQ_LLM_MODEL", "llama-3.3-70b-versatile")
    cors_origins: str = os.getenv(
        "CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173"
    )

    @property
    def cors_origin_list(self) -> List[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]


AVAILABLE_VOICES = [
    {
        "id": "en-IN-NeerjaNeural",
        "label": "Neerja (Indian English, Warm)",
        "locale": "en-IN",
        "gender": "Female",
        "sample_text": "Hi, I'm Aria from Aura Skincare! How can I help you with your order today?",
    },
    {
        "id": "hi-IN-SwaraNeural",
        "label": "Swara (Hindi / Hinglish, Clear)",
        "locale": "hi-IN",
        "gender": "Female",
        "sample_text": "Namaste! Main Aria hoon Aura Skincare se. Aaj main aapki kya madad kar sakti hoon?",
    },
    {
        "id": "en-IN-PrabhatNeural",
        "label": "Prabhat (Indian English, Calm)",
        "locale": "en-IN",
        "gender": "Male",
        "sample_text": "Hello, welcome to Aura Skincare support. Please share your order ID to get started.",
    },
    {
        "id": "hi-IN-MadhurNeural",
        "label": "Madhur (Hindi / Hinglish, Friendly)",
        "locale": "hi-IN",
        "gender": "Male",
        "sample_text": "Hello ji! Aura Skincare support mein aapka swagat hai. Batayein, kaunsa order check karoon?",
    },
]

DEFAULT_VOICE_SETTINGS = {
    "speed": 1.0,
    "tone": "Friendly",
    "voice": "en-IN-NeerjaNeural",
    "language": "Auto-detect",
    "reply_length": "Short",
    "custom_instructions": "",
}


@lru_cache
def get_settings() -> Settings:
    return Settings()
