// An image stored in the content folder, shown through a `blob:` URL like the Markdown preview does (SVGs are
// cleaned first, see components/markdown/svg.ts). With `lazy`, the bytes are read only once it scrolls into view.
import { useEffect, useRef, useState } from 'react';
import { ImageOff } from 'lucide-react';
import { imageMimeFor } from '../../../components/markdown/assets';
import { imageBlob } from '../../../components/markdown/svg';
import { useStorage } from '../../../storage';
import { cx } from '../../../ui';
import styles from './Sets.module.css';

interface StoredImageProps {
  /** Content path of the image. */
  path: string;
  alt: string;
  /** Shown as a tooltip on the placeholder when the image cannot be loaded. */
  missingLabel: string;
  lazy?: boolean;
  className?: string;
}

export function StoredImage({ path, alt, missingLabel, lazy = false, className }: StoredImageProps) {
  const storage = useStorage();
  const box = useRef<HTMLSpanElement>(null);
  const [visible, setVisible] = useState(!lazy);
  const [state, setState] = useState<{ path: string; url: string | null } | null>(null);

  useEffect(() => {
    if (visible || !box.current) return;
    if (typeof IntersectionObserver === 'undefined') {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) setVisible(true);
    }, { rootMargin: '200px' });
    observer.observe(box.current);
    return () => observer.disconnect();
  }, [visible]);

  useEffect(() => {
    if (!visible) return;
    let url: string | null = null;
    let cancelled = false;
    const mime = imageMimeFor(path);
    void (mime ? storage.readBytes(path) : Promise.resolve(null)).then(
      (bytes) => {
        const blob = bytes && mime ? imageBlob(bytes, mime) : null;
        url = blob ? URL.createObjectURL(blob) : null;
        if (cancelled) {
          if (url) URL.revokeObjectURL(url);
        } else {
          setState({ path, url });
        }
      },
      () => !cancelled && setState({ path, url: null }),
    );
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [visible, path, storage]);

  const current = state?.path === path ? state : null;
  return (
    <span ref={box} className={cx(styles.image, className)}>
      {current?.url ? (
        <img src={current.url} alt={alt} />
      ) : current ? (
        <span className={styles.imageMissing} role="img" aria-label={`${alt}: ${missingLabel}`} title={missingLabel}>
          <ImageOff size={20} aria-hidden="true" />
        </span>
      ) : null}
    </span>
  );
}
