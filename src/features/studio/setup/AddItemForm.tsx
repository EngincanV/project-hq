// A one-field "name + Add" form used to add formats, stages, starter files and deliverables. The new item's id is
// derived from the typed name by the caller.
import { useState, type FormEvent } from 'react';
import { Plus } from 'lucide-react';
import { Button, Input } from '../../../ui';
import styles from './Setup.module.css';

interface AddItemFormProps {
  label: string;
  buttonLabel: string;
  placeholder?: string;
  /** Adds the item; returns an error message to show instead. */
  onAdd: (name: string) => string | undefined;
}

export function AddItemForm({ label, buttonLabel, placeholder, onAdd }: AddItemFormProps) {
  const [value, setValue] = useState('');
  const [error, setError] = useState('');

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!value.trim()) return;
    const problem = onAdd(value.trim());
    if (problem) setError(problem);
    else setValue('');
  };

  return (
    <form className={styles.addForm} onSubmit={submit} noValidate>
      <Input
        label={label}
        hideLabel
        value={value}
        placeholder={placeholder ?? label}
        autoComplete="off"
        error={error || undefined}
        onChange={(e) => {
          setValue(e.target.value);
          setError('');
        }}
      />
      <Button type="submit" size="sm" variant="secondary" icon={<Plus size={14} />} disabled={!value.trim()}>
        {buttonLabel}
      </Button>
    </form>
  );
}
