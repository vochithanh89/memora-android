import { useRouter } from 'expo-router'
import { ArrowLeft, Check, Globe, MapPin } from 'lucide-react-native'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Pressable, Text, View } from 'react-native'
import { ApiError } from '@/api/errors'
import { profileApi } from '@/api/profile.api'
import {
  Button,
  Card,
  IconButton,
  Input,
  PickerModal,
  ScreenContainer,
  UnsavedChangesDialog,
} from '@/components/ui'
import {
  getAvailableTimezones,
  getDeviceTimezone,
  isValidIanaTimezone,
  validateDisplayName,
} from '@/features/profile/constants'
import { useUnsavedChangesGuard } from '@/hooks/useUnsavedChangesGuard'
import { useAuthStore } from '@/stores/auth.store'
import { toast } from '@/stores/toast.store'
import { useThemeColors } from '@/theme'

export default function EditAccountScreen() {
  const router = useRouter()
  const colors = useThemeColors()
  const user = useAuthStore((s) => s.user)
  const setUser = useAuthStore((s) => s.setUser)

  const [name, setName] = useState(user?.name ?? '')
  const [timezone, setTimezone] = useState(user?.timezone ?? getDeviceTimezone())
  const [nameError, setNameError] = useState<string | null>(null)
  const [timezoneError, setTimezoneError] = useState<string | null>(null)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [successMessage, setSuccessMessage] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)

  const [pickerVisible, setPickerVisible] = useState(false)
  const [tzSearch, setTzSearch] = useState('')

  const initialDeviceTzRef = useRef(timezone)
  const saveLockRef = useRef(false)
  const mountedRef = useRef(true)

  const initialName = user?.name ?? ''
  const initialTimezone = user?.timezone ?? initialDeviceTzRef.current
  const isDirty = name !== initialName || timezone !== initialTimezone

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

  const availableTimezones = useMemo(
    () => getAvailableTimezones(user?.timezone),
    [user?.timezone],
  )

  const timezoneOptions = useMemo(
    () =>
      availableTimezones.map((tz) => ({
        value: tz,
        label: tz,
        testID: `edit-account-tz-option-${tz}`,
      })),
    [availableTimezones],
  )

  function handleUseDeviceTimezone() {
    const deviceTz = getDeviceTimezone()
    setTimezone(deviceTz)
    setTimezoneError(null)
    setSubmitError(null)
    setSuccessMessage(null)
  }

  async function handleSave() {
    if (saveLockRef.current || isSubmitting) return

    const nameCheck = validateDisplayName(name)
    const trimmedTz = timezone.trim()
    const tzValid = isValidIanaTimezone(trimmedTz)

    setNameError(nameCheck.valid ? null : nameCheck.error)
    setTimezoneError(tzValid ? null : 'Múi giờ IANA không hợp lệ (ví dụ: Asia/Ho_Chi_Minh).')
    setSubmitError(null)
    setSuccessMessage(null)

    if (!nameCheck.valid || !tzValid) return

    saveLockRef.current = true
    setIsSubmitting(true)

    try {
      const res = await profileApi.updateMe({
        name: nameCheck.value,
        timezone: trimmedTz,
      })
      if (!mountedRef.current) return
      setUser(res.user)
      setName(res.user.name)
      setTimezone(res.user.timezone)
      setSuccessMessage('Đã cập nhật thông tin tài khoản.')
      toast.success('Đã cập nhật thông tin tài khoản.')
    } catch (err) {
      if (!mountedRef.current) return
      setSubmitError(
        err instanceof ApiError
          ? err.message
          : 'Không thể cập nhật thông tin tài khoản. Vui lòng thử lại.',
      )
    } finally {
      saveLockRef.current = false
      if (mountedRef.current) {
        setIsSubmitting(false)
      }
    }
  }

  return (
    <ScreenContainer scrollable keyboardAvoiding>
      <View className="flex-row items-center gap-3">
        <IconButton
          testID="edit-account-back-button"
          accessibilityLabel="Quay lại"
          icon={<ArrowLeft size={20} color={colors.foreground} strokeWidth={2} />}
          onPress={() => guard.handleBackPress(() => router.back())}
        />
        <View className="flex-1">
          <Text className="text-xl font-bold text-foreground">Thông tin tài khoản</Text>
          <Text className="text-xs text-muted">Cập nhật tên hiển thị và múi giờ học tập</Text>
        </View>
      </View>

      <Card className="gap-4">
        <Input
          testID="edit-account-name-input"
          errorTestID="edit-account-name-error"
          label="Tên hiển thị"
          value={name}
          onChangeText={(value) => {
            setName(value)
            setNameError(null)
            setSubmitError(null)
            setSuccessMessage(null)
          }}
          placeholder="Nhập tên hiển thị (1–100 ký tự)"
          maxLength={120}
          editable={!isSubmitting}
          error={nameError ?? undefined}
        />

        <View className="gap-2">
          <View className="flex-row items-center justify-between gap-2">
            <Text className="text-sm font-medium text-foreground">Múi giờ</Text>
            <Text testID="edit-account-current-timezone" className="text-xs text-muted">
              Hiện tại: {user?.timezone ?? '—'}
            </Text>
          </View>

          <Input
            testID="edit-account-timezone-input"
            errorTestID="edit-account-timezone-error"
            value={timezone}
            onChangeText={(value) => {
              setTimezone(value)
              setTimezoneError(null)
              setSubmitError(null)
              setSuccessMessage(null)
            }}
            placeholder="Asia/Ho_Chi_Minh"
            autoCapitalize="none"
            autoCorrect={false}
            editable={!isSubmitting}
            error={timezoneError ?? undefined}
          />

          <View className="flex-row gap-2">
            <View className="flex-1">
              <Button
                testID="edit-account-device-tz-button"
                title="Múi giờ thiết bị"
                variant="outline"
                size="sm"
                disabled={isSubmitting}
                leftIcon={<MapPin size={15} color={colors.foreground} strokeWidth={2} />}
                onPress={handleUseDeviceTimezone}
              />
            </View>
            <View className="flex-1">
              <Button
                testID="edit-account-pick-tz-button"
                title="Chọn từ danh sách"
                variant="secondary"
                size="sm"
                disabled={isSubmitting}
                leftIcon={<Globe size={15} color={colors.primary} strokeWidth={2} />}
                onPress={() => {
                  setTzSearch('')
                  setPickerVisible(true)
                }}
              />
            </View>
          </View>
        </View>
      </Card>

      {submitError ? (
        <Card testID="edit-account-submit-error" variant="soft" className="border-destructive">
          <Text className="text-sm text-destructive">{submitError}</Text>
        </Card>
      ) : null}

      {successMessage ? (
        <Card testID="edit-account-submit-success" variant="soft">
          <Text className="text-sm font-medium text-success">{successMessage}</Text>
        </Card>
      ) : null}

      <Button
        testID="edit-account-save-button"
        title="Lưu thay đổi"
        variant="primary"
        loading={isSubmitting}
        disabled={isSubmitting}
        leftIcon={<Check size={18} color={colors.primaryForeground} strokeWidth={2} />}
        onPress={() => void handleSave()}
      />

      <PickerModal
        visible={pickerVisible}
        testID="edit-account-tz-modal"
        backdropTestID="edit-account-tz-modal-backdrop"
        closeTestID="edit-account-tz-modal-close"
        searchTestID="edit-account-tz-search"
        title="Chọn múi giờ (IANA)"
        options={timezoneOptions}
        selectedValue={timezone.trim()}
        searchable
        searchQuery={tzSearch}
        onSearchChange={setTzSearch}
        searchPlaceholder="Tìm múi giờ..."
        onSelect={(item) => {
          setTimezone(item)
          setTimezoneError(null)
          setSubmitError(null)
          setSuccessMessage(null)
        }}
        onClose={() => setPickerVisible(false)}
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
