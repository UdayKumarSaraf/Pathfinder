import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  History,
  ArrowLeft,
  ArrowRight,
  Hand,
} from 'lucide-react';
import { VIEW_META, WorkspaceView } from '../types';
import { SwipePreviewState } from '../hooks/usePageSwipeNavigation';

export interface NavTarget {
  view: WorkspaceView;
  isHistory: boolean;
}

export interface PageNavigatorControlsProps {
  currentView: WorkspaceView;
  orderedViews: WorkspaceView[];
  historyStack: WorkspaceView[];
  historyCursor: number;
  backTarget: NavTarget | null;
  forwardTarget: NavTarget | null;
  onBackOrPrev: () => void;
  onForwardOrNext: () => void;
  onSelectView: (view: WorkspaceView) => void;
}

export function HeaderPageNavigator({
  currentView,
  orderedViews,
  historyStack,
  historyCursor,
  backTarget,
  forwardTarget,
  onBackOrPrev,
  onForwardOrNext,
  onSelectView,
}: PageNavigatorControlsProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const popoverRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    window.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      window.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [menuOpen]);

  const currentIdx = Math.max(0, orderedViews.indexOf(currentView));
  const totalPages = Math.max(1, orderedViews.length);
  const backLabel = backTarget ? VIEW_META[backTarget.view]?.shortLabel || 'Previous' : 'Start';
  const forwardLabel = forwardTarget ? VIEW_META[forwardTarget.view]?.shortLabel || 'Next' : 'End';

  const recentTrail = historyStack
    .slice(0, historyCursor + 1)
    .slice(-5)
    .reverse();

  return (
    <div ref={popoverRef} className="relative flex items-center shrink-0">
      <div
        role="group"
        aria-label="Page navigator"
        className="inline-flex items-center rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/90 dark:bg-slate-900/90 p-0.5"
      >
        {backTarget && (
          <button
            type="button"
            onClick={onBackOrPrev}
            title={`${backTarget.isHistory ? 'Back to' : 'Previous page:'} ${
              VIEW_META[backTarget.view]?.label || backLabel
            } (Swipe Right · Alt+←)`}
            aria-label={`${backTarget.isHistory ? 'Go back to' : 'Previous page'} ${
              VIEW_META[backTarget.view]?.label || backLabel
            }`}
            className="min-h-[44px] min-w-[40px] md:min-h-[30px] md:min-w-[30px] inline-flex items-center justify-center rounded-md transition-all text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-100 active:scale-95"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
        )}

        <button
          type="button"
          onClick={() => setMenuOpen((o) => !o)}
          aria-expanded={menuOpen}
          title="View page trail & gesture navigation shortcuts"
          className="hidden sm:inline-flex items-center gap-1 px-2 min-h-[30px] text-[11px] font-mono-num font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100 rounded-md hover:bg-white/80 dark:hover:bg-slate-800/80 transition-colors whitespace-nowrap"
        >
          <span>{currentIdx + 1}/{totalPages}</span>
        </button>

        <button
          type="button"
          onClick={onForwardOrNext}
          disabled={!forwardTarget}
          title={
            forwardTarget
              ? `${forwardTarget.isHistory ? 'Forward to' : 'Next page:'} ${
                  VIEW_META[forwardTarget.view]?.label || forwardLabel
                } (Swipe Left · Alt+→)`
              : 'At last page'
          }
          aria-label={
            forwardTarget
              ? `${forwardTarget.isHistory ? 'Go forward to' : 'Next page'} ${
                  VIEW_META[forwardTarget.view]?.label || forwardLabel
                }`
              : 'At last page'
          }
          className={`min-h-[44px] min-w-[40px] md:min-h-[30px] md:min-w-[30px] inline-flex items-center justify-center rounded-md transition-all ${
            forwardTarget
              ? 'text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-100 active:scale-95'
              : 'text-slate-300 dark:text-slate-700 cursor-not-allowed'
          }`}
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>

      {menuOpen && (
        <div
          role="dialog"
          aria-label="Page sequence and history"
          className="fixed sm:absolute left-3 right-3 sm:left-0 sm:right-auto top-[calc(env(safe-area-inset-top,0px)+var(--edge-breathe-y)+var(--mobile-header-h)+6px)] sm:top-full sm:mt-2 w-auto sm:w-72 max-w-[calc(100dvw-1.5rem)] max-h-[88dvh] overflow-y-auto overscroll-contain rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111827] shadow-xl z-50 p-3 space-y-3"
        >
          <div className="flex items-center justify-between text-xs border-b border-slate-100 dark:border-slate-800 pb-2">
            <span className="font-semibold text-slate-900 dark:text-slate-100">
              Page Navigator
            </span>
            <span className="font-mono-num text-[11px] text-slate-500 dark:text-slate-400">
              {currentIdx + 1} of {totalPages}
            </span>
          </div>

          <div className={`grid gap-1.5 ${backTarget ? 'grid-cols-2' : 'grid-cols-1'}`}>
            {backTarget && (
              <button
                type="button"
                onClick={() => {
                  onBackOrPrev();
                  setMenuOpen(false);
                }}
                className="flex flex-col items-start p-2 rounded-lg border border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 bg-slate-50/70 dark:bg-slate-900/60 text-left transition-colors"
              >
                <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  <ArrowLeft className="w-3 h-3" />
                  {backTarget.isHistory ? 'Back' : 'Prev Page'}
                </span>
                <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate w-full mt-0.5">
                  {backLabel}
                </span>
              </button>
            )}
            <button
              type="button"
              disabled={!forwardTarget}
              onClick={() => {
                onForwardOrNext();
                setMenuOpen(false);
              }}
              className={`flex flex-col items-end p-2 rounded-lg border text-right transition-colors ${
                forwardTarget
                  ? 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 bg-slate-50/70 dark:bg-slate-900/60'
                  : 'border-slate-100 dark:border-slate-800/60 bg-slate-50/40 dark:bg-slate-900/30 opacity-50 cursor-not-allowed'
              }`}
            >
              <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                {forwardTarget?.isHistory ? 'Forward' : 'Next Page'}
                <ArrowRight className="w-3 h-3" />
              </span>
              <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate w-full mt-0.5">
                {forwardTarget ? forwardLabel : 'Last Page'}
              </span>
            </button>
          </div>

          {recentTrail.length > 1 && (
            <div className="space-y-1">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                <History className="w-3 h-3" />
                <span>Recent Trail</span>
              </div>
              <div className="space-y-0.5 max-h-36 overflow-y-auto">
                {recentTrail.map((viewId, i) => {
                  const active = viewId === currentView && i === 0;
                  return (
                    <button
                      key={`${viewId}-${i}`}
                      type="button"
                      onClick={() => {
                        onSelectView(viewId);
                        setMenuOpen(false);
                      }}
                      className={`w-full flex items-center justify-between px-2 py-1.5 rounded-md text-xs text-left transition-colors ${
                        active
                          ? 'accent-soft-bg accent-text font-semibold'
                          : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      <span className="truncate">{VIEW_META[viewId]?.label}</span>
                      {i === 0 ? (
                        <span className="text-[10px] font-mono-num shrink-0">Current</span>
                      ) : (
                        <span className="text-[10px] text-slate-400 shrink-0">Jump</span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-start gap-2 text-[11px] text-slate-500 dark:text-slate-400">
            <Hand className="w-3.5 h-3.5 shrink-0 mt-0.5 accent-text" />
            <span>
              Swipe left/right on touch or trackpad, or press <kbd className="font-mono-num px-1 py-0.5 rounded bg-slate-100 dark:bg-slate-800">[</kbd>{' '}
              <kbd className="font-mono-num px-1 py-0.5 rounded bg-slate-100 dark:bg-slate-800">]</kbd> / <kbd className="font-mono-num px-1 py-0.5 rounded bg-slate-100 dark:bg-slate-800">Alt+←/→</kbd>.
            </span>
          </div>
        </div>
      )}
    </div>
  );
}

export function PageFooterNavigator({
  currentView,
  orderedViews,
  backTarget,
  forwardTarget,
  onBackOrPrev,
  onForwardOrNext,
}: Pick<
  PageNavigatorControlsProps,
  | 'currentView'
  | 'orderedViews'
  | 'backTarget'
  | 'forwardTarget'
  | 'onBackOrPrev'
  | 'onForwardOrNext'
>) {
  const currentIdx = Math.max(0, orderedViews.indexOf(currentView));
  const totalPages = Math.max(1, orderedViews.length);
  const backTitle = backTarget ? VIEW_META[backTarget.view]?.label || 'Previous Page' : '';
  const forwardTitle = forwardTarget ? VIEW_META[forwardTarget.view]?.label || 'Next Page' : 'Last Page';

  return (
    <nav
      aria-label="Page sequence navigation"
      className="mt-8 pt-5 border-t border-slate-200 dark:border-slate-800"
    >
      <div
        className={`grid items-stretch gap-3 ${
          backTarget ? 'grid-cols-2 sm:grid-cols-3' : 'grid-cols-1 sm:grid-cols-3'
        }`}
      >
        {backTarget ? (
          <button
            type="button"
            onClick={onBackOrPrev}
            className="group min-h-[52px] flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] hover:border-slate-300 dark:hover:border-slate-700 text-left transition-colors"
          >
            <span className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 group-hover:accent-text transition-colors shrink-0">
              <ArrowLeft className="w-4 h-4" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                {backTarget.isHistory ? 'Back · Swipe Right' : 'Previous · Swipe Right'}
              </span>
              <span className="block text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                {backTitle}
              </span>
            </span>
          </button>
        ) : (
          <div className="hidden sm:block" aria-hidden="true" />
        )}

        <div className="hidden sm:flex flex-col items-center justify-center text-center px-3">
          <span className="font-mono-num text-xs font-semibold text-slate-700 dark:text-slate-300">
            Page {currentIdx + 1} of {totalPages}
          </span>
          <span className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
            {backTarget ? 'Swipe ← / → or use arrows' : 'Swipe ← or click Next'}
          </span>
        </div>

        <button
          type="button"
          onClick={onForwardOrNext}
          disabled={!forwardTarget}
          className={`group min-h-[52px] flex items-center justify-end gap-2.5 px-3.5 py-2.5 rounded-xl border text-right transition-colors ${
            forwardTarget
              ? 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] hover:border-slate-300 dark:hover:border-slate-700'
              : 'border-slate-200/60 dark:border-slate-800/50 bg-slate-50/70 dark:bg-slate-900/40 opacity-50 cursor-not-allowed'
          }`}
        >
          <span className="min-w-0 flex-1">
            <span className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
              {forwardTarget
                ? forwardTarget.isHistory
                  ? 'Forward · Swipe Left'
                  : 'Next · Swipe Left'
                : 'End of Sequence'}
            </span>
            <span className="block text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
              {forwardTitle}
            </span>
          </span>
          <span
            className={`p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 transition-colors shrink-0 ${
              forwardTarget ? 'group-hover:accent-text' : ''
            }`}
          >
            <ArrowRight className="w-4 h-4" />
          </span>
        </button>
      </div>
    </nav>
  );
}

export function SwipeGestureEdgeOverlay({
  swipePreview,
  backTarget,
  forwardTarget,
}: {
  swipePreview: SwipePreviewState;
  backTarget: NavTarget | null;
  forwardTarget: NavTarget | null;
}) {
  if (!swipePreview.active || !swipePreview.direction) return null;

  const isRightSwipe = swipePreview.direction === 'right';
  const target = isRightSwipe ? backTarget : forwardTarget;
  if (!target) return null;
  const label = VIEW_META[target.view]?.shortLabel || 'Page';
  const actionWord = isRightSwipe
    ? target.isHistory
      ? 'Back'
      : 'Prev'
    : target.isHistory
      ? 'Forward'
      : 'Next';

  const offset = Math.min(22, swipePreview.progress * 22);

  return (
    <div
      aria-hidden="true"
      className={`fixed top-1/2 -translate-y-1/2 z-50 pointer-events-none transition-opacity duration-75 ${
        isRightSwipe ? 'left-3' : 'right-3'
      }`}
      style={{
        opacity: Math.max(0.35, swipePreview.progress),
        transform: `translate(${isRightSwipe ? offset : -offset}px, -50%) scale(${
          swipePreview.ready ? 1.04 : 0.96
        })`,
      }}
    >
      <div
        className={`flex items-center gap-2 px-3.5 py-2.5 rounded-2xl border shadow-lg backdrop-blur-md text-xs font-semibold ${
          swipePreview.ready
            ? 'accent-bg text-white border-transparent'
            : 'bg-white/95 dark:bg-slate-900/95 text-slate-800 dark:text-slate-100 border-slate-200 dark:border-slate-700'
        }`}
      >
        {isRightSwipe && <ArrowLeft className="w-4 h-4 shrink-0" />}
        <div className="leading-tight">
          <div className="text-[10px] opacity-80">{actionWord}</div>
          <div className="whitespace-nowrap">{label}</div>
        </div>
        {!isRightSwipe && <ArrowRight className="w-4 h-4 shrink-0" />}
      </div>
    </div>
  );
}
