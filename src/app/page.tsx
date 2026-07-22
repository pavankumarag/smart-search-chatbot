import { ChatPanel } from "@/components/chat/chat-panel";

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col">
      <div className="px-4 pt-6">
        <h1 className="text-lg font-semibold tracking-tight">Bank Knowledge Navigator</h1>
        <p className="text-sm text-[#52514e] dark:text-[#c3c2b7]">
          Ask about architecture, policies, or internal DB schema. Answers are grounded in
          indexed documents and the deterministic data dictionary.
        </p>
      </div>
      <div className="mt-2 flex-1">
        <ChatPanel />
      </div>
    </main>
  );
}
