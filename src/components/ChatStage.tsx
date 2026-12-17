import {
  AlertCircle,
  ArrowDown,
  Bookmark,
  Check,
  CheckCheck,
  Copy,
  Flame,
  Image as ImageIcon,
  RotateCcw,
  Share2,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { PERSONAS } from "../data/personas";
import type { ChatMessage, PersonalityMode, RoastIntensity } from "../types/chat";
import { shareOrDownloadRoastCard } from "../utils/roastCard";
import { formatTime } from "../utils/storage";
import { MessageContent } from "./MessageContent";
import { ModeSelector } from "./ModeSelector";
import { PersonaAvatar } from "./PersonaAvatar";

interface ChatStageProps {
  messages: ChatMessage[];
  activeMode: PersonalityMode;
  roastIntensity?: RoastIntensity;
  isStreaming: boolean;
  savedMessageIds: Set<string>;
  onSelectMode: (mode: PersonalityMode) => void;
  onSelectStarter: (prompt: string) => void;
  onToggleBookmark: (message: ChatMessage) => void;
  onRetryMessage: (messageId: string) => void;
  onMarkDone?: () => void;
  onMarkFlaked?: () => void;
}

export function ChatStage({
  messages,
  activeMode,
  roastIntensity = "standard",
  isStreaming,
  savedMessageIds,
  onSelectMode,
  onSelectStarter,
  onToggleBookmark,
  onRetryMessage,
  onMarkDone,
  onMarkFlaked,
}: ChatStageProps) {
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [checkedInId, setCheckedInId] = useState<string | null>(null);
  const [isNearBottom, setIsNearBottom] = useState(true);

  const persona = PERSONAS[activeMode];

  const handleScroll = () => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    setIsNearBottom(distanceFromBottom < 120);
  };

  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    if (isNearBottom) {
      el.scrollTop = el.scrollHeight;
    }
  }, [messages, isNearBottom]);

  const scrollToBottom = () => {
    const el = scrollContainerRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
    setIsNearBottom(true);
  };

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => {
        setCopiedId((prev) => (prev === id ? null : prev));
      }, 1800);
    } catch {
      // Clipboard may be unavailable in restricted contexts
    }
  };

  if (messages.length === 0) {
    return (
      <div
        ref={scrollContainerRef}
        className="flex-1 overflow-y-auto px-4 py-8 sm:px-6 sm:py-12"
      >
        <div className="mx-auto flex max-w-[740px] flex-col items-start">
          {/* Active Persona Identity */}
          <div className="flex items-center gap-4">
            <PersonaAvatar mode={activeMode} size="lg" />
            <div>
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <span className="font-semibold text-[#F4F1EC]">{persona.name}</span>
                <span aria-hidden="true" className="text-[#7B736A]">
                  ·
                </span>
                <span className="text-[#A39B91]">{persona.tagline}</span>
              </div>
              <p className="mt-1 max-w-lg text-xs leading-relaxed text-[#7B736A]">
                {persona.description}
              </p>
            </div>
          </div>

          {/* Balanced Display Headline */}
          <h1 className="mt-7 font-display text-3xl font-bold tracking-tight text-[#F4F1EC] sm:text-4xl [text-wrap:balance]">
            {persona.welcomeHeadline}
          </h1>
          <p className="mt-3 max-w-xl text-[15px] leading-relaxed text-[#A39B91]">
            {persona.welcomeSubtitle}
          </p>

          {/* Personality Mode Selector */}
          <div className="mt-6">
            <ModeSelector
              activeMode={activeMode}
              onSelectMode={onSelectMode}
              disabled={isStreaming}
            />
          </div>

          {/* Quick Excuse Starters */}
          <div className="mt-9 w-full">
            <div className="mb-3 flex items-center justify-between text-xs text-[#7B736A]">
              <span>Quick excuse starters</span>
              <span>Click any excuse to test a roast</span>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {persona.starters.map((starter) => (
                <button
                  key={starter.label}
                  type="button"
                  disabled={isStreaming}
                  onClick={() => onSelectStarter(starter.prompt)}
                  className="group flex flex-col items-start rounded-xl border border-[#2E2A26] bg-[#181614] p-4 text-left transition-colors duration-150 hover:border-[#443E38] hover:bg-[#1D1A18] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E59A2E] disabled:opacity-50"
                >
                  <span className="text-xs font-medium text-[#E59A2E]">
                    {starter.label}
                  </span>
                  <span className="mt-1.5 text-sm leading-relaxed text-[#E2DDD5] group-hover:text-[#F4F1EC]">
                    “{starter.prompt}”
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="relative flex-1 overflow-hidden">
      <div
        ref={scrollContainerRef}
        onScroll={handleScroll}
        className="h-full overflow-y-auto px-4 py-6 sm:px-6 sm:py-8"
      >
        <div className="mx-auto max-w-[780px] space-y-7 pb-6">
          {messages.map((message) => {
            if (message.role === "user") {
              return (
                <div key={message.id} className="flex flex-col items-end">
                  <div className="mb-1.5 flex items-center gap-1.5 text-xs text-[#7B736A]">
                    <span>You</span>
                    {message.source === "voice" && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>Voice</span>
                      </>
                    )}
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums-mono">
                      {formatTime(message.createdAt)}
                    </span>
                  </div>
                  <div className="max-w-[85%] rounded-2xl border border-[#2E2A26] bg-[#24211E] px-4 py-3 text-[15px] leading-[1.6] text-[#F4F1EC] sm:max-w-[75%]">
                    <p className="whitespace-pre-wrap break-words">
                      {message.content}
                    </p>
                  </div>
                </div>
              );
            }

            const msgPersona = PERSONAS[message.mode];
            const isSaved = savedMessageIds.has(message.id);
            const isCopied = copiedId === message.id;

            return (
              <article
                key={message.id}
                className="flex items-start gap-3.5 sm:gap-4"
              >
                <PersonaAvatar mode={message.mode} size="sm" className="mt-0.5" />
                <div className="min-w-0 flex-1">
                  {/* Unboxed Metadata Row */}
                  <div className="mb-1.5 flex items-center gap-2 text-xs">
                    <span className="font-semibold text-[#F4F1EC]">
                      {msgPersona.name}
                    </span>
                    {message.source === "voice" && (
                      <>
                        <span aria-hidden="true" className="text-[#7B736A]">
                          ·
                        </span>
                        <span className="text-[#A39B91]">Voice</span>
                      </>
                    )}
                    <span aria-hidden="true" className="text-[#7B736A]">
                      ·
                    </span>
                    <span className="tabular-nums-mono text-[#7B736A]">
                      {formatTime(message.createdAt)}
                    </span>
                    {message.isStreaming && (
                      <>
                        <span aria-hidden="true" className="text-[#7B736A]">
                          ·
                        </span>
                        <span className="text-[#E59A2E]">
                          {message.content.length === 0 ? "Typing" : "Writing"}
                        </span>
                      </>
                    )}
                  </div>

                  {/* Body / Streaming / Error */}
                  {message.error ? (
                    <div className="rounded-xl border border-[#E05252]/40 bg-[#E05252]/10 p-4 text-sm text-[#F4C4C4]">
                      <div className="flex items-start gap-2.5">
                        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#E05252]" />
                        <div className="flex-1">
                          <p className="leading-relaxed">{message.error}</p>
                          <button
                            type="button"
                            disabled={isStreaming}
                            onClick={() => onRetryMessage(message.id)}
                            className="mt-3 inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[#E05252]/50 bg-[#181614] px-3 py-1.5 text-xs font-medium text-[#F4F1EC] transition-colors hover:bg-[#24211E] whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E59A2E] disabled:opacity-50"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            <span>Retry</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  ) : message.content.length === 0 && message.isStreaming ? (
                    <div
                      role="status"
                      aria-label={`${msgPersona.name} is typing`}
                      className="flex items-center gap-2.5 py-1.5 text-sm text-[#A39B91]"
                    >
                      <span className="inline-flex items-center gap-1" aria-hidden="true">
                        <span className="h-1.5 w-1.5 rounded-full bg-[#E59A2E] animate-bounce [animation-delay:-0.24s]" />
                        <span className="h-1.5 w-1.5 rounded-full bg-[#E59A2E] animate-bounce [animation-delay:-0.12s]" />
                        <span className="h-1.5 w-1.5 rounded-full bg-[#E59A2E] animate-bounce" />
                      </span>
                      <span>Typing a comeback...</span>
                    </div>
                  ) : (
                    <MessageContent
                      content={message.content}
                      isStreaming={message.isStreaming}
                    />
                  )}

                  {/* Message Actions */}
                  {!message.isStreaming && !message.error && message.content.length > 0 && (
                    <div className="mt-3 flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onToggleBookmark(message)}
                        className={`inline-flex min-h-[32px] items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors duration-150 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E59A2E] ${
                          isSaved
                            ? "bg-[#E59A2E]/15 text-[#F2AE44]"
                            : "text-[#A39B91] hover:bg-[#1D1A18] hover:text-[#F4F1EC]"
                        }`}
                      >
                        <Bookmark
                          className="h-3.5 w-3.5"
                          fill={isSaved ? "currentColor" : "none"}
                        />
                        <span>{isSaved ? "Saved" : "Save roast"}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleCopy(message.id, message.content)}
                        className="inline-flex min-h-[32px] items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium text-[#A39B91] transition-colors duration-150 hover:bg-[#1D1A18] hover:text-[#F4F1EC] whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E59A2E]"
                      >
                        {isCopied ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-[#E59A2E]" />
                            <span className="text-[#F2AE44]">Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" />
                            <span>Copy</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          const shareText = `${message.content}\n\n— Savage AI Friend`;
                          if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
                            void navigator.share({ title: "Savage AI Friend Roast", text: shareText }).catch(() => {});
                          } else {
                            void handleCopy(message.id, shareText);
                          }
                        }}
                        className="inline-flex min-h-[32px] items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium text-[#A39B91] transition-colors duration-150 hover:bg-[#1D1A18] hover:text-[#F4F1EC] whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E59A2E]"
                      >
                        <Share2 className="h-3.5 w-3.5" />
                        <span>Share</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          const idx = messages.findIndex((m) => m.id === message.id);
                          let excusePrompt = "";
                          for (let i = idx - 1; i >= 0; i--) {
                            if (messages[i].role === "user") {
                              excusePrompt = messages[i].content;
                              break;
                            }
                          }
                          void shareOrDownloadRoastCard({
                            mode: message.mode,
                            roastContent: message.content,
                            excusePrompt,
                            intensity: roastIntensity,
                          }).catch(() => {});
                        }}
                        className="inline-flex min-h-[32px] items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium text-[#A39B91] transition-colors duration-150 hover:bg-[#1D1A18] hover:text-[#F4F1EC] whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E59A2E]"
                      >
                        <ImageIcon className="h-3.5 w-3.5" />
                        <span>Card</span>
                      </button>

                      {onMarkDone && message.id === messages[messages.length - 1]?.id && (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setCheckedInId(message.id);
                              onMarkDone();
                            }}
                            className={`inline-flex min-h-[32px] items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E59A2E] ${
                              checkedInId === message.id
                                ? "bg-emerald-500/15 text-emerald-300"
                                : "text-[#A39B91] hover:bg-[#1D1A18] hover:text-emerald-300"
                            }`}
                          >
                            <CheckCheck className="h-3.5 w-3.5" />
                            <span>{checkedInId === message.id ? "Done!" : "Did it"}</span>
                          </button>
                          {onMarkFlaked && checkedInId !== message.id && (
                            <button
                              type="button"
                              disabled={isStreaming}
                              onClick={onMarkFlaked}
                              className="inline-flex min-h-[32px] items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium text-[#A39B91] transition-colors hover:bg-[#1D1A18] hover:text-[#E59A2E] disabled:opacity-40 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E59A2E]"
                            >
                              <Flame className="h-3.5 w-3.5" />
                              <span>Flaked</span>
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </div>

      {/* Scroll to Latest Button */}
      {!isNearBottom && (
        <button
          type="button"
          onClick={scrollToBottom}
          aria-label="Scroll to latest message"
          className="absolute bottom-4 left-1/2 -translate-x-1/2 inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#3D3833] bg-[#181614]/95 px-3 py-1.5 text-xs font-medium text-[#F4F1EC] shadow-md backdrop-blur-sm transition-colors hover:border-[#E59A2E]/60 hover:bg-[#24211E] whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E59A2E]"
        >
          <ArrowDown className="h-3.5 w-3.5 text-[#E59A2E]" />
          <span>Latest reply</span>
        </button>
      )}
    </div>
  );
}
