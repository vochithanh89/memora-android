import { Link, useRouter } from 'expo-router'
import { useEffect, useRef, useState } from 'react'
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  View,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { authApi } from '@/api/auth.api'
import { ApiError } from '@/api/errors'
import { AppBanner, Button, Input } from '@/components/ui'
import { APP_INFO } from '@/constants/env'
import {
  mapAuthErrorMessage,
  validateRegisterInput,
  type RegisterFieldErrors,
} from '@/features/auth/validation'

function getDeviceTimezone(): string | undefined {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone
    return typeof tz === 'string' && tz.length > 0 ? tz : undefined
  } catch {
    return undefined
  }
}

export default function RegisterScreen() {
  const router = useRouter()

  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')

  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isResending, setIsResending] = useState(false)
  const [fieldErrors, setFieldErrors] = useState<RegisterFieldErrors>({})
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [registeredEmail, setRegisteredEmail] = useState<string | null>(null)
  const [resendMessage, setResendMessage] = useState<string | null>(null)
  const [cooldownSeconds, setCooldownSeconds] = useState(0)

  const submitLockRef = useRef(false)
  const resendLockRef = useRef(false)

  useEffect(() => {
    if (cooldownSeconds <= 0) return
    const timer = setTimeout(() => setCooldownSeconds((s) => s - 1), 1000)
    return () => clearTimeout(timer)
  }, [cooldownSeconds])

  async function handleRegister() {
    if (submitLockRef.current || isSubmitting) return

    setErrorMessage(null)

    const validation = validateRegisterInput({
      name,
      email,
      password,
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
      const res = await authApi.register({
        name: validation.data.name,
        email: validation.data.email,
        password: validation.data.password,
        timezone: getDeviceTimezone(),
        platform: 'mobile',
      })
      setRegisteredEmail(res.user.email)
      setCooldownSeconds(60)
    } catch (err) {
      if (err instanceof ApiError && err.fields) {
        setFieldErrors({
          name: err.fields.name,
          email: err.fields.email,
          password: err.fields.password,
        })
      }
      setErrorMessage(mapAuthErrorMessage(err, 'Đăng ký thất bại. Vui lòng thử lại.'))
    } finally {
      submitLockRef.current = false
      setIsSubmitting(false)
    }
  }

  async function handleResendVerification() {
    if (!registeredEmail || cooldownSeconds > 0 || resendLockRef.current || isResending) return
    resendLockRef.current = true
    setIsResending(true)
    setErrorMessage(null)
    setResendMessage(null)
    try {
      await authApi.resendVerification({ email: registeredEmail, platform: 'mobile' })
      setResendMessage('Đã gửi lại email xác thực. Vui lòng kiểm tra hộp thư.')
      setCooldownSeconds(60)
    } catch (err) {
      setErrorMessage(mapAuthErrorMessage(err, 'Không thể gửi lại email xác thực.'))
    } finally {
      resendLockRef.current = false
      setIsResending(false)
    }
  }

  if (registeredEmail) {
    return (
      <SafeAreaView className="flex-1 bg-background px-6 py-8">
        <View className="flex-1 justify-center gap-5">
          <View className="self-start rounded-full bg-success/10 px-3 py-1">
            <Text className="text-xs font-semibold text-success">Đăng ký thành công</Text>
          </View>

          <Text testID="register-success-title" className="text-2xl font-bold text-foreground">
            Kiểm tra email để xác thực tài khoản
          </Text>

          <Text className="text-sm leading-6 text-muted">
            Chúng tôi đã gửi liên kết xác thực tới{' '}
            <Text className="font-semibold text-foreground">
              {registeredEmail}
            </Text>
            . Sau khi bấm vào liên kết trong email, bạn có thể quay lại đăng nhập.
          </Text>

          {resendMessage ? (
            <Text className="text-sm font-medium text-success">{resendMessage}</Text>
          ) : null}
          {errorMessage ? (
            <Text className="text-sm font-medium text-destructive">{errorMessage}</Text>
          ) : null}

          <Button
            testID="register-go-login-button"
            title="Về trang Đăng nhập"
            variant="primary"
            size="md"
            onPress={() => router.replace('/(auth)/login')}
          />

          <Button
            testID="register-resend-button"
            title={
              isResending
                ? 'Đang gửi lại...'
                : cooldownSeconds > 0
                  ? `Gửi lại email xác thực (${cooldownSeconds}s)`
                  : 'Gửi lại email xác thực'
            }
            variant="outline"
            size="md"
            loading={isResending}
            disabled={cooldownSeconds > 0 || isResending}
            onPress={() => void handleResendVerification()}
          />
        </View>
      </SafeAreaView>
    )
  }

  return (
    <SafeAreaView className="flex-1 bg-background">
      <KeyboardAvoidingView
        className="flex-1"
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <ScrollView
          contentContainerClassName="flex-grow justify-center px-6 py-8"
          keyboardShouldPersistTaps="handled"
        >
          <View className="gap-5">
            <View className="gap-2">
              <View className="self-start rounded-full bg-primary/10 px-3 py-1">
                <Text className="text-xs font-semibold text-primary">{APP_INFO.name}</Text>
              </View>
              <Text className="text-3xl font-bold text-foreground">
                Tạo tài khoản
              </Text>
              <Text className="text-sm text-muted">
                Đăng ký tài khoản MEMORA để bắt đầu lưu bộ từ và ôn tập.
              </Text>
            </View>

            <View className="gap-4">
              <Input
                testID="register-name-input"
                label="Họ và tên"
                value={name}
                onChangeText={(value) => {
                  setName(value)
                  if (fieldErrors.name) setFieldErrors((prev) => ({ ...prev, name: undefined }))
                }}
                placeholder="Nguyễn Văn A"
                editable={!isSubmitting}
                error={fieldErrors.name}
                errorTestID="register-name-error"
              />

              <Input
                testID="register-email-input"
                label="Email"
                value={email}
                onChangeText={(value) => {
                  setEmail(value)
                  if (fieldErrors.email) setFieldErrors((prev) => ({ ...prev, email: undefined }))
                }}
                placeholder="name@example.com"
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="email-address"
                editable={!isSubmitting}
                error={fieldErrors.email}
                errorTestID="register-email-error"
              />

              <Input
                testID="register-password-input"
                label="Mật khẩu"
                value={password}
                onChangeText={(value) => {
                  setPassword(value)
                  if (fieldErrors.password) {
                    setFieldErrors((prev) => ({ ...prev, password: undefined }))
                  }
                }}
                placeholder="Tối thiểu 8 ký tự"
                isPassword
                toggleTestID="register-toggle-password"
                autoCapitalize="none"
                editable={!isSubmitting}
                error={fieldErrors.password}
                errorTestID="register-password-error"
              />

              <Input
                testID="register-confirm-password-input"
                label="Xác nhận mật khẩu"
                value={confirmPassword}
                onChangeText={(value) => {
                  setConfirmPassword(value)
                  if (fieldErrors.confirmPassword) {
                    setFieldErrors((prev) => ({ ...prev, confirmPassword: undefined }))
                  }
                }}
                placeholder="Nhập lại mật khẩu"
                isPassword
                toggleTestID="register-toggle-confirm-password"
                autoCapitalize="none"
                editable={!isSubmitting}
                error={fieldErrors.confirmPassword}
                errorTestID="register-confirm-password-error"
              />
            </View>

            {errorMessage ? (
              <AppBanner testID="register-error-banner" variant="error" message={errorMessage} />
            ) : null}

            <Button
              testID="register-submit-button"
              title="Đăng ký"
              variant="primary"
              size="md"
              loading={isSubmitting}
              disabled={isSubmitting}
              onPress={() => void handleRegister()}
            />

            <View className="flex-row items-center justify-center gap-1 pt-1">
              <Text className="text-sm text-muted">Đã có tài khoản?</Text>
              <Link testID="register-login-link" href="/(auth)/login" asChild>
                <Pressable
                  hitSlop={8}
                  accessibilityRole="link"
                  className="rounded-md px-1 py-0.5 active:opacity-70"
                >
                  <Text className="text-sm font-semibold text-primary">Đăng nhập</Text>
                </Pressable>
              </Link>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  )
}
