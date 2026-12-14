import { fireEvent, render, waitFor } from '@testing-library/react-native'
import React from 'react'
import { ApiError } from '@/api/errors'
import { ENV } from '@/constants/env'
import { offlineCache } from '@/services/offline-cache'
import {
  resetGoogleSignInConfiguration,
  signInWithGoogleNative,
  signOutGoogleNative,
} from '@/services/google-auth'
import { createAuthStore, useAuthStore } from '@/stores/auth.store'
import type { MobileLoginResponse, PublicUser } from '@/types/auth'
import LoginScreen from '../../app/(auth)/login'

const mockConfigure = jest.fn()
const mockHasPlayServices = jest.fn()
const mockSignIn = jest.fn()
const mockSignOut = jest.fn()
const mockRevokeAccess = jest.fn()

jest.mock('@react-native-google-signin/google-signin', () => ({
  GoogleSignin: {
    configure: (...args: unknown[]) => mockConfigure(...args),
    hasPlayServices: (...args: unknown[]) => mockHasPlayServices(...args),
    signIn: (...args: unknown[]) => mockSignIn(...args),
    signOut: (...args: unknown[]) => mockSignOut(...args),
    revokeAccess: (...args: unknown[]) => mockRevokeAccess(...args),
  },
  statusCodes: {
    SIGN_IN_CANCELLED: 'SIGN_IN_CANCELLED',
    IN_PROGRESS: 'IN_PROGRESS',
    PLAY_SERVICES_NOT_AVAILABLE: 'PLAY_SERVICES_NOT_AVAILABLE',
  },
  isSuccessResponse: (res: { type?: string }) => res?.type === 'success',
  isCancelledResponse: (res: { type?: string }) => res?.type === 'cancelled',
  isErrorWithCode: (err: unknown): err is { code: string } =>
    typeof err === 'object' && err !== null && 'code' in err,
}))

jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: 'View',
  SafeAreaProvider: 'View',
}))

jest.mock('expo-router', () => ({
  useRouter: () => ({ replace: jest.fn() }),
  Link: 'Text',
}))

const mockGoogleUser: PublicUser = {
  id: '00000000-0000-0000-0000-000000000099',
  email: 'google.user@example.com',
  name: 'Google Learner',
  timezone: 'Asia/Ho_Chi_Minh',
  level: null,
  dailyNewLimit: 20,
  role: 'user',
  isPremium: false,
  premiumUntil: null,
  trialSecondsLeft: 600,
  needsOnboarding: true,
  hasPassword: false,
  googleLinked: true,
}

const mockAuthResponse: MobileLoginResponse = {
  user: mockGoogleUser,
  accessToken: 'google-access-token',
  refreshToken: 'google-refresh-token',
  tokenType: 'Bearer',
  expiresIn: 900,
}

function createMemoryStorage() {
  return {
    getAccessToken: jest.fn<Promise<string | null>, []>(async () => null),
    getRefreshToken: jest.fn<Promise<string | null>, []>(async () => null),
    saveTokens: jest.fn(async () => undefined),
    updateTokens: jest.fn(async () => undefined),
    clearTokens: jest.fn(async () => undefined),
  }
}

describe('CP21 Phase 2 — Android Native Google Sign-In', () => {
  const originalWebClientId = ENV.googleWebClientId

  beforeEach(() => {
    jest.restoreAllMocks()
    mockConfigure.mockReset()
    mockHasPlayServices.mockReset().mockResolvedValue(true)
    mockSignIn.mockReset()
    mockSignOut.mockReset().mockResolvedValue(null)
    mockRevokeAccess.mockReset().mockResolvedValue(null)
    resetGoogleSignInConfiguration()
    ENV.googleWebClientId = 'test-web-client-id.apps.googleusercontent.com'
    useAuthStore.setState({
      user: null,
      isAuthenticated: false,
      sessionStatus: 'unauthenticated',
      isLoading: false,
      isInitialized: true,
    })
  })

  afterAll(() => {
    ENV.googleWebClientId = originalWebClientId
  })

  it('signs in with Google successfully, saves tokens to SecureStore, and updates AuthStore', async () => {
    const storage = createMemoryStorage()
    const api = {
      login: jest.fn(),
      googleLogin: jest.fn(async () => mockAuthResponse),
      refresh: jest.fn(),
      logout: jest.fn(),
      getMe: jest.fn(),
    }
    const saveCacheSpy = jest.spyOn(offlineCache, 'saveLastActiveUser').mockResolvedValue()
    const store = createAuthStore({ api, storage })

    mockSignIn.mockResolvedValue({
      type: 'success',
      data: { idToken: 'valid-google-id-token' },
    })

    const nativeResult = await signInWithGoogleNative(ENV.googleWebClientId)
    expect(nativeResult).toEqual({ status: 'success', idToken: 'valid-google-id-token' })
    expect(mockConfigure).toHaveBeenCalledWith({
      webClientId: 'test-web-client-id.apps.googleusercontent.com',
    })

    if (nativeResult.status === 'success') {
      await store.getState().loginWithGoogle(nativeResult.idToken, 'Asia/Ho_Chi_Minh')
    }

    expect(api.googleLogin).toHaveBeenCalledWith({
      idToken: 'valid-google-id-token',
      timezone: 'Asia/Ho_Chi_Minh',
    })
    expect(storage.saveTokens).toHaveBeenCalledWith({
      accessToken: 'google-access-token',
      refreshToken: 'google-refresh-token',
    })
    expect(saveCacheSpy).toHaveBeenCalledWith(mockGoogleUser)
    expect(store.getState().isAuthenticated).toBe(true)
    expect(store.getState().user?.email).toBe('google.user@example.com')
  })

  it('does not show an error banner or call backend when user cancels Google Sign-In', async () => {
    mockSignIn.mockResolvedValue({ type: 'cancelled', data: null })
    const loginWithGoogleSpy = jest.fn()
    useAuthStore.setState({ loginWithGoogle: loginWithGoogleSpy })

    const { getByTestId, queryByTestId } = await render(React.createElement(LoginScreen))
    await fireEvent.press(getByTestId('login-google-button'))

    await waitFor(() => {
      expect(mockSignIn).toHaveBeenCalledTimes(1)
    })
    expect(loginWithGoogleSpy).not.toHaveBeenCalled()
    expect(queryByTestId('login-error-banner')).toBeNull()

    // Also handles SIGN_IN_CANCELLED thrown as error with code
    mockSignIn.mockRejectedValueOnce({ code: 'SIGN_IN_CANCELLED' })
    await fireEvent.press(getByTestId('login-google-button'))
    await waitFor(() => {
      expect(mockSignIn).toHaveBeenCalledTimes(2)
    })
    expect(queryByTestId('login-error-banner')).toBeNull()
  })

  it('shows error when Google SDK fails (DEVELOPER_ERROR) and does not save tokens', async () => {
    mockSignIn.mockRejectedValue({ code: '10' })
    const { getByTestId, getByText } = await render(React.createElement(LoginScreen))

    await fireEvent.press(getByTestId('login-google-button'))

    await waitFor(() => {
      expect(getByTestId('login-error-banner')).toBeTruthy()
    })
    expect(getByText(/Cấu hình Google Sign-In chưa khớp/)).toBeTruthy()
  })

  it('shows error when Google Play Services is not available', async () => {
    mockHasPlayServices.mockRejectedValue({ code: 'PLAY_SERVICES_NOT_AVAILABLE' })
    const { getByTestId, getByText } = await render(React.createElement(LoginScreen))

    await fireEvent.press(getByTestId('login-google-button'))

    await waitFor(() => {
      expect(getByTestId('login-error-banner')).toBeTruthy()
    })
    expect(getByText(/Google Play Services/)).toBeTruthy()
  })

  it('does not call GoogleSignin.configure with empty string when Web Client ID is missing', async () => {
    ENV.googleWebClientId = ''
    const { getByTestId, getByText } = await render(React.createElement(LoginScreen))

    await fireEvent.press(getByTestId('login-google-button'))

    await waitFor(() => {
      expect(getByTestId('login-error-banner')).toBeTruthy()
    })
    expect(mockConfigure).not.toHaveBeenCalled()
    expect(getByText('Đăng nhập Google hiện chưa khả dụng.')).toBeTruthy()
  })

  it.each([
    ['invalid_google_token', 'Mã xác thực Google không hợp lệ hoặc đã hết hạn.'],
    ['account_locked', 'Tài khoản đã bị khóa bởi quản trị viên.'],
    ['network_error', 'Không thể kết nối tới máy chủ. Vui lòng kiểm tra mạng.'],
  ] as const)(
    'handles backend rejection (%s) without saving tokens',
    async (code, expectedMsg) => {
      const storage = createMemoryStorage()
      const api = {
        login: jest.fn(),
        googleLogin: jest.fn().mockRejectedValueOnce(
          new ApiError({ status: 401, code, message: 'Backend error' }),
        ),
        refresh: jest.fn(),
        logout: jest.fn(),
        getMe: jest.fn(),
      }
      const store = createAuthStore({ api, storage })

      mockSignIn.mockResolvedValueOnce({ type: 'success', data: { idToken: 'tok' } })
      useAuthStore.setState({
        loginWithGoogle: (idToken: string, timezone?: string) =>
          store.getState().loginWithGoogle(idToken, timezone),
      })

      const { getByTestId, getByText } = await render(React.createElement(LoginScreen))
      await fireEvent.press(getByTestId('login-google-button'))

      await waitFor(() => {
        expect(getByText(expectedMsg)).toBeTruthy()
      })

      expect(storage.saveTokens).not.toHaveBeenCalled()
      expect(store.getState().isAuthenticated).toBe(false)
    },
  )

  it('keeps email/password login working without regression', async () => {
    const storage = createMemoryStorage()
    const api = {
      login: jest.fn(async () => mockAuthResponse),
      googleLogin: jest.fn(),
      refresh: jest.fn(),
      logout: jest.fn(),
      getMe: jest.fn(),
    }
    const store = createAuthStore({ api, storage })

    await store.getState().login('learner@example.com', 'password123')
    expect(api.login).toHaveBeenCalledWith({
      email: 'learner@example.com',
      password: 'password123',
    })
    expect(storage.saveTokens).toHaveBeenCalledTimes(1)
    expect(store.getState().isAuthenticated).toBe(true)
  })

  it('calls GoogleSignin.signOut() without revokeAccess() on signOutGoogleNative', async () => {
    await signOutGoogleNative(ENV.googleWebClientId)

    expect(mockConfigure).toHaveBeenCalledWith({
      webClientId: 'test-web-client-id.apps.googleusercontent.com',
    })
    expect(mockSignOut).toHaveBeenCalledTimes(1)
    expect(mockRevokeAccess).not.toHaveBeenCalled()
  })

  it('safely ignores empty webClientId or signOut errors during logout cleanup', async () => {
    await expect(signOutGoogleNative('')).resolves.toBeUndefined()
    expect(mockConfigure).not.toHaveBeenCalled()
    expect(mockSignOut).not.toHaveBeenCalled()

    mockSignOut.mockRejectedValueOnce(new Error('Not signed in'))
    await expect(signOutGoogleNative(ENV.googleWebClientId)).resolves.toBeUndefined()
    expect(mockRevokeAccess).not.toHaveBeenCalled()
  })

  it('runs API logout before Google signOut and token clearing, without breaking email/password logout', async () => {
    const storage = createMemoryStorage()
    storage.getRefreshToken.mockResolvedValue('refresh-tok')
    const callOrder: string[] = []
    const api = {
      login: jest.fn(),
      googleLogin: jest.fn(),
      refresh: jest.fn(),
      logout: jest.fn(async () => {
        callOrder.push('api.logout')
      }),
      getMe: jest.fn(),
    }
    storage.clearTokens.mockImplementation(async () => {
      callOrder.push('storage.clearTokens')
    })

    const store = createAuthStore({
      api,
      storage,
      onLogout: async () => {
        callOrder.push('google.signOut')
        await signOutGoogleNative(ENV.googleWebClientId)
      },
    })

    await store.getState().logout()

    expect(callOrder).toEqual(['api.logout', 'google.signOut', 'storage.clearTokens'])
    expect(mockSignOut).toHaveBeenCalledTimes(1)
    expect(mockRevokeAccess).not.toHaveBeenCalled()
    expect(store.getState().isAuthenticated).toBe(false)
    expect(store.getState().user).toBeNull()
  })
})
