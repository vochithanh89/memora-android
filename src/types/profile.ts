import type { CefrLevel } from './auth'

export type UpdateMeInput = {
  name?: string
  timezone?: string
  level?: CefrLevel | null
  dailyNewLimit?: number
}

export type ChangePasswordInput = {
  currentPassword?: string
  newPassword: string
  refreshToken?: string
}

export type BillingPaymentItem = {
  id: string
  txnRef: string
  amount: number
  months: number
  days: number
  status: string
  responseCode: string | null
  bankCode: string | null
  createdAt: string
  paidAt: string | null
}

export type BillingPlanResponse = {
  isPremium: boolean
  premiumUntil: string | null
  trialSecondsLeft: number
  price: number
  currency: string
  days: number
  trialSeconds: number
  freeDeckLimit: number
  paymentEnabled: boolean
  sandbox: boolean
  payments: BillingPaymentItem[]
}

export type BillingCheckoutInput = {
  platform?: 'web' | 'mobile'
}

export type BillingCheckoutResponse = {
  paymentUrl: string
  txnRef: string
}

export type TrialAccessResponse = {
  isPremium: boolean
  premiumUntil: string | null
  trialSecondsLeft: number
}

export type VnpayReturnResponse = {
  payment: BillingPaymentItem
  access: TrialAccessResponse
}

export type PaymentStatusResponse = VnpayReturnResponse
