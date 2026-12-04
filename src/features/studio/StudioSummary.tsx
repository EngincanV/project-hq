// One line about the project's Studio for the overview: how many productions are active, or that it is not set up.
import { Link } from 'react-router-dom';
import { studioPath } from './routes';
import { useProductions } from './useProductions';
import { useStudioConfig } from './useStudioConfig';

interface StudioSummaryProps {
  slug: string;
  labels: { notSetUp: string; active: (n: number) => string };
  className?: string;
}

export function StudioSummary({ slug, labels, className }: StudioSummaryProps) {
  const { missing, loading } = useStudioConfig(slug);
  const { productions } = useProductions(slug);
  if (loading) return null;
  const active = productions.filter((p) => p.production?.status === 'active').length;
  return (
    <Link to={studioPath(slug)} className={className}>
      {missing ? labels.notSetUp : labels.active(active)}
    </Link>
  );
}
