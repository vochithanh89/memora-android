import type { PublicUser } from '@/types/auth'
import type {
  BillingCheckoutInput,
  BillingCheckoutResponse,
  BillingPlanResponse,
  ChangePasswordInput,
  PaymentStatusResponse,
  TrialAccessResponse,
  UpdateMeInput,
  VnpayReturnResponse,
} from '@/types/profile'
import { apiClient, type ApiClient } from './client'

export function createProfileApi(client: ApiClient = apiClient) {
  return {
    getMe(): Promise<{ user: PublicUser }> {
      return client.get<{ user: PublicUser }>('/v1/me')
    },

    updateMe(input: UpdateMeInput): Promise<{ user: PublicUser }> {
      return client.patch<{ user: PublicUser }>('/v1/me', input)
    },

    getBillingPlan(): Promise<BillingPlanResponse> {
      return client.get<BillingPlanResponse>('/v1/billing/plan')
    },

    createBillingCheckout(
      input: BillingCheckoutInput = { platform: 'mobile' },
    ): Promise<BillingCheckoutResponse> {
      return client.post<BillingCheckoutResponse>('/v1/billing/checkout', input)
    },

    verifyVnpayReturn(params: Record<string, string>): Promise<VnpayReturnResponse> {
      const query = new URLSearchParams(params).toString()
      return client.get<VnpayReturnResponse>(`/v1/billing/vnpay/return?${query}`)
    },

    getPaymentStatus(txnRef: string): Promise<PaymentStatusResponse> {
      return client.get<PaymentStatusResponse>(
        `/v1/billing/payments/${encodeURIComponent(txnRef)}`,
      )
    },

    async changePassword(input: ChangePasswordInput): Promise<void> {
      await client.post<void>('/v1/me/password', input)
    },

    recordTrialHeartbeat(): Promise<TrialAccessResponse> {
      return client.post<TrialAccessResponse>('/v1/me/trial/heartbeat')
    },
  }
}

export const profileApi = createProfileApi()
