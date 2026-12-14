import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';

let activeModalLockCount = 0;
let previousBodyOverflow = '';

interface ModalPortalProps {
  children: React.ReactNode;
  onEscape?: () => void;
}

/**
 * Renders overlays directly into document.body so `position: fixed` modals
 * are never trapped or clipped by ancestor stacking contexts or `backdrop-filter`
 * containing blocks (such as the sticky blurred top header).
 * Also safely reference-counts body scroll locking across nested modals.
 */
export function ModalPortal({ children, onEscape }: ModalPortalProps) {
  useEffect(() => {
    if (typeof document === 'undefined') return;
    if (activeModalLockCount === 0) {
      previousBodyOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
    }
    activeModalLockCount += 1;

    return () => {
      activeModalLockCount = Math.max(0, activeModalLockCount - 1);
      if (activeModalLockCount === 0) {
        document.body.style.overflow = previousBodyOverflow;
      }
    };
  }, []);

  useEffect(() => {
    if (!onEscape) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onEscape();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onEscape]);

  if (typeof document === 'undefined') return null;
  return createPortal(children, document.body);
}
