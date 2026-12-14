import { useRouter } from 'expo-router'
import {
  AlertTriangle,
  ArrowLeft,
  Award,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  GraduationCap,
} from 'lucide-react-native'
import { useEffect, useRef, useState } from 'react'
import { Pressable, Text, View } from 'react-native'
import { ApiError } from '@/api/errors'
import { profileApi } from '@/api/profile.api'
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  IconButton,
  LoadingState,
  ProgressBar,
  ScreenContainer,
} from '@/components/ui'
import { usePlacementTest } from '@/features/placement/usePlacementTest'
import { useUnsavedChangesGuard } from '@/hooks/useUnsavedChangesGuard'
import { useAuthStore } from '@/stores/auth.store'
import { useThemeColors } from '@/theme'

export default function PlacementTestScreen() {
  const router = useRouter()
  const colors = useThemeColors()
  const user = useAuthStore((s) => s.user)
  const setUser = useAuthStore((s) => s.setUser)

  const [profileLevelAtResult, setProfileLevelAtResult] = useState<
    NonNullable<typeof user>['level']
  >(null)
  const [isSavingLevel, setIsSavingLevel] = useState(false)
  const [levelSaved, setLevelSaved] = useState(false)
  const [keptCurrentLevel, setKeptCurrentLevel] = useState(false)
  const [saveLevelError, setSaveLevelError] = useState<string | null>(null)

  const saveLevelLockRef = useRef(false)
  const mountedRef = useRef(true)

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

  const {
    questions,
    currentIndex,
    isLoading,
    isSubmitting,
    error,
    result,
    currentQuestion,
    selectedAnswer,
    isAnswered,
    isLast,
    loadTest: handleStart,
    selectAnswer,
    goToPrevious,
    goToNext,
    submitTest: handleSubmit,
  } = usePlacementTest({
    autoLoad: false,
    onResult: () => {
      setProfileLevelAtResult(user?.level ?? null)
      setLevelSaved(false)
      setKeptCurrentLevel(false)
      setSaveLevelError(null)
    },
  })

  async function handleSaveLevelToProfile() {
    if (!result || saveLevelLockRef.current || isSavingLevel) return
    saveLevelLockRef.current = true
    setIsSavingLevel(true)
    setSaveLevelError(null)

    try {
      const res = await profileApi.updateMe({ level: result.level })
      if (!mountedRef.current) return
      setUser(res.user)
      setLevelSaved(true)
    } catch (err) {
      if (!mountedRef.current) return
      setSaveLevelError(
        err instanceof ApiError
          ? err.message
          : 'Không thể lưu trình độ vào hồ sơ. Vui lòng thử lại.',
      )
    } finally {
      saveLevelLockRef.current = false
      if (mountedRef.current) {
        setIsSavingLevel(false)
      }
    }
  }

  const hasActiveProgress = Boolean(questions && questions.length > 0 && !result)
  const exitGuard = useUnsavedChangesGuard({
    isDirty: hasActiveProgress,
    isSaving: isSubmitting,
  })

  return (
    <ScreenContainer scrollable={!questions || Boolean(result)}>
      <View className="flex-row items-center gap-3">
        <IconButton
          testID="placement-back-button"
          accessibilityLabel="Quay lại"
          icon={<ArrowLeft size={20} color={colors.foreground} strokeWidth={2} />}
          onPress={() => exitGuard.handleBackPress(() => router.back())}
        />
        <View className="flex-1">
          <Text className="text-xl font-bold text-foreground">Kiểm tra trình độ</Text>
          {questions && !result && questions.length > 0 ? (
            <Text testID="placement-progress-text" className="text-xs text-muted">
              Câu {currentIndex + 1} / {questions.length}
            </Text>
          ) : null}
        </View>
      </View>

      {isLoading ? (
        <LoadingState testID="placement-loading" variant="skeleton" />
      ) : error && !questions ? (
        <ErrorState
          testID="placement-error"
          retryTestID="placement-retry-button"
          title="Không thể mở bài kiểm tra"
          message={error}
          onRetry={() => void handleStart()}
        />
      ) : result ? (
        <View testID="placement-result-card" className="gap-5">
          <Card variant="elevated" className="gap-4">
            <View className="items-center gap-2 pt-2">
              <View className="h-12 w-12 items-center justify-center rounded-full bg-primary-soft">
                <Award size={26} color={colors.primary} strokeWidth={2} />
              </View>
              <Text className="text-sm font-medium text-muted">Trình độ ước tính của bạn</Text>
              <Text testID="placement-result-level" className="text-4xl font-bold text-primary">
                {result.level}
              </Text>
              <Text testID="placement-result-score" className="text-sm text-foreground">
                Đúng {result.correct} / {result.total} câu
              </Text>
            </View>

            <View className="gap-2 border-t border-border pt-3">
              <Text className="text-xs font-semibold text-muted">Chi tiết theo cấp độ CEFR</Text>
              <View className="flex-row flex-wrap gap-2">
                {result.byLevel.map((item) => (
                  <View
                    key={item.level}
                    className="min-w-[30%] flex-1 rounded-xl border border-border bg-background p-2.5"
                  >
                    <Text className="text-xs font-bold text-foreground">{item.level}</Text>
                    <Text className="text-xs text-muted">
                      {item.correct}/{item.total}
                    </Text>
                  </View>
                ))}
              </View>
            </View>
          </Card>

          {profileLevelAtResult && profileLevelAtResult === result.level && !levelSaved ? (
            <Card testID="placement-level-match" variant="soft" className="gap-1.5">
              <View className="flex-row items-center gap-2">
                <CheckCircle2 size={18} color={colors.success} strokeWidth={2} />
                <Text className="flex-1 text-sm font-medium text-success">
                  Kết quả kiểm tra phù hợp với trình độ hiện tại của bạn.
                </Text>
              </View>
            </Card>
          ) : null}

          {profileLevelAtResult &&
          profileLevelAtResult !== result.level &&
          !levelSaved &&
          !keptCurrentLevel ? (
            <Card testID="placement-level-conflict" variant="outlined" className="border-warning gap-3">
              <View className="flex-row items-start gap-2.5">
                <AlertTriangle size={20} color={colors.warning} strokeWidth={2} />
                <View className="flex-1 gap-1">
                  <Text className="text-base font-bold text-foreground">
                    Trình độ của bạn có sự khác biệt
                  </Text>
                  <Text className="text-xs leading-5 text-muted">
                    Trình độ bạn đã chọn trong hồ sơ khác với kết quả kiểm tra. Bạn có thể cập nhật
                    hồ sơ theo kết quả kiểm tra hoặc tiếp tục sử dụng trình độ hiện tại.
                  </Text>
                </View>
              </View>

              <View className="flex-row gap-3">
                <View className="flex-1 rounded-xl border border-border bg-background p-3">
                  <Text className="text-xs text-muted">Hồ sơ hiện tại</Text>
                  <Text
                    testID="placement-current-profile-level"
                    className="mt-0.5 text-lg font-bold text-foreground"
                  >
                    {profileLevelAtResult}
                  </Text>
                </View>
                <View className="flex-1 rounded-xl border border-primary bg-primary-soft p-3">
                  <Text className="text-xs text-primary">Kết quả kiểm tra</Text>
                  <Text
                    testID="placement-suggested-level"
                    className="mt-0.5 text-lg font-bold text-primary"
                  >
                    {result.level}
                  </Text>
                </View>
              </View>
            </Card>
          ) : null}

          {levelSaved ? (
            <Card testID="placement-save-level-success" variant="soft">
              <Text className="text-sm font-medium text-success">
                Đã lưu trình độ {result.level} vào hồ sơ tài khoản.
              </Text>
            </Card>
          ) : null}

          {keptCurrentLevel && profileLevelAtResult ? (
            <Card testID="placement-keep-level-notice" variant="soft">
              <Text className="text-sm font-medium text-foreground">
                Đã giữ nguyên trình độ {profileLevelAtResult} trong hồ sơ của bạn.
              </Text>
            </Card>
          ) : null}

          {saveLevelError ? (
            <Card testID="placement-save-level-error" variant="soft" className="border-destructive">
              <Text className="text-sm text-destructive">{saveLevelError}</Text>
            </Card>
          ) : null}

          <View className="gap-2.5">
            {!levelSaved &&
            !keptCurrentLevel &&
            (!profileLevelAtResult || profileLevelAtResult !== result.level) ? (
              <Button
                testID="placement-save-level-button"
                title={
                  profileLevelAtResult && profileLevelAtResult !== result.level
                    ? `Cập nhật hồ sơ thành ${result.level}`
                    : `Lưu trình độ ${result.level} vào hồ sơ`
                }
                loading={isSavingLevel}
                disabled={isSavingLevel}
                onPress={() => void handleSaveLevelToProfile()}
              />
            ) : null}

            {profileLevelAtResult &&
            profileLevelAtResult !== result.level &&
            !levelSaved &&
            !keptCurrentLevel ? (
              <Button
                testID="placement-keep-level-button"
                title={`Giữ trình độ ${profileLevelAtResult}`}
                variant="outline"
                disabled={isSavingLevel}
                onPress={() => {
                  setSaveLevelError(null)
                  setKeptCurrentLevel(true)
                }}
              />
            ) : null}

            <Button
              testID="placement-go-onboarding"
              title="Thiết lập mục tiêu học"
              variant={
                levelSaved || keptCurrentLevel || profileLevelAtResult === result.level
                  ? 'primary'
                  : 'secondary'
              }
              onPress={() =>
                router.replace({
                  pathname: '/onboarding',
                  params: {
                    level:
                      keptCurrentLevel && profileLevelAtResult
                        ? profileLevelAtResult
                        : result.level,
                  },
                })
              }
            />
            <Button
              testID="placement-go-library"
              title="Khám phá Thư viện bộ từ"
              variant="secondary"
              onPress={() => router.replace('/(tabs)/library')}
            />
          </View>
        </View>
      ) : !questions ? (
        <Card testID="placement-intro" variant="elevated" className="gap-4">
          <View className="items-center gap-3 pt-2">
            <View className="h-12 w-12 items-center justify-center rounded-full bg-primary-soft">
              <GraduationCap size={26} color={colors.primary} strokeWidth={2} />
            </View>
            <Text className="text-center text-xl font-bold text-foreground">
              Đánh giá trình độ từ vựng A1 – C2
            </Text>
            <Text className="text-center text-sm leading-5 text-muted">
              Bài kiểm tra gồm các câu hỏi từ vựng theo 6 cấp độ CEFR (miễn phí). Nếu chưa biết từ
              nào, bạn có thể chọn "Tôi không biết" để đánh giá chính xác hơn.
            </Text>
          </View>
          <Button
            testID="placement-start-button"
            title="Bắt đầu kiểm tra"
            onPress={() => void handleStart()}
          />
        </Card>
      ) : questions.length === 0 ? (
        <EmptyState
          testID="placement-empty"
          title="Chưa có câu hỏi kiểm tra"
          description="Hiện chưa có đủ dữ liệu thư viện để tạo bài kiểm tra trình độ."
          actionLabel="Quay lại"
          onActionPress={() => router.back()}
        />
      ) : currentQuestion ? (
        <View className="flex-1 justify-between gap-4">
          <ProgressBar
            total={questions.length}
            segments={[{ value: currentIndex + 1, colorClass: 'bg-primary' }]}
          />

          <Card variant="elevated" className="gap-2 py-5">
            <View className="flex-row items-center justify-between">
              <Text className="text-xs font-medium text-muted">Chọn nghĩa đúng</Text>
              <Badge label={currentQuestion.level} variant="primary" />
            </View>
            <Text testID="placement-word" className="text-2xl font-bold text-foreground">
              {currentQuestion.word}
            </Text>
            {currentQuestion.ipa ? (
              <Text className="text-sm text-muted">{currentQuestion.ipa}</Text>
            ) : null}
          </Card>

          <View className="gap-2.5">
            {currentQuestion.options.map((opt, idx) => {
              const selected = isAnswered && selectedAnswer === opt
              return (
                <Pressable
                  key={`${currentQuestion.id}-${idx}`}
                  testID={`placement-option-${idx}`}
                  accessibilityRole="button"
                  accessibilityLabel={opt}
                  accessibilityState={{ selected, disabled: isSubmitting }}
                  disabled={isSubmitting}
                  onPress={() => selectAnswer(currentQuestion.id, opt)}
                  className={`min-h-[48px] flex-row items-center justify-between rounded-xl border px-4 py-3.5 ${
                    selected ? 'border-primary bg-primary-soft' : 'border-border bg-surface'
                  }`}
                >
                  <Text
                    className={`flex-1 text-base ${
                      selected ? 'font-semibold text-primary' : 'text-foreground'
                    }`}
                  >
                    {opt}
                  </Text>
                  {selected ? (
                    <CheckCircle2 size={18} color={colors.primary} strokeWidth={2} />
                  ) : null}
                </Pressable>
              )
            })}

            <Pressable
              testID="placement-idk-button"
              accessibilityRole="button"
              accessibilityLabel="Tôi không biết"
              accessibilityState={{
                selected: isAnswered && selectedAnswer === null,
                disabled: isSubmitting,
              }}
              disabled={isSubmitting}
              onPress={() => selectAnswer(currentQuestion.id, null)}
              className={`min-h-[44px] justify-center rounded-xl border px-4 py-3 ${
                isAnswered && selectedAnswer === null
                  ? 'border-primary bg-primary-soft'
                  : 'border-border bg-background'
              }`}
            >
              <Text
                className={`text-center text-sm font-medium ${
                  isAnswered && selectedAnswer === null ? 'text-primary' : 'text-muted'
                }`}
              >
                Tôi không biết
              </Text>
            </Pressable>
          </View>

          {error ? (
            <View
              testID="placement-submit-error"
              className="rounded-xl border border-destructive/30 bg-destructive/10 p-3"
            >
              <Text className="text-xs font-medium text-destructive">{error}</Text>
            </View>
          ) : null}

          <View className="flex-row gap-3">
            <View className="flex-1">
              <Button
                testID="placement-prev-button"
                title="Trước"
                variant="outline"
                disabled={currentIndex === 0 || isSubmitting}
                leftIcon={<ChevronLeft size={18} color={colors.foreground} strokeWidth={2} />}
                onPress={goToPrevious}
              />
            </View>
            <View className="flex-1">
              {isLast ? (
                <Button
                  testID="placement-submit-button"
                  title="Nộp bài"
                  loading={isSubmitting}
                  disabled={isSubmitting}
                  onPress={() => void handleSubmit()}
                />
              ) : (
                <Button
                  testID="placement-next-button"
                  title="Tiếp"
                  disabled={!isAnswered}
                  leftIcon={
                    <ChevronRight size={18} color={colors.primaryForeground} strokeWidth={2} />
                  }
                  onPress={goToNext}
                />
              )}
            </View>
          </View>
        </View>
      ) : null}
      <ConfirmDialog
        visible={exitGuard.showDialog}
        testID="placement-exit-dialog"
        confirmTestID="placement-exit-confirm"
        cancelTestID="placement-exit-cancel"
        title="Thoát bài kiểm tra?"
        message="Tiến độ bài kiểm tra trình độ hiện tại sẽ không được lưu."
        confirmText="Thoát"
        cancelText="Ở lại"
        variant="destructive"
        onConfirm={() => exitGuard.confirmDiscard(() => router.back())}
        onCancel={exitGuard.stay}
      />
    </ScreenContainer>
  )
}
