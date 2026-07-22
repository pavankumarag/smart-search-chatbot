import { embedMany } from "ai";
import { loadConfig } from "@/lib/config/schema";
import { buildConnectors } from "@/lib/knowledge/connectors/registry";
import { buildVectorStore } from "@/lib/knowledge/vector-store/registry";
import { resolveEmbeddingModel } from "@/lib/llm/provider";

export interface IngestResult {
  connectorsRun: number;
  chunksIndexed: number;
}

/**
 * Runs every enabled connector, embeds their chunks, and upserts into the
 * configured vector store. Safe to re-run — chunk IDs are stable per source,
 * so this behaves as a re-index. Invoked by `npm run ingest` and by
 * POST /api/ingest.
 */
export async function runIngestion(): Promise<IngestResult> {
  const config = loadConfig();
  const connectors = buildConnectors(config.connectors);
  const vectorStore = buildVectorStore(config.vectorStore);

  await vectorStore.clear();

  let chunksIndexed = 0;
  for (const connector of connectors) {
    const chunks = await connector.fetch();
    if (chunks.length === 0) continue;

    const { embeddings } = await embedMany({
      model: resolveEmbeddingModel(config),
      values: chunks.map((c) => `${c.title}\n\n${c.text}`),
    });

    await vectorStore.upsert(
      chunks.map((chunk, i) => ({ chunk, embedding: embeddings[i] })),
    );
    chunksIndexed += chunks.length;
  }

  return { connectorsRun: connectors.length, chunksIndexed };
}
