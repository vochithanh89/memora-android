import { render, waitFor } from '@testing-library/react-native'
import React from 'react'
import { resolveAuthRedirect, useAuthGuard } from '@/hooks/useAuthGuard'
import { useAuthStore } from '@/stores/auth.store'

const mockReplace = jest.fn()
let mockSegments: string[] = ['(tabs)']

jest.mock('expo-router', () => ({
  useRouter: () => ({ replace: mockReplace }),
  useSegments: () => mockSegments,
}))

function GuardHarness() {
  useAuthGuard()
  return null
}

describe('Expo Router Authentication Guard', () => {
  beforeEach(() => {
    mockReplace.mockClear()
    mockSegments = ['(tabs)']
    useAuthStore.setState({
      user: null,
      isAuthenticated: false,
      sessionStatus: 'unauthenticated',
      isLoading: false,
      isInitialized: false,
    })
  })

  it('does not redirect before auth initialization completes', () => {
    expect(
      resolveAuthRedirect({
        isInitialized: false,
        isAuthenticated: false,
        segments: ['(tabs)'],
      }),
    ).toBeNull()

    render(React.createElement(GuardHarness))
    expect(mockReplace).not.toHaveBeenCalled()
  })

  it('redirects unauthenticated users outside (auth) to /(auth)/login', async () => {
    useAuthStore.setState({ isInitialized: true, isAuthenticated: false })
    mockSegments = ['(tabs)']

    render(React.createElement(GuardHarness))
    await waitFor(() => {
      expect(mockReplace).toHaveBeenCalledWith('/(auth)/login')
    })
  })

  it('redirects authenticated users inside (auth) to /(tabs) when needsOnboarding is false', async () => {
    useAuthStore.setState({
      isInitialized: true,
      isAuthenticated: true,
      sessionStatus: 'verified',
      user: {
        id: 'u1',
        email: 'a@b.com',
        name: 'A',
        timezone: 'Asia/Ho_Chi_Minh',
        level: 'A1',
        dailyNewLimit: 10,
        role: 'user',
        isPremium: false,
        premiumUntil: null,
        trialSecondsLeft: 0,
        needsOnboarding: false,
        hasPassword: true,
        googleLinked: false,
      },
    })
    mockSegments = ['(auth)', 'login']

    render(React.createElement(GuardHarness))
    await waitFor(() => {
      expect(mockReplace).toHaveBeenCalledWith('/(tabs)')
    })
  })

  it('redirects verified authenticated users with needsOnboarding=true to /onboarding from (auth) and (tabs)', async () => {
    useAuthStore.setState({
      isInitialized: true,
      isAuthenticated: true,
      sessionStatus: 'verified',
      user: {
        id: 'u1',
        email: 'a@b.com',
        name: 'A',
        timezone: 'Asia/Ho_Chi_Minh',
        level: 'A1',
        dailyNewLimit: 10,
        role: 'user',
        isPremium: false,
        premiumUntil: null,
        trialSecondsLeft: 600,
        needsOnboarding: true,
        hasPassword: true,
        googleLinked: false,
      },
    })
    mockSegments = ['(tabs)']

    render(React.createElement(GuardHarness))
    await waitFor(() => {
      expect(mockReplace).toHaveBeenCalledWith('/onboarding')
    })

    expect(
      resolveAuthRedirect({
        isInitialized: true,
        isAuthenticated: true,
        sessionStatus: 'verified',
        needsOnboarding: true,
        segments: ['(auth)', 'login'],
      }),
    ).toBe('/onboarding')
  })

  it('does not redirect when verified needsOnboarding=true user is already on /onboarding or /placement', () => {
    expect(
      resolveAuthRedirect({
        isInitialized: true,
        isAuthenticated: true,
        sessionStatus: 'verified',
        needsOnboarding: true,
        segments: ['onboarding'],
      }),
    ).toBeNull()

    expect(
      resolveAuthRedirect({
        isInitialized: true,
        isAuthenticated: true,
        sessionStatus: 'verified',
        needsOnboarding: true,
        segments: ['placement'],
      }),
    ).toBeNull()
  })

  it('does not force unverified (offline) users into /onboarding even if needsOnboarding=true', () => {
    expect(
      resolveAuthRedirect({
        isInitialized: true,
        isAuthenticated: true,
        sessionStatus: 'unverified',
        needsOnboarding: true,
        segments: ['(tabs)'],
      }),
    ).toBeNull()

    expect(
      resolveAuthRedirect({
        isInitialized: true,
        isAuthenticated: true,
        sessionStatus: 'unverified',
        needsOnboarding: true,
        segments: ['(auth)', 'login'],
      }),
    ).toBe('/(tabs)')
  })

  it('does not redirect when user is already in the matching route group', () => {
    expect(
      resolveAuthRedirect({
        isInitialized: true,
        isAuthenticated: false,
        segments: ['(auth)', 'login'],
      }),
    ).toBeNull()

    expect(
      resolveAuthRedirect({
        isInitialized: true,
        isAuthenticated: true,
        segments: ['(tabs)'],
      }),
    ).toBeNull()
  })
})
