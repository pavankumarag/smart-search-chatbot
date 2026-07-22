export function KnowledgeGapsList({
  gaps,
}: {
  gaps: Array<{ query: string; createdAt: string }>;
}) {
  if (gaps.length === 0) {
    return (
      <div className="flex h-24 items-center justify-center text-sm text-[#898781]">
        No unanswered queries recorded — nice.
      </div>
    );
  }

  return (
    <ul className="divide-y divide-black/5 dark:divide-white/5">
      {gaps.map((gap, i) => (
        <li key={i} className="flex items-start gap-2.5 py-2.5 text-sm">
          <span
            aria-hidden
            className="mt-0.5 inline-block h-2 w-2 shrink-0 rounded-full bg-[#fab219]"
          />
          <div className="min-w-0 flex-1">
            <p className="truncate text-[#0b0b0b] dark:text-white">{gap.query}</p>
            <p className="text-xs text-[#898781]">
              No confident match &middot; {new Date(gap.createdAt).toLocaleString()}
            </p>
          </div>
        </li>
      ))}
    </ul>
  );
}
