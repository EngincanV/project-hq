// weakensGates: what an agent may and may not change about gates in studio.json (D1).
import { weakensGates, type StudioConfig, type StudioFormat, type StudioStage } from './index.mjs';

const stage = (id: string, gate = false): StudioStage => ({ id, name: id.toUpperCase(), ...(gate ? { gate: true } : {}) });
const long: StudioFormat = { id: 'long', name: 'Long', stages: [stage('idea'), stage('draft'), stage('review', true), stage('publish')] };
const short: StudioFormat = { id: 'short', name: 'Short', stages: [stage('idea'), stage('publish')] };
const old: StudioConfig = { schema: 1, formats: [long, short] };

const withLong = (stages: StudioStage[], extra: Partial<StudioFormat> = {}): StudioConfig => ({
  ...old,
  formats: [{ ...long, ...extra, stages }, short],
});
const codes = (next: StudioConfig) => weakensGates(old, next).map((p) => p.code);

describe('weakensGates', () => {
  it('allows no change, new stages, new gates, new formats and edits of formats without gates', () => {
    expect(weakensGates(old, old)).toEqual([]);
    expect(codes(withLong([stage('idea'), stage('outline'), stage('draft'), stage('review', true), stage('publish'), stage('promote', true)]))).toEqual([]);
    expect(codes(withLong([stage('idea', true), stage('draft'), stage('review', true), stage('publish')]))).toEqual([]);
    expect(codes({ ...old, formats: [long, { ...short, stages: [stage('publish')] }, { id: 'new', name: 'New', stages: [stage('x')] }] })).toEqual([]);
    // removing a format without gates is not a gate problem (in-use checks are separate)
    expect(codes({ ...old, formats: [long] })).toEqual([]);
    // renaming a gated stage (same id) and editing its checklist are fine
    expect(codes(withLong([stage('idea'), stage('draft'), { ...stage('review', true), name: 'Check', checklist: ['x'] }, stage('publish')]))).toEqual([]);
  });

  it('refuses turning a gate off', () => {
    const problems = weakensGates(old, withLong([stage('idea'), stage('draft'), stage('review'), stage('publish')]));
    expect(problems).toEqual([expect.objectContaining({ code: 'gate_removed', format: 'long', stage: 'review' })]);
    expect(problems[0].message).toContain('"REVIEW"');
    expect(problems[0].message).toContain('Studio > Setup');
  });

  it('refuses moving the gated stage later, or a stage from behind the gate in front of it', () => {
    expect(codes(withLong([stage('idea'), stage('draft'), stage('publish'), stage('review', true)]))).toEqual(['gate_moved']);
    expect(codes(withLong([stage('idea'), stage('publish'), stage('draft'), stage('review', true)]))).toEqual(['gate_moved']);
    // reordering stages on the same side of the gate is fine
    expect(codes(withLong([stage('draft'), stage('idea'), stage('review', true), stage('publish')]))).toEqual([]);
  });

  it('refuses removing the gated stage, or removing and re-adding it under another id', () => {
    expect(codes(withLong([stage('idea'), stage('draft'), stage('publish')]))).toEqual(['gated_stage_removed']);
    expect(codes(withLong([stage('idea'), stage('draft'), stage('review-2'), stage('publish')]))).toEqual(['gated_stage_removed']);
    // removed and re-added with the same id but without the gate
    expect(codes(withLong([stage('idea'), stage('draft'), stage('publish'), stage('review')]))).toEqual(['gate_removed', 'gate_moved']);
  });

  it('refuses removing any existing stage of a format with a gate', () => {
    expect(codes(withLong([stage('idea'), stage('review', true), stage('publish')]))).toEqual(['stage_removed']);
    expect(codes(withLong([stage('idea'), stage('draft'), stage('review', true)]))).toEqual(['stage_removed']);
  });

  it('refuses removing or renaming a gated format, and swapping format ids', () => {
    expect(codes({ ...old, formats: [short] })).toEqual(['gated_format_removed']);
    expect(codes({ ...old, formats: [{ ...long, id: 'long-2' }, short] })).toEqual(['gated_format_removed']);
    // swap: productions of "long" would get the pipeline without the gate
    const swapped = { ...old, formats: [{ ...short, id: 'long' }, { ...long, id: 'short' }] };
    expect(codes(swapped)).toContain('gated_stage_removed');
    expect(codes(swapped)).toContain('stage_removed');
  });
});
