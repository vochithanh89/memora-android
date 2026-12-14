import { Modal, Pressable, Text, View } from 'react-native'
import { Button } from './Button'

export type ConfirmDialogVariant = 'default' | 'destructive'

export type ConfirmDialogProps = {
  visible: boolean
  title: string
  message: string
  confirmText?: string
  cancelText?: string
  variant?: ConfirmDialogVariant
  loading?: boolean
  testID?: string
  confirmTestID?: string
  cancelTestID?: string
  onConfirm: () => void
  onCancel: () => void
  onRequestClose?: () => void
}

export function ConfirmDialog({
  visible,
  title,
  message,
  confirmText = 'Xác nhận',
  cancelText = 'Hủy',
  variant = 'default',
  loading = false,
  testID = 'confirm-dialog',
  confirmTestID = 'confirm-dialog-confirm',
  cancelTestID = 'confirm-dialog-cancel',
  onConfirm,
  onCancel,
  onRequestClose,
}: ConfirmDialogProps) {
  function handleClose() {
    if (loading) return
    if (onRequestClose) {
      onRequestClose()
    } else {
      onCancel()
    }
  }

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={handleClose}
    >
      <Pressable
        testID={`${testID}-backdrop`}
        accessibilityRole="button"
        accessibilityLabel="Đóng hộp thoại"
        onPress={handleClose}
        className="flex-1 items-center justify-center bg-foreground/45 px-5"
      >
        <Pressable
          testID={testID}
          accessibilityRole="alert"
          accessibilityViewIsModal
          onPress={(e) => e.stopPropagation()}
          className="w-full max-w-md gap-4 rounded-2xl border border-border bg-surface p-5"
        >
          <View className="gap-1.5">
            <Text testID={`${testID}-title`} className="text-lg font-bold text-foreground">
              {title}
            </Text>
            <Text testID={`${testID}-message`} className="text-sm leading-5 text-muted">
              {message}
            </Text>
          </View>

          <View className="flex-row gap-3 pt-1">
            <View className="flex-1">
              <Button
                testID={cancelTestID}
                title={cancelText}
                variant="outline"
                disabled={loading}
                onPress={onCancel}
              />
            </View>
            <View className="flex-1">
              <Button
                testID={confirmTestID}
                title={confirmText}
                variant={variant === 'destructive' ? 'destructive' : 'primary'}
                loading={loading}
                disabled={loading}
                onPress={() => {
                  if (!loading) {
                    onConfirm()
                  }
                }}
              />
            </View>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  )
}
