import { Bookmark, Flame, MessageSquare, Plus, Settings, Trash2, X } from "lucide-react";
import { PERSONAS } from "../data/personas";
import type { AppView, ChatThread } from "../types/chat";
import { formatRelativeDate } from "../utils/storage";

interface SidebarProps {
  threads: ChatThread[];
  activeThreadId: string;
  activeView: AppView;
  savedCount: number;
  isMobileOpen: boolean;
  onCloseMobile: () => void;
  onSelectThread: (threadId: string) => void;
  onNewChat: () => void;
  onDeleteThread: (threadId: string) => void;
  onSelectView: (view: AppView) => void;
  isDesktop?: boolean;
  hasApiKey?: boolean;
  streakCount?: number;
  onOpenSettings?: () => void;
}

export function Sidebar({
  threads,
  activeThreadId,
  activeView,
  savedCount,
  isMobileOpen,
  onCloseMobile,
  onSelectThread,
  onNewChat,
  onDeleteThread,
  onSelectView,
  isDesktop,
  hasApiKey,
  streakCount = 0,
  onOpenSettings,
}: SidebarProps) {
  const sortedThreads = [...threads].sort((a, b) => b.updatedAt - a.updatedAt);

  const sidebarBody = (
    <div className="flex h-full w-[264px] flex-col bg-[#181614] border-r border-[#2E2A26]">
      {/* Brand Header */}
      <div className="flex h-14 shrink-0 items-center justify-between px-4 border-b border-[#2E2A26]">
        <button
          type="button"
          onClick={() => {
            onSelectView("chat");
            onCloseMobile();
          }}
          className="font-display text-lg font-bold tracking-tight text-[#F4F1EC] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E59A2E] rounded"
        >
          Savage AI Friend
        </button>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close sidebar"
          className="flex h-9 w-9 items-center justify-center rounded-lg text-[#A39B91] hover:bg-[#24211E] hover:text-[#F4F1EC] lg:hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E59A2E]"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Primary Action & Views */}
      <div className="p-3 space-y-2 border-b border-[#2E2A26]">
        <button
          type="button"
          onClick={() => {
            onNewChat();
            onCloseMobile();
          }}
          className="flex w-full min-h-[40px] items-center justify-center gap-2 rounded-lg border border-[#3D3833] bg-[#24211E] px-4 py-2 text-sm font-medium text-[#F4F1EC] transition-colors duration-150 hover:border-[#E59A2E]/60 hover:bg-[#2C2824] whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E59A2E]"
        >
          <Plus className="h-4 w-4 text-[#E59A2E]" />
          <span>New chat</span>
        </button>

        <nav aria-label="Workspace views" className="space-y-1 pt-1">
          <button
            type="button"
            onClick={() => {
              onSelectView("chat");
              onCloseMobile();
            }}
            className={`flex w-full min-h-[38px] items-center justify-between rounded-lg px-3 py-2 text-sm font-medium transition-colors duration-150 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E59A2E] ${
              activeView === "chat"
                ? "bg-[#E59A2E]/12 text-[#F2AE44]"
                : "text-[#A39B91] hover:bg-[#24211E] hover:text-[#F4F1EC]"
            }`}
          >
            <span className="flex items-center gap-2.5">
              <MessageSquare className="h-4 w-4 shrink-0" />
              <span>Chat</span>
            </span>
            <span className="tabular-nums-mono text-xs text-[#7B736A]">
              {threads.filter((t) => t.messages.length > 0).length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              onSelectView("saved");
              onCloseMobile();
            }}
            className={`flex w-full min-h-[38px] items-center justify-between rounded-lg px-3 py-2 text-sm font-medium transition-colors duration-150 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E59A2E] ${
              activeView === "saved"
                ? "bg-[#E59A2E]/12 text-[#F2AE44]"
                : "text-[#A39B91] hover:bg-[#24211E] hover:text-[#F4F1EC]"
            }`}
          >
            <span className="flex items-center gap-2.5">
              <Bookmark className="h-4 w-4 shrink-0" />
              <span>Saved roasts</span>
            </span>
            <span className="tabular-nums-mono text-xs text-[#7B736A]">
              {savedCount}
            </span>
          </button>
        </nav>
      </div>

      {/* Chat History List */}
      <div className="flex-1 overflow-y-auto px-3 py-4">
        <div className="px-2 pb-2 text-xs font-medium text-[#7B736A]">
          Recent chats
        </div>

        <ul className="space-y-1">
          {sortedThreads.map((thread) => {
            const isSelected = activeView === "chat" && thread.id === activeThreadId;
            const personaName = PERSONAS[thread.mode].shortName;

            return (
              <li key={thread.id} className="group relative">
                <button
                  type="button"
                  onClick={() => {
                    onSelectThread(thread.id);
                    onSelectView("chat");
                    onCloseMobile();
                  }}
                  className={`flex w-full flex-col items-start rounded-lg px-2.5 py-2 pr-9 text-left transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E59A2E] ${
                    isSelected
                      ? "bg-[#24211E] text-[#F4F1EC]"
                      : "text-[#D4CFC7] hover:bg-[#1E1B18] hover:text-[#F4F1EC]"
                  }`}
                >
                  <span className="w-full truncate text-sm font-medium">
                    {thread.title}
                  </span>
                  <span className="mt-0.5 flex items-center gap-1.5 text-xs text-[#7B736A]">
                    <span className="truncate">{personaName}</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums-mono shrink-0">
                      {formatRelativeDate(thread.updatedAt)}
                    </span>
                  </span>
                </button>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onDeleteThread(thread.id);
                  }}
                  aria-label={`Delete chat ${thread.title}`}
                  title="Delete chat"
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 flex h-7 w-7 items-center justify-center rounded-md text-[#7B736A] opacity-0 transition-opacity duration-150 hover:bg-[#2E2A26] hover:text-[#E05252] group-hover:opacity-100 group-focus-within:opacity-100 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E59A2E]"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </li>
            );
          })}
        </ul>
      </div>

      {/* Subtle Local Storage Caption & Desktop Settings */}
      <div className="shrink-0 border-t border-[#2E2A26] px-4 py-3 space-y-2">
        {streakCount > 0 && (
          <div className="flex items-center gap-2 rounded-lg bg-[#E59A2E]/10 px-3 py-1.5 text-xs font-medium text-[#F2AE44]">
            <Flame className="h-3.5 w-3.5 shrink-0" />
            <span>
              {streakCount}-day action {streakCount === 1 ? "streak" : "streak"}
            </span>
          </div>
        )}
        {isDesktop && onOpenSettings && (
          <button
            type="button"
            onClick={() => {
              onOpenSettings();
              onCloseMobile();
            }}
            className="flex w-full items-center justify-between rounded-lg border border-[#2E2A26] bg-[#1E1B18] px-3 py-2 text-xs font-medium text-[#D4CFC7] transition-colors hover:border-[#E59A2E]/60 hover:text-[#F4F1EC] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E59A2E]"
          >
            <span className="flex items-center gap-2">
              <Settings className="h-3.5 w-3.5 text-[#E59A2E]" />
              <span>Settings &amp; API Key</span>
            </span>
            {hasApiKey === false && (
              <span className="h-2 w-2 rounded-full bg-[#E59A2E]" title="API key required" />
            )}
          </button>
        )}
        <div className="text-xs text-[#7B736A]">
          {isDesktop ? "History saved locally on this device" : "History saved locally in your browser"}
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Static Sidebar */}
      <aside className="hidden lg:block shrink-0 h-full">{sidebarBody}</aside>

      {/* Mobile Slide-Over Sidebar */}
      {isMobileOpen && (
        <div
          className="fixed inset-0 z-40 flex lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Navigation sidebar"
        >
          <div
            className="fixed inset-0 bg-black/65 backdrop-blur-[2px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-10 h-full">{sidebarBody}</div>
        </div>
      )}
    </>
  );
}
