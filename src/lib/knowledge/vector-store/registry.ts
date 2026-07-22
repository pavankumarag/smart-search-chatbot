import type { AppConfig } from "@/lib/config/schema";
import { createLocalJsonVectorStore } from "@/lib/knowledge/vector-store/local-json-store";
import type { VectorStore } from "@/lib/knowledge/types";

/**
 * Swap the production vector backend here. Implement VectorStore against
 * pgvector/Pinecone/Upstash Vector/etc. in a sibling file, add a factory
 * entry, then flip `vectorStore.provider` in config/app.config.yaml.
 */
const vectorStoreFactories: Record<string, (options: Record<string, unknown>) => VectorStore> = {
  "local-json": (options) => createLocalJsonVectorStore(options as { path: string }),
};

export function buildVectorStore(config: AppConfig["vectorStore"]): VectorStore {
  const factory = vectorStoreFactories[config.provider];
  if (!factory) {
    throw new Error(
      `Unknown vector store provider "${config.provider}". ` +
        `Register it in src/lib/knowledge/vector-store/registry.ts.`,
    );
  }
  return factory(config.options);
}
