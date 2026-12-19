import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';

let activeScrollLocks = 0;
let savedHtmlOverflow = '';
let savedBodyOverflow = '';

export function acquireScrollLock(): () => void {
  if (activeScrollLocks === 0) {
    savedHtmlOverflow = document.documentElement.style.overflow;
    savedBodyOverflow = document.body.style.overflow;
    document.documentElement.style.overflow = 'hidden';
    document.body.style.overflow = 'hidden';
  }
  activeScrollLocks += 1;

  let released = false;
  return () => {
    if (released) return;
    released = true;
    activeScrollLocks = Math.max(0, activeScrollLocks - 1);
    if (activeScrollLocks === 0) {
      document.documentElement.style.overflow = savedHtmlOverflow;
      document.body.style.overflow = savedBodyOverflow;
    }
  };
}

export function isScrollLocked(): boolean {
  return activeScrollLocks > 0;
}

export function ModalPortal({ children }: { children: React.ReactNode }) {
  useEffect(() => acquireScrollLock(), []);
  return createPortal(children, document.body);
}
