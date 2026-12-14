import { fireEvent, render, waitFor } from '@testing-library/react-native'
import React, { useState } from 'react'
import { Text, View } from 'react-native'
import { ApiError } from '@/api/errors'
import { placementApi } from '@/api/placement.api'
import { InlinePlacementTest } from '@/features/onboarding/InlinePlacementTest'
import type { PlacementTestResponse } from '@/types/placement'

jest.mock('nativewind', () => ({
  vars: (v: Record<string, string>) => v,
  useColorScheme: () => ({
    colorScheme: 'light',
    toggleColorScheme: jest.fn(),
  }),
}))

const sampleTest: PlacementTestResponse = {
  perLevel: 1,
  passMark: 1,
  questions: [
    {
      id: 'q1',
      word: 'apple',
      ipa: '/ˈæp.əl/',
      level: 'A1',
      options: ['quả táo', 'quả cam', 'cái bàn', 'quyển sách'],
    },
    {
      id: 'q2',
      word: 'ephemeral',
      ipa: null,
      level: 'C1',
      options: ['ngắn ngủi', 'vĩnh cửu', 'mạnh mẽ', 'rộng lớn'],
    },
  ],
}

describe('CP22.2C Phase 2 — InlinePlacementTest', () => {
  beforeEach(() => {
    jest.restoreAllMocks()
  })

  it('calls Placement API, shows loading & completion, and passes CEFR level via onComplete without navigating', async () => {
    const getSpy = jest.spyOn(placementApi, 'getPlacementTest').mockResolvedValue(sampleTest)
    const submitSpy = jest.spyOn(placementApi, 'submitPlacementTest').mockResolvedValue({
      level: 'B1',
      correct: 2,
      total: 2,
      byLevel: [
        { level: 'A1', correct: 1, total: 1 },
        { level: 'C1', correct: 1, total: 1 },
      ],
    })
    const onComplete = jest.fn()
    const onCancel = jest.fn()

    const view = await render(
      React.createElement(InlinePlacementTest, { onComplete, onCancel }),
    )

    expect(getSpy).toHaveBeenCalledTimes(1)
    await waitFor(() => expect(view.getByTestId('inline-placement-word')).toBeTruthy())

    await fireEvent.press(view.getByTestId('inline-placement-option-0'))
    await fireEvent.press(view.getByTestId('inline-placement-next-button'))

    await fireEvent.press(view.getByTestId('inline-placement-idk-button'))
    await fireEvent.press(view.getByTestId('inline-placement-submit-button'))

    await waitFor(() => expect(view.getByTestId('inline-placement-result-card')).toBeTruthy())
    expect(view.getByTestId('inline-placement-result-level').props.children).toBe('B1')
    expect(submitSpy).toHaveBeenCalledWith([
      { id: 'q1', answer: 'quả táo' },
      { id: 'q2', answer: null },
    ])
    expect(onComplete).not.toHaveBeenCalled()

    await fireEvent.press(view.getByTestId('inline-placement-apply-button'))
    expect(onComplete).toHaveBeenCalledWith('B1', expect.objectContaining({ level: 'B1' }))
    expect(onCancel).not.toHaveBeenCalled()
  })

  it('allows retrying when loading Placement API fails', async () => {
    const getSpy = jest
      .spyOn(placementApi, 'getPlacementTest')
      .mockRejectedValueOnce(new ApiError({ status: 0, code: 'network_error', message: 'Offline', isNetworkError: true }))
      .mockResolvedValueOnce(sampleTest)

    const view = await render(
      React.createElement(InlinePlacementTest, { onComplete: jest.fn(), onCancel: jest.fn() }),
    )

    await waitFor(() => expect(view.getByTestId('inline-placement-error')).toBeTruthy())
    await fireEvent.press(view.getByTestId('inline-placement-retry-button'))

    await waitFor(() => expect(view.getByTestId('inline-placement-word')).toBeTruthy())
    expect(getSpy).toHaveBeenCalledTimes(2)
  })

  it('calls onCancel to return to step 2 without losing parent onboarding state', async () => {
    jest.spyOn(placementApi, 'getPlacementTest').mockResolvedValue(sampleTest)
    jest.spyOn(placementApi, 'submitPlacementTest').mockResolvedValue({
      level: 'A2',
      correct: 1,
      total: 2,
      byLevel: [],
    })

    function WizardHarness() {
      const [ageGroup] = useState('teens')
      const [level, setLevel] = useState<string>('A1')
      const [testing, setTesting] = useState(true)

      return React.createElement(
        View,
        null,
        React.createElement(Text, { testID: 'wizard-age' }, ageGroup),
        React.createElement(Text, { testID: 'wizard-level' }, level),
        testing
          ? React.createElement(InlinePlacementTest, {
              onComplete: (lv) => {
                setLevel(lv)
                setTesting(false)
              },
              onCancel: () => setTesting(false),
            })
          : React.createElement(Text, { testID: 'wizard-step2' }, 'step-2'),
      )
    }

    const view = await render(React.createElement(WizardHarness))
    await waitFor(() => expect(view.getByTestId('inline-placement-word')).toBeTruthy())

    await fireEvent.press(view.getByTestId('inline-placement-cancel-button'))
    await waitFor(() => expect(view.getByTestId('wizard-step2')).toBeTruthy())
    expect(view.getByTestId('wizard-age').props.children).toBe('teens')
    expect(view.getByTestId('wizard-level').props.children).toBe('A1')
  })
})
