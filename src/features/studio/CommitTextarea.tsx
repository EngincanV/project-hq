// A multi-line field that saves itself on blur (no save button), like CommitInput for single lines. Keeps its own
// draft while focused, so typing (including empty lines) is never reformatted under the cursor.
import { useEffect, useState } from 'react';
import { Textarea, type TextareaProps } from '../../ui';

export interface CommitTextareaProps extends Omit<TextareaProps, 'value' | 'onChange'> {
  /** The saved value; the field resets to it whenever it changes outside. */
  value: string;
  /** Called on blur when the text changed. */
  onCommit: (value: string) => void | Promise<unknown>;
}

export function CommitTextarea({ value, onCommit, onBlur, onKeyDown, ...rest }: CommitTextareaProps) {
  const [draft, setDraft] = useState(value);

  useEffect(() => {
    setDraft(value);
  }, [value]);

  return (
    <Textarea
      {...rest}
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={(e) => {
        if (draft !== value) void onCommit(draft);
        onBlur?.(e);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && draft !== value) {
          e.stopPropagation();
          setDraft(value);
        }
        onKeyDown?.(e);
      }}
    />
  );
}
