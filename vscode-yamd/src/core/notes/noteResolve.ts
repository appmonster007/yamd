/** Helpers for note paths and wikilink targets. Paths are POSIX strings. */

/** Strips a trailing `.md` extension, if present. */
export const stripNoteExt = (path: string) => path.replace(/\.md$/i, '');

/** Splits `note#Heading`, `note#^block` and `note|label` into parts. */
export function splitTarget(raw: string): { file: string; heading?: string; blockId?: string } {
  const target = (raw.split('|')[0] ?? '').trim();
  const hash = target.indexOf('#');
  const file = hash === -1 ? target : target.slice(0, hash);
  const anchor = hash === -1 ? '' : target.slice(hash + 1).trim();
  if (anchor.startsWith('^')) return { file, blockId: anchor.slice(1) };
  return anchor ? { file, heading: anchor } : { file };
}
