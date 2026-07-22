/**
 * Loose keyword matching for deterministic lookups. Natural-language
 * questions ("point of sale application used by branch tellers") rarely
 * appear as an exact contiguous substring in structured data ("Point-of-sale
 * application used by branch tellers..." — hyphenation, case, and plurals
 * all differ), so this scores by the fraction of significant query words
 * found anywhere in the haystack rather than requiring the whole phrase to
 * match verbatim.
 */
export function matchesKeyword(haystack: string, keyword: string, threshold = 0.6): boolean {
  const words = keyword
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length > 2);
  if (words.length === 0) return true;

  const matched = words.filter((w) => haystack.includes(w)).length;
  return matched / words.length >= threshold;
}
