import { useEffect, useState } from 'react';

export type DeviceScreenClass =
  | 'mobile-xs'
  | 'mobile'
  | 'tablet'
  | 'laptop'
  | 'desktop-wide';

export type ViewportOrientation = 'portrait' | 'landscape';

export interface DeviceViewportState {
  width: number;
  height: number;
  deviceClass: DeviceScreenClass;
  orientation: ViewportOrientation;
  isMobile: boolean;
  isTablet: boolean;
  isDesktop: boolean;
  isCompactHeight: boolean;
  hasCoarsePointer: boolean;
}

function classifyDeviceWidth(width: number): DeviceScreenClass {
  if (width < 380) return 'mobile-xs';
  if (width < 768) return 'mobile';
  if (width < 1024) return 'tablet';
  if (width < 1440) return 'laptop';
  return 'desktop-wide';
}

function readViewportState(): DeviceViewportState {
  if (typeof window === 'undefined') {
    return {
      width: 1280,
      height: 800,
      deviceClass: 'laptop',
      orientation: 'landscape',
      isMobile: false,
      isTablet: false,
      isDesktop: true,
      isCompactHeight: false,
      hasCoarsePointer: false,
    };
  }

  const vv = window.visualViewport;
  const width = Math.round(vv?.width || window.innerWidth || 1280);
  const height = Math.round(vv?.height || window.innerHeight || 800);
  const deviceClass = classifyDeviceWidth(width);
  const orientation: ViewportOrientation = width >= height ? 'landscape' : 'portrait';
  const hasCoarsePointer =
    typeof window.matchMedia === 'function'
      ? window.matchMedia('(pointer: coarse)').matches
      : false;

  return {
    width,
    height,
    deviceClass,
    orientation,
    isMobile: width < 768,
    isTablet: width >= 768 && width < 1024,
    isDesktop: width >= 1024,
    isCompactHeight: height <= 640,
    hasCoarsePointer,
  };
}

function syncRootDataset(state: DeviceViewportState): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.dataset.deviceClass = state.deviceClass;
  root.dataset.orientation = state.orientation;
  root.dataset.compactHeight = state.isCompactHeight ? 'true' : 'false';
  root.dataset.pointer = state.hasCoarsePointer ? 'coarse' : 'fine';
}

/**
 * Tracks live device viewport dimensions, orientation, pointer modality, and
 * device size class so layout chrome adapts dynamically on resize or rotation.
 */
export function useDeviceViewport(): DeviceViewportState {
  const [viewport, setViewport] = useState<DeviceViewportState>(() => {
    const initial = readViewportState();
    syncRootDataset(initial);
    return initial;
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;

    let rafId: number | null = null;

    const update = () => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
      }
      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        const next = readViewportState();
        syncRootDataset(next);
        setViewport((prev) => {
          if (
            prev.width === next.width &&
            prev.height === next.height &&
            prev.deviceClass === next.deviceClass &&
            prev.orientation === next.orientation &&
            prev.isCompactHeight === next.isCompactHeight &&
            prev.hasCoarsePointer === next.hasCoarsePointer
          ) {
            return prev;
          }
          return next;
        });
      });
    };

    update();
    window.addEventListener('resize', update, { passive: true });
    window.addEventListener('orientationchange', update, { passive: true });
    window.visualViewport?.addEventListener('resize', update, { passive: true });

    const coarseQuery =
      typeof window.matchMedia === 'function' ? window.matchMedia('(pointer: coarse)') : null;
    coarseQuery?.addEventListener?.('change', update);

    return () => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
      }
      window.removeEventListener('resize', update);
      window.removeEventListener('orientationchange', update);
      window.visualViewport?.removeEventListener('resize', update);
      coarseQuery?.removeEventListener?.('change', update);
    };
  }, []);

  return viewport;
}
