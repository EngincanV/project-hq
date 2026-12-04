import { production } from '../testFixtures';
import type { ProductionEntry } from '../useProductions';
import { isStudioName } from '../model';
import { linesToList, newId, productionsOfFormat, productionsOfStage } from './configEdit';

describe('configEdit', () => {
  it('derives unique ids that follow the slug rule', () => {
    expect(newId('Voice Over', [], 'stage')).toBe('voice-over');
    expect(newId('Ses Miksajı', [], 'stage')).toBe('ses-miksaji');
    expect(newId('Outline', ['outline'], 'stage')).toBe('outline-2');
    expect(newId('!!!', [], 'stage')).toBe('stage');
    expect(newId('x'.repeat(80), [], 'stage')).toHaveLength(60);
  });

  it('stage / format / deliverable ids: a 70-character title gives an id of at most 60 characters, also with a "-2" suffix', () => {
    const title = 'Kıyı kasabasında kış: deniz feneri bekçisinin gözünden sessiz saatler!';
    expect(title).toHaveLength(70);
    const first = newId(title, [], 'stage');
    expect(first).toHaveLength(60);
    expect(isStudioName(first)).toBe(true);
    expect(first.startsWith('kiyi-kasabasinda-kis-deniz-feneri-bekcisinin')).toBe(true);
    const second = newId(title, [first], 'stage');
    expect(second).toHaveLength(60);
    expect(isStudioName(second)).toBe(true);
    expect(second).toBe(`${first.slice(0, 58).replace(/-+$/, '')}-2`);
    const third = newId(title, [first, second], 'stage');
    expect(third.endsWith('-3')).toBe(true);
    expect(third.length).toBeLessThanOrEqual(60);
  });

  it('counts the productions a removal affects', () => {
    const entries: ProductionEntry[] = [
      { id: 'a', path: '', production: production() as never },
      { id: 'b', path: '', production: production({ stage: 'script', stages: { script: { state: 'doing' } } }) as never },
      { id: 'c', path: '', production: production({ format: 'clip', stage: 'cut' }) as never },
      { id: 'd', path: '', production: null },
    ];
    expect(productionsOfFormat(entries, 'episode')).toBe(2);
    expect(productionsOfStage(entries, 'episode', 'outline')).toBe(1);
    expect(productionsOfStage(entries, 'episode', 'script')).toBe(1);
    expect(productionsOfStage(entries, 'episode', 'record')).toBe(0);
  });

  it('splits checklist lines', () => {
    expect(linesToList(' a \n\n b\n')).toEqual(['a', 'b']);
  });
});
