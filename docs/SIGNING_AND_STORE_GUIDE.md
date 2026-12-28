# Signing & Store Publishing Guide

All CI/CD hooks for signed **Android (`.apk` + `.aab`)**, **Windows (`.exe`)**, and **macOS (`.dmg`)** builds are already wired into [.github/workflows/release.yml](../.github/workflows/release.yml). Add the GitHub Repository Secrets below whenever you are ready to ship signed builds.

---

## 1. Android (Google Play Store `.aab` & Signed `.apk`)

### 1.1 Generate an Upload Keystore (Keep Safe, Never Commit)
```bash
keytool -genkeypair -v \
  -keystore savage-release.jks \
  -alias savage-key \
  -keyalg RSA -keysize 2048 -validity 10000
```

### 1.2 Base64-Encode the Keystore for GitHub Secrets
```powershell
# Windows PowerShell
[Convert]::ToBase64String([IO.File]::ReadAllBytes("savage-release.jks")) | Set-Clipboard
```
```bash
# macOS / Linux
base64 -w 0 savage-release.jks   # or `base64 -i savage-release.jks` on macOS
```

### 1.3 Add GitHub Actions Secrets
In **GitHub → Settings → Secrets and variables → Actions**, add:
- `ANDROID_KEYSTORE_BASE64`: Base64 string from step 1.2
- `ANDROID_KEYSTORE_PASSWORD`: Your keystore password
- `ANDROID_KEY_ALIAS`: `savage-key`
- `ANDROID_KEY_PASSWORD`: Your key password

Once set, pushing any `v*` tag automatically builds both a signed `.apk` and a Play Store `.aab` (`bundleRelease`).

### 1.4 Google Play Console Checklist
- **App ID:** `com.savageaifriend.app`
- **Permissions declared:** `INTERNET`, `RECORD_AUDIO` (Live Voice & Dictation), `POST_NOTIFICATIONS` (opt-in Daily Roast Reminders).
- **Data Safety disclosure:** Chat history and API keys are stored locally on-device; user prompts and audio are sent only to the configured AI endpoint (Google Gemini or your hosted server) when the user initiates a chat or voice session.

---

## 2. Windows (Authenticode `.exe`)

Add these GitHub Secrets to eliminate Windows Defender SmartScreen warnings:
- `WIN_CSC_LINK`: Base64-encoded `.pfx` code-signing certificate
- `WIN_CSC_KEY_PASSWORD`: Certificate password

---

## 3. macOS (Developer ID + Notarization `.dmg`)

Add these GitHub Secrets to pass macOS Gatekeeper cleanly:
- `MAC_CSC_LINK`: Base64-encoded Developer ID Application `.p12` certificate
- `MAC_CSC_KEY_PASSWORD`: `.p12` password
- `APPLE_ID`: Apple Developer email
- `APPLE_APP_SPECIFIC_PASSWORD`: App-specific password from `appleid.apple.com`
- `APPLE_TEAM_ID`: 10-character Apple Team ID
