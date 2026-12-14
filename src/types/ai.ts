import type { CefrLevel } from './auth'

export type AiQuota = {
  limit: number
  used: number
  remaining: number
}

export type AiCard = {
  word: string
  meaning: string
  ipa: string
  partOfSpeech: string
  example: string
}

export type AiAutofillRequest = {
  word: string
  language?: string
}

export type AiAutofillResponse = {
  card: Partial<AiCard>
  cached: boolean
  quota: AiQuota
}

export type AiTextToDeckRequest = {
  text: string
  level?: CefrLevel
}

export type AiTextToDeckResponse = {
  title: string
  cards: AiCard[]
  cached: boolean
  quota: AiQuota
}
