import { ConfirmDialog } from './ConfirmDialog'

export type UnsavedChangesDialogProps = {
  visible: boolean
  title?: string
  message?: string
  stayText?: string
  discardText?: string
  loading?: boolean
  testID?: string
  onStay: () => void
  onDiscard: () => void
}

export function UnsavedChangesDialog({
  visible,
  title = 'Bạn có thay đổi chưa được lưu',
  message = 'Nếu rời khỏi trang này, những thay đổi của bạn sẽ bị mất.',
  stayText = 'Ở lại',
  discardText = 'Bỏ thay đổi',
  loading = false,
  testID = 'unsaved-changes-dialog',
  onStay,
  onDiscard,
}: UnsavedChangesDialogProps) {
  return (
    <ConfirmDialog
      visible={visible}
      testID={testID}
      confirmTestID={`${testID}-discard`}
      cancelTestID={`${testID}-stay`}
      title={title}
      message={message}
      confirmText={discardText}
      cancelText={stayText}
      variant="destructive"
      loading={loading}
      onConfirm={onDiscard}
      onCancel={onStay}
      onRequestClose={onStay}
    />
  )
}
