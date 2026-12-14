import * as DocumentPicker from 'expo-document-picker'
import { File } from 'expo-file-system'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { ArrowLeft, CheckCircle2, Eye, FileSpreadsheet, FileUp } from 'lucide-react-native'
import { useEffect, useRef, useState } from 'react'
import { Text, View } from 'react-native'
import { cardsApi } from '@/api/cards.api'
import {
  Badge,
  Button,
  Card,
  IconButton,
  Input,
  LoadingState,
  ScreenContainer,
} from '@/components/ui'
import { clearCachedDeckCards } from '@/features/cards/card-cache'
import { mapImportErrorMessage, parseAndValidateCsv } from '@/features/cards/csv'
import { isValidDeckIdParam } from '@/features/study/session'
import { isOfflineOrNetworkError, useNetworkStore } from '@/stores/network.store'
import { useThemeColors } from '@/theme'
import type { ImportCardsResponse, ImportRow } from '@/types/deck'

const MAX_PREVIEW_ROWS = 50

export default function CsvImportScreen() {
  const router = useRouter()
  const colors = useThemeColors()
  const connectivity = useNetworkStore((s) => s.connectivity)

  const params = useLocalSearchParams<{
    deckId?: string | string[]
    deckTitle?: string | string[]
  }>()
  const rawDeckId = Array.isArray(params.deckId) ? params.deckId[0] : params.deckId
  const rawDeckTitle = Array.isArray(params.deckTitle) ? params.deckTitle[0] : params.deckTitle
  const deckId = rawDeckId?.trim() ?? ''
  const deckTitle = rawDeckTitle ?? 'Bộ từ'

  const [fileName, setFileName] = useState<string | null>(null)
  const [csvText, setCsvText] = useState('')
  const [isPicking, setIsPicking] = useState(false)
  const [isPreviewing, setIsPreviewing] = useState(false)
  const [isImporting, setIsImporting] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [preview, setPreview] = useState<ImportCardsResponse | null>(null)
  const [importResult, setImportResult] = useState<ImportCardsResponse | null>(null)

  const submitLockRef = useRef(false)
  const mountedRef = useRef(true)

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

  async function handlePickFile() {
    if (isPicking || isPreviewing || isImporting) return
    setIsPicking(true)
    setErrorMessage(null)

    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: ['text/csv', 'text/comma-separated-values', 'text/plain', '*/*'],
        copyToCacheDirectory: true,
        multiple: false,
      })

      if (result.canceled) return
      const asset = result.assets?.[0]
      if (!asset?.uri) {
        if (mountedRef.current) setErrorMessage('Không thể đọc tệp đã chọn.')
        return
      }

      const content = await new File(asset.uri).text()
      if (!mountedRef.current) return
      setFileName(asset.name ?? 'import.csv')
      setCsvText(content)
      setPreview(null)
      setImportResult(null)
    } catch {
      if (mountedRef.current) {
        setErrorMessage('Không thể đọc nội dung tệp CSV trên thiết bị.')
      }
    } finally {
      if (mountedRef.current) {
        setIsPicking(false)
      }
    }
  }

  async function handlePreview() {
    if (submitLockRef.current || isPreviewing || isImporting) return
    if (!isValidDeckIdParam(deckId)) {
      setErrorMessage('Mã bộ từ không hợp lệ.')
      return
    }

    setErrorMessage(null)
    setPreview(null)
    setImportResult(null)

    const localCheck = parseAndValidateCsv(csvText)
    if (!localCheck.ok) {
      setErrorMessage(localCheck.errorMessage)
      return
    }

    submitLockRef.current = true
    setIsPreviewing(true)

    try {
      const response = await cardsApi.importCards(deckId, { csv: csvText, dryRun: true })
      useNetworkStore.getState().markOnline()
      if (!mountedRef.current) return
      setPreview(response)
    } catch (err) {
      if (isOfflineOrNetworkError(err)) {
        useNetworkStore.getState().markError(err)
      }
      if (mountedRef.current) {
        setErrorMessage(mapImportErrorMessage(err))
      }
    } finally {
      submitLockRef.current = false
      if (mountedRef.current) {
        setIsPreviewing(false)
      }
    }
  }

  async function handleConfirmImport() {
    if (!preview || preview.valid === 0 || submitLockRef.current || isImporting) return
    if (!isValidDeckIdParam(deckId)) return

    submitLockRef.current = true
    setIsImporting(true)
    setErrorMessage(null)

    try {
      const response = await cardsApi.importCards(deckId, { csv: csvText, dryRun: false })
      useNetworkStore.getState().markOnline()
      clearCachedDeckCards(deckId)
      if (!mountedRef.current) return
      setImportResult(response)
      setPreview(null)
    } catch (err) {
      if (isOfflineOrNetworkError(err)) {
        useNetworkStore.getState().markError(err)
      }
      if (mountedRef.current) {
        setErrorMessage(mapImportErrorMessage(err))
      }
    } finally {
      submitLockRef.current = false
      if (mountedRef.current) {
        setIsImporting(false)
      }
    }
  }

  function renderPreviewRow(row: ImportRow) {
    const statusBadge = row.error ? (
      <Badge label="Lỗi" variant="destructive" />
    ) : row.duplicate ? (
      <Badge label="Trùng" variant="warning" />
    ) : (
      <Badge label="Hợp lệ" variant="success" />
    )

    return (
      <Card key={`${row.line}-${row.card.word ?? ''}`} variant="outlined" className="gap-1.5">
        <View className="flex-row items-center justify-between gap-2">
          <Text className="text-xs font-medium text-muted">Dòng {row.line}</Text>
          {statusBadge}
        </View>
        <Text className="text-sm font-bold text-foreground">
          {row.card.word || '(trống từ)'}
        </Text>
        <Text className="text-xs text-foreground">
          {row.card.meaning || '(trống nghĩa)'}
        </Text>
        {row.card.ipa || row.card.partOfSpeech ? (
          <Text className="text-xs text-muted">
            {[row.card.ipa, row.card.partOfSpeech].filter(Boolean).join(' • ')}
          </Text>
        ) : null}
        {row.error ? (
          <Text className="text-xs font-medium text-destructive">{row.error}</Text>
        ) : row.duplicate ? (
          <Text className="text-xs font-medium text-warning">
            Từ này đã tồn tại trong bộ từ hoặc bị lặp trong tệp (sẽ được bỏ qua).
          </Text>
        ) : null}
      </Card>
    )
  }

  const duplicateCount = preview ? preview.rows.filter((r) => r.duplicate).length : 0
  const invalidCount = preview ? preview.rows.filter((r) => Boolean(r.error)).length : 0
  const displayedRows = preview ? preview.rows.slice(0, MAX_PREVIEW_ROWS) : []

  return (
    <ScreenContainer keyboardAvoiding>
      <View className="flex-row items-center gap-3">
        <IconButton
          testID="csv-back-button"
          accessibilityLabel="Quay lại"
          icon={<ArrowLeft size={20} color={colors.foreground} strokeWidth={2} />}
          onPress={() => router.back()}
        />
        <View className="flex-1">
          <Text className="text-xl font-bold text-foreground">Nhập thẻ từ CSV</Text>
          <Text numberOfLines={1} className="text-xs text-muted">
            {deckTitle}
          </Text>
        </View>
      </View>

      {connectivity === 'offline' ? (
        <View
          testID="csv-offline-banner"
          className="rounded-xl border border-warning/30 bg-warning/10 p-3.5"
        >
          <Text className="text-sm font-medium text-warning">
            Nhập CSV cần kết nối Internet để kiểm tra trùng lặp và lưu thẻ lên máy chủ.
          </Text>
        </View>
      ) : null}

      {importResult ? (
        <Card testID="csv-result-card" variant="elevated" className="gap-4">
          <View className="items-center gap-2 pt-2">
            <View className="h-12 w-12 items-center justify-center rounded-full bg-success/15">
              <CheckCircle2 size={26} color={colors.success} strokeWidth={2} />
            </View>
            <Text className="text-center text-xl font-bold text-foreground">
              Nhập CSV hoàn tất
            </Text>
            <Text testID="csv-result-summary" className="text-center text-sm text-muted">
              Đã thêm thành công {importResult.created} / {importResult.valid} thẻ hợp lệ vào bộ từ.
            </Text>
          </View>
          <Button
            testID="csv-done-button"
            title="Quay về bộ từ"
            onPress={() => router.back()}
          />
        </Card>
      ) : preview ? (
        <View testID="csv-preview-section" className="gap-4">
          <Card variant="soft" className="gap-3">
            <Text className="text-base font-bold text-foreground">Kết quả kiểm tra</Text>
            <View className="flex-row flex-wrap gap-2">
              <Badge label={`Tổng: ${preview.rows.length}`} variant="neutral" />
              <Badge label={`Hợp lệ: ${preview.valid}`} variant="success" />
              {duplicateCount > 0 ? (
                <Badge label={`Trùng: ${duplicateCount}`} variant="warning" />
              ) : null}
              {invalidCount > 0 ? (
                <Badge label={`Lỗi: ${invalidCount}`} variant="destructive" />
              ) : null}
            </View>
          </Card>

          {errorMessage ? (
            <View
              testID="csv-error-banner"
              className="rounded-xl border border-destructive/30 bg-destructive/10 p-3.5"
            >
              <Text className="text-sm font-medium text-destructive">{errorMessage}</Text>
            </View>
          ) : null}

          <View className="gap-2.5">
            {displayedRows.map(renderPreviewRow)}
            {preview.rows.length > MAX_PREVIEW_ROWS ? (
              <Text className="text-center text-xs text-muted">
                Đang hiển thị {MAX_PREVIEW_ROWS} / {preview.rows.length} dòng đầu tiên.
              </Text>
            ) : null}
          </View>

          <View className="gap-2.5">
            <Button
              testID="csv-confirm-button"
              title={`Xác nhận nhập (${preview.valid} thẻ)`}
              loading={isImporting}
              disabled={preview.valid === 0 || isImporting || connectivity === 'offline'}
              onPress={() => void handleConfirmImport()}
            />
            <Button
              testID="csv-cancel-button"
              title="Hủy"
              variant="outline"
              disabled={isImporting}
              onPress={() => {
                setPreview(null)
                setErrorMessage(null)
              }}
            />
          </View>
        </View>
      ) : (
        <View className="gap-4">
          <Card variant="outlined" className="gap-2.5">
            <View className="flex-row items-center gap-2">
              <FileSpreadsheet size={18} color={colors.primary} strokeWidth={2} />
              <Text className="text-sm font-bold text-foreground">Định dạng CSV hỗ trợ</Text>
            </View>
            <Text className="text-xs leading-5 text-muted">
              Hỗ trợ UTF-8 (tiếng Việt), dấu ngoặc kép, dấu phẩy hoặc tab. Các cột theo thứ tự:
              word, meaning, ipa, partOfSpeech, example (có thể có hoặc không có dòng tiêu đề). Tối
              đa 2.000 dòng.
            </Text>
          </Card>

          <Button
            testID="csv-pick-file-button"
            title={fileName ? `Đã chọn: ${fileName}` : 'Chọn tệp CSV từ máy'}
            variant="secondary"
            loading={isPicking}
            disabled={isPicking || isPreviewing}
            leftIcon={<FileUp size={18} color={colors.foreground} strokeWidth={2} />}
            onPress={() => void handlePickFile()}
          />

          <Input
            testID="csv-text-input"
            label="Nội dung CSV (hoặc dán trực tiếp)"
            value={csvText}
            onChangeText={(value) => {
              setCsvText(value)
              if (errorMessage) setErrorMessage(null)
            }}
            placeholder={'word,meaning,ipa,partOfSpeech,example\nresilient,kiên cường,/rɪˈzɪl.i.ənt/,adjective,She is resilient.'}
            multiline
            numberOfLines={6}
            autoCapitalize="none"
            autoCorrect={false}
            editable={!isPreviewing}
          />

          {errorMessage ? (
            <View
              testID="csv-error-banner"
              className="rounded-xl border border-destructive/30 bg-destructive/10 p-3.5"
            >
              <Text className="text-sm font-medium text-destructive">{errorMessage}</Text>
            </View>
          ) : null}

          {isPreviewing ? (
            <LoadingState testID="csv-loading" variant="spinner" message="Đang kiểm tra dữ liệu..." />
          ) : (
            <Button
              testID="csv-preview-button"
              title="Kiểm tra & Xem trước"
              disabled={csvText.trim().length === 0 || connectivity === 'offline'}
              leftIcon={<Eye size={18} color={colors.primaryForeground} strokeWidth={2} />}
              onPress={() => void handlePreview()}
            />
          )}
        </View>
      )}
    </ScreenContainer>
  )
}
