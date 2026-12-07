# Release Engineering Plan

**Status:** Phase 1 Assessment (No implementation changes made)  
**Workflow Target:** `Git tag → Automated build → Platform-specific installers → GitHub Release → User downloads and installs`

---

## 1. Version Management (Semantic Versioning)

### 1.1 `package.json` Metadata Prerequisites
Currently, `package.json` has `"name": "react-example"`, `"private": true`, and `"version": "0.0.0"`. Before the first desktop release, `package.json` should be updated with:
- `"name": "savage-ai-friend"` (and Electron `appId`, e.g., `com.savageaifriend.app`)
- `"version": "0.1.0"` (initial public beta) or `"1.0.0"` (first stable release)
- `"description"`, `"license"`, `"author"`, and `"repository"` fields

### 1.2 SemVer Policy (`MAJOR.MINOR.PATCH`)
- **MAJOR (`X.0.0`):** Breaking changes to local data schema without automatic migration, major architectural/UX overhauls, or dropped OS support.
- **MINOR (`0.X.0`):** New features (e.g., new persona modes, export/import tools, model upgrades) in a backwards-compatible manner.
- **PATCH (`0.0.X`):** Bug fixes, security patches, dependency updates, and prompt/audio stability fixes.
- **Pre-releases (`vX.Y.Z-alpha.N`, `vX.Y.Z-beta.N`, `vX.Y.Z-rc.N`):** Published as **GitHub Pre-releases** and routed to the `beta`/`alpha` update channel so `stable` users are unaffected.

### 1.3 Tag-to-Version Parity
- Releases are triggered by pushing an annotated Git tag matching `v*` (e.g., `v1.0.0`).
- CI verifies that the tag version (stripping leading `v`) **exactly matches** `package.json`'s `"version"` field before building installers, preventing mismatched updater metadata.

---

## 2. Automated Builds with GitHub Actions

### 2.1 Workflow Triggers
1. **Pull Requests / `main` Pushes (`ci.yml`):**
   - Runs `tsc --noEmit` (`npm run lint`), `vite build` (`npm run build`), backend bundle check, and unsigned packaging dry-run to catch packaging regressions early.
2. **Release Tags (`release.yml` on `push: tags: ['v*']`):**
   - Runs full cross-platform build, optional code signing/notarization, checksum generation, and GitHub Release publishing.

### 2.2 Cross-Platform Build Matrix
| Runner | Target Output | Signing / Notarization |
| :--- | :--- | :--- |
| `windows-latest` | `.exe` (NSIS), `.blockmap`, `latest.yml` | Authenticode (`CSC_LINK`, `CSC_KEY_PASSWORD`) |
| `macos-latest` | `.dmg`, `.zip`, `.blockmap`, `latest-mac.yml` | Apple Developer ID + `notarytool` (`CSC_LINK`, `APPLE_ID`, `APPLE_APP_SPECIFIC_PASSWORD`, `APPLE_TEAM_ID`) |
| `ubuntu-latest` | `.AppImage`, `latest-linux.yml` | GPG / `SHA256SUMS.txt` |

### 2.3 Pipeline Stages per Runner
1. **Checkout & Version Check:** `actions/checkout@v4`; assert `GITHUB_REF_NAME == "v" + package.json.version`.
2. **Toolchain Setup:** `actions/setup-node@v4` (Node 22 LTS, matching `@types/node@^22.14.0`) with dependency caching.
3. **Install Dependencies:** `npm ci` (or `bun install --frozen-lockfile` matching `bun.lock`).
4. **Typecheck & Build Frontend:**
   - `npm run lint` (`tsc --noEmit`)
   - `npm run build` (`vite build`, producing `dist/` including `dist/src/assets` via `copy-unbundled-src-assets`)
5. **Bundle Backend:**
   - Compile `server.ts` via `esbuild` into the Electron backend bundle (excluding `devDependencies` / Vite dev middleware in production).
6. **Package Installers:**
   - Run `electron-builder --publish never` (building artifacts into `release/`).
   - Ensure `.env` / `.env.local` are **never** present in the workspace or packaging inputs.
7. **Upload Runner Artifacts:**
   - Upload each OS's installers and `latest*.yml` to workflow artifacts.
8. **Publish GitHub Release (Final Job, `needs: build`):**
   - Download all platform artifacts.
   - Generate `SHA256SUMS.txt` covering all `.exe`, `.dmg`, `.zip`, and `.AppImage` files.
   - Create/update the GitHub Release for the tag (`softprops/action-gh-release` or `gh release create`), marking `prerelease: true` automatically if the tag contains `-` (e.g., `-beta.1`).

### 2.4 Required GitHub Repository Secrets
- `GITHUB_TOKEN` (built-in, `contents: write` permission for publishing releases)
- **Windows (when signing enabled):** `WIN_CSC_LINK` (base64 PFX), `WIN_CSC_KEY_PASSWORD`
- **macOS (when signing enabled):** `MAC_CSC_LINK` (base64 `.p12`), `MAC_CSC_KEY_PASSWORD`, `APPLE_ID`, `APPLE_APP_SPECIFIC_PASSWORD`, `APPLE_TEAM_ID`
- Signing steps should be gated on secret presence so forks and early unsigned builds still succeed cleanly.

---

## 3. GitHub Releases & Downloadable Assets

Each release `vX.Y.Z` publishes the following assets:

| Asset | Purpose |
| :--- | :--- |
| `Savage-AI-Friend-Setup-X.Y.Z.exe` | Windows installer (NSIS) |
| `Savage-AI-Friend-Setup-X.Y.Z.exe.blockmap` | Windows differential auto-update map |
| `latest.yml` | Windows `electron-updater` manifest (SHA-512) |
| `Savage-AI-Friend-X.Y.Z-universal.dmg` | macOS drag-and-drop installer |
| `Savage-AI-Friend-X.Y.Z-universal-mac.zip` | macOS archive required by `electron-updater` |
| `Savage-AI-Friend-X.Y.Z-universal-mac.zip.blockmap` | macOS differential auto-update map |
| `latest-mac.yml` | macOS `electron-updater` manifest (SHA-512) |
| `Savage-AI-Friend-X.Y.Z.AppImage` | Linux portable executable |
| `latest-linux.yml` | Linux `electron-updater` manifest (SHA-512) |
| `SHA256SUMS.txt` | User-verifiable SHA-256 checksums for all installers |

---

## 4. Release Checklist & Rollback Policy

### 4.1 Pre-Tag Checklist
1. Confirm `package.json` version is bumped according to SemVer and `CHANGELOG.md` is updated.
2. Verify `npm run lint` and `npm run build` pass cleanly.
3. Verify no `.env` files, API keys, or test credentials are tracked or packaged.
4. Smoke-test on at least one desktop target: first-run API key prompt, `/api/chat` streaming, `/api/live` microphone voice call, `/api/transcribe` dictation, and restart persistence of threads/saved roasts.
5. Create and push annotated tag: `git tag -a vX.Y.Z -m "Release vX.Y.Z" && git push origin vX.Y.Z`.

### 4.2 Rollback & Hotfix Policy
- **Never** overwrite or mutate binaries attached to an already-published `vX.Y.Z` tag (doing so breaks cached `SHA256SUMS.txt` and `electron-updater` SHA-512 verification).
- If a critical regression is discovered after release:
  1. Mark the broken GitHub Release as **Pre-release** or add a warning banner at the top of its release notes (or unpublish if immediately caught) so `electron-updater` stops offering it as `latest`.
  2. Ship the fix as a new patch release (`vX.Y.(Z+1)`).
