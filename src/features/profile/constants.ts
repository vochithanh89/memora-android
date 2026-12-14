import { ApiError } from '@/api/errors'
import { formatTrialCountdown } from '@/hooks/useTrialCountdown'
import type { CefrLevel, PublicUser } from '@/types/auth'
import type { AgeGroup } from '@/types/library'
import type { DailyMinutesOption, LearningGoal, LearningInterest } from '@/types/onboarding'
import type { BillingPlanResponse } from '@/types/profile'

export const CEFR_LEVELS: CefrLevel[] = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2']
export const DAILY_MINUTES_OPTIONS: DailyMinutesOption[] = [5, 10, 20, 30]
export const DAILY_NEW_LIMIT_MIN = 1
export const DAILY_NEW_LIMIT_MAX = 200

export function validateDailyNewLimit(
  raw: string,
): { valid: true; value: number } | { valid: false; error: string } {
  const trimmed = raw.trim()
  if (!trimmed) {
    return { valid: false, error: 'Vui lòng nhập số thẻ mới mỗi ngày (1–200).' }
  }
  if (!/^\d+$/.test(trimmed)) {
    return { valid: false, error: 'Số thẻ mới mỗi ngày phải là số nguyên từ 1 đến 200.' }
  }
  const parsed = Number(trimmed)
  if (!Number.isInteger(parsed) || parsed < DAILY_NEW_LIMIT_MIN || parsed > DAILY_NEW_LIMIT_MAX) {
    return { valid: false, error: 'Số thẻ mới mỗi ngày phải từ 1 đến 200.' }
  }
  return { valid: true, value: parsed }
}

export type DailyMinutesOptionMeta = {
  minutes: DailyMinutesOption
  title: string
  subtitle: string
  cardsHint: string
  recommended?: boolean
}

export const DAILY_MINUTES_CARDS: DailyMinutesOptionMeta[] = [
  {
    minutes: 5,
    title: '5 phút/ngày',
    subtitle: 'Học nhẹ nhàng, phù hợp khi mới bắt đầu.',
    cardsHint: 'Khoảng 5 thẻ mới mỗi ngày.',
  },
  {
    minutes: 10,
    title: '10 phút/ngày',
    subtitle: 'Duy trì thói quen học tập hằng ngày.',
    cardsHint: 'Khoảng 10 thẻ mới mỗi ngày.',
  },
  {
    minutes: 20,
    title: '20 phút/ngày',
    subtitle: 'Cân bằng giữa thời gian học và ghi nhớ.',
    cardsHint: 'Khoảng 20 thẻ mới mỗi ngày.',
    recommended: true,
  },
  {
    minutes: 30,
    title: '30 phút/ngày',
    subtitle: 'Dành cho người có nhiều thời gian và muốn học tích cực hơn.',
    cardsHint: 'Khoảng 30 thẻ mới mỗi ngày.',
  },
]

export const LEARNING_GOAL_OPTIONS: { value: LearningGoal; label: string }[] = [
  { value: 'communication', label: 'Giao tiếp' },
  { value: 'work', label: 'Công việc' },
  { value: 'exam', label: 'Thi chứng chỉ' },
  { value: 'study', label: 'Học tập' },
  { value: 'travel', label: 'Du lịch' },
  { value: 'entertainment', label: 'Giải trí' },
]

export const LEARNING_INTEREST_OPTIONS: { value: LearningInterest; label: string }[] = [
  { value: 'daily_life', label: 'Đời sống' },
  { value: 'relationships', label: 'Mối quan hệ' },
  { value: 'work_business', label: 'Kinh doanh' },
  { value: 'science_tech', label: 'Công nghệ' },
  { value: 'travel', label: 'Du lịch' },
  { value: 'education', label: 'Giáo dục' },
  { value: 'food', label: 'Ẩm thực' },
  { value: 'health', label: 'Sức khỏe' },
  { value: 'nature', label: 'Thiên nhiên' },
  { value: 'culture_entertainment', label: 'Văn hóa' },
  { value: 'society_environment', label: 'Xã hội & Môi trường' },
  { value: 'idioms', label: 'Thành ngữ' },
]

export const AGE_GROUP_OPTIONS: { value: AgeGroup; label: string }[] = [
  { value: 'kids', label: 'Trẻ em' },
  { value: 'teens', label: 'Thiếu niên' },
  { value: 'adults', label: 'Người lớn' },
]

const GOAL_LABEL_MAP = new Map<string, string>(
  LEARNING_GOAL_OPTIONS.map((item) => [item.value, item.label]),
)
const INTEREST_LABEL_MAP = new Map<string, string>(
  LEARNING_INTEREST_OPTIONS.map((item) => [item.value, item.label]),
)
const AGE_GROUP_LABEL_MAP = new Map<string, string>(
  AGE_GROUP_OPTIONS.map((item) => [item.value, item.label]),
)

export function formatGoalLabels(goals: string[]): string {
  if (goals.length === 0) return 'Chưa thiết lập'
  return goals.map((g) => GOAL_LABEL_MAP.get(g) ?? g).join(', ')
}

export function formatInterestLabels(interests: string[]): string {
  if (interests.length === 0) return 'Chưa thiết lập'
  return interests.map((i) => INTEREST_LABEL_MAP.get(i) ?? i).join(', ')
}

export function formatAgeGroupLabel(ageGroup: string | null): string {
  if (!ageGroup) return 'Chưa thiết lập'
  return AGE_GROUP_LABEL_MAP.get(ageGroup) ?? ageGroup
}

export function formatVietnameseDate(iso: string | null | undefined): string | null {
  if (!iso) return null
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return null
  return date.toLocaleDateString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  })
}

export function formatVndPrice(amount: number): string {
  return `${amount.toLocaleString('vi-VN')} đ`
}

export type PremiumStatusKind = 'premium_active' | 'premium_expired' | 'trial' | 'free'

export type PremiumSummary = {
  kind: PremiumStatusKind
  badgeLabel: string
  badgeVariant: 'primary' | 'success' | 'warning' | 'neutral'
  headline: string
  detail: string
}

export function resolvePremiumSummary(
  user: PublicUser | null,
  plan: BillingPlanResponse | null,
  countdownSecondsLeft?: number,
): PremiumSummary {
  const isPremium = plan ? plan.isPremium : (user?.isPremium ?? false)
  const premiumUntil = plan ? plan.premiumUntil : (user?.premiumUntil ?? null)
  const trialSecondsLeft =
    countdownSecondsLeft !== undefined
      ? countdownSecondsLeft
      : plan
        ? plan.trialSecondsLeft
        : (user?.trialSecondsLeft ?? 0)
  const formattedUntil = formatVietnameseDate(premiumUntil)

  if (isPremium) {
    return {
      kind: 'premium_active',
      badgeLabel: 'Premium',
      badgeVariant: 'success',
      headline: 'Gói Premium đang hoạt động',
      detail: formattedUntil
        ? `Hiệu lực đến ngày ${formattedUntil}.`
        : 'Tài khoản đang có quyền truy cập Premium.',
    }
  }

  if (premiumUntil) {
    return {
      kind: 'premium_expired',
      badgeLabel: 'Hết hạn Premium',
      badgeVariant: 'warning',
      headline: 'Gói Premium đã hết hạn',
      detail: formattedUntil
        ? `Đã hết hạn vào ngày ${formattedUntil}.`
        : 'Gói Premium trước đó đã hết hạn.',
    }
  }

  if (trialSecondsLeft > 0) {
    return {
      kind: 'trial',
      badgeLabel: 'Dùng thử',
      badgeVariant: 'primary',
      headline: 'Đang trong thời gian dùng thử Premium',
      detail: `Còn ${formatTrialCountdown(trialSecondsLeft)} sử dụng tính năng Premium.`,
    }
  }

  return {
    kind: 'free',
    badgeLabel: 'Miễn phí',
    badgeVariant: 'neutral',
    headline: 'Gói Miễn phí',
    detail: plan
      ? `Tạo tối đa ${plan.freeDeckLimit} bộ từ; học và ôn tập flashcard không giới hạn.`
      : 'Học và ôn tập flashcard không giới hạn.',
  }
}

export const COMMON_TIMEZONES: string[] = [
  'Asia/Ho_Chi_Minh',
  'Asia/Bangkok',
  'Asia/Singapore',
  'Asia/Tokyo',
  'Asia/Seoul',
  'Asia/Shanghai',
  'Asia/Kolkata',
  'Europe/London',
  'Europe/Paris',
  'Europe/Berlin',
  'America/New_York',
  'America/Chicago',
  'America/Los_Angeles',
  'Australia/Sydney',
  'UTC',
]

export function isValidIanaTimezone(tz: string): boolean {
  const trimmed = tz.trim()
  if (!trimmed) return false
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: trimmed })
    return true
  } catch {
    return false
  }
}

export function getDeviceTimezone(): string {
  try {
    const resolved = Intl.DateTimeFormat().resolvedOptions().timeZone
    if (resolved && isValidIanaTimezone(resolved)) {
      return resolved
    }
  } catch {
    // Fallback below
  }
  return 'Asia/Ho_Chi_Minh'
}

export function getAvailableTimezones(extra?: string | null): string[] {
  const set = new Set<string>()
  const deviceTz = getDeviceTimezone()
  set.add(deviceTz)
  if (extra && isValidIanaTimezone(extra)) {
    set.add(extra.trim())
  }
  try {
    const intlWithSupported = Intl as unknown as {
      supportedValuesOf?: (key: string) => string[]
    }
    if (typeof intlWithSupported.supportedValuesOf === 'function') {
      for (const tz of intlWithSupported.supportedValuesOf('timeZone')) {
        set.add(tz)
      }
      return Array.from(set)
    }
  } catch {
    // Fallback to curated list on Hermes / older runtimes
  }
  for (const tz of COMMON_TIMEZONES) {
    set.add(tz)
  }
  return Array.from(set)
}

export function validateDisplayName(
  raw: string,
): { valid: true; value: string } | { valid: false; error: string } {
  const trimmed = raw.trim()
  if (!trimmed) {
    return { valid: false, error: 'Vui lòng nhập tên hiển thị.' }
  }
  if (trimmed.length > 100) {
    return { valid: false, error: 'Tên hiển thị tối đa 100 ký tự.' }
  }
  return { valid: true, value: trimmed }
}

export type ChangePasswordValidationErrors = {
  currentPassword?: string
  newPassword?: string
  confirmPassword?: string
}

export function validateChangePasswordForm(input: {
  hasPassword: boolean
  currentPassword: string
  newPassword: string
  confirmPassword: string
}): { valid: true } | { valid: false; errors: ChangePasswordValidationErrors } {
  const errors: ChangePasswordValidationErrors = {}

  if (input.hasPassword && !input.currentPassword) {
    errors.currentPassword = 'Vui lòng nhập mật khẩu hiện tại.'
  }

  if (input.newPassword.length < 8) {
    errors.newPassword = 'Mật khẩu mới phải có ít nhất 8 ký tự.'
  } else if (input.newPassword.length > 128) {
    errors.newPassword = 'Mật khẩu mới tối đa 128 ký tự.'
  }

  if (!input.confirmPassword) {
    errors.confirmPassword = 'Vui lòng xác nhận mật khẩu mới.'
  } else if (input.confirmPassword !== input.newPassword) {
    errors.confirmPassword = 'Mật khẩu xác nhận không khớp.'
  }

  if (Object.keys(errors).length > 0) {
    return { valid: false, errors }
  }
  return { valid: true }
}

export function mapChangePasswordError(err: unknown): string {
  if (err instanceof ApiError) {
    if (err.status === 400 && err.code === 'invalid_current_password') {
      return 'Mật khẩu hiện tại không đúng.'
    }
    if (err.status === 401) {
      return 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.'
    }
    if (err.status === 404) {
      return 'Không tìm thấy tài khoản.'
    }
    if (err.isTimeout || err.isNetworkError) {
      return 'Đổi mật khẩu cần kết nối Internet ổn định. Vui lòng thử lại.'
    }
    if (err.message) {
      return err.message
    }
  }
  return 'Không thể đổi mật khẩu. Vui lòng thử lại.'
}

export function resolvePaymentStatusMeta(status: string): {
  label: string
  variant: 'success' | 'destructive' | 'warning' | 'neutral'
} {
  switch (status) {
    case 'paid':
      return { label: 'Thành công', variant: 'success' }
    case 'failed':
      return { label: 'Thất bại', variant: 'destructive' }
    case 'pending':
      return { label: 'Đang xử lý', variant: 'warning' }
    default:
      return { label: status, variant: 'neutral' }
  }
}
