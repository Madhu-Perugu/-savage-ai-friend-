import {
  AlertCircle,
  Loader2,
  Mic,
  MicOff,
  PhoneOff,
  RotateCcw,
  Square,
  X,
} from "lucide-react";
import { PERSONAS } from "../data/personas";
import type { LiveVoiceStatus, PersonalityMode } from "../types/chat";
import { AudioWaveform } from "./AudioWaveform";
import { PersonaAvatar } from "./PersonaAvatar";

interface LiveVoicePanelProps {
  status: LiveVoiceStatus;
  mode: PersonalityMode;
  isMuted: boolean;
  error: string | null;
  liveUserTranscript: string;
  liveAssistantTranscript: string;
  waveformLevels: number[];
  onInterrupt: () => void;
  onToggleMute: () => void;
  onEndSession: () => void;
  onRetry: () => void;
  onDismissError: () => void;
}

const STATUS_META: Record<
  Exclude<LiveVoiceStatus, "idle">,
  { label: string; hint: string }
> = {
  connecting: {
    label: "Connecting",
    hint: "Opening live audio channel...",
  },
  listening: {
    label: "Listening",
    hint: "Speak naturally—no need to press send.",
  },
  thinking: {
    label: "Thinking",
    hint: "Formulating a comeback...",
  },
  speaking: {
    label: "Speaking",
    hint: "Jump in anytime or click Stop speaking to interrupt.",
  },
  error: {
    label: "Connection issue",
    hint: "Microphone or live connection interrupted.",
  },
};

export function LiveVoicePanel({
  status,
  mode,
  isMuted,
  error,
  liveUserTranscript,
  liveAssistantTranscript,
  waveformLevels,
  onInterrupt,
  onToggleMute,
  onEndSession,
  onRetry,
  onDismissError,
}: LiveVoicePanelProps) {
  if (status === "idle" && !error) {
    return null;
  }

  const persona = PERSONAS[mode];
  const displayStatus = status === "idle" ? "error" : status;
  const statusInfo = STATUS_META[displayStatus];
  const isSpeaking = status === "speaking";
  const isConnecting = status === "connecting";
  const isError = status === "error" || Boolean(error);

  return (
    <section
      aria-label="Live voice conversation"
      className="shrink-0 border-b border-[#2E2A26] bg-[#181614] px-4 py-4 sm:px-6"
    >
      <div className="mx-auto max-w-[780px]">
        {isError ? (
          <div className="flex flex-col gap-3 rounded-xl border border-[#E05252]/40 bg-[#E05252]/10 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#E05252]" />
              <div className="text-sm text-[#F4C4C4]">
                <p className="font-medium text-[#F4F1EC]">
                  Live voice couldn’t start
                </p>
                <p className="mt-0.5 leading-relaxed">{error}</p>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={onRetry}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#E05252]/50 bg-[#181614] px-3.5 py-1.5 text-xs font-semibold text-[#F4F1EC] transition-colors hover:bg-[#24211E] whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E59A2E]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Try again</span>
              </button>
              <button
                type="button"
                onClick={onDismissError}
                aria-label="Dismiss live voice error"
                className="flex h-9 w-9 items-center justify-center rounded-lg text-[#D4CFC7] hover:bg-[#24211E] hover:text-[#F4F1EC] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E59A2E]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-3.5">
            {/* Top Status & Waveform Row */}
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex min-w-0 items-center gap-3.5">
                <PersonaAvatar mode={mode} size="md" />
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-sm">
                    <span className="font-semibold text-[#F4F1EC]">
                      {persona.name}
                    </span>
                    <span aria-hidden="true" className="text-[#7B736A]">
                      ·
                    </span>
                    <span className="text-xs text-[#A39B91]">
                      Voice: {persona.voiceName}
                    </span>
                    <span aria-hidden="true" className="text-[#7B736A]">
                      ·
                    </span>
                    <span
                      className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
                        isSpeaking || status === "listening"
                          ? "text-[#F2AE44]"
                          : "text-[#D4CFC7]"
                      }`}
                    >
                      {isConnecting && (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      )}
                      {statusInfo.label}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-[#7B736A]">
                    {isMuted ? "Microphone muted" : statusInfo.hint}
                  </p>
                </div>
              </div>

              {/* Real AnalyserNode Audio Waveform */}
              <div className="flex items-center justify-between gap-4 sm:justify-end">
                <AudioWaveform
                  levels={waveformLevels}
                  active={!isConnecting && !isMuted}
                  tone={isSpeaking ? "amber" : "bone"}
                  label={
                    isSpeaking
                      ? "AI voice output waveform"
                      : "Microphone listening waveform"
                  }
                />
              </div>
            </div>

            {/* Live Transcript Preview */}
            {(liveUserTranscript || liveAssistantTranscript) && (
              <div className="space-y-1.5 border-t border-[#2E2A26] pt-3 text-sm">
                {liveUserTranscript && (
                  <p className="text-[#A39B91]">
                    <span className="font-medium text-[#D4CFC7]">You: </span>
                    {liveUserTranscript}
                  </p>
                )}
                {liveAssistantTranscript && (
                  <p className="text-[#F4F1EC]">
                    <span className="font-medium text-[#E59A2E]">
                      {persona.name}:{" "}
                    </span>
                    {liveAssistantTranscript}
                  </p>
                )}
              </div>
            )}

            {/* Action Controls */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#2E2A26] pt-3">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={onToggleMute}
                  disabled={isConnecting}
                  className={`inline-flex min-h-[40px] items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-medium transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E59A2E] disabled:opacity-50 ${
                    isMuted
                      ? "border-[#E59A2E]/60 bg-[#E59A2E]/15 text-[#F2AE44]"
                      : "border-[#2E2A26] bg-[#24211E] text-[#F4F1EC] hover:border-[#443E38] hover:bg-[#2C2824]"
                  }`}
                >
                  {isMuted ? (
                    <>
                      <MicOff className="h-4 w-4" />
                      <span>Unmute mic</span>
                    </>
                  ) : (
                    <>
                      <Mic className="h-4 w-4 text-[#E59A2E]" />
                      <span>Mute mic</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={onInterrupt}
                  disabled={!isSpeaking}
                  className={`inline-flex min-h-[40px] items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-semibold transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E59A2E] ${
                    isSpeaking
                      ? "border-[#E59A2E] bg-[#E59A2E] text-[#121110] hover:bg-[#F2AE44]"
                      : "border-[#2E2A26] bg-[#1D1A18] text-[#7B736A] cursor-not-allowed"
                  }`}
                >
                  <Square className="h-3.5 w-3.5 fill-current" />
                  <span>Stop speaking</span>
                </button>
              </div>

              <button
                type="button"
                onClick={onEndSession}
                className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-[#E05252]/45 bg-[#E05252]/12 px-4 py-2 text-xs font-semibold text-[#F4B8B8] transition-colors duration-150 hover:bg-[#E05252]/22 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E59A2E]"
              >
                <PhoneOff className="h-3.5 w-3.5" />
                <span>End live conversation</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
