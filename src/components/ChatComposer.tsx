import {
  AlertCircle,
  ArrowUp,
  AudioLines,
  Loader2,
  Mic,
  MicOff,
  Square,
  X,
} from "lucide-react";
import React, { useEffect, useRef } from "react";
import { PERSONAS } from "../data/personas";
import type { DictationStatus, PersonalityMode, RoastFocus } from "../types/chat";
import { AudioWaveform } from "./AudioWaveform";
import { ModeSelector } from "./ModeSelector";

const ROAST_FOCUS_OPTIONS: Array<{ id: RoastFocus; label: string }> = [
  { id: "general", label: "General" },
  { id: "gym", label: "Gym & Diet" },
  { id: "study", label: "Study" },
  { id: "work", label: "Work & Code" },
  { id: "scrolling", label: "Doomscrolling" },
];

interface ChatComposerProps {
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  onStop: () => void;
  isStreaming: boolean;
  activeMode: PersonalityMode;
  onSelectMode: (mode: PersonalityMode) => void;
  activeFocus: RoastFocus;
  onSelectFocus: (focus: RoastFocus) => void;
  showModeBar: boolean;
  dictationStatus: DictationStatus;
  dictationError: string | null;
  dictationWaveform: number[];
  onToggleDictation: () => void;
  onDismissDictationError: () => void;
  isLiveVoiceActive: boolean;
  onToggleLiveVoice: () => void;
}

export function ChatComposer({
  value,
  onChange,
  onSubmit,
  onStop,
  isStreaming,
  activeMode,
  onSelectMode,
  activeFocus,
  onSelectFocus,
  showModeBar,
  dictationStatus,
  dictationError,
  dictationWaveform,
  onToggleDictation,
  onDismissDictationError,
  isLiveVoiceActive,
  onToggleLiveVoice,
}: ChatComposerProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const persona = PERSONAS[activeMode];

  const isDictating =
    dictationStatus === "connecting" || dictationStatus === "listening";

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }, [value]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      if (!isStreaming && value.trim().length > 0) {
        onSubmit();
      }
    }
  };

  const canSend = value.trim().length > 0 && !isStreaming;

  return (
    <div className="shrink-0 border-t border-[#2E2A26] bg-[#121110]/95 backdrop-blur-sm">
      <div className="mx-auto max-w-[780px] px-4 pt-3 pb-4 sm:px-6">
        {showModeBar && (
          <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
            <ModeSelector
              activeMode={activeMode}
              onSelectMode={onSelectMode}
              disabled={isStreaming}
              compact
            />
            <span className="hidden text-xs text-[#7B736A] sm:inline truncate">
              {persona.tagline}
            </span>
          </div>
        )}

        <div className="mb-2 flex items-center gap-1.5 overflow-x-auto pb-0.5">
          <span className="shrink-0 text-[11px] font-medium text-[#7B736A]">
            Focus:
          </span>
          {ROAST_FOCUS_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              disabled={isStreaming}
              onClick={() => onSelectFocus(opt.id)}
              className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-colors whitespace-nowrap ${
                activeFocus === opt.id
                  ? "border-[#E59A2E]/60 bg-[#E59A2E]/15 text-[#F2AE44]"
                  : "border-[#2E2A26] bg-[#181614] text-[#A39B91] hover:border-[#3D3833] hover:text-[#F4F1EC]"
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        {/* Clear Microphone Permission / Dictation Error Banner */}
        {dictationError && (
          <div
            role="alert"
            className="mb-2.5 flex items-start justify-between gap-3 rounded-xl border border-[#E05252]/40 bg-[#E05252]/10 px-3.5 py-2.5 text-xs text-[#F4C4C4]"
          >
            <div className="flex items-start gap-2">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#E05252]" />
              <p className="leading-relaxed">{dictationError}</p>
            </div>
            <button
              type="button"
              onClick={onDismissDictationError}
              aria-label="Dismiss microphone error"
              className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[#F4C4C4] hover:bg-[#24211E] hover:text-[#F4F1EC]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Active Dictation Live Listening Strip */}
        {isDictating && (
          <div className="mb-2 flex items-center justify-between gap-3 rounded-lg border border-[#E59A2E]/35 bg-[#181614] px-3 py-2 text-xs">
            <div className="flex items-center gap-2.5 text-[#F2AE44]">
              {dictationStatus === "connecting" ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>Connecting microphone...</span>
                </>
              ) : (
                <>
                  <span className="font-medium">Listening</span>
                  <span aria-hidden="true" className="text-[#7B736A]">
                    ·
                  </span>
                  <span className="text-[#A39B91]">
                    Speak now, then edit or send
                  </span>
                </>
              )}
            </div>
            <AudioWaveform
              levels={dictationWaveform}
              active={dictationStatus === "listening"}
              tone="amber"
              compact
              label="Microphone dictation input level"
            />
          </div>
        )}

        <div className="flex items-end gap-2">
          {/* Main Input Box with Embedded Microphone Button */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (canSend) {
                onSubmit();
              }
            }}
            className="flex flex-1 items-end gap-1.5 rounded-xl border border-[#2E2A26] bg-[#181614] p-2 transition-colors duration-150 focus-within:border-[#E59A2E]/70"
          >
            <label htmlFor="excuse-input" className="sr-only">
              Message Savage AI Friend
            </label>

            {/* Microphone Dictation Button Inside Chat Input */}
            <button
              type="button"
              onClick={onToggleDictation}
              disabled={isStreaming}
              aria-label={
                isDictating
                  ? "Stop voice dictation"
                  : "Speak message into input"
              }
              aria-pressed={isDictating}
              title={isDictating ? "Stop dictation" : "Dictate with microphone"}
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E59A2E] disabled:cursor-not-allowed disabled:opacity-45 ${
                isDictating
                  ? "bg-[#E59A2E]/18 text-[#F2AE44] hover:bg-[#E59A2E]/25"
                  : "text-[#A39B91] hover:bg-[#24211E] hover:text-[#F4F1EC]"
              }`}
            >
              {dictationStatus === "connecting" ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : isDictating ? (
                <MicOff className="h-4 w-4" />
              ) : (
                <Mic className="h-4 w-4" />
              )}
            </button>

            <textarea
              id="excuse-input"
              ref={textareaRef}
              rows={1}
              value={value}
              onChange={(e) => onChange(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={
                isDictating
                  ? "Listening to your excuse..."
                  : persona.composerPlaceholder
              }
              className="max-h-[160px] min-h-[40px] flex-1 resize-none bg-transparent px-1.5 py-2 text-[15px] leading-relaxed text-[#F4F1EC] placeholder:text-[#7B736A] focus:outline-none"
            />

            {isStreaming ? (
              <button
                type="button"
                onClick={onStop}
                className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-lg border border-[#3D3833] bg-[#24211E] px-3.5 py-2 text-xs font-semibold text-[#F4F1EC] transition-colors duration-150 hover:border-[#E59A2E]/60 hover:bg-[#2E2A26] whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E59A2E]"
              >
                <Square className="h-3.5 w-3.5 fill-current text-[#E59A2E]" />
                <span>Stop</span>
              </button>
            ) : (
              <button
                type="submit"
                disabled={!canSend}
                className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-lg bg-[#E59A2E] px-4 py-2 text-xs font-semibold text-[#121110] transition-colors duration-150 hover:bg-[#F2AE44] disabled:cursor-not-allowed disabled:bg-[#24211E] disabled:text-[#7B736A] whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E59A2E] focus-visible:ring-offset-2 focus-visible:ring-offset-[#181614]"
              >
                <span>Send</span>
                <ArrowUp className="h-4 w-4" />
              </button>
            )}
          </form>

          {/* Separate Live Voice Conversation Button */}
          <button
            type="button"
            onClick={onToggleLiveVoice}
            aria-pressed={isLiveVoiceActive}
            aria-label={
              isLiveVoiceActive
                ? "End live voice conversation"
                : "Start live voice conversation"
            }
            className={`inline-flex min-h-[56px] shrink-0 items-center gap-2 rounded-xl border px-3.5 sm:px-4 text-xs font-semibold transition-colors duration-150 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E59A2E] ${
              isLiveVoiceActive
                ? "border-[#E59A2E]/70 bg-[#E59A2E]/15 text-[#F2AE44] hover:bg-[#E59A2E]/22"
                : "border-[#2E2A26] bg-[#181614] text-[#F4F1EC] hover:border-[#E59A2E]/60 hover:bg-[#1D1A18]"
            }`}
          >
            <AudioLines
              className={`h-4 w-4 shrink-0 ${
                isLiveVoiceActive ? "text-[#F2AE44]" : "text-[#E59A2E]"
              }`}
            />
            <span className="hidden sm:inline">
              {isLiveVoiceActive ? "Live on" : "Live voice"}
            </span>
          </button>
        </div>

        <div className="mt-2 flex items-center justify-between text-[11px] text-[#7B736A]">
          <span>Press Enter to send · Mic to dictate · Live voice to talk hands-free</span>
          <span className="hidden sm:inline">Playful roasts only, never abusive</span>
        </div>
      </div>
    </div>
  );
}
