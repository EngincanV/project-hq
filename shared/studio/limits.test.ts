import {
  budgetLevel,
  checkStudioFile,
  fileExtension,
  isImageFileName,
  isTextFileName,
  MAX_IMAGE_BYTES,
  MAX_TEXT_BYTES,
  STUDIO_BUDGET_BYTES,
  studioUsage,
  wouldExceedBudget,
} from './index.mjs';

const MB = 1024 * 1024;

describe('studio limits', () => {
  it('has the documented numbers', () => {
    expect(MAX_TEXT_BYTES).toBe(1 * MB);
    expect(MAX_IMAGE_BYTES).toBe(5 * MB);
    expect(STUDIO_BUDGET_BYTES).toBe(100 * MB);
  });

  it('reads extensions case-insensitively', () => {
    expect(fileExtension('a/b/Shot.PNG')).toBe('.png');
    expect(fileExtension('.hidden')).toBe('');
    expect(fileExtension('noext')).toBe('');
    expect(isTextFileName('script.TSV')).toBe(true);
    expect(isImageFileName('logo.svg')).toBe(true);
    expect(isTextFileName('logo.svg')).toBe(true);
  });

  it('allows text files up to 1 MB', () => {
    for (const ext of ['md', 'txt', 'json', 'tsv', 'csv', 'srt', 'vtt', 'html', 'css', 'js']) {
      expect(checkStudioFile(`f.${ext}`, MAX_TEXT_BYTES)).toEqual({ ok: true, type: 'text', ext: `.${ext}`, maxBytes: MAX_TEXT_BYTES });
    }
    expect(checkStudioFile('f.md', MAX_TEXT_BYTES + 1)).toEqual({
      ok: false,
      reason: 'size',
      type: 'text',
      ext: '.md',
      maxBytes: MAX_TEXT_BYTES,
      size: MAX_TEXT_BYTES + 1,
    });
  });

  it('allows images up to 5 MB, svg up to the text limit', () => {
    for (const ext of ['png', 'jpg', 'jpeg', 'webp', 'gif', 'avif']) {
      expect(checkStudioFile(`f.${ext}`, MAX_IMAGE_BYTES)).toMatchObject({ ok: true, type: 'image', maxBytes: MAX_IMAGE_BYTES });
      expect(checkStudioFile(`f.${ext}`, MAX_IMAGE_BYTES + 1)).toMatchObject({ ok: false, reason: 'size' });
    }
    expect(checkStudioFile('f.svg', MAX_TEXT_BYTES)).toMatchObject({ ok: true, type: 'image', maxBytes: MAX_TEXT_BYTES });
    expect(checkStudioFile('f.svg', MAX_TEXT_BYTES + 1)).toMatchObject({ ok: false, reason: 'size', type: 'image' });
  });

  it('refuses media, archives, fonts and binaries whatever their size', () => {
    for (const name of ['a.mp4', 'a.mov', 'a.wav', 'a.mp3', 'a.zip', 'a.ttf', 'a.woff2', 'a.exe', 'a.bin', 'a.psd', 'noext']) {
      expect(checkStudioFile(name, 10)).toMatchObject({ ok: false, reason: 'type' });
    }
  });

  it('reports the budget level of a studio', () => {
    expect(budgetLevel(0)).toBe('ok');
    expect(budgetLevel(80 * MB - 1)).toBe('ok');
    expect(budgetLevel(80 * MB)).toBe('warn');
    expect(budgetLevel(100 * MB)).toBe('warn');
    expect(budgetLevel(100 * MB + 1)).toBe('over');
    const usage = studioUsage([
      { path: 'a.md', size: 10 * MB },
      { path: 'b.png', size: 75 * MB },
      { path: 'c', size: -5 },
    ]);
    expect(usage).toEqual({ bytes: 85 * MB, files: 3, budget: 100 * MB, ratio: 0.85, level: 'warn' });
    expect(wouldExceedBudget(usage, 15 * MB)).toBe(false);
    expect(wouldExceedBudget(usage, 15 * MB + 1)).toBe(true);
  });
});
