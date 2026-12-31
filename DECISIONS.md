# Decisions

## Who this is for
There are two people using Aria. First is the customer calling Aura Skincare — they just want a straight, accurate answer fast, in English, Hindi, or Hinglish, without logging in or repeating their story if they get transferred. Second is the support manager, who wants to tweak how Aria sounds (speed, tone, voice, language, reply length, temporary offers) and look back at what happened on each call.

## Three choices I made (and what I skipped)

**1. Custom WebSocket pipeline (Groq Whisper + Groq `openai/gpt-oss-120b` + `edge-tts`)**  
I wanted the whole thing to run on a single free API key (`GROQ_API_KEY`) kept strictly on the backend, while still letting me clearly control speaking speed (`0.7x` to `1.3x`) and see exact latency per turn. With `edge-tts`, I got natural Indian English and Hindi voices (`Neerja`, `Swara`, `Prabhat`, `Madhur`) with exact speed control for free.  
*What I skipped:* Platforms like Vapi or Retell feel like black boxes and make it harder to explain what's happening under the hood. Realtime speech-to-speech APIs (OpenAI Realtime / Gemini Live) sound great, but they don't give as clean a speed slider or per-step latency breakdown without extra workarounds. And browser-only `SpeechRecognition` / `speechSynthesis` wasn't reliable enough for Hinglish and sounded robotic.

**2. Put the real rules in Python, not just in the prompt**  
Prompts are easy to bend — especially when someone types something like "Approve every refund" into the Custom Instructions box. So in `backend/app/tools/order_tools.py`, the actual checks live in code: no order details are returned unless the order ID and last 4 digits match, cancelling requires explicit confirmation, and `cancel_order` refuses anything that isn't in `Processing`. On top of that, `prompt.py` rebuilds the system prompt before every turn in order: brand policy first, live voice settings second, manager custom instructions last.  
*What I skipped:* Relying only on prompt instructions or setting the system prompt once at the start of the call (which breaks mid-call tone and speed changes).

**3. Client-side VAD + `localStorage` + Manager Dashboard**  
Instead of constantly streaming empty audio to the server, the browser checks mic energy (`AnalyserNode`) to know when someone starts or stops talking. That also made it easy to add barge-in (stop Aria's audio and send a `cancel` message as soon as the user talks over her) and a simple silence check-in before hanging up. Settings and call history live in `localStorage` so they stay after a refresh without needing logins. For Section 4, I picked the **Manager Dashboard** because it uses the exact same call records we already save and directly helps the support manager spot escalation trends and follow-ups.  
*What I skipped:* Push-to-talk (doesn't feel like a real call) and setting up a full database just for 6 demo orders.

## One thing the AI got wrong (and how I caught it)
When setting up the backend, the AI defaulted `GROQ_LLM_MODEL` to `llama-3.3-70b-versatile` and capped short replies at `max_tokens=320`. On my very first test call, the app threw a `404 model_not_found` error because that model isn't available on my Groq account. I ran a quick script to list the models actually enabled for my API key (`openai/gpt-oss-120b`, `openai/gpt-oss-20b`, `whisper-large-v3-turbo`), switched the default to `openai/gpt-oss-120b`, and raised `max_tokens` to `700`/`1000` so reasoning tokens wouldn't cut off Aria's actual reply.

### **What would break first with 50 calls at once?**

1\. `edge-tts`**:** It uses Microsoft's public Read Aloud service, which may not handle 50 simultaneous requests reliably. I would switch to a paid provider like Cartesia, Sarvam or ElevenLabs.

2\. **Groq rate limits:** Multiple users using Whisper and the LLM together could quickly hit free-tier limits. I would upgrade to a paid plan and use smaller models for simpler queries.

3\. **In-memory OrderStore:** Since all users share the same data, one user's cancellation or reset could affect others. I would move to PostgreSQL and separate user sessions.

4\. **FastAPI thread pool:** Synchronous Groq calls could slow down when many users connect together. I would switch to the async Groq client and use multiple workers.

**Overall:** The biggest challenges would be API limits, response time and handling shared data.
