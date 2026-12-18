# 12 — Technical Design Document (TDD)

| Metadata | Value |
|---|---|
| **Document ID** | `PF-DES-012` |
| **Phase** | Product, System & Technical Design |

---

## 1. Gemini AI Client Wrapper & Resilience Engine (`server.ts`)

PathFinder Studio wraps `GoogleGenAI` inside `getAiClient()` with deterministic guardrails:
1. **Model Selection**:
   - Primary reasoning & structured synthesis: `gemini-4-hydrogen` (`MODEL_NAME`)
   - High-speed/low-cost fallback & Support Chat: `gemini-3.5-flash-lite` (`FREE_LITE_MODEL_NAME`)
2. **Primary Cooldown & Automatic Failover**:
   - If primary calls hit upstream `503 UNAVAILABLE` or `504 DEADLINE_EXCEEDED`, `primaryModelCooldownUntil` engages for a cooldown window and seamlessly fails over to `FREE_LITE_MODEL_NAME` or `client.interactions.create` (converting `Type.*` schema via `convertGenAiSchemaToJsonSchema()`).
3. **JSON Repair Pipeline (`safeParseAiJson`)**:
   - `normalizeAiJsonText()`: Strips markdown code fences and extracts outermost `{...}` or `[...]`.
   - `repairJsonControlCharsAndCommas()`: Escapes unescaped string newlines/tabs and strips trailing commas before `}`/`]`.
4. **Timeout Wrapper (`withTimeout`)**: Enforces bounded SLAs (`504` structured JSON error on expiry) so Express worker threads never hang.

---

## 2. Dynamic Navigation & Swipe State Machine

### Files: `src/hooks/usePageSwipeNavigation.ts`, `src/components/PageNavigatorControls.tsx`, `src/App.tsx`
- Maintains bounded session history stack (`navTrail = { stack: WorkspaceView[], cursor: number }`) plus sequential `orderedViews` (`1..15`).
- `backTarget` logic:
  - If `cursor > 0`, returns `stack[cursor - 1]`.
  - Else finds `currentIdx = orderedViews.indexOf(activeView)`. If `currentIdx > 0`, returns `orderedViews[currentIdx - 1]`.
  - If `currentIdx === 0` (`overview`), returns `null` -> Back button is disabled and right-swipe gesture refuses wrap-around to Page 15!
- `forwardTarget` logic:
  - Moves forward through `stack` or `orderedViews[(currentIdx + 1) % orderedViews.length]`.
- Swipe gesture thresholds: Horizontal delta `>= 56px`, vertical drift `<= 0.7 * |dx|`, ignores interactive inputs/canvases (`data-no-page-swipe`, `<input>`, `<textarea>`, `<canvas>`, `<svg>`).

---

## 3. Code Splitting & Production Bundling (`vite.config.ts`)

| Chunk Strategy | Modules Included |
|---|---|
| `react-vendor` | `react`, `react-dom` |
| `firebase-auth-vendor` | `firebase/app`, `firebase/auth`, `@firebase/auth` |
| `firebase-firestore-vendor` | `firebase/firestore`, `@firebase/firestore` |
| `icons-vendor` | `lucide-react` |
| Route Lazy Chunks | All 15 page views + `SeparateAdminApp` + `SeparateAdminPortal` loaded via `React.lazy` |
| Server Bundle | `esbuild server.ts --bundle --platform=node --format=esm --packages=external --outfile=dist/server.mjs` |

---

## 4. Progressive Web App (`vite-plugin-pwa`)
- Strategy: `registerType: 'autoUpdate'`, `cleanupOutdatedCaches: true`, `skipWaiting: true`, `clientsClaim: true`.
- `globPatterns`: `**/*.{js,css,html,ico,png,svg,woff,woff2}` (excluding `assets/aistudio/**/*`).
- `navigateFallback`: `/index.html`, denylist `[/^\/api\//, /^\/assets\//]`.
- Runtime caching: `/api/*` uses `NetworkOnly`; Google Fonts use `CacheFirst` (365 days).
