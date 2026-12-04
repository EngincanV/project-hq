// @ts-check
// Stage workflow of a production: stage states, the gate rule, advancing, checklists and the derived "what next"
// and progress views. The gate rule is the one hard workflow rule, enforced here so the app and MCP agree:
//
//   A production may not enter a stage while an EARLIER gated stage is not `approved` (or `skipped` by a human).
//   Agents (`by: 'agent'`) may set todo / doing / review / done; only a person (`by: 'user'`) may set `approved`
//   or skip a gated stage. A gated stage ends with `approved`, never `done`. Agents cannot undo a person's
//   decision either: they never move a stage out of `approved`, nor a gated stage out of `skipped`.
//
// Checklist ticks are stored by text (`stages[id].checks`: the ticked items' texts), so editing, inserting or
// reordering checklist lines never moves a tick to another item; editing an item's text unticks only that item.
// Ticks whose text is no longer in the checklist stay in the file and are ignored (checkedIndexes).
//
// The stage pointer rule (`production.stage`, the board column) keeps the pointer on work that is still open:
//
//   1. When the CURRENT stage reaches a passed state (done, approved, skipped), `stage` moves to the next stage
//      after it that is not passed yet (else the first stage not passed yet); that stage's own state is unchanged.
//   2. When every stage is passed, `stage` points at the last stage and an `active` production becomes `done`.
//      `paused` and `archived` were set by a person and are left alone.
//   3. `doing` / `review` on any stage make it the current stage. Reopening (todo / doing / review) a stage that
//      lies before the pointer moves the pointer back to it.
//   4. When a stage stops being passed while the production is `done`, the production is `active` again.
//
// Operations never read the clock: callers pass `now` (ISO) and `today` (YYYY-MM-DD).

/**
 * @import {
 *   ActOptions, NextAction, Production, ProductionProgress, ProductionResult, StageProgress, StageRef, StageState,
 *   StageUpdateOptions, StudioFormat, StudioStage, TouchOptions
 * } from './types.mjs'
 */

import { isStageState, STAGE_STATES, touchProduction as touch } from './production.mjs';
import { refuse } from './result.mjs';

// ---- Stage helpers --------------------------------------------------------------------------------------------------

/**
 * State of a stage in a production ('todo' when it has none).
 * @param {Production} production
 * @param {string} stageId
 * @returns {StageState}
 */
export function stageState(production, stageId) {
  const progress = production.stages && Object.hasOwn(production.stages, stageId) ? production.stages[stageId] : undefined;
  return progress?.state ?? 'todo';
}

/**
 * Whether a stage no longer holds anything up: a gated stage when approved or skipped, any other stage when done,
 * approved or skipped.
 * @param {Production} production
 * @param {StudioStage} stage
 * @returns {boolean}
 */
export function isStagePassed(production, stage) {
  const state = stageState(production, stage.id);
  if (stage.gate) return state === 'approved' || state === 'skipped';
  return state === 'done' || state === 'approved' || state === 'skipped';
}

/**
 * The first gated stage before `stageId` that is not passed: the gate that keeps a production out of that stage.
 * @param {Production} production
 * @param {StudioFormat} format
 * @param {string} stageId
 * @returns {StudioStage | undefined}
 */
export function pendingGateBefore(production, format, stageId) {
  const index = format.stages.findIndex((s) => s.id === stageId);
  for (let i = 0; i < index; i++) {
    const stage = format.stages[i];
    if (stage.gate && !isStagePassed(production, stage)) return stage;
  }
  return undefined;
}

/**
 * The current stage: the one `production.stage` names, else the first stage not passed, else the last stage.
 * Undefined when the format has no stages.
 * @param {Production} production
 * @param {StudioFormat | undefined} format
 * @returns {StudioStage | undefined}
 */
export function currentStage(production, format) {
  if (!format || !format.stages.length) return undefined;
  return (
    format.stages.find((s) => s.id === production.stage) ??
    format.stages.find((s) => !isStagePassed(production, s)) ??
    format.stages[format.stages.length - 1]
  );
}

/**
 * @param {StudioStage} stage
 * @returns {StageRef}
 */
function ref(stage) {
  return { id: stage.id, name: stage.name };
}

// ---- Stage state and the gate rule --------------------------------------------------------------------------------

/**
 * Sets the state of one stage, enforcing the gate rule. On success `approvedAt` is set for `approved` (and removed
 * for any other state), the note is replaced when `note` is given, `doing` / `review` make the stage the current one,
 * and `updated` is set.
 *
 * Refusals: unknown_format, unknown_stage, invalid_state, not_gated (approve a stage without a gate),
 * agent_cannot_approve, agent_cannot_skip_gate, gate_needs_approval ('done' on a gated stage), gate_pending (an
 * earlier gated stage is not approved; moving a stage back to 'todo' is always allowed).
 *
 * @param {Production} production
 * @param {StudioFormat | undefined} format
 * @param {string} stageId
 * @param {StageState} state
 * @param {StageUpdateOptions} options
 * @returns {ProductionResult}
 */
export function setStageState(production, format, stageId, state, { by, now, today, note }) {
  if (!format) return refuse('unknown_format', `The production's format "${production.format}" does not exist.`);
  const stage = format.stages.find((s) => s.id === stageId);
  if (!stage) return refuse('unknown_stage', `The format "${format.name}" has no stage "${stageId}".`);
  if (!isStageState(state)) {
    return refuse('invalid_state', `"${String(state)}" is not a stage state (use one of ${STAGE_STATES.join(', ')}).`);
  }
  const human = by === 'user';
  if (state === 'approved') {
    if (!stage.gate) {
      return refuse('not_gated', `The stage "${stage.name}" has no gate; mark it done instead of approved.`);
    }
    if (!human) {
      return refuse(
        'agent_cannot_approve',
        `Only a person can approve the stage "${stage.name}". Set it to review and ask the user to approve it in Project HQ.`,
      );
    }
  }
  if (state === 'skipped' && stage.gate && !human) {
    return refuse(
      'agent_cannot_skip_gate',
      `The stage "${stage.name}" has a gate; only a person can skip it. Ask the user.`,
    );
  }
  const before = stageState(production, stageId);
  if (!human && before !== state && (before === 'approved' || (before === 'skipped' && stage.gate))) {
    return refuse(
      'agent_cannot_reopen_approved',
      `The stage "${stage.name}" was ${before === 'approved' ? 'approved' : 'skipped'} by a person; only a person can reopen it. Ask the user.`,
    );
  }
  if (state === 'done' && stage.gate) {
    return refuse(
      'gate_needs_approval',
      `The stage "${stage.name}" has a gate: it ends with an approval, not "done". Set it to review and ask for approval.`,
    );
  }
  if (state !== 'todo') {
    const gate = pendingGateBefore(production, format, stageId);
    if (gate) {
      return refuse(
        'gate_pending',
        `The stage "${gate.name}" must be approved before "${stage.name}" can start. Ask the user to approve it.`,
      );
    }
  }

  const previous = production.stages?.[stageId];
  /** @type {StageProgress} */
  const progress = { ...previous, state };
  if (state === 'approved') progress.approvedAt = now;
  else delete progress.approvedAt;
  if (note !== undefined) {
    if (note.trim()) progress.note = note;
    else delete progress.note;
  }
  /** @type {Production} */
  const changed = { ...production, stages: { ...production.stages, [stageId]: progress } };
  const next = movePointer(production, changed, format, stage, state);
  return { ok: true, production: touch(next, today ?? now.slice(0, 10)) };
}

/**
 * The first stage that is not passed: after `from` (exclusive) first, then from the start. Undefined when every
 * stage is passed.
 * @param {Production} production
 * @param {StudioFormat} format
 * @param {StudioStage | undefined} from
 * @returns {StudioStage | undefined}
 */
function nextOpenStage(production, format, from) {
  const index = from ? format.stages.indexOf(from) : -1;
  const open = (/** @type {StudioStage} */ s) => !isStagePassed(production, s);
  return format.stages.slice(index + 1).find(open) ?? format.stages.slice(0, index + 1).find(open);
}

/**
 * Applies the stage pointer rule (see the header) after `stage` of `before` was set to `state`, giving `after`.
 * @param {Production} before
 * @param {Production} after
 * @param {StudioFormat} format
 * @param {StudioStage} stage
 * @param {StageState} state
 * @returns {Production}
 */
function movePointer(before, after, format, stage, state) {
  const cur = currentStage(before, format);
  const curIndex = cur ? format.stages.indexOf(cur) : -1;
  /** @type {Production} */
  const next = { ...after };
  const passed = isStagePassed(after, stage);
  if (state === 'doing' || state === 'review') next.stage = stage.id;
  else if (!passed && format.stages.indexOf(stage) < curIndex) next.stage = stage.id;
  else if (passed && cur?.id === stage.id) next.stage = (nextOpenStage(after, format, stage) ?? stage).id;
  return settleStatus(next, format);
}

/**
 * Rule 2 and 4 of the pointer rule: every stage passed -> pointer on the last stage, `active` becomes `done`; a
 * stage open again while `done` -> `active`.
 * @param {Production} production
 * @param {StudioFormat} format
 * @returns {Production}
 */
function settleStatus(production, format) {
  if (!format.stages.length) return production;
  const allPassed = format.stages.every((s) => isStagePassed(production, s));
  if (allPassed) {
    const last = format.stages[format.stages.length - 1];
    return { ...production, stage: last.id, ...(production.status === 'active' ? { status: 'done' } : {}) };
  }
  return production.status === 'done' ? { ...production, status: 'active' } : production;
}

/**
 * Sets (or with '' clears) the note of a stage. Never changes the stage's state, its `approvedAt` or the pointer.
 * Refusals: unknown_format, unknown_stage.
 * @param {Production} production
 * @param {StudioFormat | undefined} format
 * @param {string} stageId
 * @param {string} note
 * @param {TouchOptions} [options]
 * @returns {ProductionResult}
 */
export function setStageNote(production, format, stageId, note, { today } = {}) {
  if (!format) return refuse('unknown_format', `The production's format "${production.format}" does not exist.`);
  if (!format.stages.some((s) => s.id === stageId)) {
    return refuse('unknown_stage', `The format "${format.name}" has no stage "${stageId}".`);
  }
  /** @type {StageProgress} */
  const progress = { ...(production.stages?.[stageId] ?? { state: /** @type {StageState} */ ('todo') }) };
  if (note.trim()) progress.note = note;
  else delete progress.note;
  return { ok: true, production: touch({ ...production, stages: { ...production.stages, [stageId]: progress } }, today) };
}

/**
 * Finishes the current stage and moves on: an ungated stage becomes `done`, a gated one `approved` (a person only;
 * agents get `agent_cannot_approve` and should set the stage to review). The pointer then follows the stage pointer
 * rule (header): the next stage not passed yet becomes current, and when every stage is passed an `active`
 * production becomes `done`. When the current stage was already passed (a pointer written by hand), only the
 * pointer moves.
 * @param {Production} production
 * @param {StudioFormat | undefined} format
 * @param {ActOptions} options
 * @returns {ProductionResult}
 */
export function advance(production, format, { by, now, today }) {
  if (!format) return refuse('unknown_format', `The production's format "${production.format}" does not exist.`);
  const cur = currentStage(production, format);
  if (!cur) return refuse('unknown_stage', `The format "${format.name}" has no stages.`);
  if (!isStagePassed(production, cur)) {
    return setStageState(production, format, cur.id, cur.gate ? 'approved' : 'done', { by, now, today });
  }
  const following = nextOpenStage(production, format, cur);
  const gate = following && pendingGateBefore(production, format, following.id);
  if (following && gate) {
    return refuse(
      'gate_pending',
      `The stage "${gate.name}" must be approved before "${following.name}" can start. Ask the user to approve it.`,
    );
  }
  const moved = settleStatus({ ...production, stage: (following ?? cur).id }, format);
  return { ok: true, production: touch(moved, today ?? now.slice(0, 10)) };
}

// ---- Checklist -----------------------------------------------------------------------------------------------------

/**
 * Indexes (ascending) of the checklist items of `stage` that are ticked in the production: items whose text is in
 * `stages[stage.id].checks`. Ticks for texts no longer in the checklist are ignored; two items with the same text
 * are ticked together.
 * @param {Production} production
 * @param {StudioStage} stage
 * @returns {number[]}
 */
export function checkedIndexes(production, stage) {
  const progress = production.stages && Object.hasOwn(production.stages, stage.id) ? production.stages[stage.id] : undefined;
  const ticked = new Set(progress?.checks ?? []);
  const out = [];
  const list = stage.checklist ?? [];
  for (let i = 0; i < list.length; i++) if (ticked.has(list[i])) out.push(i);
  return out;
}

/**
 * Whether checklist item `index` of `stage` is ticked in the production.
 * @param {Production} production
 * @param {StudioStage} stage
 * @param {number} index
 * @returns {boolean}
 */
export function isChecked(production, stage, index) {
  const text = stage.checklist?.[index];
  const progress = production.stages && Object.hasOwn(production.stages, stage.id) ? production.stages[stage.id] : undefined;
  return text !== undefined && (progress?.checks ?? []).includes(text);
}

/**
 * Ticks or unticks checklist item `index` of a stage (`checked` omitted = toggle). The tick is stored as the item's
 * text: ticked texts in checklist order first, then ticks whose text is no longer in the checklist (kept as they were).
 * @param {Production} production
 * @param {StudioFormat | undefined} format
 * @param {string} stageId
 * @param {number} index
 * @param {boolean} [checked]
 * @param {TouchOptions} [options]
 * @returns {ProductionResult}
 */
export function toggleCheck(production, format, stageId, index, checked, { today } = {}) {
  if (!format) return refuse('unknown_format', `The production's format "${production.format}" does not exist.`);
  const stage = format.stages.find((s) => s.id === stageId);
  if (!stage) return refuse('unknown_stage', `The format "${format.name}" has no stage "${stageId}".`);
  const size = stage.checklist?.length ?? 0;
  if (!Number.isInteger(index) || index < 0 || index >= size) {
    return refuse('invalid_check', `The stage "${stage.name}" has no checklist item ${index} (it has ${size}).`);
  }
  const previous = production.stages?.[stageId] ?? { state: /** @type {StageState} */ ('todo') };
  const list = stage.checklist ?? [];
  const text = list[index];
  const set = new Set(previous.checks ?? []);
  const on = checked ?? !set.has(text);
  if (on) set.add(text);
  else set.delete(text);
  const known = new Set(list);
  const ordered = [...new Set(list.filter((t) => set.has(t)))];
  const stale = [...set].filter((t) => !known.has(t));
  /** @type {StageProgress} */
  const progress = { ...previous, checks: [...ordered, ...stale] };
  return { ok: true, production: touch({ ...production, stages: { ...production.stages, [stageId]: progress } }, today) };
}

// ---- Derived views ------------------------------------------------------------------------------------------------

/**
 * What should happen next in a production, as data (the app and MCP word it themselves).
 *
 * The stage it is about is the current stage, unless an earlier gated stage is not passed: then that gate
 * (`blockedByGate: true`). `todo` -> start, `doing` -> continue, `review` -> await_approval (a human must act),
 * passed -> advance to `next`, or finish on the last stage.
 * @param {Production} production
 * @param {StudioFormat | undefined} format
 * @returns {NextAction}
 */
export function nextAction(production, format) {
  const empty = { gate: false, waitingForHuman: false, blockedByGate: false, uncheckedChecks: [] };
  const cur = currentStage(production, format);
  if (!format || !cur) return { kind: 'no_stages', ...empty };
  const gate = pendingGateBefore(production, format, cur.id);
  const stage = gate ?? cur;
  const state = stageState(production, stage.id);
  const ticked = new Set(checkedIndexes(production, stage));
  const base = {
    stage: ref(stage),
    state,
    gate: stage.gate === true,
    waitingForHuman: false,
    blockedByGate: !!gate,
    // only a stage that is still being worked on has open checks worth reporting
    uncheckedChecks: isStagePassed(production, stage)
      ? []
      : (stage.checklist ?? []).map((t, index) => ({ index, text: t })).filter((c) => !ticked.has(c.index)),
    ...(stage.playbook ? { playbook: stage.playbook } : {}),
  };
  if (production.status === 'done' || production.status === 'archived') return { ...base, kind: 'done' };
  if (production.status === 'paused') return { ...base, kind: 'paused' };
  if (isStagePassed(production, stage)) {
    const following = format.stages[format.stages.indexOf(stage) + 1];
    return following ? { ...base, kind: 'advance', next: ref(following) } : { ...base, kind: 'finish' };
  }
  if (state === 'review') return { ...base, kind: 'await_approval', waitingForHuman: true };
  if (state === 'todo') return { ...base, kind: 'start' };
  // doing, or a state that does not pass this stage (e.g. 'done' written by hand on a gated stage)
  return { ...base, kind: 'continue' };
}

/**
 * Stage and checklist progress of a production.
 * @param {Production} production
 * @param {StudioFormat | undefined} format
 * @returns {ProductionProgress}
 */
export function productionProgress(production, format) {
  const stages = format?.stages ?? [];
  let passed = 0;
  let checksDone = 0;
  let checksTotal = 0;
  for (const stage of stages) {
    if (isStagePassed(production, stage)) passed++;
    const size = stage.checklist?.length ?? 0;
    checksTotal += size;
    checksDone += checkedIndexes(production, stage).length;
  }
  return {
    total: stages.length,
    passed,
    ratio: stages.length ? passed / stages.length : 0,
    checks: { done: checksDone, total: checksTotal },
  };
}
