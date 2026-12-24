import 'fake-indexeddb/auto'
import assert from 'node:assert/strict'
import test from 'node:test'
import { createServer } from 'vite'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

const vite = await createServer({ configFile: false, server: { middlewareMode: true }, appType: 'custom' })
const { MathText } = await vite.ssrLoadModule('/src/features/math/MathText.tsx')
const { DERIVATIVE_CARDS, addDerivativeCards } = await vite.ssrLoadModule('/src/features/decks/derivatives.ts')
const { IndexedDbOrbitRepository } = await vite.ssrLoadModule('/src/storage/IndexedDbOrbitRepository.ts')
test.after(() => vite.close())

test('math renders inline and display notation with plain text fallback', () => {
  const html = renderToStaticMarkup(createElement(MathText, { text: 'Slope $x^2$ and $$x+1$$' }))
  assert.match(html, /katex/)
  assert.match(html, /katex-display/)
  assert.match(renderToStaticMarkup(createElement(MathText, { text: '$\\unknowncommand$' })), /math-invalid/)
})

test('all twenty derivative cards render and seed without duplication', async () => {
  assert.equal(DERIVATIVE_CARDS.length, 20)
  for (const pair of DERIVATIVE_CARDS) {
    for (const text of pair) {
      assert.doesNotMatch(renderToStaticMarkup(createElement(MathText, { text })), /math-invalid/)
    }
  }
  const repo = new IndexedDbOrbitRepository('orbit-math-' + crypto.randomUUID())
  const deck = await repo.createDeck({ name: 'Derivatives' })
  await addDerivativeCards(repo)
  await addDerivativeCards(repo)
  assert.equal((await repo.listCardsInDeck(deck.id, false)).length, 20)
})
