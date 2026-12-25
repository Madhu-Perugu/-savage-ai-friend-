import { Capacitor } from "@capacitor/core";
import { Menu, Trash2 } from "lucide-react";
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ChatComposer } from "./components/ChatComposer";
import { ChatStage } from "./components/ChatStage";
import { LiveVoicePanel } from "./components/LiveVoicePanel";
import { Sidebar } from "./components/Sidebar";
import { PERSONAS } from "./data/personas";
import { useLiveVoice } from "./hooks/useLiveVoice";
import { useVoiceDictation } from "./hooks/useVoiceDictation";
import type {
  AppView,
  ChatMessage,
  ChatThread,
  PersonalityMode,
  RoastFocus,
  RoastIntensity,
  SavedRoast,
} from "./types/chat";
import type { DesktopApiKeyStatus, DesktopUpdateStatus } from "./types/electron";
import {
  clearBackendUrl,
  getApiUrl,
  getRuntimeBackendUrl,
  hasHostedBackend,
  saveBackendUrl,
} from "./utils/api";
import {
  applyReminderSchedule,
  loadReminderSettings,
  type ReminderSettings,
} from "./utils/reminders";
import {
  type AccountabilityStreak,
  createEmptyThread,
  createId,
  deriveThreadTitle,
  isValidMode,
  loadActiveMode,
  loadActiveThreadId,
  loadRoastFocus,
  loadRoastIntensity,
  loadSavedRoasts,
  loadStreak,
  loadThreads,
  recordStreakCheckIn,
  sanitizeSavedRoasts,
  sanitizeThreads,
  saveActiveMode,
  saveActiveThreadId,
  saveRoastFocus,
  saveRoastIntensity,
  saveSavedRoasts,
  saveThreads,
} from "./utils/storage";

const SavedRoastsView = lazy(() =>
  import("./components/SavedRoastsView").then((m) => ({
    default: m.SavedRoastsView,
  }))
);
const SettingsModal = lazy(() =>
  import("./components/SettingsModal").then((m) => ({
    default: m.SettingsModal,
  }))
);

const MAX_CLIENT_CONTEXT_MESSAGES = 10;

export default function App() {
  const [initialSnapshot] = useState(() => {
    const mode = loadActiveMode();
    const loadedThreads = loadThreads(mode);
    const loadedActiveId = loadActiveThreadId(loadedThreads);
    return { mode, loadedThreads, loadedActiveId };
  });

  const [activeMode, setActiveMode] = useState<PersonalityMode>(
    initialSnapshot.mode
  );
  const [threads, setThreads] = useState<ChatThread[]>(
    initialSnapshot.loadedThreads
  );
  const [activeThreadId, setActiveThreadId] = useState<string>(
    initialSnapshot.loadedActiveId
  );
  const [savedRoasts, setSavedRoasts] = useState<SavedRoast[]>(() =>
    loadSavedRoasts()
  );
  const [roastIntensity, setRoastIntensity] = useState<RoastIntensity>(() =>
    loadRoastIntensity()
  );
  const [roastFocus, setRoastFocus] = useState<RoastFocus>(() =>
    loadRoastFocus()
  );
  const [streak, setStreak] = useState<AccountabilityStreak>(() =>
    loadStreak()
  );
  const [activeView, setActiveView] = useState<AppView>("chat");
  const [composerValue, setComposerValue] = useState("");
  const [isStreaming, setIsStreaming] = useState(false);
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const [confirmingClear, setConfirmingClear] = useState(false);

  const isDesktop = Boolean(window.desktopAPI?.isDesktop);
  const isAndroidNative = !isDesktop && Capacitor.isNativePlatform();
  const useDirectAndroid = isAndroidNative && !hasHostedBackend();
  const showAppSettings = isDesktop || isAndroidNative;
  const [desktopReady, setDesktopReady] = useState(!isDesktop);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [appVersion, setAppVersion] = useState("");
  const [apiKeyStatus, setApiKeyStatus] = useState<DesktopApiKeyStatus | null>(null);
  const [backendUrl, setBackendUrl] = useState<string>(() => getRuntimeBackendUrl());
  const [reminderSettings, setReminderSettings] = useState<ReminderSettings>(() =>
    loadReminderSettings()
  );
  const [updateStatus, setUpdateStatus] = useState<DesktopUpdateStatus>({ state: "idle" });
  const [dismissedUpdateVersion, setDismissedUpdateVersion] = useState<string | null>(null);

  const abortControllerRef = useRef<AbortController | null>(null);

  const activeThread = useMemo(() => {
    return threads.find((t) => t.id === activeThreadId) ?? threads[0];
  }, [threads, activeThreadId]);

  const activeThreadIdRef = useRef(activeThread?.id ?? "");
  activeThreadIdRef.current = activeThread?.id ?? "";

  useEffect(() => {
    if (activeThread && activeThread.id !== activeThreadId) {
      setActiveThreadId(activeThread.id);
    }
  }, [activeThread, activeThreadId]);

  // Hydrate Android BYOK API key status on first mount (skipped when using a hosted backend)
  useEffect(() => {
    if (!useDirectAndroid) return;
    let cancelled = false;
    void import("./utils/geminiDirect").then(({ loadAndroidApiKey, maskApiKey }) => {
      if (cancelled) return;
      const key = loadAndroidApiKey();
      setApiKeyStatus({
        configured: Boolean(key),
        encryptionAvailable: true,
        maskedKey: key ? maskApiKey(key) : null,
      });
      if (!key) {
        setIsSettingsOpen(true);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [useDirectAndroid]);

  // Hydrate desktop state from userData (with one-time migration from localStorage)
  useEffect(() => {
    const api = window.desktopAPI;
    if (!api) return;

    let cancelled = false;
    void (async () => {
      try {
        const [version, keyStatus, persisted] = await Promise.all([
          api.getAppVersion(),
          api.getApiKeyStatus(),
          api.loadState(),
        ]);
        if (cancelled) return;

        setAppVersion(version);
        setApiKeyStatus(keyStatus);
        if (!keyStatus.configured) {
          setIsSettingsOpen(true);
        }

        const nextMode = isValidMode(persisted.activeMode)
          ? persisted.activeMode
          : initialSnapshot.mode;
        const hasPersistedThreads =
          Array.isArray(persisted.threads) && persisted.threads.length > 0;
        const nextThreads = hasPersistedThreads
          ? sanitizeThreads(persisted.threads, nextMode)
          : initialSnapshot.loadedThreads;
        const nextActiveId =
          persisted.activeThreadId &&
          nextThreads.some((t) => t.id === persisted.activeThreadId)
            ? persisted.activeThreadId
            : nextThreads[0].id;
        const nextSaved = Array.isArray(persisted.savedRoasts)
          ? sanitizeSavedRoasts(persisted.savedRoasts)
          : savedRoasts;

        setActiveMode(nextMode);
        setThreads(nextThreads);
        setActiveThreadId(nextActiveId);
        setSavedRoasts(nextSaved);
      } finally {
        if (!cancelled) {
          setDesktopReady(true);
        }
      }
    })();

    const unsubscribe = api.onUpdateStatus((status) => {
      setUpdateStatus(status);
    });

    return () => {
      cancelled = true;
      unsubscribe();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Persist to localStorage (web) or userData (Electron desktop)
  useEffect(() => {
    saveActiveMode(activeMode);
    if (desktopReady && window.desktopAPI) {
      void window.desktopAPI.saveState({ activeMode });
    }
  }, [activeMode, desktopReady]);

  useEffect(() => {
    saveThreads(threads);
    if (desktopReady && window.desktopAPI) {
      void window.desktopAPI.saveState({ threads });
    }
  }, [threads, desktopReady]);

  useEffect(() => {
    if (activeThreadId) {
      saveActiveThreadId(activeThreadId);
      if (desktopReady && window.desktopAPI) {
        void window.desktopAPI.saveState({ activeThreadId });
      }
    }
  }, [activeThreadId, desktopReady]);

  useEffect(() => {
    saveSavedRoasts(savedRoasts);
    if (desktopReady && window.desktopAPI) {
      void window.desktopAPI.saveState({ savedRoasts });
    }
  }, [savedRoasts, desktopReady]);

  useEffect(() => {
    saveRoastIntensity(roastIntensity);
  }, [roastIntensity]);

  useEffect(() => {
    saveRoastFocus(roastFocus);
  }, [roastFocus]);

  useEffect(() => {
    setConfirmingClear(false);
  }, [activeThreadId, activeView]);

  const savedMessageIds = useMemo(
    () => new Set(savedRoasts.map((r) => r.messageId)),
    [savedRoasts]
  );

  // Voice Dictation Hook (Speech-to-text inside chat input)
  const dictation = useVoiceDictation({
    currentInput: composerValue,
    onUpdateInput: setComposerValue,
  });

  // Commit spoken Live Voice turns directly into active chat history
  const handleCommitVoiceTurn = useCallback(
    (userText: string, assistantText: string, mode: PersonalityMode) => {
      const targetThreadId = activeThreadIdRef.current;
      if (!targetThreadId) return;

      const now = Date.now();
      const newMessages: ChatMessage[] = [];

      if (userText.trim()) {
        newMessages.push({
          id: createId("msg"),
          role: "user",
          content: userText.trim(),
          mode,
          createdAt: now,
          source: "voice",
        });
      }

      if (assistantText.trim()) {
        newMessages.push({
          id: createId("msg"),
          role: "assistant",
          content: assistantText.trim(),
          mode,
          createdAt: now + 1,
          source: "voice",
        });
      }

      if (newMessages.length === 0) return;

      setThreads((prev) =>
        prev.map((thread) => {
          if (thread.id !== targetThreadId) return thread;
          const isFirst = thread.messages.length === 0;
          const titleSource = userText.trim() || assistantText.trim();
          return {
            ...thread,
            title: isFirst ? deriveThreadTitle(titleSource) : thread.title,
            mode,
            updatedAt: now,
            messages: [...thread.messages, ...newMessages],
          };
        })
      );
    },
    []
  );

  // Real-Time Gemini Live Voice Hook
  const liveVoice = useLiveVoice({
    onCommitTurn: handleCommitVoiceTurn,
  });

  const abortActiveStream = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
  }, []);

  const getRecentHistoryForLive = useCallback(
    (thread: ChatThread | undefined) => {
      if (!thread) return [];
      return thread.messages
        .filter((m) => !m.error && m.content.trim().length > 0)
        .slice(-6)
        .map((m) => ({ role: m.role, content: m.content }));
    },
    []
  );

  const handleToggleLiveVoice = useCallback(() => {
    if (liveVoice.isActive) {
      liveVoice.endSession();
      return;
    }
    // Mutually exclusive mic ownership
    if (dictation.isDictating) {
      dictation.stopDictation();
    }
    abortActiveStream();
    setIsStreaming(false);
    setActiveView("chat");
    void liveVoice.startSession(activeMode, getRecentHistoryForLive(activeThread));
  }, [
    abortActiveStream,
    activeMode,
    activeThread,
    dictation,
    getRecentHistoryForLive,
    liveVoice,
  ]);

  const handleToggleDictation = useCallback(() => {
    if (dictation.isDictating) {
      dictation.stopDictation();
      return;
    }
    if (liveVoice.isActive) {
      liveVoice.endSession();
    }
    void dictation.startDictation();
  }, [dictation, liveVoice]);

  const handleComposerChange = useCallback(
    (nextVal: string) => {
      // If user manually edits while dictating, stop dictation cleanly so edits stick
      if (dictation.isDictating) {
        dictation.stopDictation();
      }
      setComposerValue(nextVal);
    },
    [dictation]
  );

  const streamAssistantReply = useCallback(
    async (
      threadId: string,
      assistantMessageId: string,
      historyForApi: Array<{ role: "user" | "assistant"; content: string }>,
      mode: PersonalityMode
    ) => {
      abortActiveStream();
      const controller = new AbortController();
      abortControllerRef.current = controller;
      setIsStreaming(true);

      const updateAssistantMessage = (
        updater: (msg: ChatMessage) => ChatMessage
      ) => {
        setThreads((prev) =>
          prev.map((thread) =>
            thread.id === threadId
              ? {
                  ...thread,
                  updatedAt: Date.now(),
                  messages: thread.messages.map((m) =>
                    m.id === assistantMessageId ? updater(m) : m
                  ),
                }
              : thread
          )
        );
      };

      try {
        if (useDirectAndroid) {
          const { streamDirectChat } = await import("./utils/geminiDirect");
          let accumulatedText = "";
          await streamDirectChat({
            mode,
            intensity: roastIntensity,
            focus: roastFocus,
            messages: historyForApi.slice(-MAX_CLIENT_CONTEXT_MESSAGES),
            signal: controller.signal,
            onDelta: (delta) => {
              accumulatedText += delta;
              updateAssistantMessage((m) => ({
                ...m,
                content: accumulatedText,
                isStreaming: true,
              }));
            },
            onDone: () => {
              updateAssistantMessage((m) => ({
                ...m,
                isStreaming: false,
              }));
            },
            onError: (errMsg) => {
              updateAssistantMessage((m) => ({
                ...m,
                isStreaming: false,
                error: errMsg,
              }));
            },
          });
          return;
        }

        const response = await fetch(getApiUrl("/api/chat"), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            mode,
            intensity: roastIntensity,
            focus: roastFocus,
            messages: historyForApi.slice(-MAX_CLIENT_CONTEXT_MESSAGES),
          }),
          signal: controller.signal,
        });

        if (!response.ok) {
          let errorText = "Could not connect to Savage AI Friend right now.";
          try {
            const errJson = await response.json();
            if (typeof errJson?.error === "string") {
              errorText = errJson.error;
            }
          } catch {
            // Keep fallback error text
          }
          updateAssistantMessage((m) => ({
            ...m,
            isStreaming: false,
            error: errorText,
          }));
          return;
        }

        if (!response.body) {
          updateAssistantMessage((m) => ({
            ...m,
            isStreaming: false,
            error: "Streaming response body was unavailable. Please retry.",
          }));
          return;
        }

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let sseBuffer = "";
        let accumulatedText = "";

        while (true) {
          const { value, done } = await reader.read();
          if (done) break;

          sseBuffer += decoder.decode(value, { stream: true });
          const frames = sseBuffer.split("\n\n");
          sseBuffer = frames.pop() ?? "";

          for (const frame of frames) {
            const lines = frame.split("\n");
            for (const line of lines) {
              if (!line.startsWith("data:")) continue;
              const rawJson = line.slice(5).trim();
              if (!rawJson) continue;

              let parsed: {
                delta?: string;
                done?: boolean;
                error?: string;
              };
              try {
                parsed = JSON.parse(rawJson);
              } catch {
                continue;
              }

              if (parsed.error) {
                updateAssistantMessage((m) => ({
                  ...m,
                  isStreaming: false,
                  error: parsed.error,
                }));
                return;
              }

              if (typeof parsed.delta === "string" && parsed.delta.length > 0) {
                accumulatedText += parsed.delta;
                const snapshot = accumulatedText;
                updateAssistantMessage((m) => ({
                  ...m,
                  content: snapshot,
                  isStreaming: true,
                }));
              }

              if (parsed.done) {
                updateAssistantMessage((m) => ({
                  ...m,
                  isStreaming: false,
                }));
              }
            }
          }
        }

        updateAssistantMessage((m) => ({
          ...m,
          isStreaming: false,
          error:
            !m.error && m.content.trim().length === 0
              ? "No reply came back. Hit Retry to try again."
              : m.error,
        }));
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") {
          setThreads((prev) =>
            prev.map((thread) => {
              if (thread.id !== threadId) return thread;
              const target = thread.messages.find(
                (m) => m.id === assistantMessageId
              );
              if (target && target.content.trim().length === 0) {
                return {
                  ...thread,
                  messages: thread.messages.filter(
                    (m) => m.id !== assistantMessageId
                  ),
                };
              }
              return {
                ...thread,
                messages: thread.messages.map((m) =>
                  m.id === assistantMessageId
                    ? { ...m, isStreaming: false }
                    : m
                ),
              };
            })
          );
        } else {
          updateAssistantMessage((m) => ({
            ...m,
            isStreaming: false,
            error:
              "Network interruption while streaming the roast. Hit Retry to try again.",
          }));
        }
      } finally {
        if (abortControllerRef.current === controller) {
          abortControllerRef.current = null;
        }
        setIsStreaming(false);
      }
    },
    [abortActiveStream]
  );

  const handleSendMessage = useCallback(
    (rawText?: string) => {
      if (dictation.isDictating) {
        dictation.stopDictation();
      }
      const content = (rawText ?? composerValue).trim();
      if (!content || isStreaming || !activeThread) return;

      const threadId = activeThread.id;
      const now = Date.now();
      const userMessage: ChatMessage = {
        id: createId("msg"),
        role: "user",
        content,
        mode: activeMode,
        createdAt: now,
        source: "text",
      };
      const assistantMessage: ChatMessage = {
        id: createId("msg"),
        role: "assistant",
        content: "",
        mode: activeMode,
        createdAt: now + 1,
        isStreaming: true,
        source: "text",
      };

      const validPriorHistory = activeThread.messages
        .filter((m) => !m.error && m.content.trim().length > 0)
        .slice(-(MAX_CLIENT_CONTEXT_MESSAGES - 1))
        .map((m) => ({ role: m.role, content: m.content }));

      const nextHistory = [
        ...validPriorHistory,
        { role: "user" as const, content },
      ];

      const isFirstMessage = activeThread.messages.length === 0;

      setThreads((prev) =>
        prev.map((thread) =>
          thread.id === threadId
            ? {
                ...thread,
                title: isFirstMessage ? deriveThreadTitle(content) : thread.title,
                mode: activeMode,
                updatedAt: now,
                messages: [...thread.messages, userMessage, assistantMessage],
              }
            : thread
        )
      );

      if (rawText === undefined) {
        setComposerValue("");
      }
      setConfirmingClear(false);

      void streamAssistantReply(
        threadId,
        assistantMessage.id,
        nextHistory,
        activeMode
      );
    },
    [
      activeMode,
      activeThread,
      composerValue,
      dictation,
      isStreaming,
      streamAssistantReply,
    ]
  );

  const handleRetryMessage = useCallback(
    (failedMessageId: string) => {
      if (isStreaming || !activeThread) return;
      const targetIndex = activeThread.messages.findIndex(
        (m) => m.id === failedMessageId
      );
      if (targetIndex === -1) return;

      const historyUpToPrompt = activeThread.messages
        .slice(0, targetIndex)
        .filter((m) => !m.error && m.content.trim().length > 0)
        .slice(-MAX_CLIENT_CONTEXT_MESSAGES)
        .map((m) => ({ role: m.role, content: m.content }));

      if (
        historyUpToPrompt.length === 0 ||
        historyUpToPrompt[historyUpToPrompt.length - 1].role !== "user"
      ) {
        return;
      }

      const threadId = activeThread.id;
      setThreads((prev) =>
        prev.map((thread) =>
          thread.id === threadId
            ? {
                ...thread,
                mode: activeMode,
                messages: thread.messages.map((m) =>
                  m.id === failedMessageId
                    ? {
                        ...m,
                        content: "",
                        mode: activeMode,
                        error: undefined,
                        isStreaming: true,
                        createdAt: Date.now(),
                      }
                    : m
                ),
              }
            : thread
        )
      );

      void streamAssistantReply(
        threadId,
        failedMessageId,
        historyUpToPrompt,
        activeMode
      );
    },
    [activeMode, activeThread, isStreaming, streamAssistantReply]
  );

  const handleSelectMode = (mode: PersonalityMode) => {
    if (mode === activeMode) return;
    setActiveMode(mode);
    if (activeThread && activeThread.messages.length === 0) {
      setThreads((prev) =>
        prev.map((t) => (t.id === activeThread.id ? { ...t, mode } : t))
      );
    }
    // If Live Voice is running, seamlessly reconnect using the new personality voice
    if (liveVoice.isActive) {
      void liveVoice.startSession(mode, getRecentHistoryForLive(activeThread));
    }
  };

  const handleNewChat = () => {
    abortActiveStream();
    setIsStreaming(false);
    if (dictation.isDictating) dictation.stopDictation();
    if (liveVoice.isActive) liveVoice.endSession();

    if (activeThread && activeThread.messages.length === 0) {
      setActiveView("chat");
      return;
    }

    const fresh = createEmptyThread(activeMode);
    setThreads((prev) => [fresh, ...prev]);
    setActiveThreadId(fresh.id);
    setActiveView("chat");
    setComposerValue("");
  };

  const handleSelectThread = (threadId: string) => {
    if (threadId !== activeThreadId) {
      abortActiveStream();
      setIsStreaming(false);
      if (dictation.isDictating) dictation.stopDictation();
      if (liveVoice.isActive) liveVoice.endSession();
      setActiveThreadId(threadId);
      const chosen = threads.find((t) => t.id === threadId);
      if (chosen) {
        setActiveMode(chosen.mode);
      }
    }
  };

  const handleDeleteThread = (threadId: string) => {
    if (threadId === activeThreadId) {
      abortActiveStream();
      setIsStreaming(false);
      if (dictation.isDictating) dictation.stopDictation();
      if (liveVoice.isActive) liveVoice.endSession();
    }

    setThreads((prev) => {
      const remaining = prev.filter((t) => t.id !== threadId);
      if (remaining.length === 0) {
        const fresh = createEmptyThread(activeMode);
        setActiveThreadId(fresh.id);
        return [fresh];
      }
      if (threadId === activeThreadId) {
        const nextActive = [...remaining].sort(
          (a, b) => b.updatedAt - a.updatedAt
        )[0];
        setActiveThreadId(nextActive.id);
        setActiveMode(nextActive.mode);
      }
      return remaining;
    });
  };

  const handleConfirmClearChat = () => {
    if (!activeThread) return;
    abortActiveStream();
    setIsStreaming(false);
    if (liveVoice.isActive) liveVoice.endSession();
    setThreads((prev) =>
      prev.map((t) =>
        t.id === activeThread.id
          ? {
              ...t,
              title: "New roast session",
              mode: activeMode,
              messages: [],
              updatedAt: Date.now(),
            }
          : t
      )
    );
    setConfirmingClear(false);
  };

  const handleToggleBookmark = (message: ChatMessage) => {
    if (!activeThread) return;

    const existing = savedRoasts.find((r) => r.messageId === message.id);
    if (existing) {
      setSavedRoasts((prev) => prev.filter((r) => r.id !== existing.id));
      return;
    }

    const msgIdx = activeThread.messages.findIndex((m) => m.id === message.id);
    let excusePrompt = "";
    for (let i = msgIdx - 1; i >= 0; i--) {
      if (activeThread.messages[i].role === "user") {
        excusePrompt = activeThread.messages[i].content;
        break;
      }
    }

    const newSaved: SavedRoast = {
      id: createId("roast"),
      messageId: message.id,
      threadId: activeThread.id,
      excusePrompt,
      roastContent: message.content,
      mode: message.mode,
      savedAt: Date.now(),
    };
    setSavedRoasts((prev) => [newSaved, ...prev]);
  };

  const handleRemoveSavedRoast = (roastId: string) => {
    setSavedRoasts((prev) => prev.filter((r) => r.id !== roastId));
  };

  const activeMessageCount = activeThread?.messages.length ?? 0;

  return (
    <div className="flex h-dvh w-full overflow-hidden bg-[#121110] text-[#F4F1EC]">
      <Sidebar
        threads={threads}
        activeThreadId={activeThread?.id ?? ""}
        activeView={activeView}
        savedCount={savedRoasts.length}
        isMobileOpen={isMobileSidebarOpen}
        onCloseMobile={() => setIsMobileSidebarOpen(false)}
        onSelectThread={handleSelectThread}
        onNewChat={handleNewChat}
        onDeleteThread={handleDeleteThread}
        onSelectView={setActiveView}
        isDesktop={showAppSettings}
        hasApiKey={apiKeyStatus?.configured}
        streakCount={streak.count}
        onOpenSettings={() => setIsSettingsOpen(true)}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Workspace Bar */}
        <header className="flex h-14 shrink-0 items-center justify-between gap-4 border-b border-[#2E2A26] bg-[#121110] px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setIsMobileSidebarOpen(true)}
              aria-label="Open navigation sidebar"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-[#A39B91] hover:bg-[#1D1A18] hover:text-[#F4F1EC] lg:hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E59A2E]"
            >
              <Menu className="h-5 w-5" />
            </button>

            <div className="flex min-w-0 items-center gap-2 text-sm">
              <span className="font-semibold text-[#F4F1EC] whitespace-nowrap shrink-0">
                {activeView === "saved"
                  ? "Saved roasts"
                  : `${PERSONAS[activeMode].name} mode`}
              </span>
              {activeView === "chat" && activeMessageCount > 0 && (
                <>
                  <span aria-hidden="true" className="text-[#7B736A]">
                    ·
                  </span>
                  <span className="tabular-nums-mono text-xs text-[#7B736A] whitespace-nowrap shrink-0">
                    {activeMessageCount}{" "}
                    {activeMessageCount === 1 ? "message" : "messages"}
                  </span>
                </>
              )}
            </div>
          </div>

          {/* Right Action Zone */}
          <div className="flex shrink-0 items-center gap-2">
            {activeView === "chat" && (
              <div
                role="group"
                aria-label="Roast intensity"
                className="inline-flex items-center rounded-lg border border-[#2E2A26] bg-[#181614] p-0.5 text-[11px] font-medium"
              >
                {(
                  [
                    { id: "mild", label: "Mild" },
                    { id: "standard", label: "Std" },
                    { id: "extra_crispy", label: "Crispy" },
                  ] as const
                ).map((lvl) => (
                  <button
                    key={lvl.id}
                    type="button"
                    onClick={() => setRoastIntensity(lvl.id)}
                    className={`rounded-md px-2 py-1 transition-colors ${
                      roastIntensity === lvl.id
                        ? "bg-[#E59A2E]/20 text-[#F2AE44]"
                        : "text-[#7B736A] hover:text-[#D4CFC7]"
                    }`}
                  >
                    {lvl.label}
                  </button>
                ))}
              </div>
            )}
            {activeView === "chat" ? (
              confirmingClear ? (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleConfirmClearChat}
                    className="inline-flex min-h-[36px] items-center rounded-lg border border-[#E05252]/50 bg-[#E05252]/15 px-3 py-1.5 text-xs font-semibold text-[#F4B8B8] transition-colors hover:bg-[#E05252]/25 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E59A2E]"
                  >
                    Confirm clear
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmingClear(false)}
                    className="inline-flex min-h-[36px] items-center rounded-lg border border-[#2E2A26] bg-[#181614] px-3 py-1.5 text-xs font-medium text-[#A39B91] transition-colors hover:bg-[#24211E] hover:text-[#F4F1EC] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E59A2E]"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={activeMessageCount === 0}
                  onClick={() => setConfirmingClear(true)}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#2E2A26] bg-[#181614] px-3.5 py-1.5 text-xs font-medium text-[#D4CFC7] transition-colors duration-150 hover:border-[#443E38] hover:bg-[#24211E] hover:text-[#F4F1EC] disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E59A2E]"
                >
                  <Trash2 className="h-3.5 w-3.5 text-[#A39B91]" />
                  <span>Clear chat</span>
                </button>
              )
            ) : (
              <button
                type="button"
                onClick={() => setActiveView("chat")}
                className="inline-flex min-h-[36px] items-center rounded-lg border border-[#2E2A26] bg-[#181614] px-3.5 py-1.5 text-xs font-medium text-[#D4CFC7] transition-colors hover:border-[#443E38] hover:bg-[#24211E] hover:text-[#F4F1EC] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E59A2E]"
              >
                Back to chat
              </button>
            )}
          </div>
        </header>

        {/* Main Viewport */}
        {isDesktop &&
          (updateStatus.state === "available" || updateStatus.state === "downloaded") &&
          updateStatus.version !== dismissedUpdateVersion && (
            <div className="flex items-center justify-between gap-3 border-b border-[#E59A2E]/30 bg-[#E59A2E]/10 px-4 py-2 text-xs text-[#F4F1EC]">
              <span>
                {updateStatus.state === "downloaded"
                  ? `Savage AI Friend v${updateStatus.version} is ready to install.`
                  : `Savage AI Friend v${updateStatus.version} is available.`}
              </span>
              <div className="flex items-center gap-2 shrink-0">
                {updateStatus.state === "available" ? (
                  <button
                    type="button"
                    onClick={() => void window.desktopAPI?.downloadUpdate()}
                    className="rounded-md bg-[#E59A2E] px-2.5 py-1 font-semibold text-[#121110] hover:bg-[#F2AE44]"
                  >
                    Download update
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void window.desktopAPI?.quitAndInstall()}
                    className="rounded-md bg-emerald-500 px-2.5 py-1 font-semibold text-[#121110] hover:bg-emerald-400"
                  >
                    Restart &amp; update
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setDismissedUpdateVersion(updateStatus.version ?? null)}
                  className="text-[#A39B91] hover:text-[#F4F1EC]"
                >
                  Later
                </button>
              </div>
            </div>
          )}

        {activeView === "saved" ? (
          <Suspense fallback={<div className="flex-1 bg-[#121110]" />}>
            <SavedRoastsView
              savedRoasts={savedRoasts}
              onRemoveRoast={handleRemoveSavedRoast}
              onBackToChat={() => setActiveView("chat")}
            />
          </Suspense>
        ) : (
          <main className="flex min-h-0 flex-1 flex-col">
            {/* Focused Live Voice Panel Docked Above Chat */}
            <LiveVoicePanel
              status={liveVoice.status}
              mode={activeMode}
              isMuted={liveVoice.isMuted}
              error={liveVoice.error}
              liveUserTranscript={liveVoice.liveUserTranscript}
              liveAssistantTranscript={liveVoice.liveAssistantTranscript}
              waveformLevels={liveVoice.waveformLevels}
              onInterrupt={liveVoice.interruptSpeaking}
              onToggleMute={liveVoice.toggleMute}
              onEndSession={liveVoice.endSession}
              onRetry={() =>
                void liveVoice.startSession(
                  activeMode,
                  getRecentHistoryForLive(activeThread)
                )
              }
              onDismissError={liveVoice.clearError}
            />

            <ChatStage
              messages={activeThread?.messages ?? []}
              activeMode={activeMode}
              roastIntensity={roastIntensity}
              isStreaming={isStreaming}
              savedMessageIds={savedMessageIds}
              onSelectMode={handleSelectMode}
              onSelectStarter={(prompt) => handleSendMessage(prompt)}
              onToggleBookmark={handleToggleBookmark}
              onRetryMessage={handleRetryMessage}
              onMarkDone={() => setStreak((prev) => recordStreakCheckIn(prev))}
              onMarkFlaked={() =>
                handleSendMessage("I flaked on that. Give me a quick reality check.")
              }
            />

            <ChatComposer
              value={composerValue}
              onChange={handleComposerChange}
              onSubmit={() => handleSendMessage()}
              onStop={abortActiveStream}
              isStreaming={isStreaming}
              activeMode={activeMode}
              onSelectMode={handleSelectMode}
              activeFocus={roastFocus}
              onSelectFocus={setRoastFocus}
              showModeBar={activeMessageCount > 0 || liveVoice.isActive}
              dictationStatus={dictation.status}
              dictationError={dictation.error}
              dictationWaveform={dictation.waveformLevels}
              onToggleDictation={handleToggleDictation}
              onDismissDictationError={dictation.clearError}
              isLiveVoiceActive={liveVoice.isActive}
              onToggleLiveVoice={handleToggleLiveVoice}
            />
          </main>
        )}
      </div>

      {showAppSettings && isSettingsOpen && (
        <Suspense fallback={null}>
          <SettingsModal
            isOpen={isSettingsOpen}
            isDesktop={isDesktop}
            appVersion={appVersion}
            apiKeyStatus={apiKeyStatus}
            backendUrl={backendUrl}
            updateStatus={updateStatus}
            onClose={() => setIsSettingsOpen(false)}
            onSaveApiKey={async (key) => {
              if (window.desktopAPI) {
                const res = await window.desktopAPI.saveApiKey(key);
                setApiKeyStatus(res.status);
                return res;
              }
              const { loadAndroidApiKey, maskApiKey, saveAndroidApiKey } = await import(
                "./utils/geminiDirect"
              );
              const res = saveAndroidApiKey(key);
              const active = loadAndroidApiKey();
              const status: DesktopApiKeyStatus = {
                configured: Boolean(active),
                encryptionAvailable: true,
                maskedKey: active ? maskApiKey(active) : null,
              };
              setApiKeyStatus(status);
              return { ...res, status };
            }}
            onClearApiKey={async () => {
              if (window.desktopAPI) {
                const status = await window.desktopAPI.clearApiKey();
                setApiKeyStatus(status);
                return;
              }
              const { clearAndroidApiKey } = await import("./utils/geminiDirect");
              clearAndroidApiKey();
              setApiKeyStatus({
                configured: false,
                encryptionAvailable: true,
                maskedKey: null,
              });
            }}
            onSaveBackendUrl={(url) => {
              const res = saveBackendUrl(url);
              if (res.ok) {
                setBackendUrl(res.url);
              }
              return res;
            }}
            onClearBackendUrl={() => {
              clearBackendUrl();
              setBackendUrl(getRuntimeBackendUrl());
            }}
            reminderSettings={reminderSettings}
            onUpdateReminder={async (next) => {
              setReminderSettings(next);
              return applyReminderSchedule(next);
            }}
          onClearConversations={async () => {
            if (window.desktopAPI) {
              await window.desktopAPI.clearAllConversations();
            }
            const fresh = createEmptyThread(activeMode);
            setThreads([fresh]);
            setActiveThreadId(fresh.id);
            setSavedRoasts([]);
          }}
          onExportData={() => {
            const payload = {
              app: "savage-ai-friend",
              exportedAt: new Date().toISOString(),
              activeMode,
              threads,
              savedRoasts,
            };
            const blob = new Blob([JSON.stringify(payload, null, 2)], {
              type: "application/json",
            });
            const url = URL.createObjectURL(blob);
            const a = document.createElement("a");
            a.href = url;
            a.download = `savage-ai-friend-backup-${new Date().toISOString().slice(0, 10)}.json`;
            a.click();
            URL.revokeObjectURL(url);
          }}
          onImportData={(jsonText) => {
            try {
              const parsed = JSON.parse(jsonText) as {
                activeMode?: unknown;
                threads?: unknown;
                savedRoasts?: unknown;
              };
              const importedMode = isValidMode(parsed.activeMode)
                ? parsed.activeMode
                : activeMode;
              const importedThreads = sanitizeThreads(parsed.threads, importedMode);
              const importedRoasts = sanitizeSavedRoasts(parsed.savedRoasts);
              setActiveMode(importedMode);
              setThreads(importedThreads);
              setActiveThreadId(importedThreads[0].id);
              setSavedRoasts(importedRoasts);
              return {
                ok: true,
                message: `Restored ${importedThreads.length} chat(s) and ${importedRoasts.length} saved roast(s).`,
              };
            } catch {
              return {
                ok: false,
                message: "Invalid backup JSON file.",
              };
            }
          }}
          onCheckForUpdates={() =>
            window.desktopAPI ? window.desktopAPI.checkForUpdates() : Promise.resolve()
          }
          onDownloadUpdate={() =>
            window.desktopAPI ? window.desktopAPI.downloadUpdate() : Promise.resolve()
          }
          onQuitAndInstall={() =>
            window.desktopAPI ? window.desktopAPI.quitAndInstall() : Promise.resolve()
          }
          onOpenExternal={async (url) => {
            if (window.desktopAPI) {
              await window.desktopAPI.openExternal(url);
            } else {
              window.open(url, "_blank", "noopener,noreferrer");
            }
          }}
        />
        </Suspense>
      )}
    </div>
  );
}
