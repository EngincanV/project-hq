import {
  acceptLesson,
  activeLessons,
  emptyLessons,
  mergeLessonsText,
  nextLessonId,
  parseLessons,
  proposeLesson,
  removeLesson,
  retireLesson,
  serializeLessons,
  updateLesson,
  type LessonResult,
  type LessonsFile,
} from './index.mjs';

const json = (value: unknown) => JSON.stringify(value, null, 2) + '\n';

function ok(result: LessonResult) {
  if (!result.ok) throw new Error(`${result.code}: ${result.message}`);
  return result;
}

const sample: LessonsFile = {
  schema: 1,
  lessons: [
    { id: 'l-1', text: 'Open with the result.', area: 'script', status: 'active', date: '2026-01-01', source: 'ep-1' },
    { id: 'l-2', text: 'One idea per scene.', area: 'Visual', status: 'proposed', date: '2026-01-02' },
    { id: 'l-7', text: 'Old rule.', status: 'retired', date: '2026-01-03' },
  ],
};

describe('lessons parsing', () => {
  it('round-trips and keeps unknown keys', () => {
    const raw = { ...sample, owner: 'x', lessons: sample.lessons.map((l, i) => ({ ...l, quote: `q${i}` })) };
    const parsed = parseLessons(json(raw))!;
    expect(parsed).toEqual(raw);
    expect(serializeLessons(parsed)).toBe(json(raw));
    expect(mergeLessonsText(json(raw), parsed)).toBe(json(raw));
    expect(serializeLessons(emptyLessons())).toBe('{\n  "schema": 1,\n  "lessons": []\n}\n');
  });

  it('drops invalid lessons and coerces fields', () => {
    expect(parseLessons('[]')).toBeNull();
    expect(parseLessons(json({ lessons: 'x' }))).toEqual({ schema: 1, lessons: [] });
    const parsed = parseLessons(
      json({
        lessons: [
          { id: 'l-1', text: 'a', status: 'approved', date: 'yesterday', area: 4 },
          { id: 'l-1', text: 'duplicate id' },
          { id: 'l-2' },
          { text: 'no id' },
          7,
        ],
      }),
    );
    expect(parsed).toEqual({ schema: 1, lessons: [{ id: 'l-1', text: 'a', status: 'proposed', date: '' }] });
  });

  it('keeps hand-written lessons when a save does not touch the list', () => {
    const disk = json({ schema: 1, lessons: [...sample.lessons, { note: 'draft without id' }] });
    const parsed = parseLessons(disk)!;
    expect(JSON.parse(mergeLessonsText(disk, parsed)).lessons).toHaveLength(4);
    expect(JSON.parse(mergeLessonsText(disk, removeLesson(parsed, 'l-7'))).lessons).toHaveLength(2);
  });
});

describe('lesson operations', () => {
  it('numbers new lessons after the highest id', () => {
    expect(nextLessonId(emptyLessons())).toBe('l-1');
    expect(nextLessonId(sample)).toBe('l-8');
  });

  it('proposes lessons, always as proposed', () => {
    const { file, lesson } = ok(proposeLesson(sample, { text: ' Keep intros short. ', area: ' script ', source: 'ep-2', today: '2026-02-01' }));
    expect(lesson).toEqual({ id: 'l-8', text: 'Keep intros short.', status: 'proposed', date: '2026-02-01', area: 'script', source: 'ep-2' });
    expect(file.lessons).toHaveLength(4);
    expect(sample.lessons).toHaveLength(3);
    expect(proposeLesson(sample, { text: ' ', today: '2026-02-01' })).toMatchObject({ ok: false, code: 'invalid_lesson' });
    expect(proposeLesson(sample, { text: 'x', supersedes: 'l-99', today: '2026-02-01' })).toMatchObject({
      ok: false,
      code: 'unknown_lesson',
    });
  });

  it('accepting a lesson that supersedes an active one retires the old one', () => {
    const proposed = ok(proposeLesson(sample, { text: 'Open with the question.', supersedes: 'l-1', today: '2026-02-01' }));
    const accepted = ok(acceptLesson(proposed.file, proposed.lesson.id));
    expect(accepted.lesson.status).toBe('active');
    expect(accepted.file.lessons.find((l) => l.id === 'l-1')!.status).toBe('retired');
    expect(activeLessons(accepted.file).map((l) => l.id)).toEqual(['l-8']);
    // superseding a lesson that is not active leaves it alone
    const again = ok(proposeLesson(sample, { text: 'x', supersedes: 'l-2', today: '2026-02-01' }));
    expect(ok(acceptLesson(again.file, again.lesson.id)).file.lessons.find((l) => l.id === 'l-2')!.status).toBe('proposed');
    expect(acceptLesson(sample, 'l-99')).toMatchObject({ ok: false, code: 'unknown_lesson' });
  });

  it('retires, updates and removes lessons', () => {
    expect(ok(retireLesson(sample, 'l-1')).lesson.status).toBe('retired');
    expect(retireLesson(sample, 'nope')).toMatchObject({ ok: false, code: 'unknown_lesson' });
    const updated = ok(updateLesson(sample, 'l-1', { text: ' New text ', area: null, source: '', supersedes: 'l-7' }));
    expect(updated.lesson).toEqual({ id: 'l-1', text: 'New text', status: 'active', date: '2026-01-01', supersedes: 'l-7' });
    expect(updateLesson(sample, 'l-1', { text: '' })).toMatchObject({ ok: false, code: 'invalid_lesson' });
    expect(updateLesson(sample, 'l-1', { supersedes: 'l-1' })).toMatchObject({ ok: false, code: 'invalid_lesson' });
    expect(updateLesson(sample, 'l-1', { supersedes: 'l-99' })).toMatchObject({ ok: false, code: 'unknown_lesson' });
    expect(removeLesson(sample, 'l-2').lessons.map((l) => l.id)).toEqual(['l-1', 'l-7']);
  });

  it('lists active lessons, optionally by area', () => {
    const file = ok(acceptLesson(sample, 'l-2')).file;
    expect(activeLessons(file).map((l) => l.id)).toEqual(['l-1', 'l-2']);
    expect(activeLessons(file, ' visual ').map((l) => l.id)).toEqual(['l-2']);
    expect(activeLessons(file, 'packaging')).toEqual([]);
    expect(activeLessons(null)).toEqual([]);
  });
});
