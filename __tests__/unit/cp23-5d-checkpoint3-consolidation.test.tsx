import { act, renderHook } from '@testing-library/react-native'
import { ApiError } from '@/api/errors'
import { placementApi } from '@/api/placement.api'
import {
  buildPlacementAnswersPayload,
  mapPlacementError,
  usePlacementTest,
} from '@/features/placement/usePlacementTest'
import {
  filterLearningGoals,
  filterLearningInterests,
  getNextCefrLevel,
  isCefrLevel,
  normalizeAgeGroup,
  normalizeDailyMinutes,
  resolveSafeTargetLevel,
  toCefrLevel,
} from '@/features/profile/normalization'
import {
  createReviewSession,
  flipReviewCard,
  recordReviewSuccess,
  shuffleRemainingReviewCards,
} from '@/features/review/session'
import {
  computeStudySummary,
  createInitialStudySession,
  finishStudySession,
  flipStudyCard,
  goToNextStudyCard,
  goToPreviousStudyCard,
} from '@/features/study/session'
import type { CardItem } from '@/types/deck'
import type { PlacementQuestion } from '@/types/placement'

describe('CP23.5D — Checkpoint 3: Feature Consolidation', () => {
  afterEach(() => {
    jest.restoreAllMocks()
  })

  describe('Placement Test shared logic (usePlacementTest & helpers)', () => {
    const questions: PlacementQuestion[] = [
      { id: 'q1', word: 'apple', ipa: null, level: 'A1', options: ['táo', 'cam'] },
      { id: 'q2', word: 'ephemeral', ipa: null, level: 'C1', options: ['ngắn ngủi', 'vĩnh cửu'] },
      { id: 'q3', word: 'lucid', ipa: null, level: 'B2', options: ['minh bạch', 'mơ hồ'] },
    ]

    it('maps answered, null ("Tôi không biết"), and unanswered questions to null without altering order', () => {
      const payload = buildPlacementAnswersPayload(questions, {
        q1: 'táo',
        q2: null,
      })

      expect(payload).toEqual([
        { id: 'q1', answer: 'táo' },
        { id: 'q2', answer: null },
        { id: 'q3', answer: null },
      ])
    })

    it('loads questions, tracks normal and null answers, submits, and surfaces errors', async () => {
      jest.spyOn(placementApi, 'getPlacementTest').mockResolvedValueOnce({
        questions,
        perLevel: 1,
        passMark: 1,
      })
      const submitSpy = jest.spyOn(placementApi, 'submitPlacementTest').mockResolvedValueOnce({
        level: 'B1',
        correct: 2,
        total: 3,
        byLevel: [{ level: 'A1', correct: 1, total: 1 }],
      })
      const onResult = jest.fn()

      const { result } = await renderHook(() => usePlacementTest({ autoLoad: false, onResult }))

      await act(async () => {
        await result.current.loadTest()
      })
      expect(result.current.questions).toHaveLength(3)
      expect(result.current.currentQuestion?.id).toBe('q1')

      await act(async () => {
        result.current.selectAnswer('q1', 'táo')
      })
      expect(result.current.isAnswered).toBe(true)

      await act(async () => {
        result.current.goToNext()
      })
      expect(result.current.currentQuestion?.id).toBe('q2')

      await act(async () => {
        result.current.selectAnswer('q2', null)
      })
      expect(result.current.isAnswered).toBe(true)
      expect(result.current.selectedAnswer).toBeNull()

      await act(async () => {
        await result.current.submitTest()
      })
      expect(submitSpy).toHaveBeenCalledWith([
        { id: 'q1', answer: 'táo' },
        { id: 'q2', answer: null },
        { id: 'q3', answer: null },
      ])
      expect(onResult).toHaveBeenCalledTimes(1)
      expect(result.current.result?.level).toBe('B1')
    })

    it('handles placement submit API errors cleanly', async () => {
      jest.spyOn(placementApi, 'getPlacementTest').mockResolvedValueOnce({
        questions,
        perLevel: 1,
        passMark: 1,
      })
      jest
        .spyOn(placementApi, 'submitPlacementTest')
        .mockRejectedValueOnce(new ApiError({ code: 'NETWORK_ERROR', message: 'Offline', status: 0, isNetworkError: true }))

      const { result } = await renderHook(() => usePlacementTest({ autoLoad: false }))
      await act(async () => {
        await result.current.loadTest()
      })
      await act(async () => {
        await result.current.submitTest()
      })

      expect(result.current.result).toBeNull()
      expect(result.current.error).toContain('Internet')
      expect(mapPlacementError(new Error('unexpected'))).toBe(
        'Không thể tải hoặc nộp bài kiểm tra trình độ.',
      )
    })
  })

  describe('Learning Profile normalization', () => {
    it('normalizes CEFR levels, next level, and safe target level for both onboarding and edit modes', () => {
      expect(isCefrLevel('B2')).toBe(true)
      expect(isCefrLevel('X1')).toBe(false)
      expect(toCefrLevel('invalid', 'A1')).toBe('A1')
      expect(getNextCefrLevel('B1')).toBe('B2')
      expect(getNextCefrLevel('C2')).toBe('C2')

      expect(resolveSafeTargetLevel('B2', 'A2', 'next')).toBe('C1')
      expect(resolveSafeTargetLevel('B2', 'A2', 'same')).toBe('B2')
      expect(resolveSafeTargetLevel('B1', 'C1', 'next')).toBe('C1')
    })

    it('filters goals, interests, ageGroup, and dailyMinutes safely', () => {
      expect(filterLearningGoals(['travel', 'unknown_goal', 'work'])).toEqual(['travel', 'work'])
      expect(
        filterLearningInterests(['daily_life', 'relationships', 'bad_interest', 'society_environment']),
      ).toEqual(['daily_life', 'relationships', 'society_environment'])
      expect(normalizeAgeGroup('adults')).toBe('adults')
      expect(normalizeAgeGroup('unknown')).toBeNull()
      expect(normalizeDailyMinutes(10)).toBe(10)
      expect(normalizeDailyMinutes(999)).toBeNull()
    })
  })

  describe('Study & Review session regression checks', () => {
    const sampleCards: CardItem[] = [
      {
        id: 'c1',
        deckId: 'd1',
        word: 'one',
        meaning: 'một',
        ipa: null,
        partOfSpeech: null,
        example: null,
        createdAt: '2026-12-01T00:00:00.000Z',
        updatedAt: '2026-12-01T00:00:00.000Z',
        status: 'new',
        dueAt: null,
        recallProbability: null,
        difficulty: null,
        wordLevel: 'A1',
      },
      {
        id: 'c2',
        deckId: 'd1',
        word: 'two',
        meaning: 'hai',
        ipa: null,
        partOfSpeech: null,
        example: null,
        createdAt: '2026-12-01T00:00:00.000Z',
        updatedAt: '2026-12-01T00:00:00.000Z',
        status: 'learning',
        dueAt: null,
        recallProbability: 0.6,
        difficulty: null,
        wordLevel: 'A1',
      },
      {
        id: 'c3',
        deckId: 'd1',
        word: 'three',
        meaning: 'ba',
        ipa: null,
        partOfSpeech: null,
        example: null,
        createdAt: '2026-12-01T00:00:00.000Z',
        updatedAt: '2026-12-01T00:00:00.000Z',
        status: 'new',
        dueAt: null,
        recallProbability: null,
        difficulty: null,
        wordLevel: 'A2',
      },
    ]

    it('preserves Study flip, navigation, progress, and finish behavior', () => {
      let state = createInitialStudySession(sampleCards, 1000)
      state = flipStudyCard(state)
      expect(state.isFlipped).toBe(true)
      expect(state.revealedCardIds.has('c1')).toBe(true)

      state = goToNextStudyCard(state)
      expect(state.currentIndex).toBe(1)
      expect(state.isFlipped).toBe(false)

      state = goToPreviousStudyCard(state)
      expect(state.currentIndex).toBe(0)

      state = finishStudySession(state, 6000)
      const summary = computeStudySummary(state, 'Deck 1', 6000)
      expect(state.isFinished).toBe(true)
      expect(summary.viewedCount).toBe(2)
      expect(summary.durationSeconds).toBe(5)
    })

    it('preserves Review rating, remaining-only shuffle, and idempotency clientReviewId', () => {
      let state = createReviewSession(sampleCards, 1000, 'cid-1')
      state = flipReviewCard(state)
      state = recordReviewSuccess(
        state,
        true,
        {
          cardId: 'c1',
          status: 'learning',
          dueAt: '2026-12-15T00:00:00.000Z',
          intervalDays: 1,
          streak: 1,
          reviewCount: 1,
        },
        2000,
      )
      expect(state.reviewedCount).toBe(1)
      const secondCardReviewId = state.pendingClientReviewId
      expect(secondCardReviewId).toBeTruthy()

      const shuffled = shuffleRemainingReviewCards(state, () => 0, 3000)
      expect(shuffled.cards[0]?.id).toBe('c1')
      expect(shuffled.reviewedCount).toBe(1)
      expect(shuffled.cardClientReviewIds['c1']).toBe('cid-1')
    })
  })
})
