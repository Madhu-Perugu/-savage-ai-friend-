import {
  GoogleGenAI,
  type LiveServerMessage,
  Modality,
  ThinkingLevel,
} from "@google/genai";
import type { PersonalityMode, RoastFocus, RoastIntensity } from "../types/chat";

export const ANDROID_KEY_STORAGE_KEY = "savage_ai_friend_gemini_key_v1";

const TEXT_MODEL_NAME = "gemini-3.1-flash-lite";
const LIVE_AUDIO_MODEL_NAME = "gemini-3.8-live";
const LIVE_TRANSCRIBE_MODEL_NAME = "gemini-3.5-transcribe-live";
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

export function loadAndroidApiKey(): string | null {
  try {
    const raw = localStorage.getItem(ANDROID_KEY_STORAGE_KEY)?.trim();
    if (!raw || raw === "MY_GEMINI_API_KEY") return null;
    return raw;
  } catch {
    return null;
  }
}

export function saveAndroidApiKey(rawKey: string): { ok: boolean; error?: string } {
  const trimmed = rawKey.trim();
  if (!trimmed || trimmed === "MY_GEMINI_API_KEY") {
    return { ok: false, error: "Please enter a valid Gemini API key." };
  }
  try {
    localStorage.setItem(ANDROID_KEY_STORAGE_KEY, trimmed);
    return { ok: true };
  } catch {
    return { ok: false, error: "Could not save API key on this device." };
  }
}

export function clearAndroidApiKey(): void {
  try {
    localStorage.removeItem(ANDROID_KEY_STORAGE_KEY);
  } catch {
    // Ignore storage removal errors
  }
}

export function maskApiKey(key: string): string {
  if (key.length <= 8) return "••••••••";
  return `${key.slice(0, 4)}••••${key.slice(-4)}`;
}

function classifyDirectGeminiError(err: unknown): string {
  if (err instanceof Error && err.message === "MISSING_API_KEY") {
    return "Gemini API key is not configured yet. Please add your key in Settings → API Key and try again.";
  }
  const rawMessage = err instanceof Error ? err.message : String(err);
  const lower = rawMessage.toLowerCase();

  if (
    lower.includes("api_key_invalid") ||
    lower.includes("permission_denied") ||
    lower.includes("403") ||
    lower.includes("401")
  ) {
    return "Your Gemini API key was rejected. Please verify or update your key in Settings → API Key.";
  }
  if (lower.includes("resource_exhausted") || lower.includes("429") || lower.includes("quota")) {
    return "Rate limit reached on the Gemini API. Wait a moment and try again.";
  }
  if (lower.includes("not_found") || lower.includes("404")) {
    return "The configured Gemini model could not be reached. Please try again in a moment.";
  }
  return "Couldn't reach Gemini right now. Check your connection and try again.";
}

function createDirectClient(apiVersion?: string): GoogleGenAI {
  const apiKey = loadAndroidApiKey();
  if (!apiKey) {
    throw new Error("MISSING_API_KEY");
  }
  return new GoogleGenAI({
    apiKey,
    ...(apiVersion ? { apiVersion } : {}),
  });
}

function buildLiveSystemInstruction(
  mode: PersonalityMode,
  recentHistory: Array<{ role: "user" | "assistant"; content: string }>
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

const INTENSITY_GUIDANCE: Record<RoastIntensity, string> = {
  mild: "\n\nIntensity: MILD — keep the teasing gentle, light, and playful.",
  standard: "",
  extra_crispy:
    "\n\nIntensity: EXTRA CRISPY — turn the comedic sarcasm and deadpan exaggeration up to 11 (still strictly attacking only the excuse, never the user's worth).",
};

const FOCUS_GUIDANCE: Record<RoastFocus, string> = {
  general: "",
  gym: "\nFocus Topic: GYM & DIET — tailor analogies and reality checks to workouts, fitness, nutrition, and 'starting Monday' excuses.",
  study: "\nFocus Topic: STUDY & EXAMS — tailor analogies to cramming, textbooks, assignments, and academic procrastination.",
  work: "\nFocus Topic: WORK & CODING — tailor analogies to deadlines, side projects, endless refactoring, and career momentum.",
  scrolling: "\nFocus Topic: DOOMSCROLLING — tailor analogies to phone addiction, 'just five more minutes', reels/shorts, and late-night scrolling.",
};

export async function streamDirectChat(params: {
  mode: PersonalityMode;
  intensity?: RoastIntensity;
  focus?: RoastFocus;
  messages: Array<{ role: "user" | "assistant"; content: string }>;
  signal: AbortSignal;
  onDelta: (delta: string) => void;
  onDone: () => void;
  onError: (message: string) => void;
}): Promise<void> {
  try {
    const ai = createDirectClient();
    const contents = params.messages.map((msg) => ({
      role: msg.role === "assistant" ? "model" : "user",
      parts: [{ text: msg.content.trim().slice(0, MAX_MESSAGE_CHARS) }],
    }));

    const level = params.intensity ?? "standard";
    const topic = params.focus ?? "general";
    const stream = await ai.models.generateContentStream({
      model: TEXT_MODEL_NAME,
      contents,
      config: {
        systemInstruction: `${PERSONA_INSTRUCTIONS[params.mode]}${INTENSITY_GUIDANCE[level]}${FOCUS_GUIDANCE[topic]}`,
        thinkingConfig: {
          thinkingLevel: ThinkingLevel.MINIMAL,
        },
      },
    });

    let emittedAny = false;
    for await (const chunk of stream) {
      if (params.signal.aborted) {
        return;
      }
      const delta = chunk.text;
      if (delta) {
        emittedAny = true;
        params.onDelta(delta);
      }
    }

    if (params.signal.aborted) return;
    if (!emittedAny) {
      params.onError("No response came back from Gemini. Please retry your message.");
    } else {
      params.onDone();
    }
  } catch (err) {
    if (params.signal.aborted) return;
    params.onError(classifyDirectGeminiError(err));
  }
}

export interface DirectAudioSession {
  sendAudio: (base64Pcm: string) => void;
  close: () => void;
}

export async function connectDirectLiveVoice(params: {
  mode: PersonalityMode;
  recentHistory: Array<{ role: "user" | "assistant"; content: string }>;
  onReady: () => void;
  onAudio: (base64: string) => void;
  onInputTranscript: (text: string) => void;
  onOutputTranscript: (text: string) => void;
  onInterrupted: () => void;
  onTurnComplete: () => void;
  onError: (message: string) => void;
  onClose: () => void;
}): Promise<DirectAudioSession> {
  const ai = createDirectClient("v1beta");
  const voiceName = PERSONA_VOICES[params.mode];
  let closed = false;

  const session = await ai.live.connect({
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
      systemInstruction: buildLiveSystemInstruction(params.mode, params.recentHistory),
    },
    callbacks: {
      onmessage: (message: LiveServerMessage) => {
        const content = message.serverContent;
        if (!content) return;

        for (const part of content.modelTurn?.parts ?? []) {
          if (part.inlineData?.data) {
            params.onAudio(part.inlineData.data);
          }
        }
        if (content.inputTranscription?.text) {
          params.onInputTranscript(content.inputTranscription.text);
        }
        if (content.outputTranscription?.text) {
          params.onOutputTranscript(content.outputTranscription.text);
        }
        if (content.interrupted) {
          params.onInterrupted();
        }
        if (content.turnComplete) {
          params.onTurnComplete();
        }
      },
      onerror: (err: unknown) => {
        params.onError(classifyDirectGeminiError(err));
      },
      onclose: () => {
        if (!closed) {
          closed = true;
          params.onClose();
        }
      },
    },
  });

  params.onReady();

  return {
    sendAudio: (base64Pcm: string) => {
      if (closed) return;
      session.sendRealtimeInput({
        audio: {
          data: base64Pcm,
          mimeType: "audio/pcm;rate=16000",
        },
      });
    },
    close: () => {
      if (closed) return;
      closed = true;
      try {
        session.close();
      } catch {
        // Ignore close errors
      }
    },
  };
}

export async function connectDirectTranscribe(params: {
  onReady: () => void;
  onInterim: (text: string) => void;
  onFinal: (text: string) => void;
  onError: (message: string) => void;
  onClose: () => void;
}): Promise<DirectAudioSession> {
  const ai = createDirectClient("v1beta");
  let closed = false;

  const session = await ai.live.connect({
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
          params.onInterim(content.interimInputTranscription.text);
        }
        if (content?.inputTranscription?.text) {
          params.onFinal(content.inputTranscription.text);
        }
      },
      onerror: (err: unknown) => {
        params.onError(classifyDirectGeminiError(err));
      },
      onclose: () => {
        if (!closed) {
          closed = true;
          params.onClose();
        }
      },
    },
  });

  params.onReady();

  return {
    sendAudio: (base64Pcm: string) => {
      if (closed) return;
      session.sendRealtimeInput({
        audio: {
          data: base64Pcm,
          mimeType: "audio/pcm;rate=16000",
        },
      });
    },
    close: () => {
      if (closed) return;
      closed = true;
      try {
        session.close();
      } catch {
        // Ignore close errors
      }
    },
  };
}
