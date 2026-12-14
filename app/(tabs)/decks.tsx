import { useRouter } from 'expo-router'
import { Crown, Layers, Plus, Search, Sparkles, X } from 'lucide-react-native'
import { useEffect, useState } from 'react'
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  Text,
  View,
} from 'react-native'
import { profileApi } from '@/api/profile.api'
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  IconButton,
  Input,
  LoadingState,
  ProgressBar,
  ScreenContainer,
} from '@/components/ui'
import { useDecksList } from '@/features/decks/useDecksList'
import { SyncStatusBanner } from '@/features/offline/SyncStatusBanner'
import { useAuthStore } from '@/stores/auth.store'
import { useThemeColors } from '@/theme'
import type { Deck, DeckSortOption } from '@/types/deck'
import type { BillingPlanResponse } from '@/types/profile'

const SORT_OPTIONS: { value: DeckSortOption; label: string }[] = [
  { value: 'updated', label: 'Cập nhật' },
  { value: 'created', label: 'Mới tạo' },
  { value: 'title', label: 'Tên A-Z' },
]

export default function DecksScreen() {
  const router = useRouter()
  const colors = useThemeColors()
  const user = useAuthStore((s) => s.user)
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated)
  const [billingPlan, setBillingPlan] = useState<BillingPlanResponse | null>(null)
  const {
    items,
    total,
    hasMore,
    searchInput,
    setSearchInput,
    sort,
    setSort,
    isLoading,
    isRefreshing,
    isLoadingMore,
    error,
    isFromCache,
    cachedSyncedAt,
    refresh,
    retry,
    loadMore,
    syncNow,
  } = useDecksList()

  const isFreeCandidate = Boolean(
    isAuthenticated && user && !user.isPremium && user.trialSecondsLeft <= 0,
  )

  useEffect(() => {
    if (!isFreeCandidate) {
      setBillingPlan(null)
      return
    }

    let cancelled = false
    void profileApi
      .getBillingPlan()
      .then((plan) => {
        if (!cancelled) setBillingPlan(plan)
      })
      .catch(() => {
        if (!cancelled) setBillingPlan(null)
      })

    return () => {
      cancelled = true
    }
  }, [isFreeCandidate])

  const showFreeLimitBanner = Boolean(
    isFreeCandidate &&
      billingPlan &&
      !billingPlan.isPremium &&
      billingPlan.trialSecondsLeft <= 0 &&
      Number.isFinite(billingPlan.freeDeckLimit) &&
      billingPlan.freeDeckLimit > 0 &&
      searchInput.trim().length === 0 &&
      !isFromCache &&
      !isLoading &&
      !error,
  )

  const renderDeckItem = ({ item }: { item: Deck }) => (
    <Card
      testID={`deck-card-${item.id}`}
      variant="outlined"
      onPress={() => router.push({ pathname: '/decks/[id]', params: { id: item.id } })}
      className="mb-3 gap-3"
    >
      <View className="flex-row items-start justify-between gap-3">
        <View className="flex-1 gap-1">
          <Text className="text-base font-semibold text-foreground" numberOfLines={1}>
            {item.title}
          </Text>
          {item.description ? (
            <Text className="text-sm text-muted" numberOfLines={2}>
              {item.description}
            </Text>
          ) : null}
        </View>
        <Badge label={item.language.toUpperCase()} variant="neutral" />
      </View>

      <View className="flex-row flex-wrap items-center gap-2">
        <Badge label={`${item.cardCount} thẻ`} variant="primary" />
        {item.progress.due > 0 ? (
          <Badge label={`${item.progress.due} cần ôn`} variant="warning" />
        ) : null}
        {item.progress.mastered > 0 ? (
          <Badge label={`${item.progress.mastered} thành thạo`} variant="success" />
        ) : null}
      </View>

      <ProgressBar
        total={item.cardCount}
        segments={[
          { value: item.progress.mastered, colorClass: 'bg-success' },
          { value: item.progress.learning, colorClass: 'bg-warning' },
        ]}
      />
    </Card>
  )

  return (
    <ScreenContainer scrollable={false} withTabBarPadding contentClassName="gap-4">
      <View className="flex-row items-center justify-between gap-3">
        <View className="flex-row items-center gap-2">
          <Text className="text-2xl font-bold text-foreground">Bộ từ của tôi</Text>
          {!isLoading && !error ? <Badge label={`${total}`} variant="neutral" /> : null}
        </View>
        <View className="flex-row items-center gap-2">
          <Button
            testID="decks-ai-create-button"
            title="AI"
            variant="secondary"
            size="sm"
            leftIcon={<Sparkles size={15} color={colors.primary} strokeWidth={2} />}
            onPress={() => router.push('/decks/from-text')}
          />
          <Button
            testID="decks-create-button"
            title="Tạo bộ từ"
            size="sm"
            leftIcon={<Plus size={16} color={colors.primaryForeground} strokeWidth={2.2} />}
            onPress={() => router.push('/decks/form')}
          />
        </View>
      </View>

      <View className="gap-3">
        <Input
          testID="decks-search-input"
          value={searchInput}
          onChangeText={setSearchInput}
          placeholder="Tìm theo tên bộ từ..."
          autoCapitalize="none"
          autoCorrect={false}
          rightSlot={
            searchInput.length > 0 ? (
              <IconButton
                testID="decks-search-clear"
                accessibilityLabel="Xóa tìm kiếm"
                variant="ghost"
                icon={<X size={16} color={colors.muted} strokeWidth={2} />}
                onPress={() => setSearchInput('')}
              />
            ) : (
              <Search size={18} color={colors.muted} strokeWidth={2} />
            )
          }
        />

        <View className="flex-row gap-2">
          {SORT_OPTIONS.map((opt) => {
            const active = sort === opt.value
            return (
              <Pressable
                key={opt.value}
                testID={`decks-sort-${opt.value}`}
                accessibilityRole="button"
                accessibilityLabel={`Sắp xếp theo ${opt.label}`}
                accessibilityState={{ selected: active }}
                onPress={() => setSort(opt.value)}
                className={`min-h-[44px] items-center justify-center rounded-full border px-3.5 py-2 ${
                  active
                    ? 'border-primary bg-primary-soft'
                    : 'border-border bg-surface'
                }`}
              >
                <Text
                  className={`text-xs font-semibold ${
                    active ? 'text-primary' : 'text-muted'
                  }`}
                >
                  {opt.label}
                </Text>
              </Pressable>
            )
          })}
        </View>
      </View>

      <SyncStatusBanner
        isFromCache={isFromCache}
        syncedAt={cachedSyncedAt}
        onSyncPress={() => void syncNow()}
      />

      {showFreeLimitBanner && billingPlan ? (
        <Card
          testID="decks-free-limit-banner"
          variant="soft"
          className="flex-row items-center gap-2.5 py-3"
        >
          <Crown size={18} color={colors.warning} strokeWidth={2} />
          <Text className="flex-1 text-xs leading-4 text-foreground">
            {`Gói miễn phí: đã dùng ${Math.min(total, billingPlan.freeDeckLimit)}/${billingPlan.freeDeckLimit} bộ từ.`}
          </Text>
          <Pressable
            testID="decks-free-limit-upgrade-button"
            hitSlop={8}
            accessibilityRole="link"
            onPress={() => router.push('/(tabs)/profile')}
            className="rounded-md px-1.5 py-1 active:opacity-70"
          >
            <Text className="text-xs font-semibold text-primary">Xem gói Premium</Text>
          </Pressable>
        </Card>
      ) : null}

      {isLoading ? (
        <LoadingState testID="decks-loading" variant="skeleton" />
      ) : error ? (
        <ErrorState
          testID="decks-error"
          retryTestID="decks-retry-button"
          title="Không thể tải bộ từ"
          message={error}
          onRetry={retry}
        />
      ) : items.length === 0 ? (
        <View className="flex-1 justify-center">
          <EmptyState
            testID="decks-empty"
            icon={<Layers size={24} color={colors.primary} strokeWidth={2} />}
            title={
              searchInput.trim().length > 0
                ? 'Không tìm thấy bộ từ phù hợp'
                : 'Bạn chưa có bộ từ nào'
            }
            description={
              searchInput.trim().length > 0
                ? 'Thử từ khóa khác hoặc xóa bộ lọc tìm kiếm.'
                : 'Tạo bộ từ đầu tiên để lưu từ vựng và bắt đầu ôn tập.'
            }
            actionLabel={
              searchInput.trim().length > 0 ? 'Xóa tìm kiếm' : 'Tạo bộ từ mới'
            }
            onActionPress={() => {
              if (searchInput.trim().length > 0) {
                setSearchInput('')
              } else {
                router.push('/decks/form')
              }
            }}
          />
        </View>
      ) : (
        <FlatList
          testID="decks-list"
          data={items}
          keyExtractor={(item) => item.id}
          renderItem={renderDeckItem}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingBottom: 16 }}
          refreshControl={
            <RefreshControl
              refreshing={isRefreshing}
              onRefresh={refresh}
              tintColor={colors.primary}
              colors={[colors.primary]}
            />
          }
          onEndReached={loadMore}
          onEndReachedThreshold={0.4}
          ListFooterComponent={
            isLoadingMore ? (
              <View className="py-4">
                <ActivityIndicator color={colors.primary} />
              </View>
            ) : hasMore ? (
              <View className="py-2">
                <Button
                  testID="decks-load-more"
                  title="Tải thêm"
                  variant="outline"
                  size="sm"
                  onPress={loadMore}
                />
              </View>
            ) : undefined
          }
        />
      )}
    </ScreenContainer>
  )
}
