import React, { createContext, useCallback, useContext, useEffect, useRef, useState, ReactNode } from 'react';
import { X } from 'lucide-react';

const cx = (...classes: (string | false | null | undefined)[]) => classes.filter(Boolean).join(' ');
export { cx };

/* ---------- Buttons ---------- */

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
type ButtonSize = 'sm' | 'md' | 'lg';

const buttonVariants: Record<ButtonVariant, string> = {
  primary: 'bg-accent text-accent-ink hover:bg-accent-strong',
  secondary: 'bg-raised text-ink border border-line hover:bg-line',
  ghost: 'text-muted hover:text-ink hover:bg-raised',
  danger: 'bg-danger/15 text-danger hover:bg-danger/25',
};
const buttonSizes: Record<ButtonSize, string> = {
  sm: 'h-9 px-3 text-sm gap-1.5 rounded-xl',
  md: 'h-11 px-4 text-[15px] gap-2 rounded-xl',
  lg: 'h-14 px-5 text-base gap-2 rounded-2xl',
};

export const Button = React.forwardRef<HTMLButtonElement, React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
  block?: boolean;
}>(({ variant = 'primary', size = 'md', block, className, type = 'button', ...props }, ref) => (
  <button
    ref={ref}
    type={type}
    className={cx(
      'inline-flex items-center justify-center font-semibold transition-[background-color,color,transform] duration-150 active:scale-[0.97] disabled:opacity-40 disabled:pointer-events-none',
      buttonVariants[variant],
      buttonSizes[size],
      block && 'w-full',
      className,
    )}
    {...props}
  />
));
Button.displayName = 'Button';

export const IconButton: React.FC<React.ButtonHTMLAttributes<HTMLButtonElement> & { label: string; tone?: 'default' | 'danger' | 'accent' }> = ({
  label, tone = 'default', className, type = 'button', ...props
}) => (
  <button
    type={type}
    aria-label={label}
    title={label}
    className={cx(
      'inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition-[background-color,color,transform] duration-150 active:scale-90 disabled:opacity-30 disabled:pointer-events-none',
      tone === 'danger' && 'text-muted hover:text-danger hover:bg-danger/10',
      tone === 'accent' && 'bg-accent text-accent-ink',
      tone === 'default' && 'text-muted hover:text-ink hover:bg-raised',
      className,
    )}
    {...props}
  />
);

/* ---------- Surfaces ---------- */

export const Card: React.FC<React.HTMLAttributes<HTMLDivElement>> = ({ className, ...props }) => (
  <div className={cx('rounded-2xl bg-surface border border-line/60', className)} {...props} />
);

export const SectionTitle: React.FC<{ children: ReactNode; action?: ReactNode }> = ({ children, action }) => (
  <div className="mb-3 flex items-center justify-between">
    <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-muted">{children}</h2>
    {action}
  </div>
);

export const ScreenHeader: React.FC<{ title: string; subtitle?: ReactNode; actions?: ReactNode }> = ({ title, subtitle, actions }) => (
  <header className="sticky top-0 z-30 bg-bg/90 backdrop-blur-md pt-safe">
    <div className="mx-auto flex max-w-3xl items-end justify-between gap-3 px-4 pb-3 pt-4">
      <div className="min-w-0">
        <h1 className="font-display text-[34px] font-bold uppercase leading-none tracking-tight">{title}</h1>
        {subtitle && <p className="mt-1 truncate text-sm text-muted">{subtitle}</p>}
      </div>
      {actions && <div className="flex shrink-0 items-center gap-1">{actions}</div>}
    </div>
  </header>
);

export const EmptyState: React.FC<{ icon: React.ElementType; title: string; text?: string; action?: ReactNode }> = ({ icon: Icon, title, text, action }) => (
  <div className="flex flex-col items-center rounded-2xl border border-dashed border-line px-6 py-10 text-center">
    <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-raised text-accent">
      <Icon className="h-6 w-6" />
    </div>
    <p className="font-semibold">{title}</p>
    {text && <p className="mt-1 max-w-xs text-sm text-muted">{text}</p>}
    {action && <div className="mt-5">{action}</div>}
  </div>
);

/* ---------- Form controls ---------- */

export const inputClass =
  'w-full h-12 rounded-xl bg-raised border border-line px-3.5 text-ink placeholder:text-faint outline-none transition-colors focus:border-accent';

export const Field: React.FC<{ label: string; htmlFor?: string; children: ReactNode; hint?: string }> = ({ label, htmlFor, children, hint }) => (
  <div>
    <label htmlFor={htmlFor} className="mb-1.5 block text-sm font-medium text-muted">{label}</label>
    {children}
    {hint && <p className="mt-1 text-xs text-faint">{hint}</p>}
  </div>
);

export function Segmented<T extends string>({ value, options, onChange }: {
  value: T;
  options: { value: T; label: string; icon?: React.ElementType }[];
  onChange: (value: T) => void;
}) {
  return (
    <div className="flex rounded-xl bg-raised p-1">
      {options.map(opt => (
        <button
          key={opt.value}
          type="button"
          onClick={() => onChange(opt.value)}
          className={cx(
            'flex h-10 flex-1 items-center justify-center gap-2 rounded-lg text-sm font-semibold transition-colors',
            value === opt.value ? 'bg-ink text-bg' : 'text-muted hover:text-ink',
          )}
        >
          {opt.icon && <opt.icon className="h-4 w-4" />}
          {opt.label}
        </button>
      ))}
    </div>
  );
}

export const Chip: React.FC<{ active?: boolean; onClick?: () => void; children: ReactNode }> = ({ active, onClick, children }) => (
  <button
    type="button"
    onClick={onClick}
    className={cx(
      'h-9 shrink-0 whitespace-nowrap rounded-full px-4 text-sm font-semibold transition-colors',
      active ? 'bg-accent text-accent-ink' : 'bg-raised text-muted hover:text-ink',
    )}
  >
    {children}
  </button>
);

/* ---------- Sheet (bottom sheet on phones, dialog on desktop) ---------- */

// Count of open sheets, so body scroll is locked while any of them is open.
let openSheets = 0;

export const Sheet: React.FC<{
  title?: ReactNode;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  size?: 'md' | 'lg' | 'full';
  headerAction?: ReactNode;
}> = ({ title, onClose, children, footer, size = 'md', headerAction }) => {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    openSheets++;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onCloseRef.current(); };
    window.addEventListener('keydown', onKey);
    return () => {
      openSheets--;
      if (openSheets === 0) document.body.style.overflow = '';
      window.removeEventListener('keydown', onKey);
    };
  }, []);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-6" role="dialog" aria-modal="true">
      <div className="absolute inset-0 animate-fade-in bg-black/70 backdrop-blur-[2px]" onClick={onClose} />
      <div
        className={cx(
          'relative flex w-full animate-sheet-in flex-col overflow-hidden rounded-t-[28px] border border-line/60 bg-surface sm:animate-fade-in sm:rounded-3xl',
          size === 'md' && 'max-h-[88dvh] sm:max-w-md',
          size === 'lg' && 'max-h-[92dvh] sm:max-w-2xl',
          size === 'full' && 'h-[94dvh] sm:h-auto sm:max-h-[90dvh] sm:max-w-2xl',
        )}
      >
        <div className="mx-auto mt-2.5 h-1 w-10 shrink-0 rounded-full bg-line sm:hidden" />
        {(title || headerAction) && (
          <div className="flex shrink-0 items-center justify-between gap-2 px-5 pb-2 pt-3">
            <h2 className="font-display text-2xl font-bold uppercase tracking-tight">{title}</h2>
            <div className="flex items-center gap-1">
              {headerAction}
              <IconButton label="Chiudi" onClick={onClose} className="-mr-2"><X className="h-5 w-5" /></IconButton>
            </div>
          </div>
        )}
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-5">{children}</div>
        {footer && <div className="shrink-0 border-t border-line/60 px-5 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">{footer}</div>}
        {!footer && <div className="pb-safe" />}
      </div>
    </div>
  );
};

/* ---------- Confirm dialog + toasts (one provider) ---------- */

type ConfirmOptions = { title: string; message?: string; confirmLabel: string; cancelLabel: string; danger?: boolean };
type FeedbackContextValue = {
  confirm: (options: ConfirmOptions) => Promise<boolean>;
  toast: (message: string, tone?: 'success' | 'error') => void;
};

const FeedbackContext = createContext<FeedbackContextValue | null>(null);

export const FeedbackProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [pending, setPending] = useState<(ConfirmOptions & { resolve: (v: boolean) => void }) | null>(null);
  const [toastState, setToastState] = useState<{ id: number; message: string; tone: 'success' | 'error' } | null>(null);

  const confirm = useCallback((options: ConfirmOptions) =>
    new Promise<boolean>(resolve => setPending({ ...options, resolve })), []);

  const toast = useCallback((message: string, tone: 'success' | 'error' = 'success') => {
    setToastState({ id: Date.now(), message, tone });
  }, []);

  useEffect(() => {
    if (!toastState) return;
    const timer = setTimeout(() => setToastState(null), toastState.tone === 'error' ? 5000 : 2600);
    return () => clearTimeout(timer);
  }, [toastState]);

  const close = (value: boolean) => {
    pending?.resolve(value);
    setPending(null);
  };

  return (
    <FeedbackContext.Provider value={{ confirm, toast }}>
      {children}
      {pending && (
        <Sheet onClose={() => close(false)}>
          <div className="pt-4 text-center">
            <h2 className="font-display text-2xl font-bold uppercase tracking-tight">{pending.title}</h2>
            {pending.message && <p className="mt-2 text-sm text-muted">{pending.message}</p>}
          </div>
          <div className="mt-6 grid gap-2">
            <Button size="lg" variant={pending.danger ? 'danger' : 'primary'} block onClick={() => close(true)}>{pending.confirmLabel}</Button>
            <Button size="lg" variant="ghost" block onClick={() => close(false)}>{pending.cancelLabel}</Button>
          </div>
        </Sheet>
      )}
      {toastState && (
        <div
          key={toastState.id}
          role="status"
          className={cx(
            'fixed left-1/2 top-[calc(env(safe-area-inset-top)+0.75rem)] z-[60] w-[calc(100%-2rem)] max-w-sm animate-toast-in rounded-2xl px-4 py-3 text-sm font-semibold shadow-2xl',
            toastState.tone === 'success' ? 'bg-accent text-accent-ink' : 'bg-danger text-white',
          )}
          style={{ transform: 'translateX(-50%)' }}
          onClick={() => setToastState(null)}
        >
          {toastState.message}
        </div>
      )}
    </FeedbackContext.Provider>
  );
};

export const useFeedback = () => {
  const ctx = useContext(FeedbackContext);
  if (!ctx) throw new Error('useFeedback must be used within FeedbackProvider');
  return ctx;
};
