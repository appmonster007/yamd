/** Names of the container and leaf directives the parser treats specially. */
export const KNOWN_CONTAINERS = new Set([
  'note',
  'tip',
  'warning',
  'danger',
  'kanban',
  'calendar',
  'timeline',
  'gallery',
  // Study blocks and flashcards.
  'definition',
  'theorem',
  'lemma',
  'proof',
  'example',
  'question',
  'summary',
  'remark',
  'derivation',
  'card',
]);
export const KNOWN_LEAVES = new Set(['pagebreak']);
