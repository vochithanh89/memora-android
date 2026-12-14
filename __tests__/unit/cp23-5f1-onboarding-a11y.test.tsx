import { fireEvent, render } from '@testing-library/react-native'
import React from 'react'
import { OnboardingStepContent } from '@/features/onboarding/components/OnboardingStepContent'

jest.mock('nativewind', () => ({
  vars: (v: Record<string, string>) => v,
  useColorScheme: () => ({
    colorScheme: 'light',
    toggleColorScheme: jest.fn(),
  }),
}))

describe('CP23.5F.1 — Onboarding Accessibility Polish', () => {
  const baseProps = {
    ageGroup: null,
    onSelectAgeGroup: jest.fn(),
    level: 'B1' as const,
    onSelectLevel: jest.fn(),
    onStartPlacement: jest.fn(),
    goals: ['travel' as const],
    onToggleGoal: jest.fn(),
    effectiveTargetLevel: 'B2' as const,
    onSelectTargetLevel: jest.fn(),
    interests: ['daily_life' as const],
    onToggleInterest: jest.fn(),
    dailyMinutes: 20 as const,
    onSelectDailyMinutes: jest.fn(),
  }

  beforeEach(() => {
    jest.clearAllMocks()
  })

  it('exposes radio role and selected state on Step 0 (Age Group)', async () => {
    const view = await render(<OnboardingStepContent {...baseProps} step={0} ageGroup="adults" />)

    const adults = view.getByTestId('onboarding-age-adults')
    const teens = view.getByTestId('onboarding-age-teens')
    expect(adults.props.accessibilityRole).toBe('radio')
    expect(adults.props.accessibilityState).toEqual({ selected: true })
    expect(teens.props.accessibilityState).toEqual({ selected: false })

    await fireEvent.press(teens)
    expect(baseProps.onSelectAgeGroup).toHaveBeenCalledWith('teens')
  })

  it('exposes radio role and selected state on Step 1 (CEFR Level)', async () => {
    const view = await render(<OnboardingStepContent {...baseProps} step={1} />)

    const b1 = view.getByTestId('onboarding-level-B1')
    const b2 = view.getByTestId('onboarding-level-B2')
    expect(b1.props.accessibilityRole).toBe('radio')
    expect(b1.props.accessibilityLabel).toBe('Trình độ hiện tại B1')
    expect(b1.props.accessibilityState).toEqual({ selected: true })
    expect(b2.props.accessibilityState).toEqual({ selected: false })

    await fireEvent.press(b2)
    expect(baseProps.onSelectLevel).toHaveBeenCalledWith('B2')
  })

  it('exposes checkbox and radio accessibility states on Step 2 (Goals & Target Level)', async () => {
    const view = await render(<OnboardingStepContent {...baseProps} step={2} />)

    const travel = view.getByTestId('onboarding-goal-travel')
    const work = view.getByTestId('onboarding-goal-work')
    expect(travel.props.accessibilityRole).toBe('checkbox')
    expect(travel.props.accessibilityState).toEqual({ checked: true })
    expect(work.props.accessibilityState).toEqual({ checked: false })

    await fireEvent.press(work)
    expect(baseProps.onToggleGoal).toHaveBeenCalledWith('work')

    const targetB2 = view.getByTestId('onboarding-target-B2')
    const targetC1 = view.getByTestId('onboarding-target-C1')
    expect(targetB2.props.accessibilityRole).toBe('radio')
    expect(targetB2.props.accessibilityState).toEqual({ selected: true })
    expect(targetC1.props.accessibilityState).toEqual({ selected: false })

    await fireEvent.press(targetC1)
    expect(baseProps.onSelectTargetLevel).toHaveBeenCalledWith('C1')
  })

  it('exposes checkbox role and checked state on Step 3 (Interests)', async () => {
    const view = await render(<OnboardingStepContent {...baseProps} step={3} />)

    const daily = view.getByTestId('onboarding-interest-daily_life')
    const rel = view.getByTestId('onboarding-interest-relationships')
    expect(daily.props.accessibilityRole).toBe('checkbox')
    expect(daily.props.accessibilityState).toEqual({ checked: true })
    expect(rel.props.accessibilityState).toEqual({ checked: false })

    await fireEvent.press(rel)
    expect(baseProps.onToggleInterest).toHaveBeenCalledWith('relationships')
  })

  it('exposes radio role and selected state on Step 4 (Daily Minutes)', async () => {
    const view = await render(<OnboardingStepContent {...baseProps} step={4} />)

    const m20 = view.getByTestId('onboarding-minutes-20')
    const m10 = view.getByTestId('onboarding-minutes-10')
    expect(m20.props.accessibilityRole).toBe('radio')
    expect(m20.props.accessibilityState).toEqual({ selected: true })
    expect(m10.props.accessibilityState).toEqual({ selected: false })

    await fireEvent.press(m10)
    expect(baseProps.onSelectDailyMinutes).toHaveBeenCalledWith(10)
  })
})
