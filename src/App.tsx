import { useCallback, useEffect, useMemo, useState } from 'react'
import type { CSSProperties, FormEvent } from 'react'
import { FlashCard, type FlashCardContent } from './features/flashcards/FlashCard'
import type { Deck } from './features/decks/model'
import { IndexedDbOrbitRepository } from './storage/IndexedDbOrbitRepository'

function App() {
  const repository = useMemo(() => new IndexedDbOrbitRepository(), [])
  const [decks, setDecks] = useState<Deck[]>([])
  const [selectedDeckId, setSelectedDeckId] = useState<string | null>(null)
  const [cards, setCards] = useState<FlashCard[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [deckName, setDeckName] = useState('')
  const [deckParentId, setDeckParentId] = useState<string | null>(null)
  const [showDeckForm, setShowDeckForm] = useState(false)
  const [editingCard, setEditingCard] = useState<FlashCard | null>(null)
  const [cardEditorOpen, setCardEditorOpen] = useState(false)
  const [cardPrompt, setCardPrompt] = useState('')
  const [cardAnswer, setCardAnswer] = useState('')
  const [sharingCardId, setSharingCardId] = useState<string | null>(null)
  const [targetDeckId, setTargetDeckId] = useState('')

  const selectedDeck = decks.find((deck) => deck.id === selectedDeckId) ?? null

  const refreshDecks = useCallback(async (preferredDeckId?: string | null) => {
    const result = await repository.listDecks()
    setDecks(result)
    setSelectedDeckId((current) => {
      const wanted = preferredDeckId === undefined ? current : preferredDeckId
      return wanted && result.some((deck) => deck.id === wanted) ? wanted : (result[0]?.id ?? null)
    })
    return result
  }, [repository])

  const refreshCards = useCallback(async (deckId: string | null) => {
    if (!deckId) {
      setCards([])
      return
    }
    setCards(await repository.listCardsInDeck(deckId))
  }, [repository])

  useEffect(() => {
    let active = true
    repository.listDecks()
      .then((result) => {
        if (!active) return
        setDecks(result)
        setSelectedDeckId(result[0]?.id ?? null)
      })
      .catch((reason: unknown) => {
        if (active) setError(messageFrom(reason))
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [repository])

  useEffect(() => {
    let active = true
    if (!selectedDeckId) {
      setCards([])
      return () => { active = false }
    }
    repository.listCardsInDeck(selectedDeckId)
      .then((result) => { if (active) setCards(result) })
      .catch((reason: unknown) => { if (active) setError(messageFrom(reason)) })
    return () => { active = false }
  }, [repository, selectedDeckId])

  async function createDeck(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    try {
      const deck = await repository.createDeck({ name: deckName, parentDeckId: deckParentId })
      await refreshDecks(deck.id)
      setDeckName('')
      setShowDeckForm(false)
      setNotice(`Created “${deck.name}”.`)
    } catch (reason) {
      setError(messageFrom(reason))
    }
  }

  function openNewDeck(parentDeckId: string | null) {
    setDeckParentId(parentDeckId)
    setDeckName('')
    setShowDeckForm(true)
    setError('')
  }

  function openCardEditor(card?: FlashCard) {
    setEditingCard(card ?? null)
    setCardPrompt(card?.content.prompt ?? '')
    setCardAnswer(card?.content.answer ?? '')
    setCardEditorOpen(true)
    setError('')
  }

  async function saveCard(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!selectedDeckId) return
    setError('')
    try {
      const content: FlashCardContent = { prompt: cardPrompt, answer: cardAnswer }
      const card = editingCard ?? FlashCard.create({ content })
      if (editingCard) card.updateContent(content)
      await repository.saveCard(card)
      if (!editingCard) await repository.addCardToDeck(card.id, selectedDeckId)
      await refreshCards(selectedDeckId)
      setCardEditorOpen(false)
      setEditingCard(null)
      setNotice(editingCard ? 'Card updated everywhere it appears.' : 'Card added to this deck.')
    } catch (reason) {
      setError(messageFrom(reason))
    }
  }

  async function addCardToAnotherDeck(cardId: string) {
    if (!targetDeckId) return
    setError('')
    try {
      await repository.addCardToDeck(cardId, targetDeckId)
      setSharingCardId(null)
      setTargetDeckId('')
      setNotice('Added the existing card to another deck. Its content and review history stay shared.')
    } catch (reason) {
      setError(messageFrom(reason))
    }
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <a className="brand" href="#home" aria-label="Orbit home">
          <span className="brand-mark">O</span>
          <span><strong>orbit</strong><small>Study, connected.</small></span>
        </a>

        <div className="sidebar-heading">
          <span>Your decks</span>
          <button className="icon-button" onClick={() => openNewDeck(null)} aria-label="Create a top-level deck">＋</button>
        </div>
        <div className="deck-tree">
          {loading ? <p className="muted">Loading decks…</p> : decks.length === 0 ? (
            <p className="muted tree-empty">Create a deck to get started.</p>
          ) : <DeckTree decks={decks} selectedDeckId={selectedDeckId} onSelect={setSelectedDeckId} />}
        </div>
        <button className="sidebar-create" onClick={() => openNewDeck(null)}>＋ <span>New top-level deck</span></button>

        <div className="sidebar-note">
          <span className="note-icon">↗</span>
          <p>Your cards stay on this device.</p>
        </div>
      </aside>

      <main className="main-panel">
        <header className="topbar">
          <div className="breadcrumb"><span>Library</span><span className="crumb-divider">/</span><strong>{selectedDeck?.name ?? 'Get started'}</strong></div>
          <div className="local-pill"><span /> Local library</div>
        </header>

        <section className="content-wrap">
          <div className="page-heading">
            <div>
              <p className="eyebrow">YOUR STUDY SPACE</p>
              <h1>{selectedDeck?.name ?? 'Make room to learn.'}</h1>
              <p className="subtitle">{selectedDeck ? 'Cards in this deck and its subdecks.' : 'Create your first deck, then add a card to begin.'}</p>
            </div>
            <div className="heading-actions">
              {selectedDeck && <button className="button button-secondary" onClick={() => openNewDeck(selectedDeck.id)}>＋ Subdeck</button>}
              <button className="button button-primary" onClick={() => openCardEditor()} disabled={!selectedDeck}>＋ New card</button>
            </div>
          </div>

          {error && <div className="message message-error" role="alert">{error}<button onClick={() => setError('')} aria-label="Dismiss error">×</button></div>}
          {notice && <div className="message message-success" role="status">{notice}<button onClick={() => setNotice('')} aria-label="Dismiss notification">×</button></div>}

          {showDeckForm && <form className="inline-form deck-form" onSubmit={createDeck}>
            <div className="form-copy"><strong>{deckParentId ? 'Create a subdeck' : 'Create a top-level deck'}</strong><span>{deckParentId ? `Inside ${decks.find((deck) => deck.id === deckParentId)?.name ?? 'selected deck'}` : 'This deck will sit at the top of your library.'}</span></div>
            <input autoFocus value={deckName} onChange={(event) => setDeckName(event.target.value)} placeholder="Deck name" aria-label="Deck name" required maxLength={80} />
            <div className="form-actions"><button type="button" className="button button-quiet" onClick={() => setShowDeckForm(false)}>Cancel</button><button className="button button-primary" type="submit">Create deck</button></div>
          </form>}

          {!selectedDeck && !loading ? <section className="empty-state">
            <div className="empty-orbit">✳</div>
            <h2>Your first deck starts here</h2>
            <p>Use decks and subdecks to arrange cards into a structure that makes sense to you.</p>
            <button className="button button-primary" onClick={() => openNewDeck(null)}>Create your first deck</button>
          </section> : selectedDeck && cards.length === 0 ? <section className="empty-state compact-empty">
            <div className="empty-orbit">✳</div>
            <h2>No cards here yet</h2>
            <p>Add a card to this deck, or create a subdeck for a new topic.</p>
            <button className="button button-primary" onClick={() => openCardEditor()}>＋ Create a card</button>
          </section> : selectedDeck && <>
            <div className="list-toolbar"><span>{cards.length} {cards.length === 1 ? 'card' : 'cards'} <span className="toolbar-dot">·</span> includes subdecks</span><span className="keyboard-hint">Content is shared wherever a card appears</span></div>
            <div className="card-list">
              {cards.map((card, index) => <article className="flashcard-row" key={card.id}>
                <div className="card-index">{String(index + 1).padStart(2, '0')}</div>
                <div className="card-copy"><p className="card-prompt">{card.content.prompt}</p><p className="card-answer">{card.content.answer}</p></div>
                <div className="card-actions">
                  <button className="text-action" onClick={() => openCardEditor(card)}>Edit</button>
                  <button className="text-action share-action" onClick={() => { setSharingCardId(sharingCardId === card.id ? null : card.id); setTargetDeckId('') }}>Add to deck</button>
                </div>
                {sharingCardId === card.id && <div className="share-panel">
                  <label htmlFor={`target-${card.id}`}>Add this same card to</label>
                  <select id={`target-${card.id}`} value={targetDeckId} onChange={(event) => setTargetDeckId(event.target.value)}>
                    <option value="">Choose a deck</option>
                    {decks.filter((deck) => deck.id !== selectedDeckId).map((deck) => <option key={deck.id} value={deck.id}>{deckPath(deck, decks)}</option>)}
                  </select>
                  <button className="button button-primary button-small" disabled={!targetDeckId} onClick={() => void addCardToAnotherDeck(card.id)}>Add card</button>
                </div>}
              </article>)}
            </div>
          </>}
        </section>
      </main>

      {cardEditorOpen && <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setCardEditorOpen(false) }}>
        <form className="editor-modal" onSubmit={saveCard}>
          <div className="modal-heading"><div><p className="eyebrow">BASIC FLASHCARD</p><h2>{editingCard ? 'Edit card' : 'New card'}</h2></div><button type="button" className="icon-button close-button" onClick={() => setCardEditorOpen(false)} aria-label="Close">×</button></div>
          <label>Front <textarea autoFocus value={cardPrompt} onChange={(event) => setCardPrompt(event.target.value)} placeholder="Write a question or prompt" required maxLength={2000} rows={4} /></label>
          <label>Back <textarea value={cardAnswer} onChange={(event) => setCardAnswer(event.target.value)} placeholder="Write the answer or explanation" required maxLength={5000} rows={5} /></label>
          <p className="modal-footnote">This card has one shared identity across every deck it belongs to.</p>
          <div className="form-actions"><button type="button" className="button button-quiet" onClick={() => setCardEditorOpen(false)}>Cancel</button><button className="button button-primary" type="submit">{editingCard ? 'Save changes' : 'Create card'}</button></div>
        </form>
      </div>}
    </div>
  )
}

function DeckTree({ decks, selectedDeckId, onSelect }: { decks: Deck[]; selectedDeckId: string | null; onSelect: (id: string) => void }) {
  const children = (parentId: string | null) => decks.filter((deck) => deck.parentDeckId === parentId).sort((a, b) => a.name.localeCompare(b.name))
  return <ul className="tree-list">{children(null).map((deck) => <DeckTreeItem key={deck.id} deck={deck} allDecks={decks} selectedDeckId={selectedDeckId} onSelect={onSelect} depth={0} />)}</ul>
}

function DeckTreeItem({ deck, allDecks, selectedDeckId, onSelect, depth }: { deck: Deck; allDecks: Deck[]; selectedDeckId: string | null; onSelect: (id: string) => void; depth: number }) {
  const childDecks = allDecks.filter((candidate) => candidate.parentDeckId === deck.id).sort((a, b) => a.name.localeCompare(b.name))
  return <li>
    <button className={`deck-item${selectedDeckId === deck.id ? ' selected' : ''}`} style={{ '--depth': depth } as CSSProperties} onClick={() => onSelect(deck.id)} title={deck.name}>
      <span className="deck-glyph">{childDecks.length ? '▱' : '◇'}</span><span className="deck-label">{deck.name}</span>
    </button>
    {childDecks.length > 0 && <ul className="tree-list">{childDecks.map((child) => <DeckTreeItem key={child.id} deck={child} allDecks={allDecks} selectedDeckId={selectedDeckId} onSelect={onSelect} depth={depth + 1} />)}</ul>}
  </li>
}

function deckPath(deck: Deck, decks: Deck[]): string {
  const parts = [deck.name]
  let parentId = deck.parentDeckId
  while (parentId) {
    const parent = decks.find((candidate) => candidate.id === parentId)
    if (!parent) break
    parts.unshift(parent.name)
    parentId = parent.parentDeckId
  }
  return parts.join(' / ')
}

function messageFrom(reason: unknown): string {
  return reason instanceof Error ? reason.message : 'Something went wrong. Please try again.'
}

export default App
