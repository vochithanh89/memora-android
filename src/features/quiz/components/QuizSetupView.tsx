import { Sparkles } from 'lucide-react-native'
import { Pressable, Text, View } from 'react-native'
import { AppBanner, Button, Card } from '@/components/ui'
import { useThemeColors } from '@/theme'
import type { QuizDirection } from '@/types/quiz'

const DIRECTIONS: { value: QuizDirection; label: string; hint: string }[] = [
  { value: 'word_to_meaning', label: 'Từ → Nghĩa', hint: 'Xem từ vựng, chọn nghĩa đúng' },
  { value: 'meaning_to_word', label: 'Nghĩa → Từ', hint: 'Xem nghĩa, chọn từ vựng đúng' },
]

export function QuizSetupView({
  cardCount,
  availableCounts,
  selectedCount,
  onSelectCount,
  selectedDirection,
  onSelectDirection,
  isOffline,
  onStartQuiz,
  onBack,
}: {
  cardCount: number
  availableCounts: number[]
  selectedCount: number
  onSelectCount: (cnt: number) => void
  selectedDirection: QuizDirection
  onSelectDirection: (dir: QuizDirection) => void
  isOffline: boolean
  onStartQuiz: () => void
  onBack: () => void
}) {
  const colors = useThemeColors()

  return (
    <View testID="quiz-setup" className="gap-5">
      {cardCount < 2 ? (
        <Card testID="quiz-not-enough-cards" variant="outlined" className="gap-3">
          <Text className="text-base font-bold text-foreground">Chưa đủ thẻ để làm Quiz</Text>
          <Text className="text-sm text-muted">
            Bộ từ cần có ít nhất 2 thẻ để tạo câu hỏi trắc nghiệm 4 đáp án.
          </Text>
          <Button title="Quay về bộ từ" variant="outline" onPress={onBack} />
        </Card>
      ) : (
        <>
          <Card variant="outlined" className="gap-3">
            <Text className="text-sm font-semibold text-foreground">Số lượng câu hỏi</Text>
            <View className="flex-row flex-wrap gap-2">
              {availableCounts.map((cnt) => {
                const active = selectedCount === cnt
                return (
                  <Pressable
                    key={cnt}
                    testID={`quiz-count-${cnt}`}
                    accessibilityRole="button"
                    accessibilityLabel={`${cnt} câu`}
                    accessibilityState={{ selected: active }}
                    onPress={() => onSelectCount(cnt)}
                    className={`min-h-[44px] items-center justify-center rounded-xl border px-4 py-2.5 ${
                      active ? 'border-primary bg-primary-soft' : 'border-border bg-background'
                    }`}
                  >
                    <Text
                      className={`text-sm font-semibold ${
                        active ? 'text-primary' : 'text-foreground'
                      }`}
                    >
                      {cnt} câu
                    </Text>
                  </Pressable>
                )
              })}
            </View>
          </Card>

          <Card variant="outlined" className="gap-3">
            <Text className="text-sm font-semibold text-foreground">Chiều câu hỏi</Text>
            <View className="gap-2">
              {DIRECTIONS.map((dir) => {
                const active = selectedDirection === dir.value
                return (
                  <Pressable
                    key={dir.value}
                    testID={`quiz-direction-${dir.value}`}
                    accessibilityRole="radio"
                    accessibilityLabel={dir.label}
                    accessibilityState={{ selected: active }}
                    onPress={() => onSelectDirection(dir.value)}
                    className={`min-h-[48px] justify-center gap-0.5 rounded-xl border p-3.5 ${
                      active ? 'border-primary bg-primary-soft' : 'border-border bg-background'
                    }`}
                  >
                    <Text
                      className={`text-sm font-semibold ${
                        active ? 'text-primary' : 'text-foreground'
                      }`}
                    >
                      {dir.label}
                    </Text>
                    <Text className="text-xs text-muted">{dir.hint}</Text>
                  </Pressable>
                )
              })}
            </View>
          </Card>

          {isOffline ? (
            <AppBanner
              testID="quiz-offline-banner"
              variant="warning"
              message="Trắc nghiệm cần kết nối Internet để lấy câu hỏi và đồng bộ tiến độ."
            />
          ) : null}

          <Button
            testID="quiz-start-button"
            title="Bắt đầu Quiz"
            disabled={isOffline}
            leftIcon={<Sparkles size={18} color={colors.primaryForeground} strokeWidth={2} />}
            onPress={onStartQuiz}
          />
        </>
      )}
    </View>
  )
}
