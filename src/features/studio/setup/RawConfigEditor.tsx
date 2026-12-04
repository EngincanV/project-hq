// studio.json as text: a plain textarea holding a draft, saved only with an explicit Save and only when the text is
// a valid studio.json (JSON, an object, no problems from validateStudioConfig). The write is a compare-and-swap
// against the text the draft started from, so a change made elsewhere meanwhile (MCP, another tab) is never
// overwritten. Closed by default unless the file is broken.
import { useId, useMemo, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { useMessages } from '../../../i18n';
import { useStorage } from '../../../storage';
import { Button, ConfirmDialog, useToast } from '../../../ui';
import { studioErrorText } from '../errors';
import { studioMessages } from '../messages';
import { parseStudioConfig, studioConfigPath, validateStudioConfig } from '../model';
import { replaceFile } from '../queue';
import { setupMessages } from '../setupMessages';
import { useLeaveGuard } from './useLeaveGuard';
import styles from './Setup.module.css';

type RawCheck = { ok: true } | { ok: false; kind: 'json'; detail: string } | { ok: false; kind: 'object' } | { ok: false; kind: 'problems'; problems: { path: string; code: string }[] };

/** Whether `text` may be saved as studio.json. Pure. */
function checkRawConfig(text: string): RawCheck {
  try {
    JSON.parse(text);
  } catch (err) {
    return { ok: false, kind: 'json', detail: err instanceof Error ? err.message : String(err) };
  }
  const config = parseStudioConfig(text);
  if (!config) return { ok: false, kind: 'object' };
  const problems = validateStudioConfig(config);
  return problems.length > 0 ? { ok: false, kind: 'problems', problems } : { ok: true };
}

interface RawConfigEditorProps {
  slug: string;
  /** The file text as stored (null = missing). */
  text: string | null;
  alwaysOpen?: boolean;
}

export function RawConfigEditor({ slug, text, alwaysOpen = false }: RawConfigEditorProps) {
  const t = useMessages(setupMessages);
  const s = useMessages(studioMessages);
  const storage = useStorage();
  const toast = useToast();
  const id = useId();
  const [open, setOpen] = useState(alwaysOpen);
  // The draft and the stored text it started from; null while the user has not typed.
  const [draft, setDraft] = useState<{ text: string; base: string | null } | null>(null);
  const [saving, setSaving] = useState(false);
  const shown = alwaysOpen || open;
  const dirty = draft !== null && draft.text !== draft.base;
  const guard = useLeaveGuard(dirty);
  const value = draft?.text ?? text ?? '';
  const check = useMemo(() => checkRawConfig(value), [value]);
  const changedElsewhere = dirty && draft.base !== text;

  const save = async () => {
    if (!draft || !check.ok) return;
    setSaving(true);
    try {
      await replaceFile(storage, studioConfigPath(slug), draft.text, draft.base);
      setDraft(null);
      toast.show(t.rawSaved, 'success');
    } catch (err) {
      toast.show(studioErrorText(err, s), 'error');
    } finally {
      setSaving(false);
    }
  };

  const problemText = (code: string) => (t.problems as Record<string, string>)[code] ?? code;

  return (
    <div className={styles.raw}>
      {!alwaysOpen && <p className={styles.muted}>{t.rawHint}</p>}
      {!alwaysOpen && (
        <div>
          <Button
            size="sm"
            variant="secondary"
            aria-expanded={open}
            aria-controls={id}
            onClick={() => setOpen(!open)}
          >
            {open ? t.rawClose : t.rawOpen}
          </Button>
        </div>
      )}
      {shown && (
        <div id={id} className={styles.rawEditor}>
          {alwaysOpen && <p className={styles.muted}>{t.rawHint}</p>}
          <label className="visually-hidden" htmlFor={`${id}-text`}>
            {t.rawLabel}
          </label>
          <textarea
            id={`${id}-text`}
            className={styles.rawText}
            value={value}
            spellCheck={false}
            autoCapitalize="off"
            autoComplete="off"
            rows={18}
            aria-invalid={!check.ok}
            aria-describedby={`${id}-status`}
            onChange={(e) => {
              const next = e.target.value;
              setDraft((d) => ({ text: next, base: d ? d.base : text }));
            }}
          />
          <div id={`${id}-status`} className={styles.rawStatus} role="status">
            {!check.ok && (
              <div className={styles.rawProblems}>
                <AlertTriangle size={16} aria-hidden="true" />
                {check.kind === 'json' ? (
                  <span>{t.rawJsonError(check.detail)}</span>
                ) : check.kind === 'object' ? (
                  <span>{t.rawNotObject}</span>
                ) : (
                  <div>
                    <span>{t.rawProblems}</span>
                    <ul>
                      {check.problems.map((p, i) => (
                        <li key={i}>
                          <code>{p.path}</code> {problemText(p.code)}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
            {changedElsewhere && <p className={styles.rawChanged}>{t.rawChanged}</p>}
            {dirty && check.ok && !changedElsewhere && <span className={styles.muted}>{t.rawUnsaved}</span>}
          </div>
          <div className={styles.rawActions}>
            <Button size="sm" variant="primary" loading={saving} disabled={!dirty || !check.ok || changedElsewhere} onClick={() => void save()}>
              {t.rawSave}
            </Button>
            {dirty && (
              <Button size="sm" variant="ghost" onClick={() => setDraft(null)}>
                {changedElsewhere ? t.rawLoadLatest : t.rawDiscard}
              </Button>
            )}
          </div>
        </div>
      )}
      <ConfirmDialog
        open={guard.pending !== null}
        danger
        title={t.leaveTitle}
        message={t.rawLeaveText}
        confirmLabel={t.leaveConfirm}
        cancelLabel={t.stay}
        onCancel={guard.stay}
        onConfirm={() => {
          setDraft(null);
          guard.leave();
        }}
      />
    </div>
  );
}
