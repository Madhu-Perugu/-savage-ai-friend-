# Desktop Packaging Assessment

**Status:** Phase 1 Assessment (No implementation changes made)  
**Target Application:** Savage AI Friend (`metadata.json`: `"Savage AI Friend"`)

---

## 1. Existing Frontend & Backend Architecture Audit

An inspection of the current repository reveals a tightly coupled, single-origin web application served by a Node.js/Express backend:

### 1.1 Frontend Architecture (`src/`)
- **Framework & Build Tooling:** React 19 (`react@^19.0.1`), TypeScript (`^7.0.2`), Tailwind CSS v4 (`@tailwindcss/vite@^4.3.3`), and Vite 8 (`vite@^8.3.0`).
- **Asset Handling (`vite.config.ts`, `src/data/personas.ts`):**
  - Persona avatars are referenced via root-relative paths (e.g., `/src/assets/images/avatar_savage_1795583442395.jpg`).
  - `vite.config.ts` includes a custom `copy-unbundled-src-assets` plugin that copies `src/assets` to `dist/src/assets` during `vite build` so those root-relative URLs resolve in production.
- **API & Real-Time Communication:**
  - **Text Chat (`src/App.tsx`):** `POST /api/chat` using `fetch` with Server-Sent Events (`text/event-stream`).
  - **Live Voice (`src/hooks/useLiveVoice.ts`):** Connects via `getWebSocketUrl("/api/live")` (`src/utils/audio.ts`), which derives `ws://` or `wss://` from `window.location.host`. Captures microphone input via Web Audio API (`AudioContext`, `MediaStream`, `ScriptProcessorNode`, `AnalyserNode`), resamples to 16 kHz 16-bit PCM, and plays back 24 kHz 16-bit PCM via `AudioBufferSourceNode`.
  - **Voice Dictation (`src/hooks/useVoiceDictation.ts`):** Connects via `getWebSocketUrl("/api/transcribe")` and streams 16 kHz PCM audio.
- **Client Persistence (`src/utils/storage.ts`):**
  - All user state is currently stored in browser `localStorage` under four keys:
    - `savage_ai_friend_threads_v1`
    - `savage_ai_friend_active_thread_v1`
    - `savage_ai_friend_mode_v1`
    - `savage_ai_friend_saved_roasts_v1`
- **Permissions (`metadata.json`):** Declares `"requestFramePermissions": ["microphone"]`.

### 1.2 Backend Architecture (`server.ts`)
- **Runtime & Dependencies:** Node.js + Express (`^4.21.2`), `ws` (`^8.23.0`), `@google/genai` (`^3.6.1`), and `dotenv` (`^17.2.3`). `esbuild` (`^0.25.0`) and `tsx` (`^4.21.0`) are in `devDependencies`.
- **Endpoints:**
  - `GET /api/health` — returns model metadata (`gemini-3.1-flash-lite`, `gemini-3.8-live`, `gemini-3.5-transcribe-live`).
  - `POST /api/chat` — streams text responses via `ai.models.generateContentStream`.
  - `WS /api/live` — proxies bidirectional audio to Gemini Live (`ai.live.connect`).
  - `WS /api/transcribe` — proxies real-time speech-to-text to Gemini Live.
- **Static Serving & Binding:**
  - When `NODE_ENV === "production"`, `server.ts` serves `dist/` via `express.static` with an SPA fallback to `dist/index.html`.
  - Currently binds to `0.0.0.0` on `process.env.PORT || 3000`.
- **Credential Handling:**
  - `getGeminiClient()` reads `process.env.GEMINI_API_KEY` and rejects the placeholder `"MY_GEMINI_API_KEY"`.
  - `classifyGeminiError()` surfaces messages referencing `"Settings > Secrets"`, which assumes the AI Studio hosting environment.

### 1.3 Key Packaging Implications from the Codebase
1. **Node.js Backend Dependency:** `@google/genai` (including its `ai.live.connect` WebSocket client) and `ws` run in Node.js. Keeping this backend avoids rewriting complex Gemini Live audio/transcription proxying.
2. **Audio & WebSocket Consistency:** Both Live Voice and Dictation rely heavily on Web Audio API (`getUserMedia`, `AudioContext`, `ScriptProcessorNode`, `AnalyserNode`) and WebSockets. Cross-platform WebView differences (especially Linux WebKitGTK and macOS WKWebView) directly affect audio reliability.
3. **Origin-Dependent `localStorage` & Root-Relative Assets:** Serving `dist/` over `http://127.0.0.1:<port>` (or a custom scheme) keeps `/src/assets/...` working without rewriting asset imports, but an ephemeral port changes `window.location.origin` on every launch and would orphan `localStorage` data unless migrated to disk-backed storage.

---

## 2. Packaging Options Evaluated

### Option A: Electron (Recommended)
- **How it works:** Bundles Chromium + Node.js in a single cross-platform desktop shell, packaged with `electron-builder` or Electron Forge.
- **Fit with Savage AI Friend:**
  - The existing `server.ts` (compiled to JS via `esbuild`, which is already in `devDependencies`) can run directly inside Electron's Node.js main process (or as a managed child process) with zero language rewrites.
  - Bundling Chromium guarantees identical Web Audio API, `getUserMedia`, `AudioContext`, SSE (`fetch` streaming), and WebSocket behavior across Windows, macOS, and Linux.
  - Native OS integration via `safeStorage` (for encrypting the user's Gemini API key) and `app.getPath("userData")` (for local conversation persistence).
  - First-class support for `.exe` (NSIS), `.dmg`, `.AppImage`, code signing, notarization, and auto-updates via `electron-updater` + GitHub Releases.
- **Trade-offs:**
  - Larger installer (~85–120 MB) and higher idle RAM (~120–200 MB) due to embedded Chromium.

### Option B: Tauri v2
- **How it works:** Rust-based shell using the OS-provided WebView (WebView2 on Windows, WKWebView on macOS, WebKitGTK on Linux).
- **Fit with Savage AI Friend:**
  - Because `server.ts` depends on Node.js (`express`, `ws`, `@google/genai`), Tauri requires either:
    1. **Node.js Sidecar:** Bundling a standalone Node.js binary + compiled `server.js` alongside the Rust binary, increasing complexity, IPC/lifecycle management, and binary size (partially negating Tauri's size advantage).
    2. **Full Rust Rewrite:** Rewriting Express routes, SSE streaming, and Gemini Live WebSocket proxying in Rust (`tokio-tungstenite`, `reqwest`), which duplicates backend logic and loses official `@google/genai` SDK support.
  - **WebView Fragmentation Risk:** WebKitGTK (Linux) and WKWebView (macOS) have historically inconsistent `getUserMedia` / `AudioContext` / `ScriptProcessorNode` behavior compared to Chromium, creating high QA risk for Live Voice and Dictation.
- **Trade-offs:**
  - Smaller installers (~10–20 MB without Node sidecar; ~45–65 MB with Node sidecar) and lower idle RAM, but significantly higher engineering and maintenance cost for this specific codebase.

### Option C: Other Approaches (Evaluated & Ruled Out)
- **NW.js:** Similar footprint to Electron, but smaller ecosystem, weaker auto-updater/signing tooling, and less active maintenance.
- **Neutralinojs:** Lightweight WebView wrapper, but lacks a built-in Node.js runtime (requires external sidecar) and has minimal built-in auto-update/signing pipelines.
- **PWA / Browser-Only:** Cannot ship as `.exe` / `.dmg` / `.AppImage` via GitHub Releases and cannot securely host the Node.js Express + `@google/genai` backend locally without requiring users to install Node.js and run terminal commands.

---

## 3. Comparison Matrix

| Criterion | Electron (`electron-builder`) | Tauri v2 (with Node Sidecar) | Tauri v2 (Rust Rewrite) |
| :--- | :--- | :--- | :--- |
| **Backend Reuse (`server.ts`)** | **100% reuse** (native Node.js) | High reuse, but needs sidecar lifecycle | **0% reuse** (full rewrite) |
| **`@google/genai` SDK Support** | Native | Native (via sidecar) | None (manual HTTP/WS) |
| **Web Audio / Live Voice Reliability** | **Consistent (Chromium everywhere)** | Varies (WebView2 / WKWebView / WebKitGTK) | Varies (OS WebViews) |
| **Windows (`.exe`), macOS (`.dmg`), Linux (`.AppImage`)** | Mature, single-config | Supported | Supported |
| **Secure Key Storage** | Built-in `safeStorage` | Requires Rust keyring plugin | Requires Rust keyring plugin |
| **Auto-Update Ecosystem** | Mature (`electron-updater` + GitHub) | Built-in updater | Built-in updater |
| **Approx. Installer Size** | ~85–120 MB | ~45–70 MB | ~10–20 MB |
| **Migration Effort** | **Low** | Medium–High | Very High |

---

## 4. Recommendation

**Recommended Approach:** **Electron with `electron-builder`**.

### Justification
1. **Zero Backend Rewrite:** `server.ts` already implements the Express server, SSE `/api/chat` streaming, and `/api/live` + `/api/transcribe` WebSocket proxies using `@google/genai`. Electron runs Node.js natively, allowing the entire backend to run in-process.
2. **Guaranteed Audio & Streaming Parity:** Savage AI Friend's core differentiators—real-time bidirectional Live Voice and Voice Dictation—depend on Web Audio APIs and WebSockets. Electron's uniform Chromium runtime eliminates OS-specific WebView audio bugs.
3. **End-to-End Release Tooling:** `electron-builder` + `electron-updater` directly support `.exe` (NSIS), `.dmg`, `.AppImage`, code signing, notarization, and GitHub Releases out of the box.

---

## 5. How the Express Backend & Gemini Integration Operate in Electron

When packaged as an Electron application (in a future implementation phase):

1. **Bundling the Backend:**
   - `esbuild` (already present in `package.json` `devDependencies`) compiles `server.ts` into a production bundle (e.g., `dist-server/server.cjs` or `.mjs`) alongside `vite build` output in `dist/`.
2. **Loopback-Only Binding & Ephemeral Port:**
   - Instead of `server.listen(PORT, "0.0.0.0")`, the desktop server MUST bind exclusively to `127.0.0.1` (loopback) on an available port (e.g., `port 0` / dynamically assigned) so other devices on the local network cannot access `/api/chat` or `/api/live`.
   - Electron's `BrowserWindow` loads `http://127.0.0.1:<assigned_port>`, keeping `fetch("/api/chat")`, `getWebSocketUrl("/api/live")`, and `/src/assets/images/...` working without modifying frontend URL logic.
3. **Local Request Authentication:**
   - On startup, Electron generates a random per-session secret token and passes it to the renderer (via preload/custom header or query/cookie) so local processes on the same machine cannot trivially abuse the loopback Express API.
4. **API Key Injection:**
   - Electron decrypts the user's stored Gemini API key using `safeStorage` and supplies it to the backend in memory (not via a plaintext `.env` file), replacing the current AI Studio `"Settings > Secrets"` error copy in `classifyGeminiError()` with a prompt to open the desktop app's API Key Settings.
5. **Lifecycle Management:**
   - The Express `http.Server` and `WebSocketServer` instances (`liveWss`, `transcribeWss`) are gracefully closed on Electron's `before-quit` event so no orphaned processes or open sockets remain.
