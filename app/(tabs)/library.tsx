import { useFocusEffect, useRouter } from 'expo-router'
import {
  BookOpen,
  Check,
  ChevronDown,
  Filter,
  Search,
  Users,
  X,
} from 'lucide-react-native'
import { useCallback, useEffect, useRef, useState } from 'react'
import { FlatList, Modal, Pressable, RefreshControl, Text, View } from 'react-native'
import { ApiError } from '@/api/errors'
import { libraryApi } from '@/api/library.api'
import {
  Badge,
  Card,
  EmptyState,
  ErrorState,
  IconButton,
  Input,
  LoadingState,
  ScreenContainer,
} from '@/components/ui'
import { useThemeColors } from '@/theme'
import type { CefrLevel } from '@/types/auth'
import type { LibraryDeck } from '@/types/dashboard'
import type { AgeGroup } from '@/types/library'

const LEVEL_OPTIONS: { value: CefrLevel | 'all'; label: string }[] = [
  { value: 'all', label: 'Tất cả cấp độ' },
  { value: 'A1', label: 'A1' },
  { value: 'A2', label: 'A2' },
  { value: 'B1', label: 'B1' },
  { value: 'B2', label: 'B2' },
  { value: 'C1', label: 'C1' },
  { value: 'C2', label: 'C2' },
]

const AGE_OPTIONS: { value: AgeGroup | 'all'; label: string }[] = [
  { value: 'all', label: 'Mọi lứa tuổi' },
  { value: 'kids', label: 'Trẻ em' },
  { value: 'teens', label: 'Thiếu niên' },
  { value: 'adults', label: 'Người lớn' },
]

function mapLibraryError(err: unknown): string {
  if (err instanceof ApiError) {
    if (err.isTimeout || err.isNetworkError) {
      return 'Không thể kết nối tới máy chủ để tải thư viện.'
    }
    if (err.message) return err.message
  }
  return 'Không thể tải thư viện bộ từ.'
}

export default function LibraryScreen() {
  const router = useRouter()
  const colors = useThemeColors()

  const [items, setItems] = useState<LibraryDeck[]>([])
  const [searchInput, setSearchInput] = useState('')
  const [debouncedQuery, setDebouncedQuery] = useState('')
  const [levelFilter, setLevelFilter] = useState<CefrLevel | 'all'>('all')
  const [ageFilter, setAgeFilter] = useState<AgeGroup | 'all'>('all')
  const [activePicker, setActivePicker] = useState<'level' | 'age' | null>(null)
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

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(searchInput.trim())
    }, 300)
    return () => clearTimeout(timer)
  }, [searchInput])

  const loadLibrary = useCallback(
    async (mode: 'initial' | 'refresh') => {
      if (mode === 'initial') {
        setIsLoading(true)
      } else {
        setIsRefreshing(true)
      }
      setError(null)

      try {
        const res = await libraryApi.listLibrary({
          q: debouncedQuery || undefined,
          level: levelFilter === 'all' ? undefined : levelFilter,
          age: ageFilter === 'all' ? undefined : ageFilter,
        })
        if (!mountedRef.current) return
        setItems(res.items)
        hasLoadedRef.current = true
      } catch (err) {
        if (!mountedRef.current) return
        setError(mapLibraryError(err))
      } finally {
        if (mountedRef.current) {
          setIsLoading(false)
          setIsRefreshing(false)
        }
      }
    },
    [ageFilter, debouncedQuery, levelFilter],
  )

  useFocusEffect(
    useCallback(() => {
      void loadLibrary(hasLoadedRef.current ? 'refresh' : 'initial')
    }, [loadLibrary]),
  )

  const activeLevelLabel =
    LEVEL_OPTIONS.find((opt) => opt.value === levelFilter)?.label ?? 'Tất cả cấp độ'
  const activeAgeLabel =
    AGE_OPTIONS.find((opt) => opt.value === ageFilter)?.label ?? 'Mọi lứa tuổi'

  const renderLibraryCard = ({ item }: { item: LibraryDeck }) => (
    <Card
      testID={`library-deck-card-${item.id}`}
      variant="outlined"
      onPress={() => router.push({ pathname: '/library/[id]', params: { id: item.id } })}
      className="mb-3 gap-2.5"
    >
      <View className="flex-row items-start justify-between gap-2">
        <View className="flex-1 gap-1">
          <Text className="text-base font-bold text-foreground" numberOfLines={1}>
            {item.title}
          </Text>
          <Text className="text-xs text-muted" numberOfLines={2}>
            {item.description}
          </Text>
        </View>
        <Badge label={item.level} variant="primary" />
      </View>

      <View className="flex-row flex-wrap items-center gap-1.5">
        <Badge label={`${item.cardCount} thẻ`} variant="neutral" />
        <Badge label={item.topic} variant="neutral" />
        {item.addedDeckId ? <Badge label="Đã thêm" variant="success" /> : null}
      </View>

      {item.sampleWords && item.sampleWords.length > 0 ? (
        <Text className="text-xs text-muted" numberOfLines={1}>
          Từ mẫu: {item.sampleWords.join(', ')}
        </Text>
      ) : null}
    </Card>
  )

  return (
    <ScreenContainer scrollable={false} withTabBarPadding contentClassName="gap-4">
      <View className="gap-1">
        <Text className="text-2xl font-bold text-foreground">Thư viện bộ từ</Text>
        <Text className="text-sm text-muted">
          Khám phá bộ từ vựng mẫu theo trình độ CEFR và thêm vào tài khoản.
        </Text>
      </View>

      <View className="gap-2.5">
        <Input
          testID="library-search-input"
          value={searchInput}
          onChangeText={setSearchInput}
          placeholder="Tìm theo tên hoặc chủ đề..."
          autoCapitalize="none"
          autoCorrect={false}
          rightSlot={
            searchInput.length > 0 ? (
              <IconButton
                testID="library-search-clear"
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
          <Pressable
            testID="library-level-trigger"
            onPress={() => setActivePicker('level')}
            className={`flex-1 flex-row items-center justify-between rounded-xl border px-3 py-2.5 ${
              levelFilter !== 'all'
                ? 'border-primary bg-primary-soft'
                : 'border-border bg-surface'
            }`}
          >
            <View className="flex-1 flex-row items-center gap-2">
              <Filter
                size={15}
                color={levelFilter !== 'all' ? colors.primary : colors.muted}
                strokeWidth={2}
              />
              <Text
                numberOfLines={1}
                className={`flex-1 text-xs font-semibold ${
                  levelFilter !== 'all' ? 'text-primary' : 'text-foreground'
                }`}
              >
                {activeLevelLabel}
              </Text>
            </View>
            <ChevronDown
              size={15}
              color={levelFilter !== 'all' ? colors.primary : colors.muted}
              strokeWidth={2}
            />
          </Pressable>

          <Pressable
            testID="library-age-trigger"
            onPress={() => setActivePicker('age')}
            className={`flex-1 flex-row items-center justify-between rounded-xl border px-3 py-2.5 ${
              ageFilter !== 'all'
                ? 'border-primary bg-primary-soft'
                : 'border-border bg-surface'
            }`}
          >
            <View className="flex-1 flex-row items-center gap-2">
              <Users
                size={15}
                color={ageFilter !== 'all' ? colors.primary : colors.muted}
                strokeWidth={2}
              />
              <Text
                numberOfLines={1}
                className={`flex-1 text-xs font-semibold ${
                  ageFilter !== 'all' ? 'text-primary' : 'text-foreground'
                }`}
              >
                {activeAgeLabel}
              </Text>
            </View>
            <ChevronDown
              size={15}
              color={ageFilter !== 'all' ? colors.primary : colors.muted}
              strokeWidth={2}
            />
          </Pressable>
        </View>
      </View>

      <Modal
        visible={activePicker !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setActivePicker(null)}
      >
        <Pressable
          onPress={() => setActivePicker(null)}
          className="flex-1 justify-end bg-black/50 p-4"
        >
          <Pressable
            onPress={(e) => e.stopPropagation()}
            className="gap-2 rounded-2xl border border-border bg-surface p-4"
          >
            <View className="flex-row items-center justify-between pb-1">
              <Text className="text-base font-bold text-foreground">
                {activePicker === 'level' ? 'Chọn trình độ CEFR' : 'Chọn nhóm tuổi'}
              </Text>
              <IconButton
                accessibilityLabel="Đóng"
                variant="ghost"
                icon={<X size={18} color={colors.muted} strokeWidth={2} />}
                onPress={() => setActivePicker(null)}
              />
            </View>

            {activePicker === 'level'
              ? LEVEL_OPTIONS.map((opt) => {
                  const selected = levelFilter === opt.value
                  return (
                    <Pressable
                      key={opt.value}
                      testID={`library-level-${opt.value}`}
                      onPress={() => {
                        setLevelFilter(opt.value)
                        setActivePicker(null)
                      }}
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
                      {selected ? <Check size={16} color={colors.primary} strokeWidth={2.5} /> : null}
                    </Pressable>
                  )
                })
              : AGE_OPTIONS.map((opt) => {
                  const selected = ageFilter === opt.value
                  return (
                    <Pressable
                      key={opt.value}
                      testID={`library-age-${opt.value}`}
                      onPress={() => {
                        setAgeFilter(opt.value)
                        setActivePicker(null)
                      }}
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
                      {selected ? <Check size={16} color={colors.primary} strokeWidth={2.5} /> : null}
                    </Pressable>
                  )
                })}
          </Pressable>
        </Pressable>
      </Modal>

      {isLoading ? (
        <LoadingState testID="library-loading" variant="skeleton" />
      ) : error ? (
        <ErrorState
          testID="library-error"
          retryTestID="library-retry-button"
          title="Không thể tải thư viện"
          message={error}
          onRetry={() => void loadLibrary('initial')}
        />
      ) : items.length === 0 ? (
        <View className="flex-1 justify-center">
          <EmptyState
            testID="library-empty"
            icon={<BookOpen size={24} color={colors.primary} strokeWidth={2} />}
            title="Không tìm thấy bộ từ phù hợp"
            description="Thử từ khóa khác hoặc xóa bộ lọc để xem toàn bộ thư viện."
            actionLabel={
              searchInput.trim() || levelFilter !== 'all' || ageFilter !== 'all'
                ? 'Xóa bộ lọc'
                : undefined
            }
            onActionPress={() => {
              setSearchInput('')
              setLevelFilter('all')
              setAgeFilter('all')
            }}
          />
        </View>
      ) : (
        <FlatList
          testID="library-list"
          data={items}
          keyExtractor={(item) => item.id}
          renderItem={renderLibraryCard}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingBottom: 16 }}
          refreshControl={
            <RefreshControl
              refreshing={isRefreshing}
              onRefresh={() => void loadLibrary('refresh')}
              tintColor={colors.primary}
              colors={[colors.primary]}
            />
          }
        />
      )}
    </ScreenContainer>
  )
}
