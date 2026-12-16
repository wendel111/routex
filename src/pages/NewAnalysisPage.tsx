import { useState } from 'react'
import { CheckCircle2, CircleDashed, ClipboardList, ClipboardPaste, MapPin, Map as MapIcon, PackagePlus, Plus, Route,
  ShieldCheck, Trash } from 'lucide-react'
import { Alert, Button, Sheet } from '../components/form'
import { Card, EmptyState, PageHeader } from '../components/ui'
import { useOnlineStatus } from '../hooks/useOnlineStatus'
import { useDraft } from '../features/analysis/DraftContext'
import { OriginPicker } from '../features/location/OriginPicker'
import { LocationMap, type MapPoint } from '../features/maps/LocationMap'
import { BatchImport } from '../features/orders/BatchImport'
import { OrderCard } from '../features/orders/OrderCard'
import { OrderForm } from '../features/orders/OrderForm'
import { EMPTY_ORDER_FIELDS, orderLabel, pickOrderFields } from '../features/orders/types'

type SheetState = { kind: 'add' } | { kind: 'edit'; localId: string } | { kind: 'batch' } | null

function Step({ n, title, icon, done, children }: { n: number; title: string; icon: React.ReactNode; done: boolean; children: React.ReactNode }) {
  return (
    <Card>
      <h2 className="mb-3 flex items-center gap-2 font-semibold text-navy-900">
        <span className={`flex size-7 items-center justify-center rounded-full text-sm ${done ? 'bg-ok-600 text-white' : 'bg-navy-900 text-white'}`}>
          {done ? <CheckCircle2 className="size-4" aria-hidden /> : n}
        </span>
        {icon}
        {title}
      </h2>
      {children}
    </Card>
  )
}

export function NewAnalysisPage() {
  const { draft, dispatch, readiness, validateOrders, validating } = useDraft()
  const online = useOnlineStatus()
  const [sheet, setSheet] = useState<SheetState>(null)

  const editingOrder = sheet?.kind === 'edit' ? draft.orders.find((o) => o.localId === sheet.localId) : undefined
  const toValidate = draft.orders.filter((o) => o.geocode.status === 'pending' || o.geocode.status === 'error').length
  const notConfigured = draft.orders.some((o) => o.geocode.status === 'error' && o.geocode.code === 'not_configured')

  const mapPoints: MapPoint[] = [
    ...(draft.origin?.confirmed
      ? [{ id: 'origin', latitude: draft.origin.latitude, longitude: draft.origin.longitude, label: 'Partida', kind: 'origin' as const }]
      : []),
    ...draft.orders.flatMap((o) =>
      o.geocode.status === 'validated'
        ? [{ id: o.localId, latitude: o.geocode.candidate.latitude, longitude: o.geocode.candidate.longitude,
            label: orderLabel(o), kind: 'order' as const, glyph: String(o.seq) }]
        : [],
    ),
  ]

  function clearAll() {
    if (window.confirm('Remover a partida e todos os pedidos desta análise?')) dispatch({ type: 'draft/reset' })
  }

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Nova análise" description="Informe o ponto de partida e os pedidos a entregar." />

      <Step n={1} title="Ponto de partida" icon={<MapPin className="size-5 text-navy-500" aria-hidden />} done={Boolean(draft.origin?.confirmed)}>
        <OriginPicker />
      </Step>

      <Step
        n={2}
        title={`Pedidos${draft.orders.length ? ` (${draft.orders.length})` : ''}`}
        icon={<ClipboardList className="size-5 text-navy-500" aria-hidden />}
        done={readiness.counts.total > 0 && readiness.counts.validated === readiness.counts.total}
      >
        <div className="grid grid-cols-2 gap-2">
          <Button variant="primary" icon={<Plus className="size-5" aria-hidden />} onClick={() => setSheet({ kind: 'add' })}>
            Adicionar
          </Button>
          <Button variant="secondary" icon={<ClipboardPaste className="size-5" aria-hidden />} onClick={() => setSheet({ kind: 'batch' })}>
            Colar vários
          </Button>
        </div>

        {draft.orders.length === 0 ? (
          <EmptyState icon={PackagePlus} title="Sem pedidos" description="Adicione endereços um a um ou cole vários de uma vez." />
        ) : (
          <>
            <ul className="mt-3 flex flex-col gap-2">
              {draft.orders.map((o) => (
                <OrderCard
                  key={o.localId}
                  order={o}
                  retryDisabled={!online || validating}
                  onEdit={() => setSheet({ kind: 'edit', localId: o.localId })}
                  onRemove={() => {
                    if (window.confirm(`Remover ${orderLabel(o)}?`)) dispatch({ type: 'orders/remove', localId: o.localId })
                  }}
                  onChoose={(candidate) => dispatch({ type: 'orders/choose', localId: o.localId, candidate })}
                  onRetry={() => void validateOrders([o.localId])}
                />
              ))}
            </ul>

            {notConfigured && (
              <Alert tone="danger">
                A validação de endereços precisa do servidor do ROUTEX (Supabase + chave do Google Maps), que ainda não
                está configurado neste ambiente.
              </Alert>
            )}

            {toValidate > 0 && (
              <Button
                variant="primary"
                className="mt-3 w-full"
                loading={validating}
                disabled={!online}
                icon={<ShieldCheck className="size-5" aria-hidden />}
                onClick={() => void validateOrders()}
              >
                {validating ? 'Validando endereços…' : `Validar ${toValidate === 1 ? '1 endereço' : `${toValidate} endereços`}`}
              </Button>
            )}
          </>
        )}
      </Step>

      {mapPoints.length > 0 && (
        <Card>
          <h2 className="mb-3 flex items-center gap-2 font-semibold text-navy-900">
            <MapIcon className="size-5 text-navy-500" aria-hidden /> Mapa
          </h2>
          <LocationMap points={mapPoints} className="h-72" />
        </Card>
      )}

      <Card>
        <h2 className="mb-2 font-semibold text-navy-900">Pronto para analisar?</h2>
        {readiness.ready ? (
          <p className="flex items-center gap-2 text-sm text-ok-700">
            <CheckCircle2 className="size-4" aria-hidden /> Partida confirmada e {readiness.counts.total}{' '}
            {readiness.counts.total === 1 ? 'endereço validado' : 'endereços validados'}.
          </p>
        ) : (
          <ul className="flex flex-col gap-1 text-sm text-navy-700">
            {readiness.blockers.map((b) => (
              <li key={b} className="flex items-center gap-2">
                <CircleDashed className="size-4 shrink-0 text-warn-600" aria-hidden /> {b}
              </li>
            ))}
          </ul>
        )}
        <Button variant="success" className="mt-3 w-full" disabled icon={<Route className="size-5" aria-hidden />}>
          Analisar rotas
        </Button>
        <p className="mt-1.5 text-center text-xs text-navy-500">O motor de otimização será liberado na Etapa 3.</p>
        {(draft.orders.length > 0 || draft.origin) && (
          <Button variant="danger" className="mt-2 w-full" icon={<Trash className="size-4" aria-hidden />} onClick={clearAll}>
            Limpar análise
          </Button>
        )}
      </Card>

      <Sheet open={sheet?.kind === 'add'} title="Novo pedido" onClose={() => setSheet(null)}>
        <OrderForm
          initial={EMPTY_ORDER_FIELDS}
          submitLabel="Adicionar pedido"
          onCancel={() => setSheet(null)}
          onSubmit={(fields) => {
            dispatch({ type: 'orders/add', orders: [fields] })
            setSheet(null)
          }}
        />
      </Sheet>

      <Sheet open={sheet?.kind === 'edit' && Boolean(editingOrder)} title={editingOrder ? `Editar ${orderLabel(editingOrder)}` : 'Editar'} onClose={() => setSheet(null)}>
        {editingOrder && (
          <OrderForm
            key={editingOrder.localId}
            initial={pickOrderFields(editingOrder)}
            submitLabel="Salvar alterações"
            onCancel={() => setSheet(null)}
            onSubmit={(fields) => {
              dispatch({ type: 'orders/update', localId: editingOrder.localId, fields })
              setSheet(null)
            }}
          />
        )}
      </Sheet>

      <Sheet open={sheet?.kind === 'batch'} title="Colar vários endereços" onClose={() => setSheet(null)}>
        <BatchImport
          onCancel={() => setSheet(null)}
          onConfirm={(orders) => {
            dispatch({ type: 'orders/add', orders })
            setSheet(null)
          }}
        />
      </Sheet>
    </div>
  )
}
