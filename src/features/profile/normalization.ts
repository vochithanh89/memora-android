import {
  AGE_GROUP_OPTIONS,
  CEFR_LEVELS,
  DAILY_MINUTES_OPTIONS,
  LEARNING_GOAL_OPTIONS,
  LEARNING_INTEREST_OPTIONS,
} from '@/features/profile/constants'
import type { CefrLevel } from '@/types/auth'
import type { AgeGroup } from '@/types/library'
import type {
  DailyMinutesOption,
  LearningGoal,
  LearningInterest,
} from '@/types/onboarding'

export function isCefrLevel(value: string | null | undefined): value is CefrLevel {
  return Boolean(value && CEFR_LEVELS.includes(value as CefrLevel))
}

export function toCefrLevel(
  value: string | null | undefined,
  fallback: CefrLevel,
): CefrLevel {
  return isCefrLevel(value) ? value : fallback
}

export function getNextCefrLevel(level: CefrLevel): CefrLevel {
  const idx = CEFR_LEVELS.indexOf(level)
  return CEFR_LEVELS[Math.min(CEFR_LEVELS.length - 1, Math.max(0, idx) + 1)] ?? level
}

/**
 * Ensures targetLevel is never lower than the learner's current CEFR level.
 * Onboarding defaults lower targets to the next CEFR step, whereas Edit Profile
 * clamps to the current level so existing profiles remain valid without surprise jumps.
 */
export function resolveSafeTargetLevel(
  level: CefrLevel,
  rawTarget: string | null | undefined,
  fallbackIfLower: 'next' | 'same' = 'next',
): CefrLevel {
  const fallback = fallbackIfLower === 'next' ? getNextCefrLevel(level) : level
  if (!isCefrLevel(rawTarget)) return fallback
  return CEFR_LEVELS.indexOf(rawTarget) >= CEFR_LEVELS.indexOf(level) ? rawTarget : fallback
}

export function normalizeDailyMinutes(
  value: number | null | undefined,
): DailyMinutesOption | null {
  return value && DAILY_MINUTES_OPTIONS.includes(value as DailyMinutesOption)
    ? (value as DailyMinutesOption)
    : null
}

export function normalizeAgeGroup(value: string | null | undefined): AgeGroup | null {
  if (!value) return null
  return AGE_GROUP_OPTIONS.some((o) => o.value === value) ? (value as AgeGroup) : null
}

export function filterLearningGoals(values: readonly string[] | undefined): LearningGoal[] {
  const valid = new Set(LEARNING_GOAL_OPTIONS.map((o) => o.value))
  return (values ?? []).filter((v): v is LearningGoal => valid.has(v as LearningGoal))
}

export function filterLearningInterests(
  values: readonly string[] | undefined,
): LearningInterest[] {
  const valid = new Set(LEARNING_INTEREST_OPTIONS.map((o) => o.value))
  return (values ?? []).filter((v): v is LearningInterest => valid.has(v as LearningInterest))
}
