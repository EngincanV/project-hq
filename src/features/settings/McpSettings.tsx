import { RefreshCw } from 'lucide-react';
import { useCallback, useEffect, useId, useState, type ReactNode } from 'react';
import { useMessages } from '../../i18n';
import { Badge, Button, ConfirmDialog, cx, Select, useToast } from '../../ui';
import { CopyButton } from '../project-shared/CopyButton';
import { mcpMessages, type McpMessages } from './mcpMessages';
import { createMcpServices, McpSettingsError, type McpConfig, type McpMode, type McpServices } from './mcpServices';
import {
  authHeader,
  claudeCodeHttpCommand,
  claudeCodeStdioCommand,
  claudeDesktopConfig,
  maskToken,
  shellFor,
  tokenTail,
} from './mcpSnippets';
import styles from './McpSettings.module.css';
import pageStyles from './SettingsPage.module.css';

const MODES: readonly McpMode[] = ['on', 'read-only', 'off'];

function errorText(err: unknown, t: McpMessages): string {
  if (err instanceof McpSettingsError && err.code && t.errors[err.code]) return t.errors[err.code];
  return err instanceof Error ? err.message : String(err);
}

interface McpSettingsProps {
  /** Replaces the server calls (tests). */
  services?: McpServices;
}

/**
 * Local mode: the built-in MCP server. Turns it on, read-only or off and shows how Claude Code, Claude Desktop
 * and HTTP clients connect, with every command built from GET /api/mcp/config. The token is never shown, only
 * its last four characters; the copy buttons copy the real value.
 */
export function McpSettings({ services: injected }: McpSettingsProps) {
  const t = useMessages(mcpMessages);
  const toast = useToast();
  const id = useId();
  const [services] = useState(() => injected ?? createMcpServices());
  const [config, setConfig] = useState<McpConfig | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [savingMode, setSavingMode] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [regenerating, setRegenerating] = useState(false);

  const load = useCallback(() => {
    let alive = true;
    setLoadError(null);
    services.load().then(
      (c) => alive && setConfig(c),
      (err: unknown) => alive && setLoadError(err instanceof Error ? err.message : String(err)),
    );
    return () => {
      alive = false;
    };
  }, [services]);
  useEffect(load, [load]);

  if (loadError) {
    return (
      <>
        <p className={pageStyles.intro}>{t.intro}</p>
        <p className={pageStyles.note} role="alert">
          {t.loadFailed(loadError)}
        </p>
        <div>
          <Button icon={<RefreshCw size={16} />} onClick={() => load()}>
            {t.retry}
          </Button>
        </div>
      </>
    );
  }
  if (!config) {
    return (
      <>
        <p className={pageStyles.intro}>{t.intro}</p>
        <p className={pageStyles.note}>{t.loading}</p>
      </>
    );
  }

  async function changeMode(mode: McpMode) {
    if (!config || mode === config.mode) return;
    setSavingMode(true);
    try {
      const next = await services.setMode(mode);
      setConfig(next);
      toast.show(t.modeSaved(t.modes[next.mode]), 'success');
    } catch (err) {
      toast.show(t.modeFailed(errorText(err, t)), 'error');
    } finally {
      setSavingMode(false);
    }
  }

  async function regenerate() {
    setRegenerating(true);
    try {
      setConfig(await services.regenerateToken());
      toast.show(t.regenerated, 'success');
    } catch (err) {
      toast.show(t.regenerateFailed(errorText(err, t)), 'error');
    } finally {
      setRegenerating(false);
      setConfirming(false);
    }
  }

  const shell = shellFor(config.platform);
  const header = authHeader(config.token);
  const masked = maskToken(config.token);
  const hidden = <TokenText masked={masked} label={t.tokenHidden(tokenTail(config.token))} />;

  return (
    <>
      <p className={pageStyles.intro}>{t.intro}</p>

      <div className={styles.mode}>
        <Select<McpMode>
          label={t.modeLabel}
          value={config.mode}
          onChange={(mode) => void changeMode(mode)}
          options={MODES.map((value) => ({ value, label: t.modes[value] }))}
          hint={t.modeHint}
          disabled={savingMode || config.modeLocked}
        />
      </div>
      {config.modeLocked && (
        <p className={pageStyles.warning} role="note">
          {t.modeLocked}
        </p>
      )}
      <p className={cx(pageStyles.note, styles.wrap)}>{t.settingsFile(config.file)}</p>

      <div aria-live="polite" className={styles.live}>
        {!config.enabled && <p className={styles.callout}>{t.offNote}</p>}
        {config.enabled && config.readOnly && <p className={styles.callout}>{t.readOnlyNote}</p>}
      </div>

      {config.enabled && (
        <>
          {config.demo && (
            <p className={pageStyles.warning} role="note">
              {t.demoNote}
            </p>
          )}

          <section className={styles.block} aria-labelledby={`${id}-code`}>
            <h3 id={`${id}-code`} className={pageStyles.subTitle}>
              <span className={styles.titleRow}>
                {t.codeTitle}
                <Badge tone="accent">{t.recommended}</Badge>
              </span>
            </h3>
            <p className={pageStyles.note}>
              {t.codeIntro} {shell === 'windows' && t.codeWindows}
            </p>
            <Snippet value={claudeCodeStdioCommand(config.stdio, shell)} what={t.codeWhat} />
          </section>

          <section className={styles.block} aria-labelledby={`${id}-desktop`}>
            <h3 id={`${id}-desktop`} className={pageStyles.subTitle}>
              {t.desktopTitle}
            </h3>
            <p className={pageStyles.note}>{t.desktopIntro}</p>
            <Snippet value={claudeDesktopConfig(config.stdio)} what={t.desktopWhat} />
            <p className={pageStyles.note}>{t.desktopWhere}</p>
          </section>

          <section className={styles.block} aria-labelledby={`${id}-http`}>
            <h3 id={`${id}-http`} className={pageStyles.subTitle}>
              {t.httpTitle}
            </h3>
            <p className={pageStyles.note}>
              {t.httpIntro} {config.settingsMode === 'desktop' && t.httpDesktopNote}
            </p>
            <dl className={pageStyles.facts}>
              <dt>{t.httpUrl}</dt>
              <dd className={pageStyles.pathRow}>
                <code>{config.http.url}</code>
                <CopyButton value={config.http.url} what={t.httpUrlWhat} />
              </dd>
              <dt>{t.httpHeader}</dt>
              <dd className={pageStyles.pathRow}>
                <code>
                  Authorization: Bearer {hidden}
                </code>
                <CopyButton value={header} what={t.httpHeaderWhat} />
              </dd>
            </dl>
            <p className={pageStyles.note}>{t.httpCommand}</p>
            <Snippet
              value={claudeCodeHttpCommand(config.http.url, config.token, shell)}
              display={maskedCommand(claudeCodeHttpCommand(config.http.url, config.token, shell), config.token, hidden)}
              what={t.httpCommandWhat}
            />
            <div>
              <Button icon={<RefreshCw size={16} />} onClick={() => setConfirming(true)}>
                {t.regenerate}
              </Button>
            </div>
          </section>
        </>
      )}

      <section className={styles.block} aria-labelledby={`${id}-can`}>
        <h3 id={`${id}-can`} className={pageStyles.subTitle}>
          {t.canTitle}
        </h3>
        <ul className={styles.list}>
          {t.can.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      </section>

      <ConfirmDialog
        open={confirming}
        title={t.regenerateTitle}
        message={t.regenerateText}
        confirmLabel={t.regenerateConfirm}
        danger
        busy={regenerating}
        onConfirm={() => void regenerate()}
        onCancel={() => setConfirming(false)}
      />
    </>
  );
}

/** The masked token: bullets + last four on screen, a name for screen readers that does not read the bullets. */
function TokenText({ masked, label }: { masked: string; label: string }) {
  return (
    <>
      <span aria-hidden="true">{masked}</span>
      <span className="visually-hidden">{label}</span>
    </>
  );
}

/** `command` with the token replaced by its masked form. */
function maskedCommand(command: string, token: string, hidden: ReactNode): ReactNode {
  const at = command.indexOf(token);
  if (at === -1 || !token) return command;
  return (
    <>
      {command.slice(0, at)}
      {hidden}
      {command.slice(at + token.length)}
    </>
  );
}

/** A code block with a copy button; `display` replaces what is shown (the copied value stays `value`). */
function Snippet({ value, what, display }: { value: string; what: string; display?: ReactNode }) {
  return (
    <div className={styles.snippet}>
      <pre className={styles.code}>
        <code>{display ?? value}</code>
      </pre>
      <div className={styles.copy}>
        <CopyButton value={value} what={what} />
      </div>
    </div>
  );
}
