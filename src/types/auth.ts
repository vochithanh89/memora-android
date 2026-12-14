export type UserRole = 'user' | 'admin'

export type CefrLevel = 'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'C2'

export type PublicUser = {
  id: string
  email: string
  name: string
  timezone: string
  level: CefrLevel | null
  dailyNewLimit: number
  role: UserRole
  isPremium: boolean
  premiumUntil: string | null
  trialSecondsLeft: number
  needsOnboarding: boolean
  hasPassword: boolean
  googleLinked: boolean
}

export type TokenPair = {
  accessToken: string
  refreshToken: string
}

export type StoredToken = {
  value: string
}

export type MobileLoginRequest = {
  email: string
  password: string
}

export type MobileGoogleLoginRequest = {
  idToken: string
  timezone?: string
}

export type MobileLoginResponse = {
  user: PublicUser
  accessToken: string
  refreshToken: string
  tokenType: 'Bearer'
  expiresIn: number
}

export type MobileRefreshRequest = {
  refreshToken: string
}

export type MobileRefreshResponse = {
  accessToken: string
  refreshToken: string
  tokenType: 'Bearer'
  expiresIn: number
}

export type MobileLogoutRequest = {
  refreshToken: string
}

export type RegisterRequest = {
  email: string
  password: string
  name: string
  timezone?: string
  platform?: 'web' | 'mobile'
}

export type RegisterResponse = {
  user: PublicUser
}

export type ResendVerificationRequest = {
  email: string
  platform?: 'web' | 'mobile'
}

export type VerifyEmailRequest = {
  token: string
}

export type VerifyEmailResponse = {
  user: PublicUser
}

export type ForgotPasswordRequest = {
  email: string
  platform?: 'web' | 'mobile'
}

export type ResetPasswordRequest = {
  token: string
  password: string
}
