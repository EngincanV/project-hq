// The visual set and character sets this production uses, picked from the sets in the studio. A stored id whose
// folder is gone is still shown (and can be removed), never dropped silently.
import { useMessages } from '../../../i18n';
import { Select } from '../../../ui';
import { updateProductionFields, type Production } from '../model';
import { productionMessages } from '../productionMessages';
import type { ProductionOp } from '../useProduction';
import { useStudioSets } from '../useStudioSets';
import styles from './Production.module.css';

interface SetsPanelProps {
  slug: string;
  production: Production;
  apply: (op: ProductionOp) => Promise<boolean>;
}

export function SetsPanel({ slug, production, apply }: SetsPanelProps) {
  const t = useMessages(productionMessages);
  const { characters, visuals } = useStudioSets(slug);
  const visualIds = new Set(visuals.map((v) => v.id));
  const characterIds = new Set(characters.map((c) => c.id));
  const chosen = production.characters ?? [];
  const missingCharacters = chosen.filter((id) => !characterIds.has(id));

  const visualOptions = [
    { value: '', label: t.noVisual },
    ...visuals.map((v) => ({ value: v.id, label: v.name === v.id ? v.id : `${v.name} (${v.id})` })),
    ...(production.visual && !visualIds.has(production.visual)
      ? [{ value: production.visual, label: t.missingSet(production.visual) }]
      : []),
  ];

  const toggleCharacter = (id: string, on: boolean) =>
    void apply((p, ctx) => {
      const list = p.characters ?? [];
      const next = on ? [...list.filter((c) => c !== id), id] : list.filter((c) => c !== id);
      return updateProductionFields(p, { characters: next.length ? next : null }, ctx);
    });

  return (
    <section className={styles.sidePanel} aria-labelledby="production-sets">
      <h3 id="production-sets" className={styles.panelTitle}>
        {t.sets}
      </h3>
      <Select
        label={t.visualSet}
        value={production.visual ?? ''}
        options={visualOptions}
        hint={visuals.length === 0 ? t.noVisualSets : undefined}
        onChange={(visual) => void apply((p, ctx) => updateProductionFields(p, { visual: visual || null }, ctx))}
      />
      <fieldset className={styles.checklist}>
        <legend className={styles.subTitle}>{t.characterSets}</legend>
        {characters.length === 0 && missingCharacters.length === 0 && <p className={styles.muted}>{t.noCharacterSets}</p>}
        {characters.map((c) => (
          <label key={c.id} className={styles.check}>
            <input type="checkbox" checked={chosen.includes(c.id)} onChange={(e) => toggleCharacter(c.id, e.target.checked)} />
            <span>{c.name === c.id ? c.id : `${c.name} (${c.id})`}</span>
          </label>
        ))}
        {missingCharacters.map((id) => (
          <label key={id} className={styles.check}>
            <input type="checkbox" checked onChange={(e) => toggleCharacter(id, e.target.checked)} />
            <span>{t.missingSet(id)}</span>
          </label>
        ))}
      </fieldset>
    </section>
  );
}
