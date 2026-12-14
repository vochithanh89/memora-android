import { useFocusEffect, useRouter } from 'expo-router'
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  BookOpen,
  Crown,
  Flame,
  Info,
  Layers,
  Moon,
  Repeat,
  Sun,
  Target,
  Trophy,
  UserRound,
  X,
  type LucideIcon,
} from 'lucide-react-native'
import { useCallback, useEffect, useState } from 'react'
import { useColorScheme } from 'nativewind'
import { Pressable, RefreshControl, Text, View } from 'react-native'
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  IconButton,
  LoadingState,
  ProgressBar,
  ScreenContainer,
  SectionHeader,
} from '@/components/ui'
import { useDashboard } from '@/features/dashboard/useDashboard'
import { useTrialCountdown } from '@/hooks/useTrialCountdown'
import { trialNoticeStorage } from '@/services/trial-notice-storage'
import { useAuthStore } from '@/stores/auth.store'
import { useReviewBadgeStore } from '@/stores/review-badge.store'
import { useThemeColors } from '@/theme'
import type { Deck, LibraryDeck, OverviewStats, PublicAnnouncement } from '@/types/dashboard'

export default function HomeDashboardScreen() {
  const router = useRouter()
  const user = useAuthStore((s) => s.user)
  const { colorScheme, toggleColorScheme } = useColorScheme()
  const colors = useThemeColors()
  const { data, isLoading, isRefreshing, errorMessage, retry, refresh } = useDashboard()
  const [dismissedUserId, setDismissedUserId] = useState<string | null>(null)
  const [noticeLoadedForUserId, setNoticeLoadedForUserId] = useState<string | null>(null)

  useFocusEffect(
    useCallback(() => {
      void useReviewBadgeStore.getState().refreshDueCount()
    }, []),
  )

  const { formatted: trialFormatted, isTrialActive, isPremiumActive } = useTrialCountdown()

  useEffect(() => {
    const userId = user?.id
    if (!userId || !isTrialActive) {
      setDismissedUserId(null)
      setNoticeLoadedForUserId(null)
      return
    }

    let cancelled = false
    setNoticeLoadedForUserId(null)
    void trialNoticeStorage
      .hasDismissed(userId)
      .then((dismissed) => {
        if (cancelled) return
        setDismissedUserId(dismissed ? userId : null)
        setNoticeLoadedForUserId(userId)
      })
      .catch(() => {
        if (cancelled) return
        setDismissedUserId(null)
        setNoticeLoadedForUserId(userId)
      })

    return () => {
      cancelled = true
    }
  }, [user?.id, isTrialActive])

  function handleDismissTrialWelcome() {
    if (!user?.id) return
    setDismissedUserId(user.id)
    void trialNoticeStorage.dismiss(user.id)
  }

  const showTrialWelcomeBanner = Boolean(
    user &&
      isTrialActive &&
      noticeLoadedForUserId === user.id &&
      dismissedUserId !== user.id,
  )

  const planLabel = isPremiumActive
    ? 'Premium'
    : isTrialActive
      ? `Dùng thử · còn ${trialFormatted}`
      : 'Miễn phí'

  return (
    <ScreenContainer
      withTabBarPadding
      refreshControl={
        <RefreshControl refreshing={isRefreshing} onRefresh={refresh} tintColor={colors.primary} />
      }
    >
      {/* Header */}
      <View className="flex-row items-start justify-between gap-3">
        <View className="flex-1 gap-2">
          <Text testID="dashboard-greeting" className="text-2xl font-bold leading-8 text-foreground">
            Xin chào, {user?.name ?? 'bạn'}!
          </Text>
          <View className="flex-row flex-wrap items-center gap-2">
            <Badge
              testID="dashboard-plan-badge"
              label={planLabel}
              variant={isPremiumActive ? 'success' : 'primary'}
            />
            {user?.level ? <Badge label={`Trình độ ${user.level}`} variant="neutral" /> : null}
          </View>
        </View>

        <IconButton
          testID="dashboard-theme-toggle"
          accessibilityLabel="Đổi giao diện sáng tối"
          onPress={toggleColorScheme}
          icon={
            colorScheme === 'dark' ? (
              <Sun size={20} color={colors.warning} strokeWidth={2} />
            ) : (
              <Moon size={20} color={colors.foreground} strokeWidth={2} />
            )
          }
        />
      </View>

      {showTrialWelcomeBanner ? (
        <Card
          testID="dashboard-trial-welcome-banner"
          variant="soft"
          className="flex-row items-start gap-3"
        >
          <View className="mt-0.5 h-8 w-8 items-center justify-center rounded-full bg-warning/15">
            <Crown size={18} color={colors.warning} strokeWidth={2} />
          </View>
          <View className="flex-1 gap-1">
            <Text className="text-sm font-semibold leading-5 text-foreground">
              Chúc mừng! Bạn được trải nghiệm Premium miễn phí trong 10 phút.
            </Text>
            <Text
              testID="dashboard-trial-welcome-remaining"
              className="text-xs font-medium text-primary"
            >
              Còn {trialFormatted}
            </Text>
          </View>
          <IconButton
            testID="dashboard-trial-welcome-dismiss"
            accessibilityLabel="Đóng thông báo dùng thử"
            variant="ghost"
            icon={<X size={16} color={colors.muted} strokeWidth={2} />}
            onPress={handleDismissTrialWelcome}
          />
        </Card>
      ) : null}

      {/* Loading Skeleton */}
      {isLoading && !data ? <LoadingState testID="dashboard-loading" variant="skeleton" /> : null}

      {/* Error State */}
      {!isLoading && errorMessage && !data ? (
        <ErrorState
          testID="dashboard-error"
          retryTestID="dashboard-retry-button"
          title="Không thể tải dữ liệu Dashboard"
          message={errorMessage}
          onRetry={retry}
        />
      ) : null}

      {/* Success Content */}
      {data ? (
        <>
          {errorMessage ? (
            <Card variant="soft" className="flex-row items-center justify-between gap-3">
              <Text className="flex-1 text-xs font-medium text-warning">{errorMessage}</Text>
              <Button title="Thử lại" size="sm" variant="ghost" onPress={retry} />
            </Card>
          ) : null}

          {data.announcement &&
          data.announcement.active &&
          data.announcement.message.trim().length > 0 ? (
            <AnnouncementBanner announcement={data.announcement} />
          ) : null}

          {user?.needsOnboarding ? (
            <Card testID="dashboard-onboarding-banner" variant="soft" className="gap-3">
              <View className="gap-1">
                <Text className="text-sm font-bold text-foreground">
                  Thiết lập lộ trình học của bạn
                </Text>
                <Text className="text-xs text-muted">
                  Làm bài kiểm tra trình độ hoặc chọn mục tiêu để MEMORA gợi ý bộ từ phù hợp.
                </Text>
              </View>
              <View className="flex-row gap-2">
                <View className="flex-1">
                  <Button
                    testID="dashboard-onboarding-start"
                    title="Bắt đầu ngay"
                    size="sm"
                    onPress={() => router.push('/onboarding')}
                  />
                </View>
                <View className="flex-1">
                  <Button
                    testID="dashboard-placement-start"
                    title="Kiểm tra trình độ"
                    size="sm"
                    variant="outline"
                    onPress={() => router.push('/placement')}
                  />
                </View>
              </View>
            </Card>
          ) : null}

          <DueBanner stats={data.stats} onPressReview={() => router.push('/(tabs)/review')} />

          <OverviewGrid stats={data.stats} />

          {data.stats.totalCards > 0 ? <OverallProgressCard stats={data.stats} /> : null}

          <Button
            testID="dashboard-analytics-button"
            title="Thống kê chi tiết"
            variant="outline"
            size="sm"
            leftIcon={<BarChart3 size={16} color={colors.primary} strokeWidth={2} />}
            onPress={() => router.push('/analytics')}
          />

          {/* Quick Actions */}
          <View className="gap-3">
            <SectionHeader title="Truy cập nhanh" />
            <View className="flex-row flex-wrap gap-3">
              <QuickActionTile
                testID="quick-action-review"
                label="Ôn tập"
                Icon={Repeat}
                onPress={() => router.push('/(tabs)/review')}
              />
              <QuickActionTile
                testID="quick-action-decks"
                label="Bộ từ của tôi"
                Icon={Layers}
                onPress={() => router.push('/(tabs)/decks')}
              />
              <QuickActionTile
                testID="quick-action-library"
                label="Thư viện"
                Icon={BookOpen}
                onPress={() => router.push('/(tabs)/library')}
              />
              <QuickActionTile
                testID="quick-action-profile"
                label="Tài khoản"
                Icon={UserRound}
                onPress={() => router.push('/(tabs)/profile')}
              />
            </View>
          </View>

          {/* Recent Decks */}
          <View className="gap-3">
            <SectionHeader
              title="Bộ từ gần đây"
              actionLabel="Xem tất cả"
              onActionPress={() => router.push('/(tabs)/decks')}
            />

            {data.recentDecks.length > 0 ? (
              <View testID="dashboard-recent-decks" className="gap-3">
                {data.recentDecks.map((deck) => (
                  <RecentDeckCard
                    key={deck.id}
                    deck={deck}
                    onPress={() =>
                      router.push({ pathname: '/decks/[id]', params: { id: deck.id } })
                    }
                  />
                ))}
              </View>
            ) : (
              <EmptyState
                testID="dashboard-empty-decks"
                title="Bạn chưa có bộ từ vựng nào"
                description="Hãy khám phá Thư viện bộ từ mẫu hoặc tạo bộ từ đầu tiên để bắt đầu học."
                actionLabel="Khám phá Thư viện"
                onActionPress={() => router.push('/(tabs)/library')}
              />
            )}
          </View>

          {/* Recommended Library Decks (Web rule: shown when deckCount < 5) */}
          {data.stats.deckCount < 5 && data.recommendedDecks.length > 0 ? (
            <View testID="dashboard-recommended" className="gap-3">
              <SectionHeader
                title="Gợi ý cho bạn"
                actionLabel="Xem thư viện"
                onActionPress={() => router.push('/(tabs)/library')}
              />
              <View className="gap-3">
                {data.recommendedDecks.map((item) => (
                  <RecommendedCard
                    key={item.id}
                    deck={item}
                    onPress={() =>
                      router.push({ pathname: '/library/[id]', params: { id: item.id } })
                    }
                  />
                ))}
              </View>
            </View>
          ) : null}
        </>
      ) : null}
    </ScreenContainer>
  )
}

function AnnouncementBanner({ announcement }: { announcement: PublicAnnouncement }) {
  const colors = useThemeColors()
  const isWarning = announcement.tone === 'warning'

  return (
    <Card
      testID="dashboard-announcement-banner"
      variant="soft"
      className={`flex-row items-start gap-3 ${
        isWarning ? 'border-warning/40 bg-warning/10' : 'border-primary/30 bg-primary-soft'
      }`}
    >
      <View className="pt-0.5">
        {isWarning ? (
          <AlertTriangle size={18} color={colors.warning} strokeWidth={2} />
        ) : (
          <Info size={18} color={colors.primary} strokeWidth={2} />
        )}
      </View>
      <Text
        testID="dashboard-announcement-message"
        className="flex-1 text-sm leading-5 text-foreground"
      >
        {announcement.message}
      </Text>
    </Card>
  )
}

function DueBanner({
  stats,
  onPressReview,
}: {
  stats: OverviewStats
  onPressReview: () => void
}) {
  const colors = useThemeColors()

  if (stats.due > 0) {
    return (
      <Card
        testID="dashboard-due-banner"
        variant="soft"
        className="flex-row items-center justify-between gap-3 border border-primary/25"
      >
        <View className="flex-1 gap-1">
          <Text className="text-base font-bold text-foreground">
            Có {stats.due} thẻ đến hạn ôn
          </Text>
          <Text className="text-xs text-muted">
            Ôn ngay trước khi quên — chỉ mất vài phút.
          </Text>
        </View>
        <Pressable
          testID="dashboard-due-review-button"
          onPress={onPressReview}
          accessibilityRole="button"
          accessibilityLabel="Ôn tập ngay"
          className="min-h-[44px] flex-row items-center gap-1.5 rounded-xl bg-primary px-4 py-2.5 active:opacity-85"
        >
          <Text className="text-xs font-bold text-primary-foreground">Ôn tập ngay</Text>
          <ArrowRight size={14} color={colors.primaryForeground} strokeWidth={2.2} />
        </Pressable>
      </Card>
    )
  }

  if (stats.totalCards > 0) {
    return (
      <Card className="border-success/30 bg-success/10">
        <Text className="text-sm font-medium text-success">
          Không còn thẻ nào đến hạn. Học thêm từ mới trong các bộ từ bên dưới nhé.
        </Text>
      </Card>
    )
  }

  return null
}

function OverviewGrid({ stats }: { stats: OverviewStats }) {
  const colors = useThemeColors()
  const accuracyText =
    stats.accuracy === null ? '—' : `${Math.round(stats.accuracy * 100)}%`
  const todayHint =
    stats.reviewsToday > 0 ? `Hôm nay đã ôn ${stats.reviewsToday} lượt` : 'Hôm nay chưa học'

  return (
    <View testID="dashboard-stats-grid" className="gap-3">
      <View className="flex-row gap-3">
        <StatTile
          testID="stat-streak"
          label="Chuỗi ngày học"
          value={`${stats.streakDays} ngày`}
          hint={todayHint}
          icon={<Flame size={18} color={colors.warning} strokeWidth={2} />}
        />
        <StatTile
          testID="stat-mastered"
          label="Từ đã nhớ"
          value={`${stats.mastered}`}
          hint={`Trên ${stats.learned} từ đã học`}
          icon={<Trophy size={18} color={colors.success} strokeWidth={2} />}
        />
      </View>
      <View className="flex-row gap-3">
        <StatTile
          testID="stat-accuracy"
          label="Tỉ lệ nhớ đúng"
          value={accuracyText}
          hint={`${stats.totalReviews} lượt ôn`}
          icon={<Target size={18} color={colors.primary} strokeWidth={2} />}
        />
        <StatTile
          testID="stat-total-cards"
          label="Tổng số từ"
          value={`${stats.totalCards}`}
          hint={`Trong ${stats.deckCount} bộ từ`}
          icon={<BookOpen size={18} color={colors.muted} strokeWidth={2} />}
        />
      </View>
    </View>
  )
}

function StatTile({
  label,
  value,
  hint,
  icon,
  testID,
}: {
  label: string
  value: string
  hint: string
  icon: React.ReactNode
  testID: string
}) {
  return (
    <Card testID={testID} variant="elevated" className="flex-1 gap-1.5">
      <View className="flex-row items-center justify-between">
        <Text className="text-xs font-medium text-muted">{label}</Text>
        {icon}
      </View>
      <Text className="text-2xl font-bold leading-8 text-foreground">{value}</Text>
      <Text className="text-xs text-muted">{hint}</Text>
    </Card>
  )
}

function OverallProgressCard({ stats }: { stats: OverviewStats }) {
  const learning = Math.max(0, stats.learned - stats.mastered)

  return (
    <Card testID="dashboard-progress-bar" className="gap-3">
      <Text className="text-sm font-semibold text-foreground">Tiến độ tất cả bộ từ</Text>
      <ProgressBar
        total={stats.totalCards}
        segments={[
          { value: stats.mastered, colorClass: 'bg-success' },
          { value: learning, colorClass: 'bg-warning' },
        ]}
      />
      <View className="flex-row flex-wrap gap-4">
        <Text className="text-xs text-muted">Đã nhớ: {stats.mastered}</Text>
        <Text className="text-xs text-muted">Đang học: {learning}</Text>
        <Text className="text-xs text-muted">Chưa học: {stats.new}</Text>
      </View>
    </Card>
  )
}

function QuickActionTile({
  label,
  Icon,
  onPress,
  testID,
}: {
  label: string
  Icon: LucideIcon
  onPress: () => void
  testID: string
}) {
  const colors = useThemeColors()

  return (
    <Card
      testID={testID}
      onPress={onPress}
      accessibilityLabel={label}
      className="min-w-[47%] flex-1 flex-row items-center gap-3 p-3.5"
    >
      <View className="h-9 w-9 items-center justify-center rounded-xl bg-primary-soft">
        <Icon size={18} color={colors.primary} strokeWidth={2} />
      </View>
      <Text className="text-sm font-semibold text-foreground">{label}</Text>
    </Card>
  )
}

function RecentDeckCard({ deck, onPress }: { deck: Deck; onPress: () => void }) {
  return (
    <Card onPress={onPress} className="gap-1.5">
      <View className="flex-row items-center justify-between gap-2">
        <Text className="flex-1 text-base font-semibold text-foreground">{deck.title}</Text>
        <Text className="text-xs font-medium text-muted">{deck.cardCount} từ</Text>
      </View>
      {deck.description ? (
        <Text numberOfLines={1} className="text-xs text-muted">
          {deck.description}
        </Text>
      ) : null}
      <Text className="text-xs font-medium text-primary">
        {deck.progress.due > 0
          ? `${deck.progress.due} thẻ đến hạn`
          : `Đã nhớ ${deck.progress.mastered}/${deck.cardCount}`}
      </Text>
    </Card>
  )
}

function RecommendedCard({ deck, onPress }: { deck: LibraryDeck; onPress: () => void }) {
  return (
    <Card onPress={onPress} className="gap-1.5">
      <View className="flex-row items-center justify-between gap-2">
        <Text className="flex-1 text-base font-semibold text-foreground">{deck.title}</Text>
        <Badge label={deck.level} variant="primary" />
      </View>
      <Text numberOfLines={2} className="text-xs text-muted">
        {deck.description}
      </Text>
      <Text className="text-xs text-muted">
        {deck.cardCount} từ · {deck.topic}
      </Text>
    </Card>
  )
}
