import { Link } from 'expo-router'
import { Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'

export default function NotFoundScreen() {
  return (
    <SafeAreaView className="flex-1 items-center justify-center bg-background px-6">
      <View className="items-center gap-3">
        <Text className="text-2xl font-bold text-foreground">
          Không tìm thấy trang
        </Text>
        <Link href="/" className="text-base font-medium text-primary">
          Quay lại trang chủ
        </Link>
      </View>
    </SafeAreaView>
  )
}
