import React, { useEffect, useRef, useState, useCallback } from 'react';

export interface SwipePreviewState {
  active: boolean;
  direction: 'left' | 'right' | null;
  dx: number;
  progress: number; // 0..1
  ready: boolean;
}

interface UsePageSwipeNavigationOptions {
  enabled: boolean;
  canNavigateBack?: boolean;
  canNavigateForward?: boolean;
  onNavigateBackOrPrev: () => void;
  onNavigateForwardOrNext: () => void;
}

const SWIPE_LOCK_THRESHOLD = 14;
const SWIPE_COMMIT_DISTANCE = 68;
const SWIPE_FLICK_MIN_DISTANCE = 36;
const SWIPE_FLICK_VELOCITY = 0.45; // px/ms

function isInteractiveInputTarget(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  if (!el || typeof el.closest !== 'function') return false;
  return Boolean(
    el.closest(
      'input, textarea, select, option, [contenteditable="true"], [role="slider"], [data-no-page-swipe="true"]'
    )
  );
}

function hasHorizontalScrollableAncestor(target: EventTarget | null): boolean {
  let node = target as HTMLElement | null;
  while (node && node !== document.body && node !== document.documentElement) {
    const style = window.getComputedStyle(node);
    const overflowX = style.overflowX;
    if (
      (overflowX === 'auto' || overflowX === 'scroll') &&
      node.scrollWidth > node.clientWidth + 4
    ) {
      return true;
    }
    node = node.parentElement;
  }
  return false;
}

export function usePageSwipeNavigation({
  enabled,
  canNavigateBack = true,
  canNavigateForward = true,
  onNavigateBackOrPrev,
  onNavigateForwardOrNext,
}: UsePageSwipeNavigationOptions) {
  const [swipePreview, setSwipePreview] = useState<SwipePreviewState>({
    active: false,
    direction: null,
    dx: 0,
    progress: 0,
    ready: false,
  });

  const touchTrackerRef = useRef<{
    tracking: boolean;
    lockedAxis: 'horizontal' | 'vertical' | null;
    startX: number;
    startY: number;
    startTime: number;
    lastX: number;
  }>({
    tracking: false,
    lockedAxis: null,
    startX: 0,
    startY: 0,
    startTime: 0,
    lastX: 0,
  });

  const wheelTrackerRef = useRef<{
    accumX: number;
    lastEventAt: number;
    cooldownUntil: number;
  }>({
    accumX: 0,
    lastEventAt: 0,
    cooldownUntil: 0,
  });

  const resetSwipe = useCallback(() => {
    touchTrackerRef.current.tracking = false;
    touchTrackerRef.current.lockedAxis = null;
    setSwipePreview((prev) =>
      prev.active
        ? { active: false, direction: null, dx: 0, progress: 0, ready: false }
        : prev
    );
  }, []);

  // Keyboard shortcuts: Alt + ArrowLeft / ArrowRight, and [ / ]
  useEffect(() => {
    if (!enabled) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inEditable =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if (e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey) {
        if (e.key === 'ArrowLeft') {
          e.preventDefault();
          if (canNavigateBack) onNavigateBackOrPrev();
          return;
        }
        if (e.key === 'ArrowRight') {
          e.preventDefault();
          if (canNavigateForward) onNavigateForwardOrNext();
          return;
        }
      }

      if (!inEditable && !e.metaKey && !e.ctrlKey && !e.altKey) {
        if (e.key === '[') {
          e.preventDefault();
          if (canNavigateBack) onNavigateBackOrPrev();
        } else if (e.key === ']') {
          e.preventDefault();
          if (canNavigateForward) onNavigateForwardOrNext();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [enabled, canNavigateBack, canNavigateForward, onNavigateBackOrPrev, onNavigateForwardOrNext]);

  const onTouchStart = useCallback(
    (e: React.TouchEvent<HTMLElement>) => {
      if (!enabled || e.touches.length !== 1) {
        resetSwipe();
        return;
      }
      if (isInteractiveInputTarget(e.target) || hasHorizontalScrollableAncestor(e.target)) {
        resetSwipe();
        return;
      }
      const touch = e.touches[0];
      touchTrackerRef.current = {
        tracking: true,
        lockedAxis: null,
        startX: touch.clientX,
        startY: touch.clientY,
        startTime: Date.now(),
        lastX: touch.clientX,
      };
    },
    [enabled, resetSwipe]
  );

  const onTouchMove = useCallback(
    (e: React.TouchEvent<HTMLElement>) => {
      const tracker = touchTrackerRef.current;
      if (!enabled || !tracker.tracking || e.touches.length !== 1) return;

      const touch = e.touches[0];
      const dx = touch.clientX - tracker.startX;
      const dy = touch.clientY - tracker.startY;
      const absDx = Math.abs(dx);
      const absDy = Math.abs(dy);
      tracker.lastX = touch.clientX;

      if (!tracker.lockedAxis) {
        if (Math.max(absDx, absDy) < SWIPE_LOCK_THRESHOLD) return;
        // Require clean horizontal intent so vertical scrolling is never hijacked
        if (absDx > absDy * 1.45) {
          tracker.lockedAxis = 'horizontal';
        } else {
          tracker.lockedAxis = 'vertical';
          tracker.tracking = false;
          return;
        }
      }

      if (tracker.lockedAxis === 'horizontal') {
        const direction: 'left' | 'right' = dx > 0 ? 'right' : 'left';
        if (
          (direction === 'right' && !canNavigateBack) ||
          (direction === 'left' && !canNavigateForward)
        ) {
          setSwipePreview((prev) =>
            prev.active
              ? { active: false, direction: null, dx: 0, progress: 0, ready: false }
              : prev
          );
          return;
        }
        const progress = Math.min(1, absDx / SWIPE_COMMIT_DISTANCE);
        const ready = absDx >= SWIPE_COMMIT_DISTANCE;
        setSwipePreview({
          active: true,
          direction,
          dx,
          progress,
          ready,
        });
      }
    },
    [enabled, canNavigateBack, canNavigateForward]
  );

  const onTouchEnd = useCallback(
    (e: React.TouchEvent<HTMLElement>) => {
      const tracker = touchTrackerRef.current;
      if (!enabled || !tracker.tracking || tracker.lockedAxis !== 'horizontal') {
        resetSwipe();
        return;
      }

      const endX = e.changedTouches[0]?.clientX ?? tracker.lastX;
      const dx = endX - tracker.startX;
      const absDx = Math.abs(dx);
      const elapsed = Math.max(1, Date.now() - tracker.startTime);
      const velocity = absDx / elapsed;

      const committed =
        absDx >= SWIPE_COMMIT_DISTANCE ||
        (absDx >= SWIPE_FLICK_MIN_DISTANCE && velocity >= SWIPE_FLICK_VELOCITY);

      resetSwipe();

      if (!committed) return;
      if (dx > 0) {
        // Swipe right -> Go Back / Previous page
        if (canNavigateBack) onNavigateBackOrPrev();
      } else {
        // Swipe left -> Go Forward / Next page
        if (canNavigateForward) onNavigateForwardOrNext();
      }
    },
    [enabled, canNavigateBack, canNavigateForward, onNavigateBackOrPrev, onNavigateForwardOrNext, resetSwipe]
  );

  const onTouchCancel = useCallback(() => {
    resetSwipe();
  }, [resetSwipe]);

  // Trackpad two-finger horizontal swipe navigation
  const onWheel = useCallback(
    (e: React.WheelEvent<HTMLElement>) => {
      if (!enabled) return;
      // Only consider strong horizontal trackpad gestures
      if (Math.abs(e.deltaX) < 6 || Math.abs(e.deltaX) <= Math.abs(e.deltaY) * 1.75) {
        return;
      }
      if (isInteractiveInputTarget(e.target) || hasHorizontalScrollableAncestor(e.target)) {
        return;
      }

      const now = Date.now();
      const wt = wheelTrackerRef.current;
      if (now < wt.cooldownUntil) return;

      if (now - wt.lastEventAt > 240) {
        wt.accumX = 0;
      }
      wt.lastEventAt = now;
      wt.accumX += e.deltaX;

      if (Math.abs(wt.accumX) >= 135) {
        const swipeDelta = wt.accumX;
        wt.accumX = 0;
        wt.cooldownUntil = now + 850;
        if (swipeDelta < 0) {
          // Trackpad two-finger swipe right (content pushed right -> negative deltaX) -> Back / Previous
          if (canNavigateBack) onNavigateBackOrPrev();
        } else {
          // Trackpad two-finger swipe left (positive deltaX) -> Forward / Next
          if (canNavigateForward) onNavigateForwardOrNext();
        }
      }
    },
    [enabled, canNavigateBack, canNavigateForward, onNavigateBackOrPrev, onNavigateForwardOrNext]
  );

  return {
    swipePreview,
    gestureHandlers: {
      onTouchStart,
      onTouchMove,
      onTouchEnd,
      onTouchCancel,
      onWheel,
    },
  };
}
