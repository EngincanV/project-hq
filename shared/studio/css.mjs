// @ts-check
// Values from visual sets that the app puts into inline styles: palette colours and font families. Both come from
// files anyone can edit (a collaborator's commit, an agent), so they are checked strictly before use:
// isCssColor accepts real colour syntaxes only (never url(), var(), image(), `;` or braces), and
// sanitizeFontFamily / fontFamilyStack keep only characters a family name needs. Linear checks, no backtracking.

// CSS Color 4 named colours, plus transparent and currentcolor.
const NAMED = new Set(
  (
    'aliceblue antiquewhite aqua aquamarine azure beige bisque black blanchedalmond blue blueviolet brown burlywood ' +
    'cadetblue chartreuse chocolate coral cornflowerblue cornsilk crimson cyan darkblue darkcyan darkgoldenrod ' +
    'darkgray darkgreen darkgrey darkkhaki darkmagenta darkolivegreen darkorange darkorchid darkred darksalmon ' +
    'darkseagreen darkslateblue darkslategray darkslategrey darkturquoise darkviolet deeppink deepskyblue dimgray ' +
    'dimgrey dodgerblue firebrick floralwhite forestgreen fuchsia gainsboro ghostwhite gold goldenrod gray green ' +
    'greenyellow grey honeydew hotpink indianred indigo ivory khaki lavender lavenderblush lawngreen lemonchiffon ' +
    'lightblue lightcoral lightcyan lightgoldenrodyellow lightgray lightgreen lightgrey lightpink lightsalmon ' +
    'lightseagreen lightskyblue lightslategray lightslategrey lightsteelblue lightyellow lime limegreen linen magenta ' +
    'maroon mediumaquamarine mediumblue mediumorchid mediumpurple mediumseagreen mediumslateblue mediumspringgreen ' +
    'mediumturquoise mediumvioletred midnightblue mintcream mistyrose moccasin navajowhite navy oldlace olive ' +
    'olivedrab orange orangered orchid palegoldenrod palegreen paleturquoise palevioletred papayawhip peachpuff peru ' +
    'pink plum powderblue purple rebeccapurple red rosybrown royalblue saddlebrown salmon sandybrown seagreen seashell ' +
    'sienna silver skyblue slateblue slategray slategrey snow springgreen steelblue tan teal thistle tomato turquoise ' +
    'violet wheat white whitesmoke yellow yellowgreen transparent currentcolor'
  ).split(' '),
);

const FUNCTIONS = new Set(['rgb', 'rgba', 'hsl', 'hsla', 'hwb', 'lab', 'lch', 'oklab', 'oklch', 'color']);

/** Words allowed inside a colour function besides numbers: angle units, `none` and color() spaces. */
const WORDS = new Set([
  'deg', 'grad', 'rad', 'turn', 'none', 'srgb', 'srgb-linear', 'display-p3', 'a98-rgb', 'prophoto-rgb', 'rec2020',
  'xyz', 'xyz-d50', 'xyz-d65',
]);

/**
 * A real CSS colour: hex (#rgb, #rgba, #rrggbb, #rrggbbaa), a named colour, or rgb / rgba / hsl / hsla / hwb / lab /
 * lch / oklab / oklch / color() whose arguments are numbers (with %, units, `none`, a colour space name), separated
 * by spaces, commas or `/`. Anything else (url(), var(), image(), calc(), `;`, braces, escapes) is refused.
 * @param {unknown} value
 * @returns {boolean}
 */
export function isCssColor(value) {
  if (typeof value !== 'string' || value.length > 200) return false;
  const v = value.trim().toLowerCase();
  if (/^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/.test(v)) return true;
  if (NAMED.has(v)) return true;
  const open = v.indexOf('(');
  if (open < 0 || !v.endsWith(')') || !FUNCTIONS.has(v.slice(0, open))) return false;
  const args = v.slice(open + 1, -1).trim();
  if (!args) return false;
  let numbers = 0;
  for (const token of args.split(/[\s,/]+/)) {
    if (!token) continue;
    if (/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?(?:%|deg|grad|rad|turn)?$/.test(token)) numbers++;
    else if (!WORDS.has(token)) return false;
  }
  return numbers > 0;
}

/**
 * A font family value cleaned for use in an inline style: letters, digits, spaces, `-`, `'`, `"` and `,` only
 * (anything else is dropped), runs of spaces collapsed, at most 200 characters. '' when nothing is left.
 * @param {unknown} family
 * @returns {string}
 */
export function sanitizeFontFamily(family) {
  if (typeof family !== 'string') return '';
  let out = '';
  for (const ch of family) if (/[\p{L}\p{N} \-'",]/u.test(ch)) out += ch;
  return out.replace(/ {2,}/g, ' ').trim().slice(0, 200);
}

/**
 * A CSS `font-family` list for an inline style: each comma-separated name of the sanitised family in double quotes
 * (quotes in the name dropped), followed by `fallback` (a trusted value such as "var(--font-sans)"). Undefined when
 * the family has no usable name.
 * @param {unknown} family
 * @param {string} fallback
 * @returns {string | undefined}
 */
export function fontFamilyStack(family, fallback) {
  const names = sanitizeFontFamily(family)
    .split(',')
    .map((n) => n.replace(/["']/g, '').trim())
    .filter(Boolean);
  return names.length ? [...names.map((n) => `"${n}"`), fallback].join(', ') : undefined;
}
