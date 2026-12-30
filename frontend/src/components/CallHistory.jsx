import { useEffect, useState } from 'react'
import {
  Check,
  Clock,
  Copy,
  FileJson,
  History,
  Trash2,
  Wrench,
} from 'lucide-react'
import { HandoffCard } from './HandoffCard'

const RES_BADGE = {
  RESOLVED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  ESCALATED: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  UNRESOLVED: 'bg-amber-50 text-amber-700 border-amber-200',
  ABANDONED: 'bg-stone-100 text-stone-600 border-stone-200',
}

function formatDateTime(iso) {
  try {
    return new Date(iso).toLocaleString([], {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    })
  } catch {
    return ''
  }
}

export function CallHistory({ history, initialSelectedId, onClearHistory }) {
  const [selectedId, setSelectedId] = useState(
    initialSelectedId || history[0]?.record?.call_id || null
  )
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    if (initialSelectedId) {
      setSelectedId(initialSelectedId)
    } else if (!selectedId && history[0]?.record?.call_id) {
      setSelectedId(history[0].record.call_id)
    }
  }, [history, initialSelectedId, selectedId])

  const selected =
    history.find((h) => h.record?.call_id === selectedId) || history[0] || null

  const handleCopyJson = async () => {
    if (!selected?.record) return
    try {
      await navigator.clipboard.writeText(
        JSON.stringify(selected.record, null, 2)
      )
      setCopied(true)
      setTimeout(() => setCopied(false), 1800)
    } catch {
      // ignore
    }
  }

  if (history.length === 0) {
    return (
      <div className="bg-white rounded-2xl border border-[#E8E2DA] shadow-sm p-12 text-center">
        <History className="w-10 h-10 text-stone-300 mx-auto mb-3" />
        <h3 className="text-base font-semibold text-[#1E2421]">
          No saved calls yet
        </h3>
        <p className="text-sm text-stone-500 mt-1 max-w-sm mx-auto">
          Complete a call on the <span className="font-semibold">Live Call</span> tab and
          its full timestamped transcript, tools used, and structured JSON record will be
          saved here across page refreshes.
        </p>
      </div>
    )
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left list */}
      <div className="lg:col-span-4 bg-white rounded-2xl border border-[#E8E2DA] shadow-sm overflow-hidden">
        <div className="px-4 py-3.5 border-b border-[#EFEAE3] flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-[#1E2421]">
              Past Calls ({history.length})
            </h3>
            <p className="text-[11px] text-stone-500">Saved in localStorage</p>
          </div>
          <button
            type="button"
            onClick={onClearHistory}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium text-stone-500 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
            title="Clear call history"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Clear
          </button>
        </div>

        <div className="divide-y divide-[#F3EFEA] max-h-[620px] overflow-y-auto">
          {history.map((entry) => {
            const rec = entry.record || {}
            const active = selected?.record?.call_id === rec.call_id
            return (
              <button
                key={rec.call_id}
                type="button"
                onClick={() => setSelectedId(rec.call_id)}
                className={`w-full text-left px-4 py-3 transition cursor-pointer ${
                  active ? 'bg-[#2D5A52]/6 border-l-2 border-l-[#2D5A52]' : 'hover:bg-[#FAF8F5]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-bold text-[#1E2421]">
                    {rec.call_id}
                  </span>
                  <span
                    className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${
                      RES_BADGE[rec.resolution_status] || RES_BADGE.UNRESOLVED
                    }`}
                  >
                    {rec.resolution_status}
                  </span>
                </div>
                <div className="mt-1 text-xs font-medium text-stone-700 truncate">
                  {rec.customer_intent}
                  {rec.order_id ? ` · ${rec.order_id}` : ''}
                </div>
                <div className="mt-1 flex items-center justify-between text-[11px] text-stone-400">
                  <span>{rec.language || 'English'}</span>
                  <span>{formatDateTime(entry.endedAt || entry.startedAt)}</span>
                </div>
              </button>
            )
          })}
        </div>
      </div>

      {/* Right detail */}
      {selected && (
        <div className="lg:col-span-8 space-y-5">
          <div className="bg-white rounded-2xl border border-[#E8E2DA] shadow-sm p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-base font-bold font-mono text-[#1E2421]">
                    {selected.record.call_id}
                  </h3>
                  <span
                    className={`text-[10px] font-semibold px-2.5 py-0.5 rounded-full border ${
                      RES_BADGE[selected.record.resolution_status] || RES_BADGE.UNRESOLVED
                    }`}
                  >
                    {selected.record.resolution_status}
                  </span>
                </div>
                <p className="text-xs text-stone-500 mt-1">
                  {formatDateTime(selected.endedAt || selected.startedAt)} ·{' '}
                  {selected.record.customer_intent} · {selected.record.language} · Sentiment:{' '}
                  <span className="font-semibold text-stone-700">
                    {selected.record.customer_sentiment}
                  </span>
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(selected.record.tools_used || []).map((t) => (
                  <span
                    key={t}
                    className="inline-flex items-center gap-1 text-[11px] font-mono bg-amber-50 text-amber-800 border border-amber-200 px-2 py-0.5 rounded-md"
                  >
                    <Wrench className="w-3 h-3" />
                    {t}
                  </span>
                ))}
              </div>
            </div>

            <div className="rounded-xl bg-[#FAF8F5] border border-[#EFEAE3] px-4 py-3 text-sm text-[#1E2421]">
              {selected.record.call_summary}
            </div>

            {selected.handoff && <HandoffCard handoff={selected.handoff} />}
          </div>

          {/* Structured JSON Record */}
          <div className="bg-white rounded-2xl border border-[#E8E2DA] shadow-sm overflow-hidden">
            <div className="px-5 py-3 border-b border-[#EFEAE3] flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#1E2421]">
                <FileJson className="w-4 h-4 text-[#2D5A52]" />
                Structured Call Record (JSON)
              </div>
              <button
                type="button"
                onClick={handleCopyJson}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold border border-[#E8E2DA] hover:bg-stone-50 text-stone-700 cursor-pointer"
              >
                {copied ? (
                  <>
                    <Check className="w-3 h-3 text-emerald-600" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="w-3 h-3" />
                    Copy JSON
                  </>
                )}
              </button>
            </div>
            <pre className="p-4 text-xs font-mono bg-[#1E2421] text-[#E6ECE9] overflow-x-auto leading-relaxed">
              {JSON.stringify(selected.record, null, 2)}
            </pre>
          </div>

          {/* Full Transcript */}
          <div className="bg-white rounded-2xl border border-[#E8E2DA] shadow-sm overflow-hidden">
            <div className="px-5 py-3 border-b border-[#EFEAE3] text-xs font-semibold text-[#1E2421]">
              Full Timestamped Transcript ({selected.transcript?.length || 0} turns)
            </div>
            <div className="divide-y divide-[#F3EFEA] max-h-[340px] overflow-y-auto">
              {(selected.transcript || []).map((t, idx) => (
                <div key={t.id || idx} className="px-5 py-3 text-sm flex gap-3">
                  <span
                    className={`text-[10px] font-bold uppercase tracking-wider w-14 shrink-0 pt-0.5 ${
                      t.role === 'user' ? 'text-stone-500' : 'text-[#2D5A52]'
                    }`}
                  >
                    {t.role === 'user' ? 'Caller' : 'Aria'}
                  </span>
                  <div className="flex-1">
                    <p className="text-[#1E2421]">{t.text}</p>
                    <div className="mt-1 flex items-center gap-3 text-[11px] text-stone-400">
                      <span>{new Date(t.timestamp).toLocaleTimeString()}</span>
                      {t.latency_ms !== null && t.latency_ms !== undefined && (
                        <span className="inline-flex items-center gap-1 text-[#2D5A52] font-medium">
                          <Clock className="w-3 h-3" />
                          {(t.latency_ms / 1000).toFixed(2)}s
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
