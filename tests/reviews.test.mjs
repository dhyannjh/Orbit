import 'fake-indexeddb/auto'
import assert from 'node:assert/strict'
import test from 'node:test'
import { createServer } from 'vite'

const vite = await createServer({ configFile: false, server: { middlewareMode: true }, appType: 'custom' })
const { scheduleReviews } = await vite.ssrLoadModule('/src/features/reviews/scheduler.ts')
const { IndexedDbOrbitRepository } = await vite.ssrLoadModule('/src/storage/IndexedDbOrbitRepository.ts')
const { FlashCard } = await vite.ssrLoadModule('/src/features/flashcards/FlashCard.ts')
test.after(() => vite.close())

test('FSRS uses ratings and preserves chronological history', async () => {
  const base = { cardId: 'card', reviewedAt: '2026-01-01T10:00:00.000Z' }
  const [again] = await scheduleReviews([{ ...base, id: 'a', rating: 'again' }])
  const [easy] = await scheduleReviews([{ ...base, id: 'b', rating: 'easy' }])
  assert.equal(again.fsrs.model, 'FSRS-6')
  assert.ok(Date.parse(again.nextReviewAt) < Date.parse(easy.nextReviewAt))
  const history = await scheduleReviews([
    { id: '2', cardId: 'card', rating: 'good', reviewedAt: '2026-01-02T10:00:00.000Z' },
    { ...base, id: '1', rating: 'hard' },
  ])
  assert.deepEqual(history.map((event) => event.id), ['1', '2'])
  assert.equal(history[1].fsrs.reps, 2)
})

test('shared cards retain review history and next date across repository instances', async () => {
  const name = `orbit-test-${crypto.randomUUID()}`
  const repo = new IndexedDbOrbitRepository(name)
  const first = await repo.createDeck({ name: 'First' })
  const second = await repo.createDeck({ name: 'Second' })
  const card = FlashCard.create({ content: { prompt: 'Question', answer: 'Answer' } })
  await repo.saveCard(card)
  await repo.addCardToDeck(card.id, first.id)
  await repo.addCardToDeck(card.id, second.id)
  const event = await repo.recordReview(card.id, 'good', '2026-01-01T10:00:00.000Z')
  const reopened = new IndexedDbOrbitRepository(name)
  const [shared] = await reopened.listCardsInDeck(second.id)
  assert.equal(shared.id, card.id)
  assert.deepEqual(await reopened.listReviewEvents(shared.id), [event])
  assert.ok(event.nextReviewAt)
  assert.equal(event.fsrs.cardId, card.id)
  await reopened.migrateReviewHistory()
  assert.deepEqual(await reopened.listReviewEvents(shared.id), [event])
})

test('legacy review events migrate without losing their identities', async () => {
  const name = `orbit-legacy-${crypto.randomUUID()}`
  const repo = new IndexedDbOrbitRepository(name)
  const card = FlashCard.create({ content: { prompt: 'Legacy', answer: 'Answer' } })
  await repo.saveCard(card)
  const db = await new Promise((resolve, reject) => {
    const request = indexedDB.open(name)
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
  await new Promise((resolve, reject) => {
    const tx = db.transaction('reviewEvents', 'readwrite')
    tx.objectStore('reviewEvents').add({ id: 'legacy', cardId: card.id, rating: 'again', reviewedAt: '2026-01-01T10:00:00.000Z' })
    tx.oncomplete = resolve
    tx.onerror = () => reject(tx.error)
  })
  db.close()
  await repo.migrateReviewHistory()
  const [event] = await repo.listReviewEvents(card.id)
  assert.equal(event.id, 'legacy')
  assert.equal(event.fsrs.model, 'FSRS-6')
  assert.ok(event.nextReviewAt)
})
