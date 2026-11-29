import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { setLang } from '../i18n';
import { Combobox, filterOptions, foldText, type ComboboxOption } from './Combobox';
import { Modal } from './Modal';

const OPTIONS: ComboboxOption[] = [
  { id: 'a', label: 'Store art', group: 'Pebble Quest' },
  { id: 'b', label: 'Icons', group: 'Pebble Quest' },
  { id: 'c', label: 'İndirim kuponu', group: 'Ledgerbird' },
  { id: 'd', label: 'Landing page', group: 'Ledgerbird' },
];

function Harness(props: { onPick?: (o: ComboboxOption) => void; onKeyDown?: () => void; onSubmit?: (v: string) => void; inModal?: boolean; onClose?: () => void }) {
  const [value, setValue] = useState('');
  const field = (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        props.onSubmit?.(value);
      }}
    >
      <Combobox
        label="Task"
        value={value}
        onChange={setValue}
        options={OPTIONS}
        onPick={(o) => {
          setValue(o.label);
          props.onPick?.(o);
        }}
        onKeyDown={props.onKeyDown}
      />
    </form>
  );
  return props.inModal ? (
    <Modal open title="Dialog" onClose={props.onClose ?? (() => undefined)}>
      {field}
    </Modal>
  ) : (
    field
  );
}

function setup(props: Parameters<typeof Harness>[0] = {}) {
  setLang('en');
  render(<Harness {...props} />);
  return { user: userEvent.setup(), input: screen.getByRole('combobox', { name: 'Task' }) };
}

describe('Combobox', () => {
  it('is a closed combobox until clicked, then lists every option grouped, with the aria wiring', async () => {
    const { user, input } = setup();
    expect(input).toHaveAttribute('aria-expanded', 'false');
    expect(input).toHaveAttribute('aria-autocomplete', 'list');
    expect(input).not.toHaveAttribute('aria-controls');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();

    await user.click(input);
    const list = screen.getByRole('listbox', { name: 'Task' });
    expect(input).toHaveAttribute('aria-expanded', 'true');
    expect(input).toHaveAttribute('aria-controls', list.id);
    expect(input).not.toHaveAttribute('aria-activedescendant');
    expect(within(list).getAllByRole('option')).toHaveLength(4);
    expect(within(within(list).getByRole('group', { name: 'Pebble Quest' })).getAllByRole('option')).toHaveLength(2);
    expect(within(list).getByRole('group', { name: 'Ledgerbird' })).toBeInTheDocument();
    // Portalled out of the form, so overflow on the parents cannot clip it.
    expect(input.closest('form')?.contains(list)).toBe(false);
  });

  it('moves the active option with the arrow keys (wrapping) and sets aria-activedescendant / aria-selected', async () => {
    const { user, input } = setup();
    input.focus();
    await user.keyboard('{ArrowDown}');
    const options = screen.getAllByRole('option');
    expect(input).toHaveAttribute('aria-activedescendant', options[0].id);
    expect(options[0]).toHaveAttribute('aria-selected', 'true');
    expect(options[1]).toHaveAttribute('aria-selected', 'false');
    await user.keyboard('{ArrowDown}{ArrowDown}');
    expect(input).toHaveAttribute('aria-activedescendant', options[2].id);
    await user.keyboard('{ArrowUp}{ArrowUp}{ArrowUp}');
    expect(input).toHaveAttribute('aria-activedescendant', options[3].id);
    await user.keyboard('{ArrowDown}');
    expect(input).toHaveAttribute('aria-activedescendant', options[0].id);
  });

  it('filters by case-insensitive substring, Turkish dotted / dotless i included', async () => {
    const { user, input } = setup();
    await user.type(input, 'ART');
    expect(screen.getAllByRole('option').map((o) => o.textContent)).toEqual(['Store art']);
    await user.clear(input);
    await user.type(input, 'indirim');
    expect(screen.getAllByRole('option').map((o) => o.textContent)).toEqual(['İndirim kuponu']);
    await user.clear(input);
    await user.type(input, 'nothing like it');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    expect(input).toHaveAttribute('aria-expanded', 'false');
  });

  it('Enter picks the active option; without one Enter submits the typed text', async () => {
    const onPick = vi.fn();
    const onSubmit = vi.fn();
    const { user, input } = setup({ onPick, onSubmit });
    await user.type(input, 'land{ArrowDown}{Enter}');
    expect(onPick).toHaveBeenCalledWith(expect.objectContaining({ id: 'd' }));
    expect(onSubmit).not.toHaveBeenCalled();
    expect(input).toHaveValue('Landing page');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();

    await user.clear(input);
    await user.type(input, 'free text{Enter}');
    expect(onSubmit).toHaveBeenCalledWith('free text');
    expect(onPick).toHaveBeenCalledTimes(1);
  });

  it('picks with a click and keeps focus on the input', async () => {
    const onPick = vi.fn();
    const { user, input } = setup({ onPick });
    await user.click(input);
    await user.click(screen.getByRole('option', { name: 'Icons' }));
    expect(onPick).toHaveBeenCalledWith(expect.objectContaining({ id: 'b' }));
    expect(input).toHaveFocus();
    expect(input).toHaveAttribute('aria-expanded', 'false');
  });

  it('Escape closes the list first and only then reaches onKeyDown', async () => {
    const onKeyDown = vi.fn();
    const { user, input } = setup({ onKeyDown });
    await user.click(input);
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    expect(onKeyDown).not.toHaveBeenCalled();
    await user.keyboard('{Escape}');
    expect(onKeyDown).toHaveBeenCalledTimes(1);
  });

  it('inside a modal, Escape closes the list without closing the dialog', async () => {
    const onClose = vi.fn();
    setLang('en');
    render(<Harness inModal onClose={onClose} />);
    const user = userEvent.setup();
    const input = screen.getByRole('combobox', { name: 'Task' });
    await user.click(input);
    expect(screen.getByRole('listbox')).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
    await user.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('closes when the input loses focus', async () => {
    const { user, input } = setup();
    await user.click(input);
    expect(screen.getByRole('listbox')).toBeInTheDocument();
    await user.tab();
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  });
});

describe('filterOptions / foldText', () => {
  it('folds case with the locale and treats İ/ı/I/i alike', () => {
    expect(foldText('İSTANBUL', 'tr')).toBe('istanbul');
    expect(foldText('İstanbul', 'en')).toBe('istanbul');
    expect(foldText('IDE', 'tr')).toBe('ide');
    expect(foldText('ılık', 'en')).toBe('ilik');
    const opts = [{ label: 'Işık ayarı' }, { label: 'İkon' }, { label: 'Other' }];
    expect(filterOptions(opts, 'işik', 'tr').map((o) => o.label)).toEqual(['Işık ayarı']);
    expect(filterOptions(opts, 'IKON', 'en').map((o) => o.label)).toEqual(['İkon']);
    expect(filterOptions(opts, '  ', 'en')).toHaveLength(3);
  });
});
