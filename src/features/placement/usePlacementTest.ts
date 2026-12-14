import { useCallback, useEffect, useRef, useState } from 'react'
import { formatApiError } from '@/api/errors'
import { placementApi } from '@/api/placement.api'
import type {
  PlacementAnswerInput,
  PlacementQuestion,
  PlacementResultResponse,
} from '@/types/placement'

export function mapPlacementError(err: unknown): string {
  return formatApiError(err, 'Không thể tải hoặc nộp bài kiểm tra trình độ.', {
    networkMessage: 'Kiểm tra trình độ cần kết nối Internet. Vui lòng kiểm tra mạng và thử lại.',
    timeoutMessage: 'Kiểm tra trình độ cần kết nối Internet. Vui lòng kiểm tra mạng và thử lại.',
  })
}

/**
 * Unanswered questions map to `null` so the backend scores them as "Tôi không biết"
 * without altering the question order or CEFR evaluation contract.
 */
export function buildPlacementAnswersPayload(
  questions: readonly PlacementQuestion[],
  answers: Readonly<Record<string, string | null>>,
): PlacementAnswerInput[] {
  return questions.map((q) => ({
    id: q.id,
    answer: answers[q.id] === undefined ? null : answers[q.id]!,
  }))
}

export type UsePlacementTestOptions = {
  autoLoad?: boolean
  onResult?: (result: PlacementResultResponse) => void
}

export function usePlacementTest(options: UsePlacementTestOptions = {}) {
  const { autoLoad = false, onResult } = options

  const [questions, setQuestions] = useState<PlacementQuestion[] | null>(null)
  const [currentIndex, setCurrentIndex] = useState(0)
  // undefined = unanswered, null = "Tôi không biết", string = chosen option
  const [answers, setAnswers] = useState<Record<string, string | null>>({})
  const [isLoading, setIsLoading] = useState(autoLoad)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<PlacementResultResponse | null>(null)

  const loadLockRef = useRef(false)
  const submitLockRef = useRef(false)
  const mountedRef = useRef(true)
  const onResultRef = useRef(onResult)
  onResultRef.current = onResult

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

  const loadTest = useCallback(async () => {
    if (loadLockRef.current) return
    loadLockRef.current = true
    setIsLoading(true)
    setError(null)
    setResult(null)
    setAnswers({})
    setCurrentIndex(0)

    try {
      const res = await placementApi.getPlacementTest()
      if (!mountedRef.current) return
      setQuestions(res.questions)
    } catch (err) {
      if (!mountedRef.current) return
      setError(mapPlacementError(err))
    } finally {
      loadLockRef.current = false
      if (mountedRef.current) {
        setIsLoading(false)
      }
    }
  }, [])

  useEffect(() => {
    if (autoLoad) {
      void loadTest()
    }
  }, [autoLoad, loadTest])

  const selectAnswer = useCallback((questionId: string, answer: string | null) => {
    setAnswers((prev) => ({ ...prev, [questionId]: answer }))
  }, [])

  const goToPrevious = useCallback(() => {
    setCurrentIndex((i) => Math.max(0, i - 1))
  }, [])

  const goToNext = useCallback(() => {
    setCurrentIndex((i) => {
      if (!questions || questions.length === 0) return i
      return Math.min(questions.length - 1, i + 1)
    })
  }, [questions])

  const submitTest = useCallback(async () => {
    if (!questions || questions.length === 0 || submitLockRef.current || isSubmitting) return

    submitLockRef.current = true
    setIsSubmitting(true)
    setError(null)

    const payload = buildPlacementAnswersPayload(questions, answers)

    try {
      const res = await placementApi.submitPlacementTest(payload)
      if (!mountedRef.current) return
      onResultRef.current?.(res)
      setResult(res)
    } catch (err) {
      if (!mountedRef.current) return
      setError(mapPlacementError(err))
    } finally {
      submitLockRef.current = false
      if (mountedRef.current) {
        setIsSubmitting(false)
      }
    }
  }, [answers, isSubmitting, questions])

  const currentQuestion = questions?.[currentIndex]
  const selectedAnswer = currentQuestion ? answers[currentQuestion.id] : undefined
  const isAnswered = currentQuestion ? currentQuestion.id in answers : false
  const isLast = questions ? currentIndex >= questions.length - 1 : false

  return {
    questions,
    currentIndex,
    answers,
    isLoading,
    isSubmitting,
    error,
    result,
    currentQuestion,
    selectedAnswer,
    isAnswered,
    isLast,
    loadTest,
    selectAnswer,
    goToPrevious,
    goToNext,
    submitTest,
  }
}
