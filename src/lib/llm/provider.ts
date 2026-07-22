import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import type { AppConfig } from "@/lib/config/schema";

/**
 * Resolves config into the model reference each call site (agent, embed,
 * embedMany) actually needs. This is the one place that knows about the
 * provider split — everything else just calls resolveChatModel/
 * resolveEmbeddingModel and passes the result straight to the AI SDK.
 *
 * "gateway": returns a plain "provider/model" string, resolved by the AI
 * SDK's default Vercel AI Gateway provider (cloud).
 *
 * "ollama": returns a model instance from a local OpenAI-compatible
 * provider pointed at Ollama's built-in OpenAI-compatible API
 * (http://localhost:11434/v1 by default) — requests never leave the
 * network, for teams that can't send data to a cloud LLM provider. Pick an
 * Ollama model with native tool-calling support for the chat model (e.g.
 * llama3.1, qwen2.5) since the agent relies on tool calls.
 */

const ollamaProviders = new Map<string, ReturnType<typeof createOpenAICompatible>>();

function getOllamaProvider(baseURL: string) {
  let provider = ollamaProviders.get(baseURL);
  if (!provider) {
    provider = createOpenAICompatible({ name: "ollama", baseURL });
    ollamaProviders.set(baseURL, provider);
  }
  return provider;
}

export function resolveChatModel(config: AppConfig) {
  if (config.llm.provider === "ollama") {
    return getOllamaProvider(config.llm.ollamaBaseURL).chatModel(config.llm.chatModel);
  }
  return config.llm.chatModel;
}

export function resolveEmbeddingModel(config: AppConfig) {
  if (config.llm.provider === "ollama") {
    return getOllamaProvider(config.llm.ollamaBaseURL).embeddingModel(config.llm.embeddingModel);
  }
  return config.llm.embeddingModel;
}
