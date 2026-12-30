export const API_URL =
  import.meta.env.VITE_API_URL?.replace(/\/$/, '') || 'http://localhost:8000'

export const WS_URL =
  import.meta.env.VITE_WS_URL?.replace(/\/$/, '') ||
  API_URL.replace(/^http/, 'ws')

export const DEFAULT_VOICE_SETTINGS = {
  speed: 1.0,
  tone: 'Friendly',
  voice: 'en-IN-NeerjaNeural',
  language: 'Auto-detect',
  reply_length: 'Short',
  custom_instructions: '',
}

export const FALLBACK_VOICES = [
  {
    id: 'en-IN-NeerjaNeural',
    label: 'Neerja (Indian English, Warm)',
    locale: 'en-IN',
    gender: 'Female',
    sample_text: "Hi, I'm Aria from Aura Skincare! How can I help you with your order today?",
  },
  {
    id: 'hi-IN-SwaraNeural',
    label: 'Swara (Hindi / Hinglish, Clear)',
    locale: 'hi-IN',
    gender: 'Female',
    sample_text: 'Namaste! Main Aria hoon Aura Skincare se. Aaj main aapki kya madad kar sakti hoon?',
  },
  {
    id: 'en-IN-PrabhatNeural',
    label: 'Prabhat (Indian English, Calm)',
    locale: 'en-IN',
    gender: 'Male',
    sample_text: 'Hello, welcome to Aura Skincare support. Please share your order ID to get started.',
  },
  {
    id: 'hi-IN-MadhurNeural',
    label: 'Madhur (Hindi / Hinglish, Friendly)',
    locale: 'hi-IN',
    gender: 'Male',
    sample_text: 'Hello ji! Aura Skincare support mein aapka swagat hai. Batayein, kaunsa order check karoon?',
  },
]
