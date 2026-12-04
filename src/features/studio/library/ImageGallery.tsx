// The images of a set: upload by button or drag and drop (studio limits, refused files get a clear message), label
// and note per image, remove (file and entry). Images are shown through blob URLs like the Markdown preview.
import { useRef, useState, type DragEvent } from 'react';
import { ImagePlus, Pencil, Trash2 } from 'lucide-react';
import { useMessages } from '../../../i18n';
import { Button, ConfirmDialog, cx, IconButton, useToast } from '../../../ui';
import { studioErrorText } from '../errors';
import { studioMessages } from '../messages';
import { PairDialog } from './PairDialog';
import { formatLimit } from './sets';
import { setsMessages } from './setsMessages';
import { StoredImage } from './StoredImage';
import { IMAGE_EXTENSIONS, type SetImage } from '../model';
import type { UploadResult } from './useSets';
import styles from './Sets.module.css';

interface ImageGalleryProps {
  images: SetImage[];
  /** Content path of the set folder. */
  folder: string;
  disabled?: boolean;
  addImages: (files: File[]) => Promise<UploadResult[]>;
  removeImage: (file: string) => Promise<void>;
  updateImage: (image: SetImage) => Promise<boolean>;
}

const ACCEPT = [...IMAGE_EXTENSIONS, 'image/png', 'image/jpeg', 'image/gif', 'image/webp', 'image/avif', 'image/svg+xml'].join(',');

export function ImageGallery({ images, folder, disabled, addImages, removeImage, updateImage }: ImageGalleryProps) {
  const t = useMessages(setsMessages);
  const s = useMessages(studioMessages);
  const toast = useToast();
  const input = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [editing, setEditing] = useState<SetImage | null>(null);
  const [removing, setRemoving] = useState<SetImage | null>(null);

  const upload = async (files: File[]) => {
    if (files.length === 0 || disabled) return;
    setBusy(files.length === 1 ? t.uploading(files[0].name) : t.uploadingMany(files.length));
    try {
      const results = await addImages(files);
      for (const { file, check } of results) {
        if (check.ok) continue;
        const message = check.reason === 'budget' ? check.message : check.reason === 'size' ? t.tooBig(file, formatLimit(check.maxBytes)) : t.badType(file);
        toast.show(message, 'error', 8000);
      }
      const warning = results.findLast((r) => r.warning)?.warning;
      if (warning) toast.show(warning, 'info', 8000);
      const added = results.filter((r) => r.check.ok).length;
      if (added > 0) toast.show(t.uploaded(added), 'success', 2000);
    } catch (err) {
      toast.show(studioErrorText(err, s), 'error');
    } finally {
      setBusy(null);
    }
  };

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDragging(false);
    void upload([...e.dataTransfer.files]);
  };

  return (
    <div className={styles.gallery}>
      <div
        className={cx(styles.drop, dragging && styles.dropActive)}
        onDragOver={(e) => {
          if (disabled || ![...e.dataTransfer.types].includes('Files')) return;
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
      >
        <span className={styles.dropText}>{dragging ? t.dropActive : t.dropHere}</span>
        <Button icon={<ImagePlus size={16} />} onClick={() => input.current?.click()} disabled={disabled} loading={busy !== null}>
          {t.upload}
        </Button>
        <span className={styles.dropLimits}>{t.limits}</span>
        <span className="visually-hidden" role="status" aria-live="polite">
          {busy ?? ''}
        </span>
        <input
          ref={input}
          type="file"
          accept={ACCEPT}
          multiple
          hidden
          tabIndex={-1}
          aria-hidden="true"
          onChange={(e) => {
            const files = [...(e.target.files ?? [])];
            e.target.value = '';
            void upload(files);
          }}
        />
      </div>

      {images.length === 0 ? (
        <p className={styles.none}>{t.noImages}</p>
      ) : (
        <ul className={styles.images}>
          {images.map((image) => {
            const name = image.label || image.file;
            return (
              <li key={image.file} className={styles.imageCard}>
                <StoredImage path={`${folder}/${image.file}`} alt={name} missingLabel={t.imageMissing(image.file)} lazy />
                <div className={styles.imageInfo}>
                  <div className={styles.imageText}>
                    {image.label && <span className={styles.imageLabel}>{image.label}</span>}
                    {image.note && <span className={styles.imageNote}>{image.note}</span>}
                    <span className={styles.fileName}>{image.file}</span>
                  </div>
                  <div className={styles.rowActions}>
                    <IconButton size="sm" label={t.editImage(name)} icon={<Pencil size={14} />} disabled={disabled} onClick={() => setEditing(image)} />
                    <IconButton size="sm" label={t.removeImage(name)} icon={<Trash2 size={14} />} disabled={disabled} onClick={() => setRemoving(image)} />
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <PairDialog
        open={editing !== null}
        title={t.editImageTitle}
        first={{ label: t.imageLabel, hint: t.imageLabelHint, maxLength: 120 }}
        second={{ label: t.imageNote, hint: t.imageNoteHint, maxLength: 300 }}
        initial={[editing?.label ?? '', editing?.note ?? '']}
        submitLabel={t.save}
        cancelLabel={t.cancel}
        onClose={() => setEditing(null)}
        onSave={(label, note) => (editing ? updateImage({ file: editing.file, label, note }) : Promise.resolve(true))}
      />
      <ConfirmDialog
        open={removing !== null}
        danger
        title={t.removeImageTitle}
        message={removing ? t.removeImageText(removing.file) : ''}
        confirmLabel={t.delete}
        onCancel={() => setRemoving(null)}
        onConfirm={() => {
          const file = removing?.file;
          setRemoving(null);
          if (!file) return;
          removeImage(file).then(
            () => toast.show(t.imageRemoved, 'success', 2000),
            (err: unknown) => toast.show(t.failed(err instanceof Error ? err.message : String(err)), 'error'),
          );
        }}
      />
    </div>
  );
}
