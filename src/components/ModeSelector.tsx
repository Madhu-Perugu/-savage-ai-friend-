import { PERSONA_ORDER, PERSONAS } from "../data/personas";
import type { PersonalityMode } from "../types/chat";

interface ModeSelectorProps {
  activeMode: PersonalityMode;
  onSelectMode: (mode: PersonalityMode) => void;
  disabled?: boolean;
  compact?: boolean;
}

export function ModeSelector({
  activeMode,
  onSelectMode,
  disabled = false,
  compact = false,
}: ModeSelectorProps) {
  return (
    <div
      role="tablist"
      aria-label="Personality mode"
      className="inline-flex max-w-full items-center gap-1 overflow-x-auto rounded-lg border border-[#2E2A26] bg-[#181614] p-1"
    >
      {PERSONA_ORDER.map((modeId) => {
        const persona = PERSONAS[modeId];
        const isActive = activeMode === modeId;
        return (
          <button
            key={modeId}
            type="button"
            role="tab"
            aria-selected={isActive}
            disabled={disabled}
            onClick={() => onSelectMode(modeId)}
            className={`whitespace-nowrap shrink-0 rounded-md font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E59A2E] focus-visible:ring-offset-1 focus-visible:ring-offset-[#181614] disabled:cursor-not-allowed disabled:opacity-50 ${
              compact ? "px-3 py-1.5 text-xs min-h-[34px]" : "px-3.5 py-2 text-xs sm:text-sm min-h-[38px]"
            } ${
              isActive
                ? "bg-[#E59A2E]/15 text-[#F2AE44]"
                : "text-[#A39B91] hover:bg-[#24211E] hover:text-[#F4F1EC]"
            }`}
          >
            {persona.name}
          </button>
        );
      })}
    </div>
  );
}
