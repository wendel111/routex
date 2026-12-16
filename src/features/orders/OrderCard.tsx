import { AlertTriangle, CheckCircle2, Clock, Loader2, Package, Pencil, RotateCw, StickyNote, Trash2, XCircle } from 'lucide-react'
import { Badge, Button } from '../../components/form'
import { CandidateChoice } from '../geocoding/CandidateChoice'
import type { GeocodeCandidate, GeocodeState } from '../geocoding/types'
import { formatAddressLine, orderLabel, type OrderDraft } from './types'

function StatusBadge({ geocode }: { geocode: GeocodeState }) {
  switch (geocode.status) {
    case 'pending':
      return <Badge tone="neutral">Não validado</Badge>
    case 'loading':
      return (
        <Badge tone="info">
          <Loader2 className="size-3 animate-spin" aria-hidden /> Validando
        </Badge>
      )
    case 'validated':
      return (
        <Badge tone="ok">
          <CheckCircle2 className="size-3" aria-hidden /> Validado
        </Badge>
      )
    case 'ambiguous':
      return (
        <Badge tone="warn">
          <AlertTriangle className="size-3" aria-hidden /> Confirmar
        </Badge>
      )
    case 'not_found':
      return (
        <Badge tone="danger">
          <XCircle className="size-3" aria-hidden /> Não encontrado
        </Badge>
      )
    case 'error':
      return <Badge tone="danger">Erro na consulta</Badge>
  }
}

export function OrderCard({
  order,
  onEdit,
  onRemove,
  onChoose,
  onRetry,
  retryDisabled,
}: {
  order: OrderDraft
  onEdit: () => void
  onRemove: () => void
  onChoose: (candidate: GeocodeCandidate) => void
  onRetry: () => void
  retryDisabled?: boolean
}) {
  const g = order.geocode
  const border =
    g.status === 'validated' ? 'ring-ok-500/40' : g.status === 'ambiguous' ? 'ring-warn-500/50' :
    g.status === 'not_found' || g.status === 'error' ? 'ring-danger-500/40' : 'ring-navy-100'

  return (
    <li className={`rounded-2xl bg-white p-3 shadow-sm ring-1 ${border}`}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-navy-900">{orderLabel(order)}</span>
            <StatusBadge geocode={g} />
          </div>
          <p className="mt-0.5 text-sm text-navy-700">{formatAddressLine(order)}</p>

          <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-xs text-navy-500">
            {order.deadline && (
              <span className="flex items-center gap-1">
                <Clock className="size-3.5" aria-hidden /> até {order.deadline}
              </span>
            )}
            {order.availableFrom && (
              <span className="flex items-center gap-1">
                <Clock className="size-3.5" aria-hidden /> pronto às {order.availableFrom}
              </span>
            )}
            {order.capacityUnits !== 1 && (
              <span className="flex items-center gap-1">
                <Package className="size-3.5" aria-hidden /> {order.capacityUnits} unidades
              </span>
            )}
            {order.notes && (
              <span className="flex min-w-0 items-center gap-1" title={order.notes}>
                <StickyNote className="size-3.5 shrink-0" aria-hidden /> <span className="truncate">{order.notes}</span>
              </span>
            )}
          </div>
        </div>
        <div className="flex shrink-0">
          <button
            type="button"
            onClick={onEdit}
            className="flex size-11 items-center justify-center rounded-full text-navy-600 hover:bg-navy-100"
            aria-label={`Editar ${orderLabel(order)}`}
          >
            <Pencil className="size-5" aria-hidden />
          </button>
          <button
            type="button"
            onClick={onRemove}
            className="flex size-11 items-center justify-center rounded-full text-danger-600 hover:bg-danger-50"
            aria-label={`Remover ${orderLabel(order)}`}
          >
            <Trash2 className="size-5" aria-hidden />
          </button>
        </div>
      </div>

      {g.status === 'validated' && (
        <p className="mt-2 text-xs text-ok-700">
          Localizado: {g.candidate.formattedAddress}
          {g.confirmedBy === 'user' && ' (confirmado por você)'}
        </p>
      )}
      {g.status === 'ambiguous' && (
        <div className="mt-3 flex flex-col gap-2">
          <p className="text-sm text-warn-700">{g.reason}</p>
          <CandidateChoice candidates={g.candidates} onChoose={onChoose} />
        </div>
      )}
      {g.status === 'not_found' && (
        <p className="mt-2 text-sm text-danger-700">
          {g.reason}{' '}
          <button type="button" onClick={onEdit} className="font-semibold underline">
            Editar endereço
          </button>
        </p>
      )}
      {g.status === 'error' && (
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm text-danger-700">{g.message}</p>
          <Button variant="secondary" className="min-h-10 text-sm" disabled={retryDisabled} icon={<RotateCw className="size-4" aria-hidden />} onClick={onRetry}>
            Tentar novamente
          </Button>
        </div>
      )}
    </li>
  )
}
