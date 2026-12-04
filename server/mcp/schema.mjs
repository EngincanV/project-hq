// A tiny JSON Schema validator for the subset the MCP tool input schemas use: type (also a list of types), enum,
// const, required, properties, additionalProperties (false or a schema), items, minItems / maxItems,
// minLength / maxLength (in code points), pattern, minimum / maximum. Anything else in a schema is ignored, so
// keep tool schemas inside this subset.

/**
 * @param {unknown} value
 * @returns {string}
 */
function typeOf(value) {
  if (value === null) return 'null';
  if (Array.isArray(value)) return 'array';
  if (typeof value === 'number') return Number.isInteger(value) ? 'integer' : 'number';
  return typeof value;
}

/**
 * Code points of a string without building an array (a 7 MB base64 argument would otherwise allocate 7M strings).
 * @param {string} value
 */
export function codePoints(value) {
  let n = 0;
  for (let i = 0; i < value.length; i++) {
    const c = value.charCodeAt(i);
    // a high surrogate followed by a low one is one code point
    if (c >= 0xd800 && c <= 0xdbff && i + 1 < value.length) {
      const d = value.charCodeAt(i + 1);
      if (d >= 0xdc00 && d <= 0xdfff) i++;
    }
    n++;
  }
  return n;
}

const matchesType = (actual, wanted) => actual === wanted || (wanted === 'number' && actual === 'integer');

/**
 * Validates `value` against `schema`. Returns a list of readable problems (empty = valid).
 * @param {any} schema
 * @param {unknown} value
 * @param {string} [at] path used in messages
 * @returns {string[]}
 */
export function validate(schema, value, at = 'arguments') {
  if (!schema || typeof schema !== 'object') return [];
  const errors = [];
  const actual = typeOf(value);
  if (schema.type !== undefined) {
    const types = Array.isArray(schema.type) ? schema.type : [schema.type];
    if (!types.some((t) => matchesType(actual, t))) {
      return [`${at} must be ${types.join(' or ')} (got ${actual})`];
    }
  }
  if (schema.const !== undefined && value !== schema.const) errors.push(`${at} must be ${JSON.stringify(schema.const)}`);
  if (Array.isArray(schema.enum) && !schema.enum.includes(value)) {
    errors.push(`${at} must be one of ${schema.enum.map((v) => JSON.stringify(v)).join(', ')}`);
  }
  if (typeof value === 'string') {
    const length = codePoints(value);
    if (schema.minLength !== undefined && length < schema.minLength) errors.push(`${at} must have at least ${schema.minLength} characters`);
    if (schema.maxLength !== undefined && length > schema.maxLength) errors.push(`${at} must have at most ${schema.maxLength} characters`);
    // a value already too long is not matched against the pattern (no regex time on oversized input)
    const tooLong = schema.maxLength !== undefined && length > schema.maxLength;
    if (schema.pattern !== undefined && !tooLong && !new RegExp(schema.pattern, 'u').test(value)) errors.push(`${at} must match ${schema.pattern}`);
  }
  if (typeof value === 'number') {
    if (schema.minimum !== undefined && value < schema.minimum) errors.push(`${at} must be >= ${schema.minimum}`);
    if (schema.maximum !== undefined && value > schema.maximum) errors.push(`${at} must be <= ${schema.maximum}`);
  }
  if (Array.isArray(value)) {
    if (schema.minItems !== undefined && value.length < schema.minItems) errors.push(`${at} must have at least ${schema.minItems} items`);
    if (schema.maxItems !== undefined && value.length > schema.maxItems) errors.push(`${at} must have at most ${schema.maxItems} items`);
    if (schema.items) value.forEach((item, i) => errors.push(...validate(schema.items, item, `${at}[${i}]`)));
  }
  if (actual === 'object') {
    const obj = /** @type {Record<string, unknown>} */ (value);
    const props = schema.properties ?? {};
    for (const key of schema.required ?? []) {
      if (obj[key] === undefined) errors.push(`${at}.${key} is required`);
    }
    for (const [key, v] of Object.entries(obj)) {
      if (Object.prototype.hasOwnProperty.call(props, key)) errors.push(...validate(props[key], v, `${at}.${key}`));
      else if (schema.additionalProperties === false) errors.push(`${at}.${key} is not a known argument`);
      else if (schema.additionalProperties && typeof schema.additionalProperties === 'object') {
        errors.push(...validate(schema.additionalProperties, v, `${at}.${key}`));
      }
    }
  }
  return errors;
}
