// Wording of Studio state for a model: the next action of a production (from the shared `nextAction` data) as one
// instruction that names the tool to call.

/**
 * @param {import('../../../shared/studio/types.mjs').NextAction} na
 * @returns {string}
 */
export function describeNext(na) {
  const s = na.stage ? `"${na.stage.name}" (${na.stage.id})` : '';
  const pb = na.playbook ? ` Follow playbook "${na.playbook}" (studio_doc_read {kind: "playbook", name: "${na.playbook}"}).` : '';
  const checks = na.uncheckedChecks.length ? ` ${na.uncheckedChecks.length} checklist item(s) open.` : '';
  switch (na.kind) {
    case 'start':
      return `Start ${s}: studio_stage_update {action: "start"}.${pb}${checks}`;
    case 'continue':
      return `Continue ${s}.${pb}${checks} When the work is done, ${na.gate ? 'request approval (action "request_approval"): it has a gate' : 'finish it (action "finish")'}.`;
    case 'await_approval':
      return na.gate
        ? `Waiting for the user to approve ${s} in Project HQ${na.blockedByGate ? ' (it blocks the current stage)' : ''}. Do not start later stages; ask the user to review it.`
        : `${s} is in review: wait for the user's feedback, then continue or finish it.`;
    case 'advance':
      return `${s} is finished. Start ${na.next ? `"${na.next.name}" (${na.next.id})` : 'the next stage'}: studio_stage_update {action: "start", stage: "${na.next?.id ?? ''}"}.`;
    case 'finish':
      return `Every stage is finished: mark the production done with studio_stage_update {action: "finish"}.`;
    case 'done':
      return 'Done.';
    case 'paused':
      return `Paused at ${s}. Ask the user before resuming (studio_production_update {status: "active"}).`;
    default:
      return 'Its format has no stages (unknown format?). Ask the user, or fix the format with studio_config_update.';
  }
}
