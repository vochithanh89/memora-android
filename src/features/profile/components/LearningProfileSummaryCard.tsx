import { BarChart3 } from 'lucide-react-native'
import { Text, View } from 'react-native'
import { Button, Card, SectionHeader } from '@/components/ui'
import {
  formatAgeGroupLabel,
  formatGoalLabels,
  formatInterestLabels,
} from '@/features/profile/constants'
import { useThemeColors } from '@/theme'
import type { LearnerProfile } from '@/types/onboarding'
import { ProfileStatusRow } from './ProfileStatusRow'

export function LearningProfileSummaryCard({
  learnerProfile,
  userLevel,
  profileError,
  onEditLearningProfile,
  onOpenAnalytics,
}: {
  learnerProfile: LearnerProfile | null
  userLevel: string | null | undefined
  profileError: string | null
  onEditLearningProfile: () => void
  onOpenAnalytics: () => void
}) {
  const colors = useThemeColors()

  return (
    <View className="gap-3">
      <SectionHeader
        title="Hồ sơ học tập"
        actionLabel="Chỉnh sửa"
        actionTestID="profile-edit-learning-button"
        onActionPress={onEditLearningProfile}
      />
      <Card testID="learning-profile-card" className="gap-3">
        {profileError ? (
          <Text testID="learning-profile-error" className="text-sm text-destructive">
            {profileError}
          </Text>
        ) : (
          <>
            <ProfileStatusRow
              testID="learning-profile-level"
              label="Trình độ hiện tại"
              value={learnerProfile?.level ?? userLevel ?? 'Chưa thiết lập'}
            />
            <ProfileStatusRow
              testID="learning-profile-target"
              label="Trình độ mục tiêu"
              value={learnerProfile?.targetLevel ?? 'Chưa thiết lập'}
            />
            <ProfileStatusRow
              testID="learning-profile-goals"
              label="Mục tiêu học tập"
              value={formatGoalLabels(learnerProfile?.goals ?? [])}
            />
            <ProfileStatusRow
              testID="learning-profile-minutes"
              label="Thời gian mỗi ngày"
              value={
                learnerProfile?.dailyMinutes
                  ? `${learnerProfile.dailyMinutes} phút/ngày`
                  : 'Chưa thiết lập'
              }
            />
            <ProfileStatusRow
              testID="learning-profile-interests"
              label="Chủ đề quan tâm"
              value={formatInterestLabels(learnerProfile?.interests ?? [])}
            />
            <ProfileStatusRow
              testID="learning-profile-age"
              label="Nhóm tuổi"
              value={formatAgeGroupLabel(learnerProfile?.ageGroup ?? null)}
            />
          </>
        )}
        <Button
          testID="profile-analytics-button"
          title="Thống kê học tập"
          variant="outline"
          size="sm"
          leftIcon={<BarChart3 size={16} color={colors.foreground} strokeWidth={2} />}
          onPress={onOpenAnalytics}
        />
      </Card>
    </View>
  )
}
