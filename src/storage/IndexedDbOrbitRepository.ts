import { FlashCard, type FlashCardData } from '../features/flashcards/FlashCard'
import type {
  Deck,
  DeckCardMembership,
  DeckCategory,
  DeckCategoryMembership,
} from '../features/decks/model'
import type { CardReviewEvent, ReviewRating } from '../features/reviews/model'
import { initializeScheduler, scheduleReviews } from '../features/reviews/scheduler'
import type { CreateCategoryInput, CreateDeckInput, OrbitRepository, UpdateCategoryInput } from './OrbitRepository'

const DATABASE_VERSION = 1
const DEFAULT_DATABASE_NAME = 'orbit-local'

type StoreName =
  | 'flashCards'
  | 'decks'
  | 'deckCardMemberships'
  | 'categories'
  | 'deckCategoryMemberships'
  | 'reviewEvents'

export class IndexedDbOrbitRepository implements OrbitRepository {
  private readonly database: Promise<IDBDatabase>

  constructor(databaseName = DEFAULT_DATABASE_NAME) {
    this.database = openDatabase(databaseName)
  }

  async createDeck(input: CreateDeckInput): Promise<Deck> {
    const name = requireText(input.name, 'Deck name')
    const now = new Date().toISOString()
    const deck: Deck = {
      id: crypto.randomUUID(),
      name,
      parentDeckId: input.parentDeckId ?? null,
      createdAt: now,
      updatedAt: now,
    }

    await this.withTransaction(['decks'], 'readwrite', async (transaction) => {
      const store = transaction.objectStore('decks')
      if (deck.parentDeckId && !(await requestResult(store.get(deck.parentDeckId)))) {
        throw new Error('Parent deck does not exist.')
      }
      store.add(deck)
    })
    return deck
  }

  getDeck(deckId: string): Promise<Deck | undefined> {
    return this.withTransaction(['decks'], 'readonly', (transaction) =>
      requestResult(transaction.objectStore('decks').get(deckId)),
    )
  }

  listDecks(): Promise<Deck[]> {
    return this.withTransaction(['decks'], 'readonly', (transaction) =>
      requestResult(transaction.objectStore('decks').getAll()),
    )
  }

  async renameDeck(deckId: string, name: string): Promise<Deck> {
    const cleanName = requireText(name, 'Deck name')
    return this.withTransaction(['decks'], 'readwrite', async (transaction) => {
      const store = transaction.objectStore('decks')
      const deck = await requestResult<Deck | undefined>(store.get(deckId))
      if (!deck) throw new Error('Deck does not exist.')
      const updated = { ...deck, name: cleanName, updatedAt: new Date().toISOString() }
      store.put(updated)
      return updated
    })
  }

  async moveDeck(deckId: string, parentDeckId: string | null): Promise<Deck> {
    return this.withTransaction(['decks'], 'readwrite', async (transaction) => {
      const store = transaction.objectStore('decks')
      const decks = await requestResult<Deck[]>(store.getAll())
      const byId = new Map(decks.map((deck) => [deck.id, deck]))
      const deck = byId.get(deckId)
      if (!deck) throw new Error('Deck does not exist.')
      if (parentDeckId === deckId) throw new Error('A deck cannot be its own parent.')
      if (parentDeckId && !byId.has(parentDeckId)) throw new Error('Parent deck does not exist.')

      let ancestorId = parentDeckId
      while (ancestorId) {
        if (ancestorId === deckId) throw new Error('Moving this deck would create a cycle.')
        ancestorId = byId.get(ancestorId)?.parentDeckId ?? null
      }

      const updated: Deck = { ...deck, parentDeckId, updatedAt: new Date().toISOString() }
      store.put(updated)
      return updated
    })
  }

  async deleteDeck(deckId: string): Promise<void> {
    await this.withTransaction(['decks', 'deckCardMemberships', 'deckCategoryMemberships'], 'readwrite', async (transaction) => {
      const decks = transaction.objectStore('decks')
      const deck = await requestResult<Deck | undefined>(decks.get(deckId))
      if (!deck) return
      const allDecks = await requestResult<Deck[]>(decks.getAll())
      if (allDecks.some((candidate) => candidate.parentDeckId === deckId)) {
        throw new Error('Move or delete this deck’s subdecks before deleting it.')
      }

      await deleteByIndex(transaction.objectStore('deckCardMemberships'), 'deckId', deckId)
      await deleteByIndex(transaction.objectStore('deckCategoryMemberships'), 'deckId', deckId)
      decks.delete(deckId)
    })
  }

  async saveCard(card: FlashCard): Promise<void> {
    await this.withTransaction(['flashCards'], 'readwrite', (transaction) => {
      transaction.objectStore('flashCards').put(card.toData())
    })
  }

  async getCard(cardId: string): Promise<FlashCard | undefined> {
    const data = await this.withTransaction(['flashCards'], 'readonly', (transaction) =>
      requestResult<FlashCardData | undefined>(transaction.objectStore('flashCards').get(cardId)),
    )
    return data ? FlashCard.fromData(data) : undefined
  }

  async deleteCard(cardId: string): Promise<void> {
    await this.withTransaction(['flashCards', 'deckCardMemberships', 'reviewEvents'], 'readwrite', async (transaction) => {
      await deleteByIndex(transaction.objectStore('deckCardMemberships'), 'cardId', cardId)
      await deleteByIndex(transaction.objectStore('reviewEvents'), 'cardId', cardId)
      transaction.objectStore('flashCards').delete(cardId)
    })
  }

  async addCardToDeck(cardId: string, deckId: string): Promise<void> {
    await this.withTransaction(['flashCards', 'decks', 'deckCardMemberships'], 'readwrite', async (transaction) => {
      const cardRequest = transaction.objectStore('flashCards').get(cardId)
      const deckRequest = transaction.objectStore('decks').get(deckId)
      const [card, deck] = await Promise.all([requestResult(cardRequest), requestResult(deckRequest)])
      if (!card) throw new Error('Flashcard does not exist.')
      if (!deck) throw new Error('Deck does not exist.')

      const membership: DeckCardMembership = { cardId, deckId, addedAt: new Date().toISOString() }
      transaction.objectStore('deckCardMemberships').put(membership)
    })
  }

  async removeCardFromDeck(cardId: string, deckId: string): Promise<void> {
    await this.withTransaction(['deckCardMemberships'], 'readwrite', (transaction) => {
      transaction.objectStore('deckCardMemberships').delete([deckId, cardId])
    })
  }

  async listCardsInDeck(deckId: string, includeSubdecks = true): Promise<FlashCard[]> {
    return this.withTransaction(['decks', 'deckCardMemberships', 'flashCards'], 'readonly', async (transaction) => {
      const decks = transaction.objectStore('decks')
      const rootDeck = await requestResult<Deck | undefined>(decks.get(deckId))
      if (!rootDeck) throw new Error('Deck does not exist.')
      const selectedDeckIds = new Set([deckId])
      if (includeSubdecks) {
        const pendingDeckIds = [deckId]
        const childrenIndex = decks.index('parentDeckId')
        while (pendingDeckIds.length > 0) {
          const parentId = pendingDeckIds.pop()!
          const children = await requestResult<Deck[]>(childrenIndex.getAll(parentId))
          for (const child of children) {
            if (!selectedDeckIds.has(child.id)) {
              selectedDeckIds.add(child.id)
              pendingDeckIds.push(child.id)
            }
          }
        }
      }

      const membershipsIndex = transaction.objectStore('deckCardMemberships').index('deckId')
      const membershipsByDeck = await Promise.all(
        [...selectedDeckIds].map((selectedDeckId) =>
          requestResult<DeckCardMembership[]>(membershipsIndex.getAll(selectedDeckId)),
        ),
      )
      const cardIds = new Set(membershipsByDeck.flatMap((memberships) => memberships.map(({ cardId }) => cardId)))
      const cardStore = transaction.objectStore('flashCards')
      const cards = await Promise.all(
        [...cardIds].map((cardId) => requestResult<FlashCardData | undefined>(cardStore.get(cardId))),
      )
      return cards.filter((card): card is FlashCardData => Boolean(card)).map(FlashCard.fromData)
    })
  }

  async createCategory(input: CreateCategoryInput): Promise<DeckCategory> {
    const name = requireText(input.name, 'Category name')
    const category: DeckCategory = {
      id: crypto.randomUUID(),
      name,
      normalizedName: normalizeName(name),
      kind: input.kind,
      scope: input.scope,
      createdAt: new Date().toISOString(),
    }

    try {
      await this.withTransaction(['categories'], 'readwrite', (transaction) => {
        transaction.objectStore('categories').add(category)
      })
    } catch (error) {
      if (isConstraintError(error)) throw new Error('A category with this name and type already exists in this scope.')
      throw error
    }
    return category
  }

  async updateCategory(categoryId: string, input: UpdateCategoryInput): Promise<DeckCategory> {
    const name = requireText(input.name, 'Category name')
    try {
      return await this.withTransaction(['categories'], 'readwrite', async (transaction) => {
        const store = transaction.objectStore('categories')
        const existing = await requestResult<DeckCategory | undefined>(store.get(categoryId))
        if (!existing) throw new Error('Category does not exist.')
        const updated: DeckCategory = {
          ...existing,
          name,
          normalizedName: normalizeName(name),
          kind: input.kind,
        }
        await requestResult(store.put(updated))
        return updated
      })
    } catch (error) {
      if (isConstraintError(error)) throw new Error('A category with this name and type already exists in this scope.')
      throw error
    }
  }

  async deleteCategory(categoryId: string): Promise<void> {
    await this.withTransaction(['categories', 'deckCategoryMemberships'], 'readwrite', async (transaction) => {
      await deleteByIndex(transaction.objectStore('deckCategoryMemberships'), 'categoryId', categoryId)
      transaction.objectStore('categories').delete(categoryId)
    })
  }

  async assignCategoryToDeck(categoryId: string, deckId: string): Promise<void> {
    await this.withTransaction(['categories', 'decks', 'deckCategoryMemberships'], 'readwrite', async (transaction) => {
      const [category, deck] = await Promise.all([
        requestResult(transaction.objectStore('categories').get(categoryId)),
        requestResult(transaction.objectStore('decks').get(deckId)),
      ])
      if (!category) throw new Error('Category does not exist.')
      if (!deck) throw new Error('Deck does not exist.')

      const membership: DeckCategoryMembership = { categoryId, deckId, addedAt: new Date().toISOString() }
      transaction.objectStore('deckCategoryMemberships').put(membership)
    })
  }

  async removeCategoryFromDeck(categoryId: string, deckId: string): Promise<void> {
    await this.withTransaction(['deckCategoryMemberships'], 'readwrite', (transaction) => {
      transaction.objectStore('deckCategoryMemberships').delete([deckId, categoryId])
    })
  }

  listCategories(): Promise<DeckCategory[]> {
    return this.withTransaction(['categories'], 'readonly', (transaction) =>
      requestResult(transaction.objectStore('categories').getAll()),
    )
  }

  async listCategoriesForDeck(deckId: string): Promise<DeckCategory[]> {
    return this.withTransaction(['categories', 'deckCategoryMemberships'], 'readonly', async (transaction) => {
      const [categories, memberships] = await Promise.all([
        requestResult<DeckCategory[]>(transaction.objectStore('categories').getAll()),
        requestResult<DeckCategoryMembership[]>(transaction.objectStore('deckCategoryMemberships').index('deckId').getAll(deckId)),
      ])
      const categoryIds = new Set(memberships.map((membership) => membership.categoryId))
      return categories.filter((category) => categoryIds.has(category.id))
    })
  }

  async recordReview(cardId: string, rating: ReviewRating, reviewedAt = new Date().toISOString()): Promise<CardReviewEvent> {
    await initializeScheduler()
    const event: CardReviewEvent = {
      id: crypto.randomUUID(),
      cardId,
      rating,
      reviewedAt: requireDate(reviewedAt, 'Review date'),
    }
    await this.withTransaction(['flashCards', 'reviewEvents'], 'readwrite', async (transaction) => {
      const card = await requestResult(transaction.objectStore('flashCards').get(cardId))
      if (!card) throw new Error('Flashcard does not exist.')
      const reviews = transaction.objectStore('reviewEvents')
      const history = await requestResult<CardReviewEvent[]>(reviews.index('cardId').getAll(cardId))
      const scheduled = await scheduleReviews([...history, event])
      for (const review of scheduled) reviews.put(review)
      Object.assign(event, scheduled.find((review) => review.id === event.id))
    })
    return event
  }

  async migrateReviewHistory(): Promise<void> {
    await initializeScheduler()
    await this.withTransaction(['reviewEvents'], 'readwrite', async (transaction) => {
      const store = transaction.objectStore('reviewEvents')
      const events = await requestResult<CardReviewEvent[]>(store.getAll())
      const byCard = new Map<string, CardReviewEvent[]>()
      for (const event of events) {
        const history = byCard.get(event.cardId) ?? []
        history.push(event)
        byCard.set(event.cardId, history)
      }
      for (const history of byCard.values()) {
        if (history.every((event) => event.fsrs?.model === 'FSRS-6')) continue
        for (const event of await scheduleReviews(history)) store.put(event)
      }
    })
  }

  async listReviewEvents(cardId: string): Promise<CardReviewEvent[]> {
    const events = await this.withTransaction(['reviewEvents'], 'readonly', (transaction) =>
      requestResult<CardReviewEvent[]>(transaction.objectStore('reviewEvents').index('cardId').getAll(cardId)),
    )
    return events.sort((left, right) => left.reviewedAt.localeCompare(right.reviewedAt))
  }

  private async withTransaction<T>(
    storeNames: StoreName[],
    mode: IDBTransactionMode,
    work: (transaction: IDBTransaction) => Promise<T> | T,
  ): Promise<T> {
    const db = await this.database
    const transaction = db.transaction(storeNames, mode)
    const completed = transactionResult(transaction)
    try {
      const result = await work(transaction)
      await completed
      return result
    } catch (error) {
      try {
        transaction.abort()
      } catch {
        // The transaction may already have completed or aborted.
      }
      await completed.catch(() => undefined)
      throw error
    }
  }
}

function openDatabase(name: string): Promise<IDBDatabase> {
  if (typeof indexedDB === 'undefined') {
    return Promise.reject(new Error('IndexedDB is unavailable in this environment.'))
  }

  return new Promise((resolve, reject) => {
    const request = indexedDB.open(name, DATABASE_VERSION)
    request.onupgradeneeded = () => {
      const db = request.result
      db.createObjectStore('flashCards', { keyPath: 'id' })

      const decks = db.createObjectStore('decks', { keyPath: 'id' })
      decks.createIndex('parentDeckId', 'parentDeckId')

      const cardMemberships = db.createObjectStore('deckCardMemberships', { keyPath: ['deckId', 'cardId'] })
      cardMemberships.createIndex('deckId', 'deckId')
      cardMemberships.createIndex('cardId', 'cardId')

      const categories = db.createObjectStore('categories', { keyPath: 'id' })
      categories.createIndex('categoryKey', ['scope', 'kind', 'normalizedName'], { unique: true })

      const categoryMemberships = db.createObjectStore('deckCategoryMemberships', { keyPath: ['deckId', 'categoryId'] })
      categoryMemberships.createIndex('deckId', 'deckId')
      categoryMemberships.createIndex('categoryId', 'categoryId')

      const reviews = db.createObjectStore('reviewEvents', { keyPath: 'id' })
      reviews.createIndex('cardId', 'cardId')
      reviews.createIndex('reviewedAt', 'reviewedAt')
    }
    request.onsuccess = () => {
      request.result.onversionchange = () => request.result.close()
      resolve(request.result)
    }
    request.onerror = () => reject(request.error ?? new Error('Could not open Orbit’s local database.'))
    request.onblocked = () => reject(new Error('Orbit’s local database upgrade is blocked by another open tab.'))
  })
}

function requestResult<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error ?? new Error('IndexedDB request failed.'))
  })
}

function transactionResult(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve()
    transaction.onabort = () => reject(transaction.error ?? new Error('IndexedDB transaction was aborted.'))
    transaction.onerror = () => reject(transaction.error ?? new Error('IndexedDB transaction failed.'))
  })
}

async function deleteByIndex(store: IDBObjectStore, indexName: string, value: IDBValidKey): Promise<void> {
  const keys = await requestResult(store.index(indexName).getAllKeys(value))
  for (const key of keys) store.delete(key)
}

function requireText(value: string, label: string): string {
  const clean = value.trim()
  if (!clean) throw new Error(`${label} cannot be empty.`)
  return clean
}

function normalizeName(value: string): string {
  return requireText(value, 'Name').normalize('NFKC').toLowerCase()
}

function requireDate(value: string, label: string): string {
  if (Number.isNaN(Date.parse(value))) throw new Error(`${label} must be a valid date.`)
  return new Date(value).toISOString()
}

function isConstraintError(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'ConstraintError'
}
