import { Headphones, UserCheck } from 'lucide-react'

export function HandoffCard({ handoff }) {
  if (!handoff) return null

  return (
    <div className="rounded-2xl border border-indigo-200 bg-indigo-50/70 p-4 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0">
            <Headphones className="w-4 h-4" />
          </div>
          <div>
            <h4 className="text-sm font-semibold text-indigo-950">
              Simulated Human Handoff
            </h4>
            <p className="text-[11px] text-indigo-700">
              Context transferred so the customer does not repeat themselves
            </p>
          </div>
        </div>
        <span className="font-mono text-[10px] font-semibold px-2 py-0.5 rounded-full bg-white text-indigo-700 border border-indigo-200">
          {handoff.handoff_id}
        </span>
      </div>

      <div className="mt-3 grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
        <div className="bg-white/90 rounded-xl px-3 py-2 border border-indigo-100">
          <div className="text-[10px] uppercase tracking-wider text-indigo-400 font-semibold">
            Customer
          </div>
          <div className="mt-0.5 font-medium text-indigo-950 flex items-center gap-1">
            <UserCheck className="w-3 h-3 text-indigo-500" />
            {handoff.customer_name || 'Unverified Customer'}
          </div>
        </div>
        <div className="bg-white/90 rounded-xl px-3 py-2 border border-indigo-100">
          <div className="text-[10px] uppercase tracking-wider text-indigo-400 font-semibold">
            Order ID
          </div>
          <div className="mt-0.5 font-mono font-semibold text-indigo-950">
            {handoff.order_id || '—'}
          </div>
        </div>
        <div className="bg-white/90 rounded-xl px-3 py-2 border border-indigo-100">
          <div className="text-[10px] uppercase tracking-wider text-indigo-400 font-semibold">
            Reason
          </div>
          <div className="mt-0.5 font-medium text-indigo-950">
            {handoff.reason}
          </div>
        </div>
      </div>

      <div className="mt-2 bg-white/90 rounded-xl px-3 py-2 border border-indigo-100 text-xs text-indigo-900">
        <span className="text-[10px] uppercase tracking-wider text-indigo-400 font-semibold block mb-0.5">
          Summary for Agent
        </span>
        {handoff.summary}
      </div>
    </div>
  )
}
