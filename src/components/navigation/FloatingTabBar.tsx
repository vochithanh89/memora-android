import { BookOpen, House, Layers, Repeat, UserRound, type LucideIcon } from 'lucide-react-native'
import { useEffect, useRef } from 'react'
import { Animated, Pressable, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { SHADOWS, useThemeColors } from '@/theme'

export type FloatingTabBarProps = {
  state: {
    index: number
    routes: { key: string; name: string; params?: object }[]
  }
  descriptors: Record<string, { options?: { title?: string } }>
  dueCount?: number
  emitter?: {
    emit: (event: { type: 'tabPress'; target: string; canPreventDefault: true }) => {
      defaultPrevented: boolean
    }
  }
  navigateToTab?: (routeKey: string) => void
  navigation?: {
    emit: (event: { type: 'tabPress'; target: string; canPreventDefault: boolean }) => {
      defaultPrevented: boolean
    }
    navigate: (name: string, params?: object) => void
  }
}

const TAB_CONFIG: Record<string, { label: string; Icon: LucideIcon }> = {
  index: { label: 'Tổng quan', Icon: House },
  decks: { label: 'Bộ từ', Icon: Layers },
  review: { label: 'Ôn tập', Icon: Repeat },
  library: { label: 'Thư viện', Icon: BookOpen },
  profile: { label: 'Cá nhân', Icon: UserRound },
}

export function FloatingTabBar({
  state,
  descriptors,
  dueCount = 0,
  emitter,
  navigateToTab,
  navigation,
}: FloatingTabBarProps) {
  const insets = useSafeAreaInsets()
  const colors = useThemeColors()
  const bottomOffset = Math.max(insets.bottom, 12)

  return (
    <View
      pointerEvents="box-none"
      style={{ bottom: bottomOffset }}
      className="absolute left-4 right-4"
    >
      <View
        testID="floating-tab-bar"
        style={SHADOWS.md}
        className="flex-row items-center justify-between rounded-3xl border border-border bg-surface px-2 py-2"
      >
        {state.routes.map((route, index) => {
          const isFocused = state.index === index
          const options = descriptors[route.key]?.options
          const config = TAB_CONFIG[route.name]
          const label =
            typeof options?.title === 'string'
              ? options.title
              : (config?.label ?? route.name)
          const Icon = config?.Icon ?? House

          const onPress = () => {
            const event = emitter
              ? emitter.emit({
                  type: 'tabPress',
                  target: route.key,
                  canPreventDefault: true,
                })
              : navigation?.emit({
                  type: 'tabPress',
                  target: route.key,
                  canPreventDefault: true,
                })

            if (!isFocused && !event?.defaultPrevented) {
              if (navigateToTab) {
                navigateToTab(route.key)
              } else {
                navigation?.navigate(route.name, route.params)
              }
            }
          }

          return (
            <TabItem
              key={route.key}
              testID={`tab-item-${route.name}`}
              routeName={route.name}
              label={label}
              Icon={Icon}
              badgeCount={route.name === 'review' ? dueCount : 0}
              isFocused={isFocused}
              activeColor={colors.primary}
              inactiveColor={colors.muted}
              onPress={onPress}
            />
          )
        })}
      </View>
    </View>
  )
}

function TabItem({
  routeName,
  label,
  Icon,
  badgeCount = 0,
  isFocused,
  activeColor,
  inactiveColor,
  onPress,
  testID,
}: {
  routeName: string
  label: string
  Icon: LucideIcon
  badgeCount?: number
  isFocused: boolean
  activeColor: string
  inactiveColor: string
  onPress: () => void
  testID: string
}) {
  const scale = useRef(new Animated.Value(isFocused ? 1 : 0.96)).current

  useEffect(() => {
    Animated.spring(scale, {
      toValue: isFocused ? 1 : 0.96,
      useNativeDriver: true,
      speed: 20,
      bounciness: 6,
    }).start()
  }, [isFocused, scale])

  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      accessibilityRole="tab"
      accessibilityLabel={label}
      accessibilityState={{ selected: isFocused }}
      className="flex-1 items-center"
    >
      <Animated.View
        style={{ transform: [{ scale }] }}
        className={`min-h-[48px] w-full items-center justify-center gap-1 rounded-2xl px-1 py-1.5 ${
          isFocused ? 'bg-primary-soft' : 'bg-transparent'
        }`}
      >
        <View className="relative items-center justify-center">
          <Icon
            size={20}
            color={isFocused ? activeColor : inactiveColor}
            strokeWidth={isFocused ? 2.2 : 1.8}
          />
          {badgeCount > 0 ? (
            <View
              testID={`tab-badge-${routeName}`}
              accessibilityLabel={`${badgeCount} thẻ đến hạn`}
              className="absolute -right-3 -top-1.5 min-w-[16px] items-center justify-center rounded-full bg-primary px-1"
            >
              <Text className="text-[10px] font-bold leading-4 text-primary-foreground">
                {badgeCount > 99 ? '99+' : String(badgeCount)}
              </Text>
            </View>
          ) : null}
        </View>
        <Text
          numberOfLines={1}
          className={`text-[11px] leading-3.5 ${
            isFocused ? 'font-semibold text-primary' : 'font-medium text-muted'
          }`}
        >
          {label}
        </Text>
      </Animated.View>
    </Pressable>
  )
}
