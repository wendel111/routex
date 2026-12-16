import { useEffect, useId, useRef, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode,
  type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react'
import { Loader2, X } from 'lucide-react'

type Variant = 'primary' | 'success' | 'secondary' | 'ghost' | 'danger'

const VARIANTS: Record<Variant, string> = {
  primary: 'bg-navy-900 text-white hover:bg-navy-800 disabled:bg-navy-300',
  success: 'bg-ok-600 text-white hover:bg-ok-700 disabled:bg-navy-200 disabled:text-navy-500',
  secondary: 'bg-white text-navy-900 ring-1 ring-navy-200 hover:bg-navy-50 disabled:text-navy-300',
  ghost: 'text-navy-700 hover:bg-navy-100 disabled:text-navy-300',
  danger: 'text-danger-600 hover:bg-danger-50 disabled:text-navy-300',
}

export function Button({
  variant = 'primary',
  loading = false,
  icon,
  className = '',
  children,
  disabled,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; loading?: boolean; icon?: ReactNode }) {
  return (
    <button
      type="button"
      {...props}
      disabled={disabled || loading}
      className={`inline-flex min-h-12 items-center justify-center gap-2 rounded-xl px-4 font-semibold transition-colors disabled:cursor-not-allowed ${VARIANTS[variant]} ${className}`}
    >
      {loading ? <Loader2 className="size-5 animate-spin" aria-hidden /> : icon}
      {children}
    </button>
  )
}

function FieldShell({
  id,
  label,
  error,
  hint,
  required,
  children,
  className = '',
}: {
  id: string
  label: string
  error?: string
  hint?: string
  required?: boolean
  children: ReactNode
  className?: string
}) {
  return (
    <div className={`flex flex-col gap-1 ${className}`}>
      <label htmlFor={id} className="text-sm font-medium text-navy-800">
        {label}
        {required && <span className="text-danger-600"> *</span>}
      </label>
      {children}
      {error ? (
        <p id={`${id}-msg`} className="text-sm text-danger-600">{error}</p>
      ) : hint ? (
        <p id={`${id}-msg`} className="text-sm text-navy-500">{hint}</p>
      ) : null}
    </div>
  )
}

const INPUT_CLASS =
  'min-h-12 w-full rounded-xl border bg-white px-3 text-base text-navy-950 placeholder:text-navy-300 disabled:bg-navy-50'

function borderFor(error?: string) {
  return error ? 'border-danger-500' : 'border-navy-200 focus:border-navy-500'
}

interface FieldProps {
  label: string
  error?: string
  hint?: string
  containerClassName?: string
}

export function TextField({ label, error, hint, containerClassName, required, ...props }:
  InputHTMLAttributes<HTMLInputElement> & FieldProps) {
  const id = useId()
  return (
    <FieldShell id={id} label={label} error={error} hint={hint} required={required} className={containerClassName}>
      <input
        id={id}
        aria-invalid={Boolean(error)}
        aria-describedby={error || hint ? `${id}-msg` : undefined}
        className={`${INPUT_CLASS} ${borderFor(error)}`}
        {...props}
      />
    </FieldShell>
  )
}

export function SelectField({ label, error, hint, containerClassName, required, children, ...props }:
  SelectHTMLAttributes<HTMLSelectElement> & FieldProps) {
  const id = useId()
  return (
    <FieldShell id={id} label={label} error={error} hint={hint} required={required} className={containerClassName}>
      <select
        id={id}
        aria-invalid={Boolean(error)}
        aria-describedby={error || hint ? `${id}-msg` : undefined}
        className={`${INPUT_CLASS} ${borderFor(error)}`}
        {...props}
      >
        {children}
      </select>
    </FieldShell>
  )
}

export function TextAreaField({ label, error, hint, containerClassName, required, ...props }:
  TextareaHTMLAttributes<HTMLTextAreaElement> & FieldProps) {
  const id = useId()
  return (
    <FieldShell id={id} label={label} error={error} hint={hint} required={required} className={containerClassName}>
      <textarea
        id={id}
        aria-invalid={Boolean(error)}
        aria-describedby={error || hint ? `${id}-msg` : undefined}
        className={`${INPUT_CLASS} py-2.5 ${borderFor(error)}`}
        {...props}
      />
    </FieldShell>
  )
}

/** Painel modal: folha inferior no celular, caixa centralizada no desktop. */
export function Sheet({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean
  onClose: () => void
  title: string
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open && !dialog.open) dialog.showModal()
    else if (!open && dialog.open) dialog.close()
  }, [open])

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      aria-label={title}
      className="mx-0 mb-0 mt-auto max-h-[92dvh] w-full max-w-none flex-col overflow-hidden rounded-t-2xl bg-white p-0 text-navy-950 backdrop:bg-navy-950/50 open:flex md:m-auto md:max-w-xl md:rounded-2xl"
    >
      <header className="flex items-center justify-between border-b border-navy-100 px-4 py-3">
        <h2 className="text-lg font-bold text-navy-900">{title}</h2>
        <button
          type="button"
          onClick={onClose}
          className="flex size-11 items-center justify-center rounded-full text-navy-500 hover:bg-navy-50"
          aria-label="Fechar"
        >
          <X className="size-5" aria-hidden />
        </button>
      </header>
      <div className="overflow-y-auto px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4">{open && children}</div>
    </dialog>
  )
}

type Tone = 'ok' | 'warn' | 'danger' | 'neutral' | 'info'

const TONES: Record<Tone, string> = {
  ok: 'bg-ok-50 text-ok-700 ring-ok-500/30',
  warn: 'bg-warn-50 text-warn-700 ring-warn-500/30',
  danger: 'bg-danger-50 text-danger-700 ring-danger-500/30',
  neutral: 'bg-navy-50 text-navy-700 ring-navy-200',
  info: 'bg-navy-100 text-navy-800 ring-navy-300',
}

export function Badge({ tone, children }: { tone: Tone; children: ReactNode }) {
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ${TONES[tone]}`}>
      {children}
    </span>
  )
}

export function Alert({ tone, icon, children }: { tone: Tone; icon?: ReactNode; children: ReactNode }) {
  return (
    <div role={tone === 'danger' ? 'alert' : 'status'} className={`flex gap-2 rounded-xl px-3 py-2.5 text-sm ring-1 ${TONES[tone]}`}>
      {icon && <span className="mt-0.5 shrink-0">{icon}</span>}
      <div>{children}</div>
    </div>
  )
}
