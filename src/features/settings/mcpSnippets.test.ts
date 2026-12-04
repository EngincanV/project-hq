import {
  claudeCodeHttpCommand,
  claudeCodeStdioCommand,
  claudeDesktopConfig,
  maskToken,
  posixQuote,
  shellFor,
  windowsQuote,
} from './mcpSnippets';

const packaged = {
  command: '/Applications/Project HQ.app/Contents/MacOS/Project HQ',
  args: ['/Applications/Project HQ.app/Contents/Resources/app.asar/server/mcp/stdio.mjs', '--user-data-dir', '/Users/me/Library/Application Support/Project HQ'],
  env: { ELECTRON_RUN_AS_NODE: '1' },
};

describe('quoting', () => {
  it.each([
    ['plain/path-1.mjs', 'plain/path-1.mjs'],
    ['with space', "'with space'"],
    ["it's", "'it'\\''s'"],
    ['', "''"],
    ['$HOME', "'$HOME'"],
  ])('posix %j', (word, quoted) => {
    expect(posixQuote(word)).toBe(quoted);
  });

  it.each([
    ['C:\\Apps\\hq.exe', 'C:\\Apps\\hq.exe'],
    ['C:\\Program Files\\Project HQ\\Project HQ.exe', '"C:\\Program Files\\Project HQ\\Project HQ.exe"'],
    ['a&b', '"a&b"'],
  ])('windows %j', (word, quoted) => {
    expect(windowsQuote(word)).toBe(quoted);
  });

  it('picks the shell from the platform', () => {
    expect(shellFor('win32')).toBe('windows');
    expect(shellFor('darwin')).toBe('posix');
    expect(shellFor('linux')).toBe('posix');
  });
});

describe('claudeCodeStdioCommand', () => {
  it('puts --env before --transport, and the server after --', () => {
    expect(claudeCodeStdioCommand(packaged, 'posix')).toBe(
      "claude mcp add --env ELECTRON_RUN_AS_NODE=1 --transport stdio --scope user project-hq -- '/Applications/Project HQ.app/Contents/MacOS/Project HQ' " +
        "'/Applications/Project HQ.app/Contents/Resources/app.asar/server/mcp/stdio.mjs' --user-data-dir '/Users/me/Library/Application Support/Project HQ'",
    );
  });

  it('has no --env without environment variables', () => {
    expect(claudeCodeStdioCommand({ command: '/usr/local/bin/node', args: ['/w/hq/server/mcp/stdio.mjs'], env: {} }, 'posix')).toBe(
      'claude mcp add --transport stdio --scope user project-hq -- /usr/local/bin/node /w/hq/server/mcp/stdio.mjs',
    );
  });

  it('quotes for cmd on Windows', () => {
    const win = { command: 'C:\\Users\\me\\AppData\\Local\\Programs\\Project HQ\\Project HQ.exe', args: ['C:\\x\\app.asar\\server\\mcp\\stdio.mjs'], env: { ELECTRON_RUN_AS_NODE: '1' } };
    expect(claudeCodeStdioCommand(win, 'windows')).toBe(
      'claude mcp add --env ELECTRON_RUN_AS_NODE=1 --transport stdio --scope user project-hq -- "C:\\Users\\me\\AppData\\Local\\Programs\\Project HQ\\Project HQ.exe" C:\\x\\app.asar\\server\\mcp\\stdio.mjs',
    );
  });
});

describe('claudeCodeHttpCommand', () => {
  it('passes the token in an Authorization header', () => {
    expect(claudeCodeHttpCommand('http://127.0.0.1:4173/api/mcp', 'tok_123', 'posix')).toBe(
      "claude mcp add --transport http --scope user project-hq http://127.0.0.1:4173/api/mcp --header 'Authorization: Bearer tok_123'",
    );
    expect(claudeCodeHttpCommand('http://127.0.0.1:4173/api/mcp', 'tok_123', 'windows')).toContain('--header "Authorization: Bearer tok_123"');
  });
});

describe('claudeDesktopConfig', () => {
  it('is the mcpServers block with command, args and env', () => {
    expect(JSON.parse(claudeDesktopConfig(packaged))).toEqual({ mcpServers: { 'project-hq': packaged } });
  });

  it('leaves out an empty env', () => {
    expect(JSON.parse(claudeDesktopConfig({ command: 'node', args: ['x'], env: {} }))).toEqual({ mcpServers: { 'project-hq': { command: 'node', args: ['x'] } } });
  });
});

it('maskToken keeps only the last four characters', () => {
  expect(maskToken('abcdefghijklmnop')).toBe('••••mnop');
});
