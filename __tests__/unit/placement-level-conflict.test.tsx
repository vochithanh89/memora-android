import { fireEvent, render, waitFor } from '@testing-library/react-native'
import React from 'react'
import { ApiError } from '@/api/errors'
import { placementApi } from '@/api/placement.api'
import { profileApi } from '@/api/profile.api'
import { useAuthStore } from '@/stores/auth.store'
import type { CefrLevel, PublicUser } from '@/types/auth'
import PlacementTestScreen from '../../app/placement/index'

const mockReplace = jest.fn()
const mockBack = jest.fn()

jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: 'View',
  SafeAreaProvider: 'View',
}))

jest.mock('nativewind', () => ({
  vars: (v: Record<string, string>) => v,
  useColorScheme: () => ({
    colorScheme: 'light',
    toggleColorScheme: jest.fn(),
  }),
}))

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), replace: mockReplace, back: mockBack }),
}))

function makeUser(overrides: Partial<PublicUser> = {}): PublicUser {
  return {
    id: 'user-1',
    email: 'learner@memora.app',
    name: 'Minh Anh',
    timezone: 'Asia/Ho_Chi_Minh',
    level: 'C1',
    dailyNewLimit: 30,
    role: 'user',
    isPremium: false,
    premiumUntil: null,
    trialSecondsLeft: 600,
    needsOnboarding: false,
    hasPassword: true,
    googleLinked: false,
    ...overrides,
  }
}

async function completeTestWithResult(resultLevel: CefrLevel) {
  jest.spyOn(placementApi, 'getPlacementTest').mockResolvedValue({
    perLevel: 1,
    passMark: 1,
    questions: [
      {
        id: 'q1',
        word: 'resilient',
        ipa: '/rɪˈzɪliənt/',
        level: resultLevel,
        options: ['kiên cường', 'mong manh', 'yên tĩnh', 'ngắn gọn'],
      },
    ],
  })
  jest.spyOn(placementApi, 'submitPlacementTest').mockResolvedValue({
    level: resultLevel,
    correct: 1,
    total: 1,
    byLevel: [{ level: resultLevel, correct: 1, total: 1 }],
  })

  const view = await render(<PlacementTestScreen />)
  await fireEvent.press(view.getByTestId('placement-start-button'))
  await waitFor(() => expect(view.getByTestId('placement-option-0')).toBeTruthy())
  await fireEvent.press(view.getByTestId('placement-option-0'))
  await fireEvent.press(view.getByTestId('placement-submit-button'))
  await waitFor(() => expect(view.getByTestId('placement-result-card')).toBeTruthy())
  return view
}

describe('Placement Test Result CEFR Conflict Handling', () => {
  beforeEach(() => {
    jest.restoreAllMocks()
    jest.clearAllMocks()
    useAuthStore.setState({
      user: makeUser(),
      isAuthenticated: true,
      sessionStatus: 'verified',
      isInitialized: true,
      isLoading: false,
    })
  })

  it('1. Profile C1, test result C1: shows matching feedback and avoids update API', async () => {
    const updateSpy = jest.spyOn(profileApi, 'updateMe')
    const { getByTestId, queryByTestId, getByText } = await completeTestWithResult('C1')

    expect(getByTestId('placement-level-match')).toBeTruthy()
    expect(getByText('Kết quả kiểm tra phù hợp với trình độ hiện tại của bạn.')).toBeTruthy()
    expect(queryByTestId('placement-level-conflict')).toBeNull()
    expect(queryByTestId('placement-save-level-button')).toBeNull()
    expect(updateSpy).not.toHaveBeenCalled()
  })

  it('2. Profile C1, test result A1: shows conflict and both actions without auto-updating', async () => {
    const updateSpy = jest.spyOn(profileApi, 'updateMe')
    const { getByTestId, getByText } = await completeTestWithResult('A1')

    expect(getByTestId('placement-level-conflict')).toBeTruthy()
    expect(getByText('Trình độ của bạn có sự khác biệt')).toBeTruthy()
    expect(getByTestId('placement-current-profile-level').props.children).toBe('C1')
    expect(getByTestId('placement-suggested-level').props.children).toBe('A1')
    expect(getByText('Cập nhật hồ sơ thành A1')).toBeTruthy()
    expect(getByText('Giữ trình độ C1')).toBeTruthy()
    expect(updateSpy).not.toHaveBeenCalled()
    expect(useAuthStore.getState().user?.level).toBe('C1')
  })

  it('3. User chooses to update: calls PATCH /v1/me with A1, updates auth store, preserves dailyNewLimit', async () => {
    const updatedUser = makeUser({ level: 'A1', dailyNewLimit: 30 })
    const updateSpy = jest
      .spyOn(profileApi, 'updateMe')
      .mockResolvedValue({ user: updatedUser })

    const { getByTestId } = await completeTestWithResult('A1')
    await fireEvent.press(getByTestId('placement-save-level-button'))

    await waitFor(() => {
      expect(updateSpy).toHaveBeenCalledWith({ level: 'A1' })
      expect(useAuthStore.getState().user?.level).toBe('A1')
      expect(useAuthStore.getState().user?.dailyNewLimit).toBe(30)
      expect(getByTestId('placement-save-level-success')).toBeTruthy()
    })
  })

  it('4. User chooses to keep current level: does not call API and keeps C1 unchanged', async () => {
    const updateSpy = jest.spyOn(profileApi, 'updateMe')
    const { getByTestId, queryByTestId } = await completeTestWithResult('A1')

    await fireEvent.press(getByTestId('placement-keep-level-button'))

    expect(updateSpy).not.toHaveBeenCalled()
    expect(useAuthStore.getState().user?.level).toBe('C1')
    expect(getByTestId('placement-keep-level-notice')).toBeTruthy()
    expect(queryByTestId('placement-save-level-button')).toBeNull()
  })

  it('5. Profile A1, test result C1: works in opposite direction', async () => {
    useAuthStore.setState({ user: makeUser({ level: 'A1' }) })
    const updateSpy = jest
      .spyOn(profileApi, 'updateMe')
      .mockResolvedValue({ user: makeUser({ level: 'C1', dailyNewLimit: 30 }) })

    const { getByTestId, getByText } = await completeTestWithResult('C1')

    expect(getByTestId('placement-current-profile-level').props.children).toBe('A1')
    expect(getByTestId('placement-suggested-level').props.children).toBe('C1')
    expect(getByText('Cập nhật hồ sơ thành C1')).toBeTruthy()
    expect(getByText('Giữ trình độ A1')).toBeTruthy()

    await fireEvent.press(getByTestId('placement-save-level-button'))
    await waitFor(() => {
      expect(updateSpy).toHaveBeenCalledWith({ level: 'C1' })
      expect(useAuthStore.getState().user?.level).toBe('C1')
    })
  })

  it('6. Missing profile level: preserves existing save-result behavior without false conflict', async () => {
    useAuthStore.setState({ user: makeUser({ level: null }) })
    const { getByTestId, queryByTestId, getByText } = await completeTestWithResult('B1')

    expect(queryByTestId('placement-level-conflict')).toBeNull()
    expect(queryByTestId('placement-level-match')).toBeNull()
    expect(queryByTestId('placement-keep-level-button')).toBeNull()
    expect(getByText('Lưu trình độ B1 vào hồ sơ')).toBeTruthy()
    expect(getByTestId('placement-save-level-button')).toBeTruthy()
  })

  it('7. API failure: displays error, keeps local profile unchanged, and allows retrying', async () => {
    const updateSpy = jest
      .spyOn(profileApi, 'updateMe')
      .mockRejectedValueOnce(new ApiError({ status: 500, code: 'server_error', message: 'Lỗi mạng tạm thời' }))
      .mockResolvedValueOnce({ user: makeUser({ level: 'A1', dailyNewLimit: 30 }) })

    const { getByTestId, getByText } = await completeTestWithResult('A1')

    await fireEvent.press(getByTestId('placement-save-level-button'))
    await waitFor(() => {
      expect(getByTestId('placement-save-level-error')).toBeTruthy()
      expect(getByText('Lỗi mạng tạm thời')).toBeTruthy()
    })
    expect(useAuthStore.getState().user?.level).toBe('C1')

    await fireEvent.press(getByTestId('placement-save-level-button'))
    await waitFor(() => {
      expect(updateSpy).toHaveBeenCalledTimes(2)
      expect(useAuthStore.getState().user?.level).toBe('A1')
      expect(getByTestId('placement-save-level-success')).toBeTruthy()
    })
  })

  it('8. Rapid repeated taps: prevents duplicate API requests', async () => {
    let resolveUpdate!: (val: { user: PublicUser }) => void
    const updateSpy = jest.spyOn(profileApi, 'updateMe').mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveUpdate = resolve
        }),
    )

    const { getByTestId } = await completeTestWithResult('A1')

    await fireEvent.press(getByTestId('placement-save-level-button'))
    await fireEvent.press(getByTestId('placement-save-level-button'))
    expect(updateSpy).toHaveBeenCalledTimes(1)

    resolveUpdate({ user: makeUser({ level: 'A1', dailyNewLimit: 30 }) })
    await waitFor(() => expect(getByTestId('placement-save-level-success')).toBeTruthy())
  })
})
