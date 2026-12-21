import { fireEvent, render, waitFor } from '@testing-library/react-native'
import * as Speech from 'expo-speech'
import React from 'react'
import { Linking, Platform } from 'react-native'
import {
  createTtsService,
  openAndroidTtsSettings,
  ttsService,
  type PreferencesStorageAdapter,
} from '@/services/tts'
import VoiceSettingsScreen from '../../app/profile/voice-settings'

const mockBack = jest.fn()

jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: 'View',
  SafeAreaProvider: 'View',
}))

jest.mock('nativewind', () => ({
  vars: (v: Record<string, string>) => v,
  useColorScheme: () => ({
    colorScheme: 'light',
    toggleColorScheme: jest.fn(),
  }),
}))

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: mockBack }),
}))

jest.mock('expo-speech', () => ({
  speak: jest.fn(),
  stop: jest.fn().mockResolvedValue(undefined),
  getAvailableVoicesAsync: jest.fn().mockResolvedValue([
    { identifier: 'en-us-x-sfg', name: 'English US', language: 'en-US' },
    { identifier: 'en-gb-x-rjs', name: 'English UK', language: 'en-GB' },
  ]),
}))

function makeMemoryPrefsStorage(initial: string | null = null): PreferencesStorageAdapter {
  let value = initial
  return {
    read: jest.fn(async () => value),
    write: jest.fn(async (next: string) => {
      value = next
    }),
  }
}

describe('Android TTS Engine & Voice Availability Remediation', () => {
  beforeEach(() => {
    jest.restoreAllMocks()
    jest.clearAllMocks()
    ttsService.resetMemoryCache()
  })

  it('1. Có English voice: initializes as ready and resolves preferred English voice', async () => {
    const service = createTtsService({
      storage: makeMemoryPrefsStorage(),
      speech: {
        speak: jest.fn(),
        stop: jest.fn().mockResolvedValue(undefined),
        getAvailableVoicesAsync: jest.fn().mockResolvedValue([
          { identifier: 'vi-vn-1', name: 'Vietnamese', language: 'vi-VN' },
          { identifier: 'en-us-1', name: 'English US', language: 'en-US' },
        ]),
      },
    })

    const init = await service.initialize()
    expect(init.engineAvailable).toBe(true)
    expect(init.engineError).toBeNull()
    expect(init.availabilityStatus).toBe('ready')
    expect(init.totalVoiceCount).toBe(2)
    expect(init.voices).toHaveLength(1)
    expect(init.resolvedVoice?.identifier).toBe('en-us-1')
  })

  it('2. Không có English voice: distinguishes missing English voice from engine error', async () => {
    const speakMock = jest.fn()
    const service = createTtsService({
      storage: makeMemoryPrefsStorage(),
      speech: {
        speak: speakMock,
        stop: jest.fn().mockResolvedValue(undefined),
        getAvailableVoicesAsync: jest.fn().mockResolvedValue([
          { identifier: 'vi-vn-1', name: 'Vietnamese', language: 'vi-VN' },
        ]),
      },
    })

    const init = await service.initialize()
    expect(init.engineAvailable).toBe(true)
    expect(init.engineError).toBeNull()
    expect(init.availabilityStatus).toBe('no_english_voice')
    expect(init.totalVoiceCount).toBe(1)
    expect(init.voices).toEqual([])

    const res = await service.speak('resilient')
    expect(res.ok).toBe(false)
    expect(speakMock).not.toHaveBeenCalled()
    if (!res.ok) {
      expect(res.error).toContain('tiếng Anh')
    }
  })

  it('3. TTS Engine initialization failure: surfaces engine_error and engineError without crashing', async () => {
    const service = createTtsService({
      storage: makeMemoryPrefsStorage(),
      speech: {
        speak: jest.fn(),
        stop: jest.fn().mockResolvedValue(undefined),
        getAvailableVoicesAsync: jest.fn().mockRejectedValue(new Error('TTS service bind failed')),
      },
    })

    const init = await service.initialize()
    expect(init.engineAvailable).toBe(false)
    expect(init.availabilityStatus).toBe('engine_error')
    expect(init.engineError).toBe('TTS service bind failed')
    expect(init.voices).toEqual([])

    jest
      .spyOn(Speech, 'getAvailableVoicesAsync')
      .mockRejectedValueOnce(new Error('TTS service bind failed'))

    const { getByTestId, getByText } = await render(<VoiceSettingsScreen />)
    await waitFor(() => expect(getByTestId('voice-settings-unavailable')).toBeTruthy())
    expect(getByText('Bộ đọc giọng nói (TTS Engine) gặp lỗi khởi tạo')).toBeTruthy()
    expect(getByTestId('voice-settings-engine-error-detail')).toBeTruthy()
  })

  it('4. Voice list rỗng: classifies [] as empty_voices distinct from no_english_voice and engine_error', async () => {
    const service = createTtsService({
      storage: makeMemoryPrefsStorage(),
      speech: {
        speak: jest.fn(),
        stop: jest.fn().mockResolvedValue(undefined),
        getAvailableVoicesAsync: jest.fn().mockResolvedValue([]),
      },
    })

    const init = await service.initialize()
    expect(init.engineAvailable).toBe(true)
    expect(init.engineError).toBeNull()
    expect(init.availabilityStatus).toBe('empty_voices')
    expect(init.totalVoiceCount).toBe(0)
    expect(init.voices).toEqual([])

    const speakRes = await service.speak('hello')
    expect(speakRes.ok).toBe(false)
    if (!speakRes.ok) {
      expect(speakRes.error).toContain('danh sách giọng trống')
    }

    jest.spyOn(Speech, 'getAvailableVoicesAsync').mockResolvedValueOnce([])
    const { getByTestId, getByText } = await render(<VoiceSettingsScreen />)
    await waitFor(() => expect(getByTestId('voice-settings-unavailable')).toBeTruthy())
    expect(getByText('Chưa nhận được dữ liệu giọng nói từ thiết bị')).toBeTruthy()
  })

  it('5. Người dùng mở cài đặt TTS, tải voice data và bấm kiểm tra lại để cập nhật danh sách', async () => {
    const originalOs = Platform.OS
    Object.defineProperty(Platform, 'OS', { value: 'android', configurable: true })
    const sendIntentSpy = jest
      .spyOn(Linking, 'sendIntent')
      .mockResolvedValue(undefined as unknown as void)

    const getVoicesSpy = jest
      .spyOn(Speech, 'getAvailableVoicesAsync')
      .mockResolvedValueOnce([{ identifier: 'vi-vn-1', name: 'Vietnamese', language: 'vi-VN' }] as never)
      .mockResolvedValueOnce([
        { identifier: 'vi-vn-1', name: 'Vietnamese', language: 'vi-VN' },
        { identifier: 'en-us-x-sfg', name: 'English US', language: 'en-US' },
      ] as never)

    try {
      const { getByTestId, queryByTestId } = await render(<VoiceSettingsScreen />)
      await waitFor(() => expect(getByTestId('voice-settings-unavailable')).toBeTruthy())

      await fireEvent.press(getByTestId('voice-settings-open-tts-button'))
      expect(sendIntentSpy).toHaveBeenCalledWith('com.android.settings.TTS_SETTINGS')

      await fireEvent.press(getByTestId('voice-settings-refresh-button'))
      await waitFor(() => expect(queryByTestId('voice-settings-unavailable')).toBeNull())
      expect(getByTestId('voice-option-en-us-x-sfg')).toBeTruthy()
      expect(getByTestId('voice-settings-status')).toBeTruthy()
      expect(getVoicesSpy).toHaveBeenCalledTimes(2)
    } finally {
      Object.defineProperty(Platform, 'OS', { value: originalOs, configurable: true })
    }
  })

  it('openAndroidTtsSettings falls back to Linking.openSettings when sendIntent rejects', async () => {
    const originalOs = Platform.OS
    Object.defineProperty(Platform, 'OS', { value: 'android', configurable: true })
    jest.spyOn(Linking, 'sendIntent').mockRejectedValueOnce(new Error('No activity'))
    const openSettingsSpy = jest.spyOn(Linking, 'openSettings').mockResolvedValueOnce(undefined)

    try {
      const ok = await openAndroidTtsSettings()
      expect(ok).toBe(true)
      expect(openSettingsSpy).toHaveBeenCalledTimes(1)
    } finally {
      Object.defineProperty(Platform, 'OS', { value: originalOs, configurable: true })
    }
  })
})
