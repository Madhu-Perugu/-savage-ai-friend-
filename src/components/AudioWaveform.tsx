interface AudioWaveformProps {
  levels: number[];
  active: boolean;
  tone?: "amber" | "bone";
  compact?: boolean;
  label?: string;
}

export function AudioWaveform({
  levels,
  active,
  tone = "amber",
  compact = false,
  label = "Live audio level",
}: AudioWaveformProps) {
  const maxHeightPx = compact ? 20 : 34;
  const minHeightPx = compact ? 3 : 4;

  return (
    <div
      role="img"
      aria-label={label}
      className={`flex items-center ${compact ? "h-5 gap-[2px]" : "h-9 gap-[3px]"}`}
    >
      {levels.map((level, index) => {
        const clamped = Math.max(0, Math.min(1, level));
        const heightPx = active
          ? Math.round(minHeightPx + clamped * (maxHeightPx - minHeightPx))
          : minHeightPx;

        const barColor =
          active && clamped > 0.06
            ? tone === "amber"
              ? "bg-[#E59A2E]"
              : "bg-[#F4F1EC]"
            : "bg-[#3D3833]";

        return (
          <span
            key={index}
            style={{ height: `${heightPx}px` }}
            className={`w-[3px] rounded-full transition-[height,background-color] duration-75 ${barColor}`}
          />
        );
      })}
    </div>
  );
}
