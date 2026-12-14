import {
  AlertCircle,
  CheckCircle2,
  CloudOff,
  CloudUpload,
  RefreshCw,
  WifiOff,
} from 'lucide-react-native'
import { Text, View } from 'react-native'
import { Button } from '@/components/ui'
import { useNetworkStore } from '@/stores/network.store'
import { useThemeColors } from '@/theme'

export type SyncStatusBannerProps = {
  isFromCache?: boolean
  syncedAt?: string | null
  onSyncPress?: () => void
  testID?: string
}

function formatSyncTime(iso: string | null | undefined): string {
  if (!iso) return ''
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })
}

export function SyncStatusBanner({
  isFromCache = false,
  syncedAt = null,
  onSyncPress,
  testID = 'sync-status-banner',
}: SyncStatusBannerProps) {
  const colors = useThemeColors()
  const connectivity = useNetworkStore((s) => s.connectivity)
  const syncStatus = useNetworkStore((s) => s.syncStatus)
  const syncError = useNetworkStore((s) => s.syncError)
  const pendingCount = useNetworkStore((s) => s.pendingCount)

  const shouldShow =
    connectivity !== 'online' ||
    isFromCache ||
    syncStatus === 'syncing' ||
    syncStatus === 'failed' ||
    pendingCount > 0

  if (!shouldShow) return null

  const timeLabel = formatSyncTime(syncedAt)

  let icon = <CheckCircle2 size={16} color={colors.success} strokeWidth={2} />
  let title = 'Đã đồng bộ'
  let subtitle = timeLabel ? `Cập nhật lúc ${timeLabel}` : undefined
  let borderClass = 'border-border bg-surface'

  if (syncStatus === 'syncing') {
    icon = <RefreshCw size={16} color={colors.primary} strokeWidth={2} />
    title = 'Đang đồng bộ dữ liệu...'
    subtitle = pendingCount > 0 ? `${pendingCount} thẻ đang chờ gửi` : undefined
    borderClass = 'border-primary/30 bg-primary-soft'
  } else if (connectivity === 'offline') {
    icon = <WifiOff size={16} color={colors.warning} strokeWidth={2} />
    title = isFromCache ? 'Offline • Đang xem dữ liệu cache' : 'Mất kết nối mạng'
    subtitle =
      pendingCount > 0
        ? `${pendingCount} thẻ lưu cục bộ chờ đồng bộ`
        : timeLabel
          ? `Lưu lúc ${timeLabel} (có thể chưa phải mới nhất)`
          : 'Một số thao tác cần kết nối Internet'
    borderClass = 'border-warning/30 bg-warning/10'
  } else if (connectivity === 'backend_unreachable') {
    icon = <CloudOff size={16} color={colors.warning} strokeWidth={2} />
    title = 'Không kết nối được máy chủ'
    subtitle = isFromCache
      ? 'Đang hiển thị dữ liệu lưu cục bộ'
      : 'Vui lòng thử lại sau'
    borderClass = 'border-warning/30 bg-warning/10'
  } else if (syncStatus === 'failed') {
    icon = <AlertCircle size={16} color={colors.destructive} strokeWidth={2} />
    title = 'Đồng bộ thất bại'
    subtitle = syncError ?? 'Dữ liệu cục bộ vẫn được giữ an toàn.'
    borderClass = 'border-destructive/30 bg-destructive/10'
  } else if (pendingCount > 0) {
    icon = <CloudUpload size={16} color={colors.warning} strokeWidth={2} />
    title = `Có ${pendingCount} thẻ chờ đồng bộ`
    subtitle = 'Chưa được lưu trên máy chủ'
    borderClass = 'border-warning/30 bg-warning/10'
  } else if (isFromCache) {
    icon = <CloudOff size={16} color={colors.muted} strokeWidth={2} />
    title = 'Đang hiển thị dữ liệu lưu cục bộ'
    subtitle = timeLabel ? `Đồng bộ lần cuối: ${timeLabel}` : undefined
  }

  return (
    <View
      testID={testID}
      className={`flex-row items-center justify-between gap-3 rounded-xl border p-3 ${borderClass}`}
    >
      <View className="flex-1 flex-row items-center gap-2.5">
        {icon}
        <View className="flex-1 gap-0.5">
          <Text className="text-xs font-semibold text-foreground">{title}</Text>
          {subtitle ? <Text className="text-xs text-muted">{subtitle}</Text> : null}
        </View>
      </View>

      {onSyncPress && pendingCount > 0 && syncStatus !== 'syncing' ? (
        <Button
          testID="sync-now-button"
          title={syncStatus === 'failed' ? 'Thử lại' : 'Đồng bộ'}
          size="sm"
          variant="outline"
          onPress={onSyncPress}
        />
      ) : null}
    </View>
  )
}
