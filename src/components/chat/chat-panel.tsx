"use client";

import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport } from "ai";
import { useState } from "react";
import type { UIMessage } from "ai";

type SearchResult = {
  title: string;
  source: string;
  url?: string;
  snippet: string;
  relevance: number;
};

type DataDictionaryResult = {
  tables: Array<{
    name: string;
    description: string;
    columns: Array<{ name: string; type: string; description: string }>;
  }>;
};

type ApplicationInventoryResult = {
  applications: Array<{
    appId: string;
    name: string;
    owner: string;
    status: string;
    reportingUnit: string;
    l1SupportGroup: string;
    l2SupportGroup: string;
    confluenceLink?: string;
    jiraProjectLink?: string;
  }>;
};

function ToolPart({ part }: { part: UIMessage["parts"][number] }) {
  if (part.type === "tool-searchKnowledgeBase" && part.state === "output-available") {
    const results = part.output as SearchResult[];
    return (
      <div className="mt-2 rounded-lg border border-black/10 bg-white/60 p-3 text-xs dark:border-white/10 dark:bg-white/5">
        <p className="mb-2 font-medium text-[#52514e] dark:text-[#c3c2b7]">
          Searched knowledge base &middot; {results.length} match{results.length === 1 ? "" : "es"}
        </p>
        <ul className="space-y-1.5">
          {results.map((r) => (
            <li key={`${r.source}-${r.title}`} className="flex items-baseline gap-2">
              <span className="rounded bg-[#2a78d6]/10 px-1.5 py-0.5 font-mono text-[10px] text-[#2a78d6] dark:bg-[#3987e5]/20 dark:text-[#3987e5]">
                {r.relevance.toFixed(2)}
              </span>
              <span className="font-medium">{r.title}</span>
              <span className="text-[#898781]">({r.source})</span>
            </li>
          ))}
        </ul>
      </div>
    );
  }

  if (part.type === "tool-lookupDataDictionary" && part.state === "output-available") {
    const { tables } = part.output as DataDictionaryResult;
    return (
      <div className="mt-2 rounded-lg border border-black/10 bg-white/60 p-3 text-xs dark:border-white/10 dark:bg-white/5">
        <p className="mb-2 font-medium text-[#52514e] dark:text-[#c3c2b7]">
          Data dictionary lookup &middot; {tables.length} table{tables.length === 1 ? "" : "s"}
        </p>
        {tables.map((t) => (
          <div key={t.name} className="mb-2 last:mb-0">
            <p className="font-mono font-semibold">{t.name}</p>
            <ul className="ml-3 list-disc text-[#52514e] dark:text-[#c3c2b7]">
              {t.columns.map((c) => (
                <li key={c.name}>
                  <span className="font-mono">{c.name}</span> ({c.type}) &mdash; {c.description}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    );
  }

  if (part.type === "tool-lookupApplicationInventory" && part.state === "output-available") {
    const { applications } = part.output as ApplicationInventoryResult;
    return (
      <div className="mt-2 rounded-lg border border-black/10 bg-white/60 p-3 text-xs dark:border-white/10 dark:bg-white/5">
        <p className="mb-2 font-medium text-[#52514e] dark:text-[#c3c2b7]">
          Application inventory lookup &middot; {applications.length} app
          {applications.length === 1 ? "" : "s"}
        </p>
        {applications.map((a) => (
          <div key={a.appId} className="mb-2 last:mb-0">
            <p className="font-semibold">
              {a.name} <span className="font-mono text-[#898781]">({a.appId})</span>
            </p>
            <ul className="ml-3 list-disc text-[#52514e] dark:text-[#c3c2b7]">
              <li>Owner: {a.owner}</li>
              <li>Status: {a.status}</li>
              <li>Reporting unit: {a.reportingUnit}</li>
              <li>
                Support: {a.l1SupportGroup} (L1) / {a.l2SupportGroup} (L2)
              </li>
              {(a.confluenceLink || a.jiraProjectLink) && (
                <li>
                  Reference only, not fetched:{" "}
                  {a.confluenceLink && (
                    <a
                      href={a.confluenceLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[#2a78d6] underline dark:text-[#3987e5]"
                    >
                      Confluence
                    </a>
                  )}
                  {a.confluenceLink && a.jiraProjectLink && " / "}
                  {a.jiraProjectLink && (
                    <a
                      href={a.jiraProjectLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[#2a78d6] underline dark:text-[#3987e5]"
                    >
                      Jira
                    </a>
                  )}
                </li>
              )}
            </ul>
          </div>
        ))}
      </div>
    );
  }

  return null;
}

function MessageBubble({ message }: { message: UIMessage }) {
  const isUser = message.role === "user";
  return (
    <div className={`flex ${isUser ? "justify-end" : "justify-start"}`}>
      <div
        className={`max-w-[80%] rounded-2xl px-4 py-2.5 text-sm ${
          isUser
            ? "bg-[#2a78d6] text-white dark:bg-[#3987e5]"
            : "bg-white text-[#0b0b0b] shadow-sm ring-1 ring-black/5 dark:bg-[#1a1a19] dark:text-white dark:ring-white/10"
        }`}
      >
        {message.parts.map((part, i) =>
          part.type === "text" ? (
            <p key={i} className="whitespace-pre-wrap leading-relaxed">
              {part.text}
            </p>
          ) : (
            <ToolPart key={i} part={part} />
          ),
        )}
      </div>
    </div>
  );
}

export function ChatPanel() {
  const [input, setInput] = useState("");
  const { messages, sendMessage, status } = useChat({
    transport: new DefaultChatTransport({ api: "/api/chat" }),
  });

  const isBusy = status === "submitted" || status === "streaming";

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!input.trim() || isBusy) return;
    sendMessage({ text: input });
    setInput("");
  }

  return (
    <div className="flex h-full flex-col">
      <div className="flex-1 space-y-4 overflow-y-auto px-4 py-6">
        {messages.length === 0 && (
          <div className="mx-auto max-w-md rounded-xl border border-dashed border-black/15 p-6 text-center text-sm text-[#52514e] dark:border-white/15 dark:text-[#c3c2b7]">
            Ask about internal architecture, policies, or database tables — e.g.
            &ldquo;What columns are on the accounts table?&rdquo; or &ldquo;What&rsquo;s our KYC
            review process?&rdquo;
          </div>
        )}
        {messages.map((message) => (
          <MessageBubble key={message.id} message={message} />
        ))}
        {isBusy && (
          <div className="flex justify-start">
            <div className="rounded-2xl bg-white px-4 py-2.5 text-sm text-[#898781] shadow-sm ring-1 ring-black/5 dark:bg-[#1a1a19] dark:ring-white/10">
              Thinking&hellip;
            </div>
          </div>
        )}
      </div>

      <form
        onSubmit={handleSubmit}
        className="flex gap-2 border-t border-black/10 px-4 py-3 dark:border-white/10"
      >
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask the Knowledge Navigator..."
          className="flex-1 rounded-lg border border-black/10 bg-white px-3 py-2 text-sm outline-none focus:border-[#2a78d6] dark:border-white/10 dark:bg-[#1a1a19] dark:focus:border-[#3987e5]"
        />
        <button
          type="submit"
          disabled={isBusy || !input.trim()}
          className="rounded-lg bg-[#2a78d6] px-4 py-2 text-sm font-medium text-white disabled:opacity-40 dark:bg-[#3987e5]"
        >
          Send
        </button>
      </form>
    </div>
  );
}
