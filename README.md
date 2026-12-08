# Savage AI Friend

A sharp-witted, dark-themed AI chatbot and live voice companion that humorously roasts your excuses and challenges lazy decisions across **Savage**, **Friendly**, and **Ruthless Mentor** modes.

---

## Desktop Installation (End Users)

1. Download the latest installer for your operating system from the **GitHub Releases** page:
   - **Windows:** `Savage-AI-Friend-Setup-<version>.exe` — Run the installer and follow the setup wizard.
   - **macOS:** `Savage-AI-Friend-<version>-universal.dmg` — Open the `.dmg` and drag **Savage AI Friend** into **Applications**.
   - **Linux:** `Savage-AI-Friend-<version>.AppImage` — Make it executable (`chmod +x Savage-AI-Friend-*.AppImage`) and run it.
2. Launch **Savage AI Friend**.
3. On first launch, open **Settings & API Key** (or follow the first-run prompt) and enter your **Gemini API Key** from [Google AI Studio](https://aistudio.google.com/apikey).
   - Your key is encrypted using your operating system's keychain (Windows DPAPI, macOS Keychain, or Linux `libsecret`) and is never bundled or transmitted anywhere except Google's Gemini API.

### Upgrading

- **In-App Updates:** When a new release is available, Savage AI Friend notifies you with a banner so you can download and restart when convenient (without interrupting active chats or voice calls).
- **Manual Upgrade:** Download and install the newest release from GitHub Releases; your conversation history and saved roasts in your user data directory are preserved.

### Verifying Downloads

Every GitHub Release includes a `SHA256SUMS.txt` file. You can verify your download checksum before installing:

```bash
# macOS / Linux
shasum -a 256 -c SHA256SUMS.txt --ignore-missing
```

```powershell
# Windows (PowerShell)
Get-FileHash .\Savage-AI-Friend-Setup-*.exe -Algorithm SHA256
```

---

## Local Development

### Web Development Server

```bash
cp .env.example .env
# Add your GEMINI_API_KEY in .env
npm install
npm run dev
```

### Desktop (Electron) Development & Packaging

```bash
npm run build
npm run build:electron
npm run desktop:start
```

To build platform installers locally (into `release/`):

```bash
npm run dist:win    # Windows .exe (NSIS)
npm run dist:mac    # macOS .dmg + .zip
npm run dist:linux  # Linux .AppImage
```

---

## Architecture & Release Docs

- [Desktop Packaging Assessment](docs/DESKTOP_PACKAGING_ASSESSMENT.md)
- [Distribution Strategy](docs/DISTRIBUTION_STRATEGY.md)
- [Release Engineering Plan](docs/RELEASE_ENGINEERING.md)
