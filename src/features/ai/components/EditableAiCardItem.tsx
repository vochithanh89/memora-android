import { CheckSquare, Square } from 'lucide-react-native'
import { memo } from 'react'
import { Pressable, Text, View } from 'react-native'
import { Badge, Card, Input } from '@/components/ui'
import { useThemeColors } from '@/theme'
import type { AiCard } from '@/types/ai'

export type EditableAiCard = AiCard & {
  selected: boolean
}

export const EditableAiCardItem = memo(function EditableAiCardItem({
  card,
  index,
  isSaving,
  onUpdateField,
}: {
  card: EditableAiCard
  index: number
  isSaving: boolean
  onUpdateField: (index: number, patch: Partial<EditableAiCard>) => void
}) {
  const colors = useThemeColors()

  return (
    <Card variant="outlined" className="gap-3">
      <View className="flex-row items-center justify-between gap-2">
        <Pressable
          testID={`text-to-deck-toggle-${index}`}
          onPress={() => onUpdateField(index, { selected: !card.selected })}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: card.selected }}
          className="min-h-[44px] flex-row items-center gap-2"
        >
          {card.selected ? (
            <CheckSquare size={20} color={colors.primary} strokeWidth={2} />
          ) : (
            <Square size={20} color={colors.muted} strokeWidth={2} />
          )}
          <Text className="text-sm font-bold text-foreground">Thẻ #{index + 1}</Text>
        </Pressable>
        {card.partOfSpeech ? <Badge label={card.partOfSpeech} variant="neutral" /> : null}
      </View>

      <Input
        testID={`text-to-deck-word-${index}`}
        label="Từ vựng"
        value={card.word}
        onChangeText={(val) => onUpdateField(index, { word: val })}
        editable={!isSaving}
      />
      <Input
        testID={`text-to-deck-meaning-${index}`}
        label="Nghĩa"
        value={card.meaning}
        onChangeText={(val) => onUpdateField(index, { meaning: val })}
        editable={!isSaving}
      />
      <View className="flex-row gap-2">
        <View className="flex-1">
          <Input
            testID={`text-to-deck-ipa-${index}`}
            label="IPA"
            value={card.ipa}
            onChangeText={(val) => onUpdateField(index, { ipa: val })}
            editable={!isSaving}
          />
        </View>
        <View className="flex-1">
          <Input
            testID={`text-to-deck-pos-${index}`}
            label="Loại từ"
            value={card.partOfSpeech}
            onChangeText={(val) => onUpdateField(index, { partOfSpeech: val })}
            editable={!isSaving}
          />
        </View>
      </View>
      <Input
        testID={`text-to-deck-example-${index}`}
        label="Ví dụ"
        value={card.example}
        onChangeText={(val) => onUpdateField(index, { example: val })}
        editable={!isSaving}
      />
    </Card>
  )
})
