import { stageActions } from './stageActions';

const ids = (state: Parameters<typeof stageActions>[0], gate: boolean) => stageActions(state, gate).map((a) => a.id);

describe('stageActions', () => {
  it('offers start and skip before work begins', () => {
    expect(ids('todo', false)).toEqual(['start', 'skip']);
    expect(ids('todo', true)).toEqual(['start', 'skip']);
  });

  it('finishes ungated stages and sends gated ones for approval', () => {
    expect(ids('doing', false)).toEqual(['finish', 'skip']);
    expect(ids('doing', true)).toEqual(['requestApproval', 'skip']);
    expect(ids('review', true)).toEqual(['approve', 'backToWork']);
    expect(stageActions('review', true)[0].state).toBeNull(); // approval goes through a confirmation
  });

  it('reopens finished stages', () => {
    expect(stageActions('done', false)).toEqual([{ id: 'reopen', state: 'doing' }]);
    expect(stageActions('approved', true)).toEqual([{ id: 'reopen', state: 'doing' }]);
    expect(stageActions('skipped', true)).toEqual([{ id: 'reopen', state: 'todo' }]);
  });
});
