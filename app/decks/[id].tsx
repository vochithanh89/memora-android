import { useLocalSearchParams, useRouter } from 'expo-router'
import {
  ArrowLeft,
  ArrowUpDown,
  BookOpen,
  Check,
  ChevronDown,
  FileSpreadsheet,
  Filter,
  Pencil,
  Repeat,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react-native'
import { useEffect, useMemo, useState } from 'react'
import { Alert, Modal, Pressable, RefreshControl, Text, View } from 'react-native'
import { cardsApi } from '@/api/cards.api'
import { decksApi } from '@/api/decks.api'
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
  SectionHeader,
} from '@/components/ui'
import { DifficultyBadge, RecallMeter } from '@/features/cards/CardMetricsBadges'
import {
  filterAndSortCards,
  type CardSortOption,
  type CardStatusFilter,
  type CardWordLevelFilter,
} from '@/features/cards/filter-sort'
import { mapCardErrorMessage } from '@/features/cards/validation'
import { useDeckDetail } from '@/features/decks/useDeckDetail'
import { mapDeckErrorMessage } from '@/features/decks/validation'
import { SyncStatusBanner } from '@/features/offline/SyncStatusBanner'
import { SpeakButton } from '@/features/tts/SpeakButton'
import { useThemeColors } from '@/theme'
import type { CardItem, CardStatus } from '@/types/deck'

const CARD_STATUS_META: Record<
  CardStatus,
  { label: string; variant: 'neutral' | 'warning' | 'success' }
> = {
  new: { label: 'Mới', variant: 'neutral' },
  learning: { label: 'Đang học', variant: 'warning' },
  mastered: { label: 'Thành thạo', variant: 'success' },
}

const STATUS_FILTER_OPTIONS: { value: CardStatusFilter; label: string }[] = [
  { value: 'all', label: 'Tất cả' },
  { value: 'new', label: 'Mới' },
  { value: 'learning', label: 'Đang học' },
  { value: 'mastered', label: 'Thành thạo' },
]

const SORT_OPTIONS: { value: CardSortOption; label: string }[] = [
  { value: 'default', label: 'Mặc định' },
  { value: 'az', label: 'A-Z' },
  { value: 'za', label: 'Z-A' },
  { value: 'newest', label: 'Mới nhất' },
  { value: 'oldest', label: 'Cũ nhất' },
  { value: 'easy', label: 'Độ khó: Dễ → Khó' },
  { value: 'hard', label: 'Độ khó: Khó → Dễ' },
]

const WORD_LEVEL_OPTIONS: { value: CardWordLevelFilter; label: string }[] = [
  { value: 'all', label: 'Mọi cấp độ' },
  { value: 'A1', label: 'A1' },
  { value: 'A2', label: 'A2' },
  { value: 'B1', label: 'B1' },
  { value: 'B2', label: 'B2' },
  { value: 'C1', label: 'C1' },
  { value: 'C2', label: 'C2' },
]

export default function DeckDetailScreen() {
  const router = useRouter()
  const colors = useThemeColors()
  const params = useLocalSearchParams<{ id?: string | string[] }>()
  const deckId = Array.isArray(params.id) ? params.id[0] : params.id

  const {
    deck,
    cards,
    pendingLocalIds,
    isLoading,
    isRefreshing,
    error,
    isFromCache,
    cachedSyncedAt,
    refresh,
    retry,
    syncNow,
  } = useDeckDetail(deckId)
  const [isDeleting, setIsDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)
  const [deletingCardId, setDeletingCardId] = useState<string | null>(null)
  const [cardError, setCardError] = useState<string | null>(null)
  const [searchQuery, setSearchQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<CardStatusFilter>('all')
  const [wordLevelFilter, setWordLevelFilter] = useState<CardWordLevelFilter>('all')
  const [sortOption, setSortOption] = useState<CardSortOption>('default')
  const [activePicker, setActivePicker] = useState<'status' | 'wordLevel' | 'sort' | null>(null)

  useEffect(() => {
    setSearchQuery('')
    setStatusFilter('all')
    setWordLevelFilter('all')
    setSortOption('default')
    setActivePicker(null)
  }, [deckId])

  const hasScoredWordLevels = useMemo(
    () => cards.some((card) => Boolean(card.wordLevel)),
    [cards],
  )

  const filteredCards = useMemo(
    () =>
      filterAndSortCards(cards, {
        query: searchQuery,
        status: statusFilter,
        wordLevel: wordLevelFilter,
        sort: sortOption,
      }),
    [cards, searchQuery, statusFilter, wordLevelFilter, sortOption],
  )

  function clearFilters() {
    setSearchQuery('')
    setStatusFilter('all')
    setWordLevelFilter('all')
    setSortOption('default')
    setActivePicker(null)
  }

  const activeStatusLabel =
    STATUS_FILTER_OPTIONS.find((opt) => opt.value === statusFilter)?.label ?? 'Tất cả'
  const activeWordLevelLabel =
    WORD_LEVEL_OPTIONS.find((opt) => opt.value === wordLevelFilter)?.label ?? 'Mọi cấp độ'
  const activeSortLabel =
    SORT_OPTIONS.find((opt) => opt.value === sortOption)?.label ?? 'Mặc định'

  async function performDeleteDeck() {
    if (!deckId || isDeleting) return
    setIsDeleting(true)
    setDeleteError(null)
    try {
      await decksApi.deleteDeck(deckId)
      router.back()
    } catch (err) {
      setDeleteError(mapDeckErrorMessage(err, 'Không thể xóa bộ từ.'))
    } finally {
      setIsDeleting(false)
    }
  }

  function handleDeleteDeckPress() {
    if (!deck || isDeleting) return
    Alert.alert(
      'Xóa bộ từ',
      `Bạn có chắc muốn xóa bộ từ "${deck.title}"? Tất cả thẻ trong bộ từ này cũng sẽ bị xóa.`,
      [
        { text: 'Hủy', style: 'cancel' },
        {
          text: 'Xóa',
          style: 'destructive',
          onPress: () => {
            void performDeleteDeck()
          },
        },
      ],
    )
  }

  async function performDeleteCard(cardId: string) {
    if (deletingCardId) return
    setDeletingCardId(cardId)
    setCardError(null)
    try {
      await cardsApi.deleteCard(cardId)
      refresh()
    } catch (err) {
      setCardError(mapCardErrorMessage(err, 'Không thể xóa thẻ.'))
    } finally {
      setDeletingCardId(null)
    }
  }

  function handleDeleteCardPress(card: CardItem) {
    if (deletingCardId) return
    Alert.alert(
      'Xóa thẻ',
      `Bạn có chắc muốn xóa thẻ "${card.word}"?`,
      [
        { text: 'Hủy', style: 'cancel' },
        {
          text: 'Xóa',
          style: 'destructive',
          onPress: () => {
            void performDeleteCard(card.id)
          },
        },
      ],
    )
  }

  function navigateToCreateCard() {
    if (!deck) return
    router.push({ pathname: '/cards/form', params: { deckId: deck.id } })
  }

  const renderCardItem = (card: CardItem) => {
    const statusMeta = CARD_STATUS_META[card.status]
    const isCardDeleting = deletingCardId === card.id
    const isPendingLocal = pendingLocalIds.has(card.id)
    return (
      <Card
        key={card.id}
        testID={`deck-card-item-${card.id}`}
        variant="outlined"
        className="gap-2"
      >
        <View className="flex-row items-start justify-between gap-2">
          <View className="flex-1 gap-0.5">
            <Text className="text-base font-bold text-foreground">{card.word}</Text>
            {card.ipa ? <Text className="text-xs text-muted">{card.ipa}</Text> : null}
          </View>
          <View className="flex-row items-center gap-1.5">
            <SpeakButton
              testID={`deck-card-speak-${card.id}`}
              text={card.word}
              language={deck?.language}
              size={16}
            />
            {isPendingLocal ? <Badge label="Chờ đồng bộ" variant="warning" /> : null}
            {card.partOfSpeech ? <Badge label={card.partOfSpeech} variant="neutral" /> : null}
            <Badge label={statusMeta.label} variant={statusMeta.variant} />
          </View>
        </View>
        <Text className="text-sm text-foreground">{card.meaning}</Text>
        {card.example ? (
          <Text className="text-xs italic text-muted">{card.example}</Text>
        ) : null}
        <DifficultyBadge difficulty={card.difficulty} wordLevel={card.wordLevel} />
        <RecallMeter recallProbability={card.recallProbability} />
        {!isPendingLocal ? (
          <View className="flex-row justify-end gap-1 pt-1">
            <IconButton
              testID={`deck-card-edit-${card.id}`}
              accessibilityLabel={`Chỉnh sửa ${card.word}`}
              variant="ghost"
              disabled={Boolean(deletingCardId)}
              icon={<Pencil size={16} color={colors.foreground} strokeWidth={2} />}
              onPress={() =>
                router.push({
                  pathname: '/cards/form',
                  params: { deckId: card.deckId, cardId: card.id },
                })
              }
            />
            <IconButton
              testID={`deck-card-delete-${card.id}`}
              accessibilityLabel={`Xóa ${card.word}`}
              variant="ghost"
              disabled={Boolean(deletingCardId) || isCardDeleting}
              icon={<Trash2 size={16} color={colors.destructive} strokeWidth={2} />}
              onPress={() => handleDeleteCardPress(card)}
            />
          </View>
        ) : null}
      </Card>
    )
  }

  return (
    <ScreenContainer
      refreshControl={
        <RefreshControl
          refreshing={isRefreshing}
          onRefresh={refresh}
          tintColor={colors.primary}
          colors={[colors.primary]}
        />
      }
    >
      <View className="flex-row items-center justify-between gap-3">
        <View className="flex-row items-center gap-3">
          <IconButton
            testID="deck-detail-back"
            accessibilityLabel="Quay lại"
            icon={<ArrowLeft size={20} color={colors.foreground} strokeWidth={2} />}
            onPress={() => router.back()}
          />
          <Text className="text-xl font-bold text-foreground">Chi tiết bộ từ</Text>
        </View>

        {deck ? (
          <View className="flex-row items-center gap-2">
            <IconButton
              testID="deck-detail-edit"
              accessibilityLabel="Chỉnh sửa bộ từ"
              icon={<Pencil size={18} color={colors.foreground} strokeWidth={2} />}
              onPress={() => router.push({ pathname: '/decks/form', params: { id: deck.id } })}
            />
            <IconButton
              testID="deck-detail-delete"
              accessibilityLabel="Xóa bộ từ"
              disabled={isDeleting}
              icon={<Trash2 size={18} color={colors.destructive} strokeWidth={2} />}
              onPress={handleDeleteDeckPress}
            />
          </View>
        ) : null}
      </View>

      {isLoading ? (
        <LoadingState testID="deck-detail-loading" variant="skeleton" />
      ) : error || !deck ? (
        <ErrorState
          testID="deck-detail-error"
          retryTestID="deck-detail-retry"
          title="Không thể tải bộ từ"
          message={error ?? 'Không tìm thấy bộ từ.'}
          onRetry={retry}
        />
      ) : (
        <View className="gap-5">
          <SyncStatusBanner
            isFromCache={isFromCache}
            syncedAt={cachedSyncedAt}
            onSyncPress={() => void syncNow()}
          />

          {deleteError ? (
            <View
              testID="deck-detail-delete-error"
              className="rounded-xl border border-destructive/30 bg-destructive/10 p-3.5"
            >
              <Text className="text-sm font-medium text-destructive">{deleteError}</Text>
            </View>
          ) : null}

          <Card testID="deck-detail-summary" variant="elevated" className="gap-4">
            <View className="flex-row items-start justify-between gap-3">
              <View className="flex-1 gap-1.5">
                <Text testID="deck-detail-title" className="text-2xl font-bold text-foreground">
                  {deck.title}
                </Text>
                {deck.description ? (
                  <Text testID="deck-detail-description" className="text-sm leading-5 text-muted">
                    {deck.description}
                  </Text>
                ) : null}
              </View>
              <Badge label={deck.language.toUpperCase()} variant="neutral" />
            </View>

            <View className="flex-row flex-wrap gap-2">
              <Badge label={`${deck.cardCount} thẻ`} variant="primary" />
              <Badge label={`${deck.progress.new} mới`} variant="neutral" />
              <Badge label={`${deck.progress.learning} đang học`} variant="warning" />
              <Badge label={`${deck.progress.mastered} thành thạo`} variant="success" />
              {deck.progress.due > 0 ? (
                <Badge label={`${deck.progress.due} đến hạn`} variant="warning" />
              ) : null}
            </View>

            <ProgressBar
              total={deck.cardCount}
              segments={[
                { value: deck.progress.mastered, colorClass: 'bg-success' },
                { value: deck.progress.learning, colorClass: 'bg-warning' },
              ]}
            />

            <View className="gap-2.5">
              <View className="flex-row gap-3">
                <View className="flex-1">
                  <Button
                    testID="deck-detail-study"
                    title="Học ngay"
                    variant="outline"
                    disabled={deck.cardCount === 0}
                    leftIcon={<BookOpen size={18} color={colors.foreground} strokeWidth={2} />}
                    onPress={() =>
                      router.push({ pathname: '/study/[deckId]', params: { deckId: deck.id } })
                    }
                  />
                </View>
                <View className="flex-1">
                  <Button
                    testID="deck-detail-review"
                    title="Ôn tập"
                    variant="primary"
                    disabled={deck.cardCount === 0}
                    leftIcon={
                      <Repeat size={18} color={colors.primaryForeground} strokeWidth={2} />
                    }
                    onPress={() =>
                      router.push({ pathname: '/review/[deckId]', params: { deckId: deck.id } })
                    }
                  />
                </View>
              </View>
              <Button
                testID="deck-detail-quiz"
                title="Trắc nghiệm (Premium)"
                variant="secondary"
                disabled={deck.cardCount < 2}
                leftIcon={
                  <Sparkles
                    size={18}
                    color={deck.cardCount < 2 ? colors.muted : colors.primary}
                    strokeWidth={2}
                  />
                }
                onPress={() =>
                  router.push({
                    pathname: '/quiz/[deckId]',
                    params: {
                      deckId: deck.id,
                      cardCount: String(deck.cardCount),
                      deckTitle: deck.title,
                    },
                  })
                }
              />
              {deck.cardCount === 0 ? (
                <Text
                  testID="deck-detail-study-empty-hint"
                  className="text-center text-xs text-muted"
                >
                  Thêm ít nhất 1 thẻ để bắt đầu học hoặc ôn tập.
                </Text>
              ) : deck.cardCount < 2 ? (
                <Text
                  testID="deck-detail-quiz-min-hint"
                  className="text-center text-xs text-muted"
                >
                  Cần ít nhất 2 thẻ để làm trắc nghiệm.
                </Text>
              ) : null}
            </View>
          </Card>

          <View className="gap-3">
            <SectionHeader
              title={`Danh sách thẻ (${cards.length})`}
              actionLabel="+ Thêm thẻ"
              onActionPress={navigateToCreateCard}
            />
            <Button
              testID="deck-detail-import-csv"
              title="Nhập thẻ từ CSV"
              variant="outline"
              size="sm"
              leftIcon={<FileSpreadsheet size={16} color={colors.foreground} strokeWidth={2} />}
              onPress={() =>
                router.push({
                  pathname: '/cards/import',
                  params: { deckId: deck.id, deckTitle: deck.title },
                })
              }
            />

            {cardError ? (
              <View
                testID="deck-detail-card-error"
                className="rounded-xl border border-destructive/30 bg-destructive/10 p-3.5"
              >
                <Text className="text-sm font-medium text-destructive">{cardError}</Text>
              </View>
            ) : null}

            {cards.length >= 1 ? (
              <View className="gap-2.5">
                <Input
                  testID="deck-detail-card-search"
                  value={searchQuery}
                  onChangeText={setSearchQuery}
                  placeholder="Tìm từ vựng hoặc nghĩa..."
                  autoCapitalize="none"
                  autoCorrect={false}
                  rightSlot={
                    searchQuery.length > 0 ? (
                      <IconButton
                        testID="deck-detail-card-search-clear"
                        accessibilityLabel="Xóa tìm kiếm"
                        variant="ghost"
                        icon={<X size={16} color={colors.muted} strokeWidth={2} />}
                        onPress={() => setSearchQuery('')}
                      />
                    ) : (
                      <Search size={18} color={colors.muted} strokeWidth={2} />
                    )
                  }
                />

                <View className="flex-row gap-2">
                  <Pressable
                    testID="deck-card-filter-trigger"
                    onPress={() => setActivePicker('status')}
                    accessibilityRole="button"
                    accessibilityLabel="Chọn trạng thái thẻ"
                    className={`flex-1 flex-row items-center justify-between rounded-xl border px-3 py-2.5 ${
                      statusFilter !== 'all'
                        ? 'border-primary bg-primary-soft'
                        : 'border-border bg-surface'
                    }`}
                  >
                    <View className="flex-1 flex-row items-center gap-2">
                      <Filter
                        size={15}
                        color={statusFilter !== 'all' ? colors.primary : colors.muted}
                        strokeWidth={2}
                      />
                      <Text
                        numberOfLines={1}
                        className={`flex-1 text-xs font-semibold ${
                          statusFilter !== 'all' ? 'text-primary' : 'text-foreground'
                        }`}
                      >
                        {activeStatusLabel}
                      </Text>
                    </View>
                    <ChevronDown
                      size={15}
                      color={statusFilter !== 'all' ? colors.primary : colors.muted}
                      strokeWidth={2}
                    />
                  </Pressable>

                  <Pressable
                    testID="deck-card-sort-trigger"
                    onPress={() => setActivePicker('sort')}
                    accessibilityRole="button"
                    accessibilityLabel="Chọn cách sắp xếp thẻ"
                    className={`flex-1 flex-row items-center justify-between rounded-xl border px-3 py-2.5 ${
                      sortOption !== 'default'
                        ? 'border-primary bg-primary-soft'
                        : 'border-border bg-surface'
                    }`}
                  >
                    <View className="flex-1 flex-row items-center gap-2">
                      <ArrowUpDown
                        size={15}
                        color={sortOption !== 'default' ? colors.primary : colors.muted}
                        strokeWidth={2}
                      />
                      <Text
                        numberOfLines={1}
                        className={`flex-1 text-xs font-semibold ${
                          sortOption !== 'default' ? 'text-primary' : 'text-foreground'
                        }`}
                      >
                        {activeSortLabel}
                      </Text>
                    </View>
                    <ChevronDown
                      size={15}
                      color={sortOption !== 'default' ? colors.primary : colors.muted}
                      strokeWidth={2}
                    />
                  </Pressable>
                </View>

                {hasScoredWordLevels ? (
                  <Pressable
                    testID="deck-card-word-level-trigger"
                    onPress={() => setActivePicker('wordLevel')}
                    accessibilityRole="button"
                    accessibilityLabel="Lọc theo cấp độ từ vựng"
                    className={`flex-row items-center justify-between rounded-xl border px-3 py-2.5 ${
                      wordLevelFilter !== 'all'
                        ? 'border-primary bg-primary-soft'
                        : 'border-border bg-surface'
                    }`}
                  >
                    <Text
                      className={`text-xs font-semibold ${
                        wordLevelFilter !== 'all' ? 'text-primary' : 'text-foreground'
                      }`}
                    >
                      Cấp độ từ: {activeWordLevelLabel}
                    </Text>
                    <ChevronDown
                      size={15}
                      color={wordLevelFilter !== 'all' ? colors.primary : colors.muted}
                      strokeWidth={2}
                    />
                  </Pressable>
                ) : null}

                <Modal
                  visible={activePicker !== null}
                  transparent
                  animationType="fade"
                  onRequestClose={() => setActivePicker(null)}
                >
                  <Pressable
                    testID="deck-card-picker-backdrop"
                    onPress={() => setActivePicker(null)}
                    className="flex-1 justify-end bg-black/50 p-4"
                  >
                    <Pressable
                      onPress={(e) => e.stopPropagation()}
                      className="gap-2 rounded-2xl border border-border bg-surface p-4"
                    >
                      <View className="flex-row items-center justify-between pb-1">
                        <Text className="text-base font-bold text-foreground">
                          {activePicker === 'status'
                            ? 'Lọc theo trạng thái'
                            : activePicker === 'wordLevel'
                              ? 'Lọc theo cấp độ CEFR'
                              : 'Sắp xếp thẻ'}
                        </Text>
                        <IconButton
                          testID="deck-card-picker-close"
                          accessibilityLabel="Đóng"
                          variant="ghost"
                          icon={<X size={18} color={colors.muted} strokeWidth={2} />}
                          onPress={() => setActivePicker(null)}
                        />
                      </View>

                      {activePicker === 'status'
                        ? STATUS_FILTER_OPTIONS.map((opt) => {
                            const selected = statusFilter === opt.value
                            return (
                              <Pressable
                                key={opt.value}
                                testID={`deck-card-filter-${opt.value}`}
                                onPress={() => {
                                  setStatusFilter(opt.value)
                                  setActivePicker(null)
                                }}
                                accessibilityRole="button"
                                accessibilityState={{ selected }}
                                className={`flex-row items-center justify-between rounded-xl px-3.5 py-3 ${
                                  selected ? 'bg-primary-soft' : 'bg-background'
                                }`}
                              >
                                <Text
                                  className={`text-sm font-medium ${
                                    selected ? 'font-semibold text-primary' : 'text-foreground'
                                  }`}
                                >
                                  {opt.label}
                                </Text>
                                {selected ? (
                                  <Check size={16} color={colors.primary} strokeWidth={2.5} />
                                ) : null}
                              </Pressable>
                            )
                          })
                        : activePicker === 'wordLevel'
                          ? WORD_LEVEL_OPTIONS.map((opt) => {
                              const selected = wordLevelFilter === opt.value
                              return (
                                <Pressable
                                  key={opt.value}
                                  testID={`deck-card-word-level-${opt.value}`}
                                  onPress={() => {
                                    setWordLevelFilter(opt.value)
                                    setActivePicker(null)
                                  }}
                                  accessibilityRole="button"
                                  accessibilityState={{ selected }}
                                  className={`flex-row items-center justify-between rounded-xl px-3.5 py-3 ${
                                    selected ? 'bg-primary-soft' : 'bg-background'
                                  }`}
                                >
                                  <Text
                                    className={`text-sm font-medium ${
                                      selected ? 'font-semibold text-primary' : 'text-foreground'
                                    }`}
                                  >
                                    {opt.label}
                                  </Text>
                                  {selected ? (
                                    <Check size={16} color={colors.primary} strokeWidth={2.5} />
                                  ) : null}
                                </Pressable>
                              )
                            })
                          : SORT_OPTIONS.map((opt) => {
                            const selected = sortOption === opt.value
                            return (
                              <Pressable
                                key={opt.value}
                                testID={`deck-card-sort-${opt.value}`}
                                onPress={() => {
                                  setSortOption(opt.value)
                                  setActivePicker(null)
                                }}
                                accessibilityRole="button"
                                accessibilityState={{ selected }}
                                className={`flex-row items-center justify-between rounded-xl px-3.5 py-3 ${
                                  selected ? 'bg-primary-soft' : 'bg-background'
                                }`}
                              >
                                <Text
                                  className={`text-sm font-medium ${
                                    selected ? 'font-semibold text-primary' : 'text-foreground'
                                  }`}
                                >
                                  {opt.label}
                                </Text>
                                {selected ? (
                                  <Check size={16} color={colors.primary} strokeWidth={2.5} />
                                ) : null}
                              </Pressable>
                            )
                          })}
                    </Pressable>
                  </Pressable>
                </Modal>
              </View>
            ) : null}

            {cards.length === 0 ? (
              <EmptyState
                testID="deck-detail-empty-cards"
                icon={<BookOpen size={24} color={colors.primary} strokeWidth={2} />}
                title="Bộ từ chưa có thẻ nào"
                description="Thêm từ vựng đầu tiên để bắt đầu học và ôn tập với bộ từ này."
                actionLabel="Thêm từ đầu tiên"
                onActionPress={navigateToCreateCard}
              />
            ) : filteredCards.length === 0 ? (
              <EmptyState
                testID="deck-detail-search-empty"
                icon={<Search size={24} color={colors.primary} strokeWidth={2} />}
                title="Không tìm thấy thẻ phù hợp"
                description="Thử từ khóa khác hoặc xóa bộ lọc đang chọn."
                actionLabel="Xóa bộ lọc"
                onActionPress={clearFilters}
              />
            ) : (
              <View testID="deck-detail-cards-list" className="gap-3">
                {filteredCards.map(renderCardItem)}
              </View>
            )}
          </View>
        </View>
      )}
    </ScreenContainer>
  )
}
