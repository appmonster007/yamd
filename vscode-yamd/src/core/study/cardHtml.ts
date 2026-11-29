/**
 * The one way a flashcard becomes HTML. The export and slides show a card as its question with the
 * answer behind "Show answer"; the review panel shows the two sides on their own. Both read the
 * question and answer as plain Markdown, the same as the prose around them.
 */
import { escapeHtml, parse, render } from '../markdown';
import type { RenderOptions } from '../markdown';

export interface CardText {
  /** The question, from the callout's title line. */
  front: string;
  /** The answer, from the callout's body with the `>` markers removed. */
  back: string;
  /** The callout's `^id`, used as the element id so the card can be linked to. */
  id?: string;
}

/** One side of a card as HTML. */
export function cardSideHtml(markdown: string, options: RenderOptions = {}): string {
  return render(parse(markdown, 'gfm'), { softBreaks: 'newline', ...options });
}

/** A card in a page: the question, with the answer in a `<details>` the reader opens. */
export function cardHtml(card: CardText, options: RenderOptions = {}): string {
  const id = card.id ? ` id="${escapeHtml(card.id)}"` : '';
  const answer = card.back.trim()
    ? `<details class="card-answer"><summary>Show answer</summary>\n${cardSideHtml(card.back, options)}\n</details>`
    : '';
  return `<div class="card"${id} role="group" aria-label="Flashcard"><div class="card-front">\n${cardSideHtml(card.front, options)}\n</div>${answer}</div>`;
}
