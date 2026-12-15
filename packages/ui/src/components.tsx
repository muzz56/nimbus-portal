import {
  forwardRef,
  useEffect,
  useId,
  useRef,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
} from 'react';

const cx = (...parts: Array<string | false | null | undefined>) => parts.filter(Boolean).join(' ');

/* ------------------------------------------------------------------ Button */

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: 'sm' | 'md';
  loading?: boolean;
  block?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'primary', size = 'md', loading = false, block = false, className, children, disabled, type = 'button', ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      className={cx('nui-btn', `nui-btn--${variant}`, `nui-btn--${size}`, block && 'nui-btn--block', className)}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...rest}
    >
      {loading && <Spinner size={14} />}
      <span>{children}</span>
    </button>
  );
});

/* ----------------------------------------------------------------- Spinner */

export function Spinner({ size = 18, label }: { size?: number; label?: string }) {
  return (
    <span className="nui-spinner" style={{ width: size, height: size }} role={label ? 'status' : undefined} aria-label={label} aria-hidden={label ? undefined : true} />
  );
}

/* -------------------------------------------------------------------- Card */

export interface CardProps {
  title?: ReactNode;
  eyebrow?: ReactNode;
  action?: ReactNode;
  children?: ReactNode;
  className?: string;
  as?: 'section' | 'article' | 'aside' | 'div';
  /** id for aria-labelledby on the heading */
  headingLevel?: 2 | 3;
}

export function Card({ title, eyebrow, action, children, className, as: Tag = 'section', headingLevel = 2 }: CardProps) {
  const id = useId();
  const H = headingLevel === 2 ? 'h2' : 'h3';
  return (
    <Tag className={cx('nui-card', className)} aria-labelledby={title ? id : undefined}>
      {(title || action) && (
        <header className="nui-card__head">
          <div>
            {eyebrow && <p className="nui-card__eyebrow">{eyebrow}</p>}
            {title && (
              <H id={id} className="nui-card__title">
                {title}
              </H>
            )}
          </div>
          {action && <div className="nui-card__action">{action}</div>}
        </header>
      )}
      {children}
    </Tag>
  );
}

/* ------------------------------------------------------------------- Badge */

export type Tone = 'neutral' | 'accent' | 'ok' | 'warn' | 'bad' | 'info';

export function Badge({ tone = 'neutral', children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return <span className={cx('nui-badge', `nui-badge--${tone}`, className)}>{children}</span>;
}

/* ------------------------------------------------------------------ Notice */

export function Notice({ tone = 'info', title, children, action }: { tone?: Tone; title?: ReactNode; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className={cx('nui-notice', `nui-notice--${tone}`)} role={tone === 'bad' ? 'alert' : 'status'}>
      <div>
        {title && <p className="nui-notice__title">{title}</p>}
        {children && <div className="nui-notice__body">{children}</div>}
      </div>
      {action}
    </div>
  );
}

/* --------------------------------------------------------------- UsageRing */

export interface UsageRingProps {
  label: string;
  used: number;
  /** null means unlimited */
  total: number | null;
  unit: string;
  color?: 'accent' | 'sky' | 'warm' | 'ok';
  size?: number;
}

export function UsageRing({ label, used, total, unit, color = 'accent', size = 132 }: UsageRingProps) {
  const stroke = 11;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const unlimited = total === null;
  const ratio = unlimited ? 1 : total === 0 ? 0 : Math.min(1, used / total);
  const remaining = unlimited ? null : Math.max(0, total - used);
  const low = !unlimited && ratio >= 0.85;
  const fmt = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));
  const description = unlimited
    ? `${label}: unlimited, ${fmt(used)} ${unit} used`
    : `${label}: ${fmt(used)} of ${fmt(total)} ${unit} used, ${fmt(remaining ?? 0)} ${unit} left`;
  return (
    <figure className={cx('nui-ring', `nui-ring--${color}`, low && 'nui-ring--low')} role="img" aria-label={description}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        <circle className="nui-ring__track" cx={size / 2} cy={size / 2} r={r} strokeWidth={stroke} fill="none" />
        <circle
          className="nui-ring__value"
          cx={size / 2}
          cy={size / 2}
          r={r}
          strokeWidth={stroke}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={`${c} ${c}`}
          strokeDashoffset={c * (1 - ratio)}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
          style={unlimited ? { strokeDasharray: '2 6' } : undefined}
        />
      </svg>
      <div className="nui-ring__center" aria-hidden="true">
        <strong>{unlimited ? '∞' : fmt(remaining ?? 0)}</strong>
        <span>{unlimited ? 'unlimited' : `${unit} left`}</span>
      </div>
      <figcaption aria-hidden="true">
        <span className="nui-ring__label">{label}</span>
        <span className="nui-ring__sub">{unlimited ? `${fmt(used)} ${unit} used` : `${fmt(used)} / ${fmt(total)} ${unit}`}</span>
      </figcaption>
    </figure>
  );
}

/* ------------------------------------------------------------------ Switch */

export interface SwitchProps {
  checked: boolean;
  onChange(next: boolean): void;
  label: ReactNode;
  description?: ReactNode;
  disabled?: boolean;
}

export function Switch({ checked, onChange, label, description, disabled }: SwitchProps) {
  const id = useId();
  return (
    <div className="nui-switch">
      <div className="nui-switch__text">
        <span id={`${id}-l`} className="nui-switch__label">
          {label}
        </span>
        {description && (
          <span id={`${id}-d`} className="nui-switch__desc">
            {description}
          </span>
        )}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-labelledby={`${id}-l`}
        aria-describedby={description ? `${id}-d` : undefined}
        className="nui-switch__control"
        disabled={disabled}
        onClick={() => onChange(!checked)}
      >
        <span className="nui-switch__thumb" />
      </button>
    </div>
  );
}

/* ------------------------------------------------------------------- Field */

export interface FieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  hint?: ReactNode;
  error?: string | null;
}

export const Field = forwardRef<HTMLInputElement, FieldProps>(function Field({ label, hint, error, id, className, ...rest }, ref) {
  const auto = useId();
  const inputId = id ?? auto;
  const describedBy = [hint ? `${inputId}-hint` : null, error ? `${inputId}-err` : null].filter(Boolean).join(' ') || undefined;
  return (
    <div className={cx('nui-field', error && 'nui-field--error', className)}>
      <label htmlFor={inputId}>{label}</label>
      <input ref={ref} id={inputId} aria-invalid={error ? true : undefined} aria-describedby={describedBy} {...rest} />
      {hint && (
        <span id={`${inputId}-hint`} className="nui-field__hint">
          {hint}
        </span>
      )}
      {error && (
        <span id={`${inputId}-err`} className="nui-field__error">
          {error}
        </span>
      )}
    </div>
  );
});

/* ------------------------------------------------------------------ Dialog */

export interface DialogProps {
  open: boolean;
  onClose(): void;
  title: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
  footer?: ReactNode;
}

/** Native <dialog> with showModal(): focus trapping, Escape and inert background come from the platform. */
export function Dialog({ open, onClose, title, description, children, footer }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (open && !el.open) el.showModal();
    if (!open && el.open) el.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      className="nui-dialog"
      aria-labelledby={`${id}-t`}
      aria-describedby={description ? `${id}-d` : undefined}
      onClose={onClose}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
    >
      <div className="nui-dialog__panel">
        <header className="nui-dialog__head">
          <h2 id={`${id}-t`}>{title}</h2>
          <button type="button" className="nui-icon-btn" aria-label="Close" onClick={onClose}>
            <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            </svg>
          </button>
        </header>
        {description && (
          <p id={`${id}-d`} className="nui-dialog__desc">
            {description}
          </p>
        )}
        {open && <div className="nui-dialog__body">{children}</div>}
        {footer && <footer className="nui-dialog__foot">{footer}</footer>}
      </div>
    </dialog>
  );
}

/* ---------------------------------------------------------------- Skeleton */

export function Skeleton({ height = 16, width = '100%', radius }: { height?: number | string; width?: number | string; radius?: number }) {
  return <span className="nui-skeleton" style={{ height, width, borderRadius: radius }} aria-hidden="true" />;
}

/* -------------------------------------------------------------------- Stat */

export function Stat({ label, value, hint }: { label: ReactNode; value: ReactNode; hint?: ReactNode }) {
  return (
    <div className="nui-stat">
      <span className="nui-stat__label">{label}</span>
      <span className="nui-stat__value">{value}</span>
      {hint && <span className="nui-stat__hint">{hint}</span>}
    </div>
  );
}

/* ------------------------------------------------------------------- Steps */

export function Steps({ steps, current, label = 'Progress' }: { steps: string[]; current: number; label?: string }) {
  return (
    <nav aria-label={label}>
      <ol className="nui-steps">
        {steps.map((s, i) => (
          <li key={s} className={cx('nui-steps__item', i < current && 'is-done', i === current && 'is-current')} aria-current={i === current ? 'step' : undefined}>
            <span className="nui-steps__dot" aria-hidden="true">
              {i < current ? '✓' : i + 1}
            </span>
            <span className="nui-steps__label">{s}</span>
          </li>
        ))}
      </ol>
    </nav>
  );
}

/* -------------------------------------------------------------- Pagination */

/**
 * Previous / next pager. Pass pageCount for offset paging, or hasNext for cursor connections
 * (where the total isn't known).
 */
export function Pagination({
  page,
  pageCount,
  hasNext,
  onPage,
  label = 'Pagination',
}: {
  page: number;
  pageCount?: number;
  hasNext?: boolean;
  onPage(p: number): void;
  label?: string;
}) {
  const canNext = hasNext ?? page < (pageCount ?? 1);
  return (
    <nav className="nui-pagination" aria-label={label}>
      <Button variant="secondary" size="sm" onClick={() => onPage(page - 1)} disabled={page <= 1}>
        Previous
      </Button>
      <span aria-live="polite">{pageCount === undefined ? `Page ${page}` : `Page ${page} of ${Math.max(1, pageCount)}`}</span>
      <Button variant="secondary" size="sm" onClick={() => onPage(page + 1)} disabled={!canNext}>
        Next
      </Button>
    </nav>
  );
}

/* --------------------------------------------------------------- Formatters */

const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
export const formatMoney = (cents: number) => money.format(cents / 100);

const dateFmt = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
export const formatDate = (iso: string) => dateFmt.format(new Date(iso));

/** 2065550142 → (206) 555-0142. Anything that isn't 10 digits is returned unchanged. */
export const formatPhone = (raw: string | null | undefined) => {
  if (!raw) return '';
  const d = raw.replace(/\D/g, '').replace(/^1(?=\d{10}$)/, '');
  return d.length === 10 ? `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}` : raw;
};
