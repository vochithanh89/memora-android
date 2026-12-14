import type { CefrLevel } from './auth'

export type PlacementQuestion = {
  id: string
  word: string
  ipa: string | null
  level: CefrLevel
  options: string[]
}

export type PlacementTestResponse = {
  questions: PlacementQuestion[]
  perLevel: number
  passMark: number
}

export type PlacementAnswerInput = {
  id: string
  answer: string | null
}

export type PlacementLevelScore = {
  level: CefrLevel
  correct: number
  total: number
}

export type PlacementResultResponse = {
  level: CefrLevel
  correct: number
  total: number
  byLevel: PlacementLevelScore[]
}
