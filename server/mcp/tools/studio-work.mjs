// Studio MCP tools for working on a production: studio_stage_update (start / request approval / finish / reset /
// note, through the shared gate rule as `by: 'agent'`), studio_checklist_update, studio_artifact_read,
// studio_artifact_write, studio_deliverable_update, studio_asset_attach, studio_asset_remove and studio_log_add.
// Every change of production.json appends a short agent log entry (studio_log_add is the entry itself); writing an
// artefact leaves production.json alone, except one "Added <file>" line when a new file is created (D5).
import {
  advance,
  attachAsset,
  checkedIndexes,
  checkStudioFile,
  currentStage,
  docTitle,
  nextAction,
  PRODUCTION_FILE,
  productionDir,
  productionPath,
  removeAsset,
  setDeliverable,
  setStageNote,
  setStageState,
  stageState,
  toggleCheck,
  trimTrailingNewlines,
} from '../../../shared/studio/index.mjs';
import { MAX_TEXT_BYTES, ToolError } from '../context.mjs';
import { foldPath, guardAgentWrite } from '../paths.mjs';
import { DESTRUCTIVE, expectedHashArg, objectSchema, projectArg, READ, WRITE } from './common.mjs';
import { describeNext } from './studio-describe.mjs';
import { compactProduction } from './studio-productions.mjs';
import {
  agentAct,
  ARTIFACT_FILE,
  changeProduction,
  loadStudio,
  must,
  nameArg,
  productionArg,
  productionFile,
  stageArg,
  unknownProduction,
} from './studio-common.mjs';

const fileArg = { type: 'string', pattern: ARTIFACT_FILE, description: 'File inside the production folder, e.g. "script.md" or "notes/sources.csv" (as listed by studio_production_get).' };

/** Refuses anything but a text file that may be written as an artefact. @param {string} file @param {number} bytes */
function requireTextArtifact(file, bytes) {
  // folded comparison: "Production.json" or "productıon.json" name the same file on case-insensitive disks
  if (file.split('/').some((seg) => foldPath(seg) === PRODUCTION_FILE)) {
    throw new ToolError('production.json is changed through the typed tools (studio_production_update, studio_stage_update...), not as an artefact.', 'typed_file');
  }
  const check = checkStudioFile(file, bytes);
  if (!check.ok && check.reason === 'type') {
    throw new ToolError(`"${file}": only text files can be artefacts (.md .txt .json .tsv .csv .srt .vtt .html .css .js). Add images with studio_image_add; link video, audio and other heavy files with studio_asset_attach.`, 'unsupported_type');
  }
  if (check.ok && check.type !== 'text') throw new ToolError(`"${file}" is an image; add it with studio_image_add {target: "production"}.`, 'unsupported_type');
  if (!check.ok) throw new ToolError(`"${file}" is larger than the 1 MB text limit.`, 'too_large');
}

/** The production's next action after a change, as a sentence. */
function after(p, format) {
  return describeNext(nextAction(p, format));
}

const ACTIONS = ['start', 'request_approval', 'finish', 'reset', 'note'];

/** @type {import('../registry.mjs').ToolDef[]} */
export const studioWorkTools = [
  {
    name: 'studio_stage_update',
    title: 'Update a production stage',
    description:
      'Moves a stage of a production (default: its current stage). Actions: "start" (state doing; also to resume after feedback), "request_approval" (state review: the user must approve a gated stage in Project HQ; tell them it is ready), "finish" (an ungated stage becomes done; when it is the current stage the production moves on to the next stage that is not done yet, and when every stage is done the production becomes done), "reset" (back to todo), "note" (only replace the stage note). The gate rule holds: you can never approve or skip a gated stage, never reopen a stage the user approved (or a gated stage they skipped), and no stage can start while an earlier gated stage is not approved; such calls are refused with what to ask the user. Returns the new state and the next action.',
    inputSchema: objectSchema(
      {
        project: projectArg,
        production: productionArg,
        action: { type: 'string', enum: ACTIONS },
        stage: stageArg,
        note: { type: 'string', maxLength: 2000, description: 'Stage note (what is done, what is open, questions for the user). "" clears it.' },
        expected_hash: expectedHashArg,
      },
      ['project', 'production', 'action'],
    ),
    annotations: WRITE,
    async handler({ project, production, action, stage, note, expected_hash }, ctx) {
      await ctx.requireProject(project);
      await loadStudio(ctx, project);
      if (action === 'note' && note === undefined) throw new ToolError('Action "note" needs `note`.', 'invalid_argument');
      let stageName = '';
      let stageId = '';
      let format = /** @type {any} */ (null);
      const r = await changeProduction(
        ctx,
        project,
        production,
        (p, f) => {
          format = f;
          if (!f) throw new ToolError(`The production's format "${p.format}" is not in studio.json. Ask the user to fix it in Project HQ.`, 'unknown_format');
          const target = stage ? f.stages.find((s) => s.id === stage) : currentStage(p, f);
          if (!target) throw new ToolError(`The format "${f.name}" has no stage "${stage}". Stages: ${f.stages.map((s) => s.id).join(', ')}.`, 'unknown_stage');
          stageName = target.name;
          stageId = target.id;
          if (action === 'note') {
            const res = must(setStageNote(p, f, target.id, note ?? '', { today: ctx.today() }), p);
            return { production: res.production, log: `Note on "${target.name}": ${note?.trim() || '(cleared)'}` };
          }
          if (action === 'finish' && target.id === currentStage(p, f)?.id) {
            const res = must(advance(p, f, agentAct(ctx)), p);
            const tail = res.production.status === 'done' ? ' The production is done.' : '';
            const noted = note === undefined ? res : must(setStageNote(res.production, f, target.id, note, { today: ctx.today() }), p);
            return { production: noted.production, log: `Finished "${target.name}".${tail}` };
          }
          const state = { start: 'doing', request_approval: 'review', finish: 'done', reset: 'todo' }[action];
          const res = must(setStageState(p, f, target.id, /** @type {any} */ (state), { ...agentAct(ctx), note }), p);
          const verb = { start: 'Started', request_approval: 'Requested approval for', finish: 'Finished', reset: 'Reset' }[action];
          return { production: res.production, log: `${verb} "${target.name}".${note?.trim() ? ` Note: ${note.trim()}` : ''}` };
        },
        { expectedHashes: { [productionPath(project, production)]: expected_hash } },
      );
      const p = r.production;
      const next = after(p, format);
      const ask = action === 'request_approval' ? ` Tell the user "${stageName}" is ready for review in Project HQ (Studio > "${p.title}").` : '';
      return {
        text: `${production}: "${stageName}" ${action === 'note' ? 'note saved' : `is now ${stageState(p, stageId)}`}; production ${p.status}, current stage ${p.stage}.${ask}\nNext: ${next}`,
        data: { project, id: production, production: compactProduction(p), hash: r.hash, nextAction: nextAction(p, format), next },
      };
    },
  },
  {
    name: 'studio_checklist_update',
    title: 'Tick checklist items',
    description: 'Ticks or unticks checklist items of a production stage (default: the current stage), by index as listed by studio_production_get (the tick is stored as the item\'s text, so it stays on that item when the checklist is edited). Tick an item only when it is really true. Logged.',
    inputSchema: objectSchema(
      {
        project: projectArg,
        production: productionArg,
        stage: stageArg,
        items: { type: 'array', minItems: 1, maxItems: 50, items: objectSchema({ index: { type: 'integer', minimum: 0, maximum: 1000 }, done: { type: 'boolean' } }, ['index', 'done']) },
        expected_hash: expectedHashArg,
      },
      ['project', 'production', 'items'],
    ),
    annotations: { ...WRITE, idempotentHint: true },
    async handler({ project, production, stage, items, expected_hash }, ctx) {
      await ctx.requireProject(project);
      await loadStudio(ctx, project);
      let summary = '';
      let open = /** @type {string[]} */ ([]);
      const r = await changeProduction(
        ctx,
        project,
        production,
        (p, f) => {
          if (!f) throw new ToolError(`The production's format "${p.format}" is not in studio.json.`, 'unknown_format');
          const target = stage ? f.stages.find((s) => s.id === stage) : currentStage(p, f);
          if (!target) throw new ToolError(`The format "${f.name}" has no stage "${stage}". Stages: ${f.stages.map((s) => s.id).join(', ')}.`, 'unknown_stage');
          let next = p;
          for (const item of items) next = must(toggleCheck(next, f, target.id, item.index, item.done, { today: ctx.today() }), p).production;
          const label = (/** @type {{ index: number }} */ i) => `${i.index} "${target.checklist?.[i.index] ?? ''}"`;
          const on = items.filter((i) => i.done).map(label);
          const off = items.filter((i) => !i.done).map(label);
          summary = `"${target.name}": ${[on.length ? `ticked ${on.join(', ')}` : '', off.length ? `unticked ${off.join(', ')}` : ''].filter(Boolean).join('; ')}`;
          const ticked = new Set(checkedIndexes(next, target));
          open = (target.checklist ?? []).filter((_, i) => !ticked.has(i));
          return { production: next, log: `Checklist ${summary}.` };
        },
        { expectedHashes: { [productionPath(project, production)]: expected_hash } },
      );
      return { text: `Checklist ${summary}. ${open.length ? `Still open: ${open.join('; ')}.` : 'All items ticked.'}`, data: { project, id: production, production: compactProduction(r.production), hash: r.hash, open } };
    },
  },
  {
    name: 'studio_artifact_read',
    title: 'Read a production file',
    description: 'Returns the text of a file in a production folder (brief, research notes, script, metadata...), its title and hash (pass the hash as expected_hash to studio_artifact_write). Text files only, at most 1 MB.',
    inputSchema: objectSchema({ project: projectArg, production: productionArg, file: fileArg }, ['project', 'production', 'file']),
    annotations: READ,
    async handler({ project, production, file }, ctx) {
      await ctx.requireProject(project);
      await loadStudio(ctx, project);
      if (!(await ctx.readText(productionPath(project, production)))) throw await unknownProduction(ctx, project, production);
      const rel = productionFile(project, production, file);
      const check = checkStudioFile(file, 0);
      if (!check.ok || check.type !== 'text') throw new ToolError(`"${file}" is not a text file; only text files can be read here.`, 'unsupported_type');
      const size = await ctx.fs.size(rel);
      if (size === null) throw new ToolError(`No file "${file}" in production ${production}. studio_production_get lists its files.`, 'not_found');
      if (size > MAX_TEXT_BYTES) throw new ToolError(`"${file}" is larger than 1 MB.`, 'too_large');
      const t = /** @type {{ text: string, hash: string }} */ (await ctx.readText(rel));
      return { text: `${rel} (hash ${t.hash})\n\n${t.text}`, data: { project, id: production, file, path: rel, title: docTitle(t.text, file), text: t.text, hash: t.hash, bytes: size } };
    },
  },
  {
    name: 'studio_artifact_write',
    title: 'Write a production file',
    description: 'Creates or changes a text file in a production folder (an artefact such as brief.md, research.md, script.md, metadata.md, or any other text file the work needs). mode "replace" (default), "create" (refuses to overwrite) or "append". Text only (.md .txt .json .tsv .csv .srt .vtt .html .css .js), at most 1 MB, no secrets; new names use ASCII letters, digits, ".", "_" and "-"; production.json is refused (use the typed tools). Pass expected_hash from studio_artifact_read when replacing. Creating a file adds one line to the production log; editing does not touch production.json.',
    inputSchema: objectSchema(
      {
        project: projectArg,
        production: productionArg,
        file: fileArg,
        text: { type: 'string', maxLength: 1048576 },
        mode: { type: 'string', enum: ['replace', 'create', 'append'], description: 'Default "replace".' },
        expected_hash: expectedHashArg,
      },
      ['project', 'production', 'file', 'text'],
    ),
    annotations: WRITE,
    async handler({ project, production, file, text, mode = 'replace', expected_hash }, ctx) {
      await ctx.requireProject(project);
      await loadStudio(ctx, project);
      requireTextArtifact(file, Buffer.byteLength(text));
      if (file.endsWith('.json')) {
        try {
          JSON.parse(text);
        } catch (e) {
          throw new ToolError(`${file}: the text is not valid JSON (${e instanceof Error ? e.message : e}).`, 'invalid_json');
        }
      }
      const rel = productionFile(project, production, file);
      guardAgentWrite(rel, { from: 5, existing: await ctx.list(productionDir(project, production)), hint: 'studio_production_update, studio_stage_update...' });
      let created = false;
      const r = await changeProduction(
        ctx,
        project,
        production,
        (_p, _f, _c, cur) => {
          const current = cur[rel];
          if (mode === 'create' && current !== null) throw new ToolError(`"${file}" already exists. Use mode "replace" with its expected_hash.`, 'exists');
          const body = text.endsWith('\n') || !text ? text : text + '\n';
          const next = mode === 'append' && current?.trim() ? trimTrailingNewlines(current) + '\n\n' + body : body;
          if (next === current) return {};
          created = current === null;
          // D5: only a new file is logged; edits of an artefact leave production.json (log, updated) alone
          return { files: { [rel]: next }, ...(created ? { log: `Added ${file}.` } : {}) };
        },
        { extra: [rel], expectedHashes: { [rel]: expected_hash } },
      );
      const w = r.written[rel];
      return { text: `${w.changed ? (created ? 'Created' : 'Wrote') : 'Unchanged:'} ${rel} (hash ${w.hash}).`, data: { project, id: production, file, path: rel, hash: w.hash, created, changed: w.changed } };
    },
  },
  {
    name: 'studio_deliverable_update',
    title: 'Update a deliverable',
    description: 'Records the progress of a deliverable of a production (the outputs its format lists, e.g. the published piece, a cover image): done, the url where it lives, a note. null or "" clears url or note. Logged.',
    inputSchema: objectSchema(
      {
        project: projectArg,
        production: productionArg,
        deliverable: nameArg('Deliverable id', 'As listed by studio_production_get.'),
        done: { type: 'boolean' },
        url: { type: ['string', 'null'], maxLength: 2048, description: 'Where the deliverable lives (https URL or a path). Never a data: URL.' },
        note: { type: ['string', 'null'], maxLength: 2000 },
        expected_hash: expectedHashArg,
      },
      ['project', 'production', 'deliverable'],
    ),
    annotations: { ...WRITE, idempotentHint: true },
    async handler({ project, production, deliverable, done, url, note, expected_hash }, ctx) {
      await ctx.requireProject(project);
      await loadStudio(ctx, project);
      if (url && /^data:/i.test(url.trim())) throw new ToolError('url must point at the file (an https URL or a path); files are not stored inline.', 'invalid_argument');
      if (done === undefined && url === undefined && note === undefined) throw new ToolError('Pass done, url and/or note.', 'invalid_argument');
      const r = await changeProduction(
        ctx,
        project,
        production,
        (p, f) => {
          const res = must(setDeliverable(p, f, deliverable, { done, url, note }, { today: ctx.today() }), p);
          const parts = [done !== undefined ? (done ? 'done' : 'not done') : '', url ? `url ${url}` : url === null || url === '' ? 'url cleared' : '', note !== undefined ? 'note' : ''].filter(Boolean);
          return { production: res.production, log: `Deliverable ${deliverable}: ${parts.join(', ')}.` };
        },
        { expectedHashes: { [productionPath(project, production)]: expected_hash } },
      );
      const d = r.production.deliverables?.[deliverable] ?? {};
      return { text: `Deliverable ${deliverable} of ${production}: ${d.done ? 'done' : 'open'}${d.url ? `, ${d.url}` : ''}${d.note ? `, note: ${d.note}` : ''}.`, data: { project, id: production, deliverable, progress: d, hash: r.hash } };
    },
  },
  {
    name: 'studio_asset_attach',
    title: 'Attach an asset link',
    description: 'Records a link to a heavy file that is NOT stored in the repo (a render, a voice recording, raw footage, a source archive): kind, label, uri (https URL or a path on the user\'s machine), optional size and note. Use this for video, audio and other large media; never copy those files into the content folder. Give `id` to update an existing link: fields you leave out keep their value, "" or null clears size and note (and resets kind and label). Logged.',
    inputSchema: objectSchema(
      {
        project: projectArg,
        production: productionArg,
        uri: { type: 'string', minLength: 1, maxLength: 2048, description: 'https URL, or a path / locator the user understands. Not a data: URL.' },
        kind: { type: ['string', 'null'], maxLength: 60, description: 'Free text: "render", "voiceover", "footage", "source"...' },
        label: { type: ['string', 'null'], maxLength: 200 },
        size: { type: ['string', 'null'], maxLength: 40, description: 'Human-readable, e.g. "1.2 GB".' },
        note: { type: ['string', 'null'], maxLength: 2000 },
        id: nameArg('Asset id', 'Give it to replace an existing link; omit to add one.'),
        expected_hash: expectedHashArg,
      },
      ['project', 'production', 'uri'],
    ),
    annotations: WRITE,
    async handler({ project, production, expected_hash, ...input }, ctx) {
      await ctx.requireProject(project);
      await loadStudio(ctx, project);
      let asset = /** @type {any} */ (null);
      const r = await changeProduction(
        ctx,
        project,
        production,
        (p) => {
          const res = must(attachAsset(p, input, { today: ctx.today() }), p);
          const before = new Set((p.assets ?? []).map((a) => a.id));
          asset = res.production.assets?.find((a) => (input.id ? a.id === input.id : !before.has(a.id)));
          return { production: res.production, log: `${input.id && before.has(input.id) ? 'Replaced' : 'Attached'} asset link ${asset?.id} (${asset?.kind}): ${asset?.label}.` };
        },
        { expectedHashes: { [productionPath(project, production)]: expected_hash } },
      );
      return { text: `Attached ${asset.id} [${asset.kind}] ${asset.label}: ${asset.uri} to ${production}.`, data: { project, id: production, asset, hash: r.hash } };
    },
  },
  {
    name: 'studio_asset_remove',
    title: 'Remove an asset link',
    description: 'Removes an asset link from a production (only the link; the file it points at is not touched). Only when the user asked for it or the link is wrong. Logged.',
    inputSchema: objectSchema({ project: projectArg, production: productionArg, id: nameArg('Asset id'), expected_hash: expectedHashArg }, ['project', 'production', 'id']),
    annotations: { ...DESTRUCTIVE, idempotentHint: true },
    async handler({ project, production, id, expected_hash }, ctx) {
      await ctx.requireProject(project);
      await loadStudio(ctx, project);
      const r = await changeProduction(
        ctx,
        project,
        production,
        (p) => {
          const a = p.assets?.find((x) => x.id === id);
          if (!a) throw new ToolError(`Production ${production} has no asset link "${id}". Links: ${(p.assets ?? []).map((x) => x.id).join(', ') || '(none)'}.`, 'not_found');
          return { production: removeAsset(p, id, { today: ctx.today() }), log: `Removed asset link ${id} (${a.label}).` };
        },
        { expectedHashes: { [productionPath(project, production)]: expected_hash } },
      );
      return { text: `Removed asset link ${id} from ${production}.`, data: { project, id: production, removed: id, hash: r.hash } };
    },
  },
  {
    name: 'studio_log_add',
    title: 'Add a production log entry',
    description: 'Adds a short entry to a production\'s log (newest last, the last 200 are kept): decisions, what the user said, what was handed over. Other Studio tools log their own changes, so use this for things they do not cover.',
    inputSchema: objectSchema({ project: projectArg, production: productionArg, text: { type: 'string', minLength: 1, maxLength: 2000 } }, ['project', 'production', 'text']),
    annotations: WRITE,
    async handler({ project, production, text }, ctx) {
      await ctx.requireProject(project);
      await loadStudio(ctx, project);
      if (!text.trim()) throw new ToolError('A log entry needs text.', 'invalid_argument');
      const r = await changeProduction(ctx, project, production, () => ({ log: text.trim() }));
      return { text: `Logged in ${production}: ${text.trim()}`, data: { project, id: production, entry: r.production.log?.at(-1), hash: r.hash } };
    },
  },
];
