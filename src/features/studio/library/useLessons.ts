// lessons.json: one query for the view and writes through the Studio write path (queue.ts: re-read right before
// saving, merged with mergeLessonsText so unknown keys survive, re-applied when the file changed elsewhere). A missing file is an empty list; a file that is not a JSON object is
// an error state and is never overwritten.
import { useCallback } from 'react';
import { useStorageQuery } from '../../../data';
import { useStorage } from '../../../storage';
import { UnreadableFileError, updateFile } from '../queue';
import { emptyLessons, lessonsPath, mergeLessonsText, parseLessons, type LessonResult, type LessonsFile, type Refusal } from '../model';

/** A refused lesson operation (the UI translates `code`). */
export class LessonRefusedError extends Error {
  constructor(readonly refusal: Refusal) {
    super(refusal.message);
    this.name = 'LessonRefusedError';
  }
}

export type LessonOp = (file: LessonsFile) => LessonResult | LessonsFile;

export function useLessons(slug: string) {
  const storage = useStorage();
  const path = lessonsPath(slug);

  const query = useStorageQuery(`studio-lessons:${path}`, async (s) => {
    const text = await s.readText(path);
    if (text === null) return { file: emptyLessons(), unreadable: false };
    const file = parseLessons(text);
    return file ? { file, unreadable: false } : { file: null, unreadable: true };
  });

  /** Applies `op` to the file read fresh from disk and saves the result. */
  const apply = useCallback(
    async (op: LessonOp) => {
      await updateFile(storage, path, (text) => {
        const current = text === null ? emptyLessons() : parseLessons(text);
        if (!current) throw new UnreadableFileError(path);
        const result = op(current);
        let next: LessonsFile;
        if ('ok' in result) {
          if (!result.ok) throw new LessonRefusedError(result);
          next = result.file;
        } else {
          next = result;
        }
        return mergeLessonsText(text, next);
      });
    },
    [storage, path],
  );

  return {
    file: query.data?.file ?? null,
    unreadable: query.data?.unreadable ?? false,
    loading: query.loading,
    error: query.error,
    apply,
  };
}
