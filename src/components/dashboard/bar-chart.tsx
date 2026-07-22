"use client";

import { useState } from "react";

export interface BarDatum {
  label: string;
  value: number;
}

/**
 * Minimal single-hue bar chart (magnitude encoding, sequential blue) with a
 * hover tooltip. Built in plain SVG/HTML rather than a charting library to
 * keep this pluggable demo dependency-light.
 */
export function BarChart({
  data,
  orientation = "vertical",
  emptyLabel = "No data yet",
}: {
  data: BarDatum[];
  orientation?: "vertical" | "horizontal";
  emptyLabel?: string;
}) {
  const [hovered, setHovered] = useState<number | null>(null);

  if (data.length === 0) {
    return (
      <div className="flex h-40 items-center justify-center text-sm text-[#898781]">
        {emptyLabel}
      </div>
    );
  }

  const max = Math.max(...data.map((d) => d.value), 1);

  if (orientation === "horizontal") {
    return (
      <div className="space-y-2">
        {data.map((d, i) => (
          <div
            key={d.label}
            className="group flex items-center gap-2 text-xs"
            onMouseEnter={() => setHovered(i)}
            onMouseLeave={() => setHovered(null)}
          >
            <span className="w-32 shrink-0 truncate text-[#52514e] dark:text-[#c3c2b7]">
              {d.label}
            </span>
            <div className="relative h-3 flex-1 rounded-full bg-[#e1e0d9] dark:bg-[#2c2c2a]">
              <div
                className="h-3 rounded-full bg-[#2a78d6] transition-opacity dark:bg-[#3987e5]"
                style={{
                  width: `${(d.value / max) * 100}%`,
                  opacity: hovered === null || hovered === i ? 1 : 0.45,
                }}
              />
            </div>
            <span className="w-8 shrink-0 text-right tabular-nums text-[#0b0b0b] dark:text-white">
              {d.value}
            </span>
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="flex h-40 items-end gap-1.5">
      {data.map((d, i) => (
        <div
          key={d.label}
          className="group flex flex-1 flex-col items-center gap-1"
          onMouseEnter={() => setHovered(i)}
          onMouseLeave={() => setHovered(null)}
        >
          <div className="relative flex h-32 w-full items-end justify-center">
            {hovered === i && (
              <span className="absolute -top-5 whitespace-nowrap rounded bg-[#0b0b0b] px-1.5 py-0.5 text-[10px] text-white dark:bg-white dark:text-[#0b0b0b]">
                {d.value}
              </span>
            )}
            <div
              className="w-full rounded-t-[4px] bg-[#2a78d6] transition-opacity dark:bg-[#3987e5]"
              style={{
                height: `${Math.max((d.value / max) * 100, 3)}%`,
                opacity: hovered === null || hovered === i ? 1 : 0.45,
              }}
            />
          </div>
          <span className="text-[10px] text-[#898781]">{d.label}</span>
        </div>
      ))}
    </div>
  );
}
