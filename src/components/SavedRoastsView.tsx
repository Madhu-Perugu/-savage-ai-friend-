import { Bookmark, Check, Copy, Image as ImageIcon, Search, Share2, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import { PERSONA_ORDER, PERSONAS } from "../data/personas";
import type { PersonalityMode, SavedRoast } from "../types/chat";
import { shareOrDownloadRoastCard } from "../utils/roastCard";
import { formatRelativeDate } from "../utils/storage";
import { MessageContent } from "./MessageContent";
import { PersonaAvatar } from "./PersonaAvatar";

interface SavedRoastsViewProps {
  savedRoasts: SavedRoast[];
  onRemoveRoast: (roastId: string) => void;
  onBackToChat: () => void;
}

type FilterMode = "all" | PersonalityMode;

export function SavedRoastsView({
  savedRoasts,
  onRemoveRoast,
  onBackToChat,
}: SavedRoastsViewProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [modeFilter, setModeFilter] = useState<FilterMode>("all");
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const filteredRoasts = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return [...savedRoasts]
      .sort((a, b) => b.savedAt - a.savedAt)
      .filter((item) => {
        if (modeFilter !== "all" && item.mode !== modeFilter) return false;
        if (!query) return true;
        return (
          item.roastContent.toLowerCase().includes(query) ||
          item.excusePrompt.toLowerCase().includes(query)
        );
      });
  }, [savedRoasts, searchQuery, modeFilter]);

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => {
        setCopiedId((prev) => (prev === id ? null : prev));
      }, 1800);
    } catch {
      // Ignore clipboard failures
    }
  };

  return (
    <div className="flex-1 overflow-y-auto px-4 py-7 sm:px-6 sm:py-10">
      <div className="mx-auto max-w-[820px]">
        {/* Header */}
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <div>
            <h1 className="font-display text-2xl font-bold tracking-tight text-[#F4F1EC] sm:text-3xl">
              Saved roasts
            </h1>
            <p className="mt-1 text-sm text-[#A39B91]">
              Your hall of fame comebacks and reality checks, stored locally.
            </p>
          </div>
          <span className="tabular-nums-mono text-xs text-[#7B736A]">
            {savedRoasts.length} {savedRoasts.length === 1 ? "roast" : "roasts"}
          </span>
        </div>

        {/* Empty State (zero saved roasts) */}
        {savedRoasts.length === 0 ? (
          <div className="mt-10 rounded-xl border border-[#2E2A26] bg-[#181614] p-8 text-center sm:p-12">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-[#2E2A26] bg-[#24211E] text-[#E59A2E]">
              <Bookmark className="h-5 w-5" />
            </div>
            <h2 className="mt-4 font-display text-xl font-semibold text-[#F4F1EC]">
              No saved roasts yet
            </h2>
            <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-[#A39B91]">
              When Savage AI Friend lands a comeback too good to forget, click{" "}
              <span className="text-[#F4F1EC]">Save roast</span> beneath any reply
              to bookmark it here.
            </p>
            <button
              type="button"
              onClick={onBackToChat}
              className="mt-6 inline-flex min-h-[40px] items-center justify-center rounded-lg bg-[#E59A2E] px-5 py-2 text-sm font-semibold text-[#121110] transition-colors hover:bg-[#F2AE44] whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E59A2E]"
            >
              Back to chat
            </button>
          </div>
        ) : (
          <>
            {/* Search & Mode Filter Toolbar */}
            <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="relative flex-1 max-w-md">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#7B736A]" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search saved roasts or excuses..."
                  aria-label="Search saved roasts"
                  className="h-10 w-full rounded-lg border border-[#2E2A26] bg-[#181614] pl-9 pr-3 text-sm text-[#F4F1EC] placeholder:text-[#7B736A] focus:border-[#E59A2E]/70 focus:outline-none"
                />
              </div>

              <div
                role="tablist"
                aria-label="Filter saved roasts by personality"
                className="inline-flex max-w-full items-center gap-1 overflow-x-auto rounded-lg border border-[#2E2A26] bg-[#181614] p-1"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={modeFilter === "all"}
                  onClick={() => setModeFilter("all")}
                  className={`min-h-[32px] whitespace-nowrap shrink-0 rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                    modeFilter === "all"
                      ? "bg-[#E59A2E]/15 text-[#F2AE44]"
                      : "text-[#A39B91] hover:bg-[#24211E] hover:text-[#F4F1EC]"
                  }`}
                >
                  All
                </button>
                {PERSONA_ORDER.map((modeId) => (
                  <button
                    key={modeId}
                    type="button"
                    role="tab"
                    aria-selected={modeFilter === modeId}
                    onClick={() => setModeFilter(modeId)}
                    className={`min-h-[32px] whitespace-nowrap shrink-0 rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                      modeFilter === modeId
                        ? "bg-[#E59A2E]/15 text-[#F2AE44]"
                        : "text-[#A39B91] hover:bg-[#24211E] hover:text-[#F4F1EC]"
                    }`}
                  >
                    {PERSONAS[modeId].name}
                  </button>
                ))}
              </div>
            </div>

            {/* Filtered List or No Matches */}
            {filteredRoasts.length === 0 ? (
              <div className="mt-8 rounded-xl border border-[#2E2A26] bg-[#181614] p-8 text-center">
                <p className="text-sm text-[#A39B91]">
                  No bookmarked roasts match your current filter.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery("");
                    setModeFilter("all");
                  }}
                  className="mt-4 inline-flex min-h-[36px] items-center rounded-lg border border-[#3D3833] bg-[#24211E] px-4 py-1.5 text-xs font-medium text-[#F4F1EC] hover:bg-[#2E2A26] whitespace-nowrap"
                >
                  Clear filters
                </button>
              </div>
            ) : (
              <div className="mt-6 space-y-4">
                {filteredRoasts.map((roast) => {
                  const persona = PERSONAS[roast.mode];
                  const isCopied = copiedId === roast.id;

                  return (
                    <article
                      key={roast.id}
                      className="rounded-xl border border-[#2E2A26] bg-[#181614] p-5"
                    >
                      {/* Top Row */}
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <PersonaAvatar mode={roast.mode} size="sm" />
                          <div className="flex items-center gap-1.5 text-xs truncate">
                            <span className="font-semibold text-[#F4F1EC]">
                              {persona.name}
                            </span>
                            <span aria-hidden="true" className="text-[#7B736A]">
                              ·
                            </span>
                            <span className="tabular-nums-mono text-[#7B736A]">
                              Saved {formatRelativeDate(roast.savedAt)}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleCopy(roast.id, roast.roastContent)}
                            className="inline-flex min-h-[32px] items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium text-[#A39B91] transition-colors hover:bg-[#24211E] hover:text-[#F4F1EC] whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E59A2E]"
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
                              const shareText = roast.excusePrompt
                                ? `Excuse: "${roast.excusePrompt}"\n\nRoast: ${roast.roastContent}\n\n— Savage AI Friend`
                                : `${roast.roastContent}\n\n— Savage AI Friend`;
                              if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
                                void navigator.share({ title: "Savage AI Friend Roast", text: shareText }).catch(() => {});
                              } else {
                                void handleCopy(roast.id, shareText);
                              }
                            }}
                            aria-label="Share saved roast"
                            className="inline-flex min-h-[32px] items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium text-[#A39B91] transition-colors hover:bg-[#24211E] hover:text-[#F4F1EC] whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E59A2E]"
                          >
                            <Share2 className="h-3.5 w-3.5" />
                            <span>Share</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              void shareOrDownloadRoastCard({
                                mode: roast.mode,
                                roastContent: roast.roastContent,
                                excusePrompt: roast.excusePrompt,
                              }).catch(() => {});
                            }}
                            aria-label="Share roast card image"
                            className="inline-flex min-h-[32px] items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium text-[#A39B91] transition-colors hover:bg-[#24211E] hover:text-[#F4F1EC] whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E59A2E]"
                          >
                            <ImageIcon className="h-3.5 w-3.5" />
                            <span>Card</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => onRemoveRoast(roast.id)}
                            aria-label="Remove saved roast"
                            className="inline-flex min-h-[32px] items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium text-[#A39B91] transition-colors hover:bg-[#24211E] hover:text-[#E05252] whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E59A2E]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>Remove</span>
                          </button>
                        </div>
                      </div>

                      {/* Original Excuse */}
                      {roast.excusePrompt && (
                        <div className="mt-4 rounded-lg bg-[#1D1A18] px-3.5 py-2.5">
                          <div className="text-[11px] font-medium text-[#7B736A]">
                            Your excuse
                          </div>
                          <p className="mt-1 text-sm text-[#D4CFC7]">
                            “{roast.excusePrompt}”
                          </p>
                        </div>
                      )}

                      {/* Hairline Divider & Roast Text */}
                      <div className="mt-4 border-t border-[#2E2A26] pt-4">
                        <MessageContent content={roast.roastContent} />
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
