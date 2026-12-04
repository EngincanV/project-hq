// What the production folder holds besides its text tabs: the images (assets/ and anywhere else, as lazily loaded
// thumbnails through the blob-URL path) and any other file, by relative path, so nothing an AI assistant put
// there is invisible.
import { useMessages } from '../../../i18n';
import { StoredImage } from '../library/StoredImage';
import { productionDir } from '../model';
import { productionMessages } from '../productionMessages';
import { otherProductionFiles, productionImages } from '../productionFiles';
import styles from './Production.module.css';

interface ProductionFilesPanelProps {
  slug: string;
  id: string;
  /** Paths inside the production folder. */
  files: readonly string[];
}

export function ProductionFilesPanel({ slug, id, files }: ProductionFilesPanelProps) {
  const t = useMessages(productionMessages);
  const images = productionImages(files);
  const others = otherProductionFiles(files);
  if (images.length === 0 && others.length === 0) return null;
  return (
    <>
      {images.length > 0 && (
        <section className={styles.panel} aria-labelledby="production-images">
          <div>
            <h3 id="production-images" className={styles.panelTitle}>
              {t.images}
            </h3>
            <p className={styles.muted}>{t.imagesHint}</p>
          </div>
          <ul className={styles.imageGrid}>
            {images.map((file) => (
              <li key={file} className={styles.imageItem}>
                <StoredImage lazy path={productionDir(slug, id, file)} alt={file} missingLabel={t.imageMissing(file)} className={styles.imageThumb} />
                <span className={styles.fileName}>{file}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
      {others.length > 0 && (
        <section className={styles.panel} aria-labelledby="production-other-files">
          <div>
            <h3 id="production-other-files" className={styles.panelTitle}>
              {t.moreFiles}
            </h3>
            <p className={styles.muted}>{t.moreFilesHint}</p>
          </div>
          <ul className={styles.otherFiles}>
            {others.map((file) => (
              <li key={file} className={styles.fileName}>
                {file}
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
