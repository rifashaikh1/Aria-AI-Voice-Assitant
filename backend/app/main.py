from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import AVAILABLE_VOICES, DEFAULT_VOICE_SETTINGS, get_settings
from app.data.orders import AURA_SKINCARE_POLICIES, order_store

settings = get_settings()

app = FastAPI(
    title="Aria — Aura Skincare Voice Support API",
    version="0.1.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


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
