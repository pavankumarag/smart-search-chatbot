/**
 * Core pluggability contracts. A team integrating this into production only
 * ever needs to implement these two interfaces — everything else (agent,
 * ingestion pipeline, UI) is written against them, not against any concrete
 * backend.
 */

export interface KnowledgeChunk {
  id: string;
  sourceId: string;
  sourceType: string;
  title: string;
  text: string;
  url?: string;
  metadata?: Record<string, unknown>;
}

/**
 * A pluggable data source (Confluence, Git repo, DB catalog, local docs, ...).
 * Implement this and register it by `type` in connectors/registry.ts — the
 * ingestion pipeline and agent never need to know the concrete source.
 */
export interface KnowledgeSource {
  id: string;
  type: string;
  fetch(): Promise<KnowledgeChunk[]>;
}

export interface VectorMatch {
  chunk: KnowledgeChunk;
  score: number;
}

/**
 * A pluggable vector backend (local file for the hackathon demo; swap for
 * pgvector/Pinecone/Upstash Vector in production). Implement this and
 * register it by `provider` in vector-store/registry.ts.
 */
export interface VectorStore {
  upsert(entries: Array<{ chunk: KnowledgeChunk; embedding: number[] }>): Promise<void>;
  search(embedding: number[], topK: number): Promise<VectorMatch[]>;
  clear(): Promise<void>;
  count(): Promise<number>;
}
