# Linking PathFinder Studio to GitHub & Free Zero-Billing Hosting (Render)

Target GitHub Profile: `https://github.com/udaykumarsaraf`

---

## Step 1: Sync Latest Code to Your GitHub Repository

### Option A — Directly Inside Google AI Studio (1 Click)
1. Click the **GitHub icon ("Save to GitHub")** in the top-right toolbar of Google AI Studio.
2. Push the latest commit (including `.node-version`, fixed `render.yaml`, `package.json`, and `server.ts`) to `udaykumarsaraf/pathfinder-studio`.

### Option B — Local Push Script
```bash
bash deploy-github.sh
```

---

## Step 2: Deploy Free on Render (No Billing Required)

### Option 1 — Automatic via Render Blueprint (`render.yaml`)
1. Go to [https://dashboard.render.com](https://dashboard.render.com) → **New + → Blueprint** → select `udaykumarsaraf/pathfinder-studio`.
2. Render reads `render.yaml` automatically (Node `22.14.0`, builds frontend + `dist/server.mjs`, checks `/api/health`).
3. Fill in `GEMINI_API_KEY` and `ADMIN_PASSCODE` when prompted, then click **Apply**.
4. The Blueprint sets `autoDeployTrigger: checksPass`. GitHub Actions type-checks and builds pull requests and pushes to `main`; Render deploys a connected `main` commit after checks pass. Confirm the Render service remains connected to this repository and automatic deploys are enabled.

### Option 2 — Manual Render Web Service Settings (If you already created a Web Service)
Update these exact fields in your Render Service → **Settings**:
- **Runtime**: `Node`
- **Build Command**: `npm install --include=dev --legacy-peer-deps && npm run build`
- **Start Command**: `node dist/server.mjs`
- **Health Check Path**: `/api/health`
- **Environment Variables**:
  - `NODE_VERSION` = `22.14.0`
  - `NODE_ENV` = `production`
  - `GEMINI_API_KEY` = *(your Gemini API key)*
  - `ADMIN_PASSCODE` = *(your chosen 8+ char Admin Portal passcode)*
  - `APP_URL` = *(your Render URL, e.g. `https://pathfinder-studio.onrender.com`)*

Then click **Manual Deploy → Clear build cache & deploy**. Once live, open the HTTPS URL on your phone and tap **Install App**!
