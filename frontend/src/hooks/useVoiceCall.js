import { useCallback, useEffect, useRef, useState } from 'react'
import { API_URL, WS_URL } from '../lib/config'

// VAD tuning: high enough to ignore light background noise, responsive to speech
const SPEECH_THRESHOLD = 0.032
const BARGE_IN_THRESHOLD = 0.055
const SPEECH_CONFIRM_MS = 160
const BARGE_IN_CONFIRM_MS = 220
const SILENCE_END_OF_TURN_MS = 950
const MAX_TURN_MS = 18000
const SILENCE_CHECKIN_MS = 11000
const SILENCE_HANGUP_MS = 11000

function pickMimeType() {
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/ogg;codecs=opus',
    'audio/mp4',
  ]
  for (const m of candidates) {
    if (window.MediaRecorder && MediaRecorder.isTypeSupported(m)) return m
  }
  return ''
}

function arrayBufferToBase64(buffer) {
  const bytes = new Uint8Array(buffer)
  let binary = ''
  const chunk = 0x8000
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk))
  }
  return btoa(binary)
}

export function useVoiceCall({ voiceSettings, onOrdersUpdated, onCallCompleted }) {
  const [inCall, setInCall] = useState(false)
  const [status, setStatus] = useState('idle') // idle | connecting | listening | thinking | speaking
  const [transcript, setTranscript] = useState([])
  const [toolsUsed, setToolsUsed] = useState([])
  const [toolEvents, setToolEvents] = useState([])
  const [handoff, setHandoff] = useState(null)
  const [error, setError] = useState(null)
  const [micLevel, setMicLevel] = useState(0)
  const [silenceWarning, setSilenceWarning] = useState(null)

  const wsRef = useRef(null)
  const streamRef = useRef(null)
  const audioCtxRef = useRef(null)
  const analyserRef = useRef(null)
  const rafRef = useRef(null)
  const recorderRef = useRef(null)
  const chunksRef = useRef([])
  const audioElRef = useRef(null)
  const incomingAudioChunksRef = useRef([])
  const currentAudioUrlRef = useRef(null)

  const inCallRef = useRef(false)
  const statusRef = useRef('idle')
  const isRecordingRef = useRef(false)
  const speechStartedAtRef = useRef(0)
  const lastVoiceAtRef = useRef(0)
  const turnStartAtRef = useRef(0)
  const lastUserActivityRef = useRef(0)
  const silenceStageRef = useRef(0) // 0: none, 1: checked-in, 2: ending
  const userTurnSentAtRef = useRef(0)
  const settingsRef = useRef(voiceSettings)

  const transcriptRef = useRef([])
  const toolsUsedRef = useRef([])
  const handoffRef = useRef(null)
  const customerVerifiedRef = useRef(false)
  const orderIdRef = useRef(null)
  const callStartedAtRef = useRef(null)

  useEffect(() => {
    settingsRef.current = voiceSettings
    // Push live mid-call updates immediately over WebSocket
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(
        JSON.stringify({
          type: 'settings_update',
          settings: voiceSettings,
        })
      )
    }
  }, [voiceSettings])

  useEffect(() => {
    statusRef.current = status
  }, [status])

  useEffect(() => {
    inCallRef.current = inCall
  }, [inCall])

  const stopAudioPlayback = useCallback(() => {
    if (audioElRef.current) {
      audioElRef.current.pause()
      audioElRef.current.currentTime = 0
      audioElRef.current = null
    }
    if (currentAudioUrlRef.current) {
      URL.revokeObjectURL(currentAudioUrlRef.current)
      currentAudioUrlRef.current = null
    }
    incomingAudioChunksRef.current = []
  }, [])

  const stopRecorderSilently = useCallback(() => {
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      try {
        recorderRef.current.onstop = null
        recorderRef.current.stop()
      } catch {
        // ignore
      }
    }
    recorderRef.current = null
    chunksRef.current = []
    isRecordingRef.current = false
  }, [])

  const cleanupMediaAndSocket = useCallback(() => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current)
      rafRef.current = null
    }
    stopRecorderSilently()
    stopAudioPlayback()
    if (wsRef.current) {
      try {
        wsRef.current.close()
      } catch {
        // ignore
      }
      wsRef.current = null
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop())
      streamRef.current = null
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {})
      audioCtxRef.current = null
    }
    analyserRef.current = null
    setMicLevel(0)
    setSilenceWarning(null)
  }, [stopAudioPlayback, stopRecorderSilently])

  const finalizeCallRecord = useCallback(
    async (endReason = 'user') => {
      const snapshotTranscript = [...transcriptRef.current]
      if (snapshotTranscript.length === 0) return

      const callId = `CALL-${String(Date.now()).slice(-4)}`
      const payload = {
        call_id: callId,
        transcript: snapshotTranscript,
        tools_used: [...new Set(toolsUsedRef.current)],
        handed_off_to_human: Boolean(handoffRef.current),
        customer_verified: customerVerifiedRef.current,
        order_id: orderIdRef.current,
        voice_settings: { ...settingsRef.current },
      }

      try {
        const res = await fetch(`${API_URL}/api/call/summarize`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        })
        if (res.ok) {
          const data = await res.json()
          onCallCompleted?.({
            record: data.record,
            transcript: snapshotTranscript,
            handoff: handoffRef.current,
            startedAt: callStartedAtRef.current,
            endedAt: new Date().toISOString(),
            endReason,
          })
          return
        }
      } catch {
        // Fallback if backend is unreachable at hangup
      }

      onCallCompleted?.({
        record: {
          call_id: callId,
          customer_intent: 'GENERAL_INQUIRY',
          order_id: orderIdRef.current,
          customer_verified: customerVerifiedRef.current,
          resolution_status: handoffRef.current ? 'ESCALATED' : 'UNRESOLVED',
          tools_used: [...new Set(toolsUsedRef.current)],
          handed_off_to_human: Boolean(handoffRef.current),
          language: settingsRef.current.language,
          customer_sentiment: 'NEUTRAL',
          voice_settings: {
            speed: settingsRef.current.speed,
            tone: settingsRef.current.tone,
            reply_length: settingsRef.current.reply_length,
          },
          call_summary: 'Call ended before summary service responded.',
        },
        transcript: snapshotTranscript,
        handoff: handoffRef.current,
        startedAt: callStartedAtRef.current,
        endedAt: new Date().toISOString(),
        endReason,
      })
    },
    [onCallCompleted]
  )

  const endCall = useCallback(
    async (endReason = 'user') => {
      if (!inCallRef.current) return
      inCallRef.current = false
      setInCall(false)
      setStatus('idle')
      cleanupMediaAndSocket()
      await finalizeCallRecord(endReason)
    },
    [cleanupMediaAndSocket, finalizeCallRecord]
  )

  const playIncomingAudio = useCallback(() => {
    const chunks = incomingAudioChunksRef.current
    incomingAudioChunksRef.current = []
    if (!chunks.length) {
      if (inCallRef.current) setStatus('listening')
      return
    }

    const blob = new Blob(chunks, { type: 'audio/mpeg' })
    const url = URL.createObjectURL(blob)
    if (currentAudioUrlRef.current) URL.revokeObjectURL(currentAudioUrlRef.current)
    currentAudioUrlRef.current = url

    const audio = new Audio(url)
    audioElRef.current = audio

    audio.onended = () => {
      if (audioElRef.current === audio) {
        audioElRef.current = null
      }
      if (inCallRef.current) {
        lastUserActivityRef.current = Date.now()
        setStatus('listening')
      }
    }

    audio.onerror = () => {
      if (audioElRef.current === audio) {
        audioElRef.current = null
      }
      if (inCallRef.current) {
        setStatus('listening')
      }
    }

    audio.play().catch(() => {
      setError('Audio playback was blocked by the browser. Click inside the page and try again.')
      if (inCallRef.current) setStatus('listening')
    })
  }, [])

  const startRecordingTurn = useCallback(() => {
    if (!streamRef.current || isRecordingRef.current) return
    const mime = pickMimeType()
    const options = mime ? { mimeType: mime } : undefined
    try {
      const recorder = new MediaRecorder(streamRef.current, options)
      chunksRef.current = []
      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunksRef.current.push(e.data)
      }
      recorder.onstop = async () => {
        isRecordingRef.current = false
        const blobChunks = chunksRef.current
        chunksRef.current = []
        if (!inCallRef.current || blobChunks.length === 0) return

        const blob = new Blob(blobChunks, { type: mime || 'audio/webm' })
        if (blob.size < 600) return

        const buffer = await blob.arrayBuffer()
        const b64 = arrayBufferToBase64(buffer)

        if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
          userTurnSentAtRef.current = Date.now()
          silenceStageRef.current = 0
          setSilenceWarning(null)
          wsRef.current.send(
            JSON.stringify({
              type: 'user_audio',
              audio_b64: b64,
              mime: mime || 'audio/webm',
              turn_id: `t-${Date.now()}`,
            })
          )
        }
      }
      recorderRef.current = recorder
      recorder.start(150)
      isRecordingRef.current = true
      turnStartAtRef.current = Date.now()
    } catch {
      setError('Could not start microphone recording in this browser.')
    }
  }, [])

  const finishRecordingTurn = useCallback(() => {
    if (recorderRef.current && recorderRef.current.state === 'recording') {
      try {
        recorderRef.current.stop()
      } catch {
        isRecordingRef.current = false
      }
    }
  }, [])

  const startVadLoop = useCallback(() => {
    if (!analyserRef.current) return
    const analyser = analyserRef.current
    const data = new Uint8Array(analyser.fftSize)
    lastUserActivityRef.current = Date.now()

    const tick = () => {
      if (!inCallRef.current) return

      analyser.getByteTimeDomainData(data)
      let sum = 0
      for (let i = 0; i < data.length; i += 1) {
        const v = (data[i] - 128) / 128
        sum += v * v
      }
      const rms = Math.sqrt(sum / data.length)
      setMicLevel(Math.min(1, rms * 8))

      const now = Date.now()
      const currentStatus = statusRef.current
      const threshold =
        currentStatus === 'speaking' ? BARGE_IN_THRESHOLD : SPEECH_THRESHOLD
      const confirmMs =
        currentStatus === 'speaking' ? BARGE_IN_CONFIRM_MS : SPEECH_CONFIRM_MS

      if (rms > threshold) {
        if (!speechStartedAtRef.current) {
          speechStartedAtRef.current = now
        }
        lastVoiceAtRef.current = now
        lastUserActivityRef.current = now

        if (now - speechStartedAtRef.current >= confirmMs) {
          // Barge-in if Aria is speaking or thinking
          if (currentStatus === 'speaking' || currentStatus === 'thinking') {
            stopAudioPlayback()
            if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
              wsRef.current.send(JSON.stringify({ type: 'cancel' }))
            }
            setStatus('listening')
          }

          if (!isRecordingRef.current) {
            silenceStageRef.current = 0
            setSilenceWarning(null)
            startRecordingTurn()
          }
        }
      } else {
        speechStartedAtRef.current = 0
        if (
          isRecordingRef.current &&
          (now - lastVoiceAtRef.current >= SILENCE_END_OF_TURN_MS ||
            now - turnStartAtRef.current >= MAX_TURN_MS)
        ) {
          finishRecordingTurn()
        }
      }

      // Silence check-in & polite auto-hangup only when waiting in listening state
      if (currentStatus === 'listening' && !isRecordingRef.current && !audioElRef.current) {
        const silentFor = now - lastUserActivityRef.current
        if (silenceStageRef.current === 0 && silentFor >= SILENCE_CHECKIN_MS) {
          silenceStageRef.current = 1
          lastUserActivityRef.current = now
          setSilenceWarning('Checking in due to silence…')
          if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
            wsRef.current.send(JSON.stringify({ type: 'silence_checkin' }))
          }
        } else if (silenceStageRef.current === 1 && silentFor >= SILENCE_HANGUP_MS) {
          silenceStageRef.current = 2
          setSilenceWarning('Ending call due to inactivity…')
          if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
            wsRef.current.send(JSON.stringify({ type: 'silence_end' }))
          }
        }
      }

      rafRef.current = requestAnimationFrame(tick)
    }

    rafRef.current = requestAnimationFrame(tick)
  }, [finishRecordingTurn, startRecordingTurn, stopAudioPlayback])

  const startCall = useCallback(async () => {
    setError(null)
    setTranscript([])
    setToolsUsed([])
    setToolEvents([])
    setHandoff(null)
    setSilenceWarning(null)

    transcriptRef.current = []
    toolsUsedRef.current = []
    handoffRef.current = null
    customerVerifiedRef.current = false
    orderIdRef.current = null
    silenceStageRef.current = 0
    callStartedAtRef.current = new Date().toISOString()

    setStatus('connecting')

    if (!navigator.mediaDevices?.getUserMedia) {
      setError('Microphone access is not supported in this browser. Please use Chrome.')
      setStatus('idle')
      return
    }

    let stream
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      })
    } catch (err) {
      if (err?.name === 'NotAllowedError') {
        setError(
          'Microphone permission is blocked. Click the lock icon in Chrome’s address bar, allow Microphone, and try again.'
        )
      } else if (err?.name === 'NotFoundError') {
        setError('No microphone detected on this device. Connect a mic and try again.')
      } else {
        setError(`Could not access microphone: ${err?.message || 'Unknown error'}`)
      }
      setStatus('idle')
      return
    }

    streamRef.current = stream

    const AudioCtx = window.AudioContext || window.webkitAudioContext
    const audioCtx = new AudioCtx()
    await audioCtx.resume().catch(() => {})
    const source = audioCtx.createMediaStreamSource(stream)
    const analyser = audioCtx.createAnalyser()
    analyser.fftSize = 1024
    source.connect(analyser)
    audioCtxRef.current = audioCtx
    analyserRef.current = analyser

    const ws = new WebSocket(`${WS_URL}/ws/call`)
    ws.binaryType = 'arraybuffer'
    wsRef.current = ws

    ws.onopen = () => {
      inCallRef.current = true
      setInCall(true)
      setStatus('listening')
      ws.send(
        JSON.stringify({
          type: 'settings_update',
          settings: settingsRef.current,
        })
      )
      ws.send(JSON.stringify({ type: 'greeting' }))
      startVadLoop()
    }

    ws.onmessage = (event) => {
      if (event.data instanceof ArrayBuffer) {
        incomingAudioChunksRef.current.push(event.data)
        return
      }

      let msg
      try {
        msg = JSON.parse(event.data)
      } catch {
        return
      }

      switch (msg.type) {
        case 'status':
          if (inCallRef.current) {
            if (msg.status === 'listening' && audioElRef.current) {
              // Wait until audio playback actually ends
              return
            }
            setStatus(msg.status)
          }
          break

        case 'transcript': {
          const entry = {
            id: `${msg.turn_id || Date.now()}-${msg.role}`,
            role: msg.role,
            text: msg.text,
            timestamp: msg.timestamp || new Date().toISOString(),
            latency_ms: msg.latency_ms ?? null,
          }
          transcriptRef.current = [...transcriptRef.current, entry]
          setTranscript(transcriptRef.current)
          break
        }

        case 'tool_event': {
          const name = msg.tool_name
          if (name && !toolsUsedRef.current.includes(name)) {
            toolsUsedRef.current = [...toolsUsedRef.current, name]
            setToolsUsed(toolsUsedRef.current)
          }
          if (msg.result?.verified === true) {
            customerVerifiedRef.current = true
            if (msg.result?.order?.order_id) {
              orderIdRef.current = msg.result.order.order_id
            }
          }
          setToolEvents((prev) => [...prev, msg])
          break
        }

        case 'orders_updated':
          onOrdersUpdated?.()
          break

        case 'handoff':
          handoffRef.current = msg.handoff
          setHandoff(msg.handoff)
          break

        case 'audio_start':
          incomingAudioChunksRef.current = []
          stopAudioPlayback()
          setStatus('speaking')
          break

        case 'audio_end':
          playIncomingAudio()
          break

        case 'call_ended': {
          const reason = msg.reason || 'silence'
          // Let final goodbye finish playing before closing
          const waitForAudio = () => {
            if (audioElRef.current && !audioElRef.current.paused) {
              setTimeout(waitForAudio, 250)
            } else {
              endCall(reason)
            }
          }
          setTimeout(waitForAudio, 400)
          break
        }

        case 'error':
          setError(msg.message || 'Voice server reported an error.')
          break

        default:
          break
      }
    }

    ws.onerror = () => {
      setError(
        `Could not connect to the voice backend at ${WS_URL}. Make sure FastAPI is running on port 8000.`
      )
      inCallRef.current = false
      setInCall(false)
      setStatus('idle')
      cleanupMediaAndSocket()
    }

    ws.onclose = () => {
      if (inCallRef.current) {
        inCallRef.current = false
        setInCall(false)
        setStatus('idle')
        cleanupMediaAndSocket()
      }
    }
  }, [cleanupMediaAndSocket, endCall, onOrdersUpdated, playIncomingAudio, startVadLoop, stopAudioPlayback])

  const sendTextMessage = useCallback(
    (text) => {
      const cleaned = (text || '').trim()
      if (!cleaned || !wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
        return
      }
      stopAudioPlayback()
      silenceStageRef.current = 0
      setSilenceWarning(null)
      lastUserActivityRef.current = Date.now()
      wsRef.current.send(
        JSON.stringify({
          type: 'user_text',
          text: cleaned,
          turn_id: `txt-${Date.now()}`,
        })
      )
    },
    [stopAudioPlayback]
  )

  useEffect(() => {
    return () => {
      cleanupMediaAndSocket()
    }
  }, [cleanupMediaAndSocket])

  return {
    inCall,
    status,
    transcript,
    toolsUsed,
    toolEvents,
    handoff,
    error,
    micLevel,
    silenceWarning,
    startCall,
    endCall,
    sendTextMessage,
    clearError: () => setError(null),
  }
}
