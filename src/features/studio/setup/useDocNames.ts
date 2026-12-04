// Names of the playbooks and templates in a studio (Markdown files directly in playbooks/ and templates/), for the
// pickers of the formats editor.
import { useStorageQuery } from '../../../data';
import { docDir } from '../model';

/** Doc names (file names without .md) directly inside `dir`. */
export function docNames(dir: string, paths: readonly string[]): string[] {
  return paths
    .map((p) => p.slice(dir.length + 1))
    .filter((rest) => rest.endsWith('.md') && !rest.includes('/'))
    .map((rest) => rest.slice(0, -3))
    .sort((a, b) => a.localeCompare(b));
}

export function useDocNames(slug: string) {
  const playbookDir = docDir(slug, 'playbook');
  const templateDir = docDir(slug, 'template');
  const query = useStorageQuery(`studio-doc-names:${slug}`, async (s) => {
    const [playbooks, templates] = await Promise.all([s.list(playbookDir), s.list(templateDir)]);
    return { playbooks: docNames(playbookDir, playbooks), templates: docNames(templateDir, templates) };
  });
  return { playbooks: query.data?.playbooks ?? [], templates: query.data?.templates ?? [] };
}
