"use client";

import { useEffect, useState } from "react";
import { BarChart } from "@/components/dashboard/bar-chart";
import { KnowledgeGapsList } from "@/components/dashboard/knowledge-gaps-list";
import { StatTile } from "@/components/dashboard/stat-tile";

interface AnalyticsResponse {
  summary: { totalQueries: number; avgLatencyMs: number; gapRate: number };
  volume: Array<{ day: string; count: number }>;
  topSources: Array<{ source: string; count: number }>;
  knowledgeGaps: Array<{ query: string; createdAt: string }>;
}

export default function DashboardPage() {
  const [data, setData] = useState<AnalyticsResponse | null>(null);

  useEffect(() => {
    fetch("/api/analytics")
      .then((r) => r.json())
      .then(setData)
      .catch(() => setData(null));
  }, []);

  return (
    <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6">
      <h1 className="text-lg font-semibold tracking-tight">Usage &amp; Knowledge Gaps</h1>
      <p className="text-sm text-[#52514e] dark:text-[#c3c2b7]">
        Query trends, source usage, and questions the navigator couldn&rsquo;t confidently answer.
      </p>

      {!data ? (
        <p className="mt-8 text-sm text-[#898781]">Loading metrics&hellip;</p>
      ) : (
        <div className="mt-6 space-y-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <StatTile label="Total queries" value={String(data.summary.totalQueries)} />
            <StatTile
              label="Avg. response time"
              value={`${(data.summary.avgLatencyMs / 1000).toFixed(1)}s`}
            />
            <StatTile
              label="Knowledge gap rate"
              value={`${Math.round(data.summary.gapRate * 100)}%`}
              hint="Queries with no confident match"
            />
          </div>

          <section className="rounded-xl border border-black/10 bg-white p-4 dark:border-white/10 dark:bg-[#1a1a19]">
            <h2 className="text-sm font-medium">Query volume &middot; last 14 days</h2>
            <div className="mt-4">
              <BarChart
                orientation="vertical"
                data={data.volume.map((v) => ({
                  label: v.day.slice(5),
                  value: v.count,
                }))}
                emptyLabel="No queries logged yet — ask something on the Ask page."
              />
            </div>
          </section>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <section className="rounded-xl border border-black/10 bg-white p-4 dark:border-white/10 dark:bg-[#1a1a19]">
              <h2 className="text-sm font-medium">Top sources used</h2>
              <div className="mt-4">
                <BarChart
                  orientation="horizontal"
                  data={data.topSources.map((s) => ({ label: s.source, value: s.count }))}
                />
              </div>
            </section>

            <section className="rounded-xl border border-black/10 bg-white p-4 dark:border-white/10 dark:bg-[#1a1a19]">
              <h2 className="text-sm font-medium">Recent knowledge gaps</h2>
              <div className="mt-2">
                <KnowledgeGapsList gaps={data.knowledgeGaps} />
              </div>
            </section>
          </div>
        </div>
      )}
    </main>
  );
}
