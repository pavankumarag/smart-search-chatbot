# Intelligent Knowledge Navigator

A config-driven, pluggable "smart search" / Q&A tool for internal bank
knowledge: architecture docs, policies, processes, and DB schema. Built for
the hackathon challenge — architected so another team can swap in
production data sources and a production vector store without touching
application code.

## Why it's structured this way

The problem statement asks for three things that pull in different
directions if bolted together ad hoc:

- **LLM** for semantic search/Q&A over unstructured docs — but internal DB
  schema knowledge needs to be **deterministic and accurate at scale**, not
  LLM-paraphrased.
- **Agent** that decides, per question, which of those two modes applies.
- **UI** for the chat itself *and* for query trend / knowledge-gap
  analytics — a different consumer of the same underlying data.

So the app is built around two small interfaces (`KnowledgeSource`,
`VectorStore`) that everything else — ingestion, the agent's tools, the
UI — is written against. Production integration is "implement the
interface, add one line to a registry, flip one line in
`config/app.config.yaml`" — no changes to the agent, API routes, or UI.

## Fresh machine setup (macOS)

For a brand new Mac with nothing installed yet — copy/paste, in order:

```bash
# 1. Homebrew (skip if already installed)
curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh | bash

# 2. Node.js + Ollama
brew install node ollama

# 3. Start Ollama and pull the two models this app uses
brew services start ollama
ollama pull llama3.2
ollama pull nomic-embed-text

# 4. Get the project (unzip an airdropped copy, or clone it)
git clone <repo-url> && cd hackathon_bank_2026
# — or just unzip and `cd` into the folder if it arrived as a zip —

# 5. Install deps and index the sample knowledge base
npm install
npm run ingest

# 6. Run it
npm run dev
```

Then open `http://localhost:3000` (chat) and `http://localhost:3000/dashboard`
(analytics). No `.env` file is needed for this — `config/app.config.yaml` is
already committed pointing at local Ollama, so it works fully offline once
the two models above are pulled.

**If `npm install` fails compiling `better-sqlite3`** (`node-gyp rebuild`
exits non-zero) — on a brand-new Mac this almost always means no prebuilt
binary matched that Node/arch, and the fallback source compile needs a C++
toolchain that isn't installed yet:

```bash
xcode-select --install    # click "Install" in the GUI prompt, wait for it to finish
npm install                # retry
```

Still failing after that? Clear stale build artifacts and retry:

```bash
rm -rf node_modules
npm cache clean --force
npm install
```

Still failing a third time? On a corporate-managed laptop this is usually a
network/proxy blocking the prebuilt-binary download from GitHub Releases,
forcing the source-compile path even with Xcode tools installed — get the
real error (not just the `Exit status 7` summary) with:

```bash
npm install --loglevel verbose 2>&1 | tail -150
```

## Architecture

See [ARCHITECTURE.md](ARCHITECTURE.md) for the full system walkthrough with
diagrams (ingestion pipeline, query-time flow, and the pluggability points).

```
config/app.config.yaml        <- single source of truth: models, vector store,
                                  connectors, agent prompt/tools, analytics

src/lib/config/schema.ts      <- zod-validated config loader

src/lib/knowledge/
  types.ts                    <- KnowledgeSource + VectorStore interfaces
  chunk.ts                    <- chunking strategy (swap independently)
  connectors/
    markdown-docs.ts          <- sample: local .md files -> chunks
    data-dictionary.ts        <- sample: DB schema JSON -> chunks + exact lookup
    app-inventory.ts          <- sample: bank app inventory .xlsx -> chunks + exact lookup
    registry.ts                  <- "type" in config -> connector factory
                                    (confluence-docs/jira-tickets are documented
                                    but NOT registered — see below)
  vector-store/
    local-json-store.ts       <- sample: flat file + cosine similarity
    registry.ts                  <- "provider" in config -> store factory
  ingest.ts                    <- connectors -> embed -> vector store

src/lib/agent/
  tools.ts                     <- agent tools built from config flags
  knowledge-agent.ts            <- ToolLoopAgent (AI SDK) wired to tools

src/lib/analytics/store.ts     <- SQLite log of every query -> dashboard metrics

src/app/
  page.tsx + components/chat/  <- chat UI (useChat)
  dashboard/page.tsx            <- query trends, top sources, knowledge gaps
  api/chat/route.ts             <- streams agent responses, logs analytics
  api/analytics/route.ts        <- serves dashboard metrics
  api/ingest/route.ts           <- manual re-index trigger
```

### Data flow

1. **Ingest** (`npm run ingest` or `POST /api/ingest`): each enabled
   connector in `config/app.config.yaml` fetches its content, chunks it,
   embeds it (via the AI Gateway embedding model), and upserts into the
   configured vector store.
2. **Ask** (chat UI -> `/api/chat`): the Knowledge Expert agent
   (`ToolLoopAgent`) decides which tool to call:
   - `searchKnowledgeBase` — semantic search over indexed docs, for
     conceptual/policy/architecture questions.
   - `lookupDataDictionary` — an exact, deterministic lookup over the DB
     schema catalog for table/column questions. The model is instructed to
     report this output precisely rather than paraphrase it, so schema
     facts are never hallucinated.
   - `lookupApplicationInventory` — an exact, deterministic lookup over the
     bank's application inventory (owner, status, reporting unit, L1/L2
     support groups) by app ID, name, or keyword — same "report precisely,
     don't paraphrase" treatment as the data dictionary.
   Every interaction (query, answer, tools used, sources, latency, whether
   anything matched) is logged to SQLite.
3. **Analyze** (`/dashboard`): query volume trend, top sources used, and a
   "knowledge gaps" list of queries that got no confident match — the
   signal for what to add to the knowledge base next.

## Extension points (for production integration)

**Add a new data source** (Confluence, SharePoint, a live DB catalog query,
a Git-hosted architecture wiki, ...):

1. Implement `KnowledgeSource` in `src/lib/knowledge/connectors/your-source.ts`.
2. Register it by `type` in `src/lib/knowledge/connectors/registry.ts`.
3. Add an entry under `connectors:` in `config/app.config.yaml`.

**Swap the vector store** (pgvector, Pinecone, Upstash Vector, ...):

1. Implement `VectorStore` in `src/lib/knowledge/vector-store/your-store.ts`.
2. Register it by `provider` in `src/lib/knowledge/vector-store/registry.ts`.
3. Change `vectorStore.provider` in `config/app.config.yaml`.

**Swap the LLM or embedding model**: change `llm.chatModel` /
`llm.embeddingModel` in `config/app.config.yaml` — both are Vercel AI
Gateway routes (`"provider/model"`), so this is a one-line change with no
code touched, and no vendor lock-in to a single provider.

**Run fully on-prem with Ollama** instead of a cloud LLM (see below) — for
banks/teams that can't send data to any external provider.

**Add an agent tool** (a live ticketing lookup, a code-search API, ...):
write a factory in `src/lib/agent/tools.ts` and gate it behind a new flag
under `agent.tools` in config.

## Running locally

```bash
cp .env.example .env.local
# set AI_GATEWAY_API_KEY in .env.local (https://vercel.com/ai-gateway)

npm install
npm run ingest   # index data/docs + data/data-dictionary.json
npm run dev      # http://localhost:3000 (chat) and /dashboard (analytics)
```

Sample data ships in `data/docs/*.md` (KYC policy, loan approval process,
payments architecture), `data/data-dictionary.json` (customers, accounts,
transactions, loan_applications), and `data/app-inventory/*.xlsx` (30 sample
bank applications) — replace these with real connectors per the extension
points above; nothing else needs to change.

## Application inventory (Excel) + the Confluence/Jira gap

`data/app-inventory/` is a **directory**, not a single file —
`app-inventory.ts` scans it for every `.xlsx`/`.xls` file (every sheet in
each), the same way `markdown-docs` scans its directory for every `.md`
file. Drop in more spreadsheets any time (a Q2 addendum, another business
unit's inventory, ...) and `npm run ingest` picks them up automatically —
no config change. Each row needs the same columns as the sample: App ID,
Application Name, Description, Application Function, Reporting Unit, App
Owner, App Status, L1 Support Group, L2 Support Group, Confluence Link,
Jira Project Link.

It parses into one knowledge chunk per app (searchable via
`searchKnowledgeBase`) and exposes lookups via `lookupApplicationInventory`
(owner/status/support-group facts, never paraphrased). Lookups use
**fuzzy, word-level keyword matching** (`src/lib/knowledge/keyword-match.ts`),
not exact substring — a natural-language question like "point of sale
application used by branch tellers" won't literally appear in "Point-of-sale
application used by branch tellers..." (hyphenation, plurals, and word
order all differ), so matching scores by the fraction of significant query
words found in the row rather than requiring the whole phrase verbatim.
The same helper backs `lookupDataDictionary`'s keyword search. The system
prompt also tells the agent to fall back to `searchKnowledgeBase` if a
deterministic lookup comes back empty, rather than giving up immediately.

The Confluence and Jira links are **recorded but not resolved** — nobody on
this build has API access to either system. They're kept as
`confluenceLink`/`jiraProjectLink` metadata on each app so the agent can
surface them as references, and it's explicitly instructed never to claim
knowledge of what's actually on those pages/tickets. `connectors/registry.ts`
documents `confluence-docs` and `jira-tickets` as the next connectors to
add: a team with access implements `KnowledgeSource` against those APIs,
registers it there, and flips `enabled: true` on the matching (currently
disabled) entry in `config/app.config.yaml` — the agent, ingestion, and UI
need no changes.

**Note on the xlsx library**: `@ai-sdk`/Turbopack bundles SheetJS's ESM
build, which — unlike the CJS build Node resolves directly — doesn't
auto-detect Node's `fs` and throws `"Cannot access file ..."` for every
path until you call `set_fs(fs)` once (done at the top of
`app-inventory.ts`). Worth knowing if you add another `xlsx`-based
connector.

## Running fully on-prem with Ollama (no cloud LLM calls)

Banks are often not permitted to send internal knowledge to any external
LLM API. `llm.provider` in `config/app.config.yaml` switches the whole app
— chat *and* embeddings — to a local [Ollama](https://ollama.com) instance
via its OpenAI-compatible API (`src/lib/llm/provider.ts`). No other code
changes: the agent, tools, ingestion, and UI are unaware of which provider
is active.

```bash
ollama serve                        # if not already running
ollama pull llama3.1                # or any tool-calling-capable model
ollama pull nomic-embed-text        # dedicated embedding model
```

Then in `config/app.config.yaml`:

```yaml
llm:
  provider: "ollama"
  chatModel: "llama3.1"
  embeddingModel: "nomic-embed-text"
  ollamaBaseURL: "http://localhost:11434/v1"   # default, override if remote
```

```bash
npm run ingest
npm run dev
```

Two things to get right, since Ollama's OpenAI-compatible endpoint is
stricter than a hosted provider:

- **The chat model must support tool calling.** The agent relies on tool
  calls (`searchKnowledgeBase`, `lookupDataDictionary`), so pick a model
  Ollama lists with `"capabilities": ["completion", "tools"]` — check with
  `curl http://localhost:11434/api/tags`. `llama3.1`, `llama3.2`, and
  `qwen2.5` all qualify; general chat-only models will silently never call
  a tool.
- **Embeddings require a dedicated embedding model.** General chat models
  (including tool-capable ones) don't serve `/v1/embeddings` — Ollama
  returns `"This server does not support embeddings"` if you point
  `embeddingModel` at one. Use `nomic-embed-text` or `mxbai-embed-large`.
- **Smaller local models are looser with tool-call argument types** — e.g.
  `llama3.2:3b` sent `topK` as the string `"5"` instead of the number `5`,
  which a strict Zod schema rejects outright (`tool-input-error`). Numeric
  tool inputs in `src/lib/agent/tools.ts` use `z.coerce.number()` for this
  reason; keep that pattern for any new tool if you're targeting small
  local models.

Both of the above were verified locally against a real Ollama instance
during development: tool-calling round-tripped correctly through
`@ai-sdk/openai-compatible` with `llama3.2`, and the embeddings error above
is the exact message you'll get if `embeddingModel` isn't an embedding
model.
