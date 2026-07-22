import fs from "node:fs";
import path from "node:path";
import { resolveDataPath } from "@/lib/config/schema";
import { chunkText } from "@/lib/knowledge/chunk";
import type { KnowledgeChunk, KnowledgeSource } from "@/lib/knowledge/types";

/**
 * Reads every .md file in a directory and chunks it for semantic search.
 * Stand-in for a real connector (Confluence, SharePoint, GitHub wiki, ...) —
 * same shape, just swap `fetch()`'s source of file contents.
 */
export function createMarkdownDocsConnector(
  id: string,
  options: { path: string; chunkSize?: number; chunkOverlap?: number },
): KnowledgeSource {
  return {
    id,
    type: "markdown-docs",
    async fetch(): Promise<KnowledgeChunk[]> {
      const dir = resolveDataPath(options.path);
      if (!fs.existsSync(dir)) return [];

      const files = fs.readdirSync(dir).filter((f) => f.endsWith(".md"));
      const chunks: KnowledgeChunk[] = [];

      for (const file of files) {
        const fullText = fs.readFileSync(path.join(dir, file), "utf8");
        const title = fullText.split("\n")[0]?.replace(/^#+\s*/, "") ?? file;
        const pieces = chunkText(fullText, options.chunkSize ?? 800, options.chunkOverlap ?? 100);

        pieces.forEach((text, i) => {
          chunks.push({
            id: `${id}:${file}:${i}`,
            sourceId: id,
            sourceType: "markdown-docs",
            title,
            text,
            url: `internal-docs://${file}`,
            metadata: { file },
          });
        });
      }

      return chunks;
    },
  };
}
