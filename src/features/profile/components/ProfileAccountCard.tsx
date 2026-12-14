import { UserRound } from 'lucide-react-native'
import { Text, View } from 'react-native'
import { Card, SectionHeader } from '@/components/ui'
import { useThemeColors } from '@/theme'
import type { PublicUser } from '@/types/auth'
import { ProfileStatusRow } from './ProfileStatusRow'

export function ProfileAccountCard({
  user,
  effectiveLevel,
  onEditAccount,
}: {
  user: PublicUser | null
  effectiveLevel: string | null
  onEditAccount: () => void
}) {
  const colors = useThemeColors()

  return (
    <View className="gap-3">
      <SectionHeader
        title="Thông tin tài khoản"
        actionLabel="Chỉnh sửa"
        actionTestID="profile-edit-account-button"
        onActionPress={onEditAccount}
      />
      <Card testID="account-status-card" className="gap-3">
        <View className="flex-row items-center gap-3 pb-1">
          <View className="h-11 w-11 items-center justify-center rounded-full bg-primary-soft">
            <UserRound size={22} color={colors.primary} strokeWidth={2} />
          </View>
          <View className="flex-1">
            <Text testID="account-name" className="text-base font-bold text-foreground">
              {user?.name ?? '—'}
            </Text>
            <Text testID="account-email" className="text-sm text-muted">
              {user?.email ?? '—'}
            </Text>
          </View>
        </View>
        <View className="h-px bg-border" />
        <ProfileStatusRow
          testID="account-role"
          label="Vai trò"
          value={user?.role === 'admin' ? 'Quản trị viên (Admin)' : 'Học viên'}
        />
        <ProfileStatusRow
          testID="account-level"
          label="Trình độ CEFR"
          value={effectiveLevel ?? 'Chưa xác định'}
        />
        <ProfileStatusRow
          testID="account-timezone"
          label="Múi giờ"
          value={user?.timezone ?? '—'}
        />
      </Card>
    </View>
  )
}
