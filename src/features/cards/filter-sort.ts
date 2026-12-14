import type { CardItem, CardStatus } from '@/types/deck'

export type CardStatusFilter = 'all' | CardStatus
export type CardWordLevelFilter = 'all' | 'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'C2'
export type CardSortOption = 'default' | 'az' | 'za' | 'newest' | 'oldest' | 'easy' | 'hard'

export type CardFilterSortOptions = {
  query: string
  status: CardStatusFilter
  wordLevel?: CardWordLevelFilter
  sort: CardSortOption
}

function normalizeSearchText(value: string): string {
  return value.trim().replace(/\s+/g, ' ').toLowerCase()
}

function parseTimestamp(value: string | null | undefined): number | null {
  if (!value) return null
  const ms = Date.parse(value)
  return Number.isFinite(ms) ? ms : null
}

function compareDates(a: string | null | undefined, b: string | null | undefined, direction: 'asc' | 'desc'): number {
  const timeA = parseTimestamp(a)
  const timeB = parseTimestamp(b)

  if (timeA === null && timeB === null) return 0
  if (timeA === null) return 1
  if (timeB === null) return -1

  return direction === 'desc' ? timeB - timeA : timeA - timeB
}

function compareDifficulty(
  a: number | null | undefined,
  b: number | null | undefined,
  direction: 'asc' | 'desc',
): number {
  const validA = typeof a === 'number' && Number.isFinite(a) ? a : null
  const validB = typeof b === 'number' && Number.isFinite(b) ? b : null
  if (validA === null && validB === null) return 0
  if (validA === null) return 1
  if (validB === null) return -1
  return direction === 'asc' ? validA - validB : validB - validA
}

export function filterAndSortCards(
  cards: readonly CardItem[],
  options: CardFilterSortOptions,
): CardItem[] {
  const normalizedQuery = normalizeSearchText(options.query)

  // 1. Search
  let result = normalizedQuery
    ? cards.filter(
        (card) =>
          normalizeSearchText(card.word).includes(normalizedQuery) ||
          normalizeSearchText(card.meaning).includes(normalizedQuery),
      )
    : [...cards]

  // 2. Status filtering
  if (options.status !== 'all') {
    result = result.filter((card) => card.status === options.status)
  }

  // 3. Word CEFR level filtering
  if (options.wordLevel && options.wordLevel !== 'all') {
    result = result.filter((card) => card.wordLevel === options.wordLevel)
  }

  // 4. Sorting (never mutate original array)
  if (options.sort === 'default') {
    return result
  }

  const sorted = [...result]
  switch (options.sort) {
    case 'az':
      sorted.sort((a, b) => a.word.localeCompare(b.word, 'vi'))
      break
    case 'za':
      sorted.sort((a, b) => b.word.localeCompare(a.word, 'vi'))
      break
    case 'newest':
      sorted.sort((a, b) => compareDates(a.createdAt, b.createdAt, 'desc'))
      break
    case 'oldest':
      sorted.sort((a, b) => compareDates(a.createdAt, b.createdAt, 'asc'))
      break
    case 'easy':
      sorted.sort((a, b) => compareDifficulty(a.difficulty, b.difficulty, 'asc'))
      break
    case 'hard':
      sorted.sort((a, b) => compareDifficulty(a.difficulty, b.difficulty, 'desc'))
      break
  }

  return sorted
}
