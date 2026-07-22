import fs from "node:fs";
import path from "node:path";
import { readFile, set_fs, utils } from "xlsx";
import { resolveDataPath } from "@/lib/config/schema";
import { matchesKeyword } from "@/lib/knowledge/keyword-match";
import type { KnowledgeChunk, KnowledgeSource } from "@/lib/knowledge/types";

// SheetJS's ESM build (used by bundlers like Turbopack) doesn't auto-detect
// Node's `fs` — it must be wired in explicitly, or readFile() throws
// "Cannot access file" for every path. The CJS build (resolved by tsx/Node
// `require`, e.g. `npm run ingest`) auto-detects fs itself and doesn't
// export set_fs at all, so guard the call to work under both resolutions.
if (typeof set_fs === "function") {
  set_fs(fs);
}

const SPREADSHEET_EXTENSIONS = new Set([".xlsx", ".xls"]);

export interface ApplicationRecord {
  appId: string;
  name: string;
  description: string;
  function: string;
  reportingUnit: string;
  owner: string;
  status: string;
  l1SupportGroup: string;
  l2SupportGroup: string;
  /**
   * Recorded for reference only — no connector fetches Confluence/Jira
   * content yet (no API access at build time). Once a team with access
   * implements confluence-docs/jira-tickets connectors (see registry.ts),
   * the agent can cite live page/ticket content instead of just the link.
   */
  confluenceLink?: string;
  jiraProjectLink?: string;
  /** Which spreadsheet this row came from — useful once there's more than one. */
  sourceFile: string;
}

const inventoryCache = new Map<string, ApplicationRecord[]>();

/**
 * `relativeDirPath` is a directory, not a single file — every .xlsx/.xls
 * dropped in there (each sheet in each file) is picked up automatically on
 * the next `npm run ingest`, no config change needed. Mirrors how
 * markdown-docs scans its directory for every .md file.
 */
function loadInventory(relativeDirPath: string): ApplicationRecord[] {
  const cached = inventoryCache.get(relativeDirPath);
  if (cached) return cached;

  const dir = resolveDataPath(relativeDirPath);
  if (!fs.existsSync(dir)) {
    inventoryCache.set(relativeDirPath, []);
    return [];
  }

  const files = fs
    .readdirSync(dir)
    .filter((f) => SPREADSHEET_EXTENSIONS.has(path.extname(f).toLowerCase()))
    .sort();

  const records: ApplicationRecord[] = [];
  for (const file of files) {
    const workbook = readFile(path.join(dir, file));
    for (const sheetName of workbook.SheetNames) {
      const rows = utils.sheet_to_json<Record<string, string>>(workbook.Sheets[sheetName], {
        defval: "",
      });
      for (const row of rows) {
        const appId = String(row["App ID"] ?? "").trim();
        const name = String(row["Application Name"] ?? "").trim();
        if (!appId && !name) continue;

        records.push({
          appId,
          name,
          description: String(row["Description"] ?? "").trim(),
          function: String(row["Application Function"] ?? "").trim(),
          reportingUnit: String(row["Reporting Unit"] ?? "").trim(),
          owner: String(row["App Owner"] ?? "").trim(),
          status: String(row["App Status"] ?? "").trim(),
          l1SupportGroup: String(row["L1 Support Group"] ?? "").trim(),
          l2SupportGroup: String(row["L2 Support Group"] ?? "").trim(),
          confluenceLink: String(row["Confluence Link"] ?? "").trim() || undefined,
          jiraProjectLink: String(row["Jira Project Link"] ?? "").trim() || undefined,
          sourceFile: file,
        });
      }
    }
  }

  inventoryCache.set(relativeDirPath, records);
  return records;
}

/**
 * Deterministic lookup over the application inventory — ownership, status,
 * and support-group facts are reported verbatim, never LLM-paraphrased,
 * same rationale as the DB data dictionary. `keyword` uses fuzzy word-level
 * matching (see keyword-match.ts) since natural-language questions rarely
 * appear as an exact substring of the source data.
 */
export function queryApplicationInventory(
  relativeDirPath: string,
  query: { appId?: string; name?: string; keyword?: string },
): ApplicationRecord[] {
  const records = loadInventory(relativeDirPath);
  const appId = query.appId?.toLowerCase().trim();
  const name = query.name?.toLowerCase().trim();
  const keyword = query.keyword?.toLowerCase().trim();

  return records.filter((r) => {
    if (appId && r.appId.toLowerCase() !== appId) return false;
    // Fuzzy, not exact substring: models often guess a plausible-sounding
    // name ("branch teller POS") that isn't literally contained in the real
    // one ("BranchTeller Terminal"). An overly strict match here would
    // silently exclude the right row even when keyword would have found it.
    if (name && !matchesKeyword(r.name.toLowerCase(), name)) return false;
    if (keyword) {
      const haystack = [
        r.appId,
        r.name,
        r.description,
        r.function,
        r.reportingUnit,
        r.owner,
        r.status,
        r.l1SupportGroup,
        r.l2SupportGroup,
      ]
        .join(" ")
        .toLowerCase();
      if (!matchesKeyword(haystack, keyword)) return false;
    }
    return true;
  });
}

/** Indexes each application (across every file in the directory) as one knowledge chunk. */
export function createApplicationInventoryConnector(
  id: string,
  options: { path: string },
): KnowledgeSource {
  return {
    id,
    type: "app-inventory",
    async fetch(): Promise<KnowledgeChunk[]> {
      const records = loadInventory(options.path);
      return records.map((r) => ({
        id: `${id}:${r.sourceFile}:${r.appId || r.name}`,
        sourceId: id,
        sourceType: "app-inventory",
        title: `${r.name} (${r.appId})`,
        text: [
          `Application: ${r.name} (${r.appId})`,
          `Function: ${r.function}`,
          `Reporting unit: ${r.reportingUnit}`,
          `Owner: ${r.owner}`,
          `Status: ${r.status}`,
          `Description: ${r.description}`,
          `L1 support group: ${r.l1SupportGroup}`,
          `L2 support group: ${r.l2SupportGroup}`,
        ].join("\n"),
        url: r.confluenceLink,
        metadata: {
          appId: r.appId,
          sourceFile: r.sourceFile,
          confluenceLink: r.confluenceLink,
          jiraProjectLink: r.jiraProjectLink,
        },
      }));
    },
  };
}
