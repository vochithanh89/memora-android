import { useLocalSearchParams, useRouter } from 'expo-router'
import { ArrowLeft, Sparkles } from 'lucide-react-native'
import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react'
import { Pressable, Text, View, type TextInput } from 'react-native'
import { aiApi } from '@/api/ai.api'
import { cardsApi } from '@/api/cards.api'
import { decksApi } from '@/api/decks.api'
import {
  AppBanner,
  Button,
  ErrorState,
  IconButton,
  Input,
  LoadingState,
  ScreenContainer,
  UnsavedChangesDialog,
} from '@/components/ui'
import { mapAiError, sanitizeAiAutofillCard } from '@/features/ai/validation'
import { getCachedDeckCard } from '@/features/cards/card-cache'
import {
  mapCardErrorMessage,
  PARTS_OF_SPEECH_SUGGESTIONS,
  validateCardForm,
  type CardFormFieldErrors,
} from '@/features/cards/validation'
import { generateClientReviewId } from '@/features/review/session'
import { useUnsavedChangesGuard } from '@/hooks/useUnsavedChangesGuard'
import { offlineCache } from '@/services/offline-cache'
import { useAuthStore } from '@/stores/auth.store'
import { isOfflineOrNetworkError, useNetworkStore } from '@/stores/network.store'
import { toast } from '@/stores/toast.store'
import { useThemeColors } from '@/theme'

export default function CardFormScreen() {
  const router = useRouter()
  const colors = useThemeColors()
  const userId = useAuthStore((s) => s.user?.id ?? '')
  const params = useLocalSearchParams<{
    deckId?: string | string[]
    cardId?: string | string[]
    language?: string | string[]
  }>()
  const deckId = Array.isArray(params.deckId) ? params.deckId[0] : params.deckId
  const cardId = Array.isArray(params.cardId) ? params.cardId[0] : params.cardId
  const rawLanguage = Array.isArray(params.language) ? params.language[0] : params.language
  const deckLanguage = rawLanguage?.trim() || 'en'
  const isEdit = Boolean(cardId)

  const [word, setWord] = useState('')
  const [meaning, setMeaning] = useState('')
  const [ipa, setIpa] = useState('')
  const [partOfSpeech, setPartOfSpeech] = useState('')
  const [example, setExample] = useState('')
  const [fieldErrors, setFieldErrors] = useState<CardFormFieldErrors>({})
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [successNotice, setSuccessNotice] = useState<string | null>(null)
  const [duplicateWarning, setDuplicateWarning] = useState<string | null>(null)
  const [autofillError, setAutofillError] = useState<string | null>(null)
  const [autofillNotice, setAutofillNotice] = useState<string | null>(null)
  const [isLoadingInitial, setIsLoadingInitial] = useState(isEdit)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [isAutofilling, setIsAutofilling] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [initialValues, setInitialValues] = useState({
    word: '',
    meaning: '',
    ipa: '',
    partOfSpeech: '',
    example: '',
  })

  const wordInputRef = useRef<ComponentRef<typeof TextInput>>(null)
  const submitLockRef = useRef(false)
  const autofillLockRef = useRef(false)
  const mountedRef = useRef(true)

  const isDirty =
    !isLoadingInitial &&
    (word !== initialValues.word ||
      meaning !== initialValues.meaning ||
      ipa !== initialValues.ipa ||
      partOfSpeech !== initialValues.partOfSpeech ||
      example !== initialValues.example)

  const guard = useUnsavedChangesGuard({
    isDirty,
    isSaving: isSubmitting || isAutofilling,
  })

  function resetFormForNextCard() {
    setWord('')
    setMeaning('')
    setIpa('')
    setPartOfSpeech('')
    setExample('')
    setFieldErrors({})
    setErrorMessage(null)
    setDuplicateWarning(null)
    setAutofillNotice(null)
    setAutofillError(null)
    wordInputRef.current?.focus()
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(() => {
        if (mountedRef.current) {
          wordInputRef.current?.focus()
        }
      })
    }
  }

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

  const loadCardForEdit = useCallback(async () => {
    if (!deckId || !cardId) {
      setLoadError('Thiếu thông tin bộ từ hoặc thẻ cần chỉnh sửa.')
      setIsLoadingInitial(false)
      return
    }

    const cached = getCachedDeckCard(deckId, cardId)
    if (cached) {
      setWord(cached.word)
      setMeaning(cached.meaning)
      setIpa(cached.ipa ?? '')
      setPartOfSpeech(cached.partOfSpeech ?? '')
      setExample(cached.example ?? '')
      setInitialValues({
        word: cached.word,
        meaning: cached.meaning,
        ipa: cached.ipa ?? '',
        partOfSpeech: cached.partOfSpeech ?? '',
        example: cached.example ?? '',
      })
      setIsLoadingInitial(false)
      setLoadError(null)
      return
    }

    setIsLoadingInitial(true)
    setLoadError(null)
    try {
      const list = await decksApi.listDeckCards(deckId)
      if (!mountedRef.current) return
      const found = list.find((c) => c.id === cardId)
      if (!found) {
        setLoadError('Không tìm thấy thẻ trong bộ từ.')
        return
      }
      setWord(found.word)
      setMeaning(found.meaning)
      setIpa(found.ipa ?? '')
      setPartOfSpeech(found.partOfSpeech ?? '')
      setExample(found.example ?? '')
      setInitialValues({
        word: found.word,
        meaning: found.meaning,
        ipa: found.ipa ?? '',
        partOfSpeech: found.partOfSpeech ?? '',
        example: found.example ?? '',
      })
    } catch (err) {
      if (!mountedRef.current) return
      setLoadError(mapCardErrorMessage(err, 'Không thể tải thông tin thẻ.'))
    } finally {
      if (mountedRef.current) {
        setIsLoadingInitial(false)
      }
    }
  }, [cardId, deckId])

  useEffect(() => {
    if (isEdit) {
      void loadCardForEdit()
    }
  }, [isEdit, loadCardForEdit])

  async function handleAutofill() {
    if (autofillLockRef.current || isAutofilling || isSubmitting) return

    const trimmedWord = word.trim()
    if (!trimmedWord) {
      setFieldErrors((prev) => ({
        ...prev,
        word: 'Vui lòng nhập từ vựng trước khi dùng AI.',
      }))
      return
    }

    setFieldErrors((prev) => ({ ...prev, word: undefined }))
    setSuccessNotice(null)
    setAutofillError(null)
    setAutofillNotice(null)
    autofillLockRef.current = true
    setIsAutofilling(true)

    try {
      const res = await aiApi.autofill({ word: trimmedWord, language: deckLanguage })
      if (!mountedRef.current) return
      useNetworkStore.getState().markOnline()

      const cleaned = sanitizeAiAutofillCard(res)
      if (!cleaned) {
        setAutofillError('Dữ liệu AI trả về không hợp lệ. Vui lòng thử lại.')
        return
      }

      if (cleaned.meaning !== undefined) {
        setMeaning(cleaned.meaning)
        setFieldErrors((prev) => ({ ...prev, meaning: undefined }))
      }
      if (cleaned.ipa !== undefined) {
        setIpa(cleaned.ipa)
        setFieldErrors((prev) => ({ ...prev, ipa: undefined }))
      }
      if (cleaned.partOfSpeech !== undefined) {
        setPartOfSpeech(cleaned.partOfSpeech)
        setFieldErrors((prev) => ({ ...prev, partOfSpeech: undefined }))
      }
      if (cleaned.example !== undefined) {
        setExample(cleaned.example)
        setFieldErrors((prev) => ({ ...prev, example: undefined }))
      }

      const quotaText = res.quota
        ? ` (còn ${res.quota.remaining}/${res.quota.limit} lượt AI hôm nay)`
        : ''
      setAutofillNotice(`Đã điền gợi ý từ AI${quotaText}. Bạn có thể chỉnh sửa trước khi lưu.`)
    } catch (err) {
      if (!mountedRef.current) return
      const mapped = mapAiError(err, 'Không thể điền nội dung bằng AI. Vui lòng thử lại.')
      setAutofillError(mapped.message)
    } finally {
      autofillLockRef.current = false
      if (mountedRef.current) {
        setIsAutofilling(false)
      }
    }
  }

  async function handleSubmit(mode: 'back' | 'addAnother' = 'back') {
    if (submitLockRef.current || isSubmitting) return
    if (!deckId) {
      setErrorMessage('Thiếu mã bộ từ.')
      return
    }

    setErrorMessage(null)
    setSuccessNotice(null)
    setDuplicateWarning(null)

    const validation = validateCardForm({ word, meaning, ipa, partOfSpeech, example })
    if (!validation.valid) {
      setFieldErrors(validation.errors)
      return
    }

    setFieldErrors({})
    submitLockRef.current = true
    setIsSubmitting(true)

    try {
      if (isEdit && cardId) {
        await cardsApi.updateCard(cardId, validation.data)
        guard.allowNavigation()
        toast.success('Đã lưu thay đổi thẻ.')
        router.back()
      } else {
        const result = await cardsApi.createCard(deckId, validation.data)
        useNetworkStore.getState().markOnline()
        if (result.duplicates.length > 0 && result.created.length === 0) {
          setDuplicateWarning(
            `Từ "${result.duplicates.join(', ')}" đã tồn tại trong bộ từ và đã được bỏ qua.`,
          )
          return
        }
        if (result.duplicates.length > 0) {
          setDuplicateWarning(
            `Đã tạo ${result.created.length} thẻ; bỏ qua từ trùng: ${result.duplicates.join(', ')}.`,
          )
          return
        }
        if (mode === 'addAnother') {
          resetFormForNextCard()
          setSuccessNotice(`Đã thêm thẻ “${validation.data.word}”`)
          toast.success(`Đã thêm thẻ “${validation.data.word}”`)
          return
        }
        guard.allowNavigation()
        toast.success(`Đã thêm thẻ “${validation.data.word}”`)
        router.back()
      }
    } catch (err) {
      if (isOfflineOrNetworkError(err)) {
        useNetworkStore.getState().markError(err)
        if (!isEdit && userId) {
          try {
            const updatedPending = await offlineCache.enqueueCardCreate(userId, {
              localId: `local-${generateClientReviewId()}`,
              deckId,
              input: validation.data,
              createdAt: new Date().toISOString(),
              status: 'pending',
            })
            useNetworkStore.getState().setPendingCount(updatedPending.length)
            if (mode === 'addAnother') {
              resetFormForNextCard()
              setSuccessNotice('Đã lưu vào hàng đợi offline')
              toast.info('Đã lưu vào hàng đợi offline')
              return
            }
            guard.allowNavigation()
            toast.info('Đã lưu vào hàng đợi offline')
            router.back()
            return
          } catch {
            setErrorMessage('Không thể lưu thẻ vào hàng đợi offline. Vui lòng thử lại.')
            return
          }
        }
        if (isEdit) {
          setErrorMessage('Chỉnh sửa thẻ cần kết nối Internet để tránh xung đột dữ liệu.')
          return
        }
      }

      setErrorMessage(
        mapCardErrorMessage(err, isEdit ? 'Không thể cập nhật thẻ.' : 'Không thể tạo thẻ.'),
      )
    } finally {
      submitLockRef.current = false
      if (mountedRef.current) {
        setIsSubmitting(false)
      }
    }
  }

  return (
    <ScreenContainer keyboardAvoiding>
      <View className="flex-row items-center gap-3">
        <IconButton
          testID="card-form-back"
          accessibilityLabel="Quay lại"
          icon={<ArrowLeft size={20} color={colors.foreground} strokeWidth={2} />}
          onPress={() => guard.handleBackPress(() => router.back())}
        />
        <Text className="text-xl font-bold text-foreground">
          {isEdit ? 'Chỉnh sửa thẻ' : 'Thêm thẻ mới'}
        </Text>
      </View>

      {isLoadingInitial ? (
        <LoadingState testID="card-form-loading" variant="skeleton" />
      ) : loadError ? (
        <ErrorState
          testID="card-form-load-error"
          retryTestID="card-form-retry"
          title="Không thể tải thẻ"
          message={loadError}
          onRetry={() => void loadCardForEdit()}
        />
      ) : (
        <View className="gap-4">
          <Input
            ref={wordInputRef}
            testID="card-form-word-input"
            errorTestID="card-form-word-error"
            label="Từ vựng"
            value={word}
            onChangeText={(value) => {
              setWord(value)
              setAutofillError(null)
              setAutofillNotice(null)
              if (fieldErrors.word) {
                setFieldErrors((prev) => ({ ...prev, word: undefined }))
              }
            }}
            placeholder="Ví dụ: ubiquitous"
            autoCapitalize="none"
            maxLength={100}
            editable={!isSubmitting && !isAutofilling}
            error={fieldErrors.word}
          />

          <Button
            testID="card-form-autofill-button"
            title="Điền bằng AI (Premium)"
            variant="secondary"
            size="sm"
            loading={isAutofilling}
            disabled={isAutofilling || isSubmitting}
            leftIcon={<Sparkles size={16} color={colors.primary} strokeWidth={2} />}
            onPress={() => void handleAutofill()}
          />

          {autofillNotice ? (
            <AppBanner
              testID="card-form-autofill-notice"
              variant="info"
              message={autofillNotice}
            />
          ) : null}

          {autofillError ? (
            <AppBanner
              testID="card-form-autofill-error"
              variant="error"
              message={autofillError}
            />
          ) : null}

          <Input
            testID="card-form-meaning-input"
            errorTestID="card-form-meaning-error"
            label="Nghĩa"
            value={meaning}
            onChangeText={(value) => {
              setMeaning(value)
              if (fieldErrors.meaning) {
                setFieldErrors((prev) => ({ ...prev, meaning: undefined }))
              }
            }}
            placeholder="Ví dụ: có mặt ở khắp mọi nơi"
            multiline
            numberOfLines={3}
            maxLength={500}
            editable={!isSubmitting}
            error={fieldErrors.meaning}
          />

          <Input
            testID="card-form-ipa-input"
            errorTestID="card-form-ipa-error"
            label="Phiên âm IPA (tùy chọn)"
            value={ipa}
            onChangeText={(value) => {
              setIpa(value)
              if (fieldErrors.ipa) {
                setFieldErrors((prev) => ({ ...prev, ipa: undefined }))
              }
            }}
            placeholder="/juːˈbɪk.wɪ.təs/"
            autoCapitalize="none"
            autoCorrect={false}
            maxLength={100}
            editable={!isSubmitting}
            error={fieldErrors.ipa}
          />

          <View className="gap-2">
            <Input
              testID="card-form-pos-input"
              errorTestID="card-form-pos-error"
              label="Loại từ (tùy chọn)"
              value={partOfSpeech}
              onChangeText={(value) => {
                setPartOfSpeech(value)
                if (fieldErrors.partOfSpeech) {
                  setFieldErrors((prev) => ({ ...prev, partOfSpeech: undefined }))
                }
              }}
              placeholder="noun, verb, adjective..."
              autoCapitalize="none"
              autoCorrect={false}
              maxLength={40}
              editable={!isSubmitting}
              error={fieldErrors.partOfSpeech}
            />
            <View className="flex-row flex-wrap gap-1.5">
              {PARTS_OF_SPEECH_SUGGESTIONS.map((pos) => {
                const selected = partOfSpeech.trim().toLowerCase() === pos
                return (
                  <Pressable
                    key={pos}
                    testID={`card-form-pos-chip-${pos}`}
                    accessibilityRole="button"
                    accessibilityLabel={`Loại từ ${pos}`}
                    accessibilityState={{ selected, disabled: isSubmitting }}
                    hitSlop={6}
                    onPress={() => setPartOfSpeech(selected ? '' : pos)}
                    disabled={isSubmitting}
                    className={`min-h-[36px] items-center justify-center rounded-full border px-3 py-1.5 ${
                      selected
                        ? 'border-primary bg-primary-soft'
                        : 'border-border bg-surface'
                    }`}
                  >
                    <Text
                      className={`text-xs font-medium ${
                        selected ? 'text-primary' : 'text-muted'
                      }`}
                    >
                      {pos}
                    </Text>
                  </Pressable>
                )
              })}
            </View>
          </View>

          <Input
            testID="card-form-example-input"
            errorTestID="card-form-example-error"
            label="Ví dụ (tùy chọn)"
            value={example}
            onChangeText={(value) => {
              setExample(value)
              if (fieldErrors.example) {
                setFieldErrors((prev) => ({ ...prev, example: undefined }))
              }
            }}
            placeholder="Ví dụ minh họa cách dùng từ trong câu"
            multiline
            numberOfLines={3}
            maxLength={500}
            editable={!isSubmitting}
            error={fieldErrors.example}
          />

          {successNotice ? (
            <AppBanner
              testID="card-form-success-banner"
              variant="success"
              message={successNotice}
            />
          ) : null}

          {duplicateWarning ? (
            <AppBanner
              testID="card-form-duplicate-banner"
              variant="warning"
              message={duplicateWarning}
            />
          ) : null}

          {errorMessage ? (
            <AppBanner
              testID="card-form-error-banner"
              variant="error"
              message={errorMessage}
            />
          ) : null}

          {isEdit ? (
            <Button
              testID="card-form-submit"
              title="Lưu thay đổi"
              loading={isSubmitting}
              disabled={isSubmitting}
              onPress={() => void handleSubmit('back')}
            />
          ) : (
            <View className="gap-2.5">
              <Button
                testID="card-form-submit"
                title="Thêm thẻ"
                loading={isSubmitting}
                disabled={isSubmitting}
                onPress={() => void handleSubmit('back')}
              />
              <Button
                testID="card-form-submit-add-another"
                title="Lưu & thêm tiếp"
                variant="outline"
                loading={isSubmitting}
                disabled={isSubmitting}
                onPress={() => void handleSubmit('addAnother')}
              />
            </View>
          )}
        </View>
      )}
      <UnsavedChangesDialog
        visible={guard.showDialog}
        loading={isSubmitting}
        onStay={guard.stay}
        onDiscard={() => guard.confirmDiscard(() => router.back())}
      />
    </ScreenContainer>
  )
}
