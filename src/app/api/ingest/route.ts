import { NextResponse } from "next/server";
import { runIngestion } from "@/lib/knowledge/ingest";

/** Manual re-index trigger, useful for a demo "Refresh knowledge base" action. */
export async function POST() {
  const result = await runIngestion();
  return NextResponse.json(result);
}
