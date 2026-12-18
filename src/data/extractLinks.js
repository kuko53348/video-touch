/** A YouTube id on its own: the short form people paste instead of a link. */
const BARE_ID = /^[A-Za-z0-9_-]{11}$/;

/** Trailing punctuation that belongs to the sentence, not to the link. */
const trimTrailing = (value) => String(value || '').replace(/[)\].,;:!?»”"'<>]+$/g, '');

/**
 * Every link in a text, in order and without duplicates. Handles a share
 * message, several links on separate lines, and bare 11-character ids on
 * their own lines alongside URLs.
 */
export const extractLinks = (text) => {
  const raw = String(text || '');
  const found = [];
  const seen = new Set();
  const add = (value) => {
    const link = trimTrailing(value);
    if (!link || seen.has(link)) return;
    seen.add(link);
    found.push(link);
  };
  for (const line of raw.split(/\r?\n/)) {
    let hasUrl = false;
    for (const match of line.matchAll(/https?:\/\/[^\s<>"'`]+/gi)) {
      hasUrl = true;
      add(match[0]);
    }
    const candidate = line.trim();
    if (!hasUrl && BARE_ID.test(candidate)) add(candidate);
  }
  return found;
};
