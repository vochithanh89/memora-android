import { useRouter } from 'expo-router'
import { AlertTriangle, ArrowLeft, CheckCircle2, Circle, RefreshCw, Settings, Volume2 } from 'lucide-react-native'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Pressable, Text, View } from 'react-native'
import {
  Badge,
  Button,
  Card,
  IconButton,
  LoadingState,
  ScreenContainer,
} from '@/components/ui'
import {
  DEFAULT_VOICE_SETTINGS,
  openAndroidTtsSettings,
  ttsService,
  VOICE_RATE_PRESETS,
  type AvailableVoice,
  type TtsAvailabilityStatus,
  type TtsLanguageOption,
  type VoiceSettings,
} from '@/services/tts'
import { useThemeColors } from '@/theme'

const LANGUAGE_OPTIONS: { value: TtsLanguageOption; label: string; hint: string }[] = [
  { value: 'en-US', label: 'Tiếng Anh (Mỹ)', hint: 'en-US' },
  { value: 'en-GB', label: 'Tiếng Anh (Anh)', hint: 'en-GB' },
]

export default function VoiceSettingsScreen() {
  const router = useRouter()
  const colors = useThemeColors()

  const [isLoading, setIsLoading] = useState(true)
  const [isRefreshingVoices, setIsRefreshingVoices] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [settings, setSettings] = useState<VoiceSettings>(DEFAULT_VOICE_SETTINGS)
  const [voices, setVoices] = useState<AvailableVoice[]>([])
  const [engineAvailable, setEngineAvailable] = useState(true)
  const [engineError, setEngineError] = useState<string | null>(null)
  const [availabilityStatus, setAvailabilityStatus] = useState<TtsAvailabilityStatus>('ready')
  const [usedFallbackVoice, setUsedFallbackVoice] = useState(false)
  const [statusMessage, setStatusMessage] = useState<string | null>(null)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const mountedRef = useRef(true)
  const saveLockRef = useRef(false)

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      void ttsService.stop()
    }
  }, [])

  const loadVoiceData = useCallback(async (isRefresh = false) => {
    if (isRefresh) {
      setIsRefreshingVoices(true)
      setStatusMessage(null)
    } else {
      setIsLoading(true)
    }
    setErrorMessage(null)
    const result = await ttsService.initialize()
    if (!mountedRef.current) return
    setSettings(result.settings)
    setVoices(result.voices)
    setEngineAvailable(result.engineAvailable)
    setEngineError(result.engineError)
    setAvailabilityStatus(result.availabilityStatus)
    setUsedFallbackVoice(result.usedFallbackVoice)
    setIsLoading(false)
    setIsRefreshingVoices(false)
    if (isRefresh && result.availabilityStatus === 'ready') {
      setStatusMessage(`Đã tìm thấy ${result.voices.length} giọng tiếng Anh khả dụng trên thiết bị.`)
    }
  }, [])

  useEffect(() => {
    void loadVoiceData(false)
  }, [loadVoiceData])

  async function handleOpenTtsSettings() {
    setErrorMessage(null)
    const opened = await openAndroidTtsSettings()
    if (!mountedRef.current) return
    if (!opened) {
      setErrorMessage(
        'Không thể mở trực tiếp Cài đặt TTS. Vui lòng mở Cài đặt Android → Đầu ra chuyển văn bản thành giọng nói.',
      )
    }
  }

  async function runSaveSettings(
    partial: Partial<VoiceSettings>,
    onSuccess: (next: VoiceSettings) => string,
  ) {
    if (saveLockRef.current || isSaving) return
    saveLockRef.current = true
    setIsSaving(true)
    setStatusMessage(null)
    setErrorMessage(null)
    try {
      const next = await ttsService.saveSettings(partial)
      if (!mountedRef.current) return
      setSettings(next)
      setStatusMessage(onSuccess(next))
    } catch {
      if (!mountedRef.current) return
      setErrorMessage('Không thể lưu cài đặt giọng đọc. Vui lòng thử lại.')
    } finally {
      saveLockRef.current = false
      if (mountedRef.current) {
        setIsSaving(false)
      }
    }
  }

  function handleSelectRate(rate: number) {
    return runSaveSettings(
      { rate },
      (next) => `Đã lưu tốc độ đọc ${next.rate.toFixed(2).replace(/\.?0+$/, '')}x.`,
    )
  }

  function handleSelectLanguage(language: TtsLanguageOption) {
    return runSaveSettings({ language, voiceIdentifier: null }, () => {
      setUsedFallbackVoice(false)
      return `Đã chọn giọng mặc định ${language}.`
    })
  }

  function handleSelectVoice(voiceIdentifier: string | null) {
    return runSaveSettings({ voiceIdentifier }, () => {
      setUsedFallbackVoice(false)
      return 'Đã cập nhật giọng đọc.'
    })
  }

  async function handleTestSpeak() {
    setStatusMessage(null)
    setErrorMessage(null)
    const res = await ttsService.speak('Vocabulary learning with Memora.', {
      language: settings.language,
      onError: (msg) => {
        if (mountedRef.current) setErrorMessage(msg)
      },
    })
    if (!mountedRef.current) return
    if (!res.ok) {
      setErrorMessage(res.error)
    } else if (res.usedFallbackVoice) {
      setStatusMessage('Giọng đã lưu trước đó không còn khả dụng, đã tự chuyển sang giọng tiếng Anh khác.')
    }
  }

  return (
    <ScreenContainer scrollable>
      <View className="flex-row items-center gap-3">
        <IconButton
          testID="voice-settings-back-button"
          accessibilityLabel="Quay lại"
          icon={<ArrowLeft size={20} color={colors.foreground} strokeWidth={2} />}
          onPress={() => router.back()}
        />
        <View className="flex-1">
          <Text className="text-xl font-bold text-foreground">Cài đặt giọng đọc</Text>
          <Text className="text-xs text-muted">
            Tùy chỉnh phát âm tiếng Anh và tốc độ đọc
          </Text>
        </View>
      </View>

      {isLoading ? (
        <LoadingState testID="voice-settings-loading" variant="skeleton" />
      ) : (
        <View className="gap-4 pb-6">
          {!engineAvailable || availabilityStatus !== 'ready' || voices.length === 0 ? (
            <Card testID="voice-settings-unavailable" variant="soft" className="border-warning gap-3">
              <View className="flex-row items-center gap-2">
                <AlertTriangle size={18} color={colors.warning} strokeWidth={2} />
                <Text className="flex-1 text-sm font-semibold text-warning">
                  {availabilityStatus === 'engine_error'
                    ? 'Bộ đọc giọng nói (TTS Engine) gặp lỗi khởi tạo'
                    : availabilityStatus === 'empty_voices'
                      ? 'Chưa nhận được dữ liệu giọng nói từ thiết bị'
                      : 'Chưa có gói giọng nói tiếng Anh'}
                </Text>
              </View>
              <Text className="text-xs leading-5 text-muted">
                {availabilityStatus === 'engine_error'
                  ? 'Thiết bị chưa có hoặc chưa bật bộ đọc TTS (Speech Services by Google), nên ứng dụng chưa thể phát âm trên thiết bị.'
                  : availabilityStatus === 'empty_voices'
                    ? 'TTS Engine chưa trả về danh sách giọng nói nào (có thể bộ đọc chưa sẵn sàng hoặc chưa tải dữ liệu giọng nói).'
                    : 'Thiết bị đã có TTS Engine nhưng chưa có gói giọng nói tiếng Anh (en-US / en-GB). Phát âm hoạt động trực tiếp trên thiết bị, không cần máy chủ.'}
              </Text>
              {availabilityStatus === 'engine_error' && engineError ? (
                <Text testID="voice-settings-engine-error-detail" className="text-xs text-muted">
                  Chi tiết: {engineError}
                </Text>
              ) : null}
              <Text className="text-xs leading-5 text-foreground">
                Hướng dẫn: Cài đặt Android → Hệ thống / Quản lý chung → Ngôn ngữ & nhập liệu → Đầu ra
                chuyển văn bản thành giọng nói → Công cụ ưu tiên (Google) → Cài đặt dữ liệu giọng nói
                → Tiếng Anh.
              </Text>
              <View className="flex-row flex-wrap gap-2">
                <Button
                  testID="voice-settings-open-tts-button"
                  title="Mở cài đặt TTS"
                  variant="outline"
                  size="sm"
                  leftIcon={<Settings size={16} color={colors.foreground} strokeWidth={2} />}
                  onPress={() => void handleOpenTtsSettings()}
                />
                <Button
                  testID="voice-settings-refresh-button"
                  title="Kiểm tra lại"
                  variant="secondary"
                  size="sm"
                  loading={isRefreshingVoices}
                  leftIcon={<RefreshCw size={16} color={colors.primary} strokeWidth={2} />}
                  onPress={() => void loadVoiceData(true)}
                />
              </View>
            </Card>
          ) : null}

          {usedFallbackVoice ? (
            <Card testID="voice-settings-fallback-notice" variant="soft" className="gap-1">
              <Text className="text-xs text-warning">
                Giọng đọc đã lưu trước đó không còn tồn tại trên thiết bị. Hệ thống sẽ tự dùng giọng
                tiếng Anh khả dụng khác.
              </Text>
            </Card>
          ) : null}

          <Card className="gap-3">
            <Text className="text-sm font-semibold text-foreground">Tốc độ đọc</Text>
            <View className="flex-row flex-wrap gap-2">
              {VOICE_RATE_PRESETS.map((rate) => {
                const active = Math.abs(settings.rate - rate) < 0.01
                return (
                  <Pressable
                    key={rate}
                    testID={`voice-rate-${rate}`}
                    accessibilityRole="button"
                    accessibilityLabel={`Tốc độ ${rate}x`}
                    accessibilityState={{ selected: active, disabled: isSaving }}
                    disabled={isSaving}
                    onPress={() => void handleSelectRate(rate)}
                    className={`min-h-[44px] items-center justify-center rounded-lg border px-3.5 py-2 ${
                      active ? 'border-primary bg-primary-soft' : 'border-border bg-background'
                    }`}
                  >
                    <Text
                      className={`text-sm font-semibold ${
                        active ? 'text-primary' : 'text-foreground'
                      }`}
                    >
                      {rate}x
                    </Text>
                  </Pressable>
                )
              })}
            </View>
          </Card>

          <Card className="gap-3">
            <Text className="text-sm font-semibold text-foreground">Ngôn ngữ ưu tiên</Text>
            <View className="gap-2">
              {LANGUAGE_OPTIONS.map((opt) => {
                const active = settings.language === opt.value
                return (
                  <Pressable
                    key={opt.value}
                    testID={`voice-lang-${opt.value}`}
                    accessibilityRole="radio"
                    accessibilityLabel={opt.label}
                    accessibilityState={{ selected: active, disabled: isSaving }}
                    disabled={isSaving}
                    onPress={() => void handleSelectLanguage(opt.value)}
                    className={`flex-row items-center justify-between rounded-xl border p-3.5 ${
                      active ? 'border-primary bg-primary-soft' : 'border-border bg-background'
                    }`}
                  >
                    <View>
                      <Text
                        className={`text-sm font-semibold ${
                          active ? 'text-primary' : 'text-foreground'
                        }`}
                      >
                        {opt.label}
                      </Text>
                      <Text className="text-xs text-muted">{opt.hint}</Text>
                    </View>
                    {active ? (
                      <CheckCircle2 size={18} color={colors.primary} strokeWidth={2.2} />
                    ) : (
                      <Circle size={18} color={colors.muted} strokeWidth={2} />
                    )}
                  </Pressable>
                )
              })}
            </View>
          </Card>

          {voices.length > 0 ? (
            <Card className="gap-3">
              <View className="flex-row items-center justify-between">
                <Text className="text-sm font-semibold text-foreground">Giọng đọc trên thiết bị</Text>
                <Badge label={`${voices.length} giọng`} variant="neutral" />
              </View>
              <View className="gap-2">
                <Pressable
                  testID="voice-option-auto"
                  accessibilityRole="radio"
                  accessibilityLabel="Tự động theo ngôn ngữ ưu tiên"
                  accessibilityState={{
                    selected: settings.voiceIdentifier === null,
                    disabled: isSaving,
                  }}
                  disabled={isSaving}
                  onPress={() => void handleSelectVoice(null)}
                  className={`flex-row items-center justify-between rounded-xl border p-3 ${
                    settings.voiceIdentifier === null
                      ? 'border-primary bg-primary-soft'
                      : 'border-border bg-background'
                  }`}
                >
                  <Text
                    className={`text-sm font-medium ${
                      settings.voiceIdentifier === null ? 'text-primary' : 'text-foreground'
                    }`}
                  >
                    Tự động theo ngôn ngữ ưu tiên
                  </Text>
                  {settings.voiceIdentifier === null ? (
                    <CheckCircle2 size={18} color={colors.primary} strokeWidth={2.2} />
                  ) : (
                    <Circle size={18} color={colors.muted} strokeWidth={2} />
                  )}
                </Pressable>

                {voices.slice(0, 12).map((voice) => {
                  const active = settings.voiceIdentifier === voice.identifier
                  return (
                    <Pressable
                      key={voice.identifier}
                      testID={`voice-option-${voice.identifier}`}
                      accessibilityRole="radio"
                      accessibilityLabel={voice.name || voice.identifier}
                      accessibilityState={{ selected: active, disabled: isSaving }}
                      disabled={isSaving}
                      onPress={() => void handleSelectVoice(voice.identifier)}
                      className={`flex-row items-center justify-between rounded-xl border p-3 ${
                        active ? 'border-primary bg-primary-soft' : 'border-border bg-background'
                      }`}
                    >
                      <View className="flex-1 pr-2">
                        <Text
                          numberOfLines={1}
                          className={`text-sm font-medium ${
                            active ? 'text-primary' : 'text-foreground'
                          }`}
                        >
                          {voice.name || voice.identifier}
                        </Text>
                        <Text className="text-xs text-muted">{voice.language}</Text>
                      </View>
                      {active ? (
                        <CheckCircle2 size={18} color={colors.primary} strokeWidth={2.2} />
                      ) : (
                        <Circle size={18} color={colors.muted} strokeWidth={2} />
                      )}
                    </Pressable>
                  )
                })}
              </View>
            </Card>
          ) : null}

          {errorMessage ? (
            <Card testID="voice-settings-error" variant="soft" className="border-destructive">
              <Text className="text-sm text-destructive">{errorMessage}</Text>
            </Card>
          ) : null}

          {statusMessage ? (
            <Card testID="voice-settings-status" variant="soft">
              <Text className="text-sm text-success">{statusMessage}</Text>
            </Card>
          ) : null}

          <Button
            testID="voice-settings-test-button"
            title="Nghe thử phát âm"
            variant="secondary"
            leftIcon={<Volume2 size={18} color={colors.primary} strokeWidth={2} />}
            onPress={() => void handleTestSpeak()}
          />
        </View>
      )}
    </ScreenContainer>
  )
}
