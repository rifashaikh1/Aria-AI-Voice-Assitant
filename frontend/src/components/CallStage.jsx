import { useState } from 'react'
import {
  AlertCircle,
  Loader2,
  Mic,
  Phone,
  PhoneOff,
  Send,
  Volume2,
  X,
} from 'lucide-react'

const STATUS_META = {
  idle: {
    label: 'Ready',
    sub: 'Click Start Call to speak naturally with Aria',
    pill: 'bg-stone-100 text-stone-600 border-stone-200',
    ring: 'bg-stone-200/60',
    circle: 'bg-[#2D5A52] text-white',
  },
  connecting: {
    label: 'Connecting…',
    sub: 'Setting up microphone & voice pipeline',
    pill: 'bg-amber-50 text-amber-700 border-amber-200',
    ring: 'bg-amber-200/60',
    circle: 'bg-amber-500 text-white',
  },
  listening: {
    label: 'Listening',
    sub: 'Speak naturally — no button needed. Talk over Aria anytime to interrupt.',
    pill: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    ring: 'bg-emerald-300/60',
    circle: 'bg-emerald-600 text-white',
  },
  thinking: {
    label: 'Thinking',
    sub: 'Checking Aura Skincare policies & order records…',
    pill: 'bg-amber-50 text-amber-700 border-amber-200',
    ring: 'bg-amber-300/60',
    circle: 'bg-amber-500 text-white',
  },
  speaking: {
    label: 'Speaking',
    sub: 'Aria is replying — speak anytime to interrupt',
    pill: 'bg-teal-50 text-[#2D5A52] border-teal-200',
    ring: 'bg-teal-300/60',
    circle: 'bg-[#2D5A52] text-white',
  },
}

export function CallStage({
  inCall,
  status,
  micLevel,
  silenceWarning,
  error,
  onStartCall,
  onEndCall,
  onSendText,
  onClearError,
}) {
  const [typedText, setTypedText] = useState('')
  const meta = STATUS_META[status] || STATUS_META.idle

  const handleSubmit = (e) => {
    e.preventDefault()
    if (!typedText.trim()) return
    onSendText(typedText)
    setTypedText('')
  }

  return (
    <div className="bg-white rounded-2xl border border-[#E8E2DA] shadow-sm p-6">
      {error && (
        <div className="mb-5 flex items-start gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0 text-rose-600" />
          <div className="flex-1">{error}</div>
          <button
            type="button"
            onClick={onClearError}
            className="text-rose-500 hover:text-rose-700"
            aria-label="Dismiss error"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <div className="flex flex-col items-center text-center">
        {/* Status pill */}
        <span
          className={`inline-flex items-center gap-2 px-3.5 py-1 rounded-full text-xs font-semibold border tracking-wide uppercase ${meta.pill}`}
        >
          <span
            className={`w-2 h-2 rounded-full ${
              status === 'listening'
                ? 'bg-emerald-500 animate-pulse'
                : status === 'thinking' || status === 'connecting'
                ? 'bg-amber-500 animate-pulse'
                : status === 'speaking'
                ? 'bg-[#2D5A52] animate-pulse'
                : 'bg-stone-400'
            }`}
          />
          {meta.label}
        </span>

        {/* Center Orb */}
        <div className="relative my-6 flex items-center justify-center w-28 h-28">
          {(status === 'listening' || status === 'speaking') && (
            <span
              className={`absolute inset-0 rounded-full animate-pulse-ring ${meta.ring}`}
            />
          )}
          <div
            className={`relative z-10 w-24 h-24 rounded-full flex items-center justify-center shadow-md transition-colors duration-300 ${meta.circle}`}
          >
            {status === 'thinking' || status === 'connecting' ? (
              <Loader2 className="w-9 h-9 animate-spin" />
            ) : status === 'speaking' ? (
              <div className="flex items-center gap-1 h-7">
                <span className="w-1.5 bg-white rounded-full animate-eq-1" />
                <span className="w-1.5 bg-white rounded-full animate-eq-2" />
                <span className="w-1.5 bg-white rounded-full animate-eq-3" />
                <span className="w-1.5 bg-white rounded-full animate-eq-4" />
              </div>
            ) : (
              <Mic className="w-9 h-9" />
            )}
          </div>
        </div>

        <h2 className="text-lg font-semibold text-[#1E2421]">
          Aria · Aura Skincare Support
        </h2>
        <p className="mt-1 text-sm text-stone-500 max-w-md">{meta.sub}</p>

        {/* Live mic level meter */}
        {inCall && (
          <div className="mt-4 w-56 flex items-center gap-2">
            <Volume2 className="w-3.5 h-3.5 text-stone-400 shrink-0" />
            <div className="flex-1 h-1.5 rounded-full bg-stone-100 overflow-hidden">
              <div
                className="h-full bg-emerald-500 rounded-full transition-all duration-75"
                style={{ width: `${Math.round(micLevel * 100)}%` }}
              />
            </div>
          </div>
        )}

        {silenceWarning && (
          <p className="mt-3 text-xs font-medium text-amber-700 bg-amber-50 border border-amber-200 px-3 py-1 rounded-full">
            {silenceWarning}
          </p>
        )}

        {/* Primary Call Controls */}
        <div className="mt-6 flex items-center gap-3">
          {!inCall ? (
            <button
              type="button"
              disabled={status === 'connecting'}
              onClick={onStartCall}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#2D5A52] hover:bg-[#234842] disabled:opacity-60 text-white font-semibold text-sm shadow-sm transition cursor-pointer"
            >
              <Phone className="w-4 h-4" />
              {status === 'connecting' ? 'Connecting…' : 'Start Call'}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onEndCall('user')}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-semibold text-sm shadow-sm transition cursor-pointer"
            >
              <PhoneOff className="w-4 h-4" />
              End Call
            </button>
          )}
        </div>

        {/* Optional quick text input for quiet-room testing */}
        {inCall && (
          <form
            onSubmit={handleSubmit}
            className="mt-5 w-full max-w-md flex items-center gap-2"
          >
            <input
              type="text"
              value={typedText}
              onChange={(e) => setTypedText(e.target.value)}
              placeholder="Optional: type a turn to test without mic…"
              className="flex-1 rounded-xl border border-[#E8E2DA] bg-[#FAF8F5] px-3.5 py-2 text-sm text-[#1E2421] placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-[#2D5A52]/25 focus:border-[#2D5A52]"
            />
            <button
              type="submit"
              className="inline-flex items-center justify-center p-2.5 rounded-xl bg-[#2D5A52] hover:bg-[#234842] text-white transition cursor-pointer"
              title="Send message"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        )}
      </div>
    </div>
  )
}
