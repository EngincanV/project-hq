// Which actions a stage offers in its state. Pure, so the rules are easy to read and test.
import type { StageState } from '../model';

export type StageActionId = 'start' | 'finish' | 'requestApproval' | 'approve' | 'backToWork' | 'skip' | 'reopen';

/** The action and the state it sets ('approve' is confirmed first, so it carries no state here). */
export interface StageAction {
  id: StageActionId;
  state: StageState | null;
}

/**
 * Actions valid for a stage: todo -> Start, Skip; doing -> Finish (ungated) or Request approval (gated), Skip;
 * review -> Approve (gated, after a confirmation), Send back; done / approved -> Reopen; skipped -> Reopen.
 */
export function stageActions(state: StageState, gate: boolean): StageAction[] {
  switch (state) {
    case 'todo':
      return [
        { id: 'start', state: 'doing' },
        { id: 'skip', state: 'skipped' },
      ];
    case 'doing':
      return [gate ? { id: 'requestApproval', state: 'review' } : { id: 'finish', state: 'done' }, { id: 'skip', state: 'skipped' }];
    case 'review':
      return gate
        ? [
            { id: 'approve', state: null },
            { id: 'backToWork', state: 'doing' },
          ]
        : [
            { id: 'finish', state: 'done' },
            { id: 'backToWork', state: 'doing' },
          ];
    case 'skipped':
      return [{ id: 'reopen', state: 'todo' }];
    default:
      // done, approved
      return [{ id: 'reopen', state: 'doing' }];
  }
}
