export type QuizDirection = 'word_to_meaning' | 'meaning_to_word'

export type QuizQuestion = {
  cardId: string
  prompt: string
  options: string[]
  answerIndex: number
  word: string
  meaning: string
  ipa: string | null
  partOfSpeech: string | null
}

export type QuizResponse = {
  deck: {
    id: string
    title: string
    language: string
  }
  direction: QuizDirection
  questions: QuizQuestion[]
}

export type QuizAnswerRecord = {
  cardId: string
  chosenIndex: number
  correct: boolean
  responseMs: number
  clientReviewId: string
}

export type QuizSessionState = {
  deckId: string
  deckTitle: string
  direction: QuizDirection
  questions: QuizQuestion[]
  currentIndex: number
  answers: Record<string, QuizAnswerRecord>
  pendingAnswer: QuizAnswerRecord | null
  isPracticeRetry: boolean
  questionShownAtMs: number
  startedAtMs: number
  finishedAtMs: number | null
  isFinished: boolean
}

export type QuizSummary = {
  deckTitle: string
  totalQuestions: number
  correctCount: number
  wrongCount: number
  accuracyPercent: number
  durationSeconds: number
  wrongQuestions: QuizQuestion[]
}
