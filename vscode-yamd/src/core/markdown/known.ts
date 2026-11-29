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
  // Study blocks.
  'definition',
  'theorem',
  'lemma',
  'proof',
  'example',
  'question',
  'summary',
  'remark',
  'derivation',
]);
export const KNOWN_LEAVES = new Set(['pagebreak']);
