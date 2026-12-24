export type ReviewRating = 'again' | 'hard' | 'good' | 'easy'
import type { StoredFsrsCard } from './scheduler'

/** Review history references the canonical card, never a deck membership. */
export interface CardReviewEvent {
  id: string
  cardId: string
  rating: ReviewRating
  reviewedAt: string
  nextReviewAt?: string
  fsrs?: StoredFsrsCard
}
