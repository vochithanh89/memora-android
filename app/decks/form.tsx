import { useLocalSearchParams, useRouter } from 'expo-router'
import { ArrowLeft } from 'lucide-react-native'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Text, View } from 'react-native'
import { decksApi } from '@/api/decks.api'
import {
  Button,
  ErrorState,
  IconButton,
  Input,
  LoadingState,
  ScreenContainer,
} from '@/components/ui'
import {
  mapDeckErrorMessage,
  validateDeckForm,
  type DeckFormFieldErrors,
} from '@/features/decks/validation'
import { useThemeColors } from '@/theme'

export default function DeckFormScreen() {
  const router = useRouter()
  const colors = useThemeColors()
  const params = useLocalSearchParams<{ id?: string | string[] }>()
  const deckId = Array.isArray(params.id) ? params.id[0] : params.id
  const isEdit = Boolean(deckId)

  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [language, setLanguage] = useState('en')
  const [fieldErrors, setFieldErrors] = useState<DeckFormFieldErrors>({})
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [isLoadingInitial, setIsLoadingInitial] = useState(isEdit)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)

  const submitLockRef = useRef(false)
  const mountedRef = useRef(true)

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

  const loadExistingDeck = useCallback(async () => {
    if (!deckId) return
    setIsLoadingInitial(true)
    setLoadError(null)
    try {
      const deck = await decksApi.getDeck(deckId)
      if (!mountedRef.current) return
      setTitle(deck.title)
      setDescription(deck.description ?? '')
      setLanguage(deck.language || 'en')
    } catch (err) {
      if (!mountedRef.current) return
      setLoadError(mapDeckErrorMessage(err, 'Không thể tải thông tin bộ từ.'))
    } finally {
      if (mountedRef.current) {
        setIsLoadingInitial(false)
      }
    }
  }, [deckId])

  useEffect(() => {
    if (isEdit) {
      void loadExistingDeck()
    }
  }, [isEdit, loadExistingDeck])

  async function handleSubmit() {
    if (submitLockRef.current || isSubmitting) return

    setErrorMessage(null)

    const validation = validateDeckForm({ title, description, language })
    if (!validation.valid) {
      setFieldErrors(validation.errors)
      return
    }

    setFieldErrors({})
    submitLockRef.current = true
    setIsSubmitting(true)

    try {
      if (isEdit && deckId) {
        await decksApi.updateDeck(deckId, validation.data)
      } else {
        await decksApi.createDeck(validation.data)
      }
      if (!mountedRef.current) return
      router.back()
    } catch (err) {
      if (!mountedRef.current) return
      setErrorMessage(
        mapDeckErrorMessage(
          err,
          isEdit ? 'Không thể cập nhật bộ từ.' : 'Không thể tạo bộ từ.',
        ),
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
          testID="deck-form-back"
          accessibilityLabel="Quay lại"
          icon={<ArrowLeft size={20} color={colors.foreground} strokeWidth={2} />}
          onPress={() => router.back()}
        />
        <Text className="text-xl font-bold text-foreground">
          {isEdit ? 'Chỉnh sửa bộ từ' : 'Tạo bộ từ mới'}
        </Text>
      </View>

      {isLoadingInitial ? (
        <LoadingState testID="deck-form-loading" variant="skeleton" />
      ) : loadError ? (
        <ErrorState
          testID="deck-form-load-error"
          retryTestID="deck-form-retry"
          title="Không thể tải bộ từ"
          message={loadError}
          onRetry={() => void loadExistingDeck()}
        />
      ) : (
        <View className="gap-4">
          <Input
            testID="deck-form-title-input"
            errorTestID="deck-form-title-error"
            label="Tên bộ từ"
            value={title}
            onChangeText={(value) => {
              setTitle(value)
              if (fieldErrors.title) {
                setFieldErrors((prev) => ({ ...prev, title: undefined }))
              }
            }}
            placeholder="Ví dụ: Từ vựng IELTS chủ đề Công nghệ"
            maxLength={120}
            editable={!isSubmitting}
            error={fieldErrors.title}
          />

          <Input
            testID="deck-form-description-input"
            errorTestID="deck-form-description-error"
            label="Mô tả (tùy chọn)"
            value={description}
            onChangeText={(value) => {
              setDescription(value)
              if (fieldErrors.description) {
                setFieldErrors((prev) => ({ ...prev, description: undefined }))
              }
            }}
            placeholder="Mô tả ngắn về mục tiêu hoặc chủ đề của bộ từ"
            multiline
            numberOfLines={3}
            maxLength={500}
            editable={!isSubmitting}
            error={fieldErrors.description}
          />

          <Input
            testID="deck-form-language-input"
            errorTestID="deck-form-language-error"
            label="Mã ngôn ngữ"
            value={language}
            onChangeText={(value) => {
              setLanguage(value)
              if (fieldErrors.language) {
                setFieldErrors((prev) => ({ ...prev, language: undefined }))
              }
            }}
            placeholder="en"
            autoCapitalize="none"
            autoCorrect={false}
            editable={!isSubmitting}
            error={fieldErrors.language}
          />

          {errorMessage ? (
            <View
              testID="deck-form-error-banner"
              className="rounded-xl border border-destructive/30 bg-destructive/10 p-3.5"
            >
              <Text className="text-sm font-medium text-destructive">{errorMessage}</Text>
            </View>
          ) : null}

          <Button
            testID="deck-form-submit"
            title={isEdit ? 'Lưu thay đổi' : 'Tạo bộ từ'}
            loading={isSubmitting}
            disabled={isSubmitting}
            onPress={() => void handleSubmit()}
          />
        </View>
      )}
    </ScreenContainer>
  )
}
