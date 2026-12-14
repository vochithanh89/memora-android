export type { OverviewStats } from './dashboard'

export type StatsRangeDays = 7 | 30 | 90

export type TimelineDay = {
  date: string
  reviews: number
  recalled: number
  newCards: number
}

export type TimelineResponse = {
  days: TimelineDay[]
}

export type ForgettingBucket = {
  label: string
  fromDays: number
  toDays: number | null
  reviews: number
  recallRate: number | null
}

export type ForgettingCurveResponse = {
  buckets: ForgettingBucket[]
}
