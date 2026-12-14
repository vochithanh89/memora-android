import * as Linking from 'expo-linking'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { useCallback, useEffect, useRef, useState } from 'react'
import { ActivityIndicator, Pressable, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { authApi } from '@/api/auth.api'
import { ApiError } from '@/api/errors'
import { createUrlDeduplicator, parseVerifyEmailToken } from '@/features/auth/deep-link'
import { mapAuthErrorMessage } from '@/features/auth/validation'
import { useThemeColors } from '@/theme'

type VerifyStatus =
  | 'verifying'
  | 'success'
  | 'invalid_token'
  | 'missing_token'
  | 'network_error'

export default function VerifyEmailScreen() {
  const colors = useThemeColors()
  const router = useRouter()
  const params = useLocalSearchParams<{ token?: string | string[] }>()
  const paramToken = Array.isArray(params.token) ? params.token[0] : params.token

  const [status, setStatus] = useState<VerifyStatus>('verifying')
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [verifiedEmail, setVerifiedEmail] = useState<string | null>(null)
  const [activeToken, setActiveToken] = useState<string | null>(null)

  const deduplicatorRef = useRef(createUrlDeduplicator())

  const verifyToken = useCallback(async (token: string) => {
    setActiveToken(token)
    setStatus('verifying')
    setErrorMessage(null)

    try {
      const res = await authApi.verifyEmail({ token })
      setVerifiedEmail(res.user.email)
      setStatus('success')
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.isNetworkError || err.isTimeout) {
          setStatus('network_error')
          setErrorMessage(mapAuthErrorMessage(err, 'Không thể kết nối tới máy chủ.'))
          return
        }
        if (err.code === 'invalid_token' || err.status === 400) {
          setStatus('invalid_token')
          setErrorMessage('Liên kết xác thực không hợp lệ hoặc đã hết hạn.')
          return
        }
        setStatus('invalid_token')
        setErrorMessage(mapAuthErrorMessage(err, 'Xác thực email thất bại.'))
        return
      }
      setStatus('network_error')
      setErrorMessage('Đã xảy ra lỗi khi xác thực email.')
    }
  }, [])

  useEffect(() => {
    if (typeof paramToken === 'string' && paramToken.trim().length > 0) {
      const cleanToken = paramToken.trim()
      if (deduplicatorRef.current.markIfNew(cleanToken)) {
        void verifyToken(cleanToken)
      }
      return
    }

    let cancelled = false

    void Linking.getInitialURL().then((initialUrl) => {
      if (cancelled) return
      const token = parseVerifyEmailToken(initialUrl)
      if (token) {
        if (deduplicatorRef.current.markIfNew(token)) {
          void verifyToken(token)
        }
      } else {
        setStatus('missing_token')
        setErrorMessage('Không tìm thấy mã xác thực trong liên kết.')
      }
    })

    const subscription = Linking.addEventListener('url', ({ url }) => {
      const token = parseVerifyEmailToken(url)
      if (token && deduplicatorRef.current.markIfNew(token)) {
        void verifyToken(token)
      }
    })

    return () => {
      cancelled = true
      subscription.remove()
    }
  }, [paramToken, verifyToken])

  return (
    <SafeAreaView className="flex-1 bg-background px-6 py-8">
      <View className="flex-1 justify-center gap-5">
        {status === 'verifying' ? (
          <View testID="verify-loading" className="items-center gap-4">
            <ActivityIndicator size="large" color={colors.primary} />
            <Text className="text-center text-xl font-bold text-foreground">
              Đang xác thực email...
            </Text>
            <Text className="text-center text-sm text-muted">
              Vui lòng đợi trong giây lát.
            </Text>
          </View>
        ) : null}

        {status === 'success' ? (
          <View testID="verify-success" className="gap-4">
            <View className="self-start rounded-full bg-success/10 px-3 py-1">
              <Text className="text-xs font-semibold text-success">Xác thực thành công</Text>
            </View>
            <Text className="text-2xl font-bold text-foreground">
              Email đã được xác thực
            </Text>
            <Text className="text-sm leading-6 text-muted">
              {verifiedEmail
                ? `Tài khoản ${verifiedEmail} đã sẵn sàng. Bạn có thể đăng nhập ngay bây giờ.`
                : 'Tài khoản của bạn đã sẵn sàng. Bạn có thể đăng nhập ngay bây giờ.'}
            </Text>
            <Pressable
              testID="verify-go-login"
              onPress={() => router.replace('/(auth)/login')}
              className="items-center rounded-xl bg-primary px-4 py-3.5 active:opacity-80"
            >
              <Text className="text-base font-semibold text-primary-foreground">
                Đăng nhập ngay
              </Text>
            </Pressable>
          </View>
        ) : null}

        {status === 'invalid_token' || status === 'missing_token' ? (
          <View testID="verify-error" className="gap-4">
            <View className="self-start rounded-full bg-destructive/10 px-3 py-1">
              <Text className="text-xs font-semibold text-destructive">Xác thực thất bại</Text>
            </View>
            <Text className="text-2xl font-bold text-foreground">
              {status === 'missing_token'
                ? 'Thiếu mã xác thực'
                : 'Liên kết không hợp lệ hoặc đã hết hạn'}
            </Text>
            <Text className="text-sm leading-6 text-muted">
              {errorMessage ??
                'Liên kết xác thực chỉ có hiệu lực một lần. Nếu email đã được xác thực trước đó, bạn có thể đăng nhập trực tiếp.'}
            </Text>
            <Pressable
              testID="verify-go-login"
              onPress={() => router.replace('/(auth)/login')}
              className="items-center rounded-xl bg-primary px-4 py-3.5 active:opacity-80"
            >
              <Text className="text-base font-semibold text-primary-foreground">
                Quay lại Đăng nhập
              </Text>
            </Pressable>
          </View>
        ) : null}

        {status === 'network_error' ? (
          <View testID="verify-network-error" className="gap-4">
            <View className="self-start rounded-full bg-warning/10 px-3 py-1">
              <Text className="text-xs font-semibold text-warning">Lỗi kết nối</Text>
            </View>
            <Text className="text-2xl font-bold text-foreground">
              Không thể kết nối Backend
            </Text>
            <Text className="text-sm leading-6 text-muted">
              {errorMessage}
            </Text>
            {activeToken ? (
              <Pressable
                testID="verify-retry"
                onPress={() => void verifyToken(activeToken)}
                className="items-center rounded-xl bg-primary px-4 py-3.5 active:opacity-80"
              >
                <Text className="text-base font-semibold text-primary-foreground">Thử lại</Text>
              </Pressable>
            ) : null}
            <Pressable
              testID="verify-go-login"
              onPress={() => router.replace('/(auth)/login')}
              className="items-center rounded-xl border border-border px-4 py-3 active:opacity-80"
            >
              <Text className="text-sm font-medium text-foreground">
                Quay lại Đăng nhập
              </Text>
            </Pressable>
          </View>
        ) : null}
      </View>
    </SafeAreaView>
  )
}
