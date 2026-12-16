import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'

export function PageHeader({ title, description }: { title: string; description?: string }) {
  return (
    <div className="mb-5">
      <h1 className="text-2xl font-bold text-navy-900">{title}</h1>
      {description && <p className="mt-1 text-navy-600">{description}</p>}
    </div>
  )
}

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <section className={`rounded-2xl bg-white p-4 shadow-sm ring-1 ring-navy-100 ${className}`}>{children}</section>
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon: LucideIcon
  title: string
  description: string
  action?: ReactNode
}) {
  return (
    <div className="flex flex-col items-center gap-3 px-4 py-8 text-center">
      <span className="flex size-12 items-center justify-center rounded-full bg-navy-50 text-navy-500">
        <Icon className="size-6" aria-hidden />
      </span>
      <div>
        <p className="font-semibold text-navy-900">{title}</p>
        <p className="mt-1 text-sm text-navy-600">{description}</p>
      </div>
      {action}
    </div>
  )
}

/** Indica telas cuja funcionalidade pertence a uma etapa futura do roadmap. */
export function UpcomingNotice({ stage, children }: { stage: string; children: ReactNode }) {
  return (
    <p className="rounded-xl bg-warn-50 px-4 py-3 text-sm text-warn-700 ring-1 ring-warn-500/30">
      <strong className="font-semibold">Em construção — {stage}.</strong> {children}
    </p>
  )
}
