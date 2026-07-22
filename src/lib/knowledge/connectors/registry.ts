import type { ConnectorConfig } from "@/lib/config/schema";
import { createApplicationInventoryConnector } from "@/lib/knowledge/connectors/app-inventory";
import { createDataDictionaryConnector } from "@/lib/knowledge/connectors/data-dictionary";
import { createMarkdownDocsConnector } from "@/lib/knowledge/connectors/markdown-docs";
import type { KnowledgeSource } from "@/lib/knowledge/types";

/**
 * The single place new connectors get wired in. To add a source: implement
 * KnowledgeSource in its own file, add one factory entry below, then
 * reference it by `type` in config/app.config.yaml. No other code changes.
 *
 * "confluence-docs" and "jira-tickets" are intentionally NOT registered yet —
 * the application inventory has Confluence/Jira links per app, but nobody on
 * this build has API access to resolve them. A team with access implements
 * KnowledgeSource against those APIs, adds one factory entry here, and flips
 * `enabled: true` on the matching connector in config/app.config.yaml — the
 * agent, ingestion, and UI need no changes.
 */
const connectorFactories: Record<
  string,
  (id: string, options: Record<string, unknown>) => KnowledgeSource
> = {
  "markdown-docs": (id, options) =>
    createMarkdownDocsConnector(id, options as { path: string }),
  "data-dictionary": (id, options) =>
    createDataDictionaryConnector(id, options as { path: string }),
  "app-inventory": (id, options) =>
    createApplicationInventoryConnector(id, options as { path: string }),
};

export function buildConnectors(configs: ConnectorConfig[]): KnowledgeSource[] {
  return configs
    .filter((c) => c.enabled)
    .map((c) => {
      const factory = connectorFactories[c.type];
      if (!factory) {
        throw new Error(
          `Unknown connector type "${c.type}" for connector "${c.id}". ` +
            `Register it in src/lib/knowledge/connectors/registry.ts.`,
        );
      }
      return factory(c.id, c.options);
    });
}
