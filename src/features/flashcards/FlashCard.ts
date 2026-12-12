/** The content and lifecycle data for a card, independent of curriculum. */
export interface FlashCardContent {
  prompt: string
  answer: string
}

/** JSON-safe shape used when cards are persisted or transferred. */
export interface FlashCardData {
  id: string
  deckId: string
  type: 'basic'
  content: FlashCardContent
  createdAt: string
  updatedAt: string
}

export interface CreateFlashCardInput {
  deckId: string
  content: FlashCardContent
}

/**
 * A flashcard independent of curriculum. Review scheduling and curriculum
 * placement belong to separate records that reference this card by ID.
 */
export class FlashCard {
  readonly id: string
  readonly deckId: string
  readonly type = 'basic' as const
  readonly createdAt: string

  private _content: FlashCardContent
  private _updatedAt: string

  private constructor(data: FlashCardData) {
    this.id = requireText(data.id, 'Card ID')
    this.deckId = requireText(data.deckId, 'Deck ID')
    this._content = validateContent(data.content)
    this.createdAt = requireDate(data.createdAt, 'Created date')
    this._updatedAt = requireDate(data.updatedAt, 'Updated date')
  }

  static create(input: CreateFlashCardInput): FlashCard {
    const now = new Date().toISOString()

    return new FlashCard({
      id: crypto.randomUUID(),
      deckId: input.deckId,
      type: 'basic',
      content: input.content,
      createdAt: now,
      updatedAt: now,
    })
  }

  static fromData(data: FlashCardData): FlashCard {
    return new FlashCard(data)
  }

  get content(): Readonly<FlashCardContent> {
    return { ...this._content }
  }

  get updatedAt(): string {
    return this._updatedAt
  }

  updateContent(content: FlashCardContent): void {
    this._content = validateContent(content)
    this._updatedAt = new Date().toISOString()
  }

  toData(): FlashCardData {
    return {
      id: this.id,
      deckId: this.deckId,
      type: this.type,
      content: { ...this._content },
      createdAt: this.createdAt,
      updatedAt: this._updatedAt,
    }
  }
}

function validateContent(content: FlashCardContent): FlashCardContent {
  return {
    prompt: requireText(content.prompt, 'Prompt'),
    answer: requireText(content.answer, 'Answer'),
  }
}

function requireText(value: string, label: string): string {
  const trimmed = value.trim()
  if (!trimmed) throw new Error(`${label} cannot be empty.`)
  return trimmed
}

function requireDate(value: string, label: string): string {
  if (Number.isNaN(Date.parse(value))) throw new Error(`${label} must be a valid date.`)
  return new Date(value).toISOString()
}
