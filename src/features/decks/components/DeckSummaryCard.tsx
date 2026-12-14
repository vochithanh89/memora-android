import { BookOpen, Repeat, Sparkles } from 'lucide-react-native'
import { Text, View } from 'react-native'
import { Badge, Button, Card, ProgressBar } from '@/components/ui'
import { useThemeColors } from '@/theme'
import type { Deck } from '@/types/deck'

export function DeckSummaryCard({
  deck,
  onStudy,
  onReview,
  onQuiz,
}: {
  deck: Deck
  onStudy: () => void
  onReview: () => void
  onQuiz: () => void
}) {
  const colors = useThemeColors()

  return (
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
              onPress={onStudy}
            />
          </View>
          <View className="flex-1">
            <Button
              testID="deck-detail-review"
              title="Ôn tập"
              variant="primary"
              disabled={deck.cardCount === 0}
              leftIcon={<Repeat size={18} color={colors.primaryForeground} strokeWidth={2} />}
              onPress={onReview}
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
          onPress={onQuiz}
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
  )
}
