import {
  advance,
  checkedIndexes,
  createProduction,
  isChecked,
  currentStage,
  isStagePassed,
  nextAction,
  pendingGateBefore,
  productionProgress,
  setStageNote,
  setStageState,
  STAGE_STATES,
  toggleCheck,
  type Actor,
  type Production,
  type ProductionResult,
  type StageState,
  type StudioFormat,
} from './index.mjs';

const NOW = '2026-05-06T07:08:09.000Z';
const user = { by: 'user' as const, now: NOW };
const agent = { by: 'agent' as const, now: NOW };

// a (plain) -> g1 (gate) -> b (plain) -> g2 (gate) -> c (plain)
const format: StudioFormat = {
  id: 'f',
  name: 'F',
  stages: [
    { id: 'a', name: 'A', checklist: ['one', 'two'], playbook: 'pa' },
    { id: 'g1', name: 'Gate one', gate: true, checklist: ['check'] },
    { id: 'b', name: 'B' },
    { id: 'g2', name: 'Gate two', gate: true },
    { id: 'c', name: 'C' },
  ],
};

const fresh = () => createProduction({ title: 'T', format, today: '2026-01-01' });

/** A production with the given stage states. */
function withStates(states: Record<string, StageState>, extra: Partial<Production> = {}): Production {
  const p = fresh();
  const stages = { ...p.stages };
  for (const [id, state] of Object.entries(states)) stages[id] = { state };
  return { ...p, stages, ...extra };
}

function ok(result: ProductionResult): Production {
  if (!result.ok) throw new Error(`${result.code}: ${result.message}`);
  return result.production;
}

describe('stage helpers', () => {
  it('knows when a stage is passed', () => {
    const p = withStates({ a: 'done', g1: 'done', b: 'skipped', g2: 'skipped' });
    expect(format.stages.map((s) => isStagePassed(p, s))).toEqual([true, false, true, true, false]);
    expect(isStagePassed(withStates({ g1: 'approved' }), format.stages[1])).toBe(true);
  });

  it('finds the pending gate before a stage', () => {
    expect(pendingGateBefore(fresh(), format, 'a')).toBeUndefined();
    expect(pendingGateBefore(fresh(), format, 'g1')).toBeUndefined();
    expect(pendingGateBefore(fresh(), format, 'b')?.id).toBe('g1');
    expect(pendingGateBefore(withStates({ g1: 'approved' }), format, 'c')?.id).toBe('g2');
    expect(pendingGateBefore(withStates({ g1: 'approved', g2: 'skipped' }), format, 'c')).toBeUndefined();
  });

  it('resolves the current stage', () => {
    expect(currentStage(fresh(), format)?.id).toBe('a');
    expect(currentStage(withStates({ a: 'done' }, { stage: 'missing' }), format)?.id).toBe('g1');
    const allDone = withStates({ a: 'done', g1: 'approved', b: 'done', g2: 'approved', c: 'done' }, { stage: '' });
    expect(currentStage(allDone, format)?.id).toBe('c');
    expect(currentStage(fresh(), undefined)).toBeUndefined();
    expect(currentStage(fresh(), { id: 'e', name: 'E', stages: [] })).toBeUndefined();
  });
});

describe('setStageState and the gate rule', () => {
  it('lets anyone move an ungated stage todo -> doing -> done', () => {
    for (const opts of [user, agent]) {
      let p = ok(setStageState(fresh(), format, 'a', 'doing', opts));
      expect(p.stages!.a.state).toBe('doing');
      expect(p.stage).toBe('a');
      p = ok(setStageState(p, format, 'a', 'done', opts));
      expect(p.stages!.a.state).toBe('done');
      expect(p.updated).toBe('2026-05-06');
    }
  });

  it('runs a gated stage todo -> doing -> review -> approved, approval by a person only', () => {
    let p = ok(setStageState(fresh(), format, 'g1', 'doing', agent));
    p = ok(setStageState(p, format, 'g1', 'review', { ...agent, note: 'Please check the intro' }));
    expect(p.stages!.g1).toEqual({ state: 'review', note: 'Please check the intro' });
    expect(p.stage).toBe('g1');
    expect(setStageState(p, format, 'g1', 'approved', agent)).toMatchObject({ ok: false, code: 'agent_cannot_approve' });
    p = ok(setStageState(p, format, 'g1', 'approved', { ...user, today: '2026-05-07' }));
    expect(p.stages!.g1).toEqual({ state: 'approved', note: 'Please check the intro', approvedAt: NOW });
    expect(p.updated).toBe('2026-05-07');
    // reopening (a person only, D2) drops the approval time; an empty note clears the note
    expect(setStageState(p, format, 'g1', 'doing', agent)).toMatchObject({ ok: false, code: 'agent_cannot_reopen_approved' });
    p = ok(setStageState(p, format, 'g1', 'doing', { ...user, note: '' }));
    expect(p.stages!.g1).toEqual({ state: 'doing' });
  });

  it('applies the full matrix of actor x stage kind x state', () => {
    type Expect = 'ok' | string;
    // [stage, state, user, agent] with no earlier gate pending (g1 approved; a is the first stage)
    const rows: [string, StageState, Expect, Expect][] = [
      ['b', 'todo', 'ok', 'ok'],
      ['b', 'doing', 'ok', 'ok'],
      ['b', 'review', 'ok', 'ok'],
      ['b', 'done', 'ok', 'ok'],
      ['b', 'skipped', 'ok', 'ok'],
      ['b', 'approved', 'not_gated', 'not_gated'],
      ['g2', 'todo', 'ok', 'ok'],
      ['g2', 'doing', 'ok', 'ok'],
      ['g2', 'review', 'ok', 'ok'],
      ['g2', 'done', 'gate_needs_approval', 'gate_needs_approval'],
      ['g2', 'skipped', 'ok', 'agent_cannot_skip_gate'],
      ['g2', 'approved', 'ok', 'agent_cannot_approve'],
    ];
    const base = withStates({ a: 'done', g1: 'approved' });
    for (const [stageId, state, forUser, forAgent] of rows) {
      for (const [by, want] of [['user', forUser], ['agent', forAgent]] as [Actor, Expect][]) {
        const r = setStageState(base, format, stageId, state, { by, now: NOW });
        const got = r.ok ? 'ok' : r.code;
        expect(`${by} ${stageId} ${state}: ${got}`).toBe(`${by} ${stageId} ${state}: ${want}`);
      }
    }
  });

  it('keeps everyone out of a stage while an earlier gate is pending', () => {
    for (const gateState of ['todo', 'doing', 'review', 'done'] as StageState[]) {
      const p = withStates({ a: 'done', g1: gateState });
      for (const opts of [user, agent]) {
        for (const state of ['doing', 'review', 'done', 'skipped'] as StageState[]) {
          expect(setStageState(p, format, 'b', state, opts)).toMatchObject({ ok: false, code: 'gate_pending' });
        }
        expect(setStageState(p, format, 'g2', 'review', opts)).toMatchObject({ ok: false, code: 'gate_pending' });
        expect(setStageState(p, format, 'c', 'doing', opts)).toMatchObject({ ok: false, code: 'gate_pending' });
        // moving a later stage back to todo is always allowed
        expect(setStageState(p, format, 'c', 'todo', opts).ok).toBe(true);
        // stages before the gate are free
        expect(setStageState(p, format, 'a', 'doing', opts).ok).toBe(true);
      }
    }
  });

  it('lets a later stage start once the earlier gate is approved or skipped by a person', () => {
    let p = withStates({ a: 'done', g1: 'review' });
    p = ok(setStageState(p, format, 'g1', 'skipped', user));
    expect(ok(setStageState(p, format, 'b', 'doing', agent)).stage).toBe('b');
    // the second gate still holds stage c
    expect(setStageState(p, format, 'c', 'doing', agent)).toMatchObject({ ok: false, code: 'gate_pending' });
  });

  it('refuses unknown formats, stages and states', () => {
    expect(setStageState(fresh(), undefined, 'a', 'doing', user)).toMatchObject({ ok: false, code: 'unknown_format' });
    expect(setStageState(fresh(), format, 'zz', 'doing', user)).toMatchObject({ ok: false, code: 'unknown_stage' });
    expect(setStageState(fresh(), format, 'a', 'flying' as StageState, user)).toMatchObject({ ok: false, code: 'invalid_state' });
    expect(STAGE_STATES).toHaveLength(6);
  });

  it('treats an unknown actor as an agent', () => {
    const p = withStates({ a: 'done', g1: 'review' });
    expect(setStageState(p, format, 'g1', 'approved', { by: 'admin' as Actor, now: NOW })).toMatchObject({
      ok: false,
      code: 'agent_cannot_approve',
    });
  });
});

describe('advance', () => {
  it('walks a production through every stage', () => {
    let p = fresh();
    p = ok(advance(p, format, agent)); // a done
    expect([p.stage, p.stages!.a.state]).toEqual(['g1', 'done']);
    expect(advance(p, format, agent)).toMatchObject({ ok: false, code: 'agent_cannot_approve' });
    p = ok(setStageState(p, format, 'g1', 'review', agent));
    p = ok(advance(p, format, user)); // g1 approved by a person
    expect([p.stage, p.stages!.g1.state, p.stages!.g1.approvedAt]).toEqual(['b', 'approved', NOW]);
    expect(p.stages!.b.state).toBe('todo'); // the next stage's state is left as it is
    p = ok(advance(p, format, agent));
    expect(p.stage).toBe('g2');
    p = ok(advance(p, format, user));
    expect(p.stage).toBe('c');
    expect(p.status).toBe('active');
    p = ok(advance(p, format, { ...agent, today: '2026-06-01' }));
    expect([p.stage, p.stages!.c.state, p.status, p.updated]).toEqual(['c', 'done', 'done', '2026-06-01']);
  });

  it('does not finish a stage again that is already passed', () => {
    const p = withStates({ a: 'skipped' }, { stage: 'a' });
    const next = ok(advance(p, format, agent));
    expect([next.stage, next.stages!.a.state]).toEqual(['g1', 'skipped']);
  });

  it('refuses to move past a pending gate written by hand', () => {
    // b is current and done, but g1 was never approved
    const p = withStates({ a: 'done', g1: 'review', b: 'done' }, { stage: 'b' });
    expect(advance(p, format, user)).toMatchObject({ ok: false, code: 'gate_pending' });
  });

  it('refuses without a format or stages', () => {
    expect(advance(fresh(), undefined, user)).toMatchObject({ ok: false, code: 'unknown_format' });
    expect(advance(fresh(), { id: 'e', name: 'E', stages: [] }, user)).toMatchObject({ ok: false, code: 'unknown_stage' });
  });
});

describe('the stage pointer rule', () => {
  it('moves the pointer on when the current stage is finished, approved or skipped', () => {
    let p = ok(setStageState(fresh(), format, 'a', 'done', agent));
    expect([p.stage, p.stages!.g1.state]).toEqual(['g1', 'todo']);
    p = ok(setStageState(p, format, 'g1', 'review', agent));
    p = ok(setStageState(p, format, 'g1', 'approved', user));
    expect(p.stage).toBe('b');
    p = ok(setStageState(p, format, 'b', 'skipped', user));
    expect(p.stage).toBe('g2');
  });

  it('jumps over stages that are already passed', () => {
    const p = ok(setStageState(withStates({ g1: 'approved', b: 'done' }, { stage: 'a' }), format, 'a', 'done', user));
    expect(p.stage).toBe('g2');
  });

  it('goes back to an earlier open stage when nothing after the current one is open', () => {
    const p = withStates({ g1: 'approved', b: 'done', g2: 'approved' }, { stage: 'c' });
    expect(ok(setStageState(p, format, 'c', 'done', user)).stage).toBe('a');
  });

  it('leaves the pointer alone when another stage is finished', () => {
    const later = withStates({ a: 'doing', g1: 'approved' }, { stage: 'a' });
    const p = ok(setStageState(later, format, 'b', 'done', user));
    expect([p.stage, p.status]).toEqual(['a', 'active']);
  });

  it('turns an active production done when every stage is passed, pointing at the last stage', () => {
    const p = withStates({ a: 'done', g1: 'approved', b: 'done', g2: 'approved' }, { stage: 'c' });
    const done = ok(setStageState(p, format, 'c', 'done', agent));
    expect([done.stage, done.status]).toEqual(['c', 'done']);
    // finishing a middle stage last also ends on the last stage
    const middle = withStates({ a: 'done', g1: 'approved', g2: 'approved', c: 'done' }, { stage: 'b' });
    expect(ok(setStageState(middle, format, 'b', 'done', agent))).toMatchObject({ stage: 'c', status: 'done' });
  });

  it('leaves paused and archived productions as the person set them', () => {
    for (const status of ['paused', 'archived'] as const) {
      const p = withStates({ a: 'done', g1: 'approved', b: 'done', g2: 'approved' }, { stage: 'c', status });
      expect(ok(setStageState(p, format, 'c', 'done', agent))).toMatchObject({ stage: 'c', status });
    }
  });

  it('reopening an earlier stage moves the pointer back and makes a done production active', () => {
    const all = withStates({ a: 'done', g1: 'approved', b: 'done', g2: 'approved', c: 'done' }, { stage: 'c', status: 'done' });
    for (const state of ['todo', 'doing', 'review'] as const) {
      const p = ok(setStageState(all, format, 'b', state, user));
      expect([p.stage, p.status, p.stages!.b.state]).toEqual(['b', 'active', state]);
    }
    const last = ok(setStageState(all, format, 'c', 'todo', user));
    expect([last.stage, last.status]).toEqual(['c', 'active']);
    // a reset of a stage AFTER the pointer does not pull the pointer forward
    const mid = withStates({ a: 'done', b: 'done' }, { stage: 'g1' });
    expect(ok(setStageState(mid, format, 'b', 'todo', user)).stage).toBe('g1');
  });

  it('keeps the gate rule: finishing the stage before a pending gate stops at the gate', () => {
    const p = ok(setStageState(fresh(), format, 'a', 'done', agent));
    expect(p.stage).toBe('g1');
    expect(setStageState(p, format, 'b', 'doing', agent)).toMatchObject({ ok: false, code: 'gate_pending' });
  });
});

describe('setStageNote', () => {
  it('sets and clears a note without touching state, approval or pointer', () => {
    const approved = ok(setStageState(withStates({ a: 'done', g1: 'review' }, { stage: 'g1' }), format, 'g1', 'approved', user));
    const noted = ok(setStageNote(approved, format, 'g1', 'Looks good', { today: '2026-07-01' }));
    expect(noted.stages!.g1).toEqual({ state: 'approved', approvedAt: NOW, note: 'Looks good' });
    expect([noted.stage, noted.status, noted.updated]).toEqual([approved.stage, approved.status, '2026-07-01']);
    const cleared = ok(setStageNote(noted, format, 'g1', '  '));
    expect(cleared.stages!.g1).toEqual({ state: 'approved', approvedAt: NOW });
    expect(ok(setStageNote({ ...fresh(), stages: undefined }, format, 'b', 'x')).stages!.b).toEqual({ state: 'todo', note: 'x' });
  });

  it('refuses unknown formats and stages', () => {
    expect(setStageNote(fresh(), undefined, 'a', 'x')).toMatchObject({ ok: false, code: 'unknown_format' });
    expect(setStageNote(fresh(), format, 'zz', 'x')).toMatchObject({ ok: false, code: 'unknown_stage' });
  });
});

describe('toggleCheck', () => {
  it('ticks, unticks and toggles checklist items', () => {
    let p = ok(toggleCheck(fresh(), format, 'a', 1, true, { today: '2026-02-02' }));
    expect(p.stages!.a).toEqual({ state: 'todo', checks: ['two'] });
    expect(p.updated).toBe('2026-02-02');
    p = ok(toggleCheck(p, format, 'a', 0));
    expect(p.stages!.a.checks).toEqual(['one', 'two']);
    expect(checkedIndexes(p, format.stages[0])).toEqual([0, 1]);
    p = ok(toggleCheck(p, format, 'a', 1));
    expect(p.stages!.a.checks).toEqual(['one']);
    p = ok(toggleCheck(p, format, 'a', 0, true));
    expect(p.stages!.a.checks).toEqual(['one']);
    expect(isChecked(p, format.stages[0], 0)).toBe(true);
    expect(isChecked(p, format.stages[0], 1)).toBe(false);
    expect(isChecked(p, format.stages[0], 9)).toBe(false);
  });

  it('keeps ticks on their item when the checklist is edited (D3)', () => {
    const p = ok(toggleCheck(fresh(), format, 'a', 1, true));
    // a line inserted before, the ticked line moved: the tick follows its text
    const edited: StudioFormat = { ...format, stages: [{ ...format.stages[0], checklist: ['new', 'two', 'one'] }, ...format.stages.slice(1)] };
    expect(checkedIndexes(p, edited.stages[0])).toEqual([1]);
    expect(nextAction({ ...p, stage: 'a' }, edited).uncheckedChecks.map((c) => c.text)).toEqual(['new', 'one']);
    // the ticked text edited: only that item is unticked, and the stale tick is kept in the file but ignored
    const renamed: StudioFormat = { ...format, stages: [{ ...format.stages[0], checklist: ['one', 'two!'] }, ...format.stages.slice(1)] };
    expect(checkedIndexes(p, renamed.stages[0])).toEqual([]);
    expect(productionProgress(p, renamed).checks).toEqual({ done: 0, total: 3 });
    const again = ok(toggleCheck(p, renamed, 'a', 0, true));
    expect(again.stages!.a.checks).toEqual(['one', 'two']);
    expect(checkedIndexes(again, renamed.stages[0])).toEqual([0]);
  });

  it('refuses unknown stages and out-of-range items', () => {
    expect(toggleCheck(fresh(), format, 'a', 2)).toMatchObject({ ok: false, code: 'invalid_check' });
    expect(toggleCheck(fresh(), format, 'a', -1)).toMatchObject({ ok: false, code: 'invalid_check' });
    expect(toggleCheck(fresh(), format, 'a', 0.5)).toMatchObject({ ok: false, code: 'invalid_check' });
    expect(toggleCheck(fresh(), format, 'b', 0)).toMatchObject({ ok: false, code: 'invalid_check' });
    expect(toggleCheck(fresh(), format, 'zz', 0)).toMatchObject({ ok: false, code: 'unknown_stage' });
    expect(toggleCheck(fresh(), undefined, 'a', 0)).toMatchObject({ ok: false, code: 'unknown_format' });
  });
});

describe('nextAction', () => {
  it('says to start a new production', () => {
    expect(nextAction(fresh(), format)).toEqual({
      kind: 'start',
      stage: { id: 'a', name: 'A' },
      state: 'todo',
      gate: false,
      waitingForHuman: false,
      blockedByGate: false,
      uncheckedChecks: [
        { index: 0, text: 'one' },
        { index: 1, text: 'two' },
      ],
      playbook: 'pa',
    });
  });

  it('covers continue, await approval, advance and finish', () => {
    const doing = ok(toggleCheck(withStates({ a: 'doing' }), format, 'a', 0, true));
    expect(nextAction(doing, format)).toMatchObject({ kind: 'continue', uncheckedChecks: [{ index: 1, text: 'two' }] });
    const review = withStates({ a: 'done', g1: 'review' }, { stage: 'g1' });
    expect(nextAction(review, format)).toMatchObject({ kind: 'await_approval', gate: true, waitingForHuman: true });
    expect(nextAction(withStates({ a: 'done' }), format)).toMatchObject({ kind: 'advance', next: { id: 'g1', name: 'Gate one' } });
    const last = withStates({ a: 'done', g1: 'approved', b: 'done', g2: 'approved', c: 'done' }, { stage: 'c' });
    expect(nextAction(last, format)).toMatchObject({ kind: 'finish', stage: { id: 'c' } });
  });

  it('reports unticked checks only for a stage that is still being worked on', () => {
    const passed = { ...withStates({ a: 'done' }, { stage: 'a' }) };
    expect(nextAction(passed, format)).toMatchObject({ kind: 'advance', uncheckedChecks: [] });
    const skipped = withStates({ a: 'done', g1: 'skipped' }, { stage: 'g1' });
    expect(nextAction(skipped, format).uncheckedChecks).toEqual([]);
    const working = withStates({ a: 'done', g1: 'review' }, { stage: 'g1' });
    expect(nextAction(working, format).uncheckedChecks).toEqual([{ index: 0, text: 'check' }]);
  });

  it('points at an earlier pending gate before the current stage', () => {
    const p = withStates({ a: 'done', g1: 'review', b: 'doing' }, { stage: 'b' });
    expect(nextAction(p, format)).toMatchObject({
      kind: 'await_approval',
      stage: { id: 'g1' },
      blockedByGate: true,
      waitingForHuman: true,
    });
    // a gated stage marked done by hand is still not approved: keep working on it
    expect(nextAction(withStates({ a: 'done', g1: 'done' }, { stage: 'g1' }), format)).toMatchObject({ kind: 'continue' });
  });

  it('reports done, paused and missing stages', () => {
    expect(nextAction({ ...fresh(), status: 'done' }, format).kind).toBe('done');
    expect(nextAction({ ...fresh(), status: 'archived' }, format).kind).toBe('done');
    expect(nextAction({ ...fresh(), status: 'paused' }, format)).toMatchObject({ kind: 'paused', stage: { id: 'a' } });
    expect(nextAction(fresh(), undefined)).toEqual({
      kind: 'no_stages',
      gate: false,
      waitingForHuman: false,
      blockedByGate: false,
      uncheckedChecks: [],
    });
  });
});

describe('productionProgress', () => {
  it('counts passed stages and ticked checks', () => {
    let p = withStates({ a: 'done', g1: 'done', b: 'skipped' });
    p = ok(toggleCheck(p, format, 'a', 0));
    p = { ...p, stages: { ...p.stages, g1: { state: 'done', checks: ['check', 'gone'] } } };
    expect(productionProgress(p, format)).toEqual({ total: 5, passed: 2, ratio: 0.4, checks: { done: 2, total: 3 } });
    expect(productionProgress(p, undefined)).toEqual({ total: 0, passed: 0, ratio: 0, checks: { done: 0, total: 0 } });
  });
});

describe('agents cannot undo a human decision (D2)', () => {
  it('refuses an agent moving a stage out of approved, or a gated stage out of skipped', () => {
    const approved = withStates({ a: 'done', g1: 'approved' }, { stage: 'b' });
    for (const state of ['todo', 'doing', 'review'] as StageState[]) {
      expect(setStageState(approved, format, 'g1', state, agent)).toMatchObject({ ok: false, code: 'agent_cannot_reopen_approved' });
    }
    for (const state of ['done', 'skipped'] as StageState[]) expect(setStageState(approved, format, 'g1', state, agent).ok).toBe(false);
    const skipped = withStates({ a: 'done', g1: 'skipped' }, { stage: 'b' });
    for (const state of ['todo', 'doing', 'review'] as StageState[]) {
      expect(setStageState(skipped, format, 'g1', state, agent)).toMatchObject({ ok: false, code: 'agent_cannot_reopen_approved' });
    }
    // a person may; an agent may still reopen an ungated stage that was skipped or done
    expect(ok(setStageState(approved, format, 'g1', 'doing', user)).stages!.g1.state).toBe('doing');
    expect(ok(setStageState(withStates({ a: 'skipped' }), format, 'a', 'doing', agent)).stages!.a.state).toBe('doing');
    expect(ok(setStageState(withStates({ a: 'done' }), format, 'a', 'todo', agent)).stages!.a.state).toBe('todo');
  });

  it('leaves the approval untouched when an agent only edits the note or works on a later stage', () => {
    const approved = withStates({ a: 'done', g1: 'approved' }, { stage: 'b' });
    const noted = ok(setStageNote(approved, format, 'g1', 'nice'));
    expect(noted.stages!.g1.state).toBe('approved');
    expect(ok(setStageState(approved, format, 'b', 'doing', agent)).stages!.g1.state).toBe('approved');
  });
});
