import { fireEvent, render, waitFor } from '@testing-library/react-native'
import * as DocumentPicker from 'expo-document-picker'
import React from 'react'
import { cardsApi, createCardsApi } from '@/api/cards.api'
import type { ApiClient } from '@/api/client'
import { ApiError } from '@/api/errors'
import { getCachedDeckCard, setCachedDeckCards } from '@/features/cards/card-cache'
import { mapImportErrorMessage, parseAndValidateCsv, parseCsv } from '@/features/cards/csv'
import { useNetworkStore } from '@/stores/network.store'
import type { CardItem } from '@/types/deck'
import CsvImportScreen from '../../app/cards/import'

const mockBack = jest.fn()
let mockSearchParams: Record<string, string | undefined> = {}
let mockFileText = ''

jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: 'View',
  SafeAreaProvider: 'View',
}))

jest.mock('nativewind', () => ({
  vars: (v: Record<string, string>) => v,
  useColorScheme: () => ({
    colorScheme: 'light',
    toggleColorScheme: jest.fn(),
  }),
}))

jest.mock('expo-router', () => ({
  useRouter: () => ({ back: mockBack, push: jest.fn(), replace: jest.fn() }),
  useLocalSearchParams: () => mockSearchParams,
}))

jest.mock('expo-document-picker', () => ({
  getDocumentAsync: jest.fn(),
}))

jest.mock('expo-file-system', () => ({
  Directory: jest.fn(),
  Paths: { document: null },
  File: jest.fn().mockImplementation(() => ({
    text: jest.fn(async () => mockFileText),
  })),
}))

describe('CP14 — CSV Parser, Validation & API', () => {
  it('parses UTF-8 BOM, Vietnamese text, quoted commas, escaped quotes, and embedded newlines', () => {
    const raw =
      '\uFEFFword,meaning,ipa,partOfSpeech,example\r\n' +
      '"take, over","tiếp quản, ""chiếm lĩnh""",/teɪk ˈoʊvər/,phrasal verb,"Line 1\nLine 2"\r\n' +
      '\r\n' +
      'kiên cường,bền bỉ,,,\r\n'

    const parsed = parseCsv(raw)
    expect(parsed).toHaveLength(3)
    expect(parsed[1]).toEqual([
      'take, over',
      'tiếp quản, "chiếm lĩnh"',
      '/teɪk ˈoʊvər/',
      'phrasal verb',
      'Line 1\nLine 2',
    ])
    expect(parsed[2]).toEqual(['kiên cường', 'bền bỉ', '', '', ''])
  })

  it('supports Vietnamese header aliases, default columns, invalid rows, empty fields, and duplicates', () => {
    const csvWithAliases = [
      'Từ,Nghĩa,Phiên âm,Loại từ,Ví dụ',
      'resilient,kiên cường,/rɪˈzɪl.i.ənt/,adjective,She is resilient.',
      'RESILIENT,trùng lặp,,,',
      ',thiếu từ vựng,,,',
      'valid_word,nghĩa hợp lệ,,,',
    ].join('\n')

    const result = parseAndValidateCsv(csvWithAliases)
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.hasHeader).toBe(true)
      expect(result.validCount).toBe(2)
      expect(result.duplicateCount).toBe(1)
      expect(result.invalidCount).toBe(1)
      expect(result.rows[1]?.duplicate).toBe(true)
      expect(result.rows[2]?.error).toBeTruthy()
    }

    // Without recognized header -> uses default column order
    const noHeader = parseAndValidateCsv('ubiquitous,phổ biến\n')
    expect(noHeader.ok).toBe(true)
    if (noHeader.ok) {
      expect(noHeader.hasHeader).toBe(false)
      expect(noHeader.validCount).toBe(1)
    }

    // Header-only or empty CSV fails gracefully
    expect(parseAndValidateCsv('word,meaning\n').ok).toBe(false)
    expect(parseAndValidateCsv('   ').ok).toBe(false)
  })

  it('calls POST /v1/decks/:id/cards/import and maps 401/404/400/network errors', async () => {
    const post = jest.fn().mockResolvedValueOnce({
      rows: [{ line: 2, card: { word: 'alpha', meaning: 'một' } }],
      valid: 1,
      created: 1,
      maxRows: 2000,
    })

    const api = createCardsApi({ post } as unknown as ApiClient)
    const res = await api.importCards('deck-1', { csv: 'word,meaning\nalpha,một', dryRun: false })
    expect(res.created).toBe(1)
    expect(post).toHaveBeenCalledWith('/v1/decks/deck-1/cards/import', {
      csv: 'word,meaning\nalpha,một',
      dryRun: false,
    })

    expect(
      mapImportErrorMessage(new ApiError({ code: 'UNAUTHORIZED', message: 'unauth', status: 401 })),
    ).toContain('hết hạn')
    expect(
      mapImportErrorMessage(new ApiError({ code: 'NOT_FOUND', message: '404', status: 404 })),
    ).toContain('Không tìm thấy')
    expect(
      mapImportErrorMessage(
        new ApiError({ code: 'import_empty', message: 'No rows', status: 400 }),
      ),
    ).toContain('không có dòng dữ liệu')
    expect(
      mapImportErrorMessage(
        new ApiError({
          code: 'NETWORK_ERROR',
          message: 'net',
          status: 0,
          isNetworkError: true,
        }),
      ),
    ).toContain('kết nối Internet')
  })
})

describe('CP14 — CsvImportScreen UI Flow', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    useNetworkStore.setState({ connectivity: 'online' })
    mockSearchParams = { deckId: 'deck-1', deckTitle: 'IELTS Core' }
    mockFileText = ''
  })

  it('picks a CSV file, previews via dryRun=true, supports cancel, confirms import, clears cache, and navigates back', async () => {
    mockFileText = 'word,meaning\nresilient,kiên cường\nalpha,một'
    ;(DocumentPicker.getDocumentAsync as jest.Mock).mockResolvedValueOnce({
      canceled: false,
      assets: [{ uri: 'file:///cache/vocab.csv', name: 'vocab.csv' }],
    })

    setCachedDeckCards('deck-1', [
      {
        id: 'old-1',
        deckId: 'deck-1',
        word: 'old',
        meaning: 'cũ',
        ipa: null,
        partOfSpeech: null,
        example: null,
        createdAt: '2026-12-01T00:00:00.000Z',
        updatedAt: '2026-12-01T00:00:00.000Z',
        status: 'new',
        dueAt: null,
        recallProbability: null,
        difficulty: null,
        wordLevel: null,
      } satisfies CardItem,
    ])

    const importSpy = jest
      .spyOn(cardsApi, 'importCards')
      .mockResolvedValueOnce({
        rows: [
          { line: 2, card: { word: 'resilient', meaning: 'kiên cường' } },
          { line: 3, card: { word: 'alpha', meaning: 'một' }, duplicate: true },
        ],
        valid: 1,
        created: 0,
        maxRows: 2000,
      })
      .mockResolvedValueOnce({
        rows: [
          { line: 2, card: { word: 'resilient', meaning: 'kiên cường' } },
          { line: 3, card: { word: 'alpha', meaning: 'một' }, duplicate: true },
        ],
        valid: 1,
        created: 0,
        maxRows: 2000,
      })
      .mockResolvedValueOnce({
        rows: [
          { line: 2, card: { word: 'resilient', meaning: 'kiên cường' } },
          { line: 3, card: { word: 'alpha', meaning: 'một' }, duplicate: true },
        ],
        valid: 1,
        created: 1,
        maxRows: 2000,
      })

    const view = await render(React.createElement(CsvImportScreen))

    // Pick file
    await fireEvent.press(view.getByTestId('csv-pick-file-button'))
    await waitFor(() => expect(view.getByTestId('csv-text-input').props.value).toBe(mockFileText))

    // Preview (dryRun: true)
    await fireEvent.press(view.getByTestId('csv-preview-button'))
    await waitFor(() => expect(view.getByTestId('csv-preview-section')).toBeTruthy())
    expect(importSpy).toHaveBeenNthCalledWith(1, 'deck-1', {
      csv: mockFileText,
      dryRun: true,
    })

    // Cancel preview -> does NOT call dryRun: false
    await fireEvent.press(view.getByTestId('csv-cancel-button'))
    expect(view.queryByTestId('csv-preview-section')).toBeNull()
    expect(importSpy).toHaveBeenCalledTimes(1)

    // Preview again and Confirm import (dryRun: false)
    await fireEvent.press(view.getByTestId('csv-preview-button'))
    await waitFor(() => expect(view.getByTestId('csv-confirm-button')).toBeTruthy())
    await fireEvent.press(view.getByTestId('csv-confirm-button'))

    await waitFor(() => expect(view.getByTestId('csv-result-card')).toBeTruthy())
    expect(importSpy).toHaveBeenNthCalledWith(3, 'deck-1', {
      csv: mockFileText,
      dryRun: false,
    })
    expect(getCachedDeckCard('deck-1', 'old-1')).toBeUndefined()

    await fireEvent.press(view.getByTestId('csv-done-button'))
    expect(mockBack).toHaveBeenCalledTimes(1)
  })

  it('displays auth/API failure and blocks import when offline', async () => {
    useNetworkStore.setState({ connectivity: 'offline' })
    const offlineView = await render(React.createElement(CsvImportScreen))
    expect(offlineView.getByTestId('csv-offline-banner')).toBeTruthy()
    expect(
      offlineView.getByTestId('csv-preview-button').props.accessibilityState?.disabled,
    ).toBe(true)

    useNetworkStore.setState({ connectivity: 'online' })
    jest.spyOn(cardsApi, 'importCards').mockRejectedValueOnce(
      new ApiError({ code: 'UNAUTHORIZED', message: 'Unauthorized', status: 401 }),
    )

    const view = await render(React.createElement(CsvImportScreen))
    await fireEvent.changeText(view.getByTestId('csv-text-input'), 'word,meaning\nhello,xin chào')
    await fireEvent.press(view.getByTestId('csv-preview-button'))
    await waitFor(() => expect(view.getByTestId('csv-error-banner')).toBeTruthy())
  })
})
