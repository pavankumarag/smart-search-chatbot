import { isStepCount, ToolLoopAgent } from "ai";
import { loadConfig } from "@/lib/config/schema";
import { buildVectorStore } from "@/lib/knowledge/vector-store/registry";
import { buildAgentTools } from "@/lib/agent/tools";
import { resolveChatModel } from "@/lib/llm/provider";

let cachedAgent: ToolLoopAgent | null = null;

/**
 * Lazily builds (and caches) the Knowledge Expert agent from the current
 * config. This is the one call site the UI/API layer depends on — swapping
 * models, tools, or the vector backend never requires touching route code.
 */
export function getKnowledgeAgent() {
  if (cachedAgent) return cachedAgent;

  const config = loadConfig();
  const vectorStore = buildVectorStore(config.vectorStore);
  const tools = buildAgentTools(config, vectorStore);

  cachedAgent = new ToolLoopAgent({
    model: resolveChatModel(config),
    instructions: config.agent.systemPrompt,
    tools,
    stopWhen: isStepCount(config.agent.maxSteps),
    temperature: config.llm.temperature,
  });

  return cachedAgent;
}
