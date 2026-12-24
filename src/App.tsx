import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { CSSProperties, FormEvent } from 'react'
import { FlashCard, type FlashCardContent } from './features/flashcards/FlashCard'
import type { Deck, DeckCategory, DeckCategoryKind } from './features/decks/model'
import { PERIODIC_TABLE_GRADE_NINE_CARDS, PERIODIC_TABLE_GRADE_NINE_DECK } from './features/decks/periodicTableGradeNine'
import { IndexedDbOrbitRepository } from './storage/IndexedDbOrbitRepository'
import { ShuffleCards } from './features/reviews/ShuffleCards'
import { MathText } from './features/math/MathText'
import { addDerivativeCards } from './features/decks/derivatives'

function App() {
  const repository = useMemo(() => new IndexedDbOrbitRepository(), [])
  const [decks, setDecks] = useState<Deck[]>([])
  const [categories, setCategories] = useState<DeckCategory[]>([])
  const [deckCategories, setDeckCategories] = useState<Record<string, DeckCategory[]>>({})
  const [assignedCategories, setAssignedCategories] = useState<DeckCategory[]>([])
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
  const [viewingCardIndex, setViewingCardIndex] = useState<number | null>(null)
  const [viewerFlipped, setViewerFlipped] = useState(false)
  const [shuffling, setShuffling] = useState(false)
  const [sharingCardId, setSharingCardId] = useState<string | null>(null)
  const [targetDeckId, setTargetDeckId] = useState('')
  const [search, setSearch] = useState('')
  const [categoryFilterId, setCategoryFilterId] = useState('')
  const [categoryPanelOpen, setCategoryPanelOpen] = useState(false)
  const [categoryName, setCategoryName] = useState('')
  const [categoryKind, setCategoryKind] = useState<DeckCategoryKind>('subject')
  const [editingCategoryId, setEditingCategoryId] = useState<string | null>(null)
  const [deckSettingsOpen, setDeckSettingsOpen] = useState(false)
  const [nextParentDeckId, setNextParentDeckId] = useState('')
  const periodicTableSeedStarted = useRef(false)
  const initialLoad = useRef<Promise<Deck[]> | null>(null)

  const selectedDeck = decks.find((deck) => deck.id === selectedDeckId) ?? null
  const viewingCard = viewingCardIndex === null ? null : cards[viewingCardIndex] ?? null

  useEffect(() => {
    setViewingCardIndex(null)
    setViewerFlipped(false)
    setShuffling(false)
  }, [selectedDeckId])

  useEffect(() => {
    if (!viewingCard) return
    function handleViewerKey(event: KeyboardEvent) {
      if (event.key === 'Escape') setViewingCardIndex(null)
      if (event.key === 'ArrowLeft') { setViewingCardIndex((current) => current === null ? null : Math.max(0, current - 1)); setViewerFlipped(false) }
      if (event.key === 'ArrowRight') { setViewingCardIndex((current) => current === null ? null : Math.min(cards.length - 1, current + 1)); setViewerFlipped(false) }
      if (event.key === ' ' || event.key === 'Enter') {
        const target = event.target as HTMLElement
        if (target.tagName !== 'BUTTON') {
          event.preventDefault()
          setViewerFlipped((flipped) => !flipped)
        }
      }
    }
    window.addEventListener('keydown', handleViewerKey)
    return () => window.removeEventListener('keydown', handleViewerKey)
  }, [viewingCard, cards.length])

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
    repository.migrateReviewHistory().catch((reason: unknown) => { if (active) setError(messageFrom(reason)) })
    return () => { active = false }
  }, [repository])

  useEffect(() => {
    let active = true
    initialLoad.current ??= (async () => {
      if (!localStorage.getItem('orbit-derivatives-v1')) {
        await addDerivativeCards(repository)
        localStorage.setItem('orbit-derivatives-v1', 'done')
      }
      return repository.listDecks()
    })()
    initialLoad.current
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
    const targetDeck = decks.find((deck) => deck.name.trim().toLocaleLowerCase() === PERIODIC_TABLE_GRADE_NINE_DECK.toLocaleLowerCase())
    if (!targetDeck || periodicTableSeedStarted.current) return
    const targetDeckId = targetDeck.id
    const targetDeckName = targetDeck.name
    periodicTableSeedStarted.current = true
    let active = true
    async function seedDeck() {
      try {
        const existing = await repository.listCardsInDeck(targetDeckId, false)
        const prompts = new Set(existing.map((card) => card.content.prompt.trim().toLocaleLowerCase()))
        let added = 0
        for (const [prompt, answer] of PERIODIC_TABLE_GRADE_NINE_CARDS) {
          if (prompts.has(prompt.toLocaleLowerCase())) continue
          const card = FlashCard.create({ content: { prompt, answer } })
          await repository.saveCard(card)
          await repository.addCardToDeck(card.id, targetDeckId)
          prompts.add(prompt.toLocaleLowerCase())
          added += 1
        }
        if (active && added) setNotice(`Added ${added} periodic table study cards to “${targetDeckName}”.`)
      } catch (reason) {
        if (active) setError(messageFrom(reason))
      }
    }
    void seedDeck()
    return () => { active = false }
  }, [repository, decks])

  useEffect(() => {
    let active = true
    repository.listCategories()
      .then((result) => { if (active) setCategories(result) })
      .catch((reason: unknown) => { if (active) setError(messageFrom(reason)) })
    return () => { active = false }
  }, [repository])

  useEffect(() => {
    let active = true
    if (!selectedDeckId) {
      setAssignedCategories([])
      return () => { active = false }
    }
    repository.listCategoriesForDeck(selectedDeckId)
      .then((result) => { if (active) setAssignedCategories(result) })
      .catch((reason: unknown) => { if (active) setError(messageFrom(reason)) })
    return () => { active = false }
  }, [repository, selectedDeckId, categories])

  useEffect(() => {
    let active = true
    Promise.all(decks.map(async (deck) => [deck.id, await repository.listCategoriesForDeck(deck.id)] as const))
      .then((entries) => { if (active) setDeckCategories(Object.fromEntries(entries)) })
      .catch((reason: unknown) => { if (active) setError(messageFrom(reason)) })
    return () => { active = false }
  }, [repository, decks, categories])

  const deckSearchResults = decks.filter((deck) => {
    const matchesCategoryFilter = !categoryFilterId || deckCategories[deck.id]?.some((category) => category.id === categoryFilterId)
    const categoryText = (deckCategories[deck.id] ?? []).map((category) => category.name).join(' ')
    const matchesSearch = !search.trim() || `${deck.name} ${categoryText}`.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase())
    return matchesCategoryFilter && matchesSearch
  }).sort((left, right) => left.name.localeCompare(right.name))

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

  async function saveCategory(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!selectedDeckId) return
    setError('')
    try {
      if (editingCategoryId) {
        await repository.updateCategory(editingCategoryId, { name: categoryName, kind: categoryKind })
        setNotice('Category updated across every deck using it.')
      } else {
        const category = await repository.createCategory({ name: categoryName, kind: categoryKind, scope: 'personal' })
        await repository.assignCategoryToDeck(category.id, selectedDeckId)
        setNotice('Category created and added to this deck.')
      }
      setCategories(await repository.listCategories())
      setCategoryName('')
      setEditingCategoryId(null)
    } catch (reason) {
      setError(messageFrom(reason))
    }
  }

  async function moveSelectedDeck(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!selectedDeckId) return
    setError('')
    try {
      await repository.moveDeck(selectedDeckId, nextParentDeckId || null)
      await refreshDecks(selectedDeckId)
      setDeckSettingsOpen(false)
      setNotice('Deck moved. Its cards and subdecks remain connected.')
    } catch (reason) {
      setError(messageFrom(reason))
    }
  }

  async function deleteSelectedDeck() {
    if (!selectedDeck) return
    const confirmed = window.confirm(`Delete “${selectedDeck.name}”? Cards will remain in any other decks, but this deck’s memberships and category links will be removed.`)
    if (!confirmed) return
    setError('')
    try {
      await repository.deleteDeck(selectedDeck.id)
      await refreshDecks(null)
      setDeckSettingsOpen(false)
      setNotice(`Deleted “${selectedDeck.name}”. Cards in other decks were kept.`)
    } catch (reason) {
      setError(messageFrom(reason))
    }
  }

  function descendantDeckIds(deckId: string): Set<string> {
    const result = new Set<string>()
    const pending = [deckId]
    while (pending.length) {
      const parentId = pending.pop()!
      for (const child of decks.filter((deck) => deck.parentDeckId === parentId)) {
        if (!result.has(child.id)) {
          result.add(child.id)
          pending.push(child.id)
        }
      }
    }
    return result
  }

  async function toggleCategory(category: DeckCategory, checked: boolean) {
    if (!selectedDeckId) return
    setError('')
    try {
      if (checked) await repository.assignCategoryToDeck(category.id, selectedDeckId)
      else await repository.removeCategoryFromDeck(category.id, selectedDeckId)
      setAssignedCategories(await repository.listCategoriesForDeck(selectedDeckId))
      setDeckCategories((current) => ({
        ...current,
        [selectedDeckId]: checked
          ? [...(current[selectedDeckId] ?? []).filter((item) => item.id !== category.id), category]
          : (current[selectedDeckId] ?? []).filter((item) => item.id !== category.id),
      }))
    } catch (reason) {
      setError(messageFrom(reason))
    }
  }

  function editCategory(category: DeckCategory) {
    setEditingCategoryId(category.id)
    setCategoryName(category.name)
    setCategoryKind(category.kind)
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
        <div className="deck-search-controls">
          <label className="sr-only" htmlFor="deck-search">Search decks and categories</label>
          <input id="deck-search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search decks or categories" />
          <label className="sr-only" htmlFor="category-filter">Filter by category</label>
          <select id="category-filter" value={categoryFilterId} onChange={(event) => setCategoryFilterId(event.target.value)}>
            <option value="">All categories</option>
            {categories.map((category) => <option value={category.id} key={category.id}>{category.name} · {category.kind}</option>)}
          </select>
        </div>
        <div className="deck-tree">
          {loading ? <p className="muted">Loading decks…</p> : decks.length === 0 ? (
            <p className="muted tree-empty">Create a deck to get started.</p>
          ) : search.trim() || categoryFilterId ? (
            deckSearchResults.length ? <ul className="search-results">{deckSearchResults.map((deck) => <li key={deck.id}><button className={`search-result${deck.id === selectedDeckId ? ' selected' : ''}`} onClick={() => setSelectedDeckId(deck.id)}><strong>{deck.name}</strong><small>{deckPath(deck, decks)}</small><small>{(deckCategories[deck.id] ?? []).map((category) => category.name).join(' · ')}</small></button></li>)}</ul> : <p className="muted tree-empty">No matching decks.</p>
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
              {selectedDeck && <button className="button button-quiet" onClick={() => { setNextParentDeckId(selectedDeck.parentDeckId ?? ''); setDeckSettingsOpen((open) => !open) }}>Manage deck</button>}
              {selectedDeck && <button className="button button-secondary" onClick={() => openNewDeck(selectedDeck.id)}>＋ Subdeck</button>}
              {selectedDeck && cards.length > 0 && <button className="button button-secondary" onClick={() => setShuffling(true)}>Shuffle cards</button>}
              <button className="button button-primary" onClick={() => openCardEditor()} disabled={!selectedDeck}>＋ New card</button>
            </div>
          </div>

          {error && <div className="message message-error" role="alert">{error}<button onClick={() => setError('')} aria-label="Dismiss error">×</button></div>}
          {notice && <div className="message message-success" role="status">{notice}<button onClick={() => setNotice('')} aria-label="Dismiss notification">×</button></div>}

          {selectedDeck && <section className="category-section">
            <div className="category-heading"><span>Categories</span><button className="text-action" onClick={() => setCategoryPanelOpen((open) => !open)}>{categoryPanelOpen ? 'Close' : 'Manage'}</button></div>
            <div className="category-chips">{assignedCategories.length ? assignedCategories.map((category) => <button key={category.id} className="category-chip" onClick={() => setCategoryFilterId(category.id)} title={`Filter decks by ${category.name}`}>{category.name}<small>{category.kind}</small></button>) : <span className="muted">No categories assigned</span>}</div>
            {categoryPanelOpen && <div className="category-manager">
              <form className="category-form" onSubmit={saveCategory}>
                <strong>{editingCategoryId ? 'Edit category' : 'Create a personal category'}</strong>
                <input value={categoryName} onChange={(event) => setCategoryName(event.target.value)} placeholder="Category name" aria-label="Category name" required maxLength={80} />
                <select value={categoryKind} onChange={(event) => setCategoryKind(event.target.value as DeckCategoryKind)} aria-label="Category type">
                  <option value="subject">Subject</option><option value="grade">Grade</option><option value="exam">Exam</option><option value="audience">Audience</option><option value="topic">Topic</option><option value="custom">Custom</option>
                </select>
                <button className="button button-primary button-small" type="submit">{editingCategoryId ? 'Save category' : 'Create & assign'}</button>
                {editingCategoryId && <button type="button" className="text-action" onClick={() => { setEditingCategoryId(null); setCategoryName('') }}>Cancel edit</button>}
              </form>
              <div className="category-options"><p>Use a category again on any deck. Editing its name or type updates it everywhere.</p>
                {categories.map((category) => <div className="category-option" key={category.id}>
                  <label><input type="checkbox" checked={assignedCategories.some((item) => item.id === category.id)} onChange={(event) => void toggleCategory(category, event.target.checked)} /><span>{category.name}<small>{category.kind} · {category.scope}</small></span></label>
                  <button className="text-action" onClick={() => editCategory(category)}>Edit</button>
                </div>)}
              </div>
            </div>}
          </section>}

          {showDeckForm && <form className="inline-form deck-form" onSubmit={createDeck}>
            <div className="form-copy"><strong>{deckParentId ? 'Create a subdeck' : 'Create a top-level deck'}</strong><span>{deckParentId ? `Inside ${decks.find((deck) => deck.id === deckParentId)?.name ?? 'selected deck'}` : 'This deck will sit at the top of your library.'}</span></div>
            <input autoFocus value={deckName} onChange={(event) => setDeckName(event.target.value)} placeholder="Deck name" aria-label="Deck name" required maxLength={80} />
            <div className="form-actions"><button type="button" className="button button-quiet" onClick={() => setShowDeckForm(false)}>Cancel</button><button className="button button-primary" type="submit">Create deck</button></div>
          </form>}

          {deckSettingsOpen && selectedDeck && <form className="inline-form deck-settings" onSubmit={moveSelectedDeck}>
            <div className="form-copy"><strong>Move “{selectedDeck.name}”</strong><span>Choose a new parent. The deck cannot be moved into its own subdeck.</span></div>
            <select aria-label="New parent deck" value={nextParentDeckId} onChange={(event) => setNextParentDeckId(event.target.value)}>
              <option value="">Top level</option>
              {decks.filter((deck) => deck.id !== selectedDeck.id && !descendantDeckIds(selectedDeck.id).has(deck.id)).map((deck) => <option value={deck.id} key={deck.id}>{deckPath(deck, decks)}</option>)}
            </select>
            <div className="form-actions"><button type="button" className="button button-quiet" onClick={() => setDeckSettingsOpen(false)}>Cancel</button><button className="button button-primary" type="submit">Move</button><button type="button" className="button button-danger" onClick={() => void deleteSelectedDeck()}>Delete deck</button></div>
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
                <button className="card-open" onClick={() => { setViewingCardIndex(index); setViewerFlipped(false) }} aria-label={`View card ${index + 1}: ${card.content.prompt}`}>
                  <span className="card-index">{String(index + 1).padStart(2, '0')}</span>
                  <span className="card-prompt"><MathText text={card.content.prompt} /></span>
                  <span className="card-view-hint">Open card</span>
                </button>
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
          <p className="modal-footnote">Use $...$ for inline math or $$...$$ for display equations.</p>
          {(cardPrompt || cardAnswer) && <div className="math-preview" aria-label="Card preview">
            <strong>Preview</strong>
            <div><MathText text={cardPrompt} /></div>
            <div><MathText text={cardAnswer} /></div>
          </div>}
          <p className="modal-footnote">This card has one shared identity across every deck it belongs to.</p>
          <div className="form-actions"><button type="button" className="button button-quiet" onClick={() => setCardEditorOpen(false)}>Cancel</button><button className="button button-primary" type="submit">{editingCard ? 'Save changes' : 'Create card'}</button></div>
        </form>
      </div>}

      {viewingCard && viewingCardIndex !== null && <div className="viewer-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setViewingCardIndex(null) }}>
        <section className="card-viewer" role="dialog" aria-modal="true" aria-label={`Card ${viewingCardIndex + 1} in ${selectedDeck?.name ?? 'deck'}`}>
          <header className="viewer-header"><div><span className="viewer-deck">{selectedDeck?.name}</span><span className="viewer-count">Card {viewingCardIndex + 1} of {cards.length}</span></div><button className="viewer-close" onClick={() => setViewingCardIndex(null)} aria-label="Close card viewer">×</button></header>
          <button className={`viewer-flip${viewerFlipped ? ' is-flipped' : ''}`} onClick={() => setViewerFlipped((flipped) => !flipped)} aria-label={viewerFlipped ? 'Show question' : 'Reveal answer'}>
            <span className="viewer-flip-inner">
              <span className="viewer-face viewer-front" aria-hidden={viewerFlipped}><span className="viewer-face-label">QUESTION</span><span className="viewer-face-content"><MathText text={viewingCard.content.prompt} /></span><span className="viewer-face-hint">Click to reveal answer</span></span>
              <span className="viewer-face viewer-back" aria-hidden={!viewerFlipped}><span className="viewer-face-label">ANSWER</span><span className="viewer-face-content"><MathText text={viewingCard.content.answer} /></span><span className="viewer-face-hint">Click to show question</span></span>
            </span>
          </button>
          <footer className="viewer-footer"><button className="button button-secondary" onClick={() => { setViewingCardIndex((index) => Math.max(0, (index ?? 0) - 1)); setViewerFlipped(false) }} disabled={viewingCardIndex === 0}>Previous</button><button className="button button-quiet" onClick={() => { setViewingCardIndex(null); openCardEditor(viewingCard) }}>Edit card</button><button className="button button-secondary" onClick={() => { setViewingCardIndex((index) => Math.min(cards.length - 1, (index ?? 0) + 1)); setViewerFlipped(false) }} disabled={viewingCardIndex >= cards.length - 1}>Next</button></footer>
        </section>
      </div>}
      {shuffling && selectedDeck && <ShuffleCards cards={cards} deckName={selectedDeck.name} repository={repository} onClose={() => setShuffling(false)} />}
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
