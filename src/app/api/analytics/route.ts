import { NextResponse } from "next/server";
import {
  getKnowledgeGaps,
  getQueryVolumeByDay,
  getSummaryMetrics,
  getTopSources,
} from "@/lib/analytics/store";

export async function GET() {
  return NextResponse.json({
    summary: getSummaryMetrics(),
    volume: getQueryVolumeByDay(14),
    topSources: getTopSources(8),
    knowledgeGaps: getKnowledgeGaps(10),
  });
}
