# Architecture

Intelligent Knowledge Navigator is a config-driven RAG system for internal
bank knowledge — architecture docs, DB schema, and the application
inventory. It's built around two swap-in interfaces (`KnowledgeSource`,
`VectorStore`) so a production team can change data sources, the vector
backend, or the LLM provider without touching the agent, API routes, or UI.
See [README.md](README.md) for setup; this doc is the system walkthrough.

The system runs as two flows: an offline **ingestion** pipeline that builds
the knowledge base, and a live **query** flow that answers questions
against it.

## 1. Ingestion — offline (`npm run ingest` / `POST /api/ingest`)

```mermaid
flowchart LR
    S1["data/docs/*.md<br/>KYC policy · loan approval · payments architecture"]
    S2["data-dictionary.json<br/>customers · accounts · transactions · loan_applications"]
    S3["app-inventory/*.xlsx<br/>30 bank applications, directory-scanned"]
    S4["Confluence · Jira<br/>linked per app — planned, pending API access"]

    S1 --> Connectors
    S2 --> Connectors
    S3 --> Connectors
    S4 -.-> Connectors

    Connectors["Connectors<br/>KnowledgeSource — pluggable"] --> ChunkEmbed["Chunk + Embed"]
    ChunkEmbed --> VStore[("Vector Store<br/>VectorStore — pluggable<br/>local-json today → pgvector / Pinecone / Upstash in prod")]
```

| Stage | File(s) | Notes |
|---|---|---|
| Data sources | `data/docs/*.md`, `data/data-dictionary.json`, `data/app-inventory/*.xlsx` | Confluence/Jira links are recorded as reference metadata only — no connector resolves them yet (dashed edge above). |
| Connectors | `src/lib/knowledge/connectors/*.ts`, registered in `connectors/registry.ts` | Each implements `KnowledgeSource.fetch()` → `KnowledgeChunk[]`. Add a source by writing one file + one registry line + one config entry. |
| Chunk + embed | `src/lib/knowledge/chunk.ts`, `src/lib/knowledge/ingest.ts` | Embedding model resolved via `src/lib/llm/provider.ts` — same code path regardless of LLM provider. |
| Vector store | `src/lib/knowledge/vector-store/*.ts`, registered in `vector-store/registry.ts` | Flat cosine-similarity JSON file for local dev; swap the `provider` in config to point at a real ANN-indexed store in production. |

## 2. Ask a question — live, per request

```mermaid
flowchart LR
    User(["Bank employee"]) --> ChatUI["Chat UI<br/>useChat @ /"]
    ChatUI --> API["POST /api/chat"]
    API --> Agent{{"Knowledge Expert Agent<br/>ToolLoopAgent"}}

    Agent -->|semantic| Tool1["searchKnowledgeBase"]
    Agent -->|deterministic| Tool2["lookupDataDictionary"]
    Agent -->|deterministic| Tool3["lookupApplicationInventory"]
    Tool1 -.reads.-> VStore2[("Vector Store")]

    Agent --> LLM["LLM Provider<br/>Gateway (cloud) or Ollama (on-prem)<br/>pluggable"]
    LLM --> Answer["Streamed answer + citations"]

    API -.logs.-> Analytics[("Analytics Store<br/>SQLite")]
    Analytics --> Dashboard["Dashboard<br/>/dashboard"]
```

### The agent's tools

| Tool | Type | Does | Source |
|---|---|---|---|
| `searchKnowledgeBase` | Semantic | Embeds the query, cosine-searches the vector store, returns ranked snippets for the model to synthesize an answer from | `src/lib/agent/tools.ts` |
| `lookupDataDictionary` | Deterministic | Exact lookup over the DB schema catalog (table/column names, types) — reported verbatim, never paraphrased | `src/lib/knowledge/connectors/data-dictionary.ts` |
| `lookupApplicationInventory` | Deterministic | Exact lookup over the application inventory (owner, status, reporting unit, L1/L2 support) by app ID, name, or fuzzy keyword | `src/lib/knowledge/connectors/app-inventory.ts` |

The deterministic/semantic split exists because the challenge explicitly
needs internal DB and application knowledge to be **accurate at scale**,
not LLM-paraphrased — the model decides *when* to call each tool, but
never invents the facts a deterministic tool returns. Both deterministic
tools use fuzzy, word-level keyword matching (`src/lib/knowledge/keyword-match.ts`)
rather than exact substring matching, since natural-language questions
rarely appear verbatim in structured data. The system prompt also tells
the agent to fall back to `searchKnowledgeBase` if a deterministic lookup
comes back empty, instead of giving up.

### LLM provider — pluggable

`src/lib/llm/provider.ts` resolves `llm.provider` in
`config/app.config.yaml` into the model reference every call site actually
uses:

- **`gateway`** (default): chat/embedding models route through the Vercel
  AI Gateway using `"provider/model"` strings — cloud, multi-provider.
- **`ollama`**: routes to a local/on-prem Ollama instance via its
  OpenAI-compatible API instead — no data leaves the network, for
  data-residency-constrained deployments. Verified locally with
  `llama3.2` (chat/tools) + `nomic-embed-text` (embeddings).

Neither the agent, the tools, nor the ingestion pipeline know which
provider is active — they only ever call `resolveChatModel(config)` /
`resolveEmbeddingModel(config)`.

### Analytics

Every `/api/chat` interaction (query, answer, tools used, sources,
latency, whether anything matched) is logged to SQLite
(`src/lib/analytics/store.ts`). `/dashboard` reads it back as query volume
trend, top sources used, and a "knowledge gaps" list — the queries that
got no confident match, i.e. what to add to the knowledge base next.

## Pluggability points

| Interface | Purpose | Ships with | Swap by |
|---|---|---|---|
| `KnowledgeSource` | A data source | `markdown-docs`, `data-dictionary`, `app-inventory` (+ disabled `confluence-docs`/`jira-tickets` placeholders) | Implement the interface → register in `connectors/registry.ts` → add a `connectors:` entry in config |
| `VectorStore` | The embedding index | `local-json` | Implement the interface → register in `vector-store/registry.ts` → change `vectorStore.provider` in config |
| LLM/embedding model | Text + embedding generation | Gateway or Ollama | Change `llm.provider`/`llm.chatModel`/`llm.embeddingModel` in config — no code change |
| Agent tool | A capability the agent can call | `searchKnowledgeBase`, `lookupDataDictionary`, `lookupApplicationInventory` | Add a factory in `src/lib/agent/tools.ts`, gate it behind a new flag under `agent.tools` in config |

`config/app.config.yaml` is the single source of truth behind all four.

## Repository map

```
config/app.config.yaml          single source of truth
src/lib/
  config/schema.ts               zod-validated config loader
  llm/provider.ts                 gateway | ollama model resolution
  knowledge/
    types.ts                      KnowledgeSource + VectorStore interfaces
    chunk.ts                      chunking strategy
    keyword-match.ts               fuzzy matching for deterministic lookups
    connectors/                    markdown-docs · data-dictionary · app-inventory · registry
    vector-store/                  local-json · registry
    ingest.ts                     connectors -> embed -> vector store
  agent/
    tools.ts                       searchKnowledgeBase, lookupDataDictionary, lookupApplicationInventory
    knowledge-agent.ts              ToolLoopAgent wired to tools
  analytics/store.ts             SQLite interaction log -> dashboard metrics
src/app/
  page.tsx + components/chat/     chat UI
  dashboard/page.tsx               analytics dashboard
  api/chat/route.ts                streams agent responses, logs analytics
  api/analytics/route.ts           serves dashboard metrics
  api/ingest/route.ts              manual re-index trigger
```
