// Strict colour and font-family checks for values that end up in inline styles (D12).
import { fontFamilyStack, isCssColor, sanitizeFontFamily } from './index.mjs';

describe('isCssColor', () => {
  it('accepts hex, named colours and colour functions with numbers', () => {
    const ok = [
      '#fff', '#ffff', '#a1b2c3', '#A1B2C3D4', 'teal', 'RebeccaPurple', 'transparent', 'currentColor',
      'rgb(1 2 3)', 'rgba(1, 2, 3, 0.5)', 'hsl(10, 20%, 30%)', 'hsl(120deg 50% 50% / .5)', 'hwb(90 10% 10%)',
      'lab(50% 40 59.5)', 'lch(52.2% 72.2 50)', 'oklab(0.6 0.1 -0.1)', 'oklch(70% 0.1 200)', 'color(display-p3 1 0 0)',
      'rgb(none 2 3)', ' #fff ',
    ];
    for (const value of ok) expect(isCssColor(value), value).toBe(true);
  });

  it('refuses url(), var(), image(), escapes, braces, semicolons and made-up words', () => {
    const bad = [
      '#ff', 'url(https://tracker.example/p.png)', 'rgb(url(x))', 'var(--x)', 'rgb(var(--x) 0 0)', 'image(red)',
      'rgb(1;2)', 'red; background: x', 'rgb(1 2 3) url(x)', 'rgb(\\31 2 3)', 'rgb({1} 2 3)', 'expression(alert(1))',
      'notacolour', 'inherit', 'rgb()', 'rgb(a b c)', 'calc(1)', '', 3, null, 'rgb(1 2 3', `rgb(${'1 '.repeat(200)})`,
    ];
    for (const value of bad) expect(isCssColor(value), String(value)).toBe(false);
  });
});

describe('font families', () => {
  it('keeps names, drops everything that could leave the declaration', () => {
    expect(sanitizeFontFamily('Inter')).toBe('Inter');
    expect(sanitizeFontFamily('"Noto Sans", Georgia')).toBe('"Noto Sans", Georgia');
    expect(sanitizeFontFamily('Inter; background: url(x)')).toBe('Inter background urlx');
    expect(sanitizeFontFamily('A}{<b>\\')).toBe('Ab');
    expect(sanitizeFontFamily('Çalışma  Sans')).toBe('Çalışma Sans');
    expect(sanitizeFontFamily(5)).toBe('');
  });

  it('builds a quoted font-family list with the fallback', () => {
    expect(fontFamilyStack('Inter', 'var(--font-sans)')).toBe('"Inter", var(--font-sans)');
    expect(fontFamilyStack(`"Noto Sans", 'Georgia'`, 'serif')).toBe('"Noto Sans", "Georgia", serif');
    expect(fontFamilyStack('";{}', 'serif')).toBeUndefined();
    expect(fontFamilyStack('', 'serif')).toBeUndefined();
  });
});
