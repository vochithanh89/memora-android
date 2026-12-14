import type { CefrLevel, PublicUser } from './auth'
import type { AgeGroup } from './library'

export type LearningGoal =
  | 'communication'
  | 'work'
  | 'exam'
  | 'study'
  | 'travel'
  | 'entertainment'

export type LearningInterest =
  | 'daily_life'
  | 'relationships'
  | 'food'
  | 'travel'
  | 'nature'
  | 'health'
  | 'work_business'
  | 'science_tech'
  | 'education'
  | 'culture_entertainment'
  | 'society_environment'
  | 'idioms'

export type DailyMinutesOption = 5 | 10 | 20 | 30

export type LearnerProfile = {
  level: string | null
  targetLevel: string | null
  goals: string[]
  interests: string[]
  dailyMinutes: number | null
  ageGroup: string | null
  completedAt: string | null
  skippedAt: string | null
}

export type SaveLearnerProfileInput = {
  level: CefrLevel
  targetLevel: CefrLevel
  goals: LearningGoal[]
  interests: LearningInterest[]
  dailyMinutes: DailyMinutesOption
  ageGroup?: AgeGroup | null
}

export type SaveLearnerProfileResponse = {
  user: PublicUser
  profile: LearnerProfile
}
