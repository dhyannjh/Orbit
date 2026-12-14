export type DeckCategoryKind = 'subject' | 'grade' | 'exam' | 'audience' | 'topic' | 'custom'
export type DeckCategoryScope = 'system' | 'personal'

/** Decks and subdecks share this shape; parentDeckId defines the tree. */
export interface Deck {
  id: string
  name: string
  parentDeckId: string | null
  createdAt: string
  updatedAt: string
}

/** Direct membership only. Descendant contents are resolved by the repository. */
export interface DeckCardMembership {
  deckId: string
  cardId: string
  addedAt: string
}

/** Reusable label that can be attached to decks anywhere in the tree. */
export interface DeckCategory {
  id: string
  name: string
  normalizedName: string
  kind: DeckCategoryKind
  scope: DeckCategoryScope
  createdAt: string
}

export interface DeckCategoryMembership {
  deckId: string
  categoryId: string
  addedAt: string
}
