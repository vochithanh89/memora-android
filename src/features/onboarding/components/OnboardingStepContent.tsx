import { GraduationCap } from 'lucide-react-native'
import { Pressable, Text, View } from 'react-native'
import { Badge, Button, Card } from '@/components/ui'
import {
  AGE_GROUP_OPTIONS,
  CEFR_LEVELS,
  DAILY_MINUTES_CARDS,
  LEARNING_GOAL_OPTIONS,
  LEARNING_INTEREST_OPTIONS,
} from '@/features/profile/constants'
import { useThemeColors } from '@/theme'
import type { CefrLevel } from '@/types/auth'
import type { AgeGroup } from '@/types/library'
import type { DailyMinutesOption, LearningGoal, LearningInterest } from '@/types/onboarding'

export function OnboardingStepContent({
  step,
  ageGroup,
  onSelectAgeGroup,
  level,
  onSelectLevel,
  onStartPlacement,
  goals,
  onToggleGoal,
  effectiveTargetLevel,
  onSelectTargetLevel,
  interests,
  onToggleInterest,
  dailyMinutes,
  onSelectDailyMinutes,
}: {
  step: number
  ageGroup: AgeGroup | null
  onSelectAgeGroup: (val: AgeGroup) => void
  level: CefrLevel | null
  onSelectLevel: (val: CefrLevel) => void
  onStartPlacement: () => void
  goals: LearningGoal[]
  onToggleGoal: (val: LearningGoal) => void
  effectiveTargetLevel: CefrLevel | null
  onSelectTargetLevel: (val: CefrLevel) => void
  interests: LearningInterest[]
  onToggleInterest: (val: LearningInterest) => void
  dailyMinutes: DailyMinutesOption | null
  onSelectDailyMinutes: (val: DailyMinutesOption) => void
}) {
  const colors = useThemeColors()

  if (step === 0) {
    return (
      <Card variant="outlined" className="gap-3">
        <View className="gap-2.5">
          {AGE_GROUP_OPTIONS.map((ag) => {
            const active = ageGroup === ag.value
            return (
              <Pressable
                key={ag.value}
                testID={`onboarding-age-${ag.value}`}
                accessibilityRole="radio"
                accessibilityLabel={ag.label}
                accessibilityState={{ selected: active }}
                onPress={() => onSelectAgeGroup(ag.value)}
                className={`min-h-[48px] justify-center rounded-xl border px-4 py-3.5 ${
                  active ? 'border-primary bg-primary-soft' : 'border-border bg-background'
                }`}
              >
                <Text
                  className={`text-sm font-semibold ${
                    active ? 'text-primary' : 'text-foreground'
                  }`}
                >
                  {ag.label}
                </Text>
              </Pressable>
            )
          })}
        </View>
      </Card>
    )
  }

  if (step === 1) {
    return (
      <View className="gap-3">
        <Card variant="outlined" className="gap-3">
          <Text className="text-sm font-bold text-foreground">Chọn trình độ hiện tại</Text>
          <View className="flex-row flex-wrap gap-2">
            {CEFR_LEVELS.map((lv) => {
              const active = level === lv
              return (
                <Pressable
                  key={lv}
                  testID={`onboarding-level-${lv}`}
                  accessibilityRole="radio"
                  accessibilityLabel={`Trình độ hiện tại ${lv}`}
                  accessibilityState={{ selected: active }}
                  onPress={() => onSelectLevel(lv)}
                  className={`min-h-[44px] items-center justify-center rounded-xl border px-4 py-2.5 ${
                    active ? 'border-primary bg-primary-soft' : 'border-border bg-background'
                  }`}
                >
                  <Text
                    className={`text-xs font-bold ${
                      active ? 'text-primary' : 'text-foreground'
                    }`}
                  >
                    {lv}
                  </Text>
                </Pressable>
              )
            })}
          </View>
        </Card>

        <Card variant="soft" className="gap-3">
          <Text className="text-xs leading-5 text-muted">
            Chưa chắc chắn trình độ hiện tại? Hãy làm bài kiểm tra ngắn ngay tại đây.
          </Text>
          <Button
            testID="onboarding-start-placement"
            title="Làm bài kiểm tra trình độ"
            variant="outline"
            size="sm"
            leftIcon={<GraduationCap size={16} color={colors.foreground} strokeWidth={2} />}
            onPress={onStartPlacement}
          />
        </Card>
      </View>
    )
  }

  if (step === 2) {
    return (
      <Card variant="outlined" className="gap-4">
        <View className="gap-2.5">
          <Text className="text-sm font-bold text-foreground">Mục tiêu học tập</Text>
          <View className="flex-row flex-wrap gap-2">
            {LEARNING_GOAL_OPTIONS.map((g) => {
              const active = goals.includes(g.value)
              return (
                <Pressable
                  key={g.value}
                  testID={`onboarding-goal-${g.value}`}
                  accessibilityRole="checkbox"
                  accessibilityLabel={g.label}
                  accessibilityState={{ checked: active }}
                  onPress={() => onToggleGoal(g.value)}
                  className={`min-h-[44px] items-center justify-center rounded-full border px-3.5 py-2 ${
                    active ? 'border-primary bg-primary-soft' : 'border-border bg-background'
                  }`}
                >
                  <Text
                    className={`text-xs font-medium ${
                      active ? 'text-primary' : 'text-foreground'
                    }`}
                  >
                    {g.label}
                  </Text>
                </Pressable>
              )
            })}
          </View>
        </View>

        <View className="gap-2.5">
          <Text className="text-sm font-bold text-foreground">Trình độ mục tiêu</Text>
          <View className="flex-row flex-wrap gap-2">
            {CEFR_LEVELS.filter(
              (lv) => !level || CEFR_LEVELS.indexOf(lv) >= CEFR_LEVELS.indexOf(level),
            ).map((lv) => {
              const active = effectiveTargetLevel === lv
              return (
                <Pressable
                  key={lv}
                  testID={`onboarding-target-${lv}`}
                  accessibilityRole="radio"
                  accessibilityLabel={`Trình độ mục tiêu ${lv}`}
                  accessibilityState={{ selected: active }}
                  onPress={() => onSelectTargetLevel(lv)}
                  className={`min-h-[44px] items-center justify-center rounded-xl border px-3.5 py-2 ${
                    active ? 'border-primary bg-primary-soft' : 'border-border bg-background'
                  }`}
                >
                  <Text
                    className={`text-xs font-bold ${
                      active ? 'text-primary' : 'text-foreground'
                    }`}
                  >
                    {lv}
                  </Text>
                </Pressable>
              )
            })}
          </View>
        </View>
      </Card>
    )
  }

  if (step === 3) {
    return (
      <Card variant="outlined" className="gap-3">
        <View className="flex-row flex-wrap gap-2">
          {LEARNING_INTEREST_OPTIONS.map((item) => {
            const active = interests.includes(item.value)
            return (
              <Pressable
                key={item.value}
                testID={`onboarding-interest-${item.value}`}
                accessibilityRole="checkbox"
                accessibilityLabel={item.label}
                accessibilityState={{ checked: active }}
                onPress={() => onToggleInterest(item.value)}
                className={`min-h-[44px] items-center justify-center rounded-full border px-3.5 py-2 ${
                  active ? 'border-primary bg-primary-soft' : 'border-border bg-background'
                }`}
              >
                <Text
                  className={`text-xs font-medium ${
                    active ? 'text-primary' : 'text-foreground'
                  }`}
                >
                  {item.label}
                </Text>
              </Pressable>
            )
          })}
        </View>
      </Card>
    )
  }

  return (
    <Card variant="outlined" className="gap-2.5">
      {DAILY_MINUTES_CARDS.map((card) => {
        const active = dailyMinutes === card.minutes
        return (
          <Pressable
            key={card.minutes}
            testID={`onboarding-minutes-${card.minutes}`}
            accessibilityRole="radio"
            accessibilityLabel={card.title}
            accessibilityState={{ selected: active }}
            onPress={() => onSelectDailyMinutes(card.minutes)}
            className={`min-h-[48px] justify-center rounded-xl border px-4 py-3 ${
              active ? 'border-primary bg-primary-soft' : 'border-border bg-background'
            }`}
          >
            <View className="flex-row items-center justify-between gap-2">
              <Text
                className={`text-sm font-bold ${
                  active ? 'text-primary' : 'text-foreground'
                }`}
              >
                {card.title}
              </Text>
              {card.recommended ? <Badge label="Gợi ý" variant="primary" /> : null}
            </View>
            <Text className="mt-0.5 text-xs text-muted">{card.subtitle}</Text>
            <Text className="mt-0.5 text-xs text-muted">{card.cardsHint}</Text>
          </Pressable>
        )
      })}
    </Card>
  )
}
