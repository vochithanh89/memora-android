import { useFocusEffect, useRouter } from 'expo-router'
import { Layers, Repeat } from 'lucide-react-native'
import { useCallback, useEffect, useRef, useState } from 'react'
import { RefreshControl, Text, View } from 'react-native'
import { reviewsApi } from '@/api/reviews.api'
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  LoadingState,
  ScreenContainer,
} from '@/components/ui'
import { mapReviewErrorMessage } from '@/features/review/session'
import { useReviewBadgeStore } from '@/stores/review-badge.store'
import { useThemeColors } from '@/theme'

export default function ReviewTabScreen() {
  const router = useRouter()
  const colors = useThemeColors()

  const [dueCount, setDueCount] = useState<number | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [isRefreshing, setIsRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const hasLoadedRef = useRef(false)
  const mountedRef = useRef(true)

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

  const loadDueCount = useCallback(async (mode: 'initial' | 'refresh') => {
    if (mode === 'initial') {
      setIsLoading(true)
    } else {
      setIsRefreshing(true)
    }
    setError(null)

    try {
      const res = await reviewsApi.getDueCount()
      if (!mountedRef.current) return
      setDueCount(res.count)
      useReviewBadgeStore.getState().setDueCount(res.count)
      hasLoadedRef.current = true
    } catch (err) {
      if (!mountedRef.current) return
      setError(mapReviewErrorMessage(err, 'Không thể tải số thẻ đến hạn ôn tập.'))
    } finally {
      if (mountedRef.current) {
        setIsLoading(false)
        setIsRefreshing(false)
      }
    }
  }, [])

  useFocusEffect(
    useCallback(() => {
      void loadDueCount(hasLoadedRef.current ? 'refresh' : 'initial')
    }, [loadDueCount]),
  )

  return (
    <ScreenContainer
      withTabBarPadding
      refreshControl={
        <RefreshControl
          refreshing={isRefreshing}
          onRefresh={() => void loadDueCount('refresh')}
          tintColor={colors.primary}
          colors={[colors.primary]}
        />
      }
    >
      <View className="gap-1">
        <Text className="text-2xl font-bold text-foreground">Ôn tập hôm nay</Text>
        <Text className="text-sm text-muted">
          Ôn lại các thẻ đến hạn theo lịch lặp lại ngắt quãng (SM-2).
        </Text>
      </View>

      {isLoading ? (
        <LoadingState testID="review-tab-loading" variant="skeleton" />
      ) : error || dueCount === null ? (
        <ErrorState
          testID="review-tab-error"
          retryTestID="review-tab-retry"
          title="Không thể tải hàng đợi ôn tập"
          message={error ?? 'Đã xảy ra lỗi khi tải dữ liệu.'}
          onRetry={() => void loadDueCount('initial')}
        />
      ) : dueCount === 0 ? (
        <EmptyState
          testID="review-empty-state"
          icon={<Repeat size={24} color={colors.primary} strokeWidth={2} />}
          title="Không có thẻ đến hạn hôm nay"
          description="Bạn đã hoàn thành các thẻ đến hạn. Hãy chọn một bộ từ để học thêm thẻ mới."
          actionLabel="Xem bộ từ của tôi"
          onActionPress={() => router.push('/(tabs)/decks')}
        />
      ) : (
        <View className="gap-4">
          <Card testID="review-due-card" variant="elevated" className="gap-4">
            <View className="flex-row items-center justify-between">
              <View className="flex-row items-center gap-2.5">
                <View className="h-10 w-10 items-center justify-center rounded-full bg-primary-soft">
                  <Repeat size={20} color={colors.primary} strokeWidth={2} />
                </View>
                <View>
                  <Text className="text-base font-bold text-foreground">Thẻ đến hạn</Text>
                  <Text className="text-xs text-muted">Sẵn sàng ôn tập ngay</Text>
                </View>
              </View>
              <Badge label={`${dueCount} thẻ`} variant="warning" />
            </View>

            <Text testID="review-due-count" className="text-3xl font-bold text-primary">
              {dueCount}
            </Text>

            <Button
              testID="review-start-global-button"
              title="Bắt đầu ôn tập"
              leftIcon={<Repeat size={18} color={colors.primaryForeground} strokeWidth={2} />}
              onPress={() => router.push({ pathname: '/review/[deckId]', params: { deckId: 'all' } })}
            />
          </Card>

          <Button
            testID="review-go-decks-button"
            title="Chọn bộ từ để học"
            variant="outline"
            leftIcon={<Layers size={18} color={colors.foreground} strokeWidth={2} />}
            onPress={() => router.push('/(tabs)/decks')}
          />
        </View>
      )}
    </ScreenContainer>
  )
}
