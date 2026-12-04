// Every page of the Studio tab, as one module: StudioRoutes.tsx loads it lazily, so Studio (and the shared model it
// uses) is its own chunk that only downloads when a Studio route opens.
export { StudioTab } from './StudioTab';
export { ProductionsView } from './productions/ProductionsView';
export { ProductionPage } from './production/ProductionPage';
export { SetupPage } from './setup/SetupPage';
export {
  CharactersSection,
  ContextSection,
  InstructionsSection,
  LessonsSection,
  PlaybooksSection,
  TemplatesSection,
  VisualsSection,
} from './library';
