import type {
  ForgotPasswordRequest,
  MobileGoogleLoginRequest,
  MobileLoginRequest,
  MobileLoginResponse,
  MobileLogoutRequest,
  MobileRefreshRequest,
  MobileRefreshResponse,
  PublicUser,
  RegisterRequest,
  RegisterResponse,
  ResendVerificationRequest,
  ResetPasswordRequest,
  VerifyEmailRequest,
  VerifyEmailResponse,
} from '@/types/auth'
import { apiClient, type ApiClient } from './client'

export function createAuthApi(client: ApiClient = apiClient) {
  return {
    login(body: MobileLoginRequest) {
      return client.post<MobileLoginResponse>('/v1/auth/mobile/login', body, { skipAuth: true })
    },

    googleLogin(body: MobileGoogleLoginRequest) {
      return client.post<MobileLoginResponse>('/v1/auth/mobile/google', body, { skipAuth: true })
    },

    register(body: RegisterRequest) {
      return client.post<RegisterResponse>('/v1/auth/register', body, { skipAuth: true })
    },

    resendVerification(body: ResendVerificationRequest) {
      return client.post<void>('/v1/auth/resend-verification', body, { skipAuth: true })
    },

    verifyEmail(body: VerifyEmailRequest) {
      return client.post<VerifyEmailResponse>('/v1/auth/verify-email', body, { skipAuth: true })
    },

    forgotPassword(body: ForgotPasswordRequest) {
      return client.post<void>('/v1/auth/forgot-password', body, { skipAuth: true })
    },

    resetPassword(body: ResetPasswordRequest) {
      return client.post<void>('/v1/auth/reset-password', body, { skipAuth: true })
    },

    refresh(body: MobileRefreshRequest) {
      return client.post<MobileRefreshResponse>('/v1/auth/mobile/refresh', body, { skipAuth: true })
    },

    logout(body: MobileLogoutRequest) {
      return client.post<void>('/v1/auth/mobile/logout', body, { skipAuth: true })
    },

    getMe() {
      return client.get<{ user: PublicUser }>('/v1/me')
    },
  }
}

export const authApi = createAuthApi()
