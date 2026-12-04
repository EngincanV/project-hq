// The board: one column per stage of the selected format, then "Other" (only when it holds something). Columns
// scroll sideways like the roadmap board; there is no drag and drop, a production moves through its detail page.
import { useMessages } from '../../../i18n';
import type { Board } from '../board';
import type { StudioConfig } from '../model';
import { productionMessages } from '../productionMessages';
import { ProductionCard } from './ProductionCard';
import styles from './Productions.module.css';

interface ProductionBoardProps {
  slug: string;
  board: Board;
  config: StudioConfig;
}

export function ProductionBoard({ slug, board, config }: ProductionBoardProps) {
  const t = useMessages(productionMessages);
  const empty = board.other.length === 0 && board.columns.every((c) => c.items.length === 0);
  return (
    <>
      {empty && <p className={styles.muted}>{t.noneMatch}</p>}
      <div className={styles.board} aria-label={t.boardLabel} role="region">
        {board.columns.map(({ stage, items }) => (
          <section key={stage.id} className={styles.column} aria-labelledby={`studio-col-${stage.id}`}>
            <header className={styles.columnHeader}>
              <h3 id={`studio-col-${stage.id}`} className={styles.columnTitle}>
                {stage.name}
              </h3>
              {stage.gate && <span className={styles.gateMark} title={t.needsApproval}>{t.needsApproval}</span>}
              <span className={styles.count} aria-label={t.columnCount(items.length)}>
                {items.length}
              </span>
            </header>
            {items.length === 0 ? (
              <p className={styles.columnEmpty}>{t.emptyColumn}</p>
            ) : (
              <ul className={styles.cards}>
                {items.map((item) => (
                  <ProductionCard key={item.entry.id} slug={slug} item={item} config={config} />
                ))}
              </ul>
            )}
          </section>
        ))}
        {board.other.length > 0 && (
          <section className={styles.column} aria-labelledby="studio-col-other">
            <header className={styles.columnHeader}>
              <h3 id="studio-col-other" className={styles.columnTitle}>
                {t.other}
              </h3>
              <span className={styles.count} aria-label={t.columnCount(board.other.length)}>
                {board.other.length}
              </span>
            </header>
            <p className={styles.columnHint}>{t.otherHint}</p>
            <ul className={styles.cards}>
              {board.other.map((item) => (
                <ProductionCard key={item.entry.id} slug={slug} item={item} config={config} />
              ))}
            </ul>
          </section>
        )}
      </div>
    </>
  );
}
