import { DEFAULT_VOICE_SETTINGS } from './config'

const SETTINGS_KEY = 'aria_voice_settings_v1'
const HISTORY_KEY = 'aria_call_history_v1'

export function loadVoiceSettings() {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY)
    if (!raw) return { ...DEFAULT_VOICE_SETTINGS }
    return { ...DEFAULT_VOICE_SETTINGS, ...JSON.parse(raw) }
  } catch {
    return { ...DEFAULT_VOICE_SETTINGS }
  }
}

export function saveVoiceSettings(settings) {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings))
  } catch {
    // Ignore storage quota errors
  }
}

export function resetVoiceSettingsStorage() {
  try {
    localStorage.removeItem(SETTINGS_KEY)
  } catch {
    // ignore
  }
  return { ...DEFAULT_VOICE_SETTINGS }
}

export function loadCallHistory() {
  try {
    const raw = localStorage.getItem(HISTORY_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

export function saveCallHistory(history) {
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(history))
  } catch {
    // ignore
  }
}

export function appendCallToHistory(callEntry) {
  const existing = loadCallHistory()
  const updated = [callEntry, ...existing].slice(0, 100)
  saveCallHistory(updated)
  return updated
}
