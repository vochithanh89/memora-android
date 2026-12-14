import { ArrowUpDown, ChevronDown, Filter, Search, X } from 'lucide-react-native'
import { Pressable, Text, View } from 'react-native'
import { IconButton, Input, PickerModal } from '@/components/ui'
import type {
  CardSortOption,
  CardStatusFilter,
  CardWordLevelFilter,
} from '@/features/cards/filter-sort'
import { useThemeColors } from '@/theme'

export const STATUS_FILTER_OPTIONS: { value: CardStatusFilter; label: string }[] = [
  { value: 'all', label: 'Tất cả' },
  { value: 'new', label: 'Mới' },
  { value: 'learning', label: 'Đang học' },
  { value: 'mastered', label: 'Thành thạo' },
]

export const SORT_OPTIONS: { value: CardSortOption; label: string }[] = [
  { value: 'default', label: 'Mặc định' },
  { value: 'az', label: 'Từ A → Z' },
  { value: 'za', label: 'Từ Z → A' },
  { value: 'newest', label: 'Mới nhất' },
  { value: 'oldest', label: 'Cũ nhất' },
  { value: 'easy', label: 'Dễ nhất' },
  { value: 'hard', label: 'Khó nhất' },
]

export const WORD_LEVEL_OPTIONS: { value: CardWordLevelFilter; label: string }[] = [
  { value: 'all', label: 'Mọi cấp độ' },
  { value: 'A1', label: 'A1' },
  { value: 'A2', label: 'A2' },
  { value: 'B1', label: 'B1' },
  { value: 'B2', label: 'B2' },
  { value: 'C1', label: 'C1' },
  { value: 'C2', label: 'C2' },
]

export function DeckCardFilters({
  searchQuery,
  onSearchChange,
  statusFilter,
  onStatusFilterChange,
  wordLevelFilter,
  onWordLevelFilterChange,
  sortOption,
  onSortOptionChange,
  hasScoredWordLevels,
  activePicker,
  onActivePickerChange,
}: {
  searchQuery: string
  onSearchChange: (q: string) => void
  statusFilter: CardStatusFilter
  onStatusFilterChange: (value: CardStatusFilter) => void
  wordLevelFilter: CardWordLevelFilter
  onWordLevelFilterChange: (value: CardWordLevelFilter) => void
  sortOption: CardSortOption
  onSortOptionChange: (value: CardSortOption) => void
  hasScoredWordLevels: boolean
  activePicker: 'status' | 'wordLevel' | 'sort' | null
  onActivePickerChange: (picker: 'status' | 'wordLevel' | 'sort' | null) => void
}) {
  const colors = useThemeColors()

  const activeStatusLabel =
    STATUS_FILTER_OPTIONS.find((opt) => opt.value === statusFilter)?.label ?? 'Tất cả'
  const activeWordLevelLabel =
    WORD_LEVEL_OPTIONS.find((opt) => opt.value === wordLevelFilter)?.label ?? 'Mọi cấp độ'
  const activeSortLabel =
    SORT_OPTIONS.find((opt) => opt.value === sortOption)?.label ?? 'Mặc định'

  return (
    <View className="gap-2.5">
      <Input
        testID="deck-detail-card-search"
        value={searchQuery}
        onChangeText={onSearchChange}
        placeholder="Tìm từ, nghĩa hoặc ví dụ..."
        autoCapitalize="none"
        autoCorrect={false}
        rightSlot={
          searchQuery.length > 0 ? (
            <IconButton
              testID="deck-detail-card-search-clear"
              accessibilityLabel="Xóa tìm kiếm"
              variant="ghost"
              icon={<X size={16} color={colors.muted} strokeWidth={2} />}
              onPress={() => onSearchChange('')}
            />
          ) : (
            <Search size={18} color={colors.muted} strokeWidth={2} />
          )
        }
      />

      <View className="flex-row gap-2">
        <Pressable
          testID="deck-card-filter-trigger"
          onPress={() => onActivePickerChange('status')}
          accessibilityRole="button"
          accessibilityLabel="Chọn trạng thái thẻ"
          className={`min-h-[44px] flex-1 flex-row items-center justify-between rounded-xl border px-3 py-2.5 ${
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
          onPress={() => onActivePickerChange('sort')}
          accessibilityRole="button"
          accessibilityLabel="Chọn cách sắp xếp thẻ"
          className={`min-h-[44px] flex-1 flex-row items-center justify-between rounded-xl border px-3 py-2.5 ${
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
          onPress={() => onActivePickerChange('wordLevel')}
          accessibilityRole="button"
          accessibilityLabel="Lọc theo cấp độ từ vựng"
          className={`min-h-[44px] flex-row items-center justify-between rounded-xl border px-3 py-2.5 ${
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

      <PickerModal
        visible={activePicker !== null}
        testID="deck-card-picker-modal"
        backdropTestID="deck-card-picker-backdrop"
        closeTestID="deck-card-picker-close"
        title={
          activePicker === 'status'
            ? 'Lọc theo trạng thái'
            : activePicker === 'wordLevel'
              ? 'Lọc theo cấp độ CEFR'
              : 'Sắp xếp thẻ'
        }
        options={
          activePicker === 'status'
            ? STATUS_FILTER_OPTIONS.map((opt) => ({
                value: opt.value,
                label: opt.label,
                testID: `deck-card-filter-${opt.value}`,
              }))
            : activePicker === 'wordLevel'
              ? WORD_LEVEL_OPTIONS.map((opt) => ({
                  value: opt.value,
                  label: opt.label,
                  testID: `deck-card-word-level-${opt.value}`,
                }))
              : SORT_OPTIONS.map((opt) => ({
                  value: opt.value,
                  label: opt.label,
                  testID: `deck-card-sort-${opt.value}`,
                }))
        }
        selectedValue={
          activePicker === 'status'
            ? statusFilter
            : activePicker === 'wordLevel'
              ? wordLevelFilter
              : sortOption
        }
        onSelect={(val) => {
          if (activePicker === 'status') {
            onStatusFilterChange(val as CardStatusFilter)
          } else if (activePicker === 'wordLevel') {
            onWordLevelFilterChange(val as CardWordLevelFilter)
          } else {
            onSortOptionChange(val as CardSortOption)
          }
        }}
        onClose={() => onActivePickerChange(null)}
      />
    </View>
  )
}
