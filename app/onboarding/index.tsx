import { useLocalSearchParams, useRouter } from 'expo-router'
import { ArrowLeft, ChevronLeft, ChevronRight } from 'lucide-react-native'
import { Text, View } from 'react-native'
import {
  AppBanner,
  Badge,
  Button,
  ErrorState,
  IconButton,
  LoadingState,
  ProgressBar,
  ScreenContainer,
} from '@/components/ui'
import { OnboardingStepContent } from '@/features/onboarding/components/OnboardingStepContent'
import {
  ONBOARDING_STEP_META,
  ONBOARDING_TOTAL_STEPS,
  useOnboardingWizard,
} from '@/features/onboarding/hooks/useOnboardingWizard'
import { InlinePlacementTest } from '@/features/onboarding/InlinePlacementTest'
import { RecommendedDecksStep } from '@/features/onboarding/RecommendedDecksStep'
import { isCefrLevel } from '@/features/profile/normalization'
import { useThemeColors } from '@/theme'

export default function OnboardingScreen() {
  const router = useRouter()
  const colors = useThemeColors()

  const params = useLocalSearchParams<{ level?: string | string[]; mode?: string | string[] }>()
  const rawLevel = Array.isArray(params.level) ? params.level[0] : params.level
  const rawMode = Array.isArray(params.mode) ? params.mode[0] : params.mode
  const isRedoMode = rawMode === 'redo'
  const initialLevel = isCefrLevel(rawLevel) ? rawLevel : null

  const wizard = useOnboardingWizard({
    initialLevel,
    isRedoMode,
    onSkipSuccess: () => router.replace('/(tabs)'),
  })

  const showSkip = !isRedoMode && Boolean(wizard.user?.needsOnboarding)

  if (wizard.isLoadingProfile) {
    return (
      <ScreenContainer>
        <LoadingState testID="onboarding-loading" variant="skeleton" />
      </ScreenContainer>
    )
  }

  if (wizard.profileLoadError) {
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
          message={wizard.profileLoadError}
          onRetry={() => void wizard.loadExistingProfile()}
        />
      </ScreenContainer>
    )
  }

  if (wizard.isCompleted) {
    return (
      <ScreenContainer>
        <RecommendedDecksStep
          userName={wizard.user?.name}
          decks={wizard.recommendedDecks}
          isLoading={wizard.isLoadingRecommended}
          error={wizard.recommendedError}
          onRetry={() => void wizard.loadRecommendedDecks(true)}
          onFinish={() => router.replace('/(tabs)')}
        />
      </ScreenContainer>
    )
  }

  const currentMeta = ONBOARDING_STEP_META[wizard.step]!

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
            disabled={wizard.isSubmitting}
            onPress={() => void wizard.handleSkip()}
          />
        ) : null}
      </View>

      <View className="gap-2">
        <View className="flex-row items-center justify-between">
          <Text testID="onboarding-step-indicator" className="text-xs font-semibold text-muted">
            Bước {wizard.step + 1} / {ONBOARDING_TOTAL_STEPS}
          </Text>
          <Badge
            label={`${Math.round(((wizard.step + 1) / ONBOARDING_TOTAL_STEPS) * 100)}%`}
            variant="primary"
          />
        </View>
        <ProgressBar
          total={ONBOARDING_TOTAL_STEPS}
          segments={[{ value: wizard.step + 1, colorClass: 'bg-primary' }]}
        />
      </View>

      {wizard.testing ? (
        <InlinePlacementTest
          onComplete={wizard.handlePlacementComplete}
          onCancel={() => wizard.setTesting(false)}
        />
      ) : (
        <View className="gap-4">
          <View className="gap-1">
            <Text className="text-lg font-bold text-foreground">{currentMeta.title}</Text>
            <Text className="text-xs leading-5 text-muted">{currentMeta.description}</Text>
          </View>

          <OnboardingStepContent
            step={wizard.step}
            ageGroup={wizard.ageGroup}
            onSelectAgeGroup={wizard.setAgeGroup}
            level={wizard.level}
            onSelectLevel={wizard.handleLevelSelect}
            onStartPlacement={() => wizard.setTesting(true)}
            goals={wizard.goals}
            onToggleGoal={wizard.toggleGoal}
            effectiveTargetLevel={wizard.effectiveTargetLevel}
            onSelectTargetLevel={wizard.setTargetLevel}
            interests={wizard.interests}
            onToggleInterest={wizard.toggleInterest}
            dailyMinutes={wizard.dailyMinutes}
            onSelectDailyMinutes={wizard.setDailyMinutes}
          />

          {wizard.errorMessage ? (
            <AppBanner
              testID="onboarding-error-banner"
              variant="error"
              message={wizard.errorMessage}
            />
          ) : null}

          <View className="flex-row gap-3">
            {wizard.step > 0 ? (
              <View className="flex-1">
                <Button
                  testID="onboarding-prev-button"
                  title="Quay lại"
                  variant="outline"
                  disabled={wizard.isSubmitting}
                  leftIcon={<ChevronLeft size={18} color={colors.foreground} strokeWidth={2} />}
                  onPress={wizard.handlePrevStep}
                />
              </View>
            ) : null}
            <View className="flex-1">
              {wizard.step < ONBOARDING_TOTAL_STEPS - 1 ? (
                <Button
                  testID="onboarding-next-button"
                  title="Tiếp tục"
                  disabled={!wizard.isCurrentStepValid}
                  leftIcon={
                    <ChevronRight size={18} color={colors.primaryForeground} strokeWidth={2} />
                  }
                  onPress={wizard.handleNextStep}
                />
              ) : (
                <Button
                  testID="onboarding-submit-button"
                  title={isRedoMode ? 'Lưu cập nhật' : 'Hoàn thành'}
                  loading={wizard.isSubmitting}
                  disabled={!wizard.isCurrentStepValid || wizard.isSubmitting}
                  onPress={() => void wizard.handleSave()}
                />
              )}
            </View>
          </View>
        </View>
      )}
    </ScreenContainer>
  )
}
