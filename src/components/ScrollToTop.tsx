import { useLayoutEffect } from 'react';
import { useLocation, useNavigationType } from 'react-router-dom';

/**
 * Resets scroll position when the route changes.
 *
 * Without this, React Router leaves the window scrolled wherever the previous
 * page was. The symptoms are confusing rather than obviously broken:
 *
 *   - navigating from a long page to a short one lands at the *bottom* of the
 *     new page (the browser clamps the old offset to the new maximum), so the
 *     page looks like it can't be scrolled any further and its top is never seen
 *   - navigating between two long pages lands somewhere arbitrary in the middle
 *
 * Back/forward navigation (`POP`) is deliberately left alone so the browser's
 * own scroll restoration can return the user to where they were.
 *
 * `useLayoutEffect` runs before paint, so the new page is never briefly shown
 * at the old offset. `behavior: 'instant'` is explicit rather than inherited,
 * so this can't be turned into an animation by a stylesheet change.
 *
 * React Router's own `<ScrollRestoration>` is not used here because it requires
 * a data router (`createBrowserRouter`); this app uses `<BrowserRouter>`.
 */
export function ScrollToTop() {
  const { pathname } = useLocation();
  const navigationType = useNavigationType();

  useLayoutEffect(() => {
    if (navigationType === 'POP') return;
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  }, [pathname, navigationType]);

  return null;
}
