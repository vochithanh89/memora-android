import * as Linking from 'expo-linking'
import { Link, useLocalSearchParams, useRouter } from 'expo-router'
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
import { APP_INFO } from '@/constants/env'
import { createUrlDeduplicator, parseResetPasswordToken } from '@/features/auth/deep-link'
import {
  mapAuthErrorMessage,
  validateResetPasswordInput,
  type ResetPasswordFieldErrors,
} from '@/features/auth/validation'
import { useThemeColors } from '@/theme'

export default function ResetPasswordScreen() {
  const colors = useThemeColors()
  const router = useRouter()
  const params = useLocalSearchParams<{ token?: string | string[] }>()
  const paramToken = Array.isArray(params.token) ? params.token[0] : params.token

  const [token, setToken] = useState(
    typeof paramToken === 'string' ? paramToken.trim() : '',
  )
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isSuccess, setIsSuccess] = useState(false)
  const [fieldErrors, setFieldErrors] = useState<ResetPasswordFieldErrors>({})
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const submitLockRef = useRef(false)
  const urlDedupRef = useRef(createUrlDeduplicator())

  useEffect(() => {
    if (typeof paramToken === 'string' && paramToken.trim().length > 0) {
      const clean = paramToken.trim()
      if (urlDedupRef.current.markIfNew(clean)) {
        setToken(clean)
      }
      return
    }

    let cancelled = false

    void Linking.getInitialURL().then((initialUrl) => {
      if (cancelled) return
      const parsed = parseResetPasswordToken(initialUrl)
      if (parsed && urlDedupRef.current.markIfNew(parsed)) {
        setToken(parsed)
      }
    })

    const sub = Linking.addEventListener('url', ({ url }) => {
      const parsed = parseResetPasswordToken(url)
      if (parsed && urlDedupRef.current.markIfNew(parsed)) {
        setToken(parsed)
      }
    })

    return () => {
      cancelled = true
      sub.remove()
    }
  }, [paramToken])

  async function handleSubmit() {
    if (submitLockRef.current || isSubmitting) return

    setErrorMessage(null)

    const validation = validateResetPasswordInput({
      token,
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
      await authApi.resetPassword({
        token: validation.data.token,
        password: validation.data.password,
      })
      setIsSuccess(true)
    } catch (err) {
      if (err instanceof ApiError && err.fields) {
        setFieldErrors({
          token: err.fields.token,
          password: err.fields.password,
        })
      }
      setErrorMessage(
        mapAuthErrorMessage(err, 'Không thể đặt lại mật khẩu. Vui lòng thử lại.'),
      )
    } finally {
      submitLockRef.current = false
      setIsSubmitting(false)
    }
  }

  if (isSuccess) {
    return (
      <SafeAreaView className="flex-1 bg-background px-6 py-8">
        <View className="flex-1 justify-center gap-5">
          <View className="self-start rounded-full bg-success/10 px-3 py-1">
            <Text className="text-xs font-semibold text-success">Đặt lại mật khẩu thành công</Text>
          </View>
          <Text
            testID="reset-success-title"
            className="text-2xl font-bold text-foreground"
          >
            Mật khẩu đã được cập nhật
          </Text>
          <Text className="text-sm leading-6 text-muted">
            Mọi phiên đăng nhập cũ đã được đăng xuất. Vui lòng đăng nhập lại bằng mật khẩu mới.
          </Text>
          <Pressable
            testID="reset-go-login-button"
            onPress={() => router.replace('/(auth)/login')}
            className="items-center rounded-xl bg-primary px-4 py-3.5 active:opacity-80"
          >
            <Text className="text-base font-semibold text-primary-foreground">
              Về trang Đăng nhập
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
                Đặt lại mật khẩu
              </Text>
              <Text className="text-sm text-muted">
                Nhập mật khẩu mới cho tài khoản của bạn.
              </Text>
            </View>

            <View className="gap-4">
              <View className="gap-1.5">
                <Text className="text-sm font-medium text-foreground">
                  Mã đặt lại mật khẩu
                </Text>
                <TextInput
                  testID="reset-token-input"
                  value={token}
                  onChangeText={(value) => {
                    setToken(value)
                    if (fieldErrors.token) {
                      setFieldErrors((prev) => ({ ...prev, token: undefined }))
                    }
                  }}
                  placeholder="Dán token từ email"
                  placeholderTextColor={colors.muted}
                  autoCapitalize="none"
                  autoCorrect={false}
                  editable={!isSubmitting}
                  accessibilityLabel="Mã đặt lại mật khẩu"
                  className="rounded-xl border border-border bg-surface px-4 py-3.5 text-base text-foreground"
                />
                {fieldErrors.token ? (
                  <Text testID="reset-token-error" className="text-xs font-medium text-destructive">
                    {fieldErrors.token}
                  </Text>
                ) : null}
              </View>

              <View className="gap-1.5">
                <Text className="text-sm font-medium text-foreground">
                  Mật khẩu mới
                </Text>
                <View className="flex-row items-center rounded-xl border border-border bg-surface pr-2">
                  <TextInput
                    testID="reset-password-input"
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
                    accessibilityLabel="Mật khẩu mới"
                    className="flex-1 px-4 py-3.5 text-base text-foreground"
                  />
                  <Pressable
                    testID="reset-toggle-password"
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
                    testID="reset-password-error"
                    className="text-xs font-medium text-destructive"
                  >
                    {fieldErrors.password}
                  </Text>
                ) : null}
              </View>

              <View className="gap-1.5">
                <Text className="text-sm font-medium text-foreground">
                  Xác nhận mật khẩu mới
                </Text>
                <View className="flex-row items-center rounded-xl border border-border bg-surface pr-2">
                  <TextInput
                    testID="reset-confirm-password-input"
                    value={confirmPassword}
                    onChangeText={(value) => {
                      setConfirmPassword(value)
                      if (fieldErrors.confirmPassword) {
                        setFieldErrors((prev) => ({ ...prev, confirmPassword: undefined }))
                      }
                    }}
                    placeholder="Nhập lại mật khẩu mới"
                    placeholderTextColor={colors.muted}
                    secureTextEntry={!showConfirmPassword}
                    autoCapitalize="none"
                    editable={!isSubmitting}
                    accessibilityLabel="Xác nhận mật khẩu mới"
                    className="flex-1 px-4 py-3.5 text-base text-foreground"
                  />
                  <Pressable
                    testID="reset-toggle-confirm-password"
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
                    testID="reset-confirm-password-error"
                    className="text-xs font-medium text-destructive"
                  >
                    {fieldErrors.confirmPassword}
                  </Text>
                ) : null}
              </View>
            </View>

            {errorMessage ? (
              <View
                testID="reset-error-banner"
                className="rounded-xl border border-destructive/30 bg-destructive/10 p-3.5"
              >
                <Text className="text-sm font-medium text-destructive">{errorMessage}</Text>
              </View>
            ) : null}

            <Pressable
              testID="reset-submit-button"
              onPress={() => void handleSubmit()}
              disabled={isSubmitting}
              className="items-center rounded-xl bg-primary px-4 py-3.5 active:opacity-80 disabled:opacity-50"
            >
              {isSubmitting ? (
                <ActivityIndicator color={colors.primaryForeground} />
              ) : (
                <Text className="text-base font-semibold text-primary-foreground">
                  Cập nhật mật khẩu
                </Text>
              )}
            </Pressable>

            <View className="items-center pt-1">
              <Link
                testID="reset-back-login-link"
                href="/(auth)/login"
                className="text-sm font-semibold text-primary"
              >
                Quay lại Đăng nhập
              </Link>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  )
}
