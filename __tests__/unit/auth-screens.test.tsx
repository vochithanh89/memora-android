import { fireEvent, render, waitFor } from '@testing-library/react-native'
import * as nativewind from 'nativewind'
import React from 'react'
import { authApi } from '@/api/auth.api'
import { ApiError } from '@/api/errors'
import { tokenStorage } from '@/services/token-storage'
import { useAuthStore } from '@/stores/auth.store'
import LoginScreen from '../../app/(auth)/login'
import RegisterScreen from '../../app/(auth)/register'

const mockReplace = jest.fn()

jest.mock('@react-native-google-signin/google-signin', () => ({
  GoogleSignin: {
    configure: jest.fn(),
    hasPlayServices: jest.fn(async () => true),
    signIn: jest.fn(),
  },
  statusCodes: {
    SIGN_IN_CANCELLED: 'SIGN_IN_CANCELLED',
    IN_PROGRESS: 'IN_PROGRESS',
    PLAY_SERVICES_NOT_AVAILABLE: 'PLAY_SERVICES_NOT_AVAILABLE',
  },
  isSuccessResponse: jest.fn(() => false),
  isCancelledResponse: jest.fn(() => false),
  isErrorWithCode: jest.fn(() => false),
}))

jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: 'View',
  SafeAreaProvider: 'View',
}))

jest.mock('expo-router', () => ({
  useRouter: () => ({ replace: mockReplace }),
  Link: 'Text',
}))

describe('LoginScreen & RegisterScreen', () => {
  beforeEach(() => {
    jest.restoreAllMocks()
    mockReplace.mockClear()
    useAuthStore.setState({
      user: null,
      isAuthenticated: false,
      isLoading: false,
      isInitialized: true,
    })
  })

  it('renders LoginScreen with Register link and toggles password visibility', async () => {
    const { getByTestId } = await render(React.createElement(LoginScreen))

    expect(getByTestId('login-register-link').props.href).toBe('/(auth)/register')
    expect(getByTestId('login-password-input').props.secureTextEntry).toBe(true)

    await fireEvent.press(getByTestId('login-toggle-password'))
    expect(getByTestId('login-password-input').props.secureTextEntry).toBe(false)
  })

  it('submits LoginScreen, prevents double submit, and shows backend error on failure', async () => {
    let rejectLogin!: (err: Error) => void
    const loginSpy = jest.fn(
      () =>
        new Promise<void>((_resolve, reject) => {
          rejectLogin = reject
        }),
    )
    useAuthStore.setState({ login: loginSpy })

    const { getByTestId } = await render(React.createElement(LoginScreen))
    await fireEvent.changeText(getByTestId('login-email-input'), 'learner@example.com')
    await fireEvent.changeText(getByTestId('login-password-input'), 'password123')

    await fireEvent.press(getByTestId('login-submit-button'))
    await fireEvent.press(getByTestId('login-submit-button'))

    expect(loginSpy).toHaveBeenCalledTimes(1)

    rejectLogin(
      new ApiError({
        status: 403,
        code: 'email_not_verified',
        message: 'Please verify your email',
      }),
    )

    await waitFor(() => {
      expect(getByTestId('login-error-banner')).toBeTruthy()
      expect(getByTestId('login-resend-verification')).toBeTruthy()
    })
  })

  it('does not render API URL or backend health check button on LoginScreen', async () => {
    const { queryByTestId, queryByText } = await render(React.createElement(LoginScreen))

    expect(queryByTestId('login-health-button')).toBeNull()
    expect(queryByText(/API:/)).toBeNull()
    expect(queryByText(/Kiểm tra kết nối Backend/)).toBeNull()
  })

  it('validates RegisterScreen fields and prevents double submit', async () => {
    const { getByTestId } = await render(React.createElement(RegisterScreen))

    expect(getByTestId('register-login-link').props.href).toBe('/(auth)/login')

    await fireEvent.changeText(getByTestId('register-name-input'), 'An')
    await fireEvent.changeText(getByTestId('register-email-input'), 'an@example.com')
    await fireEvent.changeText(getByTestId('register-password-input'), 'short')
    await fireEvent.changeText(getByTestId('register-confirm-password-input'), 'different')

    await fireEvent.press(getByTestId('register-submit-button'))

    await waitFor(() => {
      expect(getByTestId('register-password-error')).toBeTruthy()
      expect(getByTestId('register-confirm-password-error')).toBeTruthy()
    })
  })

  it('displays email_taken error from Backend on RegisterScreen', async () => {
    jest.spyOn(authApi, 'register').mockRejectedValueOnce(
      new ApiError({
        status: 409,
        code: 'email_taken',
        message: 'Email is already registered',
      }),
    )

    const { getByTestId } = await render(React.createElement(RegisterScreen))
    await fireEvent.changeText(getByTestId('register-name-input'), 'An')
    await fireEvent.changeText(getByTestId('register-email-input'), 'existing@example.com')
    await fireEvent.changeText(getByTestId('register-password-input'), 'password123')
    await fireEvent.changeText(getByTestId('register-confirm-password-input'), 'password123')

    await fireEvent.press(getByTestId('register-submit-button'))

    await waitFor(() => {
      expect(getByTestId('register-error-banner')).toBeTruthy()
    })
  })

  it('completes registration without saving tokens and navigates back to login', async () => {
    const saveTokensSpy = jest.spyOn(tokenStorage, 'saveTokens')
    let resolveRegister!: (val: { user: never }) => void
    const registerSpy = jest.spyOn(authApi, 'register').mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveRegister = resolve as never
        }),
    )

    const { getByTestId } = await render(React.createElement(RegisterScreen))
    await fireEvent.changeText(getByTestId('register-name-input'), 'An')
    await fireEvent.changeText(getByTestId('register-email-input'), 'newuser@example.com')
    await fireEvent.changeText(getByTestId('register-password-input'), 'password123')
    await fireEvent.changeText(getByTestId('register-confirm-password-input'), 'password123')

    await fireEvent.press(getByTestId('register-submit-button'))
    await fireEvent.press(getByTestId('register-submit-button'))
    expect(registerSpy).toHaveBeenCalledTimes(1)

    resolveRegister({
      user: { id: 'u1', email: 'newuser@example.com', name: 'An' } as never,
    })

    await waitFor(() => {
      expect(registerSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          email: 'newuser@example.com',
          platform: 'mobile',
        }),
      )
      expect(getByTestId('register-success-title')).toBeTruthy()
    })
    expect(saveTokensSpy).not.toHaveBeenCalled()

    await fireEvent.press(getByTestId('register-go-login-button'))
    expect(mockReplace).toHaveBeenCalledWith('/(auth)/login')
  })

  it.each(['light', 'dark'] as const)(
    'renders Login footer links with semantic tokens in %s mode',
    async (scheme) => {
      jest.spyOn(nativewind, 'useColorScheme').mockReturnValue({
        colorScheme: scheme,
        setColorScheme: jest.fn(),
        toggleColorScheme: jest.fn(),
      })

      const loginView = await render(React.createElement(LoginScreen))
      expect(loginView.getByText('Chưa có tài khoản?').props.className).toContain('text-muted')
      const registerLink = loginView.getByTestId('login-register-link')
      expect(registerLink.props.asChild).toBe(true)
      expect(registerLink.props.href).toBe('/(auth)/register')
      expect(loginView.getByText('Đăng ký ngay').props.className).toContain('text-primary')
      expect(loginView.getByText('Quên mật khẩu?').props.className).toContain('text-primary')
      await loginView.unmount()
    },
  )

  it.each(['light', 'dark'] as const)(
    'renders Register footer links with semantic tokens in %s mode',
    async (scheme) => {
      jest.spyOn(nativewind, 'useColorScheme').mockReturnValue({
        colorScheme: scheme,
        setColorScheme: jest.fn(),
        toggleColorScheme: jest.fn(),
      })

      const registerView = await render(React.createElement(RegisterScreen))
      expect(registerView.getByText('Đã có tài khoản?').props.className).toContain('text-muted')
      const loginLink = registerView.getByTestId('register-login-link')
      expect(loginLink.props.asChild).toBe(true)
      expect(loginLink.props.href).toBe('/(auth)/login')
      expect(registerView.getByText('Đăng nhập').props.className).toContain('text-primary')
      await registerView.unmount()
    },
  )
})
