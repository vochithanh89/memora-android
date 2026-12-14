import { Link, useRouter } from 'expo-router'
import { useEffect, useRef, useState } from 'react'
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { authApi } from '@/api/auth.api'
import { ApiError } from '@/api/errors'
import { Button } from '@/components/ui'
import { APP_INFO } from '@/constants/env'
import {
  mapAuthErrorMessage,
  validateRegisterInput,
  type RegisterFieldErrors,
} from '@/features/auth/validation'
import { useThemeColors } from '@/theme'

function getDeviceTimezone(): string | undefined {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone
    return typeof tz === 'string' && tz.length > 0 ? tz : undefined
  } catch {
    return undefined
  }
}

export default function RegisterScreen() {
  const colors = useThemeColors()
  const router = useRouter()

  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)

  const [isSubmitting, setIsSubmitting] = useState(false)
  const [fieldErrors, setFieldErrors] = useState<RegisterFieldErrors>({})
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [registeredEmail, setRegisteredEmail] = useState<string | null>(null)
  const [resendMessage, setResendMessage] = useState<string | null>(null)
  const [cooldownSeconds, setCooldownSeconds] = useState(0)

  const submitLockRef = useRef(false)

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
    if (!registeredEmail || cooldownSeconds > 0) return
    setErrorMessage(null)
    setResendMessage(null)
    try {
      await authApi.resendVerification({ email: registeredEmail, platform: 'mobile' })
      setResendMessage('Đã gửi lại email xác thực. Vui lòng kiểm tra hộp thư.')
      setCooldownSeconds(60)
    } catch (err) {
      setErrorMessage(mapAuthErrorMessage(err, 'Không thể gửi lại email xác thực.'))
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

          <Pressable
            testID="register-go-login-button"
            onPress={() => router.replace('/(auth)/login')}
            className="items-center rounded-xl bg-primary px-4 py-3.5 active:opacity-80"
          >
            <Text className="text-base font-semibold text-primary-foreground">
              Về trang Đăng nhập
            </Text>
          </Pressable>

          <Pressable
            testID="register-resend-button"
            onPress={() => void handleResendVerification()}
            disabled={cooldownSeconds > 0}
            className="items-center rounded-xl border border-border px-4 py-3 active:opacity-80 disabled:opacity-50"
          >
            <Text className="text-sm font-medium text-foreground">
              {cooldownSeconds > 0
                ? `Gửi lại email xác thực (${cooldownSeconds}s)`
                : 'Gửi lại email xác thực'}
            </Text>
          </Pressable>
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
              <View className="gap-1.5">
                <Text className="text-sm font-medium text-foreground">
                  Họ và tên
                </Text>
                <TextInput
                  testID="register-name-input"
                  value={name}
                  onChangeText={(value) => {
                    setName(value)
                    if (fieldErrors.name) setFieldErrors((prev) => ({ ...prev, name: undefined }))
                  }}
                  placeholder="Nguyễn Văn A"
                  placeholderTextColor={colors.muted}
                  editable={!isSubmitting}
                  className="rounded-xl border border-border bg-surface px-4 py-3.5 text-base text-foreground"
                />
                {fieldErrors.name ? (
                  <Text testID="register-name-error" className="text-xs font-medium text-destructive">
                    {fieldErrors.name}
                  </Text>
                ) : null}
              </View>

              <View className="gap-1.5">
                <Text className="text-sm font-medium text-foreground">
                  Email
                </Text>
                <TextInput
                  testID="register-email-input"
                  value={email}
                  onChangeText={(value) => {
                    setEmail(value)
                    if (fieldErrors.email) setFieldErrors((prev) => ({ ...prev, email: undefined }))
                  }}
                  placeholder="name@example.com"
                  placeholderTextColor={colors.muted}
                  autoCapitalize="none"
                  autoCorrect={false}
                  keyboardType="email-address"
                  editable={!isSubmitting}
                  className="rounded-xl border border-border bg-surface px-4 py-3.5 text-base text-foreground"
                />
                {fieldErrors.email ? (
                  <Text testID="register-email-error" className="text-xs font-medium text-destructive">
                    {fieldErrors.email}
                  </Text>
                ) : null}
              </View>

              <View className="gap-1.5">
                <Text className="text-sm font-medium text-foreground">
                  Mật khẩu
                </Text>
                <View className="flex-row items-center rounded-xl border border-border bg-surface pr-2">
                  <TextInput
                    testID="register-password-input"
                    value={password}
                    onChangeText={(value) => {
                      setPassword(value)
                      if (fieldErrors.password) {
                        setFieldErrors((prev) => ({ ...prev, password: undefined }))
                      }
                    }}
                    placeholder="Tối thiểu 8 ký tự"
                    placeholderTextColor={colors.muted}
                    secureTextEntry={!showPassword}
                    autoCapitalize="none"
                    editable={!isSubmitting}
                    className="flex-1 px-4 py-3.5 text-base text-foreground"
                  />
                  <Pressable
                    testID="register-toggle-password"
                    onPress={() => setShowPassword((prev) => !prev)}
                    hitSlop={8}
                    className="rounded-lg px-3 py-2"
                  >
                    <Text className="text-xs font-semibold text-primary">
                      {showPassword ? 'Ẩn' : 'Hiện'}
                    </Text>
                  </Pressable>
                </View>
                {fieldErrors.password ? (
                  <Text
                    testID="register-password-error"
                    className="text-xs font-medium text-destructive"
                  >
                    {fieldErrors.password}
                  </Text>
                ) : null}
              </View>

              <View className="gap-1.5">
                <Text className="text-sm font-medium text-foreground">
                  Xác nhận mật khẩu
                </Text>
                <View className="flex-row items-center rounded-xl border border-border bg-surface pr-2">
                  <TextInput
                    testID="register-confirm-password-input"
                    value={confirmPassword}
                    onChangeText={(value) => {
                      setConfirmPassword(value)
                      if (fieldErrors.confirmPassword) {
                        setFieldErrors((prev) => ({ ...prev, confirmPassword: undefined }))
                      }
                    }}
                    placeholder="Nhập lại mật khẩu"
                    placeholderTextColor={colors.muted}
                    secureTextEntry={!showConfirmPassword}
                    autoCapitalize="none"
                    editable={!isSubmitting}
                    className="flex-1 px-4 py-3.5 text-base text-foreground"
                  />
                  <Pressable
                    testID="register-toggle-confirm-password"
                    onPress={() => setShowConfirmPassword((prev) => !prev)}
                    hitSlop={8}
                    className="rounded-lg px-3 py-2"
                  >
                    <Text className="text-xs font-semibold text-primary">
                      {showConfirmPassword ? 'Ẩn' : 'Hiện'}
                    </Text>
                  </Pressable>
                </View>
                {fieldErrors.confirmPassword ? (
                  <Text
                    testID="register-confirm-password-error"
                    className="text-xs font-medium text-destructive"
                  >
                    {fieldErrors.confirmPassword}
                  </Text>
                ) : null}
              </View>
            </View>

            {errorMessage ? (
              <View
                testID="register-error-banner"
                className="rounded-xl border border-destructive/30 bg-destructive/10 p-3.5"
              >
                <Text className="text-sm font-medium text-destructive">{errorMessage}</Text>
              </View>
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
