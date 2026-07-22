import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import { loadConfig, resolveDataPath } from "@/lib/config/schema";

export interface InteractionLogEntry {
  query: string;
  answer: string;
  toolsUsed: string[];
  sources: string[];
  matched: boolean;
  latencyMs: number;
}

let cachedDb: Database.Database | null = null;

function getDb(): Database.Database {
  if (cachedDb) return cachedDb;

  const config = loadConfig();
  const dbPath = resolveDataPath(config.analytics.dbPath);
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });

  cachedDb = new Database(dbPath);
  cachedDb.exec(`
    CREATE TABLE IF NOT EXISTS interactions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      query TEXT NOT NULL,
      answer TEXT NOT NULL,
      tools_used TEXT NOT NULL,
      sources TEXT NOT NULL,
      matched INTEGER NOT NULL,
      latency_ms INTEGER NOT NULL
    );
  `);
  return cachedDb;
}

export function logInteraction(entry: InteractionLogEntry) {
  const config = loadConfig();
  if (!config.analytics.enabled) return;

  getDb()
    .prepare(
      `INSERT INTO interactions (query, answer, tools_used, sources, matched, latency_ms)
       VALUES (@query, @answer, @toolsUsed, @sources, @matched, @latencyMs)`,
    )
    .run({
      query: entry.query,
      answer: entry.answer,
      toolsUsed: JSON.stringify(entry.toolsUsed),
      sources: JSON.stringify(entry.sources),
      matched: entry.matched ? 1 : 0,
      latencyMs: entry.latencyMs,
    });
}

export interface QueryVolumePoint {
  day: string;
  count: number;
}

export function getQueryVolumeByDay(days = 14): QueryVolumePoint[] {
  const rows = getDb()
    .prepare(
      `SELECT date(created_at) AS day, COUNT(*) AS count
       FROM interactions
       WHERE created_at >= datetime('now', @range)
       GROUP BY day
       ORDER BY day ASC`,
    )
    .all({ range: `-${days} days` }) as QueryVolumePoint[];
  return rows;
}

export interface SourceUsage {
  source: string;
  count: number;
}

export function getTopSources(limit = 8): SourceUsage[] {
  const rows = getDb().prepare(`SELECT sources FROM interactions`).all() as Array<{
    sources: string;
  }>;
  const counts = new Map<string, number>();
  for (const row of rows) {
    const sources = JSON.parse(row.sources) as string[];
    for (const s of sources) counts.set(s, (counts.get(s) ?? 0) + 1);
  }
  return Array.from(counts.entries())
    .map(([source, count]) => ({ source, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, limit);
}

export interface KnowledgeGap {
  query: string;
  createdAt: string;
}

export function getKnowledgeGaps(limit = 10): KnowledgeGap[] {
  const rows = getDb()
    .prepare(
      `SELECT query, created_at AS createdAt FROM interactions
       WHERE matched = 0
       ORDER BY created_at DESC
       LIMIT @limit`,
    )
    .all({ limit }) as KnowledgeGap[];
  return rows;
}

export interface SummaryMetrics {
  totalQueries: number;
  avgLatencyMs: number;
  gapRate: number;
}

export function getSummaryMetrics(): SummaryMetrics {
  const row = getDb()
    .prepare(
      `SELECT
         COUNT(*) AS totalQueries,
         COALESCE(AVG(latency_ms), 0) AS avgLatencyMs,
         COALESCE(AVG(1 - matched), 0) AS gapRate
       FROM interactions`,
    )
    .get() as SummaryMetrics;
  return row;
}
