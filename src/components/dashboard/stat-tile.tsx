export function StatTile({
  label,
  value,
  hint,
}: {
  label: string;
  value: string;
  hint?: string;
}) {
  return (
    <div className="rounded-xl border border-black/10 bg-white p-4 dark:border-white/10 dark:bg-[#1a1a19]">
      <p className="text-xs font-medium uppercase tracking-wide text-[#898781]">{label}</p>
      <p className="mt-1 text-2xl font-semibold tabular-nums">{value}</p>
      {hint && <p className="mt-0.5 text-xs text-[#52514e] dark:text-[#c3c2b7]">{hint}</p>}
    </div>
  );
}
