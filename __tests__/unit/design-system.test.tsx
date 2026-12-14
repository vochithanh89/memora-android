import { fireEvent, render } from '@testing-library/react-native'
import React from 'react'
import { FloatingTabBar } from '@/components/navigation/FloatingTabBar'
import { Badge, Button, Card, EmptyState, ErrorState, Input, ProgressBar } from '@/components/ui'
import {
  DARK_COLORS,
  DARK_THEME_VARS,
  getThemeColors,
  LIGHT_COLORS,
  LIGHT_THEME_VARS,
  RADIUS,
  SPACING,
} from '@/theme'
import RootLayout from '../../app/_layout'

jest.mock('../../global.css', () => ({}))

jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: 'View',
  SafeAreaProvider: 'View',
  useSafeAreaInsets: () => ({ top: 0, bottom: 16, left: 0, right: 0 }),
}))

let mockScheme: 'light' | 'dark' = 'light'
const mockToggleColorScheme = jest.fn(() => {
  mockScheme = mockScheme === 'dark' ? 'light' : 'dark'
})
jest.mock('nativewind', () => ({
  vars: (v: Record<string, string>) => v,
  useColorScheme: () => ({
    colorScheme: mockScheme,
    toggleColorScheme: mockToggleColorScheme,
  }),
}))

jest.mock('expo-router', () => ({
  Stack: Object.assign(() => null, { Screen: () => null }),
}))

jest.mock('expo-status-bar', () => ({
  StatusBar: () => null,
}))

jest.mock('react-native-gesture-handler', () => ({
  GestureHandlerRootView: 'View',
}))

jest.mock('@/hooks/useAuthGuard', () => ({
  useAuthGuard: jest.fn(),
}))

jest.mock('@/stores/auth.store', () => ({
  useAuthStore: (selector: (s: { isInitialized: boolean; initializeAuth: () => void }) => unknown) =>
    selector({ isInitialized: true, initializeAuth: jest.fn() }),
}))

describe('Design System Tokens, UI Primitives & FloatingTabBar', () => {
  beforeEach(() => {
    mockScheme = 'light'
  })

  it('defines consistent spacing (multiples of 4), radius, and Light/Dark palettes', () => {
    expect(SPACING.xs).toBe(4)
    expect(SPACING.lg).toBe(16)
    expect(RADIUS.xl).toBe(24)
    expect(LIGHT_COLORS.primary).toBe('#2563EB')
    expect(DARK_COLORS.primary).toBe('#60A5FA')
  })

  it('renders shared UI primitives in Light and Dark mode', async () => {
    mockScheme = 'dark'
    const onPress = jest.fn()
    const { getByTestId } = await render(
      React.createElement(
        React.Fragment,
        null,
        React.createElement(Button, { testID: 'ui-btn', title: 'Lưu', onPress }),
        React.createElement(Badge, { testID: 'ui-badge', label: 'B1', variant: 'primary' }),
        React.createElement(Card, {
          testID: 'ui-card',
          children: React.createElement(ProgressBar, {
            testID: 'ui-progress',
            total: 10,
            segments: [{ value: 5, colorClass: 'bg-success' }],
          }),
        }),
        React.createElement(Input, {
          testID: 'ui-input',
          toggleTestID: 'ui-input-toggle',
          isPassword: true,
          label: 'Mật khẩu',
        }),
        React.createElement(EmptyState, {
          testID: 'ui-empty',
          title: 'Trống',
          description: 'Chưa có dữ liệu',
        }),
        React.createElement(ErrorState, {
          testID: 'ui-error',
          retryTestID: 'ui-retry',
          title: 'Lỗi',
          message: 'Thử lại',
          onRetry: onPress,
        }),
      ),
    )

    expect(getByTestId('ui-btn')).toBeTruthy()
    expect(getByTestId('ui-badge')).toBeTruthy()
    expect(getByTestId('ui-card')).toBeTruthy()
    expect(getByTestId('ui-progress')).toBeTruthy()
    expect(getByTestId('ui-empty')).toBeTruthy()
    expect(getByTestId('ui-error')).toBeTruthy()

    await fireEvent.press(getByTestId('ui-btn'))
    await fireEvent.press(getByTestId('ui-retry'))
    expect(onPress).toHaveBeenCalledTimes(2)
  })

  it('renders FloatingTabBar with 5 tabs and navigates on tab press using emitter/navigateToTab', async () => {
    const navigateToTab = jest.fn()
    const emit = jest.fn(() => ({ defaultPrevented: false }))

    const state = {
      index: 0,
      routes: [
        { key: 'k-index', name: 'index' },
        { key: 'k-decks', name: 'decks' },
        { key: 'k-review', name: 'review' },
        { key: 'k-library', name: 'library' },
        { key: 'k-profile', name: 'profile' },
      ],
    }

    const descriptors = Object.fromEntries(
      state.routes.map((r) => [r.key, { options: {} }]),
    )

    const { getByTestId } = await render(
      React.createElement(FloatingTabBar, {
        state,
        descriptors,
        emitter: { emit },
        navigateToTab,
      }),
    )

    expect(getByTestId('floating-tab-bar')).toBeTruthy()
    expect(getByTestId('tab-item-index')).toBeTruthy()
    expect(getByTestId('tab-item-decks')).toBeTruthy()
    expect(getByTestId('tab-item-review')).toBeTruthy()
    expect(getByTestId('tab-item-library')).toBeTruthy()
    expect(getByTestId('tab-item-profile')).toBeTruthy()

    await fireEvent.press(getByTestId('tab-item-decks'))
    expect(emit).toHaveBeenCalledWith({
      type: 'tabPress',
      target: 'k-decks',
      canPreventDefault: true,
    })
    expect(navigateToTab).toHaveBeenCalledWith('k-decks')
  })

  it('resolves Light/Dark theme palettes, CSS vars, and RootLayout theme switching', async () => {
    expect(getThemeColors('light')).toEqual(LIGHT_COLORS)
    expect(getThemeColors('dark')).toEqual(DARK_COLORS)
    expect(getThemeColors(undefined)).toEqual(LIGHT_COLORS)
    expect(LIGHT_THEME_VARS['--color-background']).toBe('248 250 252')
    expect(DARK_THEME_VARS['--color-background']).toBe('9 9 11')
    expect(LIGHT_THEME_VARS['--color-primary']).toBe('37 99 235')
    expect(DARK_THEME_VARS['--color-primary']).toBe('96 165 250')

    mockScheme = 'light'
    const { getByTestId, rerender } = await render(React.createElement(RootLayout))
    const lightRoot = getByTestId('theme-root')
    expect(lightRoot.props.style).toEqual(LIGHT_THEME_VARS)
    expect(lightRoot.props.className).not.toContain('dark')

    mockScheme = 'dark'
    await rerender(React.createElement(RootLayout))
    const darkRoot = getByTestId('theme-root')
    expect(darkRoot.props.style).toEqual(DARK_THEME_VARS)
    expect(darkRoot.props.className).toContain('dark')
  })
})
