// "Let the assistant edit instructions and pinned context": the agentGuidance switch of studio.json. Off (locked)
// is the default; the MCP server then refuses to change instructions.md, the pinned context docs and the pinned list.
import { useState } from 'react';
import { useMessages } from '../../../i18n';
import { useToast } from '../../../ui';
import { Switch } from '../../project-shared/Switch';
import { isGuidanceLocked, type StudioConfig } from '../model';
import { setupMessages } from '../setupMessages';
import type { StudioConfigUpdate } from '../useStudioConfig';
import styles from './Setup.module.css';

interface GuidanceCardProps {
  config: StudioConfig;
  update: (fn: StudioConfigUpdate) => Promise<boolean>;
}

export function GuidanceCard({ config, update }: GuidanceCardProps) {
  const t = useMessages(setupMessages);
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const open = !isGuidanceLocked(config);

  const toggle = async (next: boolean) => {
    setBusy(true);
    const ok = await update((c) => ({ ...c, agentGuidance: next ? 'open' : 'locked' }));
    setBusy(false);
    if (ok) toast.show(next ? t.guidanceOpened : t.guidanceLocked, 'success');
  };

  return (
    <section className={styles.card} aria-labelledby="setup-guidance">
      <h2 id="setup-guidance" className={styles.cardTitle}>
        {t.guidanceTitle}
      </h2>
      <Switch
        label={t.guidanceSwitch}
        checked={open}
        disabled={busy}
        onChange={(v) => void toggle(v)}
        description={
          <>
            {t.guidanceText} {t.guidanceImportHint}
          </>
        }
      />
    </section>
  );
}
