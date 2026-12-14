import { Tabs } from 'expo-router'
import { useEffect } from 'react'
import { FloatingTabBar } from '@/components/navigation/FloatingTabBar'
import { useAuthStore } from '@/stores/auth.store'
import { useReviewBadgeStore } from '@/stores/review-badge.store'

export default function TabsLayout() {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated)
  const sessionStatus = useAuthStore((s) => s.sessionStatus)
  const dueCount = useReviewBadgeStore((s) => s.dueCount)
  const refreshDueCount = useReviewBadgeStore((s) => s.refreshDueCount)

  useEffect(() => {
    if (isAuthenticated && sessionStatus === 'verified') {
      void refreshDueCount({ force: true })
    }
  }, [isAuthenticated, sessionStatus, refreshDueCount])

  return (
    <Tabs
      screenOptions={{ headerShown: false }}
      tabBar={(props) => <FloatingTabBar {...props} dueCount={dueCount} />}
    >
      <Tabs.Screen name="index" options={{ title: 'Tổng quan' }} />
      <Tabs.Screen name="decks" options={{ title: 'Bộ từ' }} />
      <Tabs.Screen name="review" options={{ title: 'Ôn tập' }} />
      <Tabs.Screen name="library" options={{ title: 'Thư viện' }} />
      <Tabs.Screen name="profile" options={{ title: 'Cá nhân' }} />
    </Tabs>
  )
}
