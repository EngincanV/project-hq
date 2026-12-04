import { checkStudioImage } from './studioImages';

const MB = 1024 * 1024;

describe('checkStudioImage', () => {
  it('accepts images within the Studio limits', () => {
    expect(checkStudioImage({ name: 'a.png', type: 'image/png', size: 5 * MB })).toEqual({ ok: true, ext: 'png' });
    expect(checkStudioImage({ name: 'a.svg', type: 'image/svg+xml', size: MB })).toEqual({ ok: true, ext: 'svg' });
    expect(checkStudioImage({ name: 'a.avif', type: '', size: 10 })).toEqual({ ok: true, ext: 'avif' });
  });

  it('refuses images over 5 MB and SVGs over 1 MB, naming the limit', () => {
    expect(checkStudioImage({ name: 'a.jpg', type: 'image/jpeg', size: 5 * MB + 1 })).toEqual({ ok: false, reason: 'size', maxBytes: 5 * MB });
    expect(checkStudioImage({ name: 'a.svg', type: 'image/svg+xml', size: MB + 1 })).toEqual({ ok: false, reason: 'size', maxBytes: MB });
  });

  it('reads a real File (its name, type and size are getters)', () => {
    expect(checkStudioImage(new File([new Uint8Array(3)], 'Chart.png', { type: 'image/png' }))).toEqual({ ok: true, ext: 'png' });
    expect(checkStudioImage(new File(['<svg/>'], 'mark.svg', { type: 'image/svg+xml' }))).toEqual({ ok: true, ext: 'svg' });
  });

  it('refuses what is not an image', () => {
    expect(checkStudioImage({ name: 'a.pdf', type: 'application/pdf', size: 10 })).toEqual({ ok: false, reason: 'type' });
    expect(checkStudioImage({ name: 'a.bmp', type: 'image/bmp', size: 10 })).toEqual({ ok: false, reason: 'type' });
  });
});
