import { describe, expect, it } from 'vitest'
import { lowerBoundTrips, validateEngineInput } from './input'
import { createContext, simulatePlan } from './feasibility'
import { validatePlan, type PlanViolation } from './validate'
import { lineMatrix, makeInput, MIN, order, rng, T0 } from './testFixtures'
import type { EngineInput, Plan, TravelMatrix } from './types'

const codes = (v: PlanViolation[]) => v.map((x) => x.code)

function sevenOrders(settings: Partial<EngineInput['settings']> = {}) {
  const input = makeInput(
    Array.from({ length: 7 }, (_, i) => order(`p${i + 1}`, i + 1)),
    settings,
  )
  return { input, matrix: lineMatrix([0, 1, 2, 3, 4, 5, 6, 7]) }
}

const VALID_7: Plan = {
  trips: [
    ['p1', 'p2', 'p3'],
    ['p4', 'p5', 'p6'],
    ['p7'],
  ],
  unassigned: [],
}

describe('validateEngineInput', () => {
  it('aceita entrada válida', () => {
    expect(validateEngineInput(sevenOrders().input)).toEqual([])
  })
  it('recusa coordenadas inválidas, carga inválida, ids repetidos e excesso de pedidos (teste 12)', () => {
    const input = makeInput([
      order('a', 1, { location: { latitude: Number.NaN, longitude: 0 } }),
      order('a', 2),
      order('b', 3, { loadUnits: 0 }),
      order('c', 4, { recipientAvailableFrom: T0 + 100, deadline: T0 }),
    ])
    expect(validateEngineInput(input).map((i) => i.code)).toEqual([
      'invalid_location',
      'duplicate_order_id',
      'invalid_load',
      'window_after_deadline',
    ])
    const many = makeInput(Array.from({ length: 25 }, (_, i) => order(`p${i}`, i + 1)))
    expect(validateEngineInput(many).map((i) => i.code)).toContain('too_many_orders')
  })
})

describe('lowerBoundTrips', () => {
  it('pelo limite de pedidos: 7 com limite 3 → 3', () => {
    expect(lowerBoundTrips(sevenOrders().input.orders, 3, null)).toBe(3)
  })
  it('pela carga: 6,6,6,4,4,4 com limite 10 → 3 (o mínimo real é 4; a prova vem na 3.2)', () => {
    const orders = [6, 6, 6, 4, 4, 4].map((load, i) => order(`p${i}`, i + 1, { loadUnits: load }))
    expect(lowerBoundTrips(orders, 10, 10)).toBe(3)
  })
  it('pedido maior que o veículo não conta', () => {
    expect(lowerBoundTrips([order('a', 1, { loadUnits: 20 }), order('b', 2)], 3, 10)).toBe(1)
  })
})

describe('validatePlan — invariantes', () => {
  it('aceita um plano válido e devolve o cronograma recalculado', () => {
    const { input, matrix } = sevenOrders()
    const r = validatePlan(input, matrix, VALID_7)
    expect(r.violations).toEqual([])
    expect(r.ok).toBe(true)
    expect(r.schedule?.trips).toHaveLength(3)
  })

  it('pedido perdido, duplicado ou desconhecido (teste 13)', () => {
    const { input, matrix } = sevenOrders()
    const r = validatePlan(input, matrix, {
      trips: [
        ['p1', 'p2', 'p3'],
        ['p4', 'p5', 'p1'],
        ['x9'],
      ],
      unassigned: [],
    })
    expect(codes(r.violations)).toEqual(
      expect.arrayContaining(['unknown_order', 'missing_order', 'duplicate_order']),
    )
    expect(r.violations).toContainEqual({ code: 'missing_order', orderId: 'p6' })
    expect(r.violations).toContainEqual({ code: 'duplicate_order', orderId: 'p1' })
    expect(r.ok).toBe(false)
    expect(r.schedule).toBeNull()
  })

  it('viagem acima do limite de pedidos ou de carga, ou vazia (teste 14)', () => {
    const { input, matrix } = sevenOrders()
    const over = validatePlan(input, matrix, {
      trips: [
        ['p1', 'p2', 'p3', 'p4'],
        ['p5', 'p6', 'p7'],
        [],
      ],
      unassigned: [],
    })
    expect(codes(over.violations)).toEqual(expect.arrayContaining(['trip_over_order_limit', 'empty_trip']))

    const loaded = makeInput([order('a', 1, { loadUnits: 6 }), order('b', 2, { loadUnits: 6 })], {
      maxLoadUnits: 10,
    })
    const r = validatePlan(loaded, lineMatrix([0, 1, 2]), { trips: [['a', 'b']], unassigned: [] })
    expect(r.violations).toContainEqual({ code: 'trip_over_load_limit', trip: 0, load: 12 })
  })

  it('pedido maior que o veículo só pode ficar fora com o motivo certo (teste 18)', () => {
    const input = makeInput([order('grande', 1, { loadUnits: 20 }), order('ok', 2)], { maxLoadUnits: 10 })
    const matrix = lineMatrix([0, 1, 2])
    expect(
      validatePlan(input, matrix, {
        trips: [['ok']],
        unassigned: [{ orderId: 'grande', reason: 'EXCEEDS_VEHICLE_CAPACITY' }],
      }).ok,
    ).toBe(true)
    expect(codes(validatePlan(input, matrix, { trips: [['ok', 'grande']], unassigned: [] }).violations)).toContain(
      'oversized_order_in_trip',
    )
    const wrong = validatePlan(input, matrix, {
      trips: [['grande']],
      unassigned: [{ orderId: 'ok', reason: 'EXCEEDS_VEHICLE_CAPACITY' }],
    })
    expect(codes(wrong.violations)).toContain('unassigned_without_valid_reason')
  })

  it('regra R1: não aceita viagem extra que a capacidade não exige (testes 16a e 22)', () => {
    const five = makeInput(
      Array.from({ length: 5 }, (_, i) => order(`p${i}`, i + 1, { deadline: T0 + 5 * MIN })),
      { maxOrdersPerTrip: 5 },
    )
    const m = lineMatrix([0, 10, 20, 30, 40, 50])
    const split = validatePlan(five, m, {
      trips: [
        ['p0', 'p1'],
        ['p2', 'p3', 'p4'],
      ],
      unassigned: [],
    })
    expect(split.violations).toContainEqual({ code: 'trip_count_not_minimal', trips: 2, lowerBound: 1 })

    // Com limite de carga: duas viagens que caberiam numa só são recusadas.
    const loads = makeInput([order('a', 1, { loadUnits: 3 }), order('b', 2, { loadUnits: 3 })], {
      maxOrdersPerTrip: 3,
      maxLoadUnits: 10,
    })
    const merge = validatePlan(loads, lineMatrix([0, 1, 2]), { trips: [['a'], ['b']], unassigned: [] })
    expect(merge.violations).toContainEqual({ code: 'mergeable_trips', tripA: 0, tripB: 1 })
  })

  it('16c: 5 pedidos com limite 5 e prazos em conflito → 1 viagem válida, com atrasos visíveis', () => {
    const five = makeInput(
      Array.from({ length: 5 }, (_, i) => order(`p${i}`, i + 1, { deadline: T0 + 15 * MIN })),
      { maxOrdersPerTrip: 5 },
    )
    const r = validatePlan(five, lineMatrix([0, 10, 12, 14, 16, 18]), {
      trips: [['p0', 'p1', 'p2', 'p3', 'p4']],
      unassigned: [],
    })
    expect(r.ok).toBe(true)
    expect(r.schedule?.objective.trips).toBe(1)
    expect(r.schedule?.trips[0]?.requiresReturn).toBe(false)
    expect(r.schedule?.objective.lateCount).toBe(2) // chegam aos 16 e 18 min
    expect(r.schedule?.trips[0]?.stops.filter((s) => s.lateReason === 'unavoidable')).toHaveLength(2)
  })

  it('recusa cronograma adulterado: qualquer horário, total ou retorno diferente (teste 19)', () => {
    const { input, matrix } = sevenOrders()
    const honest = simulatePlan(createContext(input, matrix), VALID_7)
    expect(validatePlan(input, matrix, VALID_7, structuredClone(honest)).ok).toBe(true)

    const tamper: [string, (s: typeof honest) => void][] = [
      ['chegada', (s) => (s.trips[0]!.stops[1]!.arrival -= 60)],
      ['atraso', (s) => (s.trips[1]!.stops[0]!.latenessSeconds = 5)],
      ['retorno', (s) => (s.trips[2]!.requiresReturn = true)],
      ['total', (s) => (s.objective.totalDistanceMeters -= 1)],
      ['viagens', (s) => (s.objective.trips = 2)],
    ]
    for (const [name, mutate] of tamper) {
      const forged = structuredClone(honest)
      mutate(forged)
      const r = validatePlan(input, matrix, VALID_7, forged)
      expect(r.ok, name).toBe(false)
      expect(codes(r.violations), name).toEqual(['schedule_mismatch'])
    }
  })

  it('recusa matriz incompatível com os pontos', () => {
    const { input } = sevenOrders()
    expect(codes(validatePlan(input, lineMatrix([0, 1, 2]), VALID_7).violations)).toContain('invalid_matrix')
  })
})

describe('propriedade: planos aleatórios válidos sempre passam; corrompidos sempre falham (testes 13 e 14)', () => {
  function randomCase(seed: number): { input: EngineInput; matrix: TravelMatrix; plan: Plan } {
    const r = rng(seed)
    const n = 1 + Math.floor(r() * 24)
    const maxOrdersPerTrip = 1 + Math.floor(r() * 5)
    const orders = Array.from({ length: n }, (_, i) =>
      order(`p${i}`, i + 1, {
        deadline: r() < 0.5 ? T0 + Math.floor(r() * 120) * MIN : null,
        serviceSeconds: Math.floor(r() * 5) * MIN,
      }),
    )
    const input = makeInput(orders, { maxOrdersPerTrip, reloadSeconds: Math.floor(r() * 10) * MIN })
    const positions = [0, ...orders.map(() => Math.floor(r() * 40))]
    // embaralha e corta em viagens cheias (mínimo de viagens pelo limite de pedidos)
    const ids = orders.map((o) => o.id).sort(() => r() - 0.5)
    const trips: string[][] = []
    for (let i = 0; i < ids.length; i += maxOrdersPerTrip) trips.push(ids.slice(i, i + maxOrdersPerTrip))
    return { input, matrix: lineMatrix(positions), plan: { trips, unassigned: [] } }
  }

  it('500 casos', () => {
    for (let seed = 1; seed <= 500; seed++) {
      const { input, matrix, plan } = randomCase(seed)
      const ok = validatePlan(input, matrix, plan)
      expect(ok.violations, `seed ${seed}`).toEqual([])
      // invariantes conferidas diretamente no cronograma
      const ids = ok.schedule!.trips.flatMap((t) => t.stops.map((s) => s.orderId)).sort()
      expect(ids).toEqual(input.orders.map((o) => o.id).sort())
      for (const t of ok.schedule!.trips) {
        expect(t.orderCount).toBeLessThanOrEqual(input.settings.maxOrdersPerTrip)
        for (let i = 1; i < t.stops.length; i++) {
          expect(t.stops[i]!.arrival).toBeGreaterThanOrEqual(t.stops[i - 1]!.departure)
        }
      }

      // corrupção: some um pedido → sempre detectado
      const lost: Plan = { trips: plan.trips.map((t) => [...t]), unassigned: [] }
      lost.trips[lost.trips.length - 1]!.pop()
      if (lost.trips[lost.trips.length - 1]!.length === 0) lost.trips.pop()
      expect(validatePlan(input, matrix, lost).ok, `seed ${seed} perdido`).toBe(false)
    }
  })
})
