// `/p/:slug/studio/visuals[/:id]`: visual sets (list, or one set with its palette and fonts).
import { useParams } from 'react-router-dom';
import { useMessages } from '../../../i18n';
import { FontsEditor } from './FontsEditor';
import { PaletteEditor } from './PaletteEditor';
import { Block, SetDetail } from './SetDetail';
import { VISUAL_SPEC } from './sets';
import { setsMessages } from './setsMessages';
import { SetsList } from './SetsList';
import { addFont, addPaletteColor, removeFont, removePaletteColor, updateFont, updatePaletteColor } from '../model';
import styles from './Sets.module.css';

export function VisualsSection() {
  const t = useMessages(setsMessages);
  const { id } = useParams();
  if (!id) return <SetsList spec={VISUAL_SPEC} />;
  return (
    <SetDetail
      key={id}
      spec={VISUAL_SPEC}
      id={id}
      before={({ set, disabled, change }) => (
        <div className={styles.twoColumns}>
          <Block id={`${id}-palette`} title={t.paletteTitle} hint={t.paletteHint}>
            <PaletteEditor
              palette={set.palette ?? []}
              disabled={disabled}
              onAdd={(color) => change((s) => addPaletteColor(s, color), t.saved)}
              onUpdate={(i, color) => change((s) => updatePaletteColor(s, i, color), t.saved)}
              onRemove={(i) => void change((s) => removePaletteColor(s, i))}
            />
          </Block>
          <Block id={`${id}-fonts`} title={t.fontsTitle} hint={t.fontsHint}>
            <FontsEditor
              fonts={set.fonts ?? []}
              disabled={disabled}
              onAdd={(font) => change((s) => addFont(s, font), t.saved)}
              onUpdate={(i, font) => change((s) => updateFont(s, i, font), t.saved)}
              onRemove={(i) => void change((s) => removeFont(s, i))}
            />
          </Block>
        </div>
      )}
    />
  );
}
