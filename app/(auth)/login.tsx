import { Link } from 'expo-router'
import { useEffect, useRef, useState } from 'react'
import {
  ActivityIndicator,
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
import { APP_INFO, ENV } from '@/constants/env'
import {
  mapAuthErrorMessage,
  validateLoginInput,
  type LoginFieldErrors,
} from '@/features/auth/validation'
import { signInWithGoogleNative } from '@/services/google-auth'
import { useAuthStore } from '@/stores/auth.store'
import { useThemeColors } from '@/theme'

export default function LoginScreen() {
  const colors = useThemeColors()
  const login = useAuthStore((s) => s.login)
  const loginWithGoogle = useAuthStore((s) => s.loginWithGoogle)
  const storeLoading = useAuthStore((s) => s.isLoading)

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isGoogleSubmitting, setIsGoogleSubmitting] = useState(false)
  const [isResending, setIsResending] = useState(false)
  const [fieldErrors, setFieldErrors] = useState<LoginFieldErrors>({})
  const [statusMessage, setStatusMessage] = useState<string | null>(null)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [needsVerification, setNeedsVerification] = useState(false)
  const [resendCooldown, setResendCooldown] = useState(0)

  const submitLockRef = useRef(false)
  const busy = isSubmitting || isGoogleSubmitting || storeLoading

  useEffect(() => {
    if (resendCooldown <= 0) return
    const timer = setTimeout(() => setResendCooldown((s) => s - 1), 1000)
    return () => clearTimeout(timer)
  }, [resendCooldown])

  async function handleLogin() {
    if (submitLockRef.current || busy) return

    setErrorMessage(null)
    setStatusMessage(null)
    setNeedsVerification(false)

    const validation = validateLoginInput({ email, password })
    if (!validation.valid) {
      setFieldErrors(validation.errors)
      return
    }

    setFieldErrors({})
    submitLockRef.current = true
    setIsSubmitting(true)

    try {
      await login(validation.data.email, validation.data.password)
    } catch (err) {
      if (err instanceof ApiError && err.code === 'email_not_verified') {
        setNeedsVerification(true)
      }
      if (err instanceof ApiError && err.fields) {
        setFieldErrors({
          email: err.fields.email,
          password: err.fields.password,
        })
      }
      setErrorMessage(mapAuthErrorMessage(err, 'Đăng nhập thất bại. Vui lòng thử lại.'))
    } finally {
      submitLockRef.current = false
      setIsSubmitting(false)
    }
  }

  async function handleGoogleLogin() {
    if (submitLockRef.current || busy) return

    setErrorMessage(null)
    setStatusMessage(null)
    setNeedsVerification(false)
    setFieldErrors({})
    submitLockRef.current = true
    setIsGoogleSubmitting(true)

    try {
      const result = await signInWithGoogleNative(ENV.googleWebClientId)
      if (result.status === 'cancelled') {
        return
      }
      const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone
      await loginWithGoogle(result.idToken, timezone)
    } catch (err) {
      setErrorMessage(mapAuthErrorMessage(err, 'Đăng nhập Google thất bại. Vui lòng thử lại.'))
    } finally {
      submitLockRef.current = false
      setIsGoogleSubmitting(false)
    }
  }

  async function handleResendVerification() {
    const trimmedEmail = email.trim()
    if (!trimmedEmail || isResending || resendCooldown > 0) return
    setIsResending(true)
    setErrorMessage(null)
    try {
      await authApi.resendVerification({ email: trimmedEmail, platform: 'mobile' })
      setStatusMessage('Đã gửi lại email xác thực. Vui lòng kiểm tra hộp thư.')
      setResendCooldown(60)
    } catch (err) {
      setErrorMessage(mapAuthErrorMessage(err, 'Không thể gửi lại email xác thực.'))
    } finally {
      setIsResending(false)
    }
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
                Đăng nhập
              </Text>
              <Text className="text-sm text-muted">
                Chào mừng bạn quay lại hành trình học từ vựng thông minh.
              </Text>
            </View>

            <View className="gap-4">
              <View className="gap-1.5">
                <Text className="text-sm font-medium text-foreground">
                  Email
                </Text>
                <TextInput
                  testID="login-email-input"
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
                  editable={!busy}
                  className="rounded-xl border border-border bg-surface px-4 py-3.5 text-base text-foreground"
                />
                {fieldErrors.email ? (
                  <Text testID="login-email-error" className="text-xs font-medium text-destructive">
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
                    testID="login-password-input"
                    value={password}
                    onChangeText={(value) => {
                      setPassword(value)
                      if (fieldErrors.password) {
                        setFieldErrors((prev) => ({ ...prev, password: undefined }))
                      }
                    }}
                    placeholder="Nhập mật khẩu"
                    placeholderTextColor={colors.muted}
                    secureTextEntry={!showPassword}
                    autoCapitalize="none"
                    editable={!busy}
                    className="flex-1 px-4 py-3.5 text-base text-foreground"
                  />
                  <Pressable
                    testID="login-toggle-password"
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
                    testID="login-password-error"
                    className="text-xs font-medium text-destructive"
                  >
                    {fieldErrors.password}
                  </Text>
                ) : null}
              </View>
            </View>

            {errorMessage || needsVerification ? (
              <View
                testID="login-error-banner"
                className="gap-2 rounded-xl border border-destructive/30 bg-destructive/10 p-3.5"
              >
                {errorMessage ? (
                  <Text className="text-sm font-medium text-destructive">{errorMessage}</Text>
                ) : null}
                {needsVerification ? (
                  <Pressable
                    testID="login-resend-verification"
                    onPress={() => void handleResendVerification()}
                    disabled={isResending || resendCooldown > 0}
                    className="self-start rounded-lg bg-destructive px-3 py-1.5 active:opacity-80 disabled:opacity-50"
                  >
                    <Text className="text-xs font-semibold text-white">
                      {isResending
                        ? 'Đang gửi...'
                        : resendCooldown > 0
                          ? `Gửi lại (${resendCooldown}s)`
                          : 'Gửi lại email xác thực'}
                    </Text>
                  </Pressable>
                ) : null}
              </View>
            ) : null}

            {statusMessage ? (
              <View
                testID="login-status-banner"
                className="rounded-xl border border-success/30 bg-success/10 p-3.5"
              >
                <Text className="text-sm font-medium text-success">{statusMessage}</Text>
              </View>
            ) : null}

            <View className="items-end">
              <Link testID="login-forgot-password-link" href="/(auth)/forgot-password" asChild>
                <Pressable
                  hitSlop={8}
                  accessibilityRole="link"
                  className="rounded-md px-1 py-0.5 active:opacity-70"
                >
                  <Text className="text-sm font-medium text-primary">Quên mật khẩu?</Text>
                </Pressable>
              </Link>
            </View>

            <Pressable
              testID="login-submit-button"
              onPress={() => void handleLogin()}
              disabled={busy}
              className="items-center rounded-xl bg-primary px-4 py-3.5 active:opacity-80 disabled:opacity-50"
            >
              {busy ? (
                <ActivityIndicator color={colors.primaryForeground} />
              ) : (
                <Text className="text-base font-semibold text-primary-foreground">Đăng nhập</Text>
              )}
            </Pressable>

            <View className="flex-row items-center gap-3">
              <View className="h-px flex-1 bg-border" />
              <Text className="text-xs font-medium text-muted">Hoặc</Text>
              <View className="h-px flex-1 bg-border" />
            </View>

            <Button
              testID="login-google-button"
              title="Tiếp tục với Google"
              variant="outline"
              size="md"
              loading={isGoogleSubmitting}
              disabled={busy}
              onPress={() => void handleGoogleLogin()}
            />

            <View className="flex-row items-center justify-center gap-1 pt-1">
              <Text className="text-sm text-muted">Chưa có tài khoản?</Text>
              <Link testID="login-register-link" href="/(auth)/register" asChild>
                <Pressable
                  hitSlop={8}
                  accessibilityRole="link"
                  className="rounded-md px-1 py-0.5 active:opacity-70"
                >
                  <Text className="text-sm font-semibold text-primary">Đăng ký ngay</Text>
                </Pressable>
              </Link>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  )
}
