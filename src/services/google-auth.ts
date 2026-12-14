import {
  GoogleSignin,
  isCancelledResponse,
  isErrorWithCode,
  isSuccessResponse,
  statusCodes,
} from '@react-native-google-signin/google-signin'
import { ENV } from '@/constants/env'

export type GoogleSignInErrorCode =
  | 'google_unavailable'
  | 'in_progress'
  | 'play_services_unavailable'
  | 'developer_error'
  | 'google_failed'

export class GoogleSignInError extends Error {
  constructor(
    public readonly code: GoogleSignInErrorCode,
    message: string,
  ) {
    super(message)
    this.name = 'GoogleSignInError'
  }
}

export type NativeGoogleSignInResult =
  | { status: 'success'; idToken: string }
  | { status: 'cancelled' }

let configuredWebClientId: string | null = null

export function resetGoogleSignInConfiguration() {
  configuredWebClientId = null
}

function ensureGoogleConfigured(webClientId: string): string {
  const trimmedClientId = webClientId.trim()
  if (!trimmedClientId) {
    throw new GoogleSignInError('google_unavailable', 'Đăng nhập Google chưa được cấu hình.')
  }

  if (configuredWebClientId !== trimmedClientId) {
    GoogleSignin.configure({ webClientId: trimmedClientId })
    configuredWebClientId = trimmedClientId
  }

  return trimmedClientId
}

/**
 * Triggers native Google Sign-In on Android and returns a Google ID token
 * to be verified by POST /v1/auth/mobile/google.
 */
export async function signInWithGoogleNative(
  webClientId: string = ENV.googleWebClientId,
): Promise<NativeGoogleSignInResult> {
  ensureGoogleConfigured(webClientId)

  try {
    await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true })
    const response = await GoogleSignin.signIn()

    if (isCancelledResponse(response)) {
      return { status: 'cancelled' }
    }

    if (!isSuccessResponse(response) || !response.data.idToken) {
      throw new GoogleSignInError('google_failed', 'Không nhận được mã xác thực từ Google.')
    }

    return { status: 'success', idToken: response.data.idToken }
  } catch (err) {
    if (err instanceof GoogleSignInError) {
      throw err
    }

    if (isErrorWithCode(err)) {
      const code = String(err.code)
      if (code === String(statusCodes.SIGN_IN_CANCELLED)) {
        return { status: 'cancelled' }
      }
      if (code === String(statusCodes.IN_PROGRESS)) {
        throw new GoogleSignInError('in_progress', 'Đang xử lý đăng nhập Google. Vui lòng chờ.')
      }
      if (code === String(statusCodes.PLAY_SERVICES_NOT_AVAILABLE)) {
        throw new GoogleSignInError(
          'play_services_unavailable',
          'Thiết bị chưa có hoặc cần cập nhật Google Play Services.',
        )
      }
      if (code === '10' || code.toUpperCase().includes('DEVELOPER_ERROR')) {
        throw new GoogleSignInError(
          'developer_error',
          'Cấu hình Google Sign-In chưa khớp. Vui lòng kiểm tra lại SHA-1 và Web Client ID.',
        )
      }
    }

    throw new GoogleSignInError('google_failed', 'Đăng nhập Google thất bại. Vui lòng thử lại.')
  }
}

/**
 * Clears the cached Google Sign-In session for this app so the user can choose
 * another Google account next time, without revoking access or removing device accounts.
 */
export async function signOutGoogleNative(
  webClientId: string = ENV.googleWebClientId,
): Promise<void> {
  if (!webClientId.trim()) {
    return
  }

  try {
    ensureGoogleConfigured(webClientId)
    await GoogleSignin.signOut()
  } catch {
    // Best-effort cleanup: never block MEMORA logout for email/password users or unconfigured devices
  }
}
