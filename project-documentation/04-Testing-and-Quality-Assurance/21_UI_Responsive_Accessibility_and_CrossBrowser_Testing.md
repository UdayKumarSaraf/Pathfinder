# 21 — UI, Responsive, Accessibility & Cross-Browser Testing

| Metadata | Value |
|---|---|
| **Document ID** | `PF-QA-021` |
| **Test Type** | UI / Responsive / Accessibility / Compatibility |
| **Last Verified** | `2026-12-18` |

---

## 1. Viewport & Orientation Matrix

| Viewport Tier | Tested Widths & Orientations | Layout Behavior Verified | Pass Criteria | Status |
|---|---|---|---|---|
| **Ultra-Narrow Mobile** | `320×568` (Portrait) | Header collapses `<BrandLogo />` to `32×32` icon-only beside compact `Sign In / Sign Up` pill; `0px` horizontal overflow (`overflow-x: clip`) | `scrollWidth <= innerWidth` | **PASSED** |
| **Compact Mobile** | `360×740`, `375×667` (Portrait) | Single `<BrandLogo size="sm">` (`28px` icon + `14px` wordmark) leaves `>=40px` clearance; Auth card prioritized directly below Hero headline; Password Strength Meter & Verification Gate stack cleanly; User Profile 160-char Bio & 4 Traits wrap cleanly; bottom steps in 2×2 grid | Zero overlapping text, all buttons `>=44px` height, `16px` input font prevents iOS zoom | **PASSED** |
| **Standard Mobile Landscape** | `667×375`, `844×390` | Landscape-compact header (`landscape-compact-header`); bottom portrait tabbar auto-hides; modals (including Avatar Cropper & Project Docs modal) scroll cleanly inside `max-h-[88dvh]` | Reachable sticky modal buttons | **PASSED** |
| **Tablet Portrait & Landscape** | `768×1024`, `1024×768` | 2-column feature grid + centered `480px` auth card; slide-over `MobileBottomSheet`; tabbed workspace views `<1024px` | Balanced symmetric spacing | **PASSED** |
| **Laptop & Desktop** | `1280×800`, `1440×900`, `1920×1080` | 2-col asymmetric Auth split inside `max-w-[1280px]`; persistent collapsible sidebar (`68px`/`268px`) inside `max-w-[1440px]`; ambient backdrop glow | Dynamic edge breathing room (`--edge-breathe-y`) | **PASSED** |

---

## 2. Accessibility (WCAG 2.1 AA) & Interaction Checks
- **Touch Targets**: Mobile controls, segmented toggles, menu triggers, and form inputs enforce `min-h-[44px]`.
- **Keyboard Navigation**: Tab focus rings (`focus-visible:ring-2`), `Escape` dismisses modals (`ModalPortal`), `Alt+ArrowLeft/Right` and `1–9` Pro shortcuts tested.
- **Dark / Light Mode Switching**: Class `.dark` dynamically swaps `<BrandLogo />` (`pf-icon-dark.png` + `pf-wordmark-dark.png`) with zero dimension jump (`5/5` branding PNGs return HTTP `200`).
- **Screen Reader Semantics**: Semantic `<header>`, `<nav aria-label>`, `<main>`, `<aside>`, `role="dialog"`, `aria-modal="true"`, inline strength meter feedback, and descriptive `alt` tags verified.
- **Cross-Browser Matrix**: Verified on Chromium (Desktop/Android), Safari/WebKit (macOS/iOS `100dvh` & `viewport-fit=cover`), and Firefox.
