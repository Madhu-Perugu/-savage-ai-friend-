# Hosted Backend Deployment Guide (Render & Cloud Run)

Deploy `server.ts` so **Android** and **Desktop** users can chat immediately without entering their own API key.

---

## Option A: Deploy to Render (1-Click Blueprint)

1. Push your repo to GitHub (already done).
2. Open [Render Dashboard](https://dashboard.render.com) → **New +** → **Blueprint** and select `Madhu-Perugu/-savage-ai-friend-`.
3. Render reads [render.yaml](../render.yaml) and prompts you for secrets:
   - **OmniRoute (for Text Chat):**
     - `OMNIROUTE_BASE_URL` (e.g. `https://your-omniroute-host/v1`)
     - `OMNIROUTE_API_KEY` (your OmniRoute token)
     - `OMNIROUTE_MODEL` (e.g. `auto` or a specific model ID)
   - **Gemini (for Live Voice & Dictation, or fallback):**
     - `GEMINI_API_KEY`
4. Deploy and copy your Render URL (e.g. `https://savage-ai-friend-api.onrender.com`).
5. Verify `/api/health` returns `{"ok": true, "hasApiKey": true, ...}`.

---

## Option B: Deploy to Google Cloud Run

```bash
gcloud run deploy savage-ai-friend-api \
  --source . \
  --region us-central1 \
  --allow-unauthenticated \
  --set-env-vars "NODE_ENV=production,ALLOWED_ORIGIN=*,RATE_LIMIT_PER_MIN=60,OMNIROUTE_MODEL=auto" \
  --set-secrets "GEMINI_API_KEY=GEMINI_API_KEY:latest,OMNIROUTE_API_KEY=OMNIROUTE_API_KEY:latest"
```

---

## Connect Your Android & Desktop Apps

- **Instant (no rebuild):** Open **Settings & API Key → Hosted Backend URL** in the app and paste your deployed URL.
- **Baked into releases:** Set `VITE_BACKEND_URL=https://your-deployed-url` when running `npm run build` / `npm run android:sync` so end users connect automatically with zero setup.
