// Data types of Studio (the per-project content-production system), shared by the app (src/) and the local server
// (server/). The runtime twin `types.mjs` is empty: these declarations exist only for TypeScript and JSDoc consumers.
//
// Every object keeps keys it does not know about on load -> save; the parsers return them as extra properties. They
// are not part of these interfaces on purpose, so a typo in app code is still a type error.

/** Language of starter text (the app is bilingual). */
export type StudioLang = 'en' | 'tr';

// ---- studio.json ------------------------------------------------------------------------------------------------

export interface StudioConfig {
  schema: 1;
  /** Starter kit the studio was created from (informational). */
  kit?: string;
  /** Context doc names always read first, in this order; later entries win on conflict. */
  pinned?: string[];
  /** Kinds of production, each with its own pipeline. Should hold at least one (see validateStudioConfig). */
  formats: StudioFormat[];
  /**
   * Whether AI agents (MCP) may edit instructions.md, the pinned context docs and the pinned list. Missing or any
   * other value = 'locked' (see isGuidanceLocked). Only a person changes it, in Studio > Setup.
   */
  agentGuidance?: AgentGuidance;
}

/** 'locked' (default): agents cannot change the standing guidance; 'open': they can. */
export type AgentGuidance = 'locked' | 'open';

export interface StudioFormat {
  id: string;
  name: string;
  description?: string;
  /** Ordered pipeline; should hold at least one stage. */
  stages: StudioStage[];
  /** Text files a production of this format starts with. */
  artifacts?: ArtifactSpec[];
  deliverables?: DeliverableSpec[];
}

export interface StudioStage {
  id: string;
  name: string;
  description?: string;
  /** true = a human must approve this stage before any later stage can start. */
  gate?: boolean;
  /** Name of a doc in playbooks/. */
  playbook?: string;
  /** Check texts; a production stores the texts of its ticked items (StageProgress.checks). */
  checklist?: string[];
}

export interface ArtifactSpec {
  /** File name inside the production folder, e.g. "script.md"; must pass the text-file rules. */
  file: string;
  title: string;
  /** Name of a doc in templates/. */
  template?: string;
  /** Id of the stage the artefact belongs to. */
  stage?: string;
}

export interface DeliverableSpec {
  id: string;
  name: string;
  /** Free text, e.g. "16:9". */
  spec?: string;
}

// ---- productions/<id>/production.json -----------------------------------------------------------------------------

export type StageState = 'todo' | 'doing' | 'review' | 'approved' | 'done' | 'skipped';
export type ProductionStatus = 'active' | 'paused' | 'done' | 'archived';
/** Who performs an operation: a person in the app, or an AI agent (MCP). */
export type Actor = 'user' | 'agent';

export interface StageProgress {
  state: StageState;
  /**
   * Texts of the ticked checklist items (unique; ticked items in checklist order first). A tick whose text is no
   * longer in the checklist stays in the file but is ignored by progress and nextAction (see checkedIndexes).
   */
  checks?: string[];
  note?: string;
  /** ISO time of the approval (gated stages). */
  approvedAt?: string;
}

export interface DeliverableProgress {
  done?: boolean;
  url?: string;
  note?: string;
}

export interface ProductionLink {
  label: string;
  url: string;
}

export interface Production {
  schema: 1;
  title: string;
  /** StudioFormat.id; an unknown id is still shown, with no stages. */
  format: string;
  status: ProductionStatus;
  /**
   * Id of the current stage (the board column). Follows the stage pointer rule in stages.mjs: it moves on when the
   * current stage is passed, back when an earlier stage is reopened, and rests on the last stage when all are passed.
   */
  stage: string;
  /** YYYY-MM-DD ('' when the file had no valid date). */
  created: string;
  updated?: string;
  /** Target publish date, YYYY-MM-DD. */
  due?: string;
  published?: string;
  /** One or two lines: topic, angle. */
  summary?: string;
  /** Id of a visual set. */
  visual?: string;
  /** Ids of character sets. */
  characters?: string[];
  stages?: Record<string, StageProgress>;
  deliverables?: Record<string, DeliverableProgress>;
  assets?: AssetRef[];
  links?: ProductionLink[];
  /** Newest last, at most LOG_LIMIT entries. */
  log?: LogEntry[];
}

/** A pointer to a file that is NOT in the repo (renders, audio, footage...). */
export interface AssetRef {
  id: string;
  /** Free text: "render", "voiceover", "footage", "source"... */
  kind: string;
  label: string;
  /** https URL, a local path or any locator the user understands. */
  uri: string;
  size?: string;
  note?: string;
}

export interface LogEntry {
  /** ISO time. */
  at: string;
  by: Actor;
  text: string;
}

// ---- lessons.json -------------------------------------------------------------------------------------------------

export type LessonStatus = 'proposed' | 'active' | 'retired';

export interface LessonsFile {
  schema: 1;
  lessons: Lesson[];
}

export interface Lesson {
  /** "l-<n>", unique within the file. */
  id: string;
  /** The rule, one or two sentences. */
  text: string;
  /** Free text grouping: "script", "visual", "packaging"... */
  area?: string;
  /** Agents may only create 'proposed'; a human activates and retires. */
  status: LessonStatus;
  /** YYYY-MM-DD ('' when the file had no valid date). */
  date: string;
  /** Production id it came from. */
  source?: string;
  /** Id of the lesson this one replaces; accepting it retires that one. */
  supersedes?: string;
}

// ---- characters/<id>/character.json, visuals/<id>/visual.json -----------------------------------------------------

export interface SetImage {
  /** File name in the same folder as the set's JSON. */
  file: string;
  label?: string;
  note?: string;
}

export interface CharacterSet {
  schema: 1;
  name: string;
  description?: string;
  images?: SetImage[];
  external?: AssetRef[];
}

export interface PaletteColor {
  name: string;
  /** Any CSS colour. */
  value: string;
}

export interface FontRole {
  role: string;
  family: string;
}

export interface VisualSet {
  schema: 1;
  name: string;
  description?: string;
  palette?: PaletteColor[];
  fonts?: FontRole[];
  images?: SetImage[];
}

// ---- Paths --------------------------------------------------------------------------------------------------------

/** Kinds of Markdown doc a studio holds. `instructions` is the single file instructions.md. */
export type DocKind = 'instructions' | 'context' | 'playbook' | 'template';

/** What a content-relative path inside a studio folder is. */
export type StudioPathKind =
  | 'config' // studio.json
  | 'instructions' // instructions.md
  | 'lessons' // lessons.json
  | 'context' // context/<name>.md
  | 'playbook' // playbooks/<name>.md
  | 'template' // templates/<name>.md
  | 'character' // characters/<id>/<file...>
  | 'visual' // visuals/<id>/<file...>
  | 'production' // productions/<id>/<file...>
  | 'asset' // assets/<file>: images pasted into library docs (`file` is the file name)
  | 'other'; // anything else inside the studio folder

export interface StudioPathInfo {
  /** Project slug. */
  slug: string;
  kind: StudioPathKind;
  /** Path relative to the studio folder, e.g. "context/profile.md". */
  rel: string;
  /** Doc name for context / playbook / template. */
  name?: string;
  /** Set or production id for character / visual / production. */
  id?: string;
  /** Path inside the set or production folder, e.g. "production.json", "script.md", "assets/frame.png"; for
   *  `asset`, the file name inside the studio assets folder. */
  file?: string;
  /** true for the JSON files that have typed operations (studio.json, lessons.json, character.json, visual.json,
   *  production.json in their own places); generic file writers must refuse them. */
  typed: boolean;
}

// ---- Limits -------------------------------------------------------------------------------------------------------

export type StudioFileType = 'text' | 'image';

export type StudioFileCheck =
  | { ok: true; type: StudioFileType; ext: string; maxBytes: number }
  | { ok: false; reason: 'type'; ext: string }
  | { ok: false; reason: 'size'; type: StudioFileType; ext: string; maxBytes: number; size: number };

export type BudgetLevel = 'ok' | 'warn' | 'over';

export interface StudioUsage {
  /** Total bytes of the files given. */
  bytes: number;
  files: number;
  budget: number;
  /** bytes / budget. */
  ratio: number;
  level: BudgetLevel;
}

// ---- Operation results --------------------------------------------------------------------------------------------

export type RefusalCode =
  | 'unknown_format'
  | 'unknown_stage'
  | 'invalid_state'
  | 'gate_pending' // an earlier gated stage is not approved (or skipped by a human)
  | 'agent_cannot_approve'
  | 'agent_cannot_skip_gate'
  | 'agent_cannot_reopen_approved' // an agent tried to move a stage out of approved (or a gated stage out of skipped)
  | 'gate_needs_approval' // 'done' was asked for a gated stage; gated stages end with 'approved'
  | 'not_gated' // 'approved' was asked for a stage without a gate
  | 'invalid_check'
  | 'unknown_deliverable'
  | 'invalid_asset'
  | 'invalid_field'
  | 'invalid_id'
  | 'invalid_lesson'
  | 'unknown_lesson'
  | 'invalid_log';

export interface Refusal {
  ok: false;
  code: RefusalCode;
  /** English, actionable; the UI translates by code. */
  message: string;
}

/** A studio.json change that would weaken a gate (see weakensGates). */
export interface GateProblem {
  code: 'gated_format_removed' | 'gated_stage_removed' | 'stage_removed' | 'gate_removed' | 'gate_moved';
  /** Format id. */
  format: string;
  /** Stage id (absent for gated_format_removed). */
  stage?: string;
  /** English; names the stage and says a person changes gates in Studio > Setup. */
  message: string;
}

export type ProductionResult = { ok: true; production: Production } | Refusal;
export type LessonResult = { ok: true; file: LessonsFile; lesson: Lesson } | Refusal;
export type ScaffoldResult = { ok: true; production: Production; files: Record<string, string> } | Refusal;

export interface ConfigProblem {
  code:
    | 'no_formats'
    | 'no_stages'
    | 'invalid_id'
    | 'duplicate_id'
    | 'empty_name'
    | 'invalid_artifact_file'
    | 'unknown_artifact_stage'
    | 'invalid_doc_name';
  /** English description. */
  message: string;
  /** Where, e.g. "formats[0].stages[2].id". */
  path: string;
}

// ---- Operation inputs ---------------------------------------------------------------------------------------------

/** Options of operations that may bump `updated`. */
export interface TouchOptions {
  /** YYYY-MM-DD; when given, `updated` is set to it. */
  today?: string;
}

/** Options of operations that act for someone at a moment. */
export interface ActOptions {
  by: Actor;
  /** ISO time (approval and log timestamps). */
  now: string;
  /** YYYY-MM-DD for `updated`; default: the date part of `now`. */
  today?: string;
}

export interface StageUpdateOptions extends ActOptions {
  /** New stage note; '' clears it, undefined leaves it. */
  note?: string;
}

export interface NewProductionInput {
  title: string;
  format: StudioFormat;
  /** YYYY-MM-DD: `created` and `updated`. */
  today: string;
  summary?: string;
  due?: string;
  visual?: string;
  characters?: string[];
}

export interface ScaffoldInput {
  config: StudioConfig;
  formatId: string;
  title: string;
  /** Production id (folder name); must follow the slug rule. */
  id: string;
  today: string;
  /** Template name -> template text, for the templates the format's artefacts use (missing ones give a stub). */
  templates: Record<string, string>;
  summary?: string;
  due?: string;
}

/** Options of updateProductionFields. */
export interface FieldsOptions extends TouchOptions {
  /**
   * The production's format. When given, status "done" is refused (gate_pending) while a gated stage of it is not
   * approved or skipped, for anyone.
   */
  format?: StudioFormat | undefined;
}

/** Fields of a production that can be edited directly. null or '' clears an optional field; undefined leaves it. */
export interface ProductionFieldsPatch {
  title?: string;
  summary?: string | null;
  status?: ProductionStatus;
  due?: string | null;
  published?: string | null;
  visual?: string | null;
  characters?: string[] | null;
  links?: ProductionLink[] | null;
}

/** null or '' clears a field; undefined leaves it. */
export interface DeliverablePatch {
  done?: boolean;
  url?: string | null;
  note?: string | null;
}

/** An asset to attach; without `id` a new one ("a-<n>") is made, with a known `id` that entry is replaced. */
/**
 * Input of attachAsset / attachCharacterAsset. Updating an existing id: a field left out (undefined) keeps the
 * stored value; null or "" clears `size` / `note` and resets `kind` ("other") / `label` (the uri).
 */
export interface AssetInput {
  id?: string;
  kind?: string | null;
  label?: string | null;
  uri: string;
  size?: string | null;
  note?: string | null;
}

export interface LogInput {
  by: Actor;
  text: string;
  /** ISO time. */
  now: string;
  /** YYYY-MM-DD for `updated` (pass the LOCAL date); default: the date part of `now`. */
  today?: string;
}

export interface LessonInput {
  text: string;
  area?: string;
  source?: string;
  supersedes?: string;
  /** YYYY-MM-DD. */
  today: string;
}

/** null or '' clears an optional field; undefined leaves it. Status changes go through accept / retire. */
export interface LessonPatch {
  text?: string;
  area?: string | null;
  source?: string | null;
  supersedes?: string | null;
}

/** Values for `{{name}}` placeholders; the starter templates use title, date, format and slug. */
export type TemplateVars = Record<string, string | undefined>;

// ---- Derived views ------------------------------------------------------------------------------------------------

export interface StageRef {
  id: string;
  name: string;
}

export type NextActionKind =
  | 'start' // the stage is todo: start working on it
  | 'continue' // the stage is in progress
  | 'await_approval' // the stage is in review: a human must approve it (gated) or give feedback
  | 'advance' // the stage is finished but still current (a pointer written by hand): move on to `next`
  | 'finish' // every stage is finished but the production is still active (e.g. resumed): mark it done
  | 'done' // the production is done or archived
  | 'paused' // the production is paused
  | 'no_stages'; // unknown format or a format without stages

export interface NextAction {
  kind: NextActionKind;
  /** The stage the action is about (absent for no_stages). */
  stage?: StageRef;
  state?: StageState;
  /** The stage has a gate. */
  gate: boolean;
  /** Nothing can move until a human acts (approval or feedback). */
  waitingForHuman: boolean;
  /** true when `stage` is an earlier gated stage that blocks the current one. */
  blockedByGate: boolean;
  /** The stage after `stage` (advance), if any. */
  next?: StageRef;
  /** Checklist items of `stage` not ticked yet; empty when `stage` is passed (done, approved, skipped). */
  uncheckedChecks: { index: number; text: string }[];
  /** Name of the playbook to follow for `stage`, if any. */
  playbook?: string;
}

export interface ProductionProgress {
  /** Stages in the format. */
  total: number;
  /** Stages done, approved or skipped. */
  passed: number;
  /** passed / total (0 when there are no stages). */
  ratio: number;
  checks: { done: number; total: number };
}

export interface ArtifactIndexEntry extends ArtifactSpec {
  exists: boolean;
}

export interface StarterKitInfo {
  id: string;
  name: string;
  description: string;
}

export interface StarterKit {
  /** Studio-relative path -> text, e.g. "studio.json", "context/profile.md". */
  files: Record<string, string>;
}
