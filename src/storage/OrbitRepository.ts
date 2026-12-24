import type { FlashCard } from '../features/flashcards/FlashCard'
import type {
  Deck,
  DeckCategory,
  DeckCategoryKind,
  DeckCategoryScope,
} from '../features/decks/model'
import type { CardReviewEvent, ReviewRating } from '../features/reviews/model'

export interface CreateDeckInput {
  name: string
  parentDeckId?: string | null
}

export interface CreateCategoryInput {
  name: string
  kind: DeckCategoryKind
  scope: DeckCategoryScope
}

export type UpdateCategoryInput = Omit<CreateCategoryInput, 'scope'>

/** Storage boundary for local or future remote implementations. */
export interface OrbitRepository {
  createDeck(input: CreateDeckInput): Promise<Deck>
  getDeck(deckId: string): Promise<Deck | undefined>
  listDecks(): Promise<Deck[]>
  renameDeck(deckId: string, name: string): Promise<Deck>
  moveDeck(deckId: string, parentDeckId: string | null): Promise<Deck>
  deleteDeck(deckId: string): Promise<void>

  saveCard(card: FlashCard): Promise<void>
  getCard(cardId: string): Promise<FlashCard | undefined>
  deleteCard(cardId: string): Promise<void>
  addCardToDeck(cardId: string, deckId: string): Promise<void>
  removeCardFromDeck(cardId: string, deckId: string): Promise<void>
  listCardsInDeck(deckId: string, includeSubdecks?: boolean): Promise<FlashCard[]>

  createCategory(input: CreateCategoryInput): Promise<DeckCategory>
  updateCategory(categoryId: string, input: UpdateCategoryInput): Promise<DeckCategory>
  deleteCategory(categoryId: string): Promise<void>
  assignCategoryToDeck(categoryId: string, deckId: string): Promise<void>
  removeCategoryFromDeck(categoryId: string, deckId: string): Promise<void>
  listCategories(): Promise<DeckCategory[]>
  listCategoriesForDeck(deckId: string): Promise<DeckCategory[]>

  recordReview(cardId: string, rating: ReviewRating, reviewedAt?: string): Promise<CardReviewEvent>
  listReviewEvents(cardId: string): Promise<CardReviewEvent[]>
  migrateReviewHistory(): Promise<void>
}
