import type { GeocodeCandidate, GeocodeState } from '../geocoding/types'
import { addressChanged, pickOrderFields, type OrderDraft, type OrderFields } from '../orders/types'

/** Ponto de partida da análise (req. 2.2). */
export type Origin =
  | {
      source: 'gps'
      latitude: number
      longitude: number
      accuracyMeters: number
      capturedAt: string
      confirmed: boolean
    }
  | {
      source: 'manual'
      latitude: number
      longitude: number
      address: string
      confirmed: boolean
    }

export interface AnalysisDraft {
  /** Não é persistido: a localização deve ser capturada novamente a cada análise. */
  origin: Origin | null
  orders: OrderDraft[]
  nextSeq: number
}

export const EMPTY_DRAFT: AnalysisDraft = { origin: null, orders: [], nextSeq: 1 }

export type DraftAction =
  | { type: 'origin/set'; origin: Origin }
  | { type: 'origin/confirm' }
  | { type: 'origin/clear' }
  | { type: 'orders/add'; orders: OrderFields[] }
  | { type: 'orders/update'; localId: string; fields: OrderFields }
  | { type: 'orders/remove'; localId: string }
  | { type: 'orders/geocode'; localId: string; geocode: GeocodeState }
  | { type: 'orders/choose'; localId: string; candidate: GeocodeCandidate }
  | { type: 'draft/reset' }

let idCounter = 0
export function newLocalId(): string {
  return globalThis.crypto?.randomUUID?.() ?? `local-${Date.now()}-${++idCounter}`
}

export function draftReducer(state: AnalysisDraft, action: DraftAction): AnalysisDraft {
  switch (action.type) {
    case 'origin/set':
      return { ...state, origin: action.origin }
    case 'origin/confirm':
      return state.origin ? { ...state, origin: { ...state.origin, confirmed: true } } : state
    case 'origin/clear':
      return { ...state, origin: null }

    case 'orders/add': {
      const added = action.orders.map<OrderDraft>((fields, i) => ({
        ...pickOrderFields(fields),
        state: fields.state.trim().toUpperCase(),
        localId: newLocalId(),
        seq: state.nextSeq + i,
        geocode: { status: 'pending' },
      }))
      return { ...state, orders: [...state.orders, ...added], nextSeq: state.nextSeq + added.length }
    }

    case 'orders/update':
      return {
        ...state,
        orders: state.orders.map((o) => {
          if (o.localId !== action.localId) return o
          const fields = { ...pickOrderFields(action.fields), state: action.fields.state.trim().toUpperCase() }
          // Endereço alterado invalida a geocodificação anterior (req. 3.4).
          const geocode: GeocodeState = addressChanged(o, fields) ? { status: 'pending' } : o.geocode
          return { ...o, ...fields, geocode }
        }),
      }

    case 'orders/remove':
      return { ...state, orders: state.orders.filter((o) => o.localId !== action.localId) }

    case 'orders/geocode':
      return {
        ...state,
        orders: state.orders.map((o) => (o.localId === action.localId ? { ...o, geocode: action.geocode } : o)),
      }

    case 'orders/choose':
      return {
        ...state,
        orders: state.orders.map((o) =>
          o.localId === action.localId && o.geocode.status === 'ambiguous'
            ? { ...o, geocode: { status: 'validated', candidate: action.candidate, confirmedBy: 'user' } }
            : o,
        ),
      }

    case 'draft/reset':
      return EMPTY_DRAFT
  }
}

export interface Readiness {
  ready: boolean
  /** Motivos que impedem a análise, para exibição ao usuário. */
  blockers: string[]
  counts: { total: number; validated: number; pending: number; needsAttention: number }
}

/** A análise só pode começar com partida confirmada e todos os endereços validados (req. 3.4 / 4.3). */
export function getReadiness(draft: AnalysisDraft): Readiness {
  const total = draft.orders.length
  const validated = draft.orders.filter((o) => o.geocode.status === 'validated').length
  const pending = draft.orders.filter((o) => o.geocode.status === 'pending' || o.geocode.status === 'loading').length
  const needsAttention = total - validated - pending

  const blockers: string[] = []
  if (!draft.origin) blockers.push('Defina o ponto de partida.')
  else if (!draft.origin.confirmed) blockers.push('Confirme o ponto de partida.')
  if (total === 0) blockers.push('Adicione pelo menos um pedido.')
  if (pending > 0) blockers.push(`Valide ${pending === 1 ? '1 endereço pendente' : `${pending} endereços pendentes`}.`)
  if (needsAttention > 0) {
    blockers.push(
      `Resolva ${needsAttention === 1 ? '1 endereço que precisa' : `${needsAttention} endereços que precisam`} de atenção.`,
    )
  }

  return { ready: blockers.length === 0, blockers, counts: { total, validated, pending, needsAttention } }
}

// --- Persistência local da lista de pedidos -------------------------------
// Só os pedidos ficam na sessionStorage (somem ao fechar a aba). A partida
// nunca é guardada, para forçar nova captura a cada análise.

const STORAGE_KEY = 'routex:draft-orders:v1'

export function loadDraft(storage: Pick<Storage, 'getItem'> | undefined = globalThis.sessionStorage): AnalysisDraft {
  try {
    const raw = storage?.getItem(STORAGE_KEY)
    if (!raw) return EMPTY_DRAFT
    const parsed = JSON.parse(raw) as { orders?: OrderDraft[]; nextSeq?: number }
    if (!Array.isArray(parsed.orders)) return EMPTY_DRAFT
    const orders = parsed.orders.map((o) =>
      o.geocode?.status === 'loading' ? { ...o, geocode: { status: 'pending' } as GeocodeState } : o,
    )
    return { origin: null, orders, nextSeq: parsed.nextSeq ?? orders.length + 1 }
  } catch {
    return EMPTY_DRAFT
  }
}

export function saveDraft(draft: AnalysisDraft, storage: Pick<Storage, 'setItem'> | undefined = globalThis.sessionStorage) {
  try {
    storage?.setItem(STORAGE_KEY, JSON.stringify({ orders: draft.orders, nextSeq: draft.nextSeq }))
  } catch {
    // Armazenamento cheio ou bloqueado: o rascunho segue só em memória.
  }
}
