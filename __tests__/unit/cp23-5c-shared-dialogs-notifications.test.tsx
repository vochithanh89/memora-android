import { act, fireEvent, render } from '@testing-library/react-native'
import React from 'react'
import { BackHandler, Text, View } from 'react-native'
import {
  AppBanner,
  ConfirmDialog,
  ToastHost,
  UnsavedChangesDialog,
} from '@/components/ui'
import { useUnsavedChangesGuard } from '@/hooks/useUnsavedChangesGuard'
import { toast, useToastStore } from '@/stores/toast.store'

const mockDispatch = jest.fn()
const mockRemoveListener = jest.fn()
let beforeRemoveCallback: ((event: { data: { action: unknown }; preventDefault: () => void }) => void) | null =
  null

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
  useNavigation: () => ({
    addListener: jest.fn((event: string, cb: any) => {
      if (event === 'beforeRemove') {
        beforeRemoveCallback = cb
      }
      return mockRemoveListener
    }),
    dispatch: mockDispatch,
  }),
}))

describe('CP23.5C — Shared Dialog & Notification System', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    beforeRemoveCallback = null
    toast.dismiss()
  })

  afterEach(() => {
    jest.useRealTimers()
  })

  describe('ConfirmDialog', () => {
    it('renders title/message, fires confirm once, cancel does not confirm, and loading blocks double-submit', async () => {
      const onConfirm = jest.fn()
      const onCancel = jest.fn()

      const view = await render(
        <ConfirmDialog
          visible
          title="Xóa thẻ"
          message="Bạn có chắc chắn?"
          confirmText="Xóa"
          cancelText="Hủy"
          variant="destructive"
          onConfirm={onConfirm}
          onCancel={onCancel}
        />,
      )

      expect(view.getByTestId('confirm-dialog-title').props.children).toBe('Xóa thẻ')
      expect(view.getByTestId('confirm-dialog-message').props.children).toBe('Bạn có chắc chắn?')

      await fireEvent.press(view.getByTestId('confirm-dialog-cancel'))
      expect(onCancel).toHaveBeenCalledTimes(1)
      expect(onConfirm).not.toHaveBeenCalled()

      await fireEvent.press(view.getByTestId('confirm-dialog-confirm'))
      expect(onConfirm).toHaveBeenCalledTimes(1)

      // Loading blocks repeat confirm and backdrop close
      await view.rerender(
        <ConfirmDialog
          visible
          loading
          title="Xóa thẻ"
          message="Bạn có chắc chắn?"
          variant="destructive"
          onConfirm={onConfirm}
          onCancel={onCancel}
        />,
      )
      await fireEvent.press(view.getByTestId('confirm-dialog-confirm'))
      await fireEvent.press(view.getByTestId('confirm-dialog-backdrop'))
      expect(onConfirm).toHaveBeenCalledTimes(1)
      expect(onCancel).toHaveBeenCalledTimes(1)
    })
  })

  describe('UnsavedChangesDialog & useUnsavedChangesGuard', () => {
    function GuardHarness({
      isDirty,
      isSaving = false,
      onDiscard,
      onBackFallback,
    }: {
      isDirty: boolean
      isSaving?: boolean
      onDiscard?: () => void
      onBackFallback: () => void
    }) {
      const guard = useUnsavedChangesGuard({ isDirty, isSaving, onDiscard })
      return (
        <View>
          <Text testID="guard-back" onPress={() => guard.handleBackPress(onBackFallback)}>
            Back
          </Text>
          <UnsavedChangesDialog
            visible={guard.showDialog}
            loading={isSaving}
            onStay={guard.stay}
            onDiscard={() => guard.confirmDiscard(onBackFallback)}
          />
        </View>
      )
    }

    it('allows immediate navigation when clean, intercepts when dirty, stays on Ở lại, and dispatches once on Bỏ thay đổi', async () => {
      const onBackFallback = jest.fn()
      const onDiscard = jest.fn()

      const cleanView = await render(
        <GuardHarness isDirty={false} onBackFallback={onBackFallback} />,
      )
      await fireEvent.press(cleanView.getByTestId('guard-back'))
      expect(onBackFallback).toHaveBeenCalledTimes(1)
      expect(cleanView.queryByTestId('unsaved-changes-dialog')).toBeNull()
      await cleanView.unmount()

      const dirtyView = await render(
        <GuardHarness isDirty onDiscard={onDiscard} onBackFallback={onBackFallback} />,
      )

      // Simulate React Navigation beforeRemove
      const preventDefault = jest.fn()
      const navAction = { type: 'GO_BACK' }
      await act(async () => {
        beforeRemoveCallback?.({ data: { action: navAction }, preventDefault })
        // Duplicate trigger must not open a second dialog
        beforeRemoveCallback?.({ data: { action: navAction }, preventDefault })
      })
      expect(preventDefault).toHaveBeenCalledTimes(2)
      expect(dirtyView.getByTestId('unsaved-changes-dialog')).toBeTruthy()

      // Stay
      await fireEvent.press(dirtyView.getByTestId('unsaved-changes-dialog-stay'))
      expect(dirtyView.queryByTestId('unsaved-changes-dialog')).toBeNull()
      expect(mockDispatch).not.toHaveBeenCalled()

      // Hardware back opens dialog again
      const backListeners: Array<() => boolean | null | undefined> = []
      jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_ev, cb) => {
        backListeners.push(cb as () => boolean | null | undefined)
        return { remove: jest.fn() }
      })
      await dirtyView.rerender(
        <GuardHarness isDirty onDiscard={onDiscard} onBackFallback={onBackFallback} />,
      )
      await act(async () => {
        beforeRemoveCallback?.({ data: { action: navAction }, preventDefault })
      })
      expect(dirtyView.getByTestId('unsaved-changes-dialog')).toBeTruthy()

      // Discard dispatches pending action once
      await fireEvent.press(dirtyView.getByTestId('unsaved-changes-dialog-discard'))
      expect(onDiscard).toHaveBeenCalledTimes(1)
      expect(mockDispatch).toHaveBeenCalledTimes(1)
      expect(mockDispatch).toHaveBeenCalledWith(navAction)

      await dirtyView.unmount()
      expect(mockRemoveListener).toHaveBeenCalled()
    })

    it('blocks discard and navigation while isSaving=true', async () => {
      const onBackFallback = jest.fn()
      const view = await render(
        <GuardHarness isDirty isSaving onBackFallback={onBackFallback} />,
      )

      const preventDefault = jest.fn()
      await act(async () => {
        beforeRemoveCallback?.({ data: { action: { type: 'GO_BACK' } }, preventDefault })
      })
      expect(preventDefault).toHaveBeenCalledTimes(1)
      expect(view.queryByTestId('unsaved-changes-dialog')).toBeNull()

      await fireEvent.press(view.getByTestId('guard-back'))
      expect(onBackFallback).not.toHaveBeenCalled()
      await view.unmount()
    })
  })

  describe('AppToast (ToastHost + toast store)', () => {
    it('displays variants, replaces previous toast, supports manual dismiss and auto-dismiss', async () => {
      jest.useFakeTimers()
      const view = await render(<ToastHost />)
      expect(view.queryByTestId('app-toast')).toBeNull()

      await act(async () => {
        toast.success('Đã lưu')
      })
      expect(view.getByTestId('app-toast')).toBeTruthy()
      expect(view.getByTestId('app-toast-message').props.children).toBe('Đã lưu')

      // New toast replaces previous one without stacking
      await act(async () => {
        toast.error('Lỗi mạng')
      })
      expect(view.getByTestId('app-toast-message').props.children).toBe('Lỗi mạng')

      // Manual dismiss
      await fireEvent.press(view.getByTestId('app-toast-dismiss'))
      expect(view.queryByTestId('app-toast')).toBeNull()

      // Auto dismiss
      await act(async () => {
        toast.info('Thông tin ngắn', { durationMs: 2000 })
      })
      expect(view.getByTestId('app-toast')).toBeTruthy()
      await act(async () => {
        jest.advanceTimersByTime(2000)
      })
      expect(view.queryByTestId('app-toast')).toBeNull()
      expect(useToastStore.getState().current).toBeNull()
    })
  })

  describe('AppBanner', () => {
    it('renders variants, supports action & dismiss, and does not auto-dismiss', async () => {
      jest.useFakeTimers()
      const onAction = jest.fn()
      const onDismiss = jest.fn()

      const view = await render(
        <AppBanner
          variant="warning"
          title="Chế độ offline"
          message="Dữ liệu sẽ được đồng bộ khi có mạng."
          actionLabel="Thử lại"
          onAction={onAction}
          dismissible
          onDismiss={onDismiss}
        />,
      )

      expect(view.getByTestId('app-banner')).toBeTruthy()
      await act(async () => {
        jest.advanceTimersByTime(10000)
      })
      expect(view.getByTestId('app-banner')).toBeTruthy()

      await fireEvent.press(view.getByTestId('app-banner-action'))
      expect(onAction).toHaveBeenCalledTimes(1)

      await fireEvent.press(view.getByTestId('app-banner-dismiss'))
      expect(onDismiss).toHaveBeenCalledTimes(1)
    })
  })
})
