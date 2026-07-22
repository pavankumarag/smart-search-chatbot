import fs from "node:fs";
import path from "node:path";
import { cosineSimilarity } from "ai";
import { resolveDataPath } from "@/lib/config/schema";
import type { KnowledgeChunk, VectorMatch, VectorStore } from "@/lib/knowledge/types";

interface StoredEntry {
  chunk: KnowledgeChunk;
  embedding: number[];
}

/**
 * File-backed vector store for local dev/demo — flat cosine-similarity scan
 * over a JSON file. Fine at hackathon/demo scale (thousands of chunks); swap
 * for a real ANN-indexed store (pgvector, Pinecone, Upstash Vector) in
 * production by implementing VectorStore and registering it in registry.ts —
 * nothing else in the app changes.
 */
export function createLocalJsonVectorStore(options: { path: string }): VectorStore {
  const filePath = resolveDataPath(options.path);

  function readAll(): StoredEntry[] {
    if (!fs.existsSync(filePath)) return [];
    return JSON.parse(fs.readFileSync(filePath, "utf8")) as StoredEntry[];
  }

  function writeAll(entries: StoredEntry[]) {
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(filePath, JSON.stringify(entries));
  }

  return {
    async upsert(entries) {
      const existing = readAll();
      const byId = new Map(existing.map((e) => [e.chunk.id, e]));
      for (const entry of entries) byId.set(entry.chunk.id, entry);
      writeAll(Array.from(byId.values()));
    },

    async search(embedding, topK) {
      const entries = readAll();
      const scored: VectorMatch[] = entries.map((e) => ({
        chunk: e.chunk,
        score: cosineSimilarity(embedding, e.embedding),
      }));
      scored.sort((a, b) => b.score - a.score);
      return scored.slice(0, topK);
    },

    async clear() {
      writeAll([]);
    },

    async count() {
      return readAll().length;
    },
  };
}
