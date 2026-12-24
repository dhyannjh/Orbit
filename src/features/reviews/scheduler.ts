import { DefaultScheduler, Rating, type DefaultSchedulerCard } from 'ts-fsrs'
import type { CardReviewEvent, ReviewRating } from './model'

export type StoredFsrsCard = Omit<DefaultSchedulerCard<'FSRS-6'>, 'dueAt' | 'lastReviewAt'> & {
  dueAt: string
  lastReviewAt: string | null
  model: 'FSRS-6'
}

const grades = { again: Rating.Again, hard: Rating.Hard, good: Rating.Good, easy: Rating.Easy } satisfies Record<ReviewRating, Rating>
const scheduler = DefaultScheduler({ version: 'FSRS-6', enableFuzz: false, desiredRetention: 0.9 })
export async function initializeScheduler(): Promise<void> { await scheduler }

/** Replay legacy ratings in order so existing history initializes the FSRS memory state. */
export async function scheduleReviews(events: CardReviewEvent[]): Promise<CardReviewEvent[]> {
  if (!events.length) return []
  const fsrs = await scheduler
  const ordered = [...events].sort((a, b) => a.reviewedAt.localeCompare(b.reviewedAt))
  let card: DefaultSchedulerCard<'FSRS-6'> = { ...fsrs.newCard({ now: new Date(ordered[0].reviewedAt) }), cardId: ordered[0].cardId }
  return ordered.map((event) => {
    const result = fsrs.review({ card, grade: grades[event.rating], now: new Date(event.reviewedAt) })
    card = result.card
    return {
      ...event,
      nextReviewAt: card.dueAt.toISOString(),
      fsrs: { ...card, dueAt: card.dueAt.toISOString(), lastReviewAt: card.lastReviewAt?.toISOString() ?? null, model: 'FSRS-6' },
    }
  })
}
