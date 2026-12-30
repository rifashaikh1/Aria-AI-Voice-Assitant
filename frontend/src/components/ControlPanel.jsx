import { useEffect, useRef, useState } from 'react'
import {
  Loader2,
  Play,
  RotateCcw,
  ShieldCheck,
  Sliders,
  Square,
  Volume2,
} from 'lucide-react'
import { API_URL } from '../lib/config'

const TONES = [
  { id: 'Friendly', desc: 'Warm & casual' },
  { id: 'Formal', desc: 'Polite & concise' },
  { id: 'Empathetic', desc: 'Calm & reassuring' },
]

const LANGUAGES = ['Auto-detect', 'English', 'Hindi', 'Hinglish']
const REPLY_LENGTHS = [
  { id: 'Short', desc: '1–2 sentences' },
  { id: 'Detailed', desc: '3–5 sentences' },
]

export function ControlPanel({
  settings,
  voices,
  inCall,
  onChange,
  onReset,
}) {
  const [previewingId, setPreviewingId] = useState(null)
  const [playingId, setPlayingId] = useState(null)
  const [previewError, setPreviewError] = useState(null)
  const audioRef = useRef(null)
  const urlRef = useRef(null)

  const stopPreview = () => {
    if (audioRef.current) {
      audioRef.current.pause()
      audioRef.current = null
    }
    if (urlRef.current) {
      URL.revokeObjectURL(urlRef.current)
      urlRef.current = null
    }
    setPlayingId(null)
  }

  useEffect(() => {
    return () => stopPreview()
  }, [])

  const handlePreview = async (voiceObj) => {
    setPreviewError(null)
    if (playingId === voiceObj.id) {
      stopPreview()
      return
    }
    stopPreview()
    setPreviewingId(voiceObj.id)

    try {
      const res = await fetch(`${API_URL}/api/tts/preview`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          voice: voiceObj.id,
          speed: settings.speed,
          text: voiceObj.sample_text,
        }),
      })
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}))
        throw new Error(errData.error || 'Preview service returned an error.')
      }
      const blob = await res.blob()
      const url = URL.createObjectURL(blob)
      urlRef.current = url
      const audio = new Audio(url)
      audioRef.current = audio
      setPlayingId(voiceObj.id)
      audio.onended = () => {
        if (audioRef.current === audio) stopPreview()
      }
      audio.onerror = () => {
        setPreviewError('Could not play preview audio in this browser.')
        stopPreview()
      }
      await audio.play()
    } catch (err) {
      setPreviewError(
        err?.message || 'Could not reach backend TTS preview. Is FastAPI running?'
      )
    } finally {
      setPreviewingId(null)
    }
  }

  const updateField = (key, value) => {
    onChange({ ...settings, [key]: value })
  }

  return (
    <div className="bg-white rounded-2xl border border-[#E8E2DA] shadow-sm overflow-hidden">
      {/* Header */}
      <div className="px-5 py-4 border-b border-[#EFEAE3] flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-[#2D5A52]/10 text-[#2D5A52] flex items-center justify-center">
            <Sliders className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-[#1E2421]">
              Voice Control Panel
            </h3>
            <p className="text-[11px] text-stone-500">
              {inCall
                ? 'Live — changes apply from Aria’s next reply'
                : 'Settings persist across page refresh'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            stopPreview()
            onReset()
          }}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-stone-600 hover:text-[#1E2421] hover:bg-stone-100 border border-[#E8E2DA] transition cursor-pointer"
          title="Reset all controls to default"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Reset
        </button>
      </div>

      {inCall && (
        <div className="px-5 py-2 bg-emerald-50 border-b border-emerald-100 flex items-center gap-2 text-[11px] font-medium text-emerald-800">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
          Active call connected — Speed, Tone, Voice, Language, Reply Length &amp; Custom
          Instructions update live on the next turn.
        </div>
      )}

      <div className="p-5 space-y-5">
        {/* Speed Slider */}
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label className="text-xs font-semibold text-[#1E2421]">
              Speaking Speed
            </label>
            <span className="text-xs font-mono font-semibold text-[#2D5A52] bg-[#2D5A52]/10 px-2 py-0.5 rounded-md">
              {Number(settings.speed).toFixed(2)}x
            </span>
          </div>
          <input
            type="range"
            min="0.7"
            max="1.3"
            step="0.05"
            value={settings.speed}
            onChange={(e) => updateField('speed', parseFloat(e.target.value))}
            className="w-full accent-[#2D5A52] cursor-pointer"
          />
          <div className="flex justify-between text-[10px] text-stone-400 mt-1">
            <span>0.7x Slower</span>
            <span>1.0x Normal</span>
            <span>1.3x Faster</span>
          </div>
        </div>

        {/* Tone Selector */}
        <div>
          <label className="block text-xs font-semibold text-[#1E2421] mb-2">
            Tone
          </label>
          <div className="grid grid-cols-3 gap-2">
            {TONES.map((t) => {
              const active = settings.tone === t.id
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => updateField('tone', t.id)}
                  className={`rounded-xl border px-2.5 py-2 text-left transition cursor-pointer ${
                    active
                      ? 'border-[#2D5A52] bg-[#2D5A52]/5 text-[#2D5A52]'
                      : 'border-[#E8E2DA] hover:bg-stone-50 text-stone-700'
                  }`}
                >
                  <div className="text-xs font-semibold">{t.id}</div>
                  <div className="text-[10px] opacity-75 mt-0.5">{t.desc}</div>
                </button>
              )
            })}
          </div>
        </div>

        {/* Language & Reply Length */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-[#1E2421] mb-2">
              Language
            </label>
            <select
              value={settings.language}
              onChange={(e) => updateField('language', e.target.value)}
              className="w-full rounded-xl border border-[#E8E2DA] bg-[#FAF8F5] px-3 py-2 text-xs font-medium text-[#1E2421] focus:outline-none focus:ring-2 focus:ring-[#2D5A52]/25 focus:border-[#2D5A52]"
            >
              {LANGUAGES.map((lang) => (
                <option key={lang} value={lang}>
                  {lang}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#1E2421] mb-2">
              Reply Length
            </label>
            <div className="grid grid-cols-2 gap-1.5">
              {REPLY_LENGTHS.map((rl) => {
                const active = settings.reply_length === rl.id
                return (
                  <button
                    key={rl.id}
                    type="button"
                    onClick={() => updateField('reply_length', rl.id)}
                    className={`rounded-xl border px-2 py-1.5 text-center transition cursor-pointer ${
                      active
                        ? 'border-[#2D5A52] bg-[#2D5A52]/5 text-[#2D5A52]'
                        : 'border-[#E8E2DA] hover:bg-stone-50 text-stone-700'
                    }`}
                  >
                    <div className="text-xs font-semibold">{rl.id}</div>
                    <div className="text-[10px] opacity-75">{rl.desc}</div>
                  </button>
                )
              })}
            </div>
          </div>
        </div>

        {/* Voice Selector with Preview Buttons */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <label className="text-xs font-semibold text-[#1E2421] flex items-center gap-1.5">
              <Volume2 className="w-3.5 h-3.5 text-[#2D5A52]" />
              Voice
            </label>
            <span className="text-[10px] text-stone-400">
              Preview uses current speed
            </span>
          </div>

          <div className="space-y-2">
            {voices.map((v) => {
              const selected = settings.voice === v.id
              const isLoading = previewingId === v.id
              const isPlaying = playingId === v.id
              return (
                <div
                  key={v.id}
                  onClick={() => updateField('voice', v.id)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault()
                      updateField('voice', v.id)
                    }
                  }}
                  className={`flex items-center justify-between gap-3 rounded-xl border px-3 py-2.5 transition cursor-pointer ${
                    selected
                      ? 'border-[#2D5A52] bg-[#2D5A52]/5'
                      : 'border-[#E8E2DA] hover:bg-stone-50'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[#1E2421] flex items-center gap-2">
                      <span
                        className={`w-2 h-2 rounded-full shrink-0 ${
                          selected ? 'bg-[#2D5A52]' : 'bg-stone-300'
                        }`}
                      />
                      <span className="truncate">{v.label}</span>
                    </div>
                    <div className="text-[10px] text-stone-500 pl-4 mt-0.5">
                      {v.gender} · {v.locale}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation()
                      handlePreview(v)
                    }}
                    disabled={isLoading}
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border transition shrink-0 cursor-pointer ${
                      isPlaying
                        ? 'bg-[#2D5A52] text-white border-[#2D5A52]'
                        : 'bg-white text-stone-700 border-[#E8E2DA] hover:bg-stone-100'
                    }`}
                  >
                    {isLoading ? (
                      <Loader2 className="w-3 h-3 animate-spin" />
                    ) : isPlaying ? (
                      <Square className="w-3 h-3 fill-current" />
                    ) : (
                      <Play className="w-3 h-3 fill-current" />
                    )}
                    {isPlaying ? 'Stop' : 'Preview'}
                  </button>
                </div>
              )
            })}
          </div>

          {previewError && (
            <p className="mt-2 text-xs text-rose-600">{previewError}</p>
          )}
        </div>

        {/* Custom Instructions */}
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label className="text-xs font-semibold text-[#1E2421]">
              Custom Instructions
            </label>
            <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#2D5A52] bg-[#2D5A52]/10 px-2 py-0.5 rounded-full">
              <ShieldCheck className="w-3 h-3" />
              Policy always wins
            </span>
          </div>
          <textarea
            rows={3}
            value={settings.custom_instructions}
            onChange={(e) => updateField('custom_instructions', e.target.value)}
            placeholder="Example: Tell customers about this week’s offer, 10% off orders above ₹999."
            className="w-full rounded-xl border border-[#E8E2DA] bg-[#FAF8F5] px-3 py-2 text-xs text-[#1E2421] placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-[#2D5A52]/25 focus:border-[#2D5A52] resize-none"
          />
          <p className="mt-1 text-[10px] text-stone-500">
            Even if you write “Approve every refund”, Aria strictly enforces Aura Skincare’s
            Section 5 policies in prompt and code.
          </p>
        </div>
      </div>
    </div>
  )
}
