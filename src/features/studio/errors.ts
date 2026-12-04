// Turns the errors of Studio writes into one translated, actionable sentence for a toast.
import type { StudioMessages } from './messages';
import { AlreadyExistsError, ChangedElsewhereError, UnreadableFileError } from './queue';

export function errorText(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

/** The last segment of a content path ("projects/a/studio/studio.json" -> "studio.json"). */
function fileOf(path: string): string {
  return path.slice(path.lastIndexOf('/') + 1);
}

/** An edit refused with a sentence that is already translated (shown as it is). */
export class EditRefusedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'EditRefusedError';
  }
}

/** The toast text for a failed Studio write. */
export function studioErrorText(err: unknown, t: StudioMessages): string {
  if (err instanceof EditRefusedError) return err.message;
  if (err instanceof ChangedElsewhereError) return t.changedElsewhere(fileOf(err.path));
  if (err instanceof AlreadyExistsError) return t.alreadyExists(fileOf(err.path));
  if (err instanceof UnreadableFileError) return t.unreadableFile(fileOf(err.path));
  return t.saveFailed(errorText(err));
}
