// Edits one card. Works on its own snapshot, so the board can re-render (e.g. after a change on disk)
// without losing what is being typed here.
import { useState, type FormEvent } from 'react';
import type { Milestone } from '../../data';
import { useMessages } from '../../i18n';
import { Button, Input, Modal, Select, Textarea } from '../../ui';
import { milestoneIds, splitMilestone } from '../project-shared/milestones';
import { detailsToText, type RoadmapCard } from './model';
import { roadmapMessages } from './messages';
import styles from './Board.module.css';

export interface CardEditorPatch {
  /** Title without the milestone tag. */
  title: string;
  /** Milestone id, or null for none. */
  milestone: string | null;
  detailsText: string;
}

interface CardEditorProps {
  card: RoadmapCard;
  /** The project's milestones (the select is hidden when there are none). */
  milestones: readonly Milestone[];
  onSave: (patch: CardEditorPatch) => void;
  onDelete: () => void;
  onClose: () => void;
}

// Select value for "no milestone"; never a valid milestone id (ids start with a letter or digit).
const NONE = '-';

export function CardEditor({ card, milestones, onSave, onDelete, onClose }: CardEditorProps) {
  const t = useMessages(roadmapMessages);
  const [ids] = useState(() => milestoneIds(milestones));
  const [initial] = useState(() => splitMilestone(card.title, ids));
  const [title, setTitle] = useState(initial.title);
  const [milestone, setMilestone] = useState(initial.milestone ?? NONE);
  const [details, setDetails] = useState(() => detailsToText(card.details));
  const [error, setError] = useState('');
  const [confirming, setConfirming] = useState(false);
  const formId = 'roadmap-card-editor';

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError(t.titleRequired);
      return;
    }
    // A title ending in a milestone tag would be read as that milestone; the select is the only way to set one.
    const trailing = splitMilestone(title.trim(), ids).milestone;
    if (trailing) {
      setError(t.titleEndsWithTag(trailing));
      return;
    }
    onSave({ title: title.trim(), milestone: milestone === NONE ? null : milestone, detailsText: details });
  };

  if (confirming) {
    return (
      <Modal
        open
        onClose={() => setConfirming(false)}
        title={t.deleteCardTitle}
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirming(false)}>
              {t.cancel}
            </Button>
            <Button variant="danger" onClick={onDelete}>
              {t.delete}
            </Button>
          </>
        }
      >
        <p>{t.deleteCardText(initial.title || t.untitled)}</p>
      </Modal>
    );
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={t.editTitle}
      size="lg"
      footer={
        <>
          <Button variant="ghost" className={styles.footerStart} onClick={() => setConfirming(true)}>
            {t.deleteCard}
          </Button>
          <Button variant="ghost" onClick={onClose}>
            {t.cancel}
          </Button>
          <Button variant="primary" type="submit" form={formId}>
            {t.save}
          </Button>
        </>
      }
    >
      <form id={formId} className={styles.editorForm} onSubmit={submit}>
        <Input
          label={t.cardTitle}
          value={title}
          error={error || undefined}
          aria-invalid={error ? true : undefined}
          onChange={(e) => {
            setTitle(e.target.value);
            setError('');
          }}
        />
        {milestones.length > 0 && (
          <Select
            label={t.milestone}
            value={milestone}
            onChange={setMilestone}
            options={[
              { value: NONE, label: t.noMilestone },
              ...milestones.map((m) => ({ value: m.id, label: m.name })),
            ]}
          />
        )}
        <Textarea
          label={t.details}
          hint={t.detailsHint}
          rows={8}
          value={details}
          onChange={(e) => setDetails(e.target.value)}
        />
      </form>
    </Modal>
  );
}
