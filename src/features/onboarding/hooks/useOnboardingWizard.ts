import { useCallback, useEffect, useRef, useState } from 'react'
import { ApiError } from '@/api/errors'
import { libraryApi } from '@/api/library.api'
import { onboardingApi } from '@/api/onboarding.api'
import {
  filterLearningGoals,
  filterLearningInterests,
  getNextCefrLevel,
  isCefrLevel,
  normalizeAgeGroup,
  normalizeDailyMinutes,
  resolveSafeTargetLevel,
} from '@/features/profile/normalization'
import { useAuthStore } from '@/stores/auth.store'
import type { CefrLevel } from '@/types/auth'
import type { LibraryDeck } from '@/types/dashboard'
import type { AgeGroup } from '@/types/library'
import type { DailyMinutesOption, LearningGoal, LearningInterest } from '@/types/onboarding'

export const ONBOARDING_TOTAL_STEPS = 5

export const ONBOARDING_STEP_META = [
  {
    title: 'Độ tuổi của bạn?',
    description: 'Giúp MEMORA đề xuất bộ từ vựng phù hợp với lứa tuổi và ngữ cảnh học tập.',
  },
  {
    title: 'Trình độ hiện tại của bạn?',
    description: 'Chọn trình độ CEFR hoặc làm bài kiểm tra nhanh nếu bạn chưa chắc chắn.',
  },
  {
    title: 'Mục tiêu học tiếng Anh của bạn?',
    description: 'Chọn một hoặc nhiều mục tiêu và trình độ đích mà bạn muốn hướng tới.',
  },
  {
    title: 'Bạn quan tâm đến chủ đề nào?',
    description: 'Chọn các chủ đề yêu thích để cá nhân hóa gợi ý thư viện từ vựng.',
  },
  {
    title: 'Mỗi ngày bạn dành bao nhiêu thời gian?',
    description: 'Quyết định số từ mới mỗi ngày. Thẻ đến hạn ôn vẫn luôn được nhắc.',
  },
] as const

export function useOnboardingWizard({
  initialLevel,
  isRedoMode,
  onSkipSuccess,
}: {
  initialLevel: CefrLevel | null
  isRedoMode: boolean
  onSkipSuccess: () => void
}) {
  const user = useAuthStore((s) => s.user)
  const setUser = useAuthStore((s) => s.setUser)

  const [step, setStep] = useState(0)
  const [testing, setTesting] = useState(false)
  const [ageGroup, setAgeGroup] = useState<AgeGroup | null>(null)
  const [level, setLevel] = useState<CefrLevel | null>(initialLevel)
  const [targetLevel, setTargetLevel] = useState<CefrLevel | null>(
    initialLevel ? getNextCefrLevel(initialLevel) : null,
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
  const onSkipSuccessRef = useRef(onSkipSuccess)
  onSkipSuccessRef.current = onSkipSuccess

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
        const validAge = normalizeAgeGroup(profile.ageGroup)
        const validLevel = isCefrLevel(profile.level) ? profile.level : null
        const validTarget = validLevel
          ? resolveSafeTargetLevel(validLevel, profile.targetLevel, 'next')
          : isCefrLevel(profile.targetLevel)
            ? profile.targetLevel
            : null
        const validGoals = filterLearningGoals(profile.goals)
        const validInterests = filterLearningInterests(profile.interests)
        const validMinutes = normalizeDailyMinutes(profile.dailyMinutes)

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

  const effectiveTargetLevel: CefrLevel | null = level
    ? resolveSafeTargetLevel(level, targetLevel, 'next')
    : null

  const stepValid = [
    Boolean(ageGroup),
    Boolean(level),
    goals.length > 0 && Boolean(effectiveTargetLevel),
    interests.length > 0,
    Boolean(dailyMinutes),
  ]

  const isCurrentStepValid = Boolean(stepValid[step])

  function handleLevelSelect(nextLevel: CefrLevel) {
    setLevel(nextLevel)
    setTargetLevel(resolveSafeTargetLevel(nextLevel, targetLevel, 'next'))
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
    if (step < ONBOARDING_TOTAL_STEPS - 1) {
      setStep((s) => Math.min(ONBOARDING_TOTAL_STEPS - 1, s + 1))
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
      onSkipSuccessRef.current()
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

  return {
    user,
    step,
    testing,
    setTesting,
    ageGroup,
    setAgeGroup,
    level,
    effectiveTargetLevel,
    setTargetLevel,
    goals,
    interests,
    dailyMinutes,
    setDailyMinutes,
    isLoadingProfile,
    profileLoadError,
    isSubmitting,
    errorMessage,
    isCompleted,
    recommendedDecks,
    isLoadingRecommended,
    recommendedError,
    isCurrentStepValid,
    loadExistingProfile,
    loadRecommendedDecks,
    handleLevelSelect,
    handlePlacementComplete,
    toggleGoal,
    toggleInterest,
    handleNextStep,
    handlePrevStep,
    handleSave,
    handleSkip,
  }
}
