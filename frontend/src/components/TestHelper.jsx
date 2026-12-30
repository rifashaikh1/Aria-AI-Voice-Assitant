import { useState } from 'react'
import { Database, Loader2, RotateCcw } from 'lucide-react'

const STATUS_BADGE = {
  Processing: 'bg-amber-50 text-amber-800 border-amber-200',
  Shipped: 'bg-sky-50 text-sky-800 border-sky-200',
  'Out for Delivery': 'bg-indigo-50 text-indigo-800 border-indigo-200',
  Delivered: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  Cancelled: 'bg-rose-50 text-rose-800 border-rose-200 line-through',
}

export function TestHelper({ orders, onResetDemoData }) {
  const [resetting, setResetting] = useState(false)
  const [resetMsg, setResetMsg] = useState(null)

  const handleReset = async () => {
    setResetting(true)
    setResetMsg(null)
    try {
      await onResetDemoData()
      setResetMsg('Original orders restored.')
      setTimeout(() => setResetMsg(null), 2500)
    } catch {
      setResetMsg('Failed to reset demo data.')
    } finally {
      setResetting(false)
    }
  }

  return (
    <div className="bg-white rounded-2xl border border-[#E8E2DA] shadow-sm overflow-hidden">
      <div className="px-5 py-3.5 border-b border-[#EFEAE3] flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-stone-100 text-stone-600 flex items-center justify-center">
            <Database className="w-3.5 h-3.5" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-[#1E2421]">
              Test Helper · Demo Orders
            </h3>
            <p className="text-[11px] text-stone-500">
              Use any Order ID &amp; last 4 phone digits to test Aria
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleReset}
          disabled={resetting}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold text-[#2D5A52] bg-[#2D5A52]/10 hover:bg-[#2D5A52]/15 border border-[#2D5A52]/20 transition cursor-pointer disabled:opacity-60"
        >
          {resetting ? (
            <Loader2 className="w-3 h-3 animate-spin" />
          ) : (
            <RotateCcw className="w-3 h-3" />
          )}
          Reset demo data
        </button>
      </div>

      {resetMsg && (
        <div className="px-5 py-1.5 bg-emerald-50 border-b border-emerald-100 text-[11px] font-medium text-emerald-700">
          {resetMsg}
        </div>
      )}

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-[#FAF8F5] text-[10px] uppercase tracking-wider text-stone-500 border-b border-[#EFEAE3]">
              <th className="px-4 py-2 font-semibold">Order</th>
              <th className="px-3 py-2 font-semibold">Customer</th>
              <th className="px-3 py-2 font-semibold">Digits</th>
              <th className="px-3 py-2 font-semibold">Item</th>
              <th className="px-4 py-2 font-semibold text-right">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F3EFEA] text-xs">
            {orders.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-5 text-center text-stone-400">
                  Start FastAPI on port 8000 to load demo orders.
                </td>
              </tr>
            ) : (
              orders.map((o) => (
                <tr key={o.order_id} className="hover:bg-[#FAF8F5]/70 transition">
                  <td className="px-4 py-2.5 font-mono font-semibold text-[#1E2421] whitespace-nowrap">
                    {o.order_id}
                  </td>
                  <td className="px-3 py-2.5 text-stone-700 whitespace-nowrap">
                    {o.customer}
                  </td>
                  <td className="px-3 py-2.5 font-mono font-semibold text-[#2D5A52] whitespace-nowrap">
                    {o.phone_last4}
                  </td>
                  <td className="px-3 py-2.5 text-stone-600">
                    <div className="truncate max-w-[140px]" title={o.item}>
                      {o.item}
                    </div>
                    <div className="text-[10px] text-stone-400">
                      ₹{o.value} · {o.payment_method}
                    </div>
                  </td>
                  <td className="px-4 py-2.5 text-right whitespace-nowrap">
                    <span
                      className={`inline-block text-[10px] font-semibold px-2 py-0.5 rounded-full border ${
                        STATUS_BADGE[o.status] || 'bg-stone-100 text-stone-700 border-stone-200'
                      }`}
                    >
                      {o.status}
                    </span>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
