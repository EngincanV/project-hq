// `/p/:slug/studio/characters[/:id]`: character sets (list, or one set with its external sources).
import { useParams } from 'react-router-dom';
import { useMessages } from '../../../i18n';
import { ExternalAssets } from './ExternalAssets';
import { Block, SetDetail } from './SetDetail';
import { CHARACTER_SPEC } from './sets';
import { setsMessages } from './setsMessages';
import { SetsList } from './SetsList';
import { attachCharacterAsset, removeCharacterAsset } from '../model';

export function CharactersSection() {
  const t = useMessages(setsMessages);
  const { id } = useParams();
  if (!id) return <SetsList spec={CHARACTER_SPEC} />;
  return (
    <SetDetail
      key={id}
      spec={CHARACTER_SPEC}
      id={id}
      after={({ set, disabled, change }) => (
        <Block id={`${id}-external`} title={t.externalTitle} hint={t.externalHint}>
          <ExternalAssets
            assets={set.external ?? []}
            disabled={disabled}
            onSave={(input) => change((s) => {
              const result = attachCharacterAsset(s, input);
              return result.ok ? result.set : result;
            }, t.saved)}
            onRemove={(assetId) => void change((s) => removeCharacterAsset(s, assetId))}
          />
        </Block>
      )}
    />
  );
}
