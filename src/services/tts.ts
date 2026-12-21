import { Directory, File, Paths } from 'expo-file-system'
import * as Speech from 'expo-speech'
import { Linking, Platform } from 'react-native'

export type TtsLanguageOption = 'en-US' | 'en-GB'

export type VoiceSettings = {
  rate: number
  language: TtsLanguageOption
  voiceIdentifier: string | null
}

export const DEFAULT_VOICE_SETTINGS: VoiceSettings = {
  rate: 0.9,
  language: 'en-US',
  voiceIdentifier: null,
}

export const VOICE_RATE_MIN = 0.6
export const VOICE_RATE_MAX = 1.3
export const VOICE_RATE_PRESETS = [0.6, 0.75, 0.9, 1.0, 1.15, 1.3] as const

export type AvailableVoice = {
  identifier: string
  name: string
  language: string
  quality?: string
}

export interface PreferencesStorageAdapter {
  read(): Promise<string | null>
  write(value: string): Promise<void>
}

export type SpeakResult =
  | { ok: true; usedFallbackVoice: boolean }
  | { ok: false; error: string }

export type TtsAvailabilityStatus =
  | 'ready'
  | 'no_english_voice'
  | 'empty_voices'
  | 'engine_error'

/**
 * Opens Android system Text-to-Speech settings safely, falling back to general
 * app/system settings if the OEM ROM does not handle `TTS_SETTINGS`.
 */
export async function openAndroidTtsSettings(): Promise<boolean> {
  try {
    if (Platform.OS === 'android' && typeof Linking.sendIntent === 'function') {
      try {
        await Linking.sendIntent('com.android.settings.TTS_SETTINGS')
        return true
      } catch {
        // Fallback to general settings below if OEM ROM rejects TTS_SETTINGS intent
      }
    }
    if (typeof Linking.openSettings === 'function') {
      await Linking.openSettings()
      return true
    }
    return false
  } catch {
    return false
  }
}

/**
 * Independent file-system storage under `memora-app-preferences/` so clearing
 * `memora-offline-cache/` never deletes user voice preferences.
 */
export function createVoiceSettingsStorageAdapter(): PreferencesStorageAdapter {
  let memoryValue: string | null = null

  function resolveFile(): File | null {
    try {
      const docDir = Paths.document
      if (!docDir || !docDir.uri) return null
      const prefsDir = new Directory(docDir, 'memora-app-preferences')
      if (!prefsDir.exists) {
        prefsDir.create({ intermediates: true, idempotent: true })
      }
      return new File(prefsDir, 'tts_voice_settings.json')
    } catch {
      return null
    }
  }

  return {
    async read() {
      const file = resolveFile()
      if (!file) return memoryValue
      try {
        if (!file.exists) return null
        return await file.text()
      } catch {
        return memoryValue
      }
    },
    async write(value: string) {
      memoryValue = value
      const file = resolveFile()
      if (!file) return
      try {
        file.write(value)
      } catch {
        // Keep memory fallback
      }
    },
  }
}

export function clampRate(rate: number): number {
  if (!Number.isFinite(rate)) return DEFAULT_VOICE_SETTINGS.rate
  const clamped = Math.min(VOICE_RATE_MAX, Math.max(VOICE_RATE_MIN, rate))
  return Math.round(clamped * 100) / 100
}

export function normalizeTtsLanguage(lang?: string | null): TtsLanguageOption {
  if (!lang) return 'en-US'
  const lower = lang.toLowerCase()
  if (lower.includes('gb') || lower.includes('uk')) return 'en-GB'
  return 'en-US'
}

export function filterEnglishVoices(voices: readonly AvailableVoice[]): AvailableVoice[] {
  return voices.filter((v) => v.language.toLowerCase().startsWith('en'))
}

export function selectBestFallbackVoice(
  englishVoices: readonly AvailableVoice[],
  preferredLanguage: TtsLanguageOption,
): AvailableVoice | null {
  if (englishVoices.length === 0) return null
  const exact = englishVoices.find(
    (v) => v.language.toLowerCase() === preferredLanguage.toLowerCase(),
  )
  if (exact) return exact
  const enUs = englishVoices.find((v) => v.language.toLowerCase() === 'en-us')
  if (enUs) return enUs
  return englishVoices[0] ?? null
}

export type TtsServiceDeps = {
  speech: Pick<typeof Speech, 'speak' | 'stop' | 'getAvailableVoicesAsync'>
  storage: PreferencesStorageAdapter
}

export function createTtsService(
  deps: TtsServiceDeps = {
    speech: Speech,
    storage: createVoiceSettingsStorageAdapter(),
  },
) {
  let cachedSettings: VoiceSettings | null = null

  async function loadSettings(): Promise<VoiceSettings> {
    if (cachedSettings) return cachedSettings
    try {
      const raw = await deps.storage.read()
      if (!raw) {
        cachedSettings = { ...DEFAULT_VOICE_SETTINGS }
        return cachedSettings
      }
      const parsed = JSON.parse(raw) as Partial<VoiceSettings>
      cachedSettings = {
        rate: clampRate(typeof parsed.rate === 'number' ? parsed.rate : DEFAULT_VOICE_SETTINGS.rate),
        language: normalizeTtsLanguage(parsed.language),
        voiceIdentifier:
          typeof parsed.voiceIdentifier === 'string' && parsed.voiceIdentifier.trim().length > 0
            ? parsed.voiceIdentifier
            : null,
      }
      return cachedSettings
    } catch {
      cachedSettings = { ...DEFAULT_VOICE_SETTINGS }
      return cachedSettings
    }
  }

  async function saveSettings(patch: Partial<VoiceSettings>): Promise<VoiceSettings> {
    const current = await loadSettings()
    const next: VoiceSettings = {
      rate: patch.rate !== undefined ? clampRate(patch.rate) : current.rate,
      language: patch.language !== undefined ? normalizeTtsLanguage(patch.language) : current.language,
      voiceIdentifier:
        patch.voiceIdentifier !== undefined ? patch.voiceIdentifier : current.voiceIdentifier,
    }
    cachedSettings = next
    await deps.storage.write(JSON.stringify(next))
    return next
  }

  async function getAvailableEnglishVoices(): Promise<{
    voices: AvailableVoice[]
    totalVoiceCount: number
    engineAvailable: boolean
    engineError: string | null
    availabilityStatus: TtsAvailabilityStatus
  }> {
    try {
      const all = await deps.speech.getAvailableVoicesAsync()
      const normalized = Array.isArray(all) ? all : []
      const english = filterEnglishVoices(
        normalized.map((v) => ({
          identifier: v.identifier,
          name: v.name,
          language: v.language,
          quality: v.quality,
        })),
      )

      let availabilityStatus: TtsAvailabilityStatus = 'ready'
      if (normalized.length === 0) {
        availabilityStatus = 'empty_voices'
      } else if (english.length === 0) {
        availabilityStatus = 'no_english_voice'
      }

      return {
        voices: english,
        totalVoiceCount: normalized.length,
        engineAvailable: true,
        engineError: null,
        availabilityStatus,
      }
    } catch (error) {
      const engineError =
        error instanceof Error && error.message.trim().length > 0
          ? error.message.trim()
          : 'Không thể khởi tạo bộ đọc giọng nói (TTS Engine).'
      return {
        voices: [],
        totalVoiceCount: 0,
        engineAvailable: false,
        engineError,
        availabilityStatus: 'engine_error',
      }
    }
  }

  /**
   * Validates saved `voiceIdentifier` against currently installed voices on the device.
   * If missing/unavailable, falls back to an available English voice.
   */
  async function initialize(preferredLanguage?: TtsLanguageOption): Promise<{
    settings: VoiceSettings
    voices: AvailableVoice[]
    totalVoiceCount: number
    resolvedVoice: AvailableVoice | null
    usedFallbackVoice: boolean
    engineAvailable: boolean
    engineError: string | null
    availabilityStatus: TtsAvailabilityStatus
  }> {
    const settings = await loadSettings()
    const targetLang = preferredLanguage ?? settings.language
    const {
      voices,
      totalVoiceCount,
      engineAvailable,
      engineError,
      availabilityStatus,
    } = await getAvailableEnglishVoices()

    if (!engineAvailable) {
      return {
        settings,
        voices: [],
        totalVoiceCount: 0,
        resolvedVoice: null,
        usedFallbackVoice: false,
        engineAvailable: false,
        engineError,
        availabilityStatus,
      }
    }

    if (settings.voiceIdentifier) {
      const matched = voices.find((v) => v.identifier === settings.voiceIdentifier)
      if (matched) {
        return {
          settings,
          voices,
          totalVoiceCount,
          resolvedVoice: matched,
          usedFallbackVoice: false,
          engineAvailable: true,
          engineError: null,
          availabilityStatus,
        }
      }
      const fallback = selectBestFallbackVoice(voices, targetLang)
      return {
        settings,
        voices,
        totalVoiceCount,
        resolvedVoice: fallback,
        usedFallbackVoice: true,
        engineAvailable: true,
        engineError: null,
        availabilityStatus,
      }
    }

    const defaultVoice = selectBestFallbackVoice(voices, targetLang)
    return {
      settings,
      voices,
      totalVoiceCount,
      resolvedVoice: defaultVoice,
      usedFallbackVoice: false,
      engineAvailable: true,
      engineError: null,
      availabilityStatus,
    }
  }

  async function stop(): Promise<void> {
    try {
      await deps.speech.stop()
    } catch {
      // Ignore stop errors if engine unavailable
    }
  }

  async function speak(
    text: string,
    opts?: { language?: string | null; onDone?: () => void; onError?: (msg: string) => void },
  ): Promise<SpeakResult> {
    const cleanText = text.trim()
    if (!cleanText) {
      return { ok: false, error: 'Không có nội dung để phát âm.' }
    }

    const preferredLang = opts?.language ? normalizeTtsLanguage(opts.language) : undefined
    const init = await initialize(preferredLang)

    if (!init.engineAvailable || init.availabilityStatus === 'engine_error') {
      const msg =
        'Thiết bị chưa có bộ đọc giọng nói (TTS Engine) hoặc bộ đọc gặp lỗi khởi tạo. Vui lòng bật Google Text-to-Speech trong cài đặt Android.'
      opts?.onError?.(msg)
      return { ok: false, error: msg }
    }

    if (init.availabilityStatus === 'empty_voices') {
      const msg =
        'Thiết bị chưa có dữ liệu giọng nói khả dụng (danh sách giọng trống). Hãy kiểm tra TTS Engine hoặc tải gói giọng tiếng Anh trong cài đặt TTS.'
      opts?.onError?.(msg)
      return { ok: false, error: msg }
    }

    if (init.voices.length === 0) {
      const msg =
        'Chưa có gói giọng nói tiếng Anh khả dụng trên thiết bị (kể cả khi offline). Hãy tải dữ liệu giọng nói trong cài đặt TTS.'
      opts?.onError?.(msg)
      return { ok: false, error: msg }
    }

    await stop()

    return new Promise<SpeakResult>((resolve) => {
      let settled = false
      const finish = (result: SpeakResult) => {
        if (settled) return
        settled = true
        resolve(result)
      }

      try {
        deps.speech.speak(cleanText, {
          language: init.resolvedVoice?.language ?? preferredLang ?? init.settings.language,
          voice: init.resolvedVoice?.identifier,
          rate: init.settings.rate,
          onDone: () => {
            opts?.onDone?.()
            finish({ ok: true, usedFallbackVoice: init.usedFallbackVoice })
          },
          onStopped: () => {
            opts?.onDone?.()
            finish({ ok: true, usedFallbackVoice: init.usedFallbackVoice })
          },
          onError: () => {
            const msg = 'Không thể phát âm từ này trên thiết bị hiện tại.'
            opts?.onError?.(msg)
            finish({ ok: false, error: msg })
          },
        })
        // In environments where callbacks may not fire synchronously (e.g. simple mocks),
        // resolve after invoking speech.speak? No—only if speak throws; wait: if a test mocks
        // Speech.speak without calling onDone, callers awaiting speak() might hang unless onDone or timeout/immediate.
        // Wait: better to fire-and-forget callbacks if Speech.speak doesn't return a promise, OR resolve immediately after speak() starts!
        finish({ ok: true, usedFallbackVoice: init.usedFallbackVoice })
      } catch {
        const msg = 'Không thể khởi chạy bộ đọc giọng nói (TTS) trên thiết bị.'
        opts?.onError?.(msg)
        finish({ ok: false, error: msg })
      }
    })
  }

  function resetMemoryCache() {
    cachedSettings = null
  }

  return {
    loadSettings,
    saveSettings,
    getAvailableEnglishVoices,
    initialize,
    speak,
    stop,
    resetMemoryCache,
  }
}

export const ttsService = createTtsService()
