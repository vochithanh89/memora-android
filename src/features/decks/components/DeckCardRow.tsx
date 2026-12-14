import { Pencil, Trash2 } from 'lucide-react-native'
import { memo } from 'react'
import { Text, View } from 'react-native'
import { Badge, Card, IconButton } from '@/components/ui'
import { DifficultyBadge, RecallMeter } from '@/features/cards/CardMetricsBadges'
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

export const DeckCardRow = memo(function DeckCardRow({
  card,
  language,
  isPendingLocal,
  isAnyDeleting,
  isDeletingThis,
  onEdit,
  onDelete,
}: {
  card: CardItem
  language?: string
  isPendingLocal: boolean
  isAnyDeleting: boolean
  isDeletingThis: boolean
  onEdit: (card: CardItem) => void
  onDelete: (card: CardItem) => void
}) {
  const colors = useThemeColors()
  const statusMeta = CARD_STATUS_META[card.status]

  return (
    <Card testID={`deck-card-item-${card.id}`} variant="outlined" className="gap-2">
      <View className="flex-row items-start justify-between gap-2">
        <View className="flex-1 gap-0.5">
          <Text className="text-base font-bold text-foreground">{card.word}</Text>
          {card.ipa ? <Text className="text-xs text-muted">{card.ipa}</Text> : null}
        </View>
        <View className="flex-row items-center gap-1.5">
          <SpeakButton
            testID={`deck-card-speak-${card.id}`}
            text={card.word}
            language={language}
            size={16}
          />
          {isPendingLocal ? <Badge label="Chờ đồng bộ" variant="warning" /> : null}
          {card.partOfSpeech ? <Badge label={card.partOfSpeech} variant="neutral" /> : null}
          <Badge label={statusMeta.label} variant={statusMeta.variant} />
        </View>
      </View>
      <Text className="text-sm text-foreground">{card.meaning}</Text>
      {card.example ? <Text className="text-xs italic text-muted">{card.example}</Text> : null}
      <DifficultyBadge difficulty={card.difficulty} wordLevel={card.wordLevel} />
      <RecallMeter recallProbability={card.recallProbability} />
      {!isPendingLocal ? (
        <View className="flex-row justify-end gap-1 pt-1">
          <IconButton
            testID={`deck-card-edit-${card.id}`}
            accessibilityLabel={`Chỉnh sửa ${card.word}`}
            variant="ghost"
            disabled={isAnyDeleting}
            icon={<Pencil size={16} color={colors.foreground} strokeWidth={2} />}
            onPress={() => onEdit(card)}
          />
          <IconButton
            testID={`deck-card-delete-${card.id}`}
            accessibilityLabel={`Xóa ${card.word}`}
            variant="ghost"
            disabled={isAnyDeleting || isDeletingThis}
            icon={<Trash2 size={16} color={colors.destructive} strokeWidth={2} />}
            onPress={() => onDelete(card)}
          />
        </View>
      ) : null}
    </Card>
  )
})
