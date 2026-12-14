import { ApiError } from '@/api/errors'
import type { QuizDirection } from '@/types/quiz'

export type QuizErrorKind =
  | 'premium_required'
  | 'not_enough_cards'
  | 'unauthorized'
  | 'not_found'
  | 'network'
  | 'unknown'

export type MappedQuizError = {
  kind: QuizErrorKind
  message: string
}

export function isValidQuizDirection(value: string): value is QuizDirection {
  return value === 'word_to_meaning' || value === 'meaning_to_word'
}

export function validateQuizParams(
  deckId: string | undefined,
  count: number,
  direction: string,
): { valid: true; deckId: string; count: number; direction: QuizDirection } | { valid: false; message: string } {
  const cleanId = deckId?.trim() ?? ''
  if (cleanId.length === 0) {
    return { valid: false, message: 'Mã bộ từ không hợp lệ.' }
  }

  if (!Number.isInteger(count) || count < 1 || count > 50) {
    return { valid: false, message: 'Số lượng câu hỏi phải từ 1 đến 50.' }
  }

  if (!isValidQuizDirection(direction)) {
    return { valid: false, message: 'Chiều câu hỏi không hợp lệ.' }
  }

  return { valid: true, deckId: cleanId, count, direction }
}

export function getAvailableQuizCounts(cardCount: number): number[] {
  if (cardCount < 2) return []
  const counts: number[] = []
  if (cardCount >= 10) {
    counts.push(10)
    if (cardCount >= 20) counts.push(20)
    if (cardCount >= 50) counts.push(50)
  } else {
    counts.push(cardCount)
  }
  return counts
}

export function getDefaultQuizCount(cardCount: number): number {
  if (cardCount < 2) return 10
  return cardCount >= 10 ? 10 : cardCount
}

export function mapQuizError(err: unknown): MappedQuizError {
  if (err instanceof ApiError) {
    if (err.isTimeout || err.isNetworkError) {
      return {
        kind: 'network',
        message: 'Trắc nghiệm cần kết nối Internet ổn định. Vui lòng kiểm tra mạng và thử lại.',
      }
    }
    if (err.status === 402 || err.code === 'premium_required') {
      return {
        kind: 'premium_required',
        message:
          'Tính năng Trắc nghiệm yêu cầu MEMORA Premium. Thời gian dùng thử của bạn đã hết, vui lòng nâng cấp tài khoản để tiếp tục.',
      }
    }
    if (err.status === 400 && err.code === 'quiz_not_enough_cards') {
      return {
        kind: 'not_enough_cards',
        message: 'Bộ từ cần có ít nhất 2 thẻ để tạo bài trắc nghiệm.',
      }
    }
    if (err.status === 401) {
      return {
        kind: 'unauthorized',
        message: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.',
      }
    }
    if (err.status === 404) {
      return {
        kind: 'not_found',
        message: 'Không tìm thấy bộ từ hoặc bạn không có quyền truy cập.',
      }
    }
    if (err.message) {
      return { kind: 'unknown', message: err.message }
    }
  }

  return {
    kind: 'unknown',
    message: 'Không thể tải bài trắc nghiệm. Vui lòng thử lại.',
  }
}
