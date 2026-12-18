import { ArrowDown, ArrowUp, Check, ChevronsUpDown, CircleAlert, CircleCheck, Info, TriangleAlert, X } from 'lucide-react';
import {
  forwardRef,
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type ButtonHTMLAttributes,
  type CSSProperties,
  type InputHTMLAttributes,
  type ReactNode,
} from 'react';

const cx = (...parts: Array<string | false | null | undefined>) => parts.filter(Boolean).join(' ');

/** One icon family (Lucide), one size and stroke. Spread onto any Lucide icon: <CreditCard {...ICON} />. */
export const ICON = { size: 20, strokeWidth: 1.75, 'aria-hidden': true } as const;
export const ICON_SM = { size: 16, strokeWidth: 1.75, 'aria-hidden': true } as const;

/* ------------------------------------------------------------------ Button */

/**
 * primary: Flare fill, at most one per screen. secondary: the one supporting action beside a primary.
 * tonal: repeated actions inside lists. ghost: quiet (Cancel, Back). tertiary: text link in brand text.
 */
export type ButtonVariant = 'primary' | 'secondary' | 'tonal' | 'ghost' | 'tertiary' | 'danger';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: 'sm' | 'md' | 'lg';
  loading?: boolean;
  block?: boolean;
  /** A leading Lucide icon. */
  icon?: ReactNode;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'primary', size = 'md', loading = false, block = false, icon, className, children, disabled, type = 'button', ...rest },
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
      {loading ? <Spinner size={size === 'sm' ? 14 : 16} /> : icon}
      {children !== undefined && children !== null && children !== false && <span>{children}</span>}
    </button>
  );
});

/* ----------------------------------------------------------------- Spinner */

/** Only inside buttons. Content loading uses skeletons shaped like the content. */
export function Spinner({ size = 18, label }: { size?: number; label?: string }) {
  return (
    <span className="nui-spinner" style={{ width: size, height: size }} role={label ? 'status' : undefined} aria-label={label} aria-hidden={label ? undefined : true} />
  );
}

/* -------------------------------------------------------------------- Card */

export interface CardProps {
  title?: ReactNode;
  /** Small muted line above the title (sentence case, never all caps). */
  eyebrow?: ReactNode;
  /** Muted line under the title. */
  description?: ReactNode;
  action?: ReactNode;
  children?: ReactNode;
  className?: string;
  as?: 'section' | 'article' | 'aside' | 'div';
  headingLevel?: 2 | 3;
  /** Content runs edge to edge (row lists, tables). */
  flush?: boolean;
}

export function Card({ title, eyebrow, description, action, children, className, as: Tag = 'section', headingLevel = 2, flush }: CardProps) {
  const id = useId();
  const H = headingLevel === 2 ? 'h2' : 'h3';
  return (
    <Tag className={cx('nui-card', flush && 'nui-card--flush', className)} aria-labelledby={title ? id : undefined}>
      {(title || action) && (
        <header className="nui-card__head">
          <div className="nui-card__titles">
            {eyebrow && <p className="nui-card__eyebrow">{eyebrow}</p>}
            {title && (
              <H id={id} className="nui-card__title">
                {title}
              </H>
            )}
            {description && <p className="nui-card__desc">{description}</p>}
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

export function Badge({ tone = 'neutral', children, className, dot }: { tone?: Tone; children: ReactNode; className?: string; dot?: boolean }) {
  return (
    <span className={cx('nui-badge', `nui-badge--${tone}`, className)}>
      {dot && <span className="nui-badge__dot" aria-hidden="true" />}
      {children}
    </span>
  );
}

/* ------------------------------------------------------------------ Notice */

const NOTICE_ICON: Record<Tone, ReactNode> = {
  neutral: <Info {...ICON} />,
  accent: <Info {...ICON} />,
  info: <Info {...ICON} />,
  ok: <CircleCheck {...ICON} />,
  warn: <TriangleAlert {...ICON} />,
  bad: <CircleAlert {...ICON} />,
};

/** Status messages always carry an icon and words, never colour alone. */
export function Notice({ tone = 'info', title, children, action }: { tone?: Tone; title?: ReactNode; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className={cx('nui-notice', `nui-notice--${tone}`)} role={tone === 'bad' ? 'alert' : 'status'}>
      <span className="nui-notice__icon">{NOTICE_ICON[tone]}</span>
      <div className="nui-notice__text">
        {title && <p className="nui-notice__title">{title}</p>}
        {children && <div className="nui-notice__body">{children}</div>}
      </div>
      {action && <div className="nui-notice__action">{action}</div>}
    </div>
  );
}

/* -------------------------------------------------------------- EmptyState */

export function EmptyState({ icon, title, children, action }: { icon?: ReactNode; title: ReactNode; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="nui-empty">
      {icon && <span className="nui-empty__icon">{icon}</span>}
      <p className="nui-empty__title">{title}</p>
      {children && <p className="nui-empty__body">{children}</p>}
      {action}
    </div>
  );
}

/* ------------------------------------------------------------------ Amount */

const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
export const formatMoney = (cents: number) => money.format(cents / 100);

/**
 * Money the Nimbus way: the currency sign smaller and top-aligned, cents muted, tabular figures.
 * Screen readers get one plain amount.
 */
export function Amount({ cents, size = 'md', sign = false, className }: { cents: number; size?: 'sm' | 'md' | 'lg' | 'xl'; sign?: boolean; className?: string }) {
  const abs = Math.abs(cents);
  const whole = Math.floor(abs / 100).toLocaleString('en-US');
  const frac = String(abs % 100).padStart(2, '0');
  const prefix = cents < 0 ? '−' : sign && cents > 0 ? '+' : '';
  return (
    <span className={cx('nui-amount', `nui-amount--${size}`, className)}>
      <span className="nui-sr">{`${prefix}${formatMoney(abs)}`}</span>
      <span aria-hidden="true" className="nui-amount__vis">
        {prefix && <span className="nui-amount__sign">{prefix}</span>}
        <span className="nui-amount__cur">$</span>
        <span className="nui-amount__whole">{whole}</span>
        <span className="nui-amount__cents">.{frac}</span>
      </span>
    </span>
  );
}

/* --------------------------------------------------------------- UsageRing */

export type DataColor = 'brand' | 'info' | 'success' | 'muted';

export interface UsageRingProps {
  label: string;
  used: number;
  /** null means unlimited */
  total: number | null;
  unit: string;
  color?: DataColor;
  size?: number;
}

const fmtNum = (n: number) => (Number.isInteger(n) ? n.toLocaleString('en-US') : n.toFixed(1));

export function UsageRing({ label, used, total, unit, color = 'brand', size = 120 }: UsageRingProps) {
  const stroke = Math.max(4, Math.round(size / 16));
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const unlimited = total === null;
  const ratio = unlimited ? 0 : total === 0 ? 0 : Math.min(1, used / total);
  const remaining = unlimited ? null : Math.max(0, total - used);
  // Over the allowance (a suspended line can be): say how far over, rather than a flat "0 left".
  const over = unlimited ? 0 : Math.max(0, used - total);
  const low = !unlimited && ratio >= 0.85;
  const description = unlimited
    ? `${label}: unlimited, ${fmtNum(used)} ${unit} used`
    : over > 0
      ? `${label}: ${fmtNum(over)} ${unit} over the ${fmtNum(total)} ${unit} allowance`
      : `${label}: ${fmtNum(remaining ?? 0)} ${unit} left of ${fmtNum(total)} ${unit}`;
  return (
    <figure className={cx('nui-ring', `nui-ring--${color}`, low && 'nui-ring--low', over > 0 && 'nui-ring--over')} role="img" aria-label={description} style={{ width: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        <circle className="nui-ring__track" cx={size / 2} cy={size / 2} r={r} strokeWidth={stroke} fill="none" />
        {!unlimited && (
          <circle
            className="nui-ring__value"
            cx={size / 2}
            cy={size / 2}
            r={r}
            strokeWidth={stroke}
            fill="none"
            strokeLinecap="round"
            strokeDasharray={`${c} ${c}`}
            strokeDashoffset={over > 0 ? 0 : c * ratio}
            transform={`rotate(-90 ${size / 2} ${size / 2})`}
          />
        )}
      </svg>
      <div className="nui-ring__center" aria-hidden="true">
        <strong>{unlimited ? 'Unlimited' : fmtNum(over > 0 ? over : (remaining ?? 0))}</strong>
        <span>{unlimited ? `${fmtNum(used)} ${unit} used` : over > 0 ? `${unit} over` : `${unit} left`}</span>
      </div>
    </figure>
  );
}

/* ------------------------------------------------------------------- Meter */

/** A horizontal usage bar with its numbers. Dense alternative to a ring for dashboards and lists. */
export function Meter({ label, used, total, unit, color = 'brand' }: { label: string; used: number; total: number | null; unit: string; color?: DataColor }) {
  const unlimited = total === null;
  const ratio = unlimited ? 0 : total === 0 ? 0 : Math.min(1, used / total);
  const low = !unlimited && ratio >= 0.85;
  const over = !unlimited && used > total;
  return (
    <div className={cx('nui-meter', `nui-meter--${color}`, low && 'nui-meter--low', over && 'nui-meter--over', unlimited && 'nui-meter--unlimited')}>
      <div className="nui-meter__top">
        <span className="nui-meter__label">{label}</span>
        <span className="nui-meter__value">
          {unlimited ? (
            <>
              {fmtNum(used)} {unit} <span className="nui-meter__of">· Unlimited</span>
            </>
          ) : (
            <>
              {fmtNum(used)} <span className="nui-meter__of">of {fmtNum(total)} {unit}</span>
            </>
          )}
        </span>
      </div>
      <div
        className="nui-meter__track"
        role="meter"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={unlimited ? used || 1 : total}
        aria-valuenow={unlimited ? used : Math.min(used, total)}
        aria-valuetext={
          unlimited ? `${fmtNum(used)} ${unit} used, unlimited` : over ? `${fmtNum(used)} of ${fmtNum(total)} ${unit}, ${fmtNum(used - total)} ${unit} over` : `${fmtNum(used)} of ${fmtNum(total)} ${unit}`
        }
      >
        <span className="nui-meter__fill" style={{ transform: `scaleX(${ratio})` }} />
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------- Rows */

/** Key-value rows divided by hairlines, inside one card: prefer this to stacks of small cards. */
export function Rows({ children, className, label }: { children: ReactNode; className?: string; label?: string }) {
  return (
    <dl className={cx('nui-rows', className)} aria-label={label}>
      {children}
    </dl>
  );
}

export function Row({ label, children, hint }: { label: ReactNode; children: ReactNode; hint?: ReactNode }) {
  return (
    <div className="nui-row">
      <dt>
        {label}
        {hint && <span className="nui-row__hint">{hint}</span>}
      </dt>
      <dd>{children}</dd>
    </div>
  );
}

/* --------------------------------------------------------------------- Kbd */

export function Kbd({ children }: { children: ReactNode }) {
  return <kbd className="nui-kbd">{children}</kbd>;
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
    <div className={cx('nui-switch', disabled && 'is-disabled')}>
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
  const describedBy = [hint && !error ? `${inputId}-hint` : null, error ? `${inputId}-err` : null].filter(Boolean).join(' ') || undefined;
  return (
    <div className={cx('nui-field', error && 'nui-field--error', className)}>
      <label htmlFor={inputId}>{label}</label>
      <input ref={ref} id={inputId} aria-invalid={error ? true : undefined} aria-describedby={describedBy} {...rest} />
      {hint && !error && (
        <span id={`${inputId}-hint`} className="nui-field__hint">
          {hint}
        </span>
      )}
      {error && (
        <span id={`${inputId}-err`} className="nui-field__error">
          <CircleAlert {...ICON_SM} />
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

/**
 * Native <dialog> with showModal(): focus trapping, Escape and inert background come from the platform.
 * A centred dialog on desktop, a bottom sheet on phones.
 */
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
          <div>
            <h2 id={`${id}-t`}>{title}</h2>
            {description && (
              <p id={`${id}-d`} className="nui-dialog__desc">
                {description}
              </p>
            )}
          </div>
          <button type="button" className="nui-icon-btn" aria-label="Close" onClick={onClose}>
            <X {...ICON} />
          </button>
        </header>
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
              {i < current ? <Check size={14} strokeWidth={2.5} /> : i + 1}
            </span>
            <span className="nui-steps__label">
              {s}
              {i < current && <span className="nui-sr"> (done)</span>}
            </span>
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
      <span aria-live="polite">{pageCount === undefined ? `Page ${page}` : `Page ${page} of ${Math.max(1, pageCount)}`}</span>
      <span className="nui-pagination__btns">
        <Button variant="tonal" size="sm" onClick={() => onPage(page - 1)} disabled={page <= 1}>
          Previous
        </Button>
        <Button variant="tonal" size="sm" onClick={() => onPage(page + 1)} disabled={!canNext}>
          Next
        </Button>
      </span>
    </nav>
  );
}

/* --------------------------------------------------------------- Formatters */

const dateFmt = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
const shortDateFmt = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' });
export const formatDate = (iso: string) => dateFmt.format(new Date(iso));
/** "Jan 8" this year, "Jan 8, 2025" otherwise. */
export const formatShortDate = (iso: string, now = new Date()) => {
  const d = new Date(iso);
  return d.getFullYear() === now.getFullYear() ? shortDateFmt.format(d) : dateFmt.format(d);
};

const rtf = new Intl.RelativeTimeFormat('en-US', { numeric: 'auto' });
/** "2 min ago", "yesterday", "in 18 days". */
export const formatRelative = (iso: string, now = Date.now()) => {
  const diff = (new Date(iso).getTime() - now) / 1000;
  const abs = Math.abs(diff);
  if (abs < 45) return 'just now';
  if (abs < 3600) return rtf.format(Math.round(diff / 60), 'minute').replace(/minutes?/, 'min');
  if (abs < 86400) return rtf.format(Math.round(diff / 3600), 'hour');
  if (abs < 86400 * 30) return rtf.format(Math.round(diff / 86400), 'day');
  return rtf.format(Math.round(diff / (86400 * 30)), 'month');
};

/** 2065550142 → (206) 555-0142. Anything that isn't 10 digits is returned unchanged. */
export const formatPhone = (raw: string | null | undefined) => {
  if (!raw) return '';
  const d = raw.replace(/\D/g, '').replace(/^1(?=\d{10}$)/, '');
  return d.length === 10 ? `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}` : raw;
};

/* -------------------------------------------------------------- PageHeader */

/** The one h1 per route. Remotes use it so every page starts at the same height, size and rhythm. */
export function PageHeader({ title, description, meta, actions }: { title: ReactNode; description?: ReactNode; meta?: ReactNode; actions?: ReactNode }) {
  return (
    <header className="nui-page-head">
      <div className="nui-page-head__text">
        <h1>{title}</h1>
        {description && <p>{description}</p>}
      </div>
      {(meta || actions) && (
        <div className="nui-page-head__side">
          {meta && <p className="nui-page-head__meta">{meta}</p>}
          {actions}
        </div>
      )}
    </header>
  );
}

/* ---------------------------------------------------------------- CountUp */

const COUNTED_KEY = 'nimbus.counted';
// Ids already counted this browser session: a number counts up the first time it's seen, then just shows.
const counted: Set<string> = (() => {
  try {
    return new Set<string>(JSON.parse(sessionStorage.getItem(COUNTED_KEY) ?? '[]') as string[]);
  } catch {
    return new Set<string>();
  }
})();
const markCounted = (id: string) => {
  counted.add(id);
  try {
    sessionStorage.setItem(COUNTED_KEY, JSON.stringify([...counted]));
  } catch {
    /* private mode: counting again next visit is fine */
  }
};
const reducedMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * A number that counts up from zero the first time it scrolls into view (once per id per session), then stays
 * still. The final value holds the width, the text changes in place (no re-renders), and screen readers only
 * ever get the final value. With reduced motion, or without an id, it just shows the number.
 */
export function CountUp({ value, id, format = fmtNum, duration = 450 }: { value: number; id?: string; format?: (n: number) => string; duration?: number }) {
  const live = useRef<HTMLSpanElement>(null);
  const final = format(value);
  const [animate] = useState(() => Boolean(id) && value !== 0 && !counted.has(id!) && !reducedMotion());
  const formatRef = useRef(format);
  formatRef.current = format;
  useEffect(() => {
    const el = live.current;
    if (!el) return;
    if (!animate || !id || counted.has(id)) {
      el.textContent = final;
      return;
    }
    let raf = 0;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        io.disconnect();
        markCounted(id);
        const start = performance.now();
        const tick = (now: number) => {
          const t = Math.min(1, (now - start) / duration);
          el.textContent = t < 1 ? formatRef.current(value * (1 - (1 - t) ** 3)) : final;
          if (t < 1) raf = requestAnimationFrame(tick);
        };
        raf = requestAnimationFrame(tick);
      },
      { threshold: 0.5 },
    );
    io.observe(el);
    return () => {
      io.disconnect();
      cancelAnimationFrame(raf);
      el.textContent = final;
    };
  }, [animate, id, value, final, duration]);
  return (
    <span className="nui-count">
      <span className="nui-count__ghost" aria-hidden="true">
        {final}
      </span>
      <span ref={live} aria-hidden="true">
        {animate ? format(0) : final}
      </span>
      <span className="nui-sr">{final}</span>
    </span>
  );
}

/** Money for counters and tiles: plain, tabular, two decimals. */
export const moneyText = (cents: number) => formatMoney(Math.round(cents));

/* -------------------------------------------------------------- Sparkline */

/**
 * A tiny trend line with a soft area and a dot on the latest value. Decorative unless given a label; the
 * numbers it summarises should be readable nearby.
 */
export function Sparkline({ values, width = 72, height = 24, color = 'info', label }: { values: number[]; width?: number; height?: number; color?: DataColor; label?: string }) {
  if (values.length < 2) return null;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const pad = 3;
  const y = (v: number) => (max === min ? height / 2 : pad + (1 - (v - min) / (max - min)) * (height - pad * 2));
  const pts = values.map((v, i) => [(i / (values.length - 1)) * (width - pad) + pad / 2, y(v)] as const);
  const line = pts.map(([px, py], i) => `${i ? 'L' : 'M'}${px.toFixed(1)} ${py.toFixed(1)}`).join(' ');
  const last = pts[pts.length - 1]!;
  return (
    <svg
      className={cx('nui-spark', `nui-spark--${color}`)}
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <path className="nui-spark__area" d={`${line} L${last[0].toFixed(1)} ${height} L${pts[0]![0].toFixed(1)} ${height} Z`} />
      <path className="nui-spark__line" d={line} />
      <circle className="nui-spark__dot" cx={last[0]} cy={last[1]} r={2} />
    </svg>
  );
}

/* -------------------------------------------------------------- KPI tiles */

/** A strip of KPI tiles split by hairlines. A description list: each tile is a term and its value. */
export function Kpis({ children, label, className, minWidth }: { children: ReactNode; label?: string; className?: string; minWidth?: number }) {
  return (
    <dl className={cx('nui-kpis', className)} aria-label={label} style={minWidth ? ({ '--kpi-min': `${minWidth}px` } as CSSProperties) : undefined}>
      {children}
    </dl>
  );
}

export function Kpi({ label, value, unit, hint, chart, tone, icon }: { label: ReactNode; value: ReactNode; unit?: ReactNode; hint?: ReactNode; chart?: ReactNode; tone?: 'ok' | 'warn' | 'bad'; icon?: ReactNode }) {
  return (
    <div className={cx('nui-kpi', tone && `nui-kpi--${tone}`)}>
      <dt className="nui-kpi__label">
        {icon}
        {label}
      </dt>
      <dd className="nui-kpi__value" style={{ margin: 0 }}>
        {value}
        {unit && <span className="nui-kpi__unit">{unit}</span>}
      </dd>
      {(hint || chart) && (
        <dd className="nui-kpi__foot" style={{ margin: 0 }}>
          <span className="nui-kpi__hint">{hint}</span>
          {chart}
        </dd>
      )}
    </div>
  );
}

/* ------------------------------------------------------ Segmented control */

export interface SegmentedOption<T extends string> {
  value: T;
  label: ReactNode;
  count?: number;
}

/**
 * One choice from a few, in place of a row of big buttons. A radio group with arrow-key movement; use it for
 * filters and view switches. (For tabs that swap a panel, put the nui-seg classes on a tablist instead.)
 */
export function Segmented<T extends string>({ options, value, onChange, label, block, className }: { options: SegmentedOption<T>[]; value: T; onChange(next: T): void; label: string; block?: boolean; className?: string }) {
  const refs = useRef<Array<HTMLButtonElement | null>>([]);
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const delta = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
    if (!delta) return;
    e.preventDefault();
    const i = options.findIndex((o) => o.value === value);
    const next = (i + delta + options.length) % options.length;
    onChange(options[next]!.value);
    refs.current[next]?.focus();
  };
  return (
    <div role="radiogroup" aria-label={label} className={cx('nui-seg', block && 'nui-seg--block', className)} onKeyDown={onKeyDown}>
      {options.map((o, i) => (
        <button
          key={o.value}
          ref={(el) => {
            refs.current[i] = el;
          }}
          type="button"
          role="radio"
          aria-checked={o.value === value}
          tabIndex={o.value === value ? 0 : -1}
          className="nui-seg__item"
          onClick={() => onChange(o.value)}
        >
          {o.label}
          {o.count ? <span className="nui-seg__count">{o.count}</span> : null}
        </button>
      ))}
    </div>
  );
}

/* --------------------------------------------------------------- Data table */

export type SortDir = 'ascending' | 'descending';

/** Sort state for a table: clicking the active column flips it, another column starts descending. */
export function useSort<K extends string>(initial: { key: K; dir: SortDir }) {
  const [sort, setSort] = useState(initial);
  const toggle = (key: K) => setSort((s) => (s.key === key ? { key, dir: s.dir === 'ascending' ? 'descending' : 'ascending' } : { key, dir: 'descending' }));
  return { sort, toggle };
}

/** A sortable header cell: a button inside the th, with aria-sort on the th itself. */
export function SortHeader({ label, active, dir, onSort, numeric, className }: { label: string; active: boolean; dir: SortDir; onSort(): void; numeric?: boolean; className?: string }) {
  const Icon = !active ? ChevronsUpDown : dir === 'ascending' ? ArrowUp : ArrowDown;
  return (
    <th scope="col" aria-sort={active ? dir : 'none'} className={cx(numeric && 'is-num', className)}>
      <button type="button" className="nui-table__sort" onClick={onSort}>
        {label}
        <Icon strokeWidth={2} aria-hidden />
      </button>
    </th>
  );
}
