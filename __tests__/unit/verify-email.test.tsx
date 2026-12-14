import { fireEvent, render, waitFor } from '@testing-library/react-native'
import * as Linking from 'expo-linking'
import React from 'react'
import { authApi } from '@/api/auth.api'
import { ApiError } from '@/api/errors'
import { createUrlDeduplicator, parseVerifyEmailToken } from '@/features/auth/deep-link'
import { tokenStorage } from '@/services/token-storage'
import VerifyEmailScreen from '../../app/(auth)/verify-email'

const mockReplace = jest.fn()
let mockSearchParams: { token?: string } = {}
let urlListener: ((event: { url: string }) => void) | null = null

jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: 'View',
  SafeAreaProvider: 'View',
}))

jest.mock('expo-router', () => ({
  useRouter: () => ({ replace: mockReplace }),
  useLocalSearchParams: () => mockSearchParams,
}))

describe('Email Verification Deep Link & VerifyEmailScreen', () => {
  beforeEach(() => {
    jest.restoreAllMocks()
    mockReplace.mockClear()
    mockSearchParams = {}
    urlListener = null
    jest.spyOn(Linking, 'getInitialURL').mockResolvedValue(null)
    jest.spyOn(Linking, 'addEventListener').mockImplementation((_type, cb) => {
      urlListener = cb as (event: { url: string }) => void
      return { remove: jest.fn() } as never
    })
  })

  it('parses token from memora:// custom scheme and future https:// App Links', () => {
    expect(parseVerifyEmailToken('memora://verify-email?token=abc-123')).toBe('abc-123')
    expect(parseVerifyEmailToken('https://memora.example.com/verify-email?token=xyz-789')).toBe(
      'xyz-789',
    )
    expect(parseVerifyEmailToken('memora://verify-email')).toBeNull()
    expect(parseVerifyEmailToken('memora://other-route?token=abc')).toBeNull()
    expect(parseVerifyEmailToken(null)).toBeNull()
  })

  it('deduplicates repeated deep link events', () => {
    const dedup = createUrlDeduplicator()
    expect(dedup.markIfNew('tok-1')).toBe(true)
    expect(dedup.markIfNew('tok-1')).toBe(false)
    expect(dedup.markIfNew('tok-2')).toBe(true)
  })

  it('verifies token on Cold Start via getInitialURL without saving tokens and navigates to login', async () => {
    jest.spyOn(Linking, 'getInitialURL').mockResolvedValueOnce('memora://verify-email?token=cold-tok')
    const saveTokensSpy = jest.spyOn(tokenStorage, 'saveTokens')
    const verifySpy = jest.spyOn(authApi, 'verifyEmail').mockResolvedValueOnce({
      user: { id: 'u1', email: 'cold@example.com' } as never,
    })

    const { getByTestId } = await render(React.createElement(VerifyEmailScreen))

    await waitFor(() => {
      expect(verifySpy).toHaveBeenCalledWith({ token: 'cold-tok' })
      expect(getByTestId('verify-success')).toBeTruthy()
    })
    expect(saveTokensSpy).not.toHaveBeenCalled()

    await fireEvent.press(getByTestId('verify-go-login'))
    expect(mockReplace).toHaveBeenCalledWith('/(auth)/login')
  })

  it('handles Warm Start URL events and ignores duplicate events for the same token', async () => {
    const verifySpy = jest.spyOn(authApi, 'verifyEmail').mockResolvedValue({
      user: { id: 'u1', email: 'warm@example.com' } as never,
    })

    const { getByTestId } = await render(React.createElement(VerifyEmailScreen))
    await waitFor(() => expect(urlListener).not.toBeNull())

    urlListener?.({ url: 'memora://verify-email?token=warm-tok' })
    urlListener?.({ url: 'memora://verify-email?token=warm-tok' })

    await waitFor(() => {
      expect(getByTestId('verify-success')).toBeTruthy()
    })
    expect(verifySpy).toHaveBeenCalledTimes(1)
  })

  it('shows missing_token state when URL has no token', async () => {
    const { getByTestId } = await render(React.createElement(VerifyEmailScreen))

    await waitFor(() => {
      expect(getByTestId('verify-error')).toBeTruthy()
    })
  })

  it('shows invalid_token state when backend rejects token as invalid or expired', async () => {
    mockSearchParams = { token: 'expired-tok' }
    jest.spyOn(authApi, 'verifyEmail').mockRejectedValueOnce(
      new ApiError({
        status: 400,
        code: 'invalid_token',
        message: 'This link is invalid or has expired',
      }),
    )

    const { getByTestId } = await render(React.createElement(VerifyEmailScreen))

    await waitFor(() => {
      expect(getByTestId('verify-error')).toBeTruthy()
    })
  })

  it('shows network_error state with retry button on connection failure', async () => {
    mockSearchParams = { token: 'net-tok' }
    const verifySpy = jest
      .spyOn(authApi, 'verifyEmail')
      .mockRejectedValueOnce(
        new ApiError({
          status: 0,
          code: 'network_error',
          message: 'Unable to reach the server',
          isNetworkError: true,
        }),
      )
      .mockResolvedValueOnce({
        user: { id: 'u1', email: 'retry@example.com' } as never,
      })

    const { getByTestId } = await render(React.createElement(VerifyEmailScreen))

    await waitFor(() => {
      expect(getByTestId('verify-network-error')).toBeTruthy()
    })

    await fireEvent.press(getByTestId('verify-retry'))
    await waitFor(() => {
      expect(verifySpy).toHaveBeenCalledTimes(2)
      expect(getByTestId('verify-success')).toBeTruthy()
    })
  })
})
