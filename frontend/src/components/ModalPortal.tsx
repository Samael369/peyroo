import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';

let activeModalCount = 0;
let savedHtmlOverflow = '';
let savedBodyOverflow = '';

export function ModalPortal({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    if (activeModalCount === 0) {
      savedHtmlOverflow = document.documentElement.style.overflow;
      savedBodyOverflow = document.body.style.overflow;
      document.documentElement.style.overflow = 'hidden';
      document.body.style.overflow = 'hidden';
    }
    activeModalCount += 1;

    return () => {
      activeModalCount = Math.max(0, activeModalCount - 1);
      if (activeModalCount === 0) {
        document.documentElement.style.overflow = savedHtmlOverflow;
        document.body.style.overflow = savedBodyOverflow;
      }
    };
  }, []);

  return createPortal(children, document.body);
}
