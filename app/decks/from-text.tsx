import { useRouter } from 'expo-router'
import { ArrowLeft, CheckSquare, Sparkles, Square } from 'lucide-react-native'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Pressable, Text, View } from 'react-native'
import { aiApi } from '@/api/ai.api'
import { cardsApi } from '@/api/cards.api'
import { decksApi } from '@/api/decks.api'
import {
  Badge,
  Button,
  Card,
  EmptyState,
  IconButton,
  Input,
  ScreenContainer,
  SectionHeader,
} from '@/components/ui'
import {
  mapAiError,
  parseTextToDeckResponse,
  TEXT_TO_DECK_MAX_CHARS,
  validateTextToDeckText,
} from '@/features/ai/validation'
import { mapCardErrorMessage } from '@/features/cards/validation'
import { mapDeckErrorMessage } from '@/features/decks/validation'
import { CEFR_LEVELS } from '@/features/profile/constants'
import { useAuthStore } from '@/stores/auth.store'
import { useNetworkStore } from '@/stores/network.store'
import { useThemeColors } from '@/theme'
import type { AiCard, AiQuota } from '@/types/ai'
import type { CefrLevel } from '@/types/auth'

export type EditableAiCard = AiCard & {
  selected: boolean
}

function normalizeWordKey(word: string): string {
  return word.trim().replace(/\s+/g, ' ').toLowerCase()
}

export default function TextToDeckScreen() {
  const router = useRouter()
  const colors = useThemeColors()
  const userLevel = useAuthStore((s) => s.user?.level ?? null)
  const initialLevel: CefrLevel =
    userLevel && CEFR_LEVELS.includes(userLevel) ? userLevel : 'B1'

  const [text, setText] = useState('')
  const [level, setLevel] = useState<CefrLevel>(initialLevel)
  const [quota, setQuota] = useState<AiQuota | null>(null)
  const [inputError, setInputError] = useState<string | null>(null)
  const [generateError, setGenerateError] = useState<string | null>(null)
  const [isGenerating, setIsGenerating] = useState(false)

  const [hasGenerated, setHasGenerated] = useState(false)
  const [deckTitle, setDeckTitle] = useState('')
  const [editableCards, setEditableCards] = useState<EditableAiCard[]>([])
  const [createdDeckId, setCreatedDeckId] = useState<string | null>(null)
  const [isSaving, setIsSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [partialNotice, setPartialNotice] = useState<string | null>(null)

  const generateLockRef = useRef(false)
  const saveLockRef = useRef(false)
  const mountedRef = useRef(true)

  useEffect(() => {
    mountedRef.current = true
    void aiApi
      .getQuota()
      .then((q) => {
        if (mountedRef.current) setQuota(q)
      })
      .catch(() => undefined)
    return () => {
      mountedRef.current = false
    }
  }, [])

  const selectedCards = useMemo(
    () => editableCards.filter((c) => c.selected),
    [editableCards],
  )

  async function handleGenerate() {
    if (generateLockRef.current || isGenerating || isSaving) return

    const validation = validateTextToDeckText(text)
    if (!validation.valid) {
      setInputError(validation.error)
      return
    }

    setInputError(null)
    setGenerateError(null)
    setSaveError(null)
    setPartialNotice(null)
    generateLockRef.current = true
    setIsGenerating(true)

    try {
      const res = await aiApi.textToDeck({ text: validation.text, level })
      if (!mountedRef.current) return
      useNetworkStore.getState().markOnline()
      if (res.quota) setQuota(res.quota)

      const parsed = parseTextToDeckResponse(res)
      if (!parsed.valid) {
        setGenerateError(parsed.error)
        return
      }

      setDeckTitle(parsed.title)
      setEditableCards(parsed.cards.map((card) => ({ ...card, selected: true })))
      setCreatedDeckId(null)
      setHasGenerated(true)
    } catch (err) {
      if (!mountedRef.current) return
      const mapped = mapAiError(err, 'Không thể trích xuất từ vựng bằng AI. Vui lòng thử lại.')
      setGenerateError(mapped.message)
    } finally {
      generateLockRef.current = false
      if (mountedRef.current) {
        setIsGenerating(false)
      }
    }
  }

  function updateCardField(index: number, patch: Partial<EditableAiCard>) {
    setEditableCards((prev) =>
      prev.map((item, idx) => (idx === index ? { ...item, ...patch } : item)),
    )
  }

  function handleCancelPreview() {
    if (isSaving) return
    setHasGenerated(false)
    setEditableCards([])
    setDeckTitle('')
    setCreatedDeckId(null)
    setSaveError(null)
    setPartialNotice(null)
  }

  async function handleSaveDeck() {
    if (saveLockRef.current || isSaving || isGenerating) return

    const trimmedTitle = deckTitle.trim()
    if (!trimmedTitle) {
      setSaveError('Vui lòng nhập tên bộ từ trước khi lưu.')
      return
    }

    if (selectedCards.length === 0) {
      setSaveError('Vui lòng chọn ít nhất 1 thẻ để lưu.')
      return
    }

    const seen = new Set<string>()
    const cardsToSave = []
    for (const c of selectedCards) {
      const word = c.word.trim()
      const meaning = c.meaning.trim()
      if (!word || !meaning) {
        setSaveError('Mỗi thẻ được chọn phải có đủ Từ vựng và Nghĩa.')
        return
      }
      const key = normalizeWordKey(word)
      if (seen.has(key)) continue
      seen.add(key)
      cardsToSave.push({
        word,
        meaning,
        ipa: c.ipa.trim() || null,
        partOfSpeech: c.partOfSpeech.trim() || null,
        example: c.example.trim() || null,
      })
    }

    saveLockRef.current = true
    setIsSaving(true)
    setSaveError(null)
    setPartialNotice(null)

    let targetDeckId = createdDeckId
    try {
      if (!targetDeckId) {
        const created = await decksApi.createDeck({ title: trimmedTitle, language: 'en' })
        targetDeckId = created.id
        if (mountedRef.current) {
          setCreatedDeckId(targetDeckId)
        }
      }

      const result = await cardsApi.createCards(targetDeckId, cardsToSave)
      if (!mountedRef.current) return
      useNetworkStore.getState().markOnline()

      if (result.duplicates.length > 0) {
        setPartialNotice(
          result.created.length > 0
            ? `Đã lưu ${result.created.length} thẻ vào bộ từ; bỏ qua ${result.duplicates.length} từ trùng: ${result.duplicates.join(', ')}.`
            : `Tất cả ${result.duplicates.length} từ đã tồn tại trong bộ từ.`,
        )
        return
      }

      router.replace({ pathname: '/decks/[id]', params: { id: targetDeckId } })
    } catch (err) {
      if (!mountedRef.current) return
      setSaveError(
        targetDeckId
          ? mapCardErrorMessage(
              err,
              'Đã tạo bộ từ nhưng không thể lưu danh sách thẻ. Vui lòng thử lại.',
            )
          : mapDeckErrorMessage(err, 'Không thể tạo bộ từ. Vui lòng thử lại.'),
      )
    } finally {
      saveLockRef.current = false
      if (mountedRef.current) {
        setIsSaving(false)
      }
    }
  }

  return (
    <ScreenContainer scrollable keyboardAvoiding>
      <View className="flex-row items-center justify-between gap-3">
        <View className="flex-1 flex-row items-center gap-3">
          <IconButton
            testID="text-to-deck-back"
            accessibilityLabel="Quay lại"
            icon={<ArrowLeft size={20} color={colors.foreground} strokeWidth={2} />}
            onPress={() => router.back()}
          />
          <View className="flex-1">
            <Text className="text-xl font-bold text-foreground">Tạo bộ từ bằng AI</Text>
            <Text className="text-xs text-muted">
              Dán đoạn văn tiếng Anh để AI trích xuất flashcard
            </Text>
          </View>
        </View>
        {quota ? (
          <Badge
            testID="text-to-deck-quota-badge"
            label={`${quota.remaining}/${quota.limit} lượt`}
            variant="primary"
          />
        ) : null}
      </View>

      {!hasGenerated ? (
        <View className="gap-4 pb-6">
          <Card className="gap-4">
            <View className="gap-1.5">
              <Input
                testID="text-to-deck-input"
                errorTestID="text-to-deck-input-error"
                label="Đoạn văn bản tiếng Anh (20–5000 ký tự)"
                value={text}
                onChangeText={(value) => {
                  setText(value)
                  if (inputError) setInputError(null)
                  if (generateError) setGenerateError(null)
                }}
                placeholder="Dán bài báo, đoạn hội thoại hoặc bài đọc tiếng Anh vào đây..."
                multiline
                numberOfLines={7}
                maxLength={TEXT_TO_DECK_MAX_CHARS}
                editable={!isGenerating}
                error={inputError ?? undefined}
              />
              <Text className="text-right text-xs text-muted">
                {text.trim().length} / {TEXT_TO_DECK_MAX_CHARS} ký tự
              </Text>
            </View>

            <View className="gap-2">
              <Text className="text-sm font-medium text-foreground">Trình độ mục tiêu (CEFR)</Text>
              <View className="flex-row flex-wrap gap-2">
                {CEFR_LEVELS.map((lvl) => {
                  const active = level === lvl
                  return (
                    <Pressable
                      key={lvl}
                      testID={`text-to-deck-level-${lvl}`}
                      disabled={isGenerating}
                      onPress={() => setLevel(lvl)}
                      className={`min-h-[40px] items-center justify-center rounded-lg border px-3.5 py-2 ${
                        active ? 'border-primary bg-primary-soft' : 'border-border bg-background'
                      }`}
                    >
                      <Text
                        className={`text-sm font-semibold ${
                          active ? 'text-primary' : 'text-foreground'
                        }`}
                      >
                        {lvl}
                      </Text>
                    </Pressable>
                  )
                })}
              </View>
            </View>
          </Card>

          {generateError ? (
            <Card testID="text-to-deck-error" variant="soft" className="border-destructive">
              <Text className="text-sm text-destructive">{generateError}</Text>
            </Card>
          ) : null}

          <Button
            testID="text-to-deck-generate-button"
            title="Tạo flashcard bằng AI (Premium)"
            loading={isGenerating}
            disabled={isGenerating}
            leftIcon={<Sparkles size={18} color={colors.primaryForeground} strokeWidth={2} />}
            onPress={() => void handleGenerate()}
          />
        </View>
      ) : editableCards.length === 0 ? (
        <EmptyState
          testID="text-to-deck-empty"
          icon={<Sparkles size={24} color={colors.primary} strokeWidth={2} />}
          title="AI chưa tìm thấy từ vựng phù hợp"
          description="Thử đoạn văn bản khác hoặc chọn trình độ CEFR thấp hơn."
          actionLabel="Chỉnh sửa văn bản"
          onActionPress={handleCancelPreview}
        />
      ) : (
        <View className="gap-4 pb-8">
          <Card className="gap-3">
            <Input
              testID="text-to-deck-title-input"
              label="Tên bộ từ mới"
              value={deckTitle}
              onChangeText={setDeckTitle}
              placeholder="Nhập tên bộ từ"
              maxLength={120}
              editable={!isSaving}
            />
            <View className="flex-row items-center justify-between">
              <Text className="text-xs text-muted">
                Đã chọn {selectedCards.length} / {editableCards.length} thẻ
              </Text>
              <Pressable
                testID="text-to-deck-toggle-all"
                onPress={() => {
                  const allSelected = selectedCards.length === editableCards.length
                  setEditableCards((prev) =>
                    prev.map((c) => ({ ...c, selected: !allSelected })),
                  )
                }}
              >
                <Text className="text-xs font-semibold text-primary">
                  {selectedCards.length === editableCards.length ? 'Bỏ chọn tất cả' : 'Chọn tất cả'}
                </Text>
              </Pressable>
            </View>
          </Card>

          <SectionHeader title="Danh sách flashcard đề xuất" />

          <View className="gap-3">
            {editableCards.map((card, index) => (
              <Card key={`${index}-${card.word}`} variant="outlined" className="gap-3">
                <View className="flex-row items-center justify-between gap-2">
                  <Pressable
                    testID={`text-to-deck-toggle-${index}`}
                    onPress={() => updateCardField(index, { selected: !card.selected })}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: card.selected }}
                    className="flex-row items-center gap-2"
                  >
                    {card.selected ? (
                      <CheckSquare size={20} color={colors.primary} strokeWidth={2} />
                    ) : (
                      <Square size={20} color={colors.muted} strokeWidth={2} />
                    )}
                    <Text className="text-sm font-bold text-foreground">Thẻ #{index + 1}</Text>
                  </Pressable>
                  {card.partOfSpeech ? (
                    <Badge label={card.partOfSpeech} variant="neutral" />
                  ) : null}
                </View>

                <Input
                  testID={`text-to-deck-word-${index}`}
                  label="Từ vựng"
                  value={card.word}
                  onChangeText={(val) => updateCardField(index, { word: val })}
                  editable={!isSaving}
                />
                <Input
                  testID={`text-to-deck-meaning-${index}`}
                  label="Nghĩa"
                  value={card.meaning}
                  onChangeText={(val) => updateCardField(index, { meaning: val })}
                  editable={!isSaving}
                />
                <View className="flex-row gap-2">
                  <View className="flex-1">
                    <Input
                      testID={`text-to-deck-ipa-${index}`}
                      label="IPA"
                      value={card.ipa}
                      onChangeText={(val) => updateCardField(index, { ipa: val })}
                      editable={!isSaving}
                    />
                  </View>
                  <View className="flex-1">
                    <Input
                      testID={`text-to-deck-pos-${index}`}
                      label="Loại từ"
                      value={card.partOfSpeech}
                      onChangeText={(val) => updateCardField(index, { partOfSpeech: val })}
                      editable={!isSaving}
                    />
                  </View>
                </View>
                <Input
                  testID={`text-to-deck-example-${index}`}
                  label="Ví dụ"
                  value={card.example}
                  onChangeText={(val) => updateCardField(index, { example: val })}
                  editable={!isSaving}
                />
              </Card>
            ))}
          </View>

          {saveError ? (
            <Card testID="text-to-deck-save-error" variant="soft" className="border-destructive">
              <Text className="text-sm text-destructive">{saveError}</Text>
            </Card>
          ) : null}

          {partialNotice && createdDeckId ? (
            <Card testID="text-to-deck-partial-notice" variant="soft" className="gap-3">
              <Text className="text-sm text-warning">{partialNotice}</Text>
              <Button
                testID="text-to-deck-open-deck-button"
                title="Mở bộ từ vừa tạo"
                onPress={() =>
                  router.replace({ pathname: '/decks/[id]', params: { id: createdDeckId } })
                }
              />
            </Card>
          ) : null}

          {!partialNotice ? (
            <View className="flex-row gap-3">
              <View className="flex-1">
                <Button
                  testID="text-to-deck-cancel-button"
                  title="Hủy"
                  variant="outline"
                  disabled={isSaving}
                  onPress={handleCancelPreview}
                />
              </View>
              <View className="flex-1">
                <Button
                  testID="text-to-deck-save-button"
                  title={`Lưu bộ từ (${selectedCards.length})`}
                  loading={isSaving}
                  disabled={isSaving || selectedCards.length === 0 || !deckTitle.trim()}
                  onPress={() => void handleSaveDeck()}
                />
              </View>
            </View>
          ) : null}
        </View>
      )}
    </ScreenContainer>
  )
}
