import { useLocalSearchParams, useRouter } from 'expo-router'
import { CheckCircle2, Crown, X, XCircle } from 'lucide-react-native'
import { Pressable, Text, View } from 'react-native'
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  ErrorState,
  IconButton,
  LoadingState,
  ProgressBar,
  ScreenContainer,
} from '@/components/ui'
import { QuizSetupView } from '@/features/quiz/components/QuizSetupView'
import { QuizSummaryView } from '@/features/quiz/components/QuizSummaryView'
import { useQuizSession } from '@/features/quiz/hooks/useQuizSession'
import { SpeakButton } from '@/features/tts/SpeakButton'
import { useUnsavedChangesGuard } from '@/hooks/useUnsavedChangesGuard'
import { useNetworkStore } from '@/stores/network.store'
import { useThemeColors } from '@/theme'

export default function QuizScreen() {
  const router = useRouter()
  const colors = useThemeColors()
  const connectivity = useNetworkStore((s) => s.connectivity)
  const params = useLocalSearchParams<{
    deckId?: string | string[]
    cardCount?: string | string[]
    deckTitle?: string | string[]
  }>()

  const rawDeckId = Array.isArray(params.deckId) ? params.deckId[0] : params.deckId
  const deckId = rawDeckId?.trim() ?? ''
  const rawCardCount = Array.isArray(params.cardCount) ? params.cardCount[0] : params.cardCount
  const rawDeckTitle = Array.isArray(params.deckTitle) ? params.deckTitle[0] : params.deckTitle

  const quiz = useQuizSession({ deckId, rawCardCount, rawDeckTitle })

  const hasActiveProgress = Boolean(
    quiz.session && !quiz.session.isFinished && Object.keys(quiz.session.answers).length > 0,
  )
  const exitGuard = useUnsavedChangesGuard({
    isDirty: hasActiveProgress,
    isSaving: quiz.isSubmittingReview,
  })

  function handleExit() {
    exitGuard.handleBackPress(() => router.back())
  }

  return (
    <ScreenContainer scrollable={!quiz.session || quiz.session.isFinished}>
      <View className="flex-row items-center justify-between gap-3">
        <View className="flex-1 gap-0.5">
          <View className="flex-row items-center gap-2">
            <Text testID="quiz-deck-title" numberOfLines={1} className="text-lg font-bold text-foreground">
              {quiz.deckTitle}
            </Text>
            <Badge label="Premium" variant="primary" />
          </View>
          {quiz.session && !quiz.session.isFinished ? (
            <Text testID="quiz-progress-text" className="text-xs font-medium text-muted">
              Câu {quiz.session.currentIndex + 1} / {quiz.session.questions.length}
              {quiz.session.isPracticeRetry ? ' (Luyện lại câu sai)' : ''}
            </Text>
          ) : null}
        </View>

        <IconButton
          testID="quiz-exit-button"
          accessibilityLabel="Thoát trắc nghiệm"
          icon={<X size={20} color={colors.foreground} strokeWidth={2} />}
          onPress={handleExit}
        />
      </View>

      {quiz.isLoadingMeta || quiz.isStarting ? (
        <LoadingState testID="quiz-loading" variant="skeleton" />
      ) : quiz.metaError ? (
        <ErrorState
          testID="quiz-meta-error"
          retryTestID="quiz-meta-retry"
          title="Không thể tải bộ từ"
          message={quiz.metaError.message}
          onRetry={() => void quiz.loadDeckMeta()}
        />
      ) : quiz.loadError?.kind === 'premium_required' ? (
        <Card testID="quiz-premium-required" variant="elevated" className="gap-4">
          <View className="items-center gap-3 pt-2">
            <View className="h-12 w-12 items-center justify-center rounded-full bg-primary-soft">
              <Crown size={24} color={colors.primary} strokeWidth={2} />
            </View>
            <Text className="text-center text-xl font-bold text-foreground">
              Tính năng MEMORA Premium
            </Text>
            <Text className="text-center text-sm leading-5 text-muted">
              {quiz.loadError.message}
            </Text>
          </View>
          <Button
            testID="quiz-premium-back"
            title="Quay về bộ từ"
            variant="outline"
            onPress={() => router.back()}
          />
        </Card>
      ) : quiz.loadError ? (
        <ErrorState
          testID="quiz-load-error"
          retryTestID="quiz-load-retry"
          title="Không thể tạo bài trắc nghiệm"
          message={quiz.loadError.message}
          onRetry={() => void quiz.handleStartQuiz()}
        />
      ) : !quiz.session ? (
        <QuizSetupView
          cardCount={quiz.cardCount}
          availableCounts={quiz.availableCounts}
          selectedCount={quiz.selectedCount}
          onSelectCount={quiz.setSelectedCount}
          selectedDirection={quiz.selectedDirection}
          onSelectDirection={quiz.setSelectedDirection}
          isOffline={connectivity === 'offline'}
          onStartQuiz={() => void quiz.handleStartQuiz()}
          onBack={() => router.back()}
        />
      ) : quiz.session.isFinished && quiz.summary ? (
        <QuizSummaryView
          summary={quiz.summary}
          onRetryWrong={quiz.handleRetryWrong}
          onNewQuiz={quiz.resetSession}
          onBack={() => router.back()}
        />
      ) : quiz.currentQuestion ? (
        <View className="flex-1 justify-between gap-4">
          <ProgressBar
            total={quiz.session.questions.length}
            segments={[{ value: quiz.session.currentIndex + 1, colorClass: 'bg-primary' }]}
          />

          <Card testID="quiz-question-card" variant="elevated" className="gap-2 py-5">
            <View className="flex-row items-center justify-between">
              <Text className="text-xs font-medium text-muted">
                {quiz.session.direction === 'word_to_meaning' ? 'Chọn nghĩa đúng' : 'Chọn từ đúng'}
              </Text>
              <View className="flex-row items-center gap-2">
                {quiz.currentQuestion.partOfSpeech ? (
                  <Badge label={quiz.currentQuestion.partOfSpeech} variant="neutral" />
                ) : null}
                {quiz.session.direction === 'word_to_meaning' || quiz.activeRecord ? (
                  <SpeakButton
                    testID="quiz-speak-button"
                    text={quiz.currentQuestion.word}
                    language={quiz.deckLanguage}
                  />
                ) : null}
              </View>
            </View>
            <Text testID="quiz-question-prompt" className="text-2xl font-bold text-foreground">
              {quiz.currentQuestion.prompt}
            </Text>
            {quiz.session.direction === 'word_to_meaning' && quiz.currentQuestion.ipa ? (
              <Text className="text-sm text-muted">{quiz.currentQuestion.ipa}</Text>
            ) : null}
          </Card>

          <View className="gap-2.5">
            {quiz.currentQuestion.options.map((optionText, idx) => {
              const isChosen = quiz.activeRecord?.chosenIndex === idx
              const isCorrectOption = idx === quiz.currentQuestion!.answerIndex

              let optionStyle = 'border-border bg-surface'
              let textStyle = 'text-foreground'
              if (quiz.activeRecord) {
                if (isCorrectOption) {
                  optionStyle = 'border-success bg-success/10'
                  textStyle = 'text-success font-semibold'
                } else if (isChosen && !quiz.activeRecord.correct) {
                  optionStyle = 'border-destructive bg-destructive/10'
                  textStyle = 'text-destructive font-semibold'
                }
              }

              return (
                <Pressable
                  key={`${quiz.currentQuestion!.cardId}-${idx}`}
                  testID={`quiz-option-${idx}`}
                  accessibilityRole="button"
                  accessibilityLabel={optionText}
                  accessibilityState={{
                    selected: isChosen,
                    disabled: Boolean(quiz.activeRecord) || quiz.isSubmittingReview,
                  }}
                  disabled={Boolean(quiz.activeRecord) || quiz.isSubmittingReview}
                  onPress={() => quiz.handleSelectOption(idx)}
                  className={`min-h-[48px] flex-row items-center justify-between rounded-xl border px-4 py-3.5 ${optionStyle}`}
                >
                  <Text className={`flex-1 text-base ${textStyle}`}>{optionText}</Text>
                  {quiz.activeRecord && isCorrectOption ? (
                    <CheckCircle2 size={18} color={colors.success} strokeWidth={2} />
                  ) : quiz.activeRecord && isChosen && !quiz.activeRecord.correct ? (
                    <XCircle size={18} color={colors.destructive} strokeWidth={2} />
                  ) : null}
                </Pressable>
              )
            })}
          </View>

          {quiz.submitError ? (
            <View
              testID="quiz-submit-error"
              className="gap-2 rounded-xl border border-destructive/30 bg-destructive/10 p-3.5"
            >
              <Text className="text-sm font-medium text-destructive">{quiz.submitError}</Text>
              <Button
                testID="quiz-retry-submit"
                title="Thử lại"
                size="sm"
                variant="outline"
                loading={quiz.isSubmittingReview}
                onPress={quiz.handleRetrySubmit}
              />
            </View>
          ) : null}

          {quiz.isConfirmed ? (
            <View className="gap-2.5">
              <Text
                testID="quiz-feedback-text"
                className={`text-center text-sm font-semibold ${
                  quiz.activeRecord?.correct ? 'text-success' : 'text-destructive'
                }`}
              >
                {quiz.activeRecord?.correct
                  ? 'Chính xác!'
                  : `Chưa đúng — Đáp án: ${quiz.currentQuestion.options[quiz.currentQuestion.answerIndex]}`}
              </Text>
              <Button
                testID="quiz-next-button"
                title={
                  quiz.session.currentIndex + 1 >= quiz.session.questions.length
                    ? 'Xem kết quả'
                    : 'Câu tiếp theo'
                }
                onPress={quiz.handleNextQuestion}
              />
            </View>
          ) : null}
        </View>
      ) : null}
      <ConfirmDialog
        visible={exitGuard.showDialog}
        testID="quiz-exit-dialog"
        confirmTestID="quiz-exit-confirm"
        cancelTestID="quiz-exit-cancel"
        title="Thoát bài trắc nghiệm?"
        message="Các câu đã trả lời đã được lưu tiến độ ôn tập. Bạn có muốn thoát?"
        confirmText="Thoát"
        cancelText="Ở lại"
        variant="destructive"
        onConfirm={() => exitGuard.confirmDiscard(() => router.back())}
        onCancel={exitGuard.stay}
      />
    </ScreenContainer>
  )
}
