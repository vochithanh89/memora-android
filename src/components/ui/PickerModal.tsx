import { Check, X } from 'lucide-react-native'
import { useEffect, useMemo, useState } from 'react'
import {
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  Text,
  View,
} from 'react-native'
import { useThemeColors } from '@/theme'
import { IconButton } from './IconButton'
import { Input } from './Input'

export type PickerOption<T extends string = string> = {
  value: T
  label: string
  testID?: string
}

export type PickerModalProps<T extends string = string> = {
  visible: boolean
  title: string
  options: readonly PickerOption<T>[]
  selectedValue?: T | null
  onSelect: (value: T) => void
  onClose: () => void
  searchable?: boolean
  searchQuery?: string
  onSearchChange?: (query: string) => void
  searchPlaceholder?: string
  emptyText?: string
  testID?: string
  backdropTestID?: string
  closeTestID?: string
  searchTestID?: string
}

export function PickerModal<T extends string = string>({
  visible,
  title,
  options,
  selectedValue,
  onSelect,
  onClose,
  searchable = false,
  searchQuery,
  onSearchChange,
  searchPlaceholder = 'Tìm kiếm...',
  emptyText = 'Không tìm thấy kết quả phù hợp.',
  testID = 'picker-modal',
  backdropTestID = 'picker-modal-backdrop',
  closeTestID = 'picker-modal-close',
  searchTestID = 'picker-modal-search',
}: PickerModalProps<T>) {
  const colors = useThemeColors()
  const [internalQuery, setInternalQuery] = useState('')

  const isControlledSearch = searchQuery !== undefined
  const activeQuery = isControlledSearch ? searchQuery : internalQuery

  useEffect(() => {
    if (!visible && !isControlledSearch) {
      setInternalQuery('')
    }
  }, [visible, isControlledSearch])

  const filteredOptions = useMemo(() => {
    if (!searchable) return options
    const q = activeQuery.trim().toLowerCase()
    if (!q) return options
    return options.filter(
      (opt) => opt.label.toLowerCase().includes(q) || opt.value.toLowerCase().includes(q),
    )
  }, [activeQuery, options, searchable])

  function handleSearchChange(text: string) {
    if (onSearchChange) {
      onSearchChange(text)
    }
    if (!isControlledSearch) {
      setInternalQuery(text)
    }
  }

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <Pressable
        testID={backdropTestID}
        accessibilityRole="button"
        accessibilityLabel="Đóng hộp thoại chọn"
        onPress={onClose}
        className="flex-1 justify-end bg-foreground/45 p-4"
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          className="max-h-[75%] w-full"
        >
          <Pressable
            testID={testID}
            accessibilityViewIsModal
            onPress={(e) => e.stopPropagation()}
            className="max-h-full gap-3 rounded-2xl border border-border bg-surface p-4"
          >
            <View className="flex-row items-center justify-between">
              <Text testID={`${testID}-title`} className="flex-1 text-base font-bold text-foreground">
                {title}
              </Text>
              <IconButton
                testID={closeTestID}
                accessibilityLabel="Đóng"
                variant="ghost"
                icon={<X size={18} color={colors.muted} strokeWidth={2} />}
                onPress={onClose}
              />
            </View>

            {searchable ? (
              <Input
                testID={searchTestID}
                accessibilityLabel={searchPlaceholder}
                value={activeQuery}
                onChangeText={handleSearchChange}
                placeholder={searchPlaceholder}
                autoCapitalize="none"
                autoCorrect={false}
              />
            ) : null}

            <FlatList
              data={filteredOptions}
              keyExtractor={(item) => item.value}
              keyboardShouldPersistTaps="handled"
              ListEmptyComponent={
                <View testID={`${testID}-empty`} className="items-center py-6">
                  <Text className="text-sm text-muted">{emptyText}</Text>
                </View>
              }
              renderItem={({ item }) => {
                const selected = selectedValue === item.value
                return (
                  <Pressable
                    testID={item.testID}
                    accessibilityRole="button"
                    accessibilityLabel={item.label}
                    accessibilityState={{ selected }}
                    onPress={() => {
                      onSelect(item.value)
                      onClose()
                    }}
                    className={`mb-1.5 min-h-[44px] flex-row items-center justify-between rounded-xl px-3.5 py-2.5 ${
                      selected ? 'bg-primary-soft' : 'bg-background'
                    }`}
                  >
                    <Text
                      className={`flex-1 pr-2 text-sm font-medium ${
                        selected ? 'font-semibold text-primary' : 'text-foreground'
                      }`}
                    >
                      {item.label}
                    </Text>
                    {selected ? <Check size={16} color={colors.primary} strokeWidth={2.5} /> : null}
                  </Pressable>
                )
              }}
            />
          </Pressable>
        </KeyboardAvoidingView>
      </Pressable>
    </Modal>
  )
}
