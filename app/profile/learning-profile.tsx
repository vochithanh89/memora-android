import { useRouter } from 'expo-router'
import { ArrowLeft, Check, CheckCircle2, Circle } from 'lucide-react-native'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Pressable, Text, View } from 'react-native'
import { ApiError } from '@/api/errors'
import { onboardingApi } from '@/api/onboarding.api'
import { profileApi } from '@/api/profile.api'
import {
  Badge,
  Button,
  Card,
  ErrorState,
  IconButton,
  Input,
  LoadingState,
  ScreenContainer,
} from '@/components/ui'
import {
  AGE_GROUP_OPTIONS,
  CEFR_LEVELS,
  DAILY_MINUTES_CARDS,
  DAILY_MINUTES_OPTIONS,
  LEARNING_GOAL_OPTIONS,
  LEARNING_INTEREST_OPTIONS,
  validateDailyNewLimit,
} from '@/features/profile/constants'
import { useAuthStore } from '@/stores/auth.store'
import { useThemeColors } from '@/theme'
import type { CefrLevel } from '@/types/auth'
import type { AgeGroup } from '@/types/library'
import type {
  DailyMinutesOption,
  LearnerProfile,
  LearningGoal,
  LearningInterest,
} from '@/types/onboarding'

function toCefrLevel(value: string | null | undefined, fallback: CefrLevel): CefrLevel {
  return value && CEFR_LEVELS.includes(value as CefrLevel) ? (value as CefrLevel) : fallback
}

function toDailyMinutes(value: number | null | undefined): DailyMinutesOption {
  return value && DAILY_MINUTES_OPTIONS.includes(value as DailyMinutesOption)
    ? (value as DailyMinutesOption)
    : 20
}

function toAgeGroup(value: string | null | undefined): AgeGroup | null {
  if (!value) return null
  return AGE_GROUP_OPTIONS.some((o) => o.value === value) ? (value as AgeGroup) : null
}

function filterGoals(values: string[] | undefined): LearningGoal[] {
  const valid = new Set(LEARNING_GOAL_OPTIONS.map((o) => o.value))
  const filtered = (values ?? []).filter((v): v is LearningGoal => valid.has(v as LearningGoal))
  return filtered.length > 0 ? filtered : ['communication']
}

function filterInterests(values: string[] | undefined): LearningInterest[] {
  const valid = new Set(LEARNING_INTEREST_OPTIONS.map((o) => o.value))
  const filtered = (values ?? []).filter((v): v is LearningInterest =>
    valid.has(v as LearningInterest),
  )
  return filtered.length > 0 ? filtered : ['daily_life']
}

export default function EditLearningProfileScreen() {
  const router = useRouter()
  const colors = useThemeColors()
  const user = useAuthStore((s) => s.user)
  const setUser = useAuthStore((s) => s.setUser)

  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [successMessage, setSuccessMessage] = useState<string | null>(null)

  const [level, setLevel] = useState<CefrLevel>(toCefrLevel(user?.level, 'A1'))
  const [targetLevel, setTargetLevel] = useState<CefrLevel>('B1')
  const [goals, setGoals] = useState<LearningGoal[]>(['communication'])
  const [interests, setInterests] = useState<LearningInterest[]>(['daily_life'])
  const [dailyMinutes, setDailyMinutes] = useState<DailyMinutesOption>(20)
  const [dailyNewLimitText, setDailyNewLimitText] = useState(String(user?.dailyNewLimit ?? 20))
  const [dailyNewLimitError, setDailyNewLimitError] = useState<string | null>(null)
  const [ageGroup, setAgeGroup] = useState<AgeGroup | null>('adults')

  const lockRef = useRef(false)
  const mountedRef = useRef(true)

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

  const applyProfile = useCallback(
    (profile: LearnerProfile | null) => {
      const nextLevel = toCefrLevel(profile?.level ?? user?.level, 'A1')
      const fallbackTarget =
        CEFR_LEVELS[Math.min(CEFR_LEVELS.length - 1, CEFR_LEVELS.indexOf(nextLevel) + 1)] ??
        nextLevel
      const rawTarget = toCefrLevel(profile?.targetLevel, fallbackTarget)
      const safeTarget =
        CEFR_LEVELS.indexOf(rawTarget) >= CEFR_LEVELS.indexOf(nextLevel) ? rawTarget : nextLevel

      setLevel(nextLevel)
      setTargetLevel(safeTarget)
      setGoals(filterGoals(profile?.goals))
      setInterests(filterInterests(profile?.interests))
      setDailyMinutes(toDailyMinutes(profile?.dailyMinutes))
      setAgeGroup(profile ? toAgeGroup(profile.ageGroup) : 'adults')
    },
    [user?.level],
  )

  const loadProfile = useCallback(async () => {
    setIsLoading(true)
    setLoadError(null)
    try {
      const res = await onboardingApi.getLearnerProfile()
      if (!mountedRef.current) return
      applyProfile(res.profile)
    } catch (err) {
      if (!mountedRef.current) return
      setLoadError(
        err instanceof ApiError
          ? err.message
          : 'Không thể tải hồ sơ học tập. Vui lòng thử lại.',
      )
    } finally {
      if (mountedRef.current) {
        setIsLoading(false)
      }
    }
  }, [applyProfile])

  useEffect(() => {
    void loadProfile()
  }, [loadProfile])

  function handleLevelSelect(nextLevel: CefrLevel) {
    setLevel(nextLevel)
    if (CEFR_LEVELS.indexOf(targetLevel) < CEFR_LEVELS.indexOf(nextLevel)) {
      setTargetLevel(nextLevel)
    }
  }

  function toggleGoal(val: LearningGoal) {
    setGoals((prev) => {
      if (prev.includes(val)) {
        return prev.length > 1 ? prev.filter((g) => g !== val) : prev
      }
      return [...prev, val]
    })
  }

  function toggleInterest(val: LearningInterest) {
    setInterests((prev) => {
      if (prev.includes(val)) {
        return prev.length > 1 ? prev.filter((i) => i !== val) : prev
      }
      return [...prev, val]
    })
  }

  async function handleSave() {
    if (lockRef.current || isSubmitting) return

    const limitCheck = validateDailyNewLimit(dailyNewLimitText)
    setDailyNewLimitError(limitCheck.valid ? null : limitCheck.error)
    if (!limitCheck.valid) return

    lockRef.current = true
    setIsSubmitting(true)
    setSubmitError(null)
    setSuccessMessage(null)

    try {
      const profileRes = await onboardingApi.saveLearnerProfile({
        level,
        targetLevel,
        goals,
        interests,
        dailyMinutes,
        ageGroup,
      })
      let latestUser = profileRes.user
      if (limitCheck.value !== (user?.dailyNewLimit ?? 20)) {
        const meRes = await profileApi.updateMe({ dailyNewLimit: limitCheck.value })
        latestUser = meRes.user
      }
      if (!mountedRef.current) return
      setUser(latestUser)
      setDailyNewLimitText(String(latestUser.dailyNewLimit))
      setSuccessMessage('Đã lưu hồ sơ học tập.')
      router.back()
    } catch (err) {
      if (!mountedRef.current) return
      setSubmitError(
        err instanceof ApiError
          ? err.message
          : 'Không thể lưu hồ sơ học tập. Vui lòng thử lại.',
      )
    } finally {
      lockRef.current = false
      if (mountedRef.current) {
        setIsSubmitting(false)
      }
    }
  }

  return (
    <ScreenContainer scrollable>
      <View className="flex-row items-center gap-3">
        <IconButton
          testID="edit-learning-back-button"
          accessibilityLabel="Quay lại"
          icon={<ArrowLeft size={20} color={colors.foreground} strokeWidth={2} />}
          onPress={() => router.back()}
        />
        <View className="flex-1">
          <Text className="text-xl font-bold text-foreground">Hồ sơ học tập</Text>
          <Text className="text-xs text-muted">
            Cập nhật trình độ, mục tiêu và sở thích học từ vựng
          </Text>
        </View>
      </View>

      {isLoading ? (
        <LoadingState testID="edit-learning-loading" variant="skeleton" />
      ) : loadError ? (
        <ErrorState
          testID="edit-learning-error"
          retryTestID="edit-learning-retry"
          title="Không thể tải hồ sơ học tập"
          message={loadError}
          onRetry={() => void loadProfile()}
        />
      ) : (
        <View className="gap-4 pb-6">
          <Card className="gap-4">
            <View className="gap-2">
              <Text className="text-sm font-medium text-foreground">Trình độ hiện tại</Text>
              <View className="flex-row flex-wrap gap-2">
                {CEFR_LEVELS.map((lvl) => {
                  const active = level === lvl
                  return (
                    <Pressable
                      key={lvl}
                      testID={`edit-learning-level-${lvl}`}
                      onPress={() => handleLevelSelect(lvl)}
                      className={`min-h-[40px] items-center justify-center rounded-lg border px-3.5 py-2 ${
                        active ? 'border-primary bg-primary-soft' : 'border-border bg-background'
                      }`}
                    >
                      <Text
                        className={`text-sm font-semibold ${
                          active ? 'text-primary' : 'text-foreground'
                        }`}
                      >
                        {lvl}
                      </Text>
                    </Pressable>
                  )
                })}
              </View>
            </View>

            <View className="gap-2">
              <Text className="text-sm font-medium text-foreground">Trình độ mục tiêu</Text>
              <View className="flex-row flex-wrap gap-2">
                {CEFR_LEVELS.map((lvl) => {
                  const disabled = CEFR_LEVELS.indexOf(lvl) < CEFR_LEVELS.indexOf(level)
                  const active = targetLevel === lvl
                  return (
                    <Pressable
                      key={lvl}
                      testID={`edit-learning-target-${lvl}`}
                      disabled={disabled}
                      onPress={() => setTargetLevel(lvl)}
                      className={`min-h-[40px] items-center justify-center rounded-lg border px-3.5 py-2 ${
                        disabled
                          ? 'border-border bg-background opacity-40'
                          : active
                            ? 'border-primary bg-primary-soft'
                            : 'border-border bg-background'
                      }`}
                    >
                      <Text
                        className={`text-sm font-semibold ${
                          active ? 'text-primary' : 'text-foreground'
                        }`}
                      >
                        {lvl}
                      </Text>
                    </Pressable>
                  )
                })}
              </View>
            </View>

            <View className="gap-2">
              <Text className="text-sm font-medium text-foreground">Mục tiêu học tập</Text>
              <View className="flex-row flex-wrap gap-2">
                {LEARNING_GOAL_OPTIONS.map((item) => {
                  const active = goals.includes(item.value)
                  return (
                    <Pressable
                      key={item.value}
                      testID={`edit-learning-goal-${item.value}`}
                      onPress={() => toggleGoal(item.value)}
                      className={`min-h-[40px] items-center justify-center rounded-lg border px-3 py-2 ${
                        active ? 'border-primary bg-primary-soft' : 'border-border bg-background'
                      }`}
                    >
                      <Text
                        className={`text-sm font-medium ${
                          active ? 'text-primary' : 'text-foreground'
                        }`}
                      >
                        {item.label}
                      </Text>
                    </Pressable>
                  )
                })}
              </View>
            </View>

            <View className="gap-2">
              <Text className="text-sm font-medium text-foreground">Chủ đề quan tâm</Text>
              <View className="flex-row flex-wrap gap-2">
                {LEARNING_INTEREST_OPTIONS.map((item) => {
                  const active = interests.includes(item.value)
                  return (
                    <Pressable
                      key={item.value}
                      testID={`edit-learning-interest-${item.value}`}
                      onPress={() => toggleInterest(item.value)}
                      className={`min-h-[40px] items-center justify-center rounded-lg border px-3 py-2 ${
                        active ? 'border-primary bg-primary-soft' : 'border-border bg-background'
                      }`}
                    >
                      <Text
                        className={`text-sm font-medium ${
                          active ? 'text-primary' : 'text-foreground'
                        }`}
                      >
                        {item.label}
                      </Text>
                    </Pressable>
                  )
                })}
              </View>
            </View>

            <View className="gap-2.5">
              <Text className="text-sm font-medium text-foreground">Thời gian học mỗi ngày</Text>
              <View className="gap-2.5" accessibilityRole="radiogroup">
                {DAILY_MINUTES_CARDS.map((item) => {
                  const active = dailyMinutes === item.minutes
                  return (
                    <Pressable
                      key={item.minutes}
                      testID={`edit-learning-minutes-${item.minutes}`}
                      accessibilityRole="radio"
                      accessibilityState={{ selected: active }}
                      onPress={() => setDailyMinutes(item.minutes)}
                      className={`flex-row items-start gap-3 rounded-xl border p-3.5 ${
                        active ? 'border-primary bg-primary-soft' : 'border-border bg-background'
                      }`}
                    >
                      <View className="pt-0.5">
                        {active ? (
                          <CheckCircle2 size={20} color={colors.primary} strokeWidth={2.2} />
                        ) : (
                          <Circle size={20} color={colors.muted} strokeWidth={2} />
                        )}
                      </View>
                      <View className="flex-1 gap-1">
                        <View className="flex-row items-center justify-between gap-2">
                          <Text
                            className={`text-sm font-bold ${
                              active ? 'text-primary' : 'text-foreground'
                            }`}
                          >
                            {item.title}
                          </Text>
                          {item.recommended ? <Badge label="Đề xuất" variant="primary" /> : null}
                        </View>
                        <Text className="text-xs leading-4 text-foreground">{item.subtitle}</Text>
                        <Text className="text-xs font-medium text-muted">{item.cardsHint}</Text>
                      </View>
                    </Pressable>
                  )
                })}
              </View>
              <Text className="text-xs leading-5 text-muted">
                MEMORA tự động điều chỉnh số thẻ mới mỗi ngày theo thời gian học bạn chọn. Các thẻ
                đến hạn ôn tập vẫn được ưu tiên và không bị giới hạn bởi số thẻ mới.
              </Text>
            </View>

            <Input
              testID="edit-learning-daily-new-limit-input"
              label="Giới hạn thẻ mới mỗi ngày (1–200)"
              value={dailyNewLimitText}
              onChangeText={(value) => {
                setDailyNewLimitText(value)
                if (dailyNewLimitError) setDailyNewLimitError(null)
              }}
              keyboardType="number-pad"
              placeholder="20"
              error={dailyNewLimitError ?? undefined}
            />

            <View className="gap-2">
              <Text className="text-sm font-medium text-foreground">Nhóm tuổi</Text>
              <View className="flex-row flex-wrap gap-2">
                {AGE_GROUP_OPTIONS.map((item) => {
                  const active = ageGroup === item.value
                  return (
                    <Pressable
                      key={item.value}
                      testID={`edit-learning-age-${item.value}`}
                      onPress={() => setAgeGroup(active ? null : item.value)}
                      className={`min-h-[40px] items-center justify-center rounded-lg border px-3 py-2 ${
                        active ? 'border-primary bg-primary-soft' : 'border-border bg-background'
                      }`}
                    >
                      <Text
                        className={`text-sm font-medium ${
                          active ? 'text-primary' : 'text-foreground'
                        }`}
                      >
                        {item.label}
                      </Text>
                    </Pressable>
                  )
                })}
              </View>
            </View>
          </Card>

          {submitError ? (
            <Card testID="edit-learning-submit-error" variant="soft" className="border-destructive">
              <Text className="text-sm text-destructive">{submitError}</Text>
            </Card>
          ) : null}

          {successMessage ? (
            <Card testID="edit-learning-submit-success" variant="soft">
              <Text className="text-sm text-success">{successMessage}</Text>
            </Card>
          ) : null}

          <Button
            testID="edit-learning-save-button"
            title="Lưu thay đổi"
            variant="primary"
            loading={isSubmitting}
            disabled={isSubmitting}
            leftIcon={<Check size={18} color={colors.primaryForeground} strokeWidth={2} />}
            onPress={() => void handleSave()}
          />
        </View>
      )}
    </ScreenContainer>
  )
}
