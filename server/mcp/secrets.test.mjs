// findSecrets: well-known credential formats match; ordinary text does not.
import { describe, expect, it } from 'vitest';
import { findSecrets } from './secrets.mjs';

// Built at runtime so this file itself never contains a token-shaped literal.
const rep = (s, n) => s.repeat(n);
const SAMPLES = {
  'GitHub token': `token: ghp_${rep('aB3dE5fG7h', 4)}`,
  'GitHub fine-grained token': `github_pat_${rep('11ABCDE0', 3)}_${rep('xY9', 10)}`,
  'AWS access key id': `aws_access_key_id = AKIA${rep('Q7XZ', 4)}`,
  'private key block': `-----BEGIN ${'OPENSSH'} PRIVATE KEY-----\nabc\n-----END OPENSSH PRIVATE KEY-----`,
  'API secret key (sk-…)': `OPENAI_KEY=sk-proj-${rep('a1B2c3D4', 5)}`,
  'Stripe secret key': `sk_${'live'}_${rep('4eC39HqLyjWDarjtT1zdp7dc', 1)}`,
  'Slack token': `xoxb-${rep('1234567890', 2)}-abcdefABCDEF`,
  'Slack webhook URL': `https://hooks.slack.com/services/T0000/B0000/${rep('XXXXyyyy', 3)}`,
  'Google API key': `key=AIza${rep('SyD-9tSrke72PouQMnMX7', 1)}${rep('a', 14)}`,
  'npm token': `//registry.npmjs.org/:_authToken=npm_${rep('aBcD1234', 4)}${'zz00'}`,
};

describe('findSecrets', () => {
  for (const [name, text] of Object.entries(SAMPLES)) {
    it(`finds a ${name}`, () => {
      expect(findSecrets(`some text\n${text}\nmore`)).toContain(name);
    });
  }

  it.each([
    ['a sha256 hash', 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'],
    ['a UUID', '3f2504e0-4f89-11d3-9a0c-0305e82c3301'],
    ['a normal URL', 'See https://example.com/docs/getting-started?tab=1#install for details.'],
    ['the word token', 'Paste your GitHub token in Settings; the token stays in the browser. sk- prefix keys are secret.'],
    ['a slug starting with sk-', 'sk-learning-path-for-beginners-and-advanced-users'],
    ['a git commit sha', 'Fixed in 8b9ec12f9a3c4d5e6f708192a3b4c5d6e7f80912.'],
    ['an AWS-looking word', 'AKIA is the prefix of AWS access key ids.'],
    ['empty text', ''],
  ])('does not flag %s', (_name, text) => {
    expect(findSecrets(text)).toEqual([]);
  });
});

describe('findSecrets, fix round (D11 / L-3)', () => {
  const extra = {
    'password in a URL': `see https://admin:${'S3cretPassw0rd'}@db.example.com/x`,
    'JSON Web Token': `eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.${'dozjgNryP4J3jVmNHl0w5N_XgL0n3I9PlFUP0THsR8U'}`,
    'Google OAuth client secret': `GOCSPX-${rep('a1B2c3D4e5F6g7', 2)}`,
    'Stripe secret key': `rk_${'live'}_${rep('a1', 15)}`,
    'Stripe webhook secret': `whsec_${rep('Ab12', 8)}`,
    'bearer token': `Authorization: Bearer ${rep('x9Y8z7', 5)}`,
    'token in a URL query': `https://api.example.com/v1?access_token=${'ya29.a0AfH6SMBx1234567890abcdefghij'}`,
    'AWS secret access key': `aws_secret_access_key = ${'wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY'}`,
  };
  for (const [name, text] of Object.entries(extra)) {
    it(`finds a ${name}`, () => expect(findSecrets(`x ${text} y`)).toContain(name));
  }

  it('finds a JSON-escaped GitHub token and the exact MCP token, without echoing either', () => {
    const escaped = JSON.stringify({ k: `ghp_${rep('A1b2', 9)}` }).replace('ghp_', '\\u0067hp_');
    expect(findSecrets(escaped)).toContain('GitHub token');
    const token = 'project-hq-token-abcdefghijklmnop';
    expect(findSecrets(`config: ${token}`, { exact: [token] })).toEqual(['Project HQ MCP token']);
    expect(findSecrets('config: nothing', { exact: [token, null] })).toEqual([]);
  });

  it.each([
    ['a URL with a placeholder password', 'postgres://user:***@db.example.com/app and https://user:<password>@host/x'],
    ['an example bearer header', 'Authorization: Bearer YOUR_TOKEN_HERE'],
    ['a hex hash in a query', 'https://example.com/file?token=e3b0c44298fc1c149afbf4c8996fb92427ae41e4'],
    ['a plain URL with a user', 'ssh://git@github.com/example/repo.git'],
  ])('does not flag %s', (_name, text) => {
    expect(findSecrets(text)).toEqual([]);
  });

  it('stays linear on hostile input', () => {
    const inputs = ['sk-' + 'a-'.repeat(200000) + '!', 'a://' + 'b:'.repeat(200000), 'Bearer ' + 'a'.repeat(500000), 'eyJ' + 'a'.repeat(300000) + '.', '\\u'.repeat(200000)];
    // Wall-clock budget: linear takes tens of ms per input (up to ~270 ms on a saturated machine); a quadratic or
    // backtracking pattern on 200k-500k characters takes minutes. 2 s keeps that signal without flaking on busy CI.
    for (const text of inputs) {
      const t = performance.now();
      findSecrets(text);
      expect(performance.now() - t).toBeLessThan(2_000);
    }
  });
});
