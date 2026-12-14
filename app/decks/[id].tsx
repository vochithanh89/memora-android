import { useLocalSearchParams, useRouter } from 'expo-router'
import { ArrowLeft, BookOpen, FileSpreadsheet, Pencil, Trash2 } from 'lucide-react-native'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { FlatList, RefreshControl, Text, View, type ListRenderItem } from 'react-native'
import {
  AppBanner,
  Button,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  IconButton,
  LoadingState,
  ScreenContainer,
  SectionHeader,
} from '@/components/ui'
import {
  filterAndSortCards,
  type CardSortOption,
  type CardStatusFilter,
  type CardWordLevelFilter,
} from '@/features/cards/filter-sort'
import { DeckCardFilters } from '@/features/decks/components/DeckCardFilters'
import { DeckCardRow } from '@/features/decks/components/DeckCardRow'
import { DeckSummaryCard } from '@/features/decks/components/DeckSummaryCard'
import { useDeckDetailActions } from '@/features/decks/hooks/useDeckDetailActions'
import { useDeckDetail } from '@/features/decks/useDeckDetail'
import { SyncStatusBanner } from '@/features/offline/SyncStatusBanner'
import { useThemeColors } from '@/theme'
import type { CardItem } from '@/types/deck'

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

  const {
    isDeleting,
    deleteError,
    deletingCardId,
    confirmTarget,
    cardError,
    handleDeleteDeckPress,
    handleDeleteCardPress,
    confirmDelete,
    cancelDelete,
  } = useDeckDetailActions({
    deckId,
    hasDeck: Boolean(deck),
    onDeckDeleted: () => router.back(),
    onCardDeleted: refresh,
  })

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

  const clearFilters = useCallback(() => {
    setSearchQuery('')
    setStatusFilter('all')
    setWordLevelFilter('all')
    setSortOption('default')
    setActivePicker(null)
  }, [])

  const navigateToCreateCard = useCallback(() => {
    if (!deck) return
    router.push({ pathname: '/cards/form', params: { deckId: deck.id } })
  }, [deck, router])

  const handleEditCard = useCallback(
    (card: CardItem) => {
      router.push({
        pathname: '/cards/form',
        params: { deckId: card.deckId, cardId: card.id },
      })
    },
    [router],
  )

  const deckLanguage = deck?.language

  const renderCardItem: ListRenderItem<CardItem> = useCallback(
    ({ item }) => (
      <DeckCardRow
        card={item}
        language={deckLanguage}
        isPendingLocal={pendingLocalIds.has(item.id)}
        isAnyDeleting={Boolean(deletingCardId)}
        isDeletingThis={deletingCardId === item.id}
        onEdit={handleEditCard}
        onDelete={handleDeleteCardPress}
      />
    ),
    [deckLanguage, deletingCardId, handleDeleteCardPress, handleEditCard, pendingLocalIds],
  )

  const keyExtractor = useCallback((item: CardItem) => item.id, [])

  const listHeader = useMemo(() => {
    if (!deck) return null
    return (
      <View className="mb-2 gap-5">
        <SyncStatusBanner
          isFromCache={isFromCache}
          syncedAt={cachedSyncedAt}
          onSyncPress={() => void syncNow()}
        />

        {deleteError ? (
          <AppBanner
            testID="deck-detail-delete-error"
            variant="error"
            message={deleteError}
          />
        ) : null}

        <DeckSummaryCard
          deck={deck}
          onStudy={() =>
            router.push({ pathname: '/study/[deckId]', params: { deckId: deck.id } })
          }
          onReview={() =>
            router.push({ pathname: '/review/[deckId]', params: { deckId: deck.id } })
          }
          onQuiz={() =>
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
            <AppBanner
              testID="deck-detail-card-error"
              variant="error"
              message={cardError}
            />
          ) : null}

          {cards.length >= 1 ? (
            <DeckCardFilters
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
              statusFilter={statusFilter}
              onStatusFilterChange={setStatusFilter}
              wordLevelFilter={wordLevelFilter}
              onWordLevelFilterChange={setWordLevelFilter}
              sortOption={sortOption}
              onSortOptionChange={setSortOption}
              hasScoredWordLevels={hasScoredWordLevels}
              activePicker={activePicker}
              onActivePickerChange={setActivePicker}
            />
          ) : null}
        </View>
      </View>
    )
  }, [
    activePicker,
    cachedSyncedAt,
    cardError,
    cards.length,
    colors.foreground,
    deck,
    deleteError,
    hasScoredWordLevels,
    isFromCache,
    navigateToCreateCard,
    router,
    searchQuery,
    sortOption,
    statusFilter,
    syncNow,
    wordLevelFilter,
  ])

  return (
    <ScreenContainer scrollable={false}>
      <View className="mb-4 flex-row items-center justify-between gap-3">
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
          <View className="flex-row items-center gap-1">
            <IconButton
              testID="deck-detail-edit"
              accessibilityLabel="Chỉnh sửa bộ từ"
              icon={<Pencil size={18} color={colors.foreground} strokeWidth={2} />}
              onPress={() =>
                router.push({ pathname: '/decks/form', params: { id: deck.id } })
              }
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
        <FlatList
          testID="deck-detail-cards-list"
          data={filteredCards}
          keyExtractor={keyExtractor}
          extraData={{ deletingCardId, pendingLocalIds }}
          renderItem={renderCardItem}
          ListHeaderComponent={listHeader ?? undefined}
          ListEmptyComponent={
            cards.length === 0 ? (
              <EmptyState
                testID="deck-detail-empty-cards"
                icon={<BookOpen size={24} color={colors.primary} strokeWidth={2} />}
                title="Bộ từ chưa có thẻ nào"
                description="Thêm từ vựng đầu tiên để bắt đầu học và ôn tập với bộ từ này."
                actionLabel="Thêm từ đầu tiên"
                onActionPress={navigateToCreateCard}
              />
            ) : (
              <EmptyState
                testID="deck-detail-search-empty"
                title="Không tìm thấy thẻ phù hợp"
                description="Thử thay đổi từ khóa tìm kiếm hoặc bộ lọc hiện tại."
                actionLabel="Xóa bộ lọc"
                onActionPress={clearFilters}
              />
            )
          }
          refreshControl={
            <RefreshControl
              refreshing={isRefreshing}
              onRefresh={refresh}
              tintColor={colors.primary}
              colors={[colors.primary]}
            />
          }
          keyboardShouldPersistTaps="handled"
          initialNumToRender={10}
          maxToRenderPerBatch={10}
          windowSize={7}
          contentContainerClassName="gap-3 pb-6"
        />
      )}
      <ConfirmDialog
        visible={confirmTarget !== null}
        testID={confirmTarget?.kind === 'card' ? 'card-delete-dialog' : 'deck-delete-dialog'}
        confirmTestID={
          confirmTarget?.kind === 'card'
            ? 'card-delete-dialog-confirm'
            : 'deck-delete-dialog-confirm'
        }
        cancelTestID={
          confirmTarget?.kind === 'card'
            ? 'card-delete-dialog-cancel'
            : 'deck-delete-dialog-cancel'
        }
        title={confirmTarget?.kind === 'card' ? 'Xóa thẻ' : 'Xóa bộ từ'}
        message={
          confirmTarget?.kind === 'card'
            ? cardError
              ? `Bạn có chắc muốn xóa thẻ "${confirmTarget.card.word}"?\n\nLỗi: ${cardError}`
              : `Bạn có chắc muốn xóa thẻ "${confirmTarget.card.word}"?`
            : deleteError
              ? `Bạn có chắc muốn xóa bộ từ "${deck?.title ?? ''}"? Tất cả thẻ trong bộ từ này cũng sẽ bị xóa.\n\nLỗi: ${deleteError}`
              : `Bạn có chắc muốn xóa bộ từ "${deck?.title ?? ''}"? Tất cả thẻ trong bộ từ này cũng sẽ bị xóa.`
        }
        confirmText="Xóa"
        cancelText="Hủy"
        variant="destructive"
        loading={isDeleting || Boolean(deletingCardId)}
        onConfirm={confirmDelete}
        onCancel={cancelDelete}
      />
    </ScreenContainer>
  )
}
