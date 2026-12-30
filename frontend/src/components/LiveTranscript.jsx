import { useEffect, useRef } from 'react'
import { Bot, Clock, User, Wrench } from 'lucide-react'

function formatTime(iso) {
  try {
    return new Date(iso).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    })
  } catch {
    return ''
  }
}

export function LiveTranscript({ transcript, toolEvents }) {
  const endRef = useRef(null)

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [transcript.length, toolEvents.length])

  return (
    <div className="bg-white rounded-2xl border border-[#E8E2DA] shadow-sm flex flex-col h-[430px]">
      <div className="px-5 py-3.5 border-b border-[#EFEAE3] flex items-center justify-between">
        <div>
          <h3 className="text-sm font-semibold text-[#1E2421]">
            Live Transcript
          </h3>
          <p className="text-xs text-stone-500">
            Real-time conversation with per-reply response time
          </p>
        </div>
        <span className="text-xs font-medium text-stone-500 bg-stone-100 px-2.5 py-1 rounded-full">
          {transcript.length} {transcript.length === 1 ? 'turn' : 'turns'}
        </span>
      </div>

      <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3">
        {transcript.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center text-stone-400">
            <Bot className="w-8 h-8 mb-2 opacity-50" />
            <p className="text-sm font-medium text-stone-500">
              No active transcript yet
            </p>
            <p className="text-xs mt-1 max-w-xs">
              Click <span className="font-semibold">Start Call</span> and try asking:
              “Where is my order ORD-103?” or “Mera order cancel karna hai.”
            </p>
          </div>
        ) : (
          transcript.map((item) => {
            const isUser = item.role === 'user'
            return (
              <div
                key={item.id}
                className={`flex gap-3 ${isUser ? 'justify-end' : 'justify-start'}`}
              >
                {!isUser && (
                  <div className="w-7 h-7 rounded-full bg-[#2D5A52] text-white flex items-center justify-center shrink-0 mt-0.5">
                    <Bot className="w-3.5 h-3.5" />
                  </div>
                )}

                <div
                  className={`max-w-[80%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
                    isUser
                      ? 'bg-[#2D5A52] text-white rounded-br-sm'
                      : 'bg-[#F5F2ED] text-[#1E2421] rounded-bl-sm border border-[#E8E2DA]'
                  }`}
                >
                  <p>{item.text}</p>
                  <div
                    className={`mt-1.5 flex items-center gap-3 text-[11px] ${
                      isUser ? 'text-teal-100' : 'text-stone-500'
                    }`}
                  >
                    <span>{formatTime(item.timestamp)}</span>
                    {!isUser && item.latency_ms !== null && (
                      <span className="inline-flex items-center gap-1 font-medium text-[#2D5A52]">
                        <Clock className="w-3 h-3" />
                        {(item.latency_ms / 1000).toFixed(2)}s
                      </span>
                    )}
                  </div>
                </div>

                {isUser && (
                  <div className="w-7 h-7 rounded-full bg-stone-200 text-stone-700 flex items-center justify-center shrink-0 mt-0.5">
                    <User className="w-3.5 h-3.5" />
                  </div>
                )}
              </div>
            )
          })
        )}

        {toolEvents.length > 0 && (
          <div className="pt-2 border-t border-dashed border-[#E8E2DA] space-y-1.5">
            {toolEvents.slice(-4).map((evt, idx) => (
              <div
                key={`${evt.tool_name}-${idx}`}
                className="flex items-center gap-2 text-xs bg-amber-50/70 border border-amber-200/70 text-amber-900 rounded-lg px-3 py-1.5"
              >
                <Wrench className="w-3.5 h-3.5 shrink-0 text-amber-700" />
                <span className="font-mono font-semibold">{evt.tool_name}</span>
                <span className="text-amber-800/80 truncate">
                  {evt.result?.ok ? '✓ Success' : evt.result?.error_code || 'Handled'}
                </span>
              </div>
            ))}
          </div>
        )}

        <div ref={endRef} />
      </div>
    </div>
  )
}
