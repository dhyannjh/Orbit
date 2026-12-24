import { useEffect, useState } from 'react'
import type { FlashCard } from '../flashcards/FlashCard'
import type { OrbitRepository } from '../../storage/OrbitRepository'
import type { ReviewRating } from './model'
import { MathText } from '../math/MathText'

const RATINGS: { rating: ReviewRating; label: string }[] = [
  { rating: 'again', label: 'Couldn’t Remember' },
  { rating: 'hard', label: 'Needs Practice' },
  { rating: 'good', label: 'Remembered' },
  { rating: 'easy', label: 'Remembered Easily' },
]

function shuffledIds(cards: FlashCard[]): string[] {
  const ids = cards.map((card) => card.id)
  for (let index = ids.length - 1; index > 0; index--) {
    const other = Math.floor(Math.random() * (index + 1))
    ;[ids[index], ids[other]] = [ids[other], ids[index]]
  }
  return ids
}

export function ShuffleCards({ cards, deckName, repository, onClose }: {
  cards: FlashCard[]
  deckName: string
  repository: OrbitRepository
  onClose: () => void
}) {
  const [queue, setQueue] = useState(() => shuffledIds(cards))
  const [flipped, setFlipped] = useState(false)
  const [completed, setCompleted] = useState(0)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const card = cards.find((item) => item.id === queue[0])

  useEffect(() => {
    function handleKey(event: KeyboardEvent) {
      if (event.key === 'Escape' && !saving) onClose()
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [onClose, saving])

  async function rate(rating: ReviewRating) {
    if (!card || saving) return
    setSaving(true)
    setError('')
    try {
      await repository.recordReview(card.id, rating)
      const remaining = queue.slice(1)
      if (rating === 'again' || rating === 'hard') {
        // Revisit difficult cards after a few other cards, or immediately in a short deck.
        remaining.splice(Math.min(rating === 'again' ? 2 : 5, remaining.length), 0, card.id)
      } else {
        setCompleted((count) => count + 1)
      }
      setQueue(remaining)
      setFlipped(false)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not save this review. Please try again.')
    } finally {
      setSaving(false)
    }
  }

  return <div className="viewer-backdrop">
    <section className="card-viewer" role="dialog" aria-modal="true" aria-label={`Shuffle cards in ${deckName}`}>
      <header className="viewer-header"><div><span className="viewer-deck">{deckName}</span><span className="viewer-count">Shuffle cards · {completed} of {cards.length} completed</span></div><button className="viewer-close" onClick={onClose} disabled={saving} aria-label="Close shuffle session">×</button></header>
      <div className="shuffle-progress" role="progressbar" aria-label="Cards completed" aria-valuenow={completed} aria-valuemin={0} aria-valuemax={cards.length}><span style={{ width: `${cards.length ? completed / cards.length * 100 : 100}%` }} /></div>
      {error && <p className="message message-error" role="alert">{error}</p>}
      {card ? <>
        <button className={`viewer-flip${flipped ? ' is-flipped' : ''}`} onClick={() => setFlipped((value) => !value)} aria-label={flipped ? 'Show question' : 'Reveal answer'}>
          <span className="viewer-flip-inner">
            <span className="viewer-face viewer-front" aria-hidden={flipped}><span className="viewer-face-label">QUESTION</span><span className="viewer-face-content"><MathText text={card.content.prompt} /></span><span className="viewer-face-hint">Click to reveal answer</span></span>
            <span className="viewer-face viewer-back" aria-hidden={!flipped}><span className="viewer-face-label">ANSWER</span><span className="viewer-face-content"><MathText text={card.content.answer} /></span><span className="viewer-face-hint">Click to show question</span></span>
          </span>
        </button>
        {flipped && <div className="shuffle-ratings" aria-label="Rate your recall">{RATINGS.map(({ rating, label }) => <button key={rating} className="button button-secondary" disabled={saving} onClick={() => void rate(rating)}>{label}</button>)}</div>}
      </> : <div className="shuffle-finished"><h2>Session complete</h2><p>You’ve completed all {completed} cards.</p><button className="button button-primary" onClick={onClose}>Return to deck</button></div>}
    </section>
  </div>
}
