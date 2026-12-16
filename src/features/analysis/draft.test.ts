import { describe, expect, it } from 'vitest'
import type { GeocodeCandidate } from '../geocoding/types'
import { EMPTY_ORDER_FIELDS, type OrderFields } from '../orders/types'
import { EMPTY_DRAFT, draftReducer, getReadiness, loadDraft, saveDraft, type AnalysisDraft } from './draft'

const fields: OrderFields = {
  ...EMPTY_ORDER_FIELDS,
  street: 'Rua A',
  number: '1',
  city: 'Campinas',
  state: 'sp',
}

const candidate: GeocodeCandidate = {
  formattedAddress: 'Rua A, 1',
  latitude: -22.9,
  longitude: -47.06,
  precision: 'exact',
  partialMatch: false,
  components: {},
}

function withOrders(n: number): AnalysisDraft {
  return draftReducer(EMPTY_DRAFT, { type: 'orders/add', orders: Array(n).fill(fields) })
}

describe('draftReducer', () => {
  it('adiciona pedidos com sequência, UF em maiúsculas e status pendente', () => {
    const d = withOrders(2)
    expect(d.orders.map((o) => o.seq)).toEqual([1, 2])
    expect(d.orders[0]).toMatchObject({ state: 'SP', geocode: { status: 'pending' } })
    expect(d.nextSeq).toBe(3)
  })

  it('não reaproveita sequência após remoção', () => {
    let d = withOrders(2)
    d = draftReducer(d, { type: 'orders/remove', localId: d.orders[1]!.localId })
    d = draftReducer(d, { type: 'orders/add', orders: [fields] })
    expect(d.orders.map((o) => o.seq)).toEqual([1, 3])
  })

  it('invalida a geocodificação quando o endereço muda, mas não quando só o prazo muda', () => {
    let d = withOrders(1)
    const id = d.orders[0]!.localId
    d = draftReducer(d, { type: 'orders/geocode', localId: id, geocode: { status: 'validated', candidate, confirmedBy: 'auto' } })

    d = draftReducer(d, { type: 'orders/update', localId: id, fields: { ...fields, deadline: '18:00' } })
    expect(d.orders[0]!.geocode.status).toBe('validated')

    d = draftReducer(d, { type: 'orders/update', localId: id, fields: { ...fields, number: '2' } })
    expect(d.orders[0]!.geocode.status).toBe('pending')
  })

  it('só permite escolher candidato de um endereço ambíguo', () => {
    let d = withOrders(1)
    const id = d.orders[0]!.localId
    d = draftReducer(d, { type: 'orders/choose', localId: id, candidate })
    expect(d.orders[0]!.geocode.status).toBe('pending')

    d = draftReducer(d, { type: 'orders/geocode', localId: id, geocode: { status: 'ambiguous', candidates: [candidate], reason: '' } })
    d = draftReducer(d, { type: 'orders/choose', localId: id, candidate })
    expect(d.orders[0]!.geocode).toMatchObject({ status: 'validated', confirmedBy: 'user' })
  })
})

describe('getReadiness', () => {
  it('bloqueia sem partida, sem pedidos', () => {
    expect(getReadiness(EMPTY_DRAFT).blockers).toEqual(['Defina o ponto de partida.', 'Adicione pelo menos um pedido.'])
  })

  it('bloqueia partida não confirmada e endereços não validados', () => {
    let d = withOrders(2)
    d = draftReducer(d, { type: 'orders/geocode', localId: d.orders[0]!.localId, geocode: { status: 'not_found', reason: '' } })
    d = draftReducer(d, {
      type: 'origin/set',
      origin: { source: 'gps', latitude: 0, longitude: 0, accuracyMeters: 5, capturedAt: '', confirmed: false },
    })
    const r = getReadiness(d)
    expect(r.ready).toBe(false)
    expect(r.counts).toEqual({ total: 2, validated: 0, pending: 1, needsAttention: 1 })
    expect(r.blockers).toHaveLength(3)
  })

  it('libera com partida confirmada e todos validados', () => {
    let d = withOrders(1)
    d = draftReducer(d, { type: 'orders/geocode', localId: d.orders[0]!.localId, geocode: { status: 'validated', candidate, confirmedBy: 'auto' } })
    d = draftReducer(d, { type: 'origin/set', origin: { source: 'manual', latitude: 0, longitude: 0, address: 'x', confirmed: false } })
    d = draftReducer(d, { type: 'origin/confirm' })
    expect(getReadiness(d)).toMatchObject({ ready: true, blockers: [] })
  })
})

describe('persistência do rascunho', () => {
  it('guarda pedidos mas nunca a partida, e retoma consultas interrompidas como pendentes', () => {
    const mem = new Map<string, string>()
    const storage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v) }
    let d = withOrders(1)
    d = draftReducer(d, { type: 'orders/geocode', localId: d.orders[0]!.localId, geocode: { status: 'loading' } })
    d = draftReducer(d, { type: 'origin/set', origin: { source: 'manual', latitude: 1, longitude: 1, address: 'x', confirmed: true } })
    saveDraft(d, storage)

    const loaded = loadDraft(storage)
    expect(loaded.origin).toBeNull()
    expect(loaded.orders[0]!.geocode.status).toBe('pending')
    expect(loaded.nextSeq).toBe(2)
  })
})
