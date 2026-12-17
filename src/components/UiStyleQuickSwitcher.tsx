import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  Layers,
  Moon,
  Palette,
  SlidersHorizontal,
  Sun,
  X,
} from 'lucide-react';
import {
  CURATED_UI_DESIGN_SYSTEMS,
  CuratedUiDesignSystem,
  UI_DESIGN_STYLE_META,
} from '../data/uiDesignSystems';
import { ACCENT_META, AccentTheme, ColorMode, UiDesignStyle } from '../types';
import { ModalPortal } from './ModalPortal';

interface UiStyleQuickSwitcherProps {
  uiDesignStyle: UiDesignStyle;
  colorMode: ColorMode;
  accentTheme: AccentTheme;
  onSelectStyle: (style: UiDesignStyle) => void;
  onSelectAccentTheme: (theme: AccentTheme) => void;
  onToggleColorMode: () => void;
  onOpenFullSettings: () => void;
  externalOpenTrigger?: number;
}

function getPreviewDecoration(styleId: UiDesignStyle, isDark: boolean): React.CSSProperties {
  switch (styleId) {
    case 'brutalism':
      return {
        borderWidth: '2px',
        borderRadius: '4px',
        boxShadow: isDark ? '2px 2px 0px #64748b' : '2px 2px 0px #0f172a',
      };
    case 'asymmetrical':
      return {
        borderRadius: '10px 2px 10px 2px',
      };
    case 'neomorphism':
      return {
        borderRadius: '10px',
        boxShadow: isDark
          ? '3px 3px 6px rgba(0,0,0,0.65), -2px -2px 5px rgba(51,65,85,0.28)'
          : '3px 3px 6px rgba(148,163,184,0.45), -2px -2px 5px rgba(255,255,255,0.9)',
      };
    case 'skeuomorphic':
      return {
        borderRadius: '8px',
        boxShadow: isDark
          ? 'inset 0 1px 0 rgba(255,255,255,0.14), 0 3px 6px rgba(0,0,0,0.45)'
          : 'inset 0 1px 0 rgba(255,255,255,0.95), 0 2px 5px rgba(15,23,42,0.12)',
      };
    case 'glass':
      return {
        borderRadius: '9px',
        backdropFilter: 'blur(8px)',
        boxShadow: isDark
          ? 'inset 0 1px 0 rgba(255,255,255,0.18)'
          : 'inset 0 1px 0 rgba(255,255,255,0.95), 0 4px 10px rgba(79,70,229,0.12)',
      };
    case 'minimal-vintage':
      return {
        borderRadius: '5px',
        boxShadow: isDark ? 'none' : '1px 2px 0 rgba(28,25,23,0.12)',
      };
    default:
      return { borderRadius: '8px' };
  }
}

function LiveStyleInspectorCard({
  style,
  isDark,
  accentTheme,
}: {
  style: CuratedUiDesignSystem;
  isDark: boolean;
  accentTheme: AccentTheme;
}) {
  const accentHex =
    style.id === 'monochrome'
      ? isDark
        ? '#e4e4e7'
        : '#18181b'
      : ACCENT_META[accentTheme].swatch;
  const accentFg = style.id === 'monochrome' && isDark ? '#09090b' : '#ffffff';
  const canvasBg = isDark ? style.previewSurface.darkBg : style.previewSurface.lightBg;
  const cardBg = isDark ? style.previewSurface.darkCard : style.previewSurface.lightCard;
  const borderColor = isDark ? style.previewSurface.darkBorder : style.previewSurface.lightBorder;
  const decoration = getPreviewDecoration(style.id, isDark);

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-900/70 p-3.5 space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-center gap-3">
        {/* Live miniature UI wireframe preview */}
        <div
          className="w-full sm:w-36 h-24 shrink-0 rounded-xl p-2.5 flex flex-col justify-between border border-slate-200/80 dark:border-slate-700/80 overflow-hidden"
          style={{ backgroundColor: canvasBg }}
          aria-hidden="true"
        >
          <div className="flex items-center justify-between gap-1.5">
            <span
              className="h-2 w-12 rounded-full opacity-80"
              style={{ backgroundColor: isDark ? '#cbd5e1' : '#334155' }}
            />
            <span
              className="h-3.5 px-1.5 rounded text-[8px] font-bold flex items-center"
              style={{ backgroundColor: accentHex, color: accentFg }}
            >
              CTA
            </span>
          </div>
          <div
            className="p-2 border flex items-center justify-between gap-2"
            style={{
              backgroundColor: cardBg,
              borderColor,
              ...decoration,
            }}
          >
            <div className="space-y-1 flex-1">
              <div
                className="h-1.5 w-3/4 rounded-full"
                style={{ backgroundColor: isDark ? '#e2e8f0' : '#1e293b' }}
              />
              <div
                className="h-1.5 w-1/2 rounded-full opacity-55"
                style={{ backgroundColor: isDark ? '#94a3b8' : '#64748b' }}
              />
            </div>
            <span
              className="w-3 h-3 rounded-full shrink-0"
              style={{ backgroundColor: accentHex }}
            />
          </div>
        </div>

        {/* Full un-clamped description & rationale */}
        <div className="flex-1 min-w-0 space-y-1">
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              {style.name}
            </h3>
            <span className="text-[11px] font-semibold accent-text">Active Preview</span>
          </div>
          <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
            {style.sourceNumbers}
          </p>
          <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
            {style.rationale}
          </p>
          <p className="text-[11px] font-medium accent-text leading-snug pt-0.5">
            {style.bestFor}
          </p>
        </div>
      </div>
    </div>
  );
}

export function UiStyleQuickSwitcher({
  uiDesignStyle,
  colorMode,
  accentTheme,
  onSelectStyle,
  onSelectAccentTheme,
  onToggleColorMode,
  onOpenFullSettings,
  externalOpenTrigger,
}: UiStyleQuickSwitcherProps) {
  const [open, setOpen] = useState(false);
  const [isMobileViewport, setIsMobileViewport] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 640 : false
  );
  const [previewStyleId, setPreviewStyleId] = useState<UiDesignStyle | null>(null);
  const [desktopBox, setDesktopBox] = useState<{
    top: number;
    left: number;
    width: number;
    maxHeight: number;
  }>({ top: 60, left: 16, width: 460, maxHeight: 580 });

  const btnRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const touchStartYRef = useRef<number | null>(null);
  const [dragOffsetY, setDragOffsetY] = useState(0);

  const activeMeta = UI_DESIGN_STYLE_META[uiDesignStyle] || CURATED_UI_DESIGN_SYSTEMS[0];
  const inspectedMeta =
    UI_DESIGN_STYLE_META[previewStyleId || uiDesignStyle] || activeMeta;
  const isDark = colorMode === 'dark';

  const updateViewportMetrics = useCallback(() => {
    if (typeof window === 'undefined') return;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const mobile = vw < 640;
    setIsMobileViewport(mobile);

    if (!mobile && btnRef.current) {
      const rect = btnRef.current.getBoundingClientRect();
      const width = Math.min(480, vw - 24);
      const top = Math.min(Math.round(rect.bottom + 8), Math.max(16, vh - 340));
      const idealLeft = Math.round(rect.right - width);
      const left = Math.max(12, Math.min(idealLeft, vw - width - 12));
      const maxHeight = Math.min(Math.round(vh * 0.88), Math.max(260, Math.min(640, vh - top - 16)));
      setDesktopBox({ top, left, width, maxHeight });
    }
  }, []);

  useEffect(() => {
    if (externalOpenTrigger && externalOpenTrigger > 0) {
      setOpen(true);
    }
  }, [externalOpenTrigger]);

  useEffect(() => {
    if (!open) {
      setPreviewStyleId(null);
      setDragOffsetY(0);
      return;
    }
    updateViewportMetrics();

    const onResize = () => updateViewportMetrics();
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node | null;
      if (
        panelRef.current &&
        !panelRef.current.contains(target) &&
        btnRef.current &&
        !btnRef.current.contains(target)
      ) {
        document.documentElement.setAttribute('data-ui-style', uiDesignStyle);
        setOpen(false);
      }
    };

    window.addEventListener('resize', onResize);
    window.addEventListener('scroll', onResize, true);
    document.addEventListener('mousedown', onPointerDown);
    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('scroll', onResize, true);
      document.removeEventListener('mousedown', onPointerDown);
    };
  }, [open, uiDesignStyle, updateViewportMetrics]);

  // Live hover preview on desktop pointers; restores active style when mouse leaves
  const handleHoverPreview = (styleId: UiDesignStyle | null) => {
    if (isMobileViewport) return;
    setPreviewStyleId(styleId);
    document.documentElement.setAttribute('data-ui-style', styleId || uiDesignStyle);
  };

  const handleClose = () => {
    document.documentElement.setAttribute('data-ui-style', uiDesignStyle);
    setPreviewStyleId(null);
    setDragOffsetY(0);
    setOpen(false);
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartYRef.current = e.touches[0]?.clientY ?? null;
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (touchStartYRef.current === null) return;
    const delta = (e.touches[0]?.clientY ?? 0) - touchStartYRef.current;
    if (delta > 0) {
      setDragOffsetY(Math.min(delta, 240));
    }
  };

  const handleTouchEnd = () => {
    if (dragOffsetY > 90) {
      handleClose();
      touchStartYRef.current = null;
      return;
    }
    setDragOffsetY(0);
    touchStartYRef.current = null;
  };

  const panelBody = (
    <>
      {/* Sticky Header */}
      <div
        onTouchStart={isMobileViewport ? handleTouchStart : undefined}
        onTouchMove={isMobileViewport ? handleTouchMove : undefined}
        onTouchEnd={isMobileViewport ? handleTouchEnd : undefined}
        className="shrink-0 sticky top-0 z-10 px-4 pt-2.5 sm:pt-3.5 pb-3 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a]"
      >
        {isMobileViewport && (
          <div className="w-10 h-1.5 rounded-full bg-slate-300 dark:bg-slate-700 mx-auto mb-3" />
        )}

        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl accent-soft-bg flex items-center justify-center shrink-0">
              <Layers className="w-4 h-4 accent-text" />
            </div>
            <div className="min-w-0">
              <h2
                id="ui-style-studio-title"
                className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100 truncate"
              >
                UI &amp; Theme Studio
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                {activeMeta.name} · {isDark ? 'Dark' : 'Light'} ·{' '}
                {ACCENT_META[accentTheme].label}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {/* Light / Dark Mode Switch */}
            <div
              role="group"
              aria-label="Color mode"
              className="inline-flex items-center p-0.5 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
            >
              <button
                type="button"
                onClick={() => {
                  if (isDark) onToggleColorMode();
                }}
                aria-pressed={!isDark}
                className={`min-h-[38px] sm:min-h-[32px] px-2.5 rounded-lg inline-flex items-center gap-1 text-xs font-semibold transition-colors whitespace-nowrap ${
                  !isDark
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <Sun className="w-3.5 h-3.5 text-amber-500" />
                <span>Light</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!isDark) onToggleColorMode();
                }}
                aria-pressed={isDark}
                className={`min-h-[38px] sm:min-h-[32px] px-2.5 rounded-lg inline-flex items-center gap-1 text-xs font-semibold transition-colors whitespace-nowrap ${
                  isDark
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <Moon className="w-3.5 h-3.5 text-indigo-400" />
                <span>Dark</span>
              </button>
            </div>

            <button
              type="button"
              onClick={handleClose}
              aria-label="Close UI & Theme Studio"
              className="min-h-[44px] min-w-[44px] sm:min-h-[34px] sm:min-w-[34px] inline-flex items-center justify-center rounded-xl text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Scrollable Body */}
      <div
        className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 py-4 space-y-4 bg-white dark:bg-[#0f172a]"
        onMouseLeave={() => handleHoverPreview(null)}
      >
        {/* 1. Live Interactive Preview + Complete Details */}
        <LiveStyleInspectorCard
          style={inspectedMeta}
          isDark={isDark}
          accentTheme={accentTheme}
        />

        {/* 2. Accent Theme Selector */}
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Accent Color
            </span>
            {uiDesignStyle === 'monochrome' && (
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                Monochrome uses ink tones until another style is selected
              </span>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            {(Object.keys(ACCENT_META) as AccentTheme[]).map((theme) => {
              const selected = accentTheme === theme;
              return (
                <button
                  key={theme}
                  type="button"
                  onClick={() => onSelectAccentTheme(theme)}
                  aria-pressed={selected}
                  className={`flex-1 min-w-[92px] min-h-[44px] sm:min-h-[36px] px-2.5 py-2 rounded-xl border text-xs font-medium inline-flex items-center justify-center sm:justify-start gap-2 transition-colors whitespace-nowrap ${
                    selected
                      ? 'border-slate-900 dark:border-slate-100 bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-semibold'
                      : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/70'
                  }`}
                >
                  <span
                    className="w-3 h-3 rounded-full shrink-0 border border-black/10"
                    style={{ backgroundColor: ACCENT_META[theme].swatch }}
                  />
                  <span className="truncate">{ACCENT_META[theme].label.split(' ')[0]}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* 3. Curated UI/UX Design Systems Grid (Full Text, Zero Clipping) */}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Design System Presets ({CURATED_UI_DESIGN_SYSTEMS.length})
            </span>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              {isMobileViewport ? 'Tap to apply live' : 'Hover to preview · Click to apply'}
            </span>
          </div>

          <div className="auto-grid-sm gap-2.5">
            {CURATED_UI_DESIGN_SYSTEMS.map((style) => {
              const selected = style.id === uiDesignStyle;
              const swatchAccent =
                style.id === 'monochrome'
                  ? isDark
                    ? '#e4e4e7'
                    : '#18181b'
                  : ACCENT_META[accentTheme].swatch;

              return (
                <button
                  key={style.id}
                  type="button"
                  onMouseEnter={() => handleHoverPreview(style.id)}
                  onFocus={() => handleHoverPreview(style.id)}
                  onClick={() => {
                    onSelectStyle(style.id);
                    if (!isMobileViewport) {
                      setOpen(false);
                    }
                  }}
                  aria-pressed={selected}
                  className={`w-full min-h-[68px] flex items-start gap-3 p-3.5 rounded-2xl border text-left transition-colors active:scale-[0.99] ${
                    selected
                      ? 'accent-solid-border accent-soft-bg shadow-xs'
                      : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 hover:border-slate-300 dark:hover:border-slate-700'
                  }`}
                >
                  {/* Visual style miniature box */}
                  <span
                    className="w-9 h-9 border shrink-0 flex flex-col items-center justify-center gap-1 mt-0.5"
                    style={{
                      backgroundColor: isDark
                        ? style.previewSurface.darkCard
                        : style.previewSurface.lightCard,
                      borderColor: isDark
                        ? style.previewSurface.darkBorder
                        : style.previewSurface.lightBorder,
                      ...getPreviewDecoration(style.id, isDark),
                    }}
                    aria-hidden="true"
                  >
                    <span
                      className="w-4 h-1.5 rounded-full"
                      style={{ backgroundColor: swatchAccent }}
                    />
                    <span
                      className="w-5 h-1 rounded-full opacity-40"
                      style={{ backgroundColor: isDark ? '#e2e8f0' : '#334155' }}
                    />
                  </span>

                  <div className="flex-1 min-w-0 space-y-1">
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-xs sm:text-[13px] font-bold text-slate-900 dark:text-slate-100 leading-snug">
                        {style.name}
                      </span>
                      {selected && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold accent-text shrink-0">
                          <Check className="w-3.5 h-3.5" />
                          <span className="sm:hidden">Active</span>
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 leading-snug">
                      {style.sourceNumbers}
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      {style.tagline}
                    </p>
                    <p className="text-[11px] font-medium accent-text leading-snug">
                      {style.bestFor}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Sticky Footer Actions */}
      <div className="shrink-0 sticky bottom-0 z-10 px-4 py-3 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] flex items-center justify-between gap-2.5">
        <button
          type="button"
          onClick={() => {
            handleClose();
            onOpenFullSettings();
          }}
          className="min-h-[44px] sm:min-h-[36px] inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
        >
          <SlidersHorizontal className="w-3.5 h-3.5 accent-text shrink-0" />
          <span>Full Settings</span>
        </button>

        <button
          type="button"
          onClick={handleClose}
          className="min-h-[44px] sm:min-h-[36px] px-5 py-2 rounded-xl text-xs sm:text-sm font-semibold text-white accent-bg transition-colors whitespace-nowrap"
        >
          Done
        </button>
      </div>
    </>
  );

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="dialog"
        title={`UI Design Style: ${activeMeta.name}`}
        className="inline-flex items-center gap-1.5 min-h-[44px] sm:min-h-[38px] px-2.5 sm:px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-100 transition-colors whitespace-nowrap shrink-0 accent-ring"
      >
        <Palette className="w-4 h-4 sm:w-3.5 sm:h-3.5 accent-text shrink-0" />
        <span className="hidden sm:inline truncate max-w-[132px]">{activeMeta.name}</span>
        <span className="sm:hidden">Style</span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-slate-400 shrink-0 transition-transform ${open ? 'rotate-180' : ''}`}
        />
      </button>

      {open && (
        <ModalPortal onEscape={handleClose}>
          {isMobileViewport ? (
            /* Mobile: Edge-to-edge native Bottom Sheet with backdrop scrim (zero clipping) */
            <div
              className="fixed inset-0 z-[105] flex flex-col justify-end"
              role="dialog"
              aria-modal="true"
              aria-labelledby="ui-style-studio-title"
            >
              <div
                className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
                onClick={handleClose}
              />
              <div
                ref={panelRef}
                className="relative z-10 w-full max-h-[88dvh] bg-white dark:bg-[#0f172a] rounded-t-3xl border-t border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col overflow-hidden animate-sheet-up pb-safe pl-safe pr-safe"
                style={
                  dragOffsetY > 0
                    ? { transform: `translateY(${dragOffsetY}px)`, transition: 'none' }
                    : undefined
                }
              >
                {panelBody}
              </div>
            </div>
          ) : (
            /* Tablet / Desktop: Viewport-clamped floating panel with light scrim */
            <div
              className="fixed inset-0 z-[105]"
              role="dialog"
              aria-modal="true"
              aria-labelledby="ui-style-studio-title"
            >
              <div
                className="fixed inset-0 bg-slate-950/20 backdrop-blur-[1px]"
                onClick={handleClose}
              />
              <div
                ref={panelRef}
                style={{
                  top: desktopBox.top,
                  left: desktopBox.left,
                  width: desktopBox.width,
                  maxHeight: desktopBox.maxHeight,
                }}
                className="fixed z-10 bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl flex flex-col overflow-hidden"
              >
                {panelBody}
              </div>
            </div>
          )}
        </ModalPortal>
      )}
    </>
  );
}
