import { useState } from "react";
import { PERSONAS } from "../data/personas";
import type { PersonalityMode } from "../types/chat";

interface PersonaAvatarProps {
  mode: PersonalityMode;
  size?: "sm" | "md" | "lg";
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<PersonaAvatarProps["size"]>, string> = {
  sm: "w-8 h-8 rounded-lg text-xs",
  md: "w-10 h-10 rounded-xl text-sm",
  lg: "w-16 h-16 rounded-2xl text-lg",
};

export function PersonaAvatar({
  mode,
  size = "sm",
  className = "",
}: PersonaAvatarProps) {
  const persona = PERSONAS[mode];
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const showFallback = failedSrc === persona.avatarSrc;

  return (
    <div
      className={`relative shrink-0 overflow-hidden border border-[#2E2A26] bg-[#1D1A18] select-none ${SIZE_CLASSES[size]} ${className}`}
    >
      {showFallback ? (
        <div
          className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[#2B2622] to-[#181614] font-semibold tracking-tight text-[#E59A2E]"
          aria-label={persona.name}
        >
          {persona.fallbackMonogram}
        </div>
      ) : (
        <img
          src={persona.avatarSrc}
          alt={persona.avatarAlt}
          referrerPolicy="no-referrer"
          onError={() => setFailedSrc(persona.avatarSrc)}
          className="h-full w-full scale-[1.24] object-cover object-top"
        />
      )}
    </div>
  );
}
