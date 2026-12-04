// SVG checks for images agents store (studio_image_add, file_write .svg). Linear scans only: no regex runs over the
// document, so hostile input cannot make the single-threaded server backtrack (D9).
//
// looksLikeSvg: optional BOM / whitespace, optional `<?xml ...?>`, any comments, an optional DOCTYPE, then `<svg`.
// svgProblems: a small tokenizer that accepts self-contained SVG only:
// - elements from an allowlist of SVG (and RDF / Dublin Core metadata) names, compared by local name so a prefix
//   (`<s:script>`) changes nothing; no DOCTYPE / ENTITY / other `<!` declarations; no processing instruction other
//   than the leading `<?xml ...?>`;
// - no event handler attributes (on...), href / xlink:href only to `#fragments`, no `javascript:` anywhere after
//   decoding character references, url() only to `#fragments`;
// - <set> / <animate*> may not target href or an event handler;
// - CSS (style attributes, <style>) after decoding escapes and dropping comments: no @import, image-set(), image(),
//   expression(), -moz-binding, behavior, and url() only to `#fragments`.

const ELEMENTS = new Set(
  (
    'svg g defs symbol use title desc metadata switch view a style ' +
    'path rect circle ellipse line polyline polygon text tspan textpath ' +
    'lineargradient radialgradient stop pattern clippath mask marker image ' +
    'filter feblend fecolormatrix fecomponenttransfer fecomposite feconvolvematrix fediffuselighting ' +
    'fedisplacementmap fedistantlight fedropshadow feflood fefunca fefuncb fefuncg fefuncr fegaussianblur feimage ' +
    'femerge femergenode femorphology feoffset fepointlight fespecularlighting fespotlight fetile feturbulence ' +
    'animate animatetransform animatemotion set mpath ' +
    // RDF / Creative Commons / Dublin Core metadata written by editors
    'rdf description work format type agent creator publisher date rights license permits requires prohibits ' +
    'li bag seq alt source subject language identifier relation coverage contributor'
  ).split(' '),
);

const ANIMATION = new Set(['animate', 'animatetransform', 'animatemotion', 'set']);

const NAMED_REFS = { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" };

/** Is `c` XML whitespace? @param {string | undefined} c */
const isSpace = (c) => c === ' ' || c === '\t' || c === '\n' || c === '\r';

/**
 * Whether the text starts like an SVG document (used to sniff image bytes).
 * @param {string} text
 */
export function looksLikeSvg(text) {
  let i = 0;
  const n = text.length;
  if (text.charCodeAt(0) === 0xfeff) i = 1;
  const skipSpace = () => {
    while (i < n && isSpace(text[i])) i++;
  };
  skipSpace();
  if (text.startsWith('<?xml', i)) {
    const end = text.indexOf('?>', i);
    if (end < 0) return false;
    i = end + 2;
    skipSpace();
  }
  for (;;) {
    if (text.startsWith('<!--', i)) {
      const end = text.indexOf('-->', i + 4);
      if (end < 0) return false;
      i = end + 3;
      skipSpace();
    } else if (text.slice(i, i + 9).toUpperCase() === '<!DOCTYPE') {
      const end = text.indexOf('>', i);
      if (end < 0) return false;
      i = end + 1;
      skipSpace();
    } else break;
  }
  if (text.slice(i, i + 4).toLowerCase() !== '<svg') return false;
  const next = text[i + 4];
  return next === undefined || isSpace(next) || next === '>' || next === '/';
}

/**
 * Decodes XML character references (`&#106;`, `&#x6a;`, `&amp;`...). Unknown named references are kept.
 * @param {string} value
 */
export function decodeRefs(value) {
  let out = '';
  let i = 0;
  for (;;) {
    const amp = value.indexOf('&', i);
    if (amp < 0) return out + value.slice(i);
    out += value.slice(i, amp);
    let semi = -1;
    for (let k = amp + 1; k < value.length && k <= amp + 12; k++) {
      if (value[k] === ';') {
        semi = k;
        break;
      }
    }
    if (semi < 0) {
      out += '&';
      i = amp + 1;
      continue;
    }
    const ref = value.slice(amp + 1, semi);
    let ch;
    if (ref[0] === '#') {
      const code = ref[1] === 'x' || ref[1] === 'X' ? parseInt(ref.slice(2), 16) : parseInt(ref.slice(1), 10);
      if (Number.isInteger(code) && code >= 0 && code <= 0x10ffff) ch = String.fromCodePoint(code);
    } else if (Object.hasOwn(NAMED_REFS, ref)) ch = NAMED_REFS[/** @type {keyof typeof NAMED_REFS} */ (ref)];
    if (ch === undefined) {
      out += '&';
      i = amp + 1;
    } else {
      out += ch;
      i = semi + 1;
    }
  }
}

/**
 * CSS text with comments removed and escapes decoded (`\69` -> `i`, `\:` -> `:`), lower-cased.
 * @param {string} css
 */
export function normalizeCss(css) {
  let out = '';
  let i = 0;
  const n = css.length;
  while (i < n) {
    const c = css[i];
    if (c === '/' && css[i + 1] === '*') {
      const end = css.indexOf('*/', i + 2);
      i = end < 0 ? n : end + 2;
      continue;
    }
    if (c === '\\') {
      let j = i + 1;
      let hex = '';
      while (j < n && hex.length < 6 && /[0-9a-fA-F]/.test(css[j])) hex += css[j++];
      if (hex) {
        const code = parseInt(hex, 16);
        out += code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '�';
        if (isSpace(css[j])) j++;
        i = j;
      } else {
        out += css[j] ?? '';
        i = j + 1;
      }
      continue;
    }
    out += c;
    i++;
  }
  return out.toLowerCase();
}

/** Text without whitespace and control characters, lower-cased (how browsers read a URL scheme). @param {string} v */
function compact(v) {
  let out = '';
  for (const ch of v) if (ch > ' ' && ch !== '\u007f') out += ch;
  return out.toLowerCase();
}

/** Problems of the url(...) references in normalized text: only #fragments are allowed. @param {string} text */
function urlProblems(text) {
  const problems = [];
  let i = 0;
  while (problems.length < 20) {
    const at = text.indexOf('url(', i);
    if (at < 0) break;
    // look at most 200 characters ahead, so many "url(" without ")" stay linear
    const window = text.slice(at + 4, at + 204);
    const close = window.indexOf(')');
    const arg = compact(close < 0 ? window : window.slice(0, close)).replace(/^["']/, '');
    if (!arg.startsWith('#')) problems.push(`an external reference (url(${arg.slice(0, 60)}))`);
    i = at + 4;
  }
  return problems;
}

/** @param {string} css */
function cssProblems(css) {
  const v = normalizeCss(css);
  const problems = urlProblems(v);
  const flat = compact(v);
  if (flat.includes('@import')) problems.push('a CSS @import');
  for (const fn of ['image-set(', 'image(', 'cross-fade(', 'expression(', '-moz-binding', 'behavior:']) {
    if (flat.includes(fn)) problems.push(`CSS ${fn.replace(/[(:]$/, '')}`);
  }
  if (flat.includes('javascript:')) problems.push('a javascript: URL');
  return problems;
}

/**
 * Everything that makes an SVG unsafe to store, as short phrases; empty when it is self-contained and inert.
 * @param {string} svg
 * @returns {string[]}
 */
export function svgProblems(svg) {
  const problems = new Set();
  const add = (/** @type {string} */ p) => problems.add(p);
  const n = svg.length;
  /** @type {string[]} */
  const stack = [];
  let i = 0;
  let sawElement = false;
  let first = svg.charCodeAt(0) === 0xfeff ? 1 : 0;
  while (first < n && isSpace(svg[first])) first++;
  const styleText = (/** @type {string} */ text) => {
    if (stack[stack.length - 1] === 'style') for (const p of cssProblems(decodeRefs(text))) add(p);
  };
  while (i < n) {
    const lt = svg.indexOf('<', i);
    if (lt < 0) {
      styleText(svg.slice(i));
      break;
    }
    styleText(svg.slice(i, lt));
    if (svg.startsWith('<!--', lt)) {
      const end = svg.indexOf('-->', lt + 4);
      if (end < 0) return [...problems, 'an unterminated comment'];
      i = end + 3;
      continue;
    }
    if (svg.startsWith('<![CDATA[', lt)) {
      const end = svg.indexOf(']]>', lt + 9);
      if (end < 0) return [...problems, 'an unterminated CDATA section'];
      if (stack[stack.length - 1] === 'style') for (const p of cssProblems(svg.slice(lt + 9, end))) add(p);
      i = end + 3;
      continue;
    }
    if (svg[lt + 1] === '!') {
      add('a DOCTYPE or entity declaration');
      const end = svg.indexOf('>', lt);
      i = end < 0 ? n : end + 1;
      continue;
    }
    if (svg[lt + 1] === '?') {
      const end = svg.indexOf('?>', lt);
      if (end < 0) return [...problems, 'an unterminated processing instruction'];
      if (!(lt === first && svg.startsWith('<?xml', lt) && isSpace(svg[lt + 5]))) add('a processing instruction');
      i = end + 2;
      continue;
    }
    if (svg[lt + 1] === '/') {
      const end = svg.indexOf('>', lt);
      if (end < 0) return [...problems, 'an unterminated end tag'];
      stack.pop();
      i = end + 1;
      continue;
    }
    // start tag: name, attributes, `>` or `/>`
    let j = lt + 1;
    while (j < n && !isSpace(svg[j]) && svg[j] !== '>' && svg[j] !== '/') j++;
    const name = svg.slice(lt + 1, j);
    if (!name) {
      add('a stray "<"');
      i = lt + 1;
      continue;
    }
    const local = name.slice(name.lastIndexOf(':') + 1).toLowerCase();
    if (!ELEMENTS.has(local)) add(`a <${name.slice(0, 40)}> element`);
    if (!sawElement && local !== 'svg') add('a root element other than <svg>');
    sawElement = true;
    let selfClosing = false;
    for (;;) {
      while (j < n && isSpace(svg[j])) j++;
      if (j >= n) return [...problems, 'an unterminated start tag'];
      if (svg[j] === '>') {
        j++;
        break;
      }
      if (svg[j] === '/' && svg[j + 1] === '>') {
        selfClosing = true;
        j += 2;
        break;
      }
      const nameStart = j;
      while (j < n && !isSpace(svg[j]) && svg[j] !== '=' && svg[j] !== '>' && !(svg[j] === '/' && svg[j + 1] === '>')) j++;
      const attr = svg.slice(nameStart, j);
      if (!attr) {
        j++;
        continue;
      }
      while (j < n && isSpace(svg[j])) j++;
      let value = '';
      if (svg[j] === '=') {
        j++;
        while (j < n && isSpace(svg[j])) j++;
        const q = svg[j];
        if (q === '"' || q === "'") {
          const end = svg.indexOf(q, j + 1);
          if (end < 0) return [...problems, 'an unterminated attribute value'];
          value = svg.slice(j + 1, end);
          j = end + 1;
        } else {
          const vs = j;
          while (j < n && !isSpace(svg[j]) && svg[j] !== '>') j++;
          value = svg.slice(vs, j);
        }
      }
      checkAttribute(local, attr, decodeRefs(value), add);
    }
    if (!selfClosing) stack.push(local);
    i = j;
  }
  if (!sawElement) add('no <svg> element');
  return [...problems];
}

/**
 * @param {string} element local name, lower case
 * @param {string} attr attribute name as written
 * @param {string} value decoded value
 * @param {(p: string) => void} add
 */
function checkAttribute(element, attr, value, add) {
  const lower = attr.toLowerCase();
  const local = lower.slice(lower.lastIndexOf(':') + 1);
  if (lower === 'xmlns' || lower.startsWith('xmlns:')) return;
  if (local.startsWith('on')) add('an event handler attribute (on...=)');
  const flat = compact(value);
  if (flat.includes('javascript:') || flat.includes('vbscript:')) add('a javascript: URL');
  if (local === 'href' || local === 'src') {
    if (flat && !flat.startsWith('#')) add(`an external reference (href="${value.trim().slice(0, 60)}")`);
  }
  if (local === 'style') {
    for (const p of cssProblems(value)) add(p);
  } else {
    for (const p of urlProblems(value.toLowerCase())) add(p);
  }
  if (ANIMATION.has(element) && local === 'attributename') {
    const target = flat.slice(flat.lastIndexOf(':') + 1);
    if (target === 'href' || target === 'src' || target.startsWith('on') || target === 'style') add(`an animation of "${value.trim().slice(0, 40)}"`);
  }
}
