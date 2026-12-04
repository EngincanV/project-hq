// Keeps a draft from being lost by leaving the page. While `dirty`: closing or reloading the tab asks the browser's
// own question (`beforeunload`), and a click on an in-app link (the HashRouter's `#/...` hrefs, or `/...` in tests)
// is held back until the user confirms. The app uses a non-data router, so `useBlocker` is not available; browser
// back / forward are not intercepted.
import { useCallback, useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';

/** The in-app path an href points at, or null for anything else (external links, downloads, anchors). */
export function appPathOf(href: string | null): string | null {
  if (!href) return null;
  if (href.startsWith('#/')) return href.slice(1);
  if (href.startsWith('/') && !href.startsWith('//')) return href;
  return null;
}

export interface LeaveGuard {
  /** The path the user tried to open, waiting for a decision; null when nothing is waiting. */
  pending: string | null;
  /** Stay on the page (keep the draft). */
  stay: () => void;
  /** Go to the pending path; call after dropping the draft. */
  leave: () => void;
}

export function useLeaveGuard(dirty: boolean): LeaveGuard {
  const navigate = useNavigate();
  const location = useLocation();
  const here = location.pathname + location.search;
  const [pending, setPending] = useState<string | null>(null);

  useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = ''; // older browsers need it set to show the question
    };
    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = event.target instanceof Element ? event.target.closest('a[href]') : null;
      if (!link || (link.getAttribute('target') ?? '_self') !== '_self' || link.hasAttribute('download')) return;
      const path = appPathOf(link.getAttribute('href'));
      if (!path || path === here) return;
      // capture phase: runs before the router's own click handler, which then sees defaultPrevented and stays put
      event.preventDefault();
      setPending(path);
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    document.addEventListener('click', onClick, true);
    return () => {
      window.removeEventListener('beforeunload', onBeforeUnload);
      document.removeEventListener('click', onClick, true);
    };
  }, [dirty, here]);

  const stay = useCallback(() => setPending(null), []);
  const leave = useCallback(() => {
    if (pending) navigate(pending);
    setPending(null);
  }, [navigate, pending]);

  return { pending, stay, leave };
}
