import { Volume2 } from 'lucide-react-native'
import { useEffect, useState } from 'react'
import { Alert, Pressable, type GestureResponderEvent } from 'react-native'
import { ttsService } from '@/services/tts'
import { useThemeColors } from '@/theme'

export type SpeakButtonProps = {
  text: string
  language?: string | null
  testID?: string
  size?: number
  onTtsError?: (message: string) => void
}

export function SpeakButton({
  text,
  language,
  testID,
  size = 18,
  onTtsError,
}: SpeakButtonProps) {
  const colors = useThemeColors()
  const [isSpeaking, setIsSpeaking] = useState(false)

  useEffect(() => {
    return () => {
      void ttsService.stop()
    }
  }, [])

  async function handlePress(event: GestureResponderEvent) {
    event.stopPropagation?.()
    setIsSpeaking(true)
    const result = await ttsService.speak(text, {
      language,
      onDone: () => setIsSpeaking(false),
      onError: (msg) => {
        setIsSpeaking(false)
        if (onTtsError) {
          onTtsError(msg)
        } else {
          Alert.alert('Không thể phát âm', msg)
        }
      },
    })
    if (!result.ok) {
      setIsSpeaking(false)
      if (onTtsError) {
        onTtsError(result.error)
      } else {
        Alert.alert('Không thể phát âm', result.error)
      }
    }
  }

  return (
    <Pressable
      testID={testID}
      onPress={(e) => void handlePress(e)}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel={`Phát âm ${text}`}
      className={`min-h-[40px] min-w-[40px] items-center justify-center rounded-full border active:opacity-80 ${
        isSpeaking ? 'border-primary bg-primary-soft' : 'border-border bg-background'
      }`}
    >
      <Volume2
        size={size}
        color={isSpeaking ? colors.primary : colors.foreground}
        strokeWidth={2}
      />
    </Pressable>
  )
}
