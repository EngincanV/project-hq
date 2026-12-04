// The tiny JSON Schema validator used for MCP tool arguments.
import { describe, expect, it } from 'vitest';
import { validate } from './schema.mjs';

const schema = {
  type: 'object',
  properties: {
    name: { type: 'string', minLength: 1, maxLength: 3, pattern: '^[a-z]+$' },
    count: { type: 'integer', minimum: 0, maximum: 9 },
    ratio: { type: 'number' },
    tag: { type: ['string', 'null'], enum: ['a', 'b', null] },
    flags: { type: 'object', additionalProperties: { type: 'boolean' } },
    list: { type: 'array', minItems: 1, maxItems: 2, items: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'], additionalProperties: false } },
  },
  required: ['name'],
  additionalProperties: false,
};

describe('validate', () => {
  it('accepts valid values', () => {
    expect(validate(schema, { name: 'ab', count: 3, ratio: 2, tag: null, flags: { x: true }, list: [{ id: '1' }] })).toEqual([]);
  });

  it.each([
    [{}, /name is required/],
    [{ name: '' }, /at least 1/],
    [{ name: 'abcd' }, /at most 3/],
    [{ name: 'A' }, /must match/],
    [{ name: 'a', count: 1.5 }, /must be integer/],
    [{ name: 'a', count: 10 }, /<= 9/],
    [{ name: 'a', ratio: '1' }, /must be number/],
    [{ name: 'a', tag: 'c' }, /one of/],
    [{ name: 'a', flags: { x: 'yes' } }, /flags\.x must be boolean/],
    [{ name: 'a', list: [] }, /at least 1 items/],
    [{ name: 'a', list: [{}] }, /list\[0\]\.id is required/],
    [{ name: 'a', list: [{ id: '1', x: 1 }] }, /list\[0\]\.x is not a known argument/],
    [{ name: 'a', other: 1 }, /other is not a known argument/],
    [[], /must be object/],
  ])('reports %j', (value, message) => {
    expect(validate(schema, value).join('; ')).toMatch(message);
  });

  it('counts code points, not UTF-16 units', () => {
    expect(validate({ type: 'string', maxLength: 1 }, '🌱')).toEqual([]);
  });
});

describe('codePoints (I-2)', () => {
  it('counts code points like [...s].length, without an array', async () => {
    const { codePoints } = await import('./schema.mjs');
    for (const s of ['', 'abc', 'é', '😀', 'a😀b', '\ud800', '\udc00x', 'ab\ud83d']) expect(codePoints(s)).toBe([...s].length);
  });
});
