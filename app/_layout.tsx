import '../global.css'
import { Stack } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { useColorScheme } from 'nativewind'
import { useEffect } from 'react'
import { ActivityIndicator, Text, View } from 'react-native'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import { ToastHost } from '@/components/ui'
import { APP_INFO } from '@/constants/env'
import { useAuthGuard } from '@/hooks/useAuthGuard'
import { useTrialHeartbeat } from '@/hooks/useTrialHeartbeat'
import { useAuthStore } from '@/stores/auth.store'
import { DARK_THEME_VARS, getThemeColors, LIGHT_THEME_VARS } from '@/theme'

export default function RootLayout() {
  const isInitialized = useAuthStore((s) => s.isInitialized)
  const initializeAuth = useAuthStore((s) => s.initializeAuth)
  const { colorScheme } = useColorScheme()
  const isDark = colorScheme === 'dark'
  const colors = getThemeColors(colorScheme)

  useEffect(() => {
    void initializeAuth()
  }, [initializeAuth])

  useAuthGuard()
  useTrialHeartbeat()

  return (
    <SafeAreaProvider>
      <View
        testID="theme-root"
        style={isDark ? DARK_THEME_VARS : LIGHT_THEME_VARS}
        className={isDark ? 'dark flex-1 bg-background' : 'flex-1 bg-background'}
      >
        <StatusBar style={isDark ? 'light' : 'dark'} />
        {!isInitialized ? (
          <View className="flex-1 items-center justify-center gap-3 bg-background">
            <Text className="text-2xl font-bold text-foreground">{APP_INFO.name}</Text>
            <ActivityIndicator size="small" color={colors.primary} />
          </View>
        ) : (
          <Stack screenOptions={{ headerShown: false }} />
        )}
        <ToastHost />
      </View>
    </SafeAreaProvider>
  )
}
