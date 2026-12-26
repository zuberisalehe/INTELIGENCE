# Smart Crop Advisor (*Mshauri wa Mazao*)

Public AI-powered crop symptom and preliminary advisory web application built for smallholder farmers in clear, everyday Swahili (`Kiswahili rahisi`) on a **`$0/month` free-tier architecture**.

## Architecture Overview

- **Frontend (`frontend/public/`)**: Lightweight, mobile-first HTML5/CSS/ES-Module UI (`< 50 KB`) hosted on **Firebase Hosting (Spark Plan)**. Features 1-tap crop/region/symptom chips, live Swahili validation, silent backend wake-up, interactive field action checklist, and 10-item history persistence in **Cloud Firestore** (with automatic `localStorage` fallback).
- **Backend (`backend/main.py`)**: **Python FastAPI** service hosted on **Render Free** (or **Vercel Hobby**). Enforces strict CORS, Swahili input validation, per-IP sliding-window rate limiting, 24-hour normalized TTL caching (to save Groq quotas and return repeat queries in `< 150ms`), and server-side calls to **Groq API** (`openai/gpt-oss-120b` + fallback model) keeping `GROQ_API_KEY` completely hidden from browsers and Git.
- **Zero-Cold-Start Alternative (`cloudflare-worker/`)**: Optional **Cloudflare Worker** (`~0ms` cold start, `100,000 req/day` free) implementing the exact same `/health` and `/advise` contract if you want to eliminate container spin-down delays altogether.

## Project Structure

```text
crop/
├── backend/
│   ├── main.py               # FastAPI service (/health, POST /advise, cache, rate limit)
│   ├── requirements.txt      # Production dependencies
│   ├── requirements-dev.txt  # Test dependencies (pytest, httpx)
│   ├── .env.example          # Environment variable template
│   ├── vercel.json           # Optional Vercel Hobby Python deployment config
│   └── tests/
│       └── test_main.py      # Automated API unit & integration tests
├── cloudflare-worker/        # Optional zero-cold-start Edge API proxy
│   ├── wrangler.toml
│   └── src/index.js
├── frontend/
│   ├── firebase.json         # Firebase Hosting & Firestore config
│   ├── firestore.rules       # Hardened schema & size-limited Firestore rules
│   └── public/
│       ├── index.html        # Mobile-first Swahili UI
│       ├── styles.css        # Sunlit high-contrast responsive theme
│       ├── config.js         # API URL & Firebase public config placeholders
│       └── app.js            # Guided UX, cold-start progress, Firestore history
├── render.yaml               # Render Free 1-click blueprint
└── README.md
```

## Local Development & Testing

### 1. Run Backend Locally
```powershell
cd C:\Users\Dell\OneDrive\Desktop\mayonga\crop\backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements-dev.txt
copy .env.example .env
# Edit .env and add your real GROQ_API_KEY
uvicorn main:app --reload --port 8000
```
Verify health endpoint:
```powershell
curl http://127.0.0.1:8000/health
# Expected: {"status":"ok"}
```

### 2. Run Automated Tests
```powershell
cd C:\Users\Dell\OneDrive\Desktop\mayonga\crop\backend
.\.venv\Scripts\python.exe -m pytest -v
```

### 3. Run Frontend Locally
Open a second terminal (from `frontend/public`, `config.js` automatically targets `http://127.0.0.1:8000` on `localhost`):
```powershell
cd C:\Users\Dell\OneDrive\Desktop\mayonga\crop\frontend\public
python -m http.server 5500
```
Open `http://127.0.0.1:5500` in your browser or mobile device emulator.

---

## `$0/month` Production Deployment Guide

### Step 1: Create a Free Groq API Key
1. Sign in to [Groq Console](https://console.groq.com/) and create an API key.
2. Check your active free-tier quotas under **Settings → Limits** (`console.groq.com/settings/limits`).
3. Never commit this key to Git or copy it into `frontend/`.

### Step 2: Deploy Python FastAPI Backend on Render Free
1. Push this `crop/` repository to GitHub (confirm `.env` is ignored).
2. In **Render Dashboard → New → Web Service**, select your repository (or import `render.yaml`):
   - **Runtime:** Python 3
   - **Root Directory:** `backend`
   - **Build Command:** `pip install -r requirements.txt`
   - **Start Command:** `uvicorn main:app --host 0.0.0.0 --port $PORT`
   - **Instance Type:** Free (`$0/month`)
3. Add **Environment Variables**:
   - `GROQ_API_KEY` = `<your-groq-key>`
   - `GROQ_MODEL` = `openai/gpt-oss-120b`
   - `GROQ_FALLBACK_MODEL` = `openai/gpt-oss-20b`
   - `ALLOWED_ORIGINS` = `http://localhost:5000` *(update with your Firebase Hosting URLs in Step 4)*
4. Wait until **Live** and confirm `https://<your-render-service>.onrender.com/health` returns `{"status":"ok"}`.

> **Cold-Start Tip:** Render Free spins down after 15 minutes of inactivity (~30–60s wake time). The frontend automatically sends a silent `GET /health` request as soon as the page opens so the backend begins waking while the farmer fills the form. For live presentations, you can also open `/health` 2 minutes early or configure a free UptimeRobot 5-minute monitor.

*(Cloudflare option: `cloudflare-worker/wrangler.toml` serves both the API and `frontend/public/` from one Worker. From `cloudflare-worker/`, run `npx wrangler login`, `npx wrangler secret put GROQ_API_KEY`, then `npx wrangler deploy`. The frontend uses same-origin `/health` and `/advise` routes.)*

### Step 3: Set Up Firebase Spark (Hosting + Cloud Firestore)
1. In the [Firebase Console](https://console.firebase.google.com/), create a project on the free **Spark** plan and register a **Web App**.
2. Enable **Cloud Firestore** in **Production Mode**.
3. Update `frontend/public/config.js`:
   - Set `PRODUCTION_API_URL` to your live Render/Vercel/Cloudflare URL.
   - Paste your `FIREBASE_CONFIG` object.
4. Deploy Firestore Security Rules and Hosting (use `npx.cmd` on Windows PowerShell if script execution policy restricts `npm.ps1`):
   ```powershell
   cd C:\Users\Dell\OneDrive\Desktop\mayonga\crop\frontend
   npx.cmd -y firebase-tools@latest login
   npx.cmd -y firebase-tools@latest use --add
   npx.cmd -y firebase-tools@latest deploy --only firestore:rules,hosting
   ```

### Step 4: Lock Down Production CORS
Copy your published Hosting URLs (`https://<project-id>.web.app` and `https://<project-id>.firebaseapp.com`), set Render's `ALLOWED_ORIGINS` variable to:
```text
https://<project-id>.web.app,https://<project-id>.firebaseapp.com
```
and redeploy/restart the Render service.
