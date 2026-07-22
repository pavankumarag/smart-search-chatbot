import fs from "node:fs";
import path from "node:path";
import { load as loadYaml } from "js-yaml";
import { z } from "zod";

const connectorSchema = z.object({
  id: z.string(),
  type: z.string(),
  enabled: z.boolean().default(true),
  options: z.record(z.string(), z.unknown()).default({}),
});

const appConfigSchema = z.object({
  llm: z.object({
    // "gateway" routes chat/embedding calls through the Vercel AI Gateway
    // (cloud). "ollama" routes them to a local/on-prem Ollama instance via
    // its OpenAI-compatible API — no data leaves the network, for teams
    // under strict data-residency or air-gap requirements.
    provider: z.enum(["gateway", "ollama"]).default("gateway"),
    chatModel: z.string(),
    embeddingModel: z.string(),
    temperature: z.number().default(0.2),
    ollamaBaseURL: z.string().default("http://localhost:11434/v1"),
  }),
  vectorStore: z.object({
    provider: z.string(),
    options: z.record(z.string(), z.unknown()).default({}),
  }),
  connectors: z.array(connectorSchema).default([]),
  ingestion: z.object({
    chunkSize: z.number().default(800),
    chunkOverlap: z.number().default(100),
  }),
  agent: z.object({
    systemPrompt: z.string(),
    maxSteps: z.number().default(8),
    tools: z.object({
      semanticSearch: z.boolean().default(true),
      dataDictionaryLookup: z.boolean().default(true),
      applicationInventoryLookup: z.boolean().default(true),
    }),
  }),
  analytics: z.object({
    enabled: z.boolean().default(true),
    dbPath: z.string(),
  }),
});

export type AppConfig = z.infer<typeof appConfigSchema>;
export type ConnectorConfig = z.infer<typeof connectorSchema>;

let cachedConfig: AppConfig | null = null;

/**
 * Loads and validates config/app.config.yaml. The path can be overridden with
 * the APP_CONFIG_PATH env var (e.g. to run alternate configs per environment).
 * Result is cached per-process; call with `force: true` to reload (used by
 * the /api/ingest re-index flow after config changes).
 */
export function loadConfig({ force = false }: { force?: boolean } = {}): AppConfig {
  if (cachedConfig && !force) return cachedConfig;

  const configPath = path.resolve(
    /*turbopackIgnore: true*/ process.cwd(),
    process.env.APP_CONFIG_PATH ?? "config/app.config.yaml",
  );
  const raw = loadYaml(fs.readFileSync(configPath, "utf8"));
  cachedConfig = appConfigSchema.parse(raw);
  return cachedConfig;
}

export function resolveDataPath(relativePath: string): string {
  return path.resolve(/*turbopackIgnore: true*/ process.cwd(), relativePath);
}
