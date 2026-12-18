import { Kbd } from '@nimbus/ui';
import { CornerDownLeft, Search } from 'lucide-react';
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';

export interface PaletteCommand {
  id: string;
  label: string;
  group: 'Go to' | 'Actions';
  icon: ReactNode;
  /** Extra words that should find this command (what's on the page, not just its name). */
  keywords?: string;
  hint?: string;
  run(): void;
}

const GROUPS: PaletteCommand['group'][] = ['Go to', 'Actions'];

const matches = (c: PaletteCommand, query: string) => {
  const hay = `${c.label} ${c.keywords ?? ''}`.toLowerCase();
  return query
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .every((word) => hay.includes(word));
};

/**
 * Cmd/Ctrl+K: jump to any section or run a shell action without leaving the keyboard. A modal <dialog>, so focus
 * is trapped and Esc closes it; the input is a combobox that drives a listbox with aria-activedescendant.
 */
export function CommandPalette({ open, onClose, commands }: { open: boolean; onClose(): void; commands: PaletteCommand[] }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const id = useId();

  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (open && !d.open) {
      setQuery('');
      setActive(0);
      d.showModal();
      input.current?.focus();
    } else if (!open && d.open) d.close();
  }, [open]);

  const results = useMemo(() => {
    const found = commands.filter((c) => matches(c, query));
    return GROUPS.flatMap((g) => found.filter((c) => c.group === g));
  }, [commands, query]);
  const current = results[Math.min(active, results.length - 1)];

  const run = (c: PaletteCommand | undefined) => {
    if (!c) return;
    onClose();
    // After the dialog has closed and handed focus back, so the command can move focus itself.
    requestAnimationFrame(() => c.run());
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!results.length) return;
      const delta = e.key === 'ArrowDown' ? 1 : -1;
      setActive((i) => (Math.min(i, results.length - 1) + delta + results.length) % results.length);
    } else if (e.key === 'Home' && e.ctrlKey) {
      setActive(0);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      run(current);
    }
  };

  useEffect(() => {
    if (!current) return;
    document.getElementById(`${id}-${current.id}`)?.scrollIntoView({ block: 'nearest' });
  }, [current, id]);

  return (
    <dialog
      ref={dialog}
      className="palette"
      aria-label="Command palette"
      onClose={onClose}
      onClick={(e) => {
        if (e.target === dialog.current) onClose();
      }}
    >
      <div className="palette__panel">
        <div className="palette__search">
          <Search size={16} strokeWidth={1.75} aria-hidden />
          <input
            ref={input}
            role="combobox"
            aria-expanded="true"
            aria-controls={`${id}-list`}
            aria-activedescendant={current ? `${id}-${current.id}` : undefined}
            aria-autocomplete="list"
            aria-label="Search sections and actions"
            placeholder="Jump to a section or run an action…"
            autoComplete="off"
            spellCheck={false}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActive(0);
            }}
            onKeyDown={onKeyDown}
          />
          <Kbd>Esc</Kbd>
        </div>
        <div id={`${id}-list`} role="listbox" aria-label="Sections and actions" className="palette__list">
          {GROUPS.map((g) => {
            const items = results.filter((c) => c.group === g);
            if (!items.length) return null;
            return (
              <div key={g} role="group" aria-labelledby={`${id}-${g}`} className="palette__group">
                <div id={`${id}-${g}`} className="palette__heading" role="presentation">
                  {g}
                </div>
                {items.map((c) => (
                  <div
                    key={c.id}
                    id={`${id}-${c.id}`}
                    role="option"
                    aria-selected={c === current}
                    className="palette__option"
                    onMouseMove={() => setActive(results.indexOf(c))}
                    onClick={() => run(c)}
                  >
                    {c.icon}
                    <span className="palette__label">{c.label}</span>
                    {c.hint && <span className="palette__hint">{c.hint}</span>}
                    {c === current && <CornerDownLeft size={14} strokeWidth={1.75} aria-hidden className="palette__enter" />}
                  </div>
                ))}
              </div>
            );
          })}
        </div>
        {results.length === 0 && (
          <p className="palette__empty" role="status">
            Nothing matches “{query}”.
          </p>
        )}
        <p className="palette__foot" aria-hidden="true">
          <span>
            <Kbd>↑</Kbd>
            <Kbd>↓</Kbd> move
          </span>
          <span>
            <Kbd>↵</Kbd> open
          </span>
          <span>
            <Kbd>Esc</Kbd> close
          </span>
        </p>
      </div>
    </dialog>
  );
}
