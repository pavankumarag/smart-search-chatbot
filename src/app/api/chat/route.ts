import { createAgentUIStreamResponse, type UIMessage } from "ai";
import { getKnowledgeAgent } from "@/lib/agent/knowledge-agent";
import { logInteraction } from "@/lib/analytics/store";

export const maxDuration = 60;

function textOf(message: UIMessage | undefined): string {
  if (!message) return "";
  return message.parts
    .filter((p): p is Extract<typeof p, { type: "text" }> => p.type === "text")
    .map((p) => p.text)
    .join(" ");
}

export async function POST(req: Request) {
  const { messages }: { messages: UIMessage[] } = await req.json();
  const agent = getKnowledgeAgent();
  const startedAt = Date.now();

  return createAgentUIStreamResponse({
    agent,
    uiMessages: messages,
    onEnd: ({ messages: allMessages }) => {
      const lastUser = [...allMessages].reverse().find((m) => m.role === "user");
      const lastAssistant = [...allMessages].reverse().find((m) => m.role === "assistant");
      if (!lastAssistant) return;

      const toolsUsed: string[] = [];
      const sources = new Set<string>();
      let matched = false;

      for (const part of lastAssistant.parts) {
        if (!part.type.startsWith("tool-") || !("state" in part) || part.state !== "output-available") {
          continue;
        }
        const toolName = part.type.replace(/^tool-/, "");
        toolsUsed.push(toolName);
        const output = part.output as unknown;

        if (toolName === "searchKnowledgeBase" && Array.isArray(output)) {
          for (const result of output as Array<{ source?: string; relevance?: number }>) {
            if (result.source) sources.add(result.source);
            if ((result.relevance ?? 0) > 0.3) matched = true;
          }
        }
        if (toolName === "lookupDataDictionary") {
          const tables = (output as { tables?: Array<{ name: string }> } | undefined)?.tables ?? [];
          if (tables.length > 0) {
            matched = true;
            tables.forEach((t) => sources.add(`data-dictionary:${t.name}`));
          }
        }
        if (toolName === "lookupApplicationInventory") {
          const applications =
            (output as { applications?: Array<{ appId: string }> } | undefined)?.applications ?? [];
          if (applications.length > 0) {
            matched = true;
            applications.forEach((a) => sources.add(`app-inventory:${a.appId}`));
          }
        }
      }

      logInteraction({
        query: textOf(lastUser),
        answer: textOf(lastAssistant),
        toolsUsed,
        sources: Array.from(sources),
        matched,
        latencyMs: Date.now() - startedAt,
      });
    },
  });
}
