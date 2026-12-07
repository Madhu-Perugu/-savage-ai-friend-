# Distribution Strategy

**Status:** Phase 1 Assessment (No implementation changes made)  
**Recommended Runtime:** Electron + `electron-builder` (see [DESKTOP_PACKAGING_ASSESSMENT.md](./DESKTOP_PACKAGING_ASSESSMENT.md))

---

## 1. Distribution Targets

Savage AI Friend will be distributed as native desktop installers/packages via GitHub Releases and linked from the project website:

| Platform | Target Format | Architecture | Notes |
| :--- | :--- | :--- | :--- |
| **Windows** | `.exe` (NSIS Installer) | `x64` (and `arm64` optional) | Standard Windows wizard installer (`perMachine` or `perUser` selectable), Start Menu & Desktop shortcuts, clean uninstaller. |
| **macOS** | `.dmg` (Disk Image) + `.zip` (for auto-updater) | `universal` (`x64` + `arm64`) or separate `arm64`/`x64` | Drag-to-Applications `.dmg` for initial install; `.zip` is required alongside `.dmg` by `electron-updater` for background updates. |
| **Linux** | `.AppImage` | `x86_64` | Portable single-file executable requiring no root privileges or distro-specific packaging; integrates with desktop environments via `AppImageLauncher` or `.desktop` entry. |

---

## 2. Secure API Credential Configuration (End Users)

### 2.1 Strict Non-Bundling Rule
- **Never** bundle a developer `GEMINI_API_KEY`, `.env` file, or default quota key into distributed binaries, ASAR archives, or frontend bundles (`VITE_*`).
- `.env` and `.env.local` must remain excluded from `electron-builder` `files` patterns.
- Distributed frontend code (`dist/`) must never contain or read any API key directly.

### 2.2 Bring-Your-Own-Key (BYOK) Onboarding & Storage
1. **First-Run Setup & Settings Modal:**
   - On first launch (or when `GEMINI_API_KEY` is unset), the app presents an in-app **API Key Setup** dialog explaining how to obtain a Gemini API key from Google AI Studio.
   - Users can update, test, or clear their key at any time from **Settings → API Key**.
2. **Encrypted OS Keychain Storage (`safeStorage`):**
   - When the user submits a key, the renderer sends it over a restricted Electron IPC channel (`contextBridge`) to the main process.
   - The main process encrypts the key using Electron's `safeStorage.encryptString()` (backed by **DPAPI** on Windows, **Keychain** on macOS, and **libsecret / gnome-keyring / kwallet** on Linux) and writes the encrypted blob to `<userData>/secrets.bin` (never to `localStorage` or plaintext JSON).
   - If `safeStorage.isEncryptionAvailable()` is `false` (e.g., minimal Linux desktop without a keyring daemon), the app must warn the user explicitly before falling back or refusing persistence rather than silently storing plaintext.
3. **In-Memory Backend Injection:**
   - The decrypted key is held only in main-process / local Express server memory and passed to `GoogleGenAI({ apiKey })` in `server.ts`.
   - `classifyGeminiError()` in `server.ts` will be updated so `"Settings > Secrets"` messages direct desktop users to the app's **API Key Settings** panel.

---

## 3. Application Configuration & Local Data Storage

### 3.1 Why Current `localStorage` Must Be Replaced
Currently, `src/utils/storage.ts` stores threads, active thread ID, active mode, and saved roasts in browser `localStorage`. In a packaged desktop app:
- `localStorage` is scoped to `http://127.0.0.1:<port>`. If the embedded Express server binds to an ephemeral port (`port 0`), the origin changes on every launch and **all conversation history would disappear**.
- `localStorage` is unencrypted and capped at ~5–10 MB.

### 3.2 Target Storage Layout (`app.getPath("userData")`)
All persistent data will live in the OS-standard application data directory:
- **Windows:** `%APPDATA%\Savage AI Friend\`
- **macOS:** `~/Library/Application Support/Savage AI Friend/`
- **Linux:** `~/.config/Savage AI Friend/`

Directory structure:
```text
<userData>/
├── config.json          # Non-sensitive preferences (activeMode, updateChannel, windowBounds)
├── secrets.bin          # OS-encrypted Gemini API key (via Electron safeStorage)
└── data/
    ├── threads.json     # Conversation threads & messages (atomic write via temp file + rename)
    └── saved_roasts.json# Bookmarked roasts
```

### 3.3 Protecting User Conversation History
- **File Permissions:** Restrict `userData` files to the current user (`0600` on macOS/Linux).
- **Atomic Writes:** Write to `<file>.tmp` and rename to prevent JSON corruption on unexpected shutdown or crash.
- **No Telemetry / No Cloud Sync by Default:** Conversation history stays strictly local on the user's machine; only active prompt context (`MAX_HISTORY_MESSAGES = 10` / `MAX_LIVE_CONTEXT_MESSAGES = 6`) is sent to the Gemini API when the user sends a message or starts a voice session.
- **In-App Controls:** Retain clear thread deletion and add an **Export / Clear All Local Data** option in Settings.

---

## 4. Application Signing & Platform Security Requirements

### 4.1 Code Signing & OS Trust
| Platform | Requirement | Impact if Signed | Impact if Unsigned (Initial OSS Phase) |
| :--- | :--- | :--- | :--- |
| **Windows** | Authenticode Certificate (OV/EV or Azure Trusted Signing) | Clean install; builds SmartScreen reputation. | Windows Defender SmartScreen shows *"Windows protected your PC"* ("More info → Run anyway"). |
| **macOS** | Apple Developer ID Application cert + Hardened Runtime + `notarytool` notarization + stapling | Smooth Gatekeeper launch from `.dmg`. | Gatekeeper blocks launch until user right-clicks → Open or allows in System Settings → Privacy & Security. |
| **Linux** | GPG-detached signature + `SHA256SUMS.txt` | Users can cryptographically verify `.AppImage`. | Standard `.AppImage` behavior (`chmod +x` and run). |

### 4.2 macOS Microphone & Hardened Runtime Entitlements
Because Savage AI Friend uses Live Voice and Voice Dictation (`metadata.json`: `"requestFramePermissions": ["microphone"]`), macOS builds require:
- `Info.plist`: `NSMicrophoneUsageDescription` explaining microphone usage for Live Voice and Dictation.
- `entitlements.mac.plist` (for Hardened Runtime):
  - `com.apple.security.device.audio-input` (`true`)
  - `com.apple.security.cs.allow-jit` / V8 entitlements required by Electron.

### 4.3 Electron Runtime Hardening
- `BrowserWindow` `webPreferences`:
  - `contextIsolation: true`
  - `nodeIntegration: false`
  - `sandbox: true`
- **Permission Handler:** Explicitly allow `media` (microphone) only for the local app origin (`http://127.0.0.1:<port>`) and deny all other permission requests (geolocation, notifications, external popups).
- **Navigation & External Links:** Block arbitrary navigation inside the app window; open external URLs (e.g., Google AI Studio key link, GitHub Releases) in the user's default system browser via `shell.openExternal()` after validating `https:` scheme.
- **Loopback Isolation:** Express server binds strictly to `127.0.0.1` (never `0.0.0.0`).

---

## 5. Automatic Update Notifications & Secure Update Delivery

### 5.1 Delivery Mechanism
- Use `electron-updater` configured with the **GitHub Releases** provider.
- `electron-builder` automatically generates `latest.yml` (Windows), `latest-mac.yml` (macOS), and `latest-linux.yml` (Linux) alongside `.blockmap` files for differential updates.

### 5.2 User-Controlled Update UX
- Check for updates on startup (after window ready, non-blocking) and optionally via **Help / Settings → Check for Updates**.
- **Never force-restart** during an active chat stream or Live Voice session:
  - Notify the user via a non-intrusive banner (*"Update vX.Y.Z available — Download"* or *"Ready to install on restart"*).
  - Support `stable` (default) and optional `beta` update channels.

### 5.3 Update Authenticity & Integrity
- `electron-updater` verifies **SHA-512** checksums from `latest*.yml` before applying any update.
- On Windows and macOS, `electron-updater` also verifies code signatures against the publisher certificate before replacing the binary (unsigned builds cannot securely auto-replace on macOS and should fall back to notifying the user with a direct GitHub Release link).
- Every GitHub Release publishes a `SHA256SUMS.txt` file for manual verification.

---

## 6. End-User Installation & Upgrade Instructions (Template)

> *To be included in `README.md` and GitHub Release notes once builds are active.*

### Installation
1. Go to the **GitHub Releases** page and download the installer for your OS:
   - **Windows:** `Savage-AI-Friend-Setup-<version>.exe` — run the installer and follow the prompts.
   - **macOS:** `Savage-AI-Friend-<version>.dmg` — open the `.dmg` and drag **Savage AI Friend** into **Applications**.
   - **Linux:** `Savage-AI-Friend-<version>.AppImage` — run `chmod +x Savage-AI-Friend-*.AppImage` and launch it.
2. Launch **Savage AI Friend**.
3. On first launch, enter your **Gemini API Key** when prompted (stored encrypted in your OS keychain).

### Upgrading
- **Automatic (Windows/macOS/Linux AppImage):** When a new version is available, click **Update** in the in-app banner and restart when ready. Your conversations and API key in your user data folder are preserved.
- **Manual:** Download the latest installer from GitHub Releases and install over the existing version; local data in `<userData>` is retained across upgrades.
