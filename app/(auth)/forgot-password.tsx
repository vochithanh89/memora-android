import { Link, useRouter } from 'expo-router'
import { useRef, useState } from 'react'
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
import { APP_INFO } from '@/constants/env'
import {
  mapAuthErrorMessage,
  validateForgotPasswordInput,
  type ForgotPasswordFieldErrors,
} from '@/features/auth/validation'
import { useThemeColors } from '@/theme'

export default function ForgotPasswordScreen() {
  const colors = useThemeColors()
  const router = useRouter()

  const [email, setEmail] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [submitted, setSubmitted] = useState(false)
  const [fieldErrors, setFieldErrors] = useState<ForgotPasswordFieldErrors>({})
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const submitLockRef = useRef(false)

  async function handleSubmit() {
    if (submitLockRef.current || isSubmitting) return

    setErrorMessage(null)

    const validation = validateForgotPasswordInput({ email })
    if (!validation.valid) {
      setFieldErrors(validation.errors)
      return
    }

    setFieldErrors({})
    submitLockRef.current = true
    setIsSubmitting(true)

    try {
      await authApi.forgotPassword({ email: validation.data.email, platform: 'mobile' })
      setSubmitted(true)
    } catch (err) {
      setErrorMessage(mapAuthErrorMessage(err, 'Không thể gửi yêu cầu đặt lại mật khẩu.'))
    } finally {
      submitLockRef.current = false
      setIsSubmitting(false)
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
                Quên mật khẩu
              </Text>
              <Text className="text-sm text-muted">
                Nhập email đã đăng ký để nhận hướng dẫn đặt lại mật khẩu.
              </Text>
            </View>

            {submitted ? (
              <View
                testID="forgot-success-banner"
                className="gap-4 rounded-xl border border-success/30 bg-success/10 p-4"
              >
                <Text className="text-sm font-medium leading-6 text-success">
                  Nếu email tồn tại trong hệ thống, chúng tôi đã gửi hướng dẫn đặt lại mật khẩu.
                  Vui lòng kiểm tra hộp thư của bạn.
                </Text>
                <Pressable
                  testID="forgot-go-reset-button"
                  onPress={() => router.push('/(auth)/reset-password')}
                  className="items-center rounded-xl bg-primary px-4 py-3.5 active:opacity-80"
                >
                  <Text className="text-base font-semibold text-primary-foreground">
                    Tôi đã có mã đặt lại mật khẩu
                  </Text>
                </Pressable>
              </View>
            ) : (
              <>
                <View className="gap-1.5">
                  <Text className="text-sm font-medium text-foreground">
                    Email
                  </Text>
                  <TextInput
                    testID="forgot-email-input"
                    value={email}
                    onChangeText={(value) => {
                      setEmail(value)
                      if (fieldErrors.email) setFieldErrors({})
                    }}
                    placeholder="name@example.com"
                    placeholderTextColor={colors.muted}
                    autoCapitalize="none"
                    autoCorrect={false}
                    keyboardType="email-address"
                    editable={!isSubmitting}
                    accessibilityLabel="Email"
                    className="rounded-xl border border-border bg-surface px-4 py-3.5 text-base text-foreground"
                  />
                  {fieldErrors.email ? (
                    <Text
                      testID="forgot-email-error"
                      className="text-xs font-medium text-destructive"
                    >
                      {fieldErrors.email}
                    </Text>
                  ) : null}
                </View>

                {errorMessage ? (
                  <View
                    testID="forgot-error-banner"
                    className="rounded-xl border border-destructive/30 bg-destructive/10 p-3.5"
                  >
                    <Text className="text-sm font-medium text-destructive">{errorMessage}</Text>
                  </View>
                ) : null}

                <Pressable
                  testID="forgot-submit-button"
                  onPress={() => void handleSubmit()}
                  disabled={isSubmitting}
                  className="items-center rounded-xl bg-primary px-4 py-3.5 active:opacity-80 disabled:opacity-50"
                >
                  {isSubmitting ? (
                    <ActivityIndicator color={colors.primaryForeground} />
                  ) : (
                    <Text className="text-base font-semibold text-primary-foreground">
                      Gửi yêu cầu
                    </Text>
                  )}
                </Pressable>
              </>
            )}

            <View className="items-center pt-2">
              <Link
                testID="forgot-back-login-link"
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
