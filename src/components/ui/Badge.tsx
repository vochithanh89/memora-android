import { Text, View } from 'react-native'

export type BadgeVariant = 'primary' | 'success' | 'warning' | 'destructive' | 'neutral'

export type BadgeProps = {
  label: string
  variant?: BadgeVariant
  testID?: string
}

const CONTAINER_CLASSES: Record<BadgeVariant, string> = {
  primary: 'bg-primary-soft',
  success: 'bg-success/15',
  warning: 'bg-warning/15',
  destructive: 'bg-destructive/15',
  neutral: 'border border-border bg-surface',
}

const TEXT_CLASSES: Record<BadgeVariant, string> = {
  primary: 'text-primary',
  success: 'text-success',
  warning: 'text-warning',
  destructive: 'text-destructive',
  neutral: 'text-foreground',
}

export function Badge({ label, variant = 'primary', testID }: BadgeProps) {
  return (
    <View testID={testID} className={`self-start rounded-full px-2.5 py-1 ${CONTAINER_CLASSES[variant]}`}>
      <Text className={`text-[11px] font-semibold leading-3.5 ${TEXT_CLASSES[variant]}`}>
        {label}
      </Text>
    </View>
  )
}
