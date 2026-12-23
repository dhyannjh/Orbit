export type ReviewRating = 'again' | 'hard' | 'good' | 'easy'

/** Review history references the canonical card, never a deck membership. */
export interface CardReviewEvent {
  id: string
  cardId: string
  rating: ReviewRating
  reviewedAt: string
  nextReviewAt?: string
}
