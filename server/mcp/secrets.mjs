// A small, conservative credential detector for text the MCP tools are asked to write into the content repo
// (which is committed and pushed). It looks for well-known token formats with a fixed prefix or a fixed shape
// (URL credentials, JWTs, bearer headers, key=... query parameters with a long mixed value), so ordinary text
// (hashes, UUIDs, example URLs, the word "token") does not match. A match refuses the write; the refusal names the
// pattern and never echoes the secret. JSON-escaped text (`ghp_...`) is decoded and scanned too, and callers
// can pass exact values to refuse (the server's own MCP token).
//
// Every pattern is linear: no nested or overlapping quantifiers; bounded repeats where a pattern needs context.

/** @type {{ name: string, re: RegExp, check?: (match: RegExpMatchArray) => boolean }[]} */
const PATTERNS = [
  { name: 'GitHub token', re: /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{36,255}\b/ },
  { name: 'GitHub fine-grained token', re: /\bgithub_pat_[A-Za-z0-9_]{22,255}\b/ },
  { name: 'AWS access key id', re: /\b(?:AKIA|ASIA|ABIA|ACCA)[A-Z0-9]{16}\b/ },
  { name: 'AWS secret access key', re: /\baws_secret_access_key["']?\s{0,5}[=:]\s{0,5}["']?[A-Za-z0-9/+=]{40}(?![A-Za-z0-9/+=])/i },
  { name: 'private key block', re: /-----BEGIN (?:[A-Z0-9]+ )*PRIVATE KEY(?: BLOCK)?-----/ },
  {
    name: 'API secret key (sk-…)',
    re: /(?<![A-Za-z0-9_-])sk-[A-Za-z0-9_-]{32,}/,
    // real keys mix letters and digits; a long hyphenated slug like "sk-…-guide" does not
    check: ([m]) => /[0-9]/.test(m) && /[A-Za-z]/.test(m.slice(3)) && !/^sk-[a-z-]+$/.test(m),
  },
  { name: 'Stripe secret key', re: /\b(?:sk|rk)_(?:live|test)_[A-Za-z0-9]{20,}\b/ },
  { name: 'Stripe webhook secret', re: /\bwhsec_[A-Za-z0-9]{24,}\b/ },
  { name: 'Slack token', re: /\bxox[abposr]-[A-Za-z0-9-]{10,}\b/ },
  { name: 'Slack webhook URL', re: /https:\/\/hooks\.slack\.com\/services\/T[A-Za-z0-9]+\/B[A-Za-z0-9]+\/[A-Za-z0-9]{16,}/ },
  { name: 'Google API key', re: /\bAIza[0-9A-Za-z_-]{35}(?![0-9A-Za-z_-])/ },
  { name: 'Google OAuth client secret', re: /\bGOCSPX-[A-Za-z0-9_-]{20,}/ },
  { name: 'npm token', re: /\bnpm_[A-Za-z0-9]{36}\b/ },
  { name: 'JSON Web Token', re: /\beyJ[A-Za-z0-9_-]{8,}\.eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{16,}/ },
  {
    name: 'password in a URL',
    re: /\b[a-z][a-z0-9+.-]{1,20}:\/\/[^\s/:@'"<>]{1,100}:([^\s/@'"<>]{1,200})@/i,
    // placeholders (user:***@, user:<password>@, user:${PASS}@, user:password@) are not secrets
    check: (m) => !/^(?:\*+|x+|\.+|<.*>|\$\{.*\}|\{.*\}|%.*%|pass(?:word)?|secret|changeme|your[-_]?password)$/i.test(m[1]),
  },
  {
    name: 'bearer token',
    re: /\bBearer[ \t]{1,5}([A-Za-z0-9._~+/=-]{24,})/,
    check: (m) => /[0-9]/.test(m[1]) && /[A-Za-z]/.test(m[1]) && !/your|token|example|placeholder/i.test(m[1]),
  },
  {
    name: 'token in a URL query',
    re: /[?&](?:access_token|refresh_token|id_token|api_key|apikey|api-key|token|secret|client_secret|password|auth)=([^\s&#'"<>]{20,})/i,
    check: (m) => /[0-9]/.test(m[1]) && /[A-Za-z]/.test(m[1]) && !/^[0-9a-f]+$/i.test(m[1]) && !/your|example|placeholder/i.test(m[1]),
  },
];

/**
 * Decodes the JSON string escapes that could hide a token (`\uXXXX`, `\/`), leaving everything else as it is.
 * @param {string} text
 */
function decodeJsonEscapes(text) {
  let out = '';
  let i = 0;
  for (;;) {
    const at = text.indexOf('\\', i);
    if (at < 0) return out + text.slice(i);
    out += text.slice(i, at);
    const next = text[at + 1];
    if (next === 'u' && /^[0-9a-fA-F]{4}$/.test(text.slice(at + 2, at + 6))) {
      out += String.fromCharCode(parseInt(text.slice(at + 2, at + 6), 16));
      i = at + 6;
    } else if (next === '/' || next === '\\') {
      out += next;
      i = at + 2;
    } else {
      out += '\\';
      i = at + 1;
    }
  }
}

/**
 * Names of the credential patterns found in `text` (empty when none).
 * @param {string} text
 * @param {{ exact?: (string | null | undefined)[] }} [opts] `exact`: values that must never be written (e.g. the
 *   MCP token); reported as "Project HQ MCP token"
 * @returns {string[]}
 */
export function findSecrets(text, opts = {}) {
  if (typeof text !== 'string' || !text) return [];
  const variants = text.includes('\\') ? [text, decodeJsonEscapes(text)] : [text];
  const found = [];
  for (const { name, re, check } of PATTERNS) {
    const global = new RegExp(re.source, re.flags.includes('g') ? re.flags : re.flags + 'g');
    hit: for (const variant of variants) {
      for (const m of variant.matchAll(global)) {
        if (!check || check(m)) {
          found.push(name);
          break hit;
        }
      }
    }
  }
  for (const value of opts.exact ?? []) {
    if (typeof value === 'string' && value.length >= 16 && variants.some((v) => v.includes(value))) {
      found.push('Project HQ MCP token');
      break;
    }
  }
  return found;
}
