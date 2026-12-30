import { useCallback, useEffect, useState } from 'react'
import { BarChart3, CheckCircle2, History, PhoneCall, Sparkles } from 'lucide-react'
import { CallHistory } from './components/CallHistory'
import { CallStage } from './components/CallStage'
import { ControlPanel } from './components/ControlPanel'
import { HandoffCard } from './components/HandoffCard'
import { LiveTranscript } from './components/LiveTranscript'
import { TestHelper } from './components/TestHelper'
import { useVoiceCall } from './hooks/useVoiceCall'
import { API_URL, FALLBACK_VOICES } from './lib/config'
import {
  appendCallToHistory,
  loadCallHistory,
  loadVoiceSettings,
  resetVoiceSettingsStorage,
  saveCallHistory,
  saveVoiceSettings,
} from './lib/storage'

const TABS = [
  { id: 'call', label: 'Live Call', icon: PhoneCall },
  { id: 'history', label: 'Call History', icon: History },
  { id: 'dashboard', label: 'Manager Dashboard', icon: BarChart3 },
]

export default function App() {
  const [activeTab, setActiveTab] = useState('call')
  const [voiceSettings, setVoiceSettings] = useState(() => loadVoiceSettings())
  const [voices, setVoices] = useState(FALLBACK_VOICES)
  const [callHistory, setCallHistory] = useState(() => loadCallHistory())
  const [orders, setOrders] = useState([])
  const [lastSavedCallId, setLastSavedCallId] = useState(null)
  const [selectedHistoryId, setSelectedHistoryId] = useState(null)

  const fetchOrders = useCallback(async () => {
    try {
      const res = await fetch(`${API_URL}/api/orders`)
      if (res.ok) {
        const data = await res.json()
        setOrders(data.orders || [])
      }
    } catch {
      // Handled gracefully in UI
    }
  }, [])

  const fetchVoices = useCallback(async () => {
    try {
      const res = await fetch(`${API_URL}/api/voices`)
      if (res.ok) {
        const data = await res.json()
        if (Array.isArray(data.voices) && data.voices.length > 0) {
          setVoices(data.voices)
        }
      }
    } catch {
      // Keep fallback voices
    }
  }, [])

  useEffect(() => {
    fetchOrders()
    fetchVoices()
  }, [fetchOrders, fetchVoices])

  const handleResetDemoData = useCallback(async () => {
    const res = await fetch(`${API_URL}/api/orders/reset`, { method: 'POST' })
    if (!res.ok) throw new Error('Reset failed')
    const data = await res.json()
    setOrders(data.orders || [])
  }, [])

  const handleSettingsChange = useCallback((next) => {
    setVoiceSettings(next)
    saveVoiceSettings(next)
  }, [])

  const handleSettingsReset = useCallback(() => {
    const defaults = resetVoiceSettingsStorage()
    setVoiceSettings(defaults)
  }, [])

  const handleCallCompleted = useCallback((entry) => {
    const updated = appendCallToHistory(entry)
    setCallHistory(updated)
    setLastSavedCallId(entry.record?.call_id || null)
  }, [])

  const handleClearHistory = useCallback(() => {
    saveCallHistory([])
    setCallHistory([])
    setSelectedHistoryId(null)
    setLastSavedCallId(null)
  }, [])

  const openCallInHistory = useCallback((callId) => {
    setSelectedHistoryId(callId)
    setActiveTab('history')
    setLastSavedCallId(null)
  }, [])

  const call = useVoiceCall({
    voiceSettings,
    onOrdersUpdated: fetchOrders,
    onCallCompleted: handleCallCompleted,
  })

  return (
    <div className="min-h-screen flex flex-col bg-[#F8F6F3]">
      {/* Header */}
      <header className="sticky top-0 z-20 bg-white/90 backdrop-blur border-b border-[#E8E2DA]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#2D5A52] text-white flex items-center justify-center shadow-sm">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <h1 className="text-sm font-bold tracking-tight text-[#1E2421]">
                Aura Skincare <span className="text-[#2D5A52]">· Aria</span>
              </h1>
              <p className="text-[11px] text-stone-500">
                AI Voice Support Agent &amp; Control Panel
              </p>
            </div>
          </div>

          <nav className="flex items-center gap-1 bg-[#F3EFEA] p-1 rounded-xl border border-[#E8E2DA]">
            {TABS.map(({ id, label, icon: Icon }) => {
              const active = activeTab === id
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setActiveTab(id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                    active
                      ? 'bg-white text-[#2D5A52] shadow-sm'
                      : 'text-stone-600 hover:text-[#1E2421]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">{label}</span>
                  {id === 'history' && callHistory.length > 0 && (
                    <span className="ml-0.5 text-[10px] px-1.5 py-0.2 bg-[#2D5A52]/10 text-[#2D5A52] rounded-full">
                      {callHistory.length}
                    </span>
                  )}
                </button>
              )
            })}
          </nav>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6">
        {activeTab === 'call' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-7 space-y-6">
              {lastSavedCallId && !call.inCall && (
                <div className="flex items-center justify-between gap-3 rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-2.5 text-xs text-emerald-900">
                  <span className="flex items-center gap-2 font-medium">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    Call <span className="font-mono font-bold">{lastSavedCallId}</span> saved
                    with transcript &amp; structured record.
                  </span>
                  <button
                    type="button"
                    onClick={() => openCallInHistory(lastSavedCallId)}
                    className="font-semibold text-[#2D5A52] hover:underline cursor-pointer shrink-0"
                  >
                    Open record →
                  </button>
                </div>
              )}

              <CallStage
                inCall={call.inCall}
                status={call.status}
                micLevel={call.micLevel}
                silenceWarning={call.silenceWarning}
                error={call.error}
                onStartCall={call.startCall}
                onEndCall={call.endCall}
                onSendText={call.sendTextMessage}
                onClearError={call.clearError}
              />

              {call.handoff && <HandoffCard handoff={call.handoff} />}

              <LiveTranscript
                transcript={call.transcript}
                toolEvents={call.toolEvents}
              />
            </div>

            <div className="lg:col-span-5 space-y-6">
              <ControlPanel
                settings={voiceSettings}
                voices={voices}
                inCall={call.inCall}
                onChange={handleSettingsChange}
                onReset={handleSettingsReset}
              />
              <TestHelper
                orders={orders}
                onResetDemoData={handleResetDemoData}
              />
            </div>
          </div>
        )}

        {activeTab === 'history' && (
          <CallHistory
            history={callHistory}
            initialSelectedId={selectedHistoryId}
            onClearHistory={handleClearHistory}
          />
        )}

        {activeTab === 'dashboard' && (
          <div className="bg-white rounded-2xl border border-[#E8E2DA] shadow-sm p-8 text-center text-stone-500 text-sm">
            Manager Dashboard (Section 4) will be wired in Step 6.
          </div>
        )}
      </main>
    </div>
  )
}
