import { FlashCard } from '../flashcards/FlashCard'
import type { OrbitRepository } from '../../storage/OrbitRepository'

export const DERIVATIVE_CARDS: readonly (readonly [string, string])[] = [
  ['What does the derivative of a function represent geometrically?', 'The slope of the tangent to its graph at a point.'],
  ['What does a derivative represent in terms of rates?', 'The instantaneous rate of change of the dependent variable with respect to the independent variable.'],
  ['State the limit definition of the derivative of $f(x)$.', '$$f\u0027(x)=\\lim_{h\\to 0}\\frac{f(x+h)-f(x)}{h}$$ when the limit exists.'],
  ['What is $\\frac{d}{dx}(c)$ for a constant $c$?', '$0$'],
  ['What is the power rule for $x^n$?', '$$\\frac{d}{dx}x^n=nx^{n-1}$$ wherever the power rule applies.'],
  ['Differentiate $x^5$ with respect to $x$.', '$5x^4$'],
  ['Differentiate $3x^2+4x-7$.', '$6x+4$'],
  ['Differentiate $\\sqrt{x}$ for $x>0$.', '$\\frac{1}{2\\sqrt{x}}$'],
  ['Differentiate $\\frac{1}{x}$ for $x\\ne 0$.', '$-\\frac{1}{x^2}$'],
  ['What is the sum rule for derivatives?', '$\\frac{d}{dx}(f+g)=f\u0027+g\u0027$'],
  ['What is the product rule?', '$\\frac{d}{dx}(fg)=f\u0027g+fg\u0027$'],
  ['What is the quotient rule for $g(x)\\ne 0$?', '$$\\frac{d}{dx}\\left(\\frac{f}{g}\\right)=\\frac{f\u0027g-fg\u0027}{g^2}$$'],
  ['State the chain rule.', '$\\frac{d}{dx}f(g(x))=f\u0027(g(x))g\u0027(x)$'],
  ['Differentiate $(2x+1)^3$.', '$6(2x+1)^2$'],
  ['Differentiate $\\sin x$ with $x$ in radians.', '$\\cos x$'],
  ['Differentiate $\\cos x$ with $x$ in radians.', '$-\\sin x$'],
  ['Differentiate $\\tan x$ with $x$ in radians.', '$\\sec^2 x$ wherever defined.'],
  ['Differentiate $e^x$.', '$e^x$'],
  ['Differentiate $\\ln x$ for $x>0$.', '$\\frac{1}{x}$'],
  ['What is the slope of $y=x^2$ at $x=3$?', '$\\frac{dy}{dx}=2x$, so the slope is $6$.'],
]

/** Add missing sample cards to the existing derivatives deck without replacing content. */
export async function addDerivativeCards(repository: OrbitRepository): Promise<void> {
  const decks = await repository.listDecks()
  const matches = decks.filter((deck) => /^derivatives$/i.test(deck.name.trim()))
  const deck = matches[0] ?? await repository.createDeck({ name: 'Derivatives' })
  const existing = await repository.listCardsInDeck(deck.id, false)
  const prompts = new Set(existing.map((card) => card.content.prompt.trim().toLowerCase()))
  for (const [prompt, answer] of DERIVATIVE_CARDS) {
    if (prompts.has(prompt.toLowerCase())) continue
    const card = FlashCard.create({ content: { prompt, answer } })
    await repository.saveCard(card)
    await repository.addCardToDeck(card.id, deck.id)
  }
}
