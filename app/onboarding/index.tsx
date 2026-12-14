import { useLocalSearchParams, useRouter } from 'expo-router'
import { ArrowLeft, ChevronLeft, ChevronRight, GraduationCap } from 'lucide-react-native'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Pressable, Text, View } from 'react-native'
import { ApiError } from '@/api/errors'
import { libraryApi } from '@/api/library.api'
import { onboardingApi } from '@/api/onboarding.api'
import {
  Badge,
  Button,
  Card,
  ErrorState,
  IconButton,
  LoadingState,
  ProgressBar,
  ScreenContainer,
} from '@/components/ui'
import { InlinePlacementTest } from '@/features/onboarding/InlinePlacementTest'
import { RecommendedDecksStep } from '@/features/onboarding/RecommendedDecksStep'
import {
  AGE_GROUP_OPTIONS,
  CEFR_LEVELS,
  DAILY_MINUTES_CARDS,
  DAILY_MINUTES_OPTIONS,
  LEARNING_GOAL_OPTIONS,
  LEARNING_INTEREST_OPTIONS,
} from '@/features/profile/constants'
import { useAuthStore } from '@/stores/auth.store'
import { useThemeColors } from '@/theme'
import type { CefrLevel } from '@/types/auth'
import type { LibraryDeck } from '@/types/dashboard'
import type { AgeGroup } from '@/types/library'
import type { DailyMinutesOption, LearningGoal, LearningInterest } from '@/types/onboarding'

const TOTAL_STEPS = 5

const STEP_META = [
  {
    title: 'Bạn thuộc nhóm tuổi nào?',
    description: 'MEMORA gợi ý bộ từ có chủ đề và cách dùng từ phù hợp với lứa tuổi.',
  },
  {
    title: 'Trình độ tiếng Anh hiện tại của bạn?',
    description: 'Chọn trình độ CEFR hoặc làm bài kiểm tra ngắn để MEMORA ước tính chính xác.',
  },
  {
    title: 'Mục đích học và mục tiêu?',
    description: 'Chọn một hoặc nhiều mục tiêu học tập và cấp độ bạn muốn hướng tới.',
  },
  {
    title: 'Bạn quan tâm chủ đề nào?',
    description: 'MEMORA sẽ ưu tiên gợi ý các bộ từ thuộc những chủ đề này.',
  },
  {
    title: 'Mỗi ngày bạn dành bao nhiêu thời gian?',
    description: 'Quyết định số từ mới mỗi ngày. Thẻ đến hạn ôn vẫn luôn được nhắc.',
  },
] as const

function getNextLevel(level: CefrLevel): CefrLevel {
  const idx = CEFR_LEVELS.indexOf(level)
  return CEFR_LEVELS[Math.min(CEFR_LEVELS.length - 1, Math.max(0, idx) + 1)] ?? level
}

function isCefrLevel(value: string | null | undefined): value is CefrLevel {
  return Boolean(value && CEFR_LEVELS.includes(value as CefrLevel))
}

export default function OnboardingScreen() {
  const router = useRouter()
  const colors = useThemeColors()
  const user = useAuthStore((s) => s.user)
  const setUser = useAuthStore((s) => s.setUser)

  const params = useLocalSearchParams<{ level?: string | string[]; mode?: string | string[] }>()
  const rawLevel = Array.isArray(params.level) ? params.level[0] : params.level
  const rawMode = Array.isArray(params.mode) ? params.mode[0] : params.mode
  const isRedoMode = rawMode === 'redo'
  const showSkip = !isRedoMode && Boolean(user?.needsOnboarding)

  const initialLevel = isCefrLevel(rawLevel) ? rawLevel : null

  const [step, setStep] = useState(0)
  const [testing, setTesting] = useState(false)
  const [ageGroup, setAgeGroup] = useState<AgeGroup | null>(null)
  const [level, setLevel] = useState<CefrLevel | null>(initialLevel)
  const [targetLevel, setTargetLevel] = useState<CefrLevel | null>(
    initialLevel ? getNextLevel(initialLevel) : null,
  )
  const [goals, setGoals] = useState<LearningGoal[]>([])
  const [interests, setInterests] = useState<LearningInterest[]>([])
  const [dailyMinutes, setDailyMinutes] = useState<DailyMinutesOption | null>(null)

  const [isLoadingProfile, setIsLoadingProfile] = useState(isRedoMode)
  const [profileLoadError, setProfileLoadError] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [isCompleted, setIsCompleted] = useState(false)
  const [recommendedDecks, setRecommendedDecks] = useState<LibraryDeck[]>([])
  const [isLoadingRecommended, setIsLoadingRecommended] = useState(false)
  const [recommendedError, setRecommendedError] = useState<string | null>(null)

  const lockRef = useRef(false)
  const recommendedFetchedRef = useRef(false)
  const mountedRef = useRef(true)
  const prefilledRef = useRef(false)

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

  const loadExistingProfile = useCallback(async () => {
    if (!isRedoMode || prefilledRef.current) return
    setIsLoadingProfile(true)
    setProfileLoadError(null)
    try {
      const res = await onboardingApi.getLearnerProfile()
      if (!mountedRef.current) return
      const profile = res.profile
      if (profile) {
        const validAge = AGE_GROUP_OPTIONS.find((a) => a.value === profile.ageGroup)?.value ?? null
        const validLevel = isCefrLevel(profile.level) ? profile.level : null
        const validTargetRaw = isCefrLevel(profile.targetLevel) ? profile.targetLevel : null
        const validTarget =
          validLevel && validTargetRaw
            ? CEFR_LEVELS.indexOf(validTargetRaw) >= CEFR_LEVELS.indexOf(validLevel)
              ? validTargetRaw
              : getNextLevel(validLevel)
            : validLevel
              ? getNextLevel(validLevel)
              : validTargetRaw
        const validGoals = (profile.goals ?? []).filter((g): g is LearningGoal =>
          LEARNING_GOAL_OPTIONS.some((o) => o.value === g),
        )
        const validInterests = (profile.interests ?? []).filter((i): i is LearningInterest =>
          LEARNING_INTEREST_OPTIONS.some((o) => o.value === i),
        )
        const validMinutes = DAILY_MINUTES_OPTIONS.includes(
          profile.dailyMinutes as DailyMinutesOption,
        )
          ? (profile.dailyMinutes as DailyMinutesOption)
          : null

        setAgeGroup(validAge)
        setLevel(validLevel)
        setTargetLevel(validTarget)
        setGoals(validGoals)
        setInterests(validInterests)
        setDailyMinutes(validMinutes)
      }
      prefilledRef.current = true
    } catch (err) {
      if (!mountedRef.current) return
      setProfileLoadError(
        err instanceof ApiError && (err.isNetworkError || err.isTimeout)
          ? 'Cần kết nối Internet để tải hồ sơ học tập.'
          : err instanceof ApiError
            ? err.message
            : 'Không thể tải hồ sơ học tập.',
      )
    } finally {
      if (mountedRef.current) {
        setIsLoadingProfile(false)
      }
    }
  }, [isRedoMode])

  useEffect(() => {
    if (isRedoMode) {
      void loadExistingProfile()
    }
  }, [isRedoMode, loadExistingProfile])

  const effectiveTargetLevel: CefrLevel | null =
    level && targetLevel && CEFR_LEVELS.indexOf(targetLevel) >= CEFR_LEVELS.indexOf(level)
      ? targetLevel
      : level
        ? getNextLevel(level)
        : null

  const stepValid = [
    ageGroup !== null,
    level !== null,
    goals.length > 0 && effectiveTargetLevel !== null,
    interests.length > 0,
    dailyMinutes !== null,
  ]

  const isCurrentStepValid = Boolean(stepValid[step])

  function handleLevelSelect(nextLevel: CefrLevel) {
    setLevel(nextLevel)
    if (!targetLevel || CEFR_LEVELS.indexOf(targetLevel) < CEFR_LEVELS.indexOf(nextLevel)) {
      setTargetLevel(getNextLevel(nextLevel))
    }
  }

  function handlePlacementComplete(detectedLevel: CefrLevel) {
    handleLevelSelect(detectedLevel)
    setTesting(false)
    setErrorMessage(null)
    setStep(2)
  }

  function toggleGoal(val: LearningGoal) {
    setGoals((prev) => (prev.includes(val) ? prev.filter((g) => g !== val) : [...prev, val]))
  }

  function toggleInterest(val: LearningInterest) {
    setInterests((prev) => (prev.includes(val) ? prev.filter((i) => i !== val) : [...prev, val]))
  }

  function handleNextStep() {
    setErrorMessage(null)
    if (!isCurrentStepValid) {
      setErrorMessage('Vui lòng chọn ít nhất một tùy chọn để tiếp tục.')
      return
    }
    if (step < TOTAL_STEPS - 1) {
      setStep((s) => Math.min(TOTAL_STEPS - 1, s + 1))
    }
  }

  function handlePrevStep() {
    setErrorMessage(null)
    if (step > 0) {
      setStep((s) => Math.max(0, s - 1))
    }
  }

  const loadRecommendedDecks = useCallback(async (force = false) => {
    if (!force && recommendedFetchedRef.current) return
    recommendedFetchedRef.current = true
    setIsLoadingRecommended(true)
    setRecommendedError(null)

    try {
      const recRes = await libraryApi.getRecommendedLibrary(3)
      if (!mountedRef.current) return
      setRecommendedDecks((recRes.items ?? []).slice(0, 3))
    } catch {
      if (!mountedRef.current) return
      setRecommendedDecks([])
      setRecommendedError('Không thể tải danh sách bộ từ gợi ý lúc này. Bạn vẫn có thể vào trang chủ.')
    } finally {
      if (mountedRef.current) {
        setIsLoadingRecommended(false)
      }
    }
  }, [])

  async function handleSave() {
    if (lockRef.current || isSubmitting) return
    if (!level || !effectiveTargetLevel || goals.length === 0 || interests.length === 0 || !dailyMinutes) {
      setErrorMessage('Vui lòng hoàn thành đầy đủ thông tin trước khi lưu.')
      return
    }

    lockRef.current = true
    setIsSubmitting(true)
    setErrorMessage(null)

    try {
      const res = await onboardingApi.saveLearnerProfile({
        level,
        targetLevel: effectiveTargetLevel,
        goals,
        interests,
        dailyMinutes,
        ageGroup,
      })
      if (!mountedRef.current) return
      setUser({ ...res.user, needsOnboarding: false })
      setIsCompleted(true)
      await loadRecommendedDecks(true)
    } catch (err) {
      if (!mountedRef.current) return
      setErrorMessage(
        err instanceof ApiError && (err.isNetworkError || err.isTimeout)
          ? 'Cần kết nối Internet để lưu hồ sơ học tập.'
          : err instanceof ApiError
            ? err.message
            : 'Không thể lưu thiết lập.',
      )
    } finally {
      lockRef.current = false
      if (mountedRef.current) {
        setIsSubmitting(false)
      }
    }
  }

  async function handleSkip() {
    if (lockRef.current || isSubmitting) return
    lockRef.current = true
    setIsSubmitting(true)
    setErrorMessage(null)

    try {
      await onboardingApi.skipOnboarding()
      if (!mountedRef.current) return
      if (user) {
        setUser({ ...user, needsOnboarding: false })
      }
      router.replace('/(tabs)')
    } catch (err) {
      if (!mountedRef.current) return
      setErrorMessage(
        err instanceof ApiError && (err.isNetworkError || err.isTimeout)
          ? 'Cần kết nối Internet để bỏ qua khảo sát.'
          : 'Không thể cập nhật trạng thái.',
      )
    } finally {
      lockRef.current = false
      if (mountedRef.current) {
        setIsSubmitting(false)
      }
    }
  }

  if (isLoadingProfile) {
    return (
      <ScreenContainer>
        <LoadingState testID="onboarding-loading" variant="skeleton" />
      </ScreenContainer>
    )
  }

  if (profileLoadError) {
    return (
      <ScreenContainer>
        <View className="flex-row items-center gap-3">
          {isRedoMode ? (
            <IconButton
              testID="onboarding-back-button"
              accessibilityLabel="Quay lại"
              icon={<ArrowLeft size={20} color={colors.foreground} strokeWidth={2} />}
              onPress={() => router.back()}
            />
          ) : null}
          <Text className="text-xl font-bold text-foreground">Khảo sát học tập</Text>
        </View>
        <ErrorState
          testID="onboarding-load-error"
          title="Không thể tải hồ sơ"
          message={profileLoadError}
          onRetry={() => void loadExistingProfile()}
        />
      </ScreenContainer>
    )
  }

  if (isCompleted) {
    return (
      <ScreenContainer>
        <RecommendedDecksStep
          userName={user?.name}
          decks={recommendedDecks}
          isLoading={isLoadingRecommended}
          error={recommendedError}
          onRetry={() => void loadRecommendedDecks(true)}
          onFinish={() => router.replace('/(tabs)')}
        />
      </ScreenContainer>
    )
  }

  const currentMeta = STEP_META[step]!

  return (
    <ScreenContainer>
      <View className="flex-row items-center justify-between gap-3">
        <View className="flex-1 flex-row items-center gap-3">
          {isRedoMode ? (
            <IconButton
              testID="onboarding-back-button"
              accessibilityLabel="Quay lại"
              icon={<ArrowLeft size={20} color={colors.foreground} strokeWidth={2} />}
              onPress={() => router.back()}
            />
          ) : null}
          <Text className="flex-1 text-xl font-bold text-foreground">
            {isRedoMode ? 'Cập nhật khảo sát' : 'Chào mừng đến MEMORA'}
          </Text>
        </View>
        {showSkip ? (
          <Button
            testID="onboarding-skip-button"
            title="Bỏ qua"
            size="sm"
            variant="ghost"
            disabled={isSubmitting}
            onPress={() => void handleSkip()}
          />
        ) : null}
      </View>

      <View className="gap-2">
        <View className="flex-row items-center justify-between">
          <Text testID="onboarding-step-indicator" className="text-xs font-semibold text-muted">
            Bước {step + 1} / {TOTAL_STEPS}
          </Text>
          <Badge label={`${Math.round(((step + 1) / TOTAL_STEPS) * 100)}%`} variant="primary" />
        </View>
        <ProgressBar
          total={TOTAL_STEPS}
          segments={[{ value: step + 1, colorClass: 'bg-primary' }]}
        />
      </View>

      {testing ? (
        <InlinePlacementTest
          onComplete={handlePlacementComplete}
          onCancel={() => setTesting(false)}
        />
      ) : (
        <View className="gap-4">
          <View className="gap-1">
            <Text className="text-lg font-bold text-foreground">{currentMeta.title}</Text>
            <Text className="text-xs leading-5 text-muted">{currentMeta.description}</Text>
          </View>

          {step === 0 ? (
            <Card variant="outlined" className="gap-3">
              <View className="gap-2.5">
                {AGE_GROUP_OPTIONS.map((ag) => {
                  const active = ageGroup === ag.value
                  return (
                    <Pressable
                      key={ag.value}
                      testID={`onboarding-age-${ag.value}`}
                      onPress={() => setAgeGroup(ag.value)}
                      className={`rounded-xl border px-4 py-3.5 ${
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
          ) : null}

          {step === 1 ? (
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
                        onPress={() => handleLevelSelect(lv)}
                        className={`rounded-xl border px-4 py-2.5 ${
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
                  onPress={() => setTesting(true)}
                />
              </Card>
            </View>
          ) : null}

          {step === 2 ? (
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
                        onPress={() => toggleGoal(g.value)}
                        className={`rounded-full border px-3 py-1.5 ${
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
                        onPress={() => setTargetLevel(lv)}
                        className={`rounded-xl border px-3.5 py-2 ${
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
          ) : null}

          {step === 3 ? (
            <Card variant="outlined" className="gap-3">
              <View className="flex-row flex-wrap gap-2">
                {LEARNING_INTEREST_OPTIONS.map((item) => {
                  const active = interests.includes(item.value)
                  return (
                    <Pressable
                      key={item.value}
                      testID={`onboarding-interest-${item.value}`}
                      onPress={() => toggleInterest(item.value)}
                      className={`rounded-full border px-3 py-1.5 ${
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
          ) : null}

          {step === 4 ? (
            <Card variant="outlined" className="gap-2.5">
              {DAILY_MINUTES_CARDS.map((card) => {
                const active = dailyMinutes === card.minutes
                return (
                  <Pressable
                    key={card.minutes}
                    testID={`onboarding-minutes-${card.minutes}`}
                    onPress={() => setDailyMinutes(card.minutes)}
                    className={`rounded-xl border px-4 py-3 ${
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
          ) : null}

          {errorMessage ? (
            <View
              testID="onboarding-error-banner"
              className="rounded-xl border border-destructive/30 bg-destructive/10 p-3.5"
            >
              <Text className="text-sm font-medium text-destructive">{errorMessage}</Text>
            </View>
          ) : null}

          <View className="flex-row gap-3">
            {step > 0 ? (
              <View className="flex-1">
                <Button
                  testID="onboarding-prev-button"
                  title="Quay lại"
                  variant="outline"
                  disabled={isSubmitting}
                  leftIcon={<ChevronLeft size={18} color={colors.foreground} strokeWidth={2} />}
                  onPress={handlePrevStep}
                />
              </View>
            ) : null}
            <View className="flex-1">
              {step < TOTAL_STEPS - 1 ? (
                <Button
                  testID="onboarding-next-button"
                  title="Tiếp tục"
                  disabled={!isCurrentStepValid || isSubmitting}
                  leftIcon={
                    <ChevronRight size={18} color={colors.primaryForeground} strokeWidth={2} />
                  }
                  onPress={handleNextStep}
                />
              ) : (
                <Button
                  testID="onboarding-submit-button"
                  title="Hoàn tất thiết lập"
                  loading={isSubmitting}
                  disabled={!isCurrentStepValid || isSubmitting}
                  onPress={() => void handleSave()}
                />
              )}
            </View>
          </View>
        </View>
      )}
    </ScreenContainer>
  )
}
