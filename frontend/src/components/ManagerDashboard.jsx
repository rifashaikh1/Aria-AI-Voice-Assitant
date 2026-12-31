import {
  AlertTriangle,
  ArrowUpRight,
  BarChart3,
  CheckCircle2,
  Clock,
  Globe,
  Headphones,
  PhoneCall,
} from 'lucide-react'

function countBy(items, getKey) {
  const map = new Map()
  for (const item of items) {
    const key = getKey(item) || 'UNKNOWN'
    map.set(key, (map.get(key) || 0) + 1)
  }
  return Array.from(map.entries())
    .map(([label, count]) => ({ label, count }))
    .sort((a, b) => b.count - a.count)
}

function formatIntent(intent) {
  return String(intent || 'GENERAL_INQUIRY')
    .replace(/_/g, ' ')
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase())
}

const SENTIMENT_STYLE = {
  POSITIVE: 'bg-emerald-500',
  NEUTRAL: 'bg-stone-400',
  NEGATIVE: 'bg-rose-500',
}

export function ManagerDashboard({ history, onOpenCall }) {
  const totalCalls = history.length

  if (totalCalls === 0) {
    return (
      <div className="bg-white rounded-2xl border border-[#E8E2DA] shadow-sm p-12 text-center">
        <BarChart3 className="w-10 h-10 text-stone-300 mx-auto mb-3" />
        <h3 className="text-base font-semibold text-[#1E2421]">
          Manager Dashboard is waiting for calls
        </h3>
        <p className="text-sm text-stone-500 mt-1 max-w-md mx-auto">
          Complete a few calls on the <span className="font-semibold">Live Call</span> tab
          to see resolution rate, top call reasons, language &amp; sentiment breakdowns,
          average latency, and the follow-up queue.
        </p>
      </div>
    )
  }

  const resolvedCount = history.filter(
    (h) => h.record?.resolution_status === 'RESOLVED'
  ).length
  const resolutionRate = Math.round((resolvedCount / totalCalls) * 100)

  const handoffCalls = history.filter(
    (h) =>
      h.record?.handed_off_to_human === true ||
      h.record?.resolution_status === 'ESCALATED'
  )
  const handoffRate = Math.round((handoffCalls.length / totalCalls) * 100)

  const latencies = []
  for (const entry of history) {
    for (const turn of entry.transcript || []) {
      if (
        turn.role === 'assistant' &&
        typeof turn.latency_ms === 'number' &&
        turn.latency_ms > 0
      ) {
        latencies.push(turn.latency_ms)
      }
    }
  }
  const avgLatencySec =
    latencies.length > 0
      ? (latencies.reduce((a, b) => a + b, 0) / latencies.length / 1000).toFixed(2)
      : '—'

  const topReasons = countBy(history, (h) => h.record?.customer_intent)
  const languageSplit = countBy(history, (h) => h.record?.language || 'English')
  const sentimentSplit = countBy(
    history,
    (h) => h.record?.customer_sentiment || 'NEUTRAL'
  )

  const followUpQueue = history.filter(
    (h) =>
      h.record?.handed_off_to_human === true ||
      h.record?.resolution_status !== 'RESOLVED'
  )

  return (
    <div className="space-y-6">
      {/* Header banner */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[#1E2421]">
            Support Manager Dashboard
          </h2>
          <p className="text-xs text-stone-500">
            Live metrics computed from {totalCalls} saved call{' '}
            {totalCalls === 1 ? 'record' : 'records'}
          </p>
        </div>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard
          icon={PhoneCall}
          label="Calls Handled"
          value={String(totalCalls)}
          sub="Total completed calls"
          accent="bg-[#2D5A52]/10 text-[#2D5A52]"
        />
        <KpiCard
          icon={CheckCircle2}
          label="Share Resolved"
          value={`${resolutionRate}%`}
          sub={`${resolvedCount} of ${totalCalls} resolved by Aria`}
          accent="bg-emerald-50 text-emerald-700"
        />
        <KpiCard
          icon={Headphones}
          label="Human Handoffs"
          value={`${handoffCalls.length}`}
          sub={`${handoffRate}% escalated to specialist`}
          accent="bg-indigo-50 text-indigo-700"
        />
        <KpiCard
          icon={Clock}
          label="Avg Response Time"
          value={avgLatencySec === '—' ? '—' : `${avgLatencySec}s`}
          sub={
            latencies.length > 0
              ? `Across ${latencies.length} Aria replies`
              : 'No latency samples yet'
          }
          accent="bg-amber-50 text-amber-700"
        />
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Top Reasons */}
        <div className="lg:col-span-6 bg-white rounded-2xl border border-[#E8E2DA] shadow-sm p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-semibold text-[#1E2421]">
              Top Call Reasons
            </h3>
            <span className="text-[11px] text-stone-400">By intent</span>
          </div>
          <div className="space-y-3">
            {topReasons.map((item) => {
              const pct = Math.round((item.count / totalCalls) * 100)
              return (
                <div key={item.label}>
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="font-medium text-stone-700">
                      {formatIntent(item.label)}
                    </span>
                    <span className="font-mono text-stone-500">
                      {item.count} ({pct}%)
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-stone-100 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#2D5A52] transition-all duration-300"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              )
            })}
          </div>
        </div>

        {/* Language & Sentiment */}
        <div className="lg:col-span-6 grid grid-cols-1 sm:grid-cols-2 gap-6">
          <div className="bg-white rounded-2xl border border-[#E8E2DA] shadow-sm p-5">
            <div className="flex items-center gap-2 mb-4">
              <Globe className="w-4 h-4 text-[#2D5A52]" />
              <h3 className="text-sm font-semibold text-[#1E2421]">Languages</h3>
            </div>
            <div className="space-y-3">
              {languageSplit.map((item) => {
                const pct = Math.round((item.count / totalCalls) * 100)
                return (
                  <div key={item.label}>
                    <div className="flex justify-between text-xs mb-1">
                      <span className="font-medium text-stone-700">
                        {item.label}
                      </span>
                      <span className="font-mono text-stone-500">{pct}%</span>
                    </div>
                    <div className="h-2 rounded-full bg-stone-100 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-teal-500"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                )
              })}
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-[#E8E2DA] shadow-sm p-5">
            <h3 className="text-sm font-semibold text-[#1E2421] mb-4">
              Customer Sentiment
            </h3>
            <div className="space-y-3">
              {sentimentSplit.map((item) => {
                const pct = Math.round((item.count / totalCalls) * 100)
                return (
                  <div key={item.label}>
                    <div className="flex justify-between text-xs mb-1">
                      <span className="font-medium text-stone-700">
                        {item.label.charAt(0) + item.label.slice(1).toLowerCase()}
                      </span>
                      <span className="font-mono text-stone-500">
                        {item.count} ({pct}%)
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-stone-100 overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          SENTIMENT_STYLE[item.label] || 'bg-stone-400'
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Follow-up Queue */}
      <div className="bg-white rounded-2xl border border-[#E8E2DA] shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-[#EFEAE3] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-600" />
            <div>
              <h3 className="text-sm font-semibold text-[#1E2421]">
                Calls Needing Follow-Up ({followUpQueue.length})
              </h3>
              <p className="text-[11px] text-stone-500">
                Escalated, unresolved, or abandoned calls requiring manager review
              </p>
            </div>
          </div>
        </div>

        {followUpQueue.length === 0 ? (
          <div className="px-5 py-8 text-center text-xs text-emerald-700 bg-emerald-50/40">
            All calls are resolved — no follow-ups needed right now.
          </div>
        ) : (
          <div className="divide-y divide-[#F3EFEA]">
            {followUpQueue.map((entry) => {
              const rec = entry.record || {}
              return (
                <div
                  key={rec.call_id}
                  className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#FAF8F5] transition"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-[#1E2421]">
                        {rec.call_id}
                      </span>
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200">
                        {rec.resolution_status}
                      </span>
                      {rec.order_id && (
                        <span className="font-mono text-[11px] text-stone-600">
                          {rec.order_id}
                        </span>
                      )}
                      <span className="text-[11px] text-stone-400">
                        {formatIntent(rec.customer_intent)}
                      </span>
                    </div>
                    <p className="text-xs text-stone-600 mt-1 truncate">
                      {rec.call_summary}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => onOpenCall(rec.call_id)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#2D5A52] hover:underline shrink-0 cursor-pointer"
                  >
                    Open transcript
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}

function KpiCard({ icon: Icon, label, value, sub, accent }) {
  return (
    <div className="bg-white rounded-2xl border border-[#E8E2DA] shadow-sm p-5">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold text-stone-500">{label}</span>
        <div className={`w-8 h-8 rounded-xl flex items-center justify-center ${accent}`}>
          <Icon className="w-4 h-4" />
        </div>
      </div>
      <div className="mt-2 text-2xl font-bold tracking-tight text-[#1E2421]">
        {value}
      </div>
      <p className="mt-1 text-[11px] text-stone-400">{sub}</p>
    </div>
  )
}
