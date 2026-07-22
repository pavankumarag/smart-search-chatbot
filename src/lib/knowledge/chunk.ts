/** Simple fixed-size word-window chunker with overlap. Swap for a smarter
 * (semantic/markdown-aware) chunker without touching callers — this is the
 * only place chunk boundaries are decided. */
export function chunkText(text: string, chunkSize: number, overlap: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length <= chunkSize) return [text.trim()];

  const chunks: string[] = [];
  const step = Math.max(1, chunkSize - overlap);
  for (let start = 0; start < words.length; start += step) {
    const slice = words.slice(start, start + chunkSize);
    if (slice.length === 0) break;
    chunks.push(slice.join(" "));
    if (start + chunkSize >= words.length) break;
  }
  return chunks;
}
