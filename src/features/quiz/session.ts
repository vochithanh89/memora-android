import { generateClientReviewId } from '@/features/review/session'
import type {
  QuizAnswerRecord,
  QuizDirection,
  QuizQuestion,
  QuizSessionState,
  QuizSummary,
} from '@/types/quiz'

export function createQuizSession(params: {
  deckId: string
  deckTitle: string
  direction: QuizDirection
  questions: QuizQuestion[]
  isPracticeRetry?: boolean
  nowMs?: number
}): QuizSessionState {
  const nowMs = params.nowMs ?? Date.now()
  return {
    deckId: params.deckId,
    deckTitle: params.deckTitle,
    direction: params.direction,
    questions: params.questions,
    currentIndex: 0,
    answers: {},
    pendingAnswer: null,
    isPracticeRetry: params.isPracticeRetry ?? false,
    questionShownAtMs: nowMs,
    startedAtMs: nowMs,
    finishedAtMs: null,
    isFinished: false,
  }
}

export function selectQuizAnswer(
  state: QuizSessionState,
  chosenIndex: number,
  nowMs: number = Date.now(),
  clientReviewId: string = generateClientReviewId(),
): QuizSessionState {
  if (state.isFinished || state.pendingAnswer !== null) return state

  const question = state.questions[state.currentIndex]
  if (!question || state.answers[question.cardId]) return state

  if (chosenIndex < 0 || chosenIndex >= question.options.length) return state

  const responseMs = Math.max(0, Math.round(nowMs - state.questionShownAtMs))
  const record: QuizAnswerRecord = {
    cardId: question.cardId,
    chosenIndex,
    correct: chosenIndex === question.answerIndex,
    responseMs,
    clientReviewId,
  }

  if (state.isPracticeRetry) {
    return {
      ...state,
      answers: {
        ...state.answers,
        [question.cardId]: record,
      },
    }
  }

  return {
    ...state,
    pendingAnswer: record,
  }
}

export function confirmQuizReviewSuccess(state: QuizSessionState): QuizSessionState {
  if (!state.pendingAnswer) return state
  return {
    ...state,
    answers: {
      ...state.answers,
      [state.pendingAnswer.cardId]: state.pendingAnswer,
    },
    pendingAnswer: null,
  }
}

export function advanceQuizQuestion(
  state: QuizSessionState,
  nowMs: number = Date.now(),
): QuizSessionState {
  if (state.isFinished || state.pendingAnswer !== null) return state

  if (state.currentIndex >= state.questions.length - 1) {
    return {
      ...state,
      finishedAtMs: nowMs,
      isFinished: true,
    }
  }

  return {
    ...state,
    currentIndex: state.currentIndex + 1,
    questionShownAtMs: nowMs,
  }
}

export function getQuizAccuracy(correctCount: number, totalQuestions: number): number {
  if (totalQuestions <= 0) return 0
  return Math.round((correctCount / totalQuestions) * 100)
}

export function getWrongQuestions(state: QuizSessionState): QuizQuestion[] {
  return state.questions.filter((q) => state.answers[q.cardId]?.correct === false)
}

function shuffleArray<T>(items: readonly T[]): T[] {
  const result = [...items]
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[result[i], result[j]] = [result[j]!, result[i]!]
  }
  return result
}

export function reshuffleWrongQuestions(wrongQuestions: readonly QuizQuestion[]): QuizQuestion[] {
  return shuffleArray(wrongQuestions).map((q) => {
    const correctText = q.options[q.answerIndex]
    const shuffledOptions = shuffleArray(q.options)
    const nextAnswerIndex =
      correctText !== undefined ? shuffledOptions.indexOf(correctText) : q.answerIndex
    return {
      ...q,
      options: shuffledOptions,
      answerIndex: nextAnswerIndex >= 0 ? nextAnswerIndex : 0,
    }
  })
}

export function computeQuizSummary(
  state: QuizSessionState,
  nowMs: number = Date.now(),
): QuizSummary {
  const totalQuestions = state.questions.length
  const records = Object.values(state.answers)
  const correctCount = records.filter((r) => r.correct).length
  const wrongQuestions = getWrongQuestions(state)
  const wrongCount = wrongQuestions.length
  const endMs = state.finishedAtMs ?? nowMs
  const durationSeconds = Math.max(0, Math.round((endMs - state.startedAtMs) / 1000))

  return {
    deckTitle: state.deckTitle,
    totalQuestions,
    correctCount,
    wrongCount,
    accuracyPercent: getQuizAccuracy(correctCount, totalQuestions),
    durationSeconds,
    wrongQuestions,
  }
}
