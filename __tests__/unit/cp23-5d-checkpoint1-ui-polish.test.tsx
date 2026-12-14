import { act, fireEvent, render, waitFor } from '@testing-library/react-native'
import React from 'react'
import { authApi } from '@/api/auth.api'
import { AppBanner, Input, LoadingState, PickerModal } from '@/components/ui'
import { useAuthStore } from '@/stores/auth.store'
import LoginScreen from '../../app/(auth)/login'
import RegisterScreen from '../../app/(auth)/register'

const mockReplace = jest.fn()

jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: 'View',
  SafeAreaProvider: 'View',
  useSafeAreaInsets: () => ({ top: 24, bottom: 16, left: 0, right: 0 }),
}))

jest.mock('nativewind', () => ({
  vars: (v: Record<string, string>) => v,
  useColorScheme: () => ({
    colorScheme: 'light',
    toggleColorScheme: jest.fn(),
  }),
}))

jest.mock('expo-router', () => ({
  Link: ({ children }: { children: React.ReactNode }) => children,
  useRouter: () => ({ back: jest.fn(), push: jest.fn(), replace: mockReplace }),
}))

jest.mock('@/services/google-auth', () => ({
  signInWithGoogleNative: jest.fn(),
}))

function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (reason?: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

describe('CP23.5D — Checkpoint 1: Shared UI & Design System Polish', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    useAuthStore.setState({
      user: null,
      isAuthenticated: false,
      isLoading: false,
      sessionStatus: 'unverified',
      isInitialized: true,
    })
  })

  afterEach(() => {
    jest.restoreAllMocks()
  })

  describe('PickerModal', () => {
    const options = [
      { value: 'Asia/Ho_Chi_Minh', label: 'Asia/Ho_Chi_Minh', testID: 'tz-vn' },
      { value: 'America/New_York', label: 'America/New_York', testID: 'tz-ny' },
      { value: 'Europe/London', label: 'Europe/London', testID: 'tz-ldn' },
    ]

    it('renders options with selected accessibilityState, selects item, and closes modal', async () => {
      const onSelect = jest.fn()
      const onClose = jest.fn()

      const view = await render(
        <PickerModal
          visible
          title="Chọn múi giờ"
          options={options}
          selectedValue="Asia/Ho_Chi_Minh"
          onSelect={onSelect}
          onClose={onClose}
        />,
      )

      expect(view.getByTestId('picker-modal-title').props.children).toBe('Chọn múi giờ')
      expect(view.getByTestId('tz-vn').props.accessibilityState).toEqual({ selected: true })
      expect(view.getByTestId('tz-ny').props.accessibilityState).toEqual({ selected: false })

      await fireEvent.press(view.getByTestId('tz-ldn'))
      expect(onSelect).toHaveBeenCalledWith('Europe/London')
      expect(onClose).toHaveBeenCalledTimes(1)
    })

    it('filters options via search, renders empty state, and closes via close button or backdrop', async () => {
      const onSelect = jest.fn()
      const onClose = jest.fn()

      const view = await render(
        <PickerModal
          visible
          searchable
          title="Chọn múi giờ"
          options={options}
          selectedValue={null}
          searchPlaceholder="Tìm múi giờ..."
          emptyText="Không có múi giờ phù hợp"
          onSelect={onSelect}
          onClose={onClose}
        />,
      )

      await fireEvent.changeText(view.getByTestId('picker-modal-search'), 'London')
      expect(view.getByTestId('tz-ldn')).toBeTruthy()
      expect(view.queryByTestId('tz-vn')).toBeNull()

      await fireEvent.changeText(view.getByTestId('picker-modal-search'), 'zzzzz')
      expect(view.getByTestId('picker-modal-empty')).toBeTruthy()

      await fireEvent.press(view.getByTestId('picker-modal-close'))
      expect(onClose).toHaveBeenCalledTimes(1)

      await fireEvent.press(view.getByTestId('picker-modal-backdrop'))
      expect(onClose).toHaveBeenCalledTimes(2)
    })
  })

  describe('AppBanner & Accessibility primitives', () => {
    it('renders all AppBanner variants and handles dismiss and action callbacks', async () => {
      const onDismiss = jest.fn()
      const onAction = jest.fn()

      const view = await render(
        <>
          <AppBanner testID="b-info" variant="info" message="Thông tin" />
          <AppBanner testID="b-success" variant="success" message="Thành công" />
          <AppBanner
            testID="b-warning"
            variant="warning"
            message="Cảnh báo"
            dismissible
            onDismiss={onDismiss}
          />
          <AppBanner
            testID="b-error"
            variant="error"
            message="Lỗi"
            actionLabel="Thử lại"
            onAction={onAction}
          />
        </>,
      )

      expect(view.getByTestId('b-info').props.accessibilityRole).toBe('alert')
      expect(view.getByTestId('b-success').props.accessibilityRole).toBe('alert')
      await fireEvent.press(view.getByTestId('b-warning-dismiss'))
      expect(onDismiss).toHaveBeenCalledTimes(1)
      await fireEvent.press(view.getByTestId('b-error-action'))
      expect(onAction).toHaveBeenCalledTimes(1)
    })

    it('exposes accessibilityRole and accessibilityLabel on LoadingState and Input', async () => {
      const view = await render(
        <>
          <LoadingState testID="loader" variant="spinner" message="Đang tải thẻ..." />
          <Input testID="field" label="Từ vựng" />
        </>,
      )

      expect(view.getByTestId('loader').props.accessibilityRole).toBe('progressbar')
      expect(view.getByTestId('loader').props.accessibilityLabel).toBe('Đang tải thẻ...')
      expect(view.getByTestId('field').props.accessibilityLabel).toBe('Từ vựng')
    })
  })

  describe('Auth Input & Button standardization (Login & Register)', () => {
    it('preserves Login validation, password visibility toggle, loading state, and submit flow', async () => {
      const pendingLogin = deferred<void>()
      const loginSpy = jest.fn(() => pendingLogin.promise)
      useAuthStore.setState({ login: loginSpy })

      const view = await render(<LoginScreen />)

      // Empty submit triggers field validation
      await fireEvent.press(view.getByTestId('login-submit-button'))
      expect(view.getByTestId('login-email-error')).toBeTruthy()
      expect(view.getByTestId('login-password-error')).toBeTruthy()
      expect(loginSpy).not.toHaveBeenCalled()

      // Password toggle works via shared Input
      expect(view.getByTestId('login-password-input').props.secureTextEntry).toBe(true)
      await fireEvent.press(view.getByTestId('login-toggle-password'))
      expect(view.getByTestId('login-password-input').props.secureTextEntry).toBe(false)

      // Valid submit sets busy/disabled state on shared Button
      await fireEvent.changeText(view.getByTestId('login-email-input'), 'user@example.com')
      await fireEvent.changeText(view.getByTestId('login-password-input'), 'Password123!')
      await fireEvent.press(view.getByTestId('login-submit-button'))

      expect(loginSpy).toHaveBeenCalledWith('user@example.com', 'Password123!')
      expect(view.getByTestId('login-submit-button').props.accessibilityState).toEqual({
        disabled: true,
        busy: true,
      })

      await act(async () => {
        pendingLogin.resolve(undefined)
      })
      await waitFor(() =>
        expect(view.getByTestId('login-submit-button').props.accessibilityState).toEqual({
          disabled: false,
          busy: false,
        }),
      )
    })

    it('preserves Register validation, password toggles, loading state, and submit flow', async () => {
      const pendingReg = deferred<{ user: any }>()
      const regSpy = jest
        .spyOn(authApi, 'register')
        .mockImplementationOnce(() => pendingReg.promise)

      const view = await render(<RegisterScreen />)

      await fireEvent.press(view.getByTestId('register-submit-button'))
      expect(view.getByTestId('register-name-error')).toBeTruthy()
      expect(view.getByTestId('register-email-error')).toBeTruthy()
      expect(view.getByTestId('register-password-error')).toBeTruthy()
      expect(view.getByTestId('register-confirm-password-error')).toBeTruthy()
      expect(regSpy).not.toHaveBeenCalled()

      expect(view.getByTestId('register-password-input').props.secureTextEntry).toBe(true)
      await fireEvent.press(view.getByTestId('register-toggle-password'))
      expect(view.getByTestId('register-password-input').props.secureTextEntry).toBe(false)

      await fireEvent.changeText(view.getByTestId('register-name-input'), 'Memora User')
      await fireEvent.changeText(view.getByTestId('register-email-input'), 'user@example.com')
      await fireEvent.changeText(view.getByTestId('register-password-input'), 'Password123!')
      await fireEvent.changeText(
        view.getByTestId('register-confirm-password-input'),
        'Password123!',
      )
      await fireEvent.press(view.getByTestId('register-submit-button'))

      expect(regSpy).toHaveBeenCalledTimes(1)
      expect(view.getByTestId('register-submit-button').props.accessibilityState).toEqual({
        disabled: true,
        busy: true,
      })

      await act(async () => {
        pendingReg.resolve({
          user: {
            id: 'u-1',
            email: 'user@example.com',
            name: 'Memora User',
            timezone: 'Asia/Ho_Chi_Minh',
            level: null,
            dailyNewLimit: 20,
            role: 'user',
            isPremium: false,
            premiumUntil: null,
            trialSecondsLeft: 600,
            needsOnboarding: true,
            hasPassword: true,
            googleLinked: false,
          },
        })
      })
      await waitFor(() => expect(view.getByTestId('register-success-title')).toBeTruthy())
    })
  })
})
