# Linking PathFinder Studio to GitHub & Free Zero-Billing Hosting

Target GitHub Profile: `https://github.com/udaykumarsaraf`

---

## Step 1: Link This Project to Your GitHub Account

### Option A — Directly Inside Google AI Studio (Fastest, 1 Click)
1. Click the **GitHub icon ("Save to GitHub")** in the top-right toolbar of Google AI Studio.
2. Sign in and authorize your GitHub account (`udaykumarsaraf`).
3. Create or select the repository **`pathfinder-studio`** and push directly—no local terminal required.

### Option B — Local Export + Automated Push Script
1. Click **Download / Export** in Google AI Studio and unzip the project folder.
2. Create an empty repository named **`pathfinder-studio`** under `https://github.com/udaykumarsaraf`.
3. Run:
   ```bash
   bash deploy-github.sh
   ```
   (Or specify a custom repo: `bash deploy-github.sh https://github.com/udaykumarsaraf/<repo-name>.git main`)

---

## Step 2: Deploy Live for $0 (No Billing Required) via Render

Because PathFinder Studio includes a full Express + Gemini backend and real-time SSE streams, host it on **Render's Free Web Service tier** directly from your GitHub repository:

1. Go to [https://dashboard.render.com](https://dashboard.render.com) and sign in with your GitHub account (`udaykumarsaraf`).
2. Click **New + → Blueprint** (or **Web Service**) and select **`udaykumarsaraf/pathfinder-studio`**.
3. Render automatically detects **`render.yaml`** (`plan: free`, `npm install && npm run build`, `npx tsx server.ts`, health check `/api/health`).
4. Add your environment variables in Render:
   - `GEMINI_API_KEY` — Your Gemini API key from Google AI Studio
   - `ADMIN_PASSCODE` — Your chosen Admin Portal & System Monitor passcode (min 8 chars)
   - `APP_URL` — Your live Render URL (e.g., `https://pathfinder-studio.onrender.com`)
5. Click **Deploy** — once live, open the HTTPS URL on any phone or computer and tap **Install App** to install PathFinder Studio as a standalone PWA.
