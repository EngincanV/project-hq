// The shared Markdown editor with the Studio image policy: pasted, dropped or picked images are held to the Studio
// limits (5 MB images, 1 MB SVG) and to the studio's storage budget, and stored in a folder inside the studio, so
// they count against that budget.
import { MarkdownDoc, type MarkdownDocProps } from '../../components/markdown/MarkdownDoc';
import { checkStudioImage } from './studioImages';
import { useUploadBudget } from './useUploadBudget';

export interface StudioMarkdownDocProps extends Omit<MarkdownDocProps, 'assetsDir' | 'checkImage' | 'uploadGuard'> {
  /** Image folder inside the studio: `studioAssetsDir(slug)`, a production's `assets/` or a set's own folder. */
  assetsDir: string;
}

/** The project slug of a content path inside a project (`projects/<slug>/...`). */
function projectSlugOf(path: string): string {
  const [root, slug] = path.split('/');
  return root === 'projects' && slug ? slug : '';
}

export function StudioMarkdownDoc(props: StudioMarkdownDocProps) {
  const guard = useUploadBudget(projectSlugOf(props.assetsDir));
  return <MarkdownDoc {...props} checkImage={checkStudioImage} uploadGuard={guard} />;
}
