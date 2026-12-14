import { useRouter } from 'expo-router'
import { ArrowLeft, KeyRound } from 'lucide-react-native'
import { useEffect, useRef, useState } from 'react'
import { Text, View } from 'react-native'
import { profileApi } from '@/api/profile.api'
import {
  Button,
  Card,
  IconButton,
  Input,
  ScreenContainer,
  UnsavedChangesDialog,
} from '@/components/ui'
import {
  mapChangePasswordError,
  validateChangePasswordForm,
  type ChangePasswordValidationErrors,
} from '@/features/profile/constants'
import { useUnsavedChangesGuard } from '@/hooks/useUnsavedChangesGuard'
import { tokenStorage } from '@/services/token-storage'
import { useAuthStore } from '@/stores/auth.store'
import { toast } from '@/stores/toast.store'
import { useThemeColors } from '@/theme'

export default function ChangePasswordScreen() {
  const router = useRouter()
  const colors = useThemeColors()
  const user = useAuthStore((s) => s.user)
  const hasPassword = user?.hasPassword ?? true

  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [fieldErrors, setFieldErrors] = useState<ChangePasswordValidationErrors>({})
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [successMessage, setSuccessMessage] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)

  const submitLockRef = useRef(false)
  const mountedRef = useRef(true)

  const isDirty =
    currentPassword.length > 0 || newPassword.length > 0 || confirmPassword.length > 0

  const guard = useUnsavedChangesGuard({
    isDirty,
    isSaving: isSubmitting,
  })

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

  async function handleSubmit() {
    if (submitLockRef.current || isSubmitting) return

    setSubmitError(null)
    setSuccessMessage(null)

    const validation = validateChangePasswordForm({
      hasPassword,
      currentPassword,
      newPassword,
      confirmPassword,
    })

    if (!validation.valid) {
      setFieldErrors(validation.errors)
      return
    }

    setFieldErrors({})
    submitLockRef.current = true
    setIsSubmitting(true)

    try {
      const refreshToken = await tokenStorage.getRefreshToken()
      await profileApi.changePassword({
        ...(hasPassword ? { currentPassword } : {}),
        newPassword,
        ...(refreshToken ? { refreshToken } : {}),
      })

      if (!mountedRef.current) return
      setCurrentPassword('')
      setNewPassword('')
      setConfirmPassword('')
      setFieldErrors({})
      const msg = hasPassword
        ? 'Đổi mật khẩu thành công. Phiên đăng nhập trên thiết bị này vẫn được giữ nguyên.'
        : 'Đặt mật khẩu thành công. Bạn có thể dùng mật khẩu này cho các lần đăng nhập sau.'
      setSuccessMessage(msg)
      toast.success(msg)
    } catch (err) {
      if (!mountedRef.current) return
      setSubmitError(mapChangePasswordError(err))
    } finally {
      submitLockRef.current = false
      if (mountedRef.current) {
        setIsSubmitting(false)
      }
    }
  }

  return (
    <ScreenContainer scrollable keyboardAvoiding>
      <View className="flex-row items-center gap-3">
        <IconButton
          testID="change-password-back-button"
          accessibilityLabel="Quay lại"
          icon={<ArrowLeft size={20} color={colors.foreground} strokeWidth={2} />}
          onPress={() => guard.handleBackPress(() => router.back())}
        />
        <View className="flex-1">
          <Text testID="change-password-title" className="text-xl font-bold text-foreground">
            {hasPassword ? 'Đổi mật khẩu' : 'Đặt mật khẩu lần đầu'}
          </Text>
          <Text className="text-xs text-muted">
            {hasPassword
              ? 'Mật khẩu mới từ 8–128 ký tự; các thiết bị khác sẽ được đăng xuất'
              : 'Tài khoản của bạn chưa có mật khẩu. Hãy đặt mật khẩu từ 8–128 ký tự'}
          </Text>
        </View>
      </View>

      <Card className="gap-4">
        {hasPassword ? (
          <Input
            testID="change-password-current-input"
            errorTestID="change-password-current-error"
            toggleTestID="change-password-current-toggle"
            label="Mật khẩu hiện tại"
            value={currentPassword}
            onChangeText={(value) => {
              setCurrentPassword(value)
              setSubmitError(null)
              setSuccessMessage(null)
              if (fieldErrors.currentPassword) {
                setFieldErrors((prev) => ({ ...prev, currentPassword: undefined }))
              }
            }}
            isPassword
            autoCapitalize="none"
            autoCorrect={false}
            placeholder="Nhập mật khẩu hiện tại"
            editable={!isSubmitting}
            error={fieldErrors.currentPassword}
          />
        ) : null}

        <Input
          testID="change-password-new-input"
          errorTestID="change-password-new-error"
          toggleTestID="change-password-new-toggle"
          label="Mật khẩu mới"
          value={newPassword}
          onChangeText={(value) => {
            setNewPassword(value)
            setSubmitError(null)
            setSuccessMessage(null)
            if (fieldErrors.newPassword) {
              setFieldErrors((prev) => ({ ...prev, newPassword: undefined }))
            }
          }}
          isPassword
          autoCapitalize="none"
          autoCorrect={false}
          placeholder="Ít nhất 8 ký tự"
          editable={!isSubmitting}
          error={fieldErrors.newPassword}
        />

        <Input
          testID="change-password-confirm-input"
          errorTestID="change-password-confirm-error"
          toggleTestID="change-password-confirm-toggle"
          label="Xác nhận mật khẩu mới"
          value={confirmPassword}
          onChangeText={(value) => {
            setConfirmPassword(value)
            setSubmitError(null)
            setSuccessMessage(null)
            if (fieldErrors.confirmPassword) {
              setFieldErrors((prev) => ({ ...prev, confirmPassword: undefined }))
            }
          }}
          isPassword
          autoCapitalize="none"
          autoCorrect={false}
          placeholder="Nhập lại mật khẩu mới"
          editable={!isSubmitting}
          error={fieldErrors.confirmPassword}
        />
      </Card>

      {submitError ? (
        <Card testID="change-password-submit-error" variant="soft" className="border-destructive">
          <Text className="text-sm text-destructive">{submitError}</Text>
        </Card>
      ) : null}

      {successMessage ? (
        <Card testID="change-password-submit-success" variant="soft">
          <Text className="text-sm font-medium text-success">{successMessage}</Text>
        </Card>
      ) : null}

      <Button
        testID="change-password-submit-button"
        title={hasPassword ? 'Cập nhật mật khẩu' : 'Đặt mật khẩu'}
        variant="primary"
        loading={isSubmitting}
        disabled={isSubmitting}
        leftIcon={<KeyRound size={18} color={colors.primaryForeground} strokeWidth={2} />}
        onPress={() => void handleSubmit()}
      />
      <UnsavedChangesDialog
        visible={guard.showDialog}
        loading={isSubmitting}
        onStay={guard.stay}
        onDiscard={() => guard.confirmDiscard(() => router.back())}
      />
    </ScreenContainer>
  )
}
