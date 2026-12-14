import { useLocalSearchParams, useRouter } from 'expo-router'
import {
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  RotateCw,
  X,
} from 'lucide-react-native'
import { Animated, Pressable, Text, View } from 'react-native'
import {
  Badge,
  Button,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  IconButton,
  LoadingState,
  ProgressBar,
  ScreenContainer,
} from '@/components/ui'
import { StudySummaryView } from '@/features/study/components/StudySummaryView'
import { useStudySession } from '@/features/study/hooks/useStudySession'
import { SpeakButton } from '@/features/tts/SpeakButton'
import { useUnsavedChangesGuard } from '@/hooks/useUnsavedChangesGuard'
import { useThemeColors } from '@/theme'

export default function StudySessionScreen() {
  const router = useRouter()
  const colors = useThemeColors()
  const params = useLocalSearchParams<{ deckId?: string | string[] }>()
  const rawDeckId = Array.isArray(params.deckId) ? params.deckId[0] : params.deckId
  const deckId = rawDeckId?.trim()

  const study = useStudySession(deckId)

  const hasActiveProgress = Boolean(
    study.session && study.session.cards.length > 0 && !study.session.isFinished,
  )
  const exitGuard = useUnsavedChangesGuard({
    isDirty: hasActiveProgress,
  })

  function handleExit() {
    exitGuard.handleBackPress(() => router.back())
  }

  return (
    <ScreenContainer scrollable={study.session?.isFinished ?? false}>
      <View className="flex-row items-center justify-between gap-3">
        <View className="flex-1 gap-0.5">
          <Text
            testID="study-deck-title"
            numberOfLines={1}
            className="text-lg font-bold text-foreground"
          >
            {study.deck?.title ?? 'Phiên học'}
          </Text>
          {study.session && study.totalCards > 0 && !study.session.isFinished ? (
            <View className="flex-row items-center gap-2">
              <Text testID="study-progress-text" className="text-xs font-medium text-muted">
                {study.session.currentIndex + 1} / {study.totalCards}
              </Text>
              {study.isOfflineMode ? <Badge label="Ngoại tuyến" variant="warning" /> : null}
            </View>
          ) : null}
        </View>

        <IconButton
          testID="study-exit-button"
          accessibilityLabel="Thoát phiên học"
          icon={<X size={20} color={colors.foreground} strokeWidth={2} />}
          onPress={handleExit}
        />
      </View>

      {study.isLoading ? (
        <LoadingState testID="study-loading" variant="skeleton" />
      ) : study.error || !study.deck || !study.session ? (
        <ErrorState
          testID="study-error"
          retryTestID="study-retry-button"
          title="Không thể mở phiên học"
          message={study.error ?? 'Không tìm thấy bộ từ.'}
          onRetry={study.handleRetry}
        />
      ) : study.totalCards === 0 ? (
        <View className="flex-1 justify-center">
          <EmptyState
            testID="study-empty"
            icon={<BookOpen size={24} color={colors.primary} strokeWidth={2} />}
            title="Bộ từ chưa có thẻ để học"
            description="Hãy thêm ít nhất 1 flashcard vào bộ từ trước khi bắt đầu phiên học."
            actionLabel="Quay về bộ từ"
            onActionPress={() => router.back()}
          />
        </View>
      ) : study.session.isFinished && study.summary ? (
        <StudySummaryView
          summary={study.summary}
          onRestart={study.handleRestart}
          onBack={() => router.back()}
        />
      ) : study.currentCard ? (
        <View className="flex-1 justify-between gap-5">
          <ProgressBar
            total={study.totalCards}
            segments={[{ value: study.session.currentIndex + 1, colorClass: 'bg-primary' }]}
          />

          <Animated.View style={{ flex: 1, transform: [{ scale: study.flipScale }] }}>
            <Pressable
              testID="study-flashcard"
              onPress={study.handleFlip}
              accessibilityRole="button"
              accessibilityLabel={
                study.session.isFlipped
                  ? 'Đang ở mặt sau, chạm để lật lại mặt trước'
                  : 'Đang ở mặt trước, chạm để xem nghĩa'
              }
              className="flex-1 justify-between rounded-3xl border border-border bg-surface p-6"
            >
              <View className="flex-row items-center justify-between">
                <Badge
                  label={study.session.isFlipped ? 'Mặt sau' : 'Mặt trước'}
                  variant={study.session.isFlipped ? 'primary' : 'neutral'}
                />
                <View className="flex-row items-center gap-2">
                  {!study.session.isFlipped && study.currentCard.partOfSpeech ? (
                    <Badge label={study.currentCard.partOfSpeech} variant="neutral" />
                  ) : null}
                  <SpeakButton
                    testID="study-speak-button"
                    text={study.currentCard.word}
                    language={study.deck.language}
                  />
                </View>
              </View>

              <View className="items-center gap-3 py-6">
                <Text
                  testID="study-card-word"
                  className="text-center text-3xl font-bold text-foreground"
                >
                  {study.currentCard.word}
                </Text>

                {study.currentCard.ipa ? (
                  <Text testID="study-card-ipa" className="text-center text-base text-muted">
                    {study.currentCard.ipa}
                  </Text>
                ) : null}

                {study.session.isFlipped ? (
                  <View className="mt-3 w-full items-center gap-3 border-t border-border pt-4">
                    <Text
                      testID="study-card-meaning"
                      className="text-center text-xl font-semibold text-primary"
                    >
                      {study.currentCard.meaning}
                    </Text>
                    {study.currentCard.example ? (
                      <Text
                        testID="study-card-example"
                        className="text-center text-sm italic leading-5 text-muted"
                      >
                        {study.currentCard.example}
                      </Text>
                    ) : null}
                  </View>
                ) : null}
              </View>

              <View className="flex-row items-center justify-center gap-2">
                <RotateCw size={15} color={colors.muted} strokeWidth={2} />
                <Text testID="study-flip-hint" className="text-xs font-medium text-muted">
                  {study.session.isFlipped
                    ? 'Chạm để lật lại mặt trước'
                    : 'Chạm vào thẻ để xem nghĩa'}
                </Text>
              </View>
            </Pressable>
          </Animated.View>

          <View className="gap-3">
            <View className="flex-row gap-3">
              <View className="flex-1">
                <Button
                  testID="study-prev-button"
                  title="Trước"
                  variant="outline"
                  disabled={study.isFirstCard}
                  leftIcon={
                    <ChevronLeft
                      size={18}
                      color={study.isFirstCard ? colors.muted : colors.foreground}
                      strokeWidth={2}
                    />
                  }
                  onPress={study.handlePrev}
                />
              </View>
              <View className="flex-1">
                <Button
                  testID="study-next-button"
                  title="Tiếp"
                  variant="secondary"
                  disabled={study.isLastCard}
                  leftIcon={
                    <ChevronRight
                      size={18}
                      color={study.isLastCard ? colors.muted : colors.foreground}
                      strokeWidth={2}
                    />
                  }
                  onPress={study.handleNext}
                />
              </View>
            </View>

            <Button
              testID="study-finish-button"
              title="Hoàn thành"
              leftIcon={<CheckCircle2 size={18} color={colors.primaryForeground} strokeWidth={2} />}
              onPress={study.handleFinish}
            />
          </View>
        </View>
      ) : null}
      <ConfirmDialog
        visible={exitGuard.showDialog}
        testID="study-exit-dialog"
        confirmTestID="study-exit-confirm"
        cancelTestID="study-exit-cancel"
        title="Thoát phiên học?"
        message="Tiến độ phiên học hiện tại sẽ không được lưu."
        confirmText="Thoát"
        cancelText="Ở lại"
        variant="destructive"
        onConfirm={() => exitGuard.confirmDiscard(() => router.back())}
        onCancel={exitGuard.stay}
      />
    </ScreenContainer>
  )
}
