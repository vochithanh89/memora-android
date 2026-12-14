import { useLocalSearchParams, useRouter } from 'expo-router'
import { ArrowLeft, BookOpen, Crown, FolderPlus } from 'lucide-react-native'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Text, View } from 'react-native'
import { ApiError } from '@/api/errors'
import { libraryApi } from '@/api/library.api'
import { SpeakButton } from '@/features/tts/SpeakButton'
import {
  Badge,
  Button,
  Card,
  ErrorState,
  IconButton,
  LoadingState,
  ScreenContainer,
  SectionHeader,
} from '@/components/ui'
import { useThemeColors } from '@/theme'
import type { LibraryDeck } from '@/types/dashboard'
import type { LibraryCardItem } from '@/types/library'

export default function LibraryDeckDetailScreen() {
  const router = useRouter()
  const colors = useThemeColors()
  const params = useLocalSearchParams<{ id?: string | string[] }>()
  const libraryId = (Array.isArray(params.id) ? params.id[0] : params.id)?.trim() ?? ''

  const [deck, setDeck] = useState<LibraryDeck | null>(null)
  const [cards, setCards] = useState<LibraryCardItem[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [isAdding, setIsAdding] = useState(false)
  const [addError, setAddError] = useState<{ isPremium: boolean; message: string } | null>(null)
  const [addedSuccess, setAddedSuccess] = useState(false)

  const submitLockRef = useRef(false)
  const mountedRef = useRef(true)

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

  const loadDetail = useCallback(async () => {
    if (!libraryId) {
      setError('Mã bộ từ thư viện không hợp lệ.')
      setIsLoading(false)
      return
    }
    setIsLoading(true)
    setError(null)
    try {
      const res = await libraryApi.getLibraryDeck(libraryId)
      if (!mountedRef.current) return
      setDeck(res.deck)
      setCards(res.cards)
    } catch (err) {
      if (!mountedRef.current) return
      if (err instanceof ApiError && (err.isNetworkError || err.isTimeout)) {
        setError('Không thể kết nối tới máy chủ. Vui lòng kiểm tra mạng.')
      } else if (err instanceof ApiError && err.status === 404) {
        setError('Không tìm thấy bộ từ mẫu trong thư viện.')
      } else {
        setError('Không thể tải chi tiết bộ từ thư viện.')
      }
    } finally {
      if (mountedRef.current) {
        setIsLoading(false)
      }
    }
  }, [libraryId])

  useEffect(() => {
    void loadDetail()
  }, [loadDetail])

  async function handleAddDeck() {
    if (!deck || submitLockRef.current || isAdding) return
    submitLockRef.current = true
    setIsAdding(true)
    setAddError(null)
    setAddedSuccess(false)

    try {
      const res = await libraryApi.addLibraryDeck(deck.id)
      if (!mountedRef.current) return
      setDeck((prev) => (prev ? { ...prev, addedDeckId: res.deck.id } : prev))
      setAddedSuccess(true)
    } catch (err) {
      if (!mountedRef.current) return
      if (err instanceof ApiError && (err.status === 402 || err.code === 'premium_required')) {
        setAddError({
          isPremium: true,
          message:
            'Thêm bộ từ từ Thư viện yêu cầu MEMORA Premium. Thời gian dùng thử của bạn đã hết.',
        })
      } else if (err instanceof ApiError && (err.isNetworkError || err.isTimeout)) {
        setAddError({
          isPremium: false,
          message: 'Cần kết nối Internet để thêm bộ từ vào tài khoản.',
        })
      } else {
        setAddError({
          isPremium: false,
          message: err instanceof ApiError ? err.message : 'Không thể thêm bộ từ.',
        })
      }
    } finally {
      submitLockRef.current = false
      if (mountedRef.current) {
        setIsAdding(false)
      }
    }
  }

  return (
    <ScreenContainer>
      <View className="flex-row items-center gap-3">
        <IconButton
          testID="library-detail-back"
          accessibilityLabel="Quay lại"
          icon={<ArrowLeft size={20} color={colors.foreground} strokeWidth={2} />}
          onPress={() => router.back()}
        />
        <Text className="text-xl font-bold text-foreground">Chi tiết bộ từ mẫu</Text>
      </View>

      {isLoading ? (
        <LoadingState testID="library-detail-loading" variant="skeleton" />
      ) : error || !deck ? (
        <ErrorState
          testID="library-detail-error"
          retryTestID="library-detail-retry"
          title="Không thể tải bộ từ"
          message={error ?? 'Không tìm thấy bộ từ.'}
          onRetry={() => void loadDetail()}
        />
      ) : (
        <View className="gap-5">
          <Card variant="elevated" className="gap-3.5">
            <View className="flex-row items-start justify-between gap-2">
              <View className="flex-1 gap-1">
                <Text testID="library-detail-title" className="text-2xl font-bold text-foreground">
                  {deck.title}
                </Text>
                <Text className="text-sm leading-5 text-muted">{deck.description}</Text>
              </View>
              <Badge label={deck.level} variant="primary" />
            </View>

            <View className="flex-row flex-wrap gap-2">
              <Badge label={`${deck.cardCount} thẻ`} variant="neutral" />
              <Badge label={deck.topic} variant="neutral" />
              <Badge label={deck.language.toUpperCase()} variant="neutral" />
              {deck.addedDeckId ? <Badge label="Đã có trong Bộ từ" variant="success" /> : null}
            </View>

            {addedSuccess ? (
              <View
                testID="library-add-success"
                className="rounded-xl border border-success/30 bg-success/10 p-3"
              >
                <Text className="text-xs font-medium text-success">
                  Đã thêm bộ từ vào tài khoản của bạn!
                </Text>
              </View>
            ) : null}

            {addError ? (
              <View
                testID={addError.isPremium ? 'library-premium-error' : 'library-add-error'}
                className="flex-row items-center gap-2.5 rounded-xl border border-destructive/30 bg-destructive/10 p-3"
              >
                {addError.isPremium ? (
                  <Crown size={18} color={colors.destructive} strokeWidth={2} />
                ) : null}
                <Text className="flex-1 text-xs font-medium text-destructive">
                  {addError.message}
                </Text>
              </View>
            ) : null}

            {deck.addedDeckId ? (
              <Button
                testID="library-open-deck-button"
                title="Mở bộ từ của tôi"
                leftIcon={<BookOpen size={18} color={colors.primaryForeground} strokeWidth={2} />}
                onPress={() =>
                  router.push({ pathname: '/decks/[id]', params: { id: deck.addedDeckId! } })
                }
              />
            ) : (
              <Button
                testID="library-add-button"
                title="Thêm vào bộ từ của tôi (Premium)"
                loading={isAdding}
                disabled={isAdding}
                leftIcon={<FolderPlus size={18} color={colors.primaryForeground} strokeWidth={2} />}
                onPress={() => void handleAddDeck()}
              />
            )}
          </Card>

          <View className="gap-3">
            <SectionHeader title={`Danh sách từ vựng (${cards.length})`} />
            <View className="gap-2.5">
              {cards.map((card) => (
                <Card key={card.id} variant="outlined" className="gap-1.5">
                  <View className="flex-row items-start justify-between gap-2">
                    <View className="flex-1">
                      <Text className="text-base font-bold text-foreground">{card.word}</Text>
                      {card.ipa ? <Text className="text-xs text-muted">{card.ipa}</Text> : null}
                    </View>
                    <View className="flex-row items-center gap-1.5">
                      <SpeakButton
                        testID={`library-card-speak-${card.id}`}
                        text={card.word}
                        language={deck.language}
                        size={16}
                      />
                      {card.partOfSpeech ? (
                        <Badge label={card.partOfSpeech} variant="neutral" />
                      ) : null}
                    </View>
                  </View>
                  <Text className="text-sm text-foreground">{card.meaning}</Text>
                  {card.example ? (
                    <Text className="text-xs italic text-muted">{card.example}</Text>
                  ) : null}
                </Card>
              ))}
            </View>
          </View>
        </View>
      )}
    </ScreenContainer>
  )
}
