// The routes under `p/:slug/studio`, as one fragment for App.tsx and the test helper. The pages are code-split: they
// load (as one chunk) the first time a Studio route opens, with the app's spinner meanwhile.
import { lazy, Suspense, type ComponentType } from 'react';
import { Route } from 'react-router-dom';
import { Spinner } from '../../ui';

type Pages = typeof import('./pages');

const loadPages = () => import('./pages');

function page(name: keyof Pages) {
  return lazy(async () => ({ default: (await loadPages())[name] as ComponentType }));
}

const StudioTab = page('StudioTab');
const ProductionsView = page('ProductionsView');
const ProductionPage = page('ProductionPage');
const SetupPage = page('SetupPage');
const InstructionsSection = page('InstructionsSection');
const ContextSection = page('ContextSection');
const PlaybooksSection = page('PlaybooksSection');
const TemplatesSection = page('TemplatesSection');
const LessonsSection = page('LessonsSection');
const CharactersSection = page('CharactersSection');
const VisualsSection = page('VisualsSection');

export function studioRoutes() {
  return (
    <Route
      path="studio"
      element={
        <Suspense fallback={<Spinner center />}>
          <StudioTab />
        </Suspense>
      }
    >
      <Route index element={<ProductionsView />} />
      <Route path="productions/:id" element={<ProductionPage />} />
      <Route path="setup" element={<SetupPage />} />
      <Route path="instructions" element={<InstructionsSection />} />
      <Route path="context" element={<ContextSection />} />
      <Route path="context/:name" element={<ContextSection />} />
      <Route path="playbooks" element={<PlaybooksSection />} />
      <Route path="playbooks/:name" element={<PlaybooksSection />} />
      <Route path="templates" element={<TemplatesSection />} />
      <Route path="templates/:name" element={<TemplatesSection />} />
      <Route path="lessons" element={<LessonsSection />} />
      <Route path="characters" element={<CharactersSection />} />
      <Route path="characters/:id" element={<CharactersSection />} />
      <Route path="visuals" element={<VisualsSection />} />
      <Route path="visuals/:id" element={<VisualsSection />} />
    </Route>
  );
}
