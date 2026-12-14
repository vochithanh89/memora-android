import type { ReactElement, ReactNode } from 'react'
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  View,
  type RefreshControlProps,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'

export type ScreenContainerProps = {
  children: ReactNode
  scrollable?: boolean
  keyboardAvoiding?: boolean
  withTabBarPadding?: boolean
  refreshControl?: ReactElement<RefreshControlProps>
  className?: string
  contentClassName?: string
}

export function ScreenContainer({
  children,
  scrollable = true,
  keyboardAvoiding = false,
  withTabBarPadding = false,
  refreshControl,
  className = '',
  contentClassName = '',
}: ScreenContainerProps) {
  const bottomPadding = withTabBarPadding ? 'pb-28' : 'pb-8'

  const inner = scrollable ? (
    <ScrollView
      refreshControl={refreshControl}
      keyboardShouldPersistTaps="handled"
      contentContainerClassName={`gap-6 px-5 py-6 ${bottomPadding} ${contentClassName}`}
    >
      {children}
    </ScrollView>
  ) : (
    <View className={`flex-1 px-5 py-6 ${bottomPadding} ${contentClassName}`}>
      {children}
    </View>
  )

  return (
    <SafeAreaView className={`flex-1 bg-background ${className}`}>
      {keyboardAvoiding ? (
        <KeyboardAvoidingView
          className="flex-1"
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          {inner}
        </KeyboardAvoidingView>
      ) : (
        inner
      )}
    </SafeAreaView>
  )
}
