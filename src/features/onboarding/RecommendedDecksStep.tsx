import { useRouter } from 'expo-router'
import { ArrowRight, BookOpen, Check, Layers, Plus, Sparkles } from 'lucide-react-native'
import { useEffect, useRef, useState } from 'react'
import { Text, View } from 'react-native'
import { ApiError, formatApiError } from '@/api/errors'
import { libraryApi } from '@/api/library.api'
import { Badge, Button, Card, EmptyState, ErrorState, LoadingState } from '@/components/ui'
import { useThemeColors } from '@/theme'
import type { LibraryDeck } from '@/types/dashboard'

export type RecommendedDecksStepProps = {
  userName?: string | null
  decks: LibraryDeck[]
  isLoading: boolean
  error: string | null
  onRetry?: () => void
  onFinish: () => void
}

function mapAddDeckError(err: unknown): string {
  if (err instanceof ApiError && (err.status === 402 || err.code === 'premium_required')) {
    return 'Thêm bộ từ từ Thư viện yêu cầu MEMORA Premium.'
  }
  return formatApiError(err, 'Không thể thêm bộ từ.', {
    networkMessage: 'Cần kết nối Internet để thêm bộ từ.',
    timeoutMessage: 'Cần kết nối Internet để thêm bộ từ.',
  })
}

export function RecommendedDecksStep({
  userName,
  decks,
  isLoading,
  error,
  onRetry,
  onFinish,
}: RecommendedDecksStepProps) {
  const router = useRouter()
  const colors = useThemeColors()

  const [deckItems, setDeckItems] = useState<LibraryDeck[]>(() => decks.slice(0, 3))
  const [addingIds, setAddingIds] = useState<Record<string, boolean>>({})
  const [addErrors, setAddErrors] = useState<Record<string, string>>({})

  const addingLockRef = useRef<Set<string>>(new Set())
  const mountedRef = useRef(true)

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

  useEffect(() => {
    setDeckItems(decks.slice(0, 3))
  }, [decks])

  async function handleAddDeck(deck: LibraryDeck) {
    if (deck.addedDeckId || addingLockRef.current.has(deck.id)) return
    addingLockRef.current.add(deck.id)
    setAddingIds((prev) => ({ ...prev, [deck.id]: true }))
    setAddErrors((prev) => {
      const next = { ...prev }
      delete next[deck.id]
      return next
    })

    try {
      const res = await libraryApi.addLibraryDeck(deck.id)
      if (!mountedRef.current) return
      setDeckItems((prev) =>
        prev.map((item) => (item.id === deck.id ? { ...item, addedDeckId: res.deck.id } : item)),
      )
    } catch (err) {
      if (!mountedRef.current) return
      setAddErrors((prev) => ({ ...prev, [deck.id]: mapAddDeckError(err) }))
    } finally {
      addingLockRef.current.delete(deck.id)
      if (mountedRef.current) {
        setAddingIds((prev) => ({ ...prev, [deck.id]: false }))
      }
    }
  }

  return (
    <View testID="onboarding-recommended-step" className="gap-4">
      <Card variant="soft" className="gap-2">
        <View className="flex-row items-center gap-2">
          <Sparkles size={18} color={colors.primary} strokeWidth={2} />
          <Text testID="onboarding-complete-title" className="text-base font-bold text-foreground">
            {userName ? `Hoàn tất thiết lập, ${userName}!` : 'Hoàn tất thiết lập!'}
          </Text>
        </View>
        <Text className="text-xs leading-5 text-muted">
          {deckItems.length > 0
            ? 'Dựa trên hồ sơ học tập của bạn, MEMORA gợi ý các bộ từ phù hợp để bắt đầu ngay:'
            : 'MEMORA đã lưu hồ sơ học tập của bạn.'}
        </Text>
      </Card>

      {isLoading ? (
        <LoadingState testID="recommended-decks-loading" variant="skeleton" />
      ) : error ? (
        <ErrorState
          testID="recommended-decks-error"
          retryTestID="recommended-decks-retry"
          title="Chưa thể tải bộ từ gợi ý"
          message={error}
          onRetry={onRetry}
        />
      ) : deckItems.length === 0 ? (
        <EmptyState
          testID="recommended-decks-empty"
          icon={<BookOpen size={28} color={colors.muted} strokeWidth={2} />}
          title="Chưa có bộ từ gợi ý"
          description="Bạn có thể khám phá thêm trong Thư viện hoặc bắt đầu học ngay trên Dashboard."
        />
      ) : (
        <View className="gap-3">
          {deckItems.map((deck) => {
            const isAdded = Boolean(deck.addedDeckId)
            const isAdding = Boolean(addingIds[deck.id])
            const addError = addErrors[deck.id]

            return (
              <Card
                key={deck.id}
                testID={`recommended-deck-card-${deck.id}`}
                variant="outlined"
                onPress={() =>
                  router.push({ pathname: '/library/[id]', params: { id: deck.id } })
                }
                className="gap-2.5"
              >
                <View className="flex-row items-start justify-between gap-2">
                  <View className="flex-1 gap-1">
                    <Text className="text-base font-bold text-foreground" numberOfLines={1}>
                      {deck.title}
                    </Text>
                    {deck.description ? (
                      <Text className="text-xs leading-4 text-muted" numberOfLines={2}>
                        {deck.description}
                      </Text>
                    ) : null}
                  </View>
                  <Badge label={deck.level} variant="primary" />
                </View>

                <View className="flex-row flex-wrap items-center gap-2">
                  {deck.topic ? <Badge label={deck.topic} variant="neutral" /> : null}
                  <View className="flex-row items-center gap-1">
                    <Layers size={13} color={colors.muted} strokeWidth={2} />
                    <Text className="text-xs text-muted">{deck.cardCount} thẻ</Text>
                  </View>
                </View>

                {addError ? (
                  <Text
                    testID={`recommended-add-error-${deck.id}`}
                    className="text-xs font-medium text-destructive"
                  >
                    {addError}
                  </Text>
                ) : null}

                <View className="flex-row gap-2 pt-1">
                  <View className="flex-1">
                    <Button
                      testID={`recommended-detail-button-${deck.id}`}
                      title="Chi tiết"
                      size="sm"
                      variant="outline"
                      onPress={() =>
                        router.push({ pathname: '/library/[id]', params: { id: deck.id } })
                      }
                    />
                  </View>
                  <View className="flex-1">
                    <Button
                      testID={`recommended-add-button-${deck.id}`}
                      title={isAdded ? 'Đã thêm' : 'Thêm bộ từ'}
                      size="sm"
                      variant={isAdded ? 'secondary' : 'primary'}
                      loading={isAdding}
                      disabled={isAdded || isAdding}
                      leftIcon={
                        isAdded ? (
                          <Check size={15} color={colors.primary} strokeWidth={2} />
                        ) : (
                          <Plus size={15} color={colors.primaryForeground} strokeWidth={2} />
                        )
                      }
                      onPress={() => void handleAddDeck(deck)}
                    />
                  </View>
                </View>
              </Card>
            )
          })}
        </View>
      )}

      <Button
        testID="onboarding-finish-button"
        title="Vào trang chủ"
        variant={deckItems.length > 0 ? 'outline' : 'primary'}
        leftIcon={
          <ArrowRight
            size={18}
            color={deckItems.length > 0 ? colors.foreground : colors.primaryForeground}
            strokeWidth={2}
          />
        }
        onPress={onFinish}
      />
    </View>
  )
}
