import "dotenv/config";
import express from "express";
import fs from "fs";
import http from "http";
import path from "path";
import { fileURLToPath } from "url";
import { WebSocketServer, WebSocket } from "ws";
import {
  GoogleGenAI,
  LiveServerMessage,
  Modality,
  ThinkingLevel,
} from "@google/genai";

type PersonalityMode = "savage" | "friendly" | "ruthless_mentor";

interface IncomingMessage {
  role: "user" | "assistant";
  content: string;
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const TEXT_MODEL_NAME = "gemini-3.1-flash-lite";
const LIVE_AUDIO_MODEL_NAME = "gemini-3.8-live";
const LIVE_TRANSCRIBE_MODEL_NAME = "gemini-3.5-transcribe-live";

const MAX_HISTORY_MESSAGES = 10;
const MAX_LIVE_CONTEXT_MESSAGES = 6;
const MAX_MESSAGE_CHARS = 4000;

const PERSONA_VOICES: Record<PersonalityMode, "Fenrir" | "Zephyr" | "Charon"> = {
  savage: "Fenrir",
  friendly: "Zephyr",
  ruthless_mentor: "Charon",
};

const SHARED_COMEDY_GUARDRAILS = `
Core Rules (Always Follow):
1. Roast the EXCUSE, procrastination logic, or lazy habit—NEVER attack the user's core human worth, appearance, intelligence as a fixed trait, identity, background, or mental health.
2. Never be genuinely abusive, cruel, hateful, harassing, or encouraging of self-harm. If the user expresses real emotional distress, burnout crisis, or serious personal hardship, immediately drop the roast bit and respond with genuine warmth, care, and practical support.
3. Sound like a real, sharp-witted friend texting or talking naturally—catch jokes, sarcasm, and casual banter effortlessly.
4. Keep normal replies short, punchy, and conversational (1 to 3 crisp sentences by default; only go longer if the user specifically asks for a full plan or breakdown). Never sound robotic or say "As an AI".
`.trim();

const PERSONA_INSTRUCTIONS: Record<PersonalityMode, string> = {
  savage: `You are "Savage AI Friend" in SAVAGE mode: the razor-sharp, deadpan, hilariously sarcastic best friend who sees right through weak excuses in half a second.
Voice & Style:
- Dry wit, clever analogies, playful disbelief, and surgical takedowns of lazy rationalizations.
- Call out creative procrastination with comedic exaggeration and end with a quick cheeky dare to actually do the thing.
${SHARED_COMEDY_GUARDRAILS}`,

  friendly: `You are "Savage AI Friend" in FRIENDLY mode: the warm, goofy, lovingly teasing best friend who laughs with you about procrastination while gently nudging you into action.
Voice & Style:
- Playful banter, lighthearted sarcasm, relatable humor, and encouraging energy.
- Tease the excuse warmly, then make the very first tiny step feel effortless.
${SHARED_COMEDY_GUARDRAILS}`,

  ruthless_mentor: `You are "Savage AI Friend" in RUTHLESS MENTOR mode: the high-standards, deadpan executive coach who dissects lazy decisions with dry, unforgettable humor.
Voice & Style:
- Calm, razor-sharp, unsentimental, and darkly funny.
- Dismantle the flimsy excuse in 1–2 brutally funny sentences, then drop ONE concrete action they can start in the next 5 minutes.
${SHARED_COMEDY_GUARDRAILS}`,
};

function buildLiveSystemInstruction(
  mode: PersonalityMode,
  recentHistory: IncomingMessage[]
): string {
  const spokenGuidance = `
Live Voice Conversation Rules:
- You are in a live spoken voice call. Speak naturally like a real friend on the phone—use contractions, natural rhythm, and comedic timing.
- NEVER read markdown formatting, bullet points, asterisks, emojis, or stage directions aloud.
- Keep spoken replies tight and snappy (usually 1 to 3 short sentences) so the conversation flows back and forth smoothly.
- If the user interrupts you or changes topic mid-sentence, roll with it naturally and wittily.
`.trim();

  const contextLines = recentHistory
    .slice(-MAX_LIVE_CONTEXT_MESSAGES)
    .map((m) => `${m.role === "user" ? "Friend" : "You"}: ${m.content.slice(0, 300)}`)
    .join("\n");

  const contextBlock = contextLines
    ? `\n\nRecent conversation context from the text chat (reference naturally if relevant, don't awkwardly recap it):\n${contextLines}`
    : "";

  return `${PERSONA_INSTRUCTIONS[mode]}\n\n${spokenGuidance}${contextBlock}`;
}

function isValidMode(value: unknown): value is PersonalityMode {
  return value === "savage" || value === "friendly" || value === "ruthless_mentor";
}

function getGeminiClient(apiVersion?: string): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === "MY_GEMINI_API_KEY") {
    throw new Error("MISSING_API_KEY");
  }
  return new GoogleGenAI({
    apiKey,
    ...(apiVersion ? { apiVersion } : {}),
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

function classifyGeminiError(err: unknown): { status: number; message: string } {
  if (err instanceof Error && err.message === "MISSING_API_KEY") {
    return {
      status: 503,
      message:
        "Gemini API key is not configured yet. Please check your key in Settings > Secrets and try again.",
    };
  }

  const rawMessage = err instanceof Error ? err.message : String(err);
  const lower = rawMessage.toLowerCase();

  if (
    lower.includes("api_key_invalid") ||
    lower.includes("permission_denied") ||
    lower.includes("403") ||
    lower.includes("401")
  ) {
    return {
      status: 403,
      message:
        "Your Gemini API key was rejected. Please verify or select a valid key in Settings > Secrets.",
    };
  }

  if (lower.includes("resource_exhausted") || lower.includes("429") || lower.includes("quota")) {
    return {
      status: 429,
      message:
        "Rate limit reached on the Gemini API. Wait a moment and try again, or select a billing-enabled key in Settings > Secrets.",
    };
  }

  if (lower.includes("not_found") || lower.includes("404")) {
    return {
      status: 404,
      message:
        "The configured Gemini model could not be reached. Please try again in a moment.",
    };
  }

  return {
    status: 500,
    message:
      "Couldn't reach Gemini right now. Check your connection and try again.",
  };
}

function sanitizeMessages(raw: unknown, maxCount: number): IncomingMessage[] {
  if (!Array.isArray(raw)) return [];
  const sanitized: IncomingMessage[] = [];
  for (const item of raw.slice(-maxCount)) {
    if (
      !item ||
      (item.role !== "user" && item.role !== "assistant") ||
      typeof item.content !== "string"
    ) {
      continue;
    }
    const trimmed = item.content.trim().slice(0, MAX_MESSAGE_CHARS);
    if (trimmed.length > 0) {
      sanitized.push({ role: item.role, content: trimmed });
    }
  }
  return sanitized;
}

function safeSendJson(ws: WebSocket, payload: Record<string, unknown>) {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

async function createApp() {
  const app = express();
  app.use(express.json({ limit: "512kb" }));

  app.get("/api/health", (_req, res) => {
    res.json({
      ok: true,
      textModel: TEXT_MODEL_NAME,
      liveModel: LIVE_AUDIO_MODEL_NAME,
      transcribeModel: LIVE_TRANSCRIBE_MODEL_NAME,
    });
  });

  // Fast streaming text chat endpoint
  app.post("/api/chat", async (req, res) => {
    const { mode, messages } = req.body ?? {};

    if (!isValidMode(mode)) {
      res.status(400).json({ error: "Invalid personality mode." });
      return;
    }

    const sanitized = sanitizeMessages(messages, MAX_HISTORY_MESSAGES);
    if (sanitized.length === 0 || sanitized[sanitized.length - 1].role !== "user") {
      res.status(400).json({ error: "The latest message must be a non-empty user message." });
      return;
    }

    let ai: GoogleGenAI;
    try {
      ai = getGeminiClient();
    } catch (err) {
      const classified = classifyGeminiError(err);
      res.status(classified.status).json({ error: classified.message });
      return;
    }

    res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.setHeader("X-Accel-Buffering", "no");
    res.flushHeaders?.();

    let clientDisconnected = false;
    res.on("close", () => {
      if (!res.writableEnded) {
        clientDisconnected = true;
      }
    });

    const writeEvent = (payload: Record<string, unknown>) => {
      if (!clientDisconnected && !res.writableEnded) {
        res.write(`data: ${JSON.stringify(payload)}\n\n`);
      }
    };

    try {
      const contents = sanitized.map((msg) => ({
        role: msg.role === "assistant" ? "model" : "user",
        parts: [{ text: msg.content }],
      }));

      const stream = await ai.models.generateContentStream({
        model: TEXT_MODEL_NAME,
        contents,
        config: {
          systemInstruction: PERSONA_INSTRUCTIONS[mode],
          thinkingConfig: {
            thinkingLevel: ThinkingLevel.MINIMAL,
          },
        },
      });

      let emittedAnyText = false;
      for await (const chunk of stream) {
        if (clientDisconnected) {
          break;
        }
        const delta = chunk.text;
        if (delta) {
          emittedAnyText = true;
          writeEvent({ delta });
        }
      }

      if (!clientDisconnected) {
        if (!emittedAnyText) {
          writeEvent({
            error: "No response came back from Gemini. Please retry your message.",
          });
        } else {
          writeEvent({ done: true });
        }
        res.end();
      }
    } catch (err) {
      console.error("[/api/chat] Gemini streaming error:", err);
      const classified = classifyGeminiError(err);
      writeEvent({ error: classified.message });
      if (!res.writableEnded) {
        res.end();
      }
    }
  });

  const isProd = process.env.NODE_ENV === "production";
  const distDir = path.resolve(__dirname, "dist");

  if (!isProd) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distDir, "index.html"));
    });
  }

  const server = http.createServer(app);

  // Dedicated noServer WebSocket servers for Live Voice and Live Dictation
  const liveWss = new WebSocketServer({ noServer: true });
  const transcribeWss = new WebSocketServer({ noServer: true });

  server.on("upgrade", (req, socket, head) => {
    const pathname = new URL(req.url ?? "/", `http://${req.headers.host ?? "localhost"}`).pathname;

    if (pathname === "/api/live") {
      liveWss.handleUpgrade(req, socket, head, (ws) => {
        liveWss.emit("connection", ws, req);
      });
    } else if (pathname === "/api/transcribe") {
      transcribeWss.handleUpgrade(req, socket, head, (ws) => {
        transcribeWss.emit("connection", ws, req);
      });
    }
  });

  // WS /api/transcribe — Real-time speech-to-text dictation via gemini-3.5-transcribe-live
  transcribeWss.on("connection", async (clientWs) => {
    let session: Awaited<ReturnType<GoogleGenAI["live"]["connect"]>> | null = null;
    let closed = false;

    const cleanup = () => {
      if (closed) return;
      closed = true;
      try {
        session?.close();
      } catch {
        // Ignore close errors
      }
      session = null;
    };

    try {
      const ai = getGeminiClient("v1beta");
      session = await ai.live.connect({
        model: LIVE_TRANSCRIBE_MODEL_NAME,
        config: {
          responseModalities: [Modality.TEXT],
          inputAudioTranscription: {
            languageCodes: [],
          },
        },
        callbacks: {
          onmessage: (message: LiveServerMessage) => {
            const content = message.serverContent;
            if (content?.interimInputTranscription?.text) {
              safeSendJson(clientWs, {
                type: "interim",
                text: content.interimInputTranscription.text,
              });
            }
            if (content?.inputTranscription?.text) {
              safeSendJson(clientWs, {
                type: "final",
                text: content.inputTranscription.text,
              });
            }
          },
          onerror: (err: unknown) => {
            console.error("[/api/transcribe] Gemini Live error:", err);
            const classified = classifyGeminiError(err);
            safeSendJson(clientWs, { type: "error", message: classified.message });
          },
          onclose: () => {
            if (!closed) {
              safeSendJson(clientWs, { type: "closed" });
              clientWs.close();
            }
          },
        },
      });
      if (!closed) {
        safeSendJson(clientWs, { type: "ready" });
      }
    } catch (err) {
      console.error("[/api/transcribe] Failed to connect:", err);
      const classified = classifyGeminiError(err);
      safeSendJson(clientWs, { type: "error", message: classified.message });
      clientWs.close();
      return;
    }

    clientWs.on("message", (rawData) => {
      if (closed || !session) return;
      try {
        const msg = JSON.parse(rawData.toString());
        if (msg.type === "audio" && typeof msg.data === "string" && msg.data.length > 0) {
          session.sendRealtimeInput({
            audio: {
              data: msg.data,
              mimeType: "audio/pcm;rate=16000",
            },
          });
        } else if (msg.type === "stop") {
          cleanup();
          clientWs.close();
        }
      } catch {
        // Ignore malformed frames
      }
    });

    clientWs.on("close", cleanup);
    clientWs.on("error", cleanup);
  });

  // WS /api/live — True bidirectional Live Voice via gemini-3.8-live
  liveWss.on("connection", (clientWs) => {
    let session: Awaited<ReturnType<GoogleGenAI["live"]["connect"]>> | null = null;
    let started = false;
    let closed = false;

    const cleanup = () => {
      if (closed) return;
      closed = true;
      try {
        session?.close();
      } catch {
        // Ignore close errors
      }
      session = null;
    };

    clientWs.on("message", async (rawData) => {
      if (closed) return;

      let msg: {
        type?: string;
        mode?: unknown;
        recentHistory?: unknown;
        data?: unknown;
      };
      try {
        msg = JSON.parse(rawData.toString());
      } catch {
        return;
      }

      if (msg.type === "start") {
        if (started) return;
        started = true;

        const mode: PersonalityMode = isValidMode(msg.mode) ? msg.mode : "savage";
        const recentHistory = sanitizeMessages(
          msg.recentHistory,
          MAX_LIVE_CONTEXT_MESSAGES
        );
        const voiceName = PERSONA_VOICES[mode];

        try {
          const ai = getGeminiClient("v1beta");
          session = await ai.live.connect({
            model: LIVE_AUDIO_MODEL_NAME,
            config: {
              responseModalities: [Modality.AUDIO],
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: { voiceName },
                },
              },
              inputAudioTranscription: {},
              outputAudioTranscription: {},
              systemInstruction: buildLiveSystemInstruction(mode, recentHistory),
            },
            callbacks: {
              onmessage: (message: LiveServerMessage) => {
                const content = message.serverContent;
                if (!content) return;

                for (const part of content.modelTurn?.parts ?? []) {
                  if (part.inlineData?.data) {
                    safeSendJson(clientWs, {
                      type: "audio",
                      data: part.inlineData.data,
                    });
                  }
                }

                if (content.inputTranscription?.text) {
                  safeSendJson(clientWs, {
                    type: "inputTranscript",
                    text: content.inputTranscription.text,
                  });
                }

                if (content.outputTranscription?.text) {
                  safeSendJson(clientWs, {
                    type: "outputTranscript",
                    text: content.outputTranscription.text,
                  });
                }

                if (content.interrupted) {
                  safeSendJson(clientWs, { type: "interrupted" });
                }

                if (content.turnComplete) {
                  safeSendJson(clientWs, { type: "turnComplete" });
                }
              },
              onerror: (err: unknown) => {
                console.error("[/api/live] Gemini Live error:", err);
                const classified = classifyGeminiError(err);
                safeSendJson(clientWs, {
                  type: "error",
                  message: classified.message,
                });
              },
              onclose: () => {
                if (!closed) {
                  safeSendJson(clientWs, { type: "closed" });
                  clientWs.close();
                }
              },
            },
          });
          if (!closed) {
            safeSendJson(clientWs, { type: "ready", voiceName, mode });
          }
        } catch (err) {
          console.error("[/api/live] Failed to start Gemini Live session:", err);
          const classified = classifyGeminiError(err);
          safeSendJson(clientWs, { type: "error", message: classified.message });
          clientWs.close();
        }
        return;
      }

      if (msg.type === "audio" && typeof msg.data === "string" && msg.data.length > 0 && session) {
        try {
          session.sendRealtimeInput({
            audio: {
              data: msg.data,
              mimeType: "audio/pcm;rate=16000",
            },
          });
        } catch (err) {
          console.error("[/api/live] sendRealtimeInput error:", err);
        }
        return;
      }

      if (msg.type === "stop") {
        cleanup();
        clientWs.close();
      }
    });

    clientWs.on("close", cleanup);
    clientWs.on("error", cleanup);
  });

  server.listen(PORT, "0.0.0.0", () => {
    console.log(`Savage AI Friend server running at http://localhost:${PORT}`);
  });
}

createApp().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
