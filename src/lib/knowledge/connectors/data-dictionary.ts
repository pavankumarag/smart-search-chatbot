import fs from "node:fs";
import { resolveDataPath } from "@/lib/config/schema";
import { matchesKeyword } from "@/lib/knowledge/keyword-match";
import type { KnowledgeChunk, KnowledgeSource } from "@/lib/knowledge/types";

export interface DataDictionaryColumn {
  name: string;
  type: string;
  description: string;
}

export interface DataDictionaryTable {
  name: string;
  description: string;
  columns: DataDictionaryColumn[];
}

interface DataDictionaryFile {
  tables: DataDictionaryTable[];
}

const dictionaryCache = new Map<string, DataDictionaryFile>();

function loadDictionary(relativePath: string): DataDictionaryFile {
  const cached = dictionaryCache.get(relativePath);
  if (cached) return cached;

  const fullPath = resolveDataPath(relativePath);
  if (!fs.existsSync(fullPath)) {
    const empty = { tables: [] };
    dictionaryCache.set(relativePath, empty);
    return empty;
  }

  const parsed = JSON.parse(fs.readFileSync(fullPath, "utf8")) as DataDictionaryFile;
  dictionaryCache.set(relativePath, parsed);
  return parsed;
}

/**
 * Deterministic, exact lookup over the internal DB schema catalog — no LLM
 * involved in producing the facts. This is what satisfies the "deterministic
 * and accurate at scale" requirement for internal DB knowledge: the model may
 * decide *when* to call this, but never invents table/column facts itself.
 */
export function queryDataDictionary(
  relativePath: string,
  query: { table?: string; keyword?: string },
): DataDictionaryTable[] {
  const { tables } = loadDictionary(relativePath);
  const table = query.table?.toLowerCase().trim();
  const keyword = query.keyword?.toLowerCase().trim();

  return tables.filter((t) => {
    if (table && t.name.toLowerCase() !== table) return false;
    if (keyword) {
      const haystack = [
        t.name,
        t.description,
        ...t.columns.map((c) => `${c.name} ${c.description}`),
      ]
        .join(" ")
        .toLowerCase();
      if (!matchesKeyword(haystack, keyword)) return false;
    }
    return true;
  });
}

/**
 * Also indexes each table as a knowledge chunk so semantic search ("what
 * tracks a customer's KYC status?") can route a user to the right table
 * before the deterministic tool takes over for the exact schema.
 */
export function createDataDictionaryConnector(
  id: string,
  options: { path: string },
): KnowledgeSource {
  return {
    id,
    type: "data-dictionary",
    async fetch(): Promise<KnowledgeChunk[]> {
      const { tables } = loadDictionary(options.path);
      return tables.map((t) => ({
        id: `${id}:${t.name}`,
        sourceId: id,
        sourceType: "data-dictionary",
        title: `Table: ${t.name}`,
        text: [
          `Table ${t.name}: ${t.description}`,
          ...t.columns.map((c) => `- ${c.name} (${c.type}): ${c.description}`),
        ].join("\n"),
        url: `data-dictionary://${t.name}`,
        metadata: { table: t.name },
      }));
    },
  };
}
