// Test helper for the library sections: renders one section at a route against a MemoryStorage (English UI).
import type { ReactElement } from 'react';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { CurrentProjectProvider } from '../../../app/ProjectLayout';
import { setLang } from '../../../i18n';
import { StorageProvider } from '../../../storage';
import { MemoryStorage } from '../../../storage/memory';
import { ToastProvider } from '../../../ui';

export const SLUG = 'demo';
export const STUDIO = `projects/${SLUG}/studio`;

function Location() {
  return <output data-testid="location">{useLocation().pathname}</output>;
}

/** Renders `element` for each of `paths` (route patterns), starting at `at`; `files` may be a ready storage. */
export function renderSection(element: ReactElement, paths: string[], at: string, files: Record<string, string | Uint8Array> | MemoryStorage = {}) {
  setLang('en');
  const storage = files instanceof MemoryStorage ? files : new MemoryStorage(files);
  const utils = render(
    <StorageProvider storage={storage}>
      <ToastProvider>
        <CurrentProjectProvider value={{ slug: SLUG, meta: { schema: 1, name: 'Demo', type: 'other', status: 'building' } }}>
          <MemoryRouter initialEntries={[at]}>
            <Routes>
              {paths.map((p) => (
                <Route key={p} path={p} element={element} />
              ))}
            </Routes>
            <Location />
          </MemoryRouter>
        </CurrentProjectProvider>
      </ToastProvider>
    </StorageProvider>,
  );
  return { storage, ...utils };
}

export const location = () => screen.getByTestId('location').textContent;

export async function readJson(storage: MemoryStorage, path: string): Promise<Record<string, unknown>> {
  return JSON.parse((await storage.readText(path)) ?? 'null');
}
