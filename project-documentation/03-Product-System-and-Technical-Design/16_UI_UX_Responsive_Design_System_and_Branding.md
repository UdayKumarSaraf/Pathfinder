# 16 — UI/UX Responsive Design System & Brand Identity Guide

| Metadata | Value |
|---|---|
| **Document ID** | `PF-DES-016` |
| **Phase** | Product, System & Technical Design |
| **Implementation** | `src/index.css`, `src/components/AppLayout.tsx`, `src/components/branding/BrandLogo.tsx` |

---

## 1. Typography & Multi-Theme Architecture
- **Display Font**: `Bricolage Grotesque` (`--font-display`)
- **UI Body Font**: `Plus Jakarta Sans` (`--font-sans`)
- **Code / Telemetry Font**: `JetBrains Mono` (`--font-mono`)
- **Color Modes**: Class-based `.dark` (`#0B0F19` canvas, `#111827` surface) and Light (`#F8FAFC`/`#F1F3F6` canvas, `#FFFFFF` surface).
- **Accent Themes (5)**: `coral`, `indigo`, `emerald`, `amber`, `rose`.
- **Switchable UI Styles (8)**: `bento-flat`, `glass`, `neomorphism`, `skeuomorphic`, `brutalism`, `asymmetrical`, `monochrome`, `minimal-vintage` (`UiStyleQuickSwitcher.tsx`).

---

## 2. Device-Adaptive Layout & Viewport Architecture

| Token / Rule | Definition | Purpose |
|---|---|---|
| `--edge-breathe-y` | `clamp(4px, calc(0.45dvh + 0.3vmin), 10px)` (scaled up at `1.5dppx`/`2.5dppx`) | Dynamic `1–2mm` top/bottom framing margin across all screens & pixel densities |
| `AppLayout` | `min-h-[100dvh] w-full flex flex-col overflow-x-hidden` | Prevents iOS/Android address-bar `100vh` clipping and horizontal scroll |
| Container Queries (`@container`) | `.cq-panel` containers + intrinsic `auto-fit` `minmax(min(100%, 280px), 1fr)` grids | Cards reflow fluidly based on parent panel width rather than global viewport alone |
| Desktop (`>= 1024px`) | Persistent collapsible left sidebar (`68px` collapsed / `268px` expanded) inside `max-w-[1440px]` | Instant view switching alongside expandable workspace canvas |
| Mobile/Tablet (`< 1024px`) | Sticky `52px` top header + `MobileBottomSheet` drawer + portrait bottom tab bar (`56px`) | Thumb-friendly reachability; hidden automatically on short landscape heights |
| Split Workspaces | Resizable side-by-side panes (`>=1024px`) -> Tabbed switchers (`<1024px`) | Keeps IDEs, courses, and interviews spacious on small viewports |
| Modal Ceiling | `max-h-[88dvh] overflow-y-auto` + sticky header/footer | Prevents keyboard/landscape button clipping |

---

## 3. Brand Logo & Favicon Specification (`BrandLogo.tsx`)
- **Assets**:
  - `public/assets/branding/pf-icon.png` (`512×512` transparent rounded tile, Light)
  - `public/assets/branding/pf-icon-dark.png` (`512×512` transparent rounded tile, Dark)
  - `public/assets/branding/pf-wordmark-light.png` (`1746×183` transparent RGBA, `#1A1D24` + `#FF5E36`)
  - `public/assets/branding/pf-wordmark-dark.png` (`1746×183` transparent RGBA pixel-locked, `#F3F4F6` + `#FF5E36`)
  - Favicons: `favicon.png` (`64×64`), `apple-touch-icon.png` (`180×180`), `pwa-192x192.png`, `pwa-512x512.png`, `pwa-maskable-512x512.png`.
- **Responsive Lockup Rules**:
  - `>= 768px` (`md`): `34px × 34px` icon + `22px` height wordmark (`gap-2.5`).
  - `420px–767px` (`sm`): `28px × 28px` icon + `18px` height wordmark (`gap-2`).
  - `360px–419px` (`sm` compact): `28px × 28px` icon + `14px` height wordmark (`gap-1.5`) — guarantees zero overlap beside `Sign In / Sign Up`.
  - `< 360px`: `collapseBelow360` shows `32px × 32px` icon-only tile.
  - Auth Card focal anchor: centered `48px × 48px` (`lg`) icon-only tile directly above card headline.
