import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { setLang } from '../../i18n';
import { StorageProvider, type StorageMode } from '../../storage';
import { MemoryStorage } from '../../storage/memory';
import { ToastProvider } from '../../ui';
import { McpSettings } from './McpSettings';
import { mcpMessages } from './mcpMessages';
import { McpSettingsError, type McpConfig, type McpServices } from './mcpServices';
import { SettingsPage } from './SettingsPage';

const TOKEN = 'secret-token-0123456789-WXYZ';
const t = mcpMessages.en;

function config(over: Partial<McpConfig> = {}): McpConfig {
  return {
    enabled: true,
    readOnly: false,
    mode: 'on',
    modeLocked: false,
    settingsMode: 'desktop',
    file: '/Users/me/Library/Application Support/Project HQ/settings.json',
    demo: false,
    platform: 'darwin',
    http: { url: 'http://127.0.0.1:51234/api/mcp' },
    stdio: {
      command: '/Applications/Project HQ.app/Contents/MacOS/Project HQ',
      args: ['/Applications/Project HQ.app/Contents/Resources/app.asar/server/mcp/stdio.mjs', '--user-data-dir', '/Users/me/Library/Application Support/Project HQ'],
      env: { ELECTRON_RUN_AS_NODE: '1' },
    },
    token: TOKEN,
    ...over,
  };
}

function mockServices(initial = config(), over: Partial<McpServices> = {}) {
  let current = initial;
  return {
    load: vi.fn<McpServices['load']>(async () => current),
    setMode: vi.fn<McpServices['setMode']>(async (mode) => (current = { ...current, mode, enabled: mode !== 'off', readOnly: mode === 'read-only' })),
    regenerateToken: vi.fn<McpServices['regenerateToken']>(async () => (current = { ...current, token: 'brand-new-token-000000-ABCD' })),
    ...over,
  };
}

function renderMcp(services: McpServices) {
  return render(
    <ToastProvider>
      <McpSettings services={services} />
    </ToastProvider>,
  );
}

const localServices = {
  load: async () => ({ mode: 'web' as const, root: '/w/c', contentDir: 'content', demo: false, file: '/w/.env.local', envOverride: false, pinned: false }),
  test: async () => {
    throw new Error('not used');
  },
  save: async () => {
    throw new Error('not used');
  },
};

function renderPage(mode: StorageMode, mcpServices: McpServices) {
  return render(
    <StorageProvider storage={new MemoryStorage()} mode={mode}>
      <ToastProvider>
        <MemoryRouter>
          <SettingsPage localServices={localServices} mcpServices={mcpServices} services={{ test: vi.fn(), save: vi.fn(), disconnect: vi.fn() }} />
        </MemoryRouter>
      </ToastProvider>
    </StorageProvider>,
  );
}

beforeEach(() => {
  localStorage.clear();
  setLang('en');
});

describe('McpSettings', () => {
  it('renders the snippets from the config, stdio first and marked as recommended', async () => {
    renderMcp(mockServices());
    const code = await screen.findByRole('region', { name: /Claude Code/ });
    expect(within(code).getByText(t.recommended)).toBeInTheDocument();
    expect(code).toHaveTextContent(
      "claude mcp add --env ELECTRON_RUN_AS_NODE=1 --transport stdio --scope user project-hq -- '/Applications/Project HQ.app/Contents/MacOS/Project HQ'",
    );
    const desktop = screen.getByRole('region', { name: t.desktopTitle });
    expect(desktop).toHaveTextContent('"mcpServers"');
    expect(desktop).toHaveTextContent('"ELECTRON_RUN_AS_NODE": "1"');
    expect(desktop).toHaveTextContent('Settings > Developer > Edit Config');
    const http = screen.getByRole('region', { name: t.httpTitle });
    expect(http).toHaveTextContent('http://127.0.0.1:51234/api/mcp');
    expect(http).toHaveTextContent(t.httpDesktopNote);
    expect(screen.getByRole('region', { name: t.canTitle })).toHaveTextContent('cannot approve Studio gates');
  });

  it('never shows the token; the copy buttons copy the real value', async () => {
    const user = userEvent.setup();
    const { container } = renderMcp(mockServices());
    await screen.findByRole('region', { name: t.httpTitle });
    expect(container).not.toHaveTextContent(TOKEN);
    expect(container.textContent).toContain('••••WXYZ');
    expect(screen.getAllByText(t.tokenHidden('WXYZ')).length).toBeGreaterThan(0);
    expect(t.tokenHidden('WXYZ')).not.toContain('•');

    await user.click(screen.getByRole('button', { name: `Copy ${t.httpHeaderWhat}` }));
    expect(await navigator.clipboard.readText()).toBe(`Authorization: Bearer ${TOKEN}`);
    await user.click(screen.getByRole('button', { name: `Copy ${t.httpCommandWhat}` }));
    expect(await navigator.clipboard.readText()).toContain(`--header 'Authorization: Bearer ${TOKEN}'`);
    await user.click(screen.getByRole('button', { name: `Copy ${t.codeWhat}` }));
    expect(await navigator.clipboard.readText()).toMatch(/^claude mcp add --env ELECTRON_RUN_AS_NODE=1 /);
  });

  it('regenerates the token only after confirming', async () => {
    const user = userEvent.setup();
    const services = mockServices();
    const { container } = renderMcp(services);
    await user.click(await screen.findByRole('button', { name: t.regenerate }));
    const dialog = screen.getByRole('dialog', { name: t.regenerateTitle });
    expect(dialog).toHaveTextContent('must be updated');
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(services.regenerateToken).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: t.regenerate }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: t.regenerateConfirm }));
    await waitFor(() => expect(container.textContent).toContain('••••ABCD'));
    expect(services.regenerateToken).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(await screen.findByText(t.regenerated)).toBeInTheDocument();
  });

  it('changes the mode through the API and reflects the answer', async () => {
    const user = userEvent.setup();
    const services = mockServices();
    renderMcp(services);
    const select = await screen.findByRole('combobox', { name: t.modeLabel });
    await user.selectOptions(select, 'read-only');
    expect(services.setMode).toHaveBeenCalledWith('read-only');
    expect(await screen.findByText(t.readOnlyNote)).toBeInTheDocument();

    await user.selectOptions(select, 'off');
    expect(await screen.findByText(t.offNote)).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: /Claude Code/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: t.regenerate })).not.toBeInTheDocument();
    expect(select).toHaveValue('off');
  });

  it('keeps the mode when saving fails and says why', async () => {
    const user = userEvent.setup();
    const services = mockServices(config(), {
      setMode: vi.fn(async () => {
        throw new McpSettingsError('HQ_MCP is set', 'env_override');
      }),
    });
    renderMcp(services);
    await user.selectOptions(await screen.findByRole('combobox', { name: t.modeLabel }), 'off');
    expect(await screen.findByText(t.modeFailed(t.errors.env_override))).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: t.modeLabel })).toHaveValue('on');
  });

  it('locks the mode when HQ_MCP comes from the environment', async () => {
    renderMcp(mockServices(config({ modeLocked: true, mode: 'read-only', readOnly: true })));
    expect(await screen.findByRole('combobox', { name: t.modeLabel })).toBeDisabled();
    expect(screen.getByText(t.modeLocked)).toBeInTheDocument();
  });

  it('shows the disabled state without snippets', async () => {
    renderMcp(mockServices(config({ enabled: false, mode: 'off' })));
    expect(await screen.findByText(t.offNote)).toBeInTheDocument();
    expect(screen.queryByText(/claude mcp add/)).not.toBeInTheDocument();
    expect(screen.getByRole('region', { name: t.canTitle })).toBeInTheDocument();
  });

  it('explains the demo content but still shows the snippets', async () => {
    renderMcp(mockServices(config({ demo: true, settingsMode: 'web' })));
    expect(await screen.findByText(t.demoNote)).toBeInTheDocument();
    expect(screen.getByRole('region', { name: /Claude Code/ })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: t.httpTitle })).not.toHaveTextContent(t.httpDesktopNote);
  });

  it('writes the Windows variant for cmd', async () => {
    renderMcp(
      mockServices(
        config({
          platform: 'win32',
          stdio: { command: 'C:\\Program Files\\Project HQ\\Project HQ.exe', args: ['C:\\Program Files\\Project HQ\\resources\\app.asar\\server\\mcp\\stdio.mjs'], env: { ELECTRON_RUN_AS_NODE: '1' } },
        }),
      ),
    );
    const code = await screen.findByRole('region', { name: /Claude Code/ });
    expect(code).toHaveTextContent('-- "C:\\Program Files\\Project HQ\\Project HQ.exe" "C:\\Program Files\\Project HQ\\resources\\app.asar\\server\\mcp\\stdio.mjs"');
    expect(code).toHaveTextContent(t.codeWindows);
  });

  it('shows the error with a retry that loads again', async () => {
    const user = userEvent.setup();
    const load = vi.fn<McpServices['load']>(async () => config());
    load.mockRejectedValueOnce(new Error('HTTP 500'));
    const services = mockServices(config(), { load });
    renderMcp(services);
    expect(await screen.findByRole('alert')).toHaveTextContent(t.loadFailed('HTTP 500'));
    await user.click(screen.getByRole('button', { name: t.retry }));
    expect(await screen.findByRole('region', { name: /Claude Code/ })).toBeInTheDocument();
    expect(load).toHaveBeenCalledTimes(2);
  });

  it('renders in Turkish', async () => {
    setLang('tr');
    renderMcp(mockServices());
    expect(await screen.findByRole('combobox', { name: mcpMessages.tr.modeLabel })).toBeInTheDocument();
    expect(screen.getByText(mcpMessages.tr.recommended)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: mcpMessages.tr.regenerate })).toBeInTheDocument();
  });
});

describe('SettingsPage: Claude (MCP) section', () => {
  it('is shown in local mode', async () => {
    const services = mockServices();
    renderPage('local', services);
    expect(screen.getByRole('heading', { name: t.title })).toBeInTheDocument();
    expect(await screen.findByRole('combobox', { name: t.modeLabel })).toBeInTheDocument();
    expect(services.load).toHaveBeenCalled();
  });

  it('is only a note in GitHub mode, without calling the local server', () => {
    const services = mockServices();
    renderPage('github', services);
    expect(screen.getByText(t.githubNote)).toBeInTheDocument();
    expect(screen.queryByRole('combobox', { name: t.modeLabel })).not.toBeInTheDocument();
    expect(services.load).not.toHaveBeenCalled();
  });

  it('is only a note in GitHub mode in Turkish too', () => {
    setLang('tr');
    renderPage('github', mockServices());
    expect(screen.getByRole('heading', { name: mcpMessages.tr.title })).toBeInTheDocument();
    expect(screen.getByText(mcpMessages.tr.githubNote)).toBeInTheDocument();
  });
});
