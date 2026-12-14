import { Eye, EyeOff } from 'lucide-react-native'
import { forwardRef, useState, type ComponentRef, type ReactNode } from 'react'
import { Pressable, Text, TextInput, View, type TextInputProps } from 'react-native'
import { useThemeColors } from '@/theme'

export type InputProps = TextInputProps & {
  label?: string
  error?: string
  isPassword?: boolean
  rightSlot?: ReactNode
  errorTestID?: string
  toggleTestID?: string
}

export const Input = forwardRef<ComponentRef<typeof TextInput>, InputProps>(function Input(
  {
    label,
    error,
    isPassword = false,
    rightSlot,
    errorTestID,
    toggleTestID,
    editable = true,
    className = '',
    ...rest
  },
  ref,
) {
  const colors = useThemeColors()
  const [revealed, setRevealed] = useState(false)

  const borderClass = error ? 'border-destructive' : 'border-border'

  return (
    <View className="gap-1.5">
      {label ? (
        <Text className="text-sm font-medium text-foreground">{label}</Text>
      ) : null}

      <View
        className={`min-h-[48px] flex-row items-center rounded-xl border bg-surface px-4 ${borderClass}`}
      >
        <TextInput
          ref={ref}
          {...rest}
          accessibilityLabel={rest.accessibilityLabel ?? label}
          editable={editable}
          secureTextEntry={isPassword ? !revealed : rest.secureTextEntry}
          placeholderTextColor={colors.muted}
          className={`flex-1 py-3 text-base text-foreground ${className}`}
        />

        {isPassword ? (
          <Pressable
            testID={toggleTestID}
            onPress={() => setRevealed((prev) => !prev)}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={revealed ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
            className="ml-2 p-1.5"
          >
            {revealed ? (
              <EyeOff size={20} color={colors.muted} strokeWidth={2} />
            ) : (
              <Eye size={20} color={colors.muted} strokeWidth={2} />
            )}
          </Pressable>
        ) : rightSlot ? (
          <View className="ml-2">{rightSlot}</View>
        ) : null}
      </View>

      {error ? (
        <Text testID={errorTestID} className="text-xs font-medium text-destructive">
          {error}
        </Text>
      ) : null}
    </View>
  )
})
