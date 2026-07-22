import { embed, tool } from "ai";
import { z } from "zod";
import type { AppConfig } from "@/lib/config/schema";
import { queryApplicationInventory } from "@/lib/knowledge/connectors/app-inventory";
import { queryDataDictionary } from "@/lib/knowledge/connectors/data-dictionary";
import type { VectorStore } from "@/lib/knowledge/types";
import { resolveEmbeddingModel } from "@/lib/llm/provider";

/**
 * Builds the Knowledge Expert agent's toolset from config. Adding a new tool
 * (e.g. a live ticketing lookup, a code-search API) means writing one factory
 * here and flipping a flag under `agent.tools` in config/app.config.yaml —
 * the agent wiring itself never changes.
 */
export function buildAgentTools(config: AppConfig, vectorStore: VectorStore) {
  const dictionaryConnector = config.connectors.find((c) => c.type === "data-dictionary");
  const dictionaryPath = (dictionaryConnector?.options.path as string | undefined) ?? "";

  const inventoryConnector = config.connectors.find((c) => c.type === "app-inventory");
  const inventoryPath = (inventoryConnector?.options.path as string | undefined) ?? "";

  return {
    ...(config.agent.tools.semanticSearch && {
      searchKnowledgeBase: tool({
        description:
          "Semantic search over internal documentation, architecture notes, and policies. " +
          "Use for conceptual, how-to, policy, or process questions. Returns ranked snippets with sources.",
        inputSchema: z.object({
          query: z.string().describe("The natural-language question or topic to search for"),
          // z.coerce: some local models (e.g. Ollama's smaller tool-calling
          // models) emit numeric args as JSON strings ("5" instead of 5).
          // Coercing keeps this tool usable across model providers instead
          // of hard-failing on a strict type mismatch.
          topK: z.coerce.number().int().min(1).max(20).optional(),
        }),
        execute: async ({ query, topK }) => {
          const { embedding } = await embed({ model: resolveEmbeddingModel(config), value: query });
          const matches = await vectorStore.search(embedding, topK ?? 5);
          return matches.map((m) => ({
            title: m.chunk.title,
            source: m.chunk.sourceId,
            url: m.chunk.url,
            snippet: m.chunk.text.slice(0, 800),
            relevance: Number(m.score.toFixed(3)),
          }));
        },
      }),
    }),
    ...(config.agent.tools.dataDictionaryLookup && {
      lookupDataDictionary: tool({
        description:
          "Deterministic lookup of the internal DB schema catalog (tables/columns/types). " +
          "Use for any question about specific database tables, columns, or data definitions. " +
          "Results are exact facts from the data dictionary — report them precisely, do not paraphrase names or types.",
        inputSchema: z.object({
          table: z.string().optional().describe("Exact table name, if known"),
          keyword: z.string().optional().describe("Keyword to search table/column names and descriptions"),
        }),
        execute: async ({ table, keyword }) => {
          if (!dictionaryPath) return { tables: [], note: "No data-dictionary connector configured." };
          return { tables: queryDataDictionary(dictionaryPath, { table, keyword }) };
        },
      }),
    }),
    ...(config.agent.tools.applicationInventoryLookup && {
      lookupApplicationInventory: tool({
        description:
          "Deterministic lookup of the bank's application inventory: owner, status, reporting unit, " +
          "and L1/L2 support groups by app ID, application name, or keyword. Use for 'who owns X app', " +
          "'what supports Y', 'is Z app active/decommissioned' questions. Results are exact facts — " +
          "report them precisely. Each result may include confluenceLink/jiraProjectLink fields — these " +
          "are reference URLs only; their content has NOT been fetched, so never claim to know what's on " +
          "those pages. If relevant, just surface the link for the user to open themselves.",
        inputSchema: z.object({
          appId: z.string().optional().describe("Exact App ID, e.g. APP-1001"),
          name: z.string().optional().describe("Application name or partial name"),
          keyword: z.string().optional().describe("Keyword to search across all inventory fields"),
        }),
        execute: async ({ appId, name, keyword }) => {
          if (!inventoryPath) return { applications: [], note: "No app-inventory connector configured." };
          return { applications: queryApplicationInventory(inventoryPath, { appId, name, keyword }) };
        },
      }),
    }),
  };
}
