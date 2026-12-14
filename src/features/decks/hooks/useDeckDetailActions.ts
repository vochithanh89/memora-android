import { useEffect, useRef, useState } from 'react'
import { cardsApi } from '@/api/cards.api'
import { decksApi } from '@/api/decks.api'
import { mapCardErrorMessage } from '@/features/cards/validation'
import { mapDeckErrorMessage } from '@/features/decks/validation'
import type { CardItem } from '@/types/deck'

export type DeckDeleteTarget = { kind: 'deck' } | { kind: 'card'; card: CardItem } | null

export function useDeckDetailActions({
  deckId,
  hasDeck,
  onDeckDeleted,
  onCardDeleted,
}: {
  deckId: string | undefined
  hasDeck: boolean
  onDeckDeleted: () => void
  onCardDeleted: () => void
}) {
  const [isDeleting, setIsDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)
  const [deletingCardId, setDeletingCardId] = useState<string | null>(null)
  const [confirmTarget, setConfirmTarget] = useState<DeckDeleteTarget>(null)
  const [cardError, setCardError] = useState<string | null>(null)

  const mountedRef = useRef(true)
  const deleteLockRef = useRef(false)

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

  async function performDeleteDeck() {
    if (!deckId || deleteLockRef.current || isDeleting) return
    deleteLockRef.current = true
    setIsDeleting(true)
    setDeleteError(null)
    try {
      await decksApi.deleteDeck(deckId)
      if (!mountedRef.current) return
      // Keep the dialog open with loading until the server confirms deletion so failures remain visible.
      setConfirmTarget(null)
      onDeckDeleted()
    } catch (err) {
      if (!mountedRef.current) return
      setDeleteError(mapDeckErrorMessage(err, 'Không thể xóa bộ từ.'))
    } finally {
      deleteLockRef.current = false
      if (mountedRef.current) {
        setIsDeleting(false)
      }
    }
  }

  function handleDeleteDeckPress() {
    if (!hasDeck || deleteLockRef.current || isDeleting) return
    setDeleteError(null)
    setConfirmTarget({ kind: 'deck' })
  }

  async function performDeleteCard(cardId: string) {
    if (deleteLockRef.current || deletingCardId) return
    deleteLockRef.current = true
    setDeletingCardId(cardId)
    setCardError(null)
    try {
      await cardsApi.deleteCard(cardId)
      if (!mountedRef.current) return
      setConfirmTarget(null)
      onCardDeleted()
    } catch (err) {
      if (!mountedRef.current) return
      setCardError(mapCardErrorMessage(err, 'Không thể xóa thẻ.'))
    } finally {
      deleteLockRef.current = false
      if (mountedRef.current) {
        setDeletingCardId(null)
      }
    }
  }

  function handleDeleteCardPress(card: CardItem) {
    if (deleteLockRef.current || deletingCardId) return
    setCardError(null)
    setConfirmTarget({ kind: 'card', card })
  }

  function confirmDelete() {
    if (confirmTarget?.kind === 'deck') {
      void performDeleteDeck()
    } else if (confirmTarget?.kind === 'card') {
      void performDeleteCard(confirmTarget.card.id)
    }
  }

  function cancelDelete() {
    if (deleteLockRef.current || isDeleting || Boolean(deletingCardId)) return
    setConfirmTarget(null)
  }

  return {
    isDeleting,
    deleteError,
    deletingCardId,
    confirmTarget,
    cardError,
    handleDeleteDeckPress,
    handleDeleteCardPress,
    confirmDelete,
    cancelDelete,
  }
}
