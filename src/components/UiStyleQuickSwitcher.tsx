import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Moon, Palette, Sun } from 'lucide-react';
import { CURATED_UI_DESIGN_SYSTEMS, UI_DESIGN_STYLE_META } from '../data/uiDesignSystems';
import { ACCENT_META, AccentTheme, ColorMode, UiDesignStyle } from '../types';
import { ModalPortal } from './ModalPortal';

interface UiStyleQuickSwitcherProps {
  uiDesignStyle: UiDesignStyle;
  colorMode: ColorMode;
  accentTheme: AccentTheme;
  onSelectStyle: (style: UiDesignStyle) => void;
  onToggleColorMode: () => void;
  onOpenFullSettings: () => void;
}

export function UiStyleQuickSwitcher({
  uiDesignStyle,
  colorMode,
  accentTheme,
  onSelectStyle,
  onToggleColorMode,
  onOpenFullSettings,
}: UiStyleQuickSwitcherProps) {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<{ top: number; right: number }>({ top: 56, right: 16 });
  const btnRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const activeMeta = UI_DESIGN_STYLE_META[uiDesignStyle] || CURATED_UI_DESIGN_SYSTEMS[0];
  const isDark = colorMode === 'dark';

  const updateCoords = () => {
    const rect = btnRef.current?.getBoundingClientRect();
    if (!rect) return;
    setCoords({
      top: Math.round(rect.bottom + 8),
      right: Math.max(12, Math.round(window.innerWidth - rect.right)),
    });
  };

  useEffect(() => {
    if (!open) return;
    updateCoords();
    const onResize = () => updateCoords();
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node | null;
      if (
        menuRef.current &&
        !menuRef.current.contains(target) &&
        btnRef.current &&
        !btnRef.current.contains(target)
      ) {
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
  }, [open]);

  // Restore saved style if hover-preview ends without clicking
  const handleHoverPreview = (styleId: UiDesignStyle | null) => {
    document.documentElement.setAttribute('data-ui-style', styleId || uiDesignStyle);
  };

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="menu"
        title={`UI Design Style: ${activeMeta.name}`}
        className="inline-flex items-center gap-1.5 min-h-[36px] px-2.5 sm:px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium text-slate-800 dark:text-slate-100 transition-colors whitespace-nowrap shrink-0 accent-ring"
      >
        <Palette className="w-3.5 h-3.5 accent-text shrink-0" />
        <span className="hidden sm:inline truncate max-w-[132px]">{activeMeta.name}</span>
        <span className="sm:hidden">Style</span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-slate-400 shrink-0 transition-transform ${open ? 'rotate-180' : ''}`}
        />
      </button>

      {open && (
        <ModalPortal
          onEscape={() => {
            handleHoverPreview(null);
            setOpen(false);
          }}
        >
          <div
            ref={menuRef}
            role="menu"
            style={{ top: coords.top, right: coords.right }}
            onMouseLeave={() => handleHoverPreview(null)}
            className="fixed z-[95] w-[min(360px,calc(100vw-1.5rem))] max-h-[min(82dvh,560px)] overflow-y-auto bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl shadow-2xl p-2.5 space-y-2"
          >
            <div className="px-1.5 py-1 flex items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800">
              <div>
                <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  UI/UX Design Styles
                </div>
                <div className="text-[10px] text-slate-500 dark:text-slate-400">
                  Hover to preview · Click to apply across workspace
                </div>
              </div>
              <button
                type="button"
                onClick={onToggleColorMode}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
              >
                {isDark ? (
                  <>
                    <Sun className="w-3 h-3 text-amber-500" />
                    Light
                  </>
                ) : (
                  <>
                    <Moon className="w-3 h-3 text-slate-500" />
                    Dark
                  </>
                )}
              </button>
            </div>

            <div className="space-y-1">
              {CURATED_UI_DESIGN_SYSTEMS.map((style) => {
                const selected = style.id === uiDesignStyle;
                return (
                  <button
                    key={style.id}
                    type="button"
                    role="menuitem"
                    onMouseEnter={() => handleHoverPreview(style.id)}
                    onClick={() => {
                      onSelectStyle(style.id);
                      setOpen(false);
                    }}
                    className={`w-full flex items-start gap-2.5 p-2 rounded-lg border text-left transition-colors ${
                      selected
                        ? 'accent-solid-border accent-soft-bg'
                        : 'border-transparent hover:bg-slate-50 dark:hover:bg-slate-800/70'
                    }`}
                  >
                    <span
                      className="w-6 h-6 rounded-md border shrink-0 flex items-center justify-center mt-0.5"
                      style={{
                        backgroundColor: isDark
                          ? style.previewSurface.darkCard
                          : style.previewSurface.lightCard,
                        borderColor: isDark
                          ? style.previewSurface.darkBorder
                          : style.previewSurface.lightBorder,
                      }}
                    >
                      <span
                        className="w-2.5 h-2.5 rounded-xs"
                        style={{ backgroundColor: ACCENT_META[accentTheme].swatch }}
                      />
                    </span>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {style.name}
                        </span>
                        {selected && <Check className="w-3.5 h-3.5 accent-text shrink-0" />}
                      </div>
                      <div className="text-[10px] font-mono text-slate-400 truncate">
                        {style.sourceNumbers}
                      </div>
                      <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-snug line-clamp-2 mt-0.5">
                        {style.tagline}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="pt-1.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 px-1">
              <span className="text-[10px] text-slate-500 dark:text-slate-400">
                Accent &amp; full layout options in Settings
              </span>
              <button
                type="button"
                onClick={() => {
                  handleHoverPreview(null);
                  setOpen(false);
                  onOpenFullSettings();
                }}
                className="text-[11px] font-semibold accent-text hover:underline whitespace-nowrap"
              >
                All Preferences →
              </button>
            </div>
          </div>
        </ModalPortal>
      )}
    </>
  );
}
