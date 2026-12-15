import type { CardReviewEvent, ReviewRating } from './model'

export interface ReviewSchedule {
  dueAt: string | null
  intervalDays: number
  easeFactor: number
  repetitions: number
}

const QUALITY: Record<ReviewRating, number> = { again: 1, hard: 3, good: 4, easy: 5 }

/** Small, deterministic SM-2 schedule derived from the card's canonical review history. */
export function scheduleFromReviews(events: CardReviewEvent[]): ReviewSchedule {
  let easeFactor = 2.5
  let repetitions = 0
  let intervalDays = 0
  let dueAt: string | null = null

  for (const event of [...events].sort((a, b) => a.reviewedAt.localeCompare(b.reviewedAt))) {
    const quality = QUALITY[event.rating]
    if (quality < 3) {
      repetitions = 0
      intervalDays = 1
    } else {
      repetitions += 1
      intervalDays = repetitions === 1 ? 1 : repetitions === 2 ? 6 : Math.ceil(intervalDays * easeFactor)
    }
    const delta = 5 - quality
    easeFactor = Math.max(1.3, easeFactor + 0.1 - delta * (0.08 + delta * 0.02))
    dueAt = new Date(Date.parse(event.reviewedAt) + intervalDays * 86_400_000).toISOString()
  }

  return { dueAt, intervalDays, easeFactor, repetitions }
}

export function isDue(events: CardReviewEvent[], now = new Date()): boolean {
  const schedule = scheduleFromReviews(events)
  return schedule.dueAt === null || Date.parse(schedule.dueAt) <= now.getTime()
}

export function intervalLabel(rating: ReviewRating, events: CardReviewEvent[]): string {
  const preview = scheduleFromReviews([...events, {
    id: 'preview', cardId: 'preview', rating, reviewedAt: new Date().toISOString(),
  }])
  return preview.intervalDays === 1 ? '1 day' : `${preview.intervalDays} days`
}
