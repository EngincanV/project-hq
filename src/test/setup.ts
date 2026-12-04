// Global test setup for tests under src/ (jsdom environment).
import '@testing-library/jest-dom/vitest';
import 'fake-indexeddb/auto';
import { configure } from '@testing-library/react';

// Code-splitting vs. findBy*/waitFor. The Studio pages (StudioRoutes.tsx -> import('./pages')), the Studio summary on
// the overview (OverviewSummary.tsx -> import('../studio/StudioSummary')) and the starter kits (kit.ts -> loadKits())
// are dynamic imports. In a test, the first of them evaluates a large module graph after render, while Suspense shows
// the spinner; on a loaded CI runner that alone took longer than Testing Library's default 1000 ms, and the first
// findBy* of a file failed ("Unable to find role=heading ..."). So every app test file resolves these modules before
// its tests run (vitest isolates modules per file, so this runs per file): React.lazy then renders the page right
// after one microtask, and the tests measure the UI, not module loading. The hook timeout is generous for the same
// reason (loading is the slow part on a busy runner).
beforeAll(async () => {
  await Promise.all([
    import('../features/studio/pages'),
    import('../features/studio/StudioSummary'),
    import('../features/studio/kit').then(({ loadKits }) => loadKits()),
  ]);
}, 60_000);

// Headroom for slow runners on top of the preload: rendering and first effects of a large page (no module loading)
// can still approach 1000 ms when the machine is saturated. A real failure still fails, it just reports later.
configure({ asyncUtilTimeout: 5_000 });
