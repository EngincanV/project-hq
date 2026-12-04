// The Studio rule for images added in an editor: the editor's own type check, then the Studio limits
// (`checkStudioFile`: 5 MB for images, 1 MB for SVG, which is text). Pure.
import { checkImage, type ImageCheck } from '../../components/markdown/assets';
import { checkStudioFile } from './model';

export function checkStudioImage(file: { name: string; type: string; size: number }): ImageCheck {
  // name and type are read one by one: a File keeps them as prototype getters, which a spread would drop
  const typed = checkImage({ name: file.name, type: file.type, size: 0 });
  if (!typed.ok) return typed;
  const studio = checkStudioFile(`image.${typed.ext}`, file.size);
  if (studio.ok) return typed;
  return studio.reason === 'size' ? { ok: false, reason: 'size', maxBytes: studio.maxBytes } : { ok: false, reason: 'type' };
}
