// The three doc sections, each a DocsSection of one kind (the routes mount these without props).
import { DocsSection } from './DocsSection';

export function ContextSection() {
  return <DocsSection kind="context" />;
}

export function PlaybooksSection() {
  return <DocsSection kind="playbook" />;
}

export function TemplatesSection() {
  return <DocsSection kind="template" />;
}
