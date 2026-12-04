// @ts-check
// The "agents may extend the pipeline, never weaken it" rule for studio.json changes made by an AI agent (MCP).
// weakensGates(old, next) compares two configs and lists every change that would loosen a gate:
//
//   - in a format that exists in `old`, a stage with `gate: true` must stay, stay gated, and keep its position
//     relative to every other stage of `old` that still exists (no moving it later, no moving a stage across it);
//   - in such a format (one with at least one gate), existing stages cannot be removed;
//   - a format of `old` that has a gate cannot be removed (removing and re-adding it is how a gate would vanish).
//
// Adding stages, adding gates and adding or changing formats without gates is free. Formats and stages are matched
// by id, so swapping two formats' ids or stage ids is seen as removing a gate. Only a person changes gates, in the
// app (Studio > Setup); the app's own editor does not call this.

/** @import { GateProblem, StudioConfig, StudioFormat } from './types.mjs' */

const WHERE = 'Only a person can change gates, in Project HQ (Studio > Setup).';

/**
 * @param {StudioConfig} old the config on disk
 * @param {StudioConfig} next the config an agent wants to save
 * @returns {GateProblem[]} empty when nothing is weakened
 */
export function weakensGates(old, next) {
  /** @type {GateProblem[]} */
  const problems = [];
  for (const before of old.formats) {
    const gated = before.stages.filter((s) => s.gate === true);
    if (!gated.length) continue;
    const after = next.formats.find((f) => f.id === before.id);
    if (!after) {
      problems.push({
        code: 'gated_format_removed',
        format: before.id,
        message: `The format "${before.name}" has a gate (stage "${gated[0].name}") and cannot be removed or renamed. ${WHERE}`,
      });
      continue;
    }
    checkFormat(before, after, problems);
  }
  return problems;
}

/**
 * @param {StudioFormat} before
 * @param {StudioFormat} after
 * @param {GateProblem[]} problems
 */
function checkFormat(before, after, problems) {
  /** @type {Map<string, number>} */
  const newIndex = new Map();
  after.stages.forEach((s, i) => {
    if (!newIndex.has(s.id)) newIndex.set(s.id, i);
  });
  const fmt = `of the format "${before.name}"`;
  for (const stage of before.stages) {
    const at = newIndex.get(stage.id);
    if (at === undefined) {
      problems.push({
        code: stage.gate ? 'gated_stage_removed' : 'stage_removed',
        format: before.id,
        stage: stage.id,
        message: stage.gate
          ? `The stage "${stage.name}" ${fmt} has a gate and cannot be removed or renamed. ${WHERE}`
          : `The stage "${stage.name}" ${fmt} cannot be removed: the format has a gate, so its existing stages stay. ${WHERE}`,
      });
      continue;
    }
    if (stage.gate && after.stages[at].gate !== true) {
      problems.push({
        code: 'gate_removed',
        format: before.id,
        stage: stage.id,
        message: `The stage "${stage.name}" ${fmt} has a gate; it cannot be turned off. ${WHERE}`,
      });
    }
  }
  const oldIndex = new Map(before.stages.map((s, i) => [s.id, i]));
  for (const gate of before.stages) {
    if (!gate.gate) continue;
    const gateNew = newIndex.get(gate.id);
    if (gateNew === undefined) continue;
    const gateOld = /** @type {number} */ (oldIndex.get(gate.id));
    const moved = before.stages.filter((s) => {
      if (s.id === gate.id) return false;
      const sNew = newIndex.get(s.id);
      if (sNew === undefined) return false;
      const sOld = /** @type {number} */ (oldIndex.get(s.id));
      return sOld < gateOld !== sNew < gateNew;
    });
    if (moved.length) {
      problems.push({
        code: 'gate_moved',
        format: before.id,
        stage: gate.id,
        message: `The stage "${gate.name}" ${fmt} has a gate and must keep its place: ${moved.map((s) => `"${s.name}"`).join(', ')} cannot move across it. ${WHERE}`,
      });
    }
  }
}
