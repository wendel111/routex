import { describe, expect, it } from 'vitest'
import { compareObjectives, createContext, simulatePlan, simulateTrip } from './feasibility'
import { buildPointIndex, matrixElements, validateMatrix } from './matrix'
import { lineMatrix, makeInput, MIN, order, T0 } from './testFixtures'
import type { Objective } from './types'

describe('matriz', () => {
  it('pedidos no mesmo endereço compartilham um ponto', () => {
    const input = makeInput([order('a', 1), order('b', 1), order('c', 2)])
    const idx = buildPointIndex(input)
    expect(idx.points).toHaveLength(3)
    expect(idx.pointOf.get('a')).toBe(idx.pointOf.get('b'))
    expect(matrixElements(idx.points.length)).toBe(9)
  })

  it('24 pedidos distintos cabem no limite de 625 elementos', () => {
    const input = makeInput(Array.from({ length: 24 }, (_, i) => order(`p${i}`, i + 1)))
    expect(matrixElements(buildPointIndex(input).points.length)).toBe(625)
  })

  it('recusa matriz com tamanho errado, negativa ou diagonal não nula', () => {
    expect(validateMatrix(lineMatrix([0, 5]), 2)).toEqual([])
    expect(validateMatrix(lineMatrix([0, 5]), 3)).not.toEqual([])
    const bad = lineMatrix([0, 5])
    bad.durations[0]![1] = -1
    bad.distances[1]![1] = 3
    expect(validateMatrix(bad, 2)).toHaveLength(2)
  })
})

describe('simulateTrip', () => {
  it('soma deslocamentos e volta à origem só quando pedido', () => {
    const input = makeInput([order('a', 1), order('b', 2)])
    const ctx = createContext(input, lineMatrix([0, 10, 25]))
    const open = simulateTrip(ctx, ['a', 'b'], T0, false)
    expect(open.stops.map((s) => s.arrival - T0)).toEqual([10 * MIN, 25 * MIN])
    expect(open.end - T0).toBe(25 * MIN)
    expect(open.returnDurationSeconds).toBe(0)

    const closed = simulateTrip(ctx, ['a', 'b'], T0, true)
    expect(closed.returnDurationSeconds).toBe(25 * MIN)
    expect(closed.end - T0).toBe(50 * MIN)
    expect(closed.totalDistanceMeters).toBe(50_000)
  })

  it('espera o cliente ficar disponível e soma o tempo de atendimento (teste 17)', () => {
    const input = makeInput(
      [order('a', 1, { recipientAvailableFrom: T0 + 30 * MIN, serviceSeconds: 5 * MIN }), order('b', 2)],
      { defaultServiceSeconds: 2 * MIN },
    )
    const ctx = createContext(input, lineMatrix([0, 10, 15]))
    const trip = simulateTrip(ctx, ['a', 'b'], T0, false)
    const [a, b] = trip.stops
    expect(a?.arrival).toBe(T0 + 10 * MIN)
    expect(a?.waitingSeconds).toBe(20 * MIN)
    expect(a?.serviceStart).toBe(T0 + 30 * MIN)
    expect(a?.departure).toBe(T0 + 35 * MIN) // atendimento próprio de 5 min
    expect(b?.arrival).toBe(T0 + 40 * MIN)
    expect(b?.serviceSeconds).toBe(2 * MIN) // padrão das configurações
    expect(trip.end).toBe(T0 + 42 * MIN)
  })

  it('o prazo vale para a chegada e classifica atraso inevitável x conflito (testes 6 e 9)', () => {
    const input = makeInput([
      order('longe', 1, { deadline: T0 + 20 * MIN }), // 30 min direto: inevitável
      order('perto', 2, { deadline: T0 + 10 * MIN }), // 5 min direto, mas fica depois do outro
    ])
    const ctx = createContext(input, lineMatrix([0, 30, 5]))
    const trip = simulateTrip(ctx, ['longe', 'perto'], T0, false)
    const [longe, perto] = trip.stops
    expect(longe?.latenessSeconds).toBe(10 * MIN)
    expect(longe?.lateReason).toBe('unavoidable')
    expect(perto?.arrival).toBe(T0 + 55 * MIN)
    expect(perto?.latenessSeconds).toBe(45 * MIN)
    expect(perto?.lateReason).toBe('conflict')
  })

  it('chegar exatamente no prazo não é atraso', () => {
    const input = makeInput([order('a', 1, { deadline: T0 + 10 * MIN })])
    const trip = simulateTrip(createContext(input, lineMatrix([0, 10])), ['a'], T0, false)
    expect(trip.stops[0]?.latenessSeconds).toBe(0)
    expect(trip.stops[0]?.lateReason).toBeNull()
  })

  it('pedidos no mesmo endereço: deslocamento zero entre eles', () => {
    const input = makeInput([order('a', 1), order('b', 1)])
    const trip = simulateTrip(createContext(input, lineMatrix([0, 10])), ['a', 'b'], T0, false)
    expect(trip.stops[1]?.legDurationSeconds).toBe(0)
  })
})

describe('simulatePlan — viagens em sequência com retorno (regra R1)', () => {
  it('7 pedidos em 3 viagens: as duas primeiras voltam, a última não (teste 1)', () => {
    const orders = Array.from({ length: 7 }, (_, i) => order(`p${i + 1}`, i + 1))
    const input = makeInput(orders, { reloadSeconds: 3 * MIN })
    const ctx = createContext(input, lineMatrix([0, 1, 2, 3, 4, 5, 6, 7]))
    const s = simulatePlan(ctx, {
      trips: [
        ['p1', 'p2', 'p3'],
        ['p4', 'p5', 'p6'],
        ['p7'],
      ],
      unassigned: [],
    })
    expect(s.trips.map((t) => t.requiresReturn)).toEqual([true, true, false])
    const [t1, t2, t3] = s.trips
    expect(t1?.end).toBe(T0 + 6 * MIN) // 3 min ida + 3 min volta
    expect(t2?.departure).toBe(T0 + 9 * MIN) // + 3 min de recarga
    expect(t2?.returnDurationSeconds).toBe(6 * MIN)
    expect(t3?.departure).toBe((t2?.end ?? 0) + 3 * MIN)
    expect(t3?.returnDurationSeconds).toBe(0)
    expect(s.objective.trips).toBe(3)
    expect(s.objective.totalDurationSeconds).toBe(s.end - T0)
  })

  it('uma viagem só nunca volta à origem (teste 16a)', () => {
    const input = makeInput([order('a', 1), order('b', 2)], { maxOrdersPerTrip: 5 })
    const s = simulatePlan(createContext(input, lineMatrix([0, 5, 8])), { trips: [['a', 'b']], unassigned: [] })
    expect(s.trips[0]?.requiresReturn).toBe(false)
  })

  it('o retorno atrasa a viagem seguinte e isso aparece no prazo', () => {
    const input = makeInput([order('a', 1), order('b', 2, { deadline: T0 + 15 * MIN })], { maxOrdersPerTrip: 1 })
    const ctx = createContext(input, lineMatrix([0, 10, 5]))
    const s = simulatePlan(ctx, { trips: [['a'], ['b']], unassigned: [] })
    // a: ida 10 + volta 10 = 20; b sai às 20 e chega às 25 → 10 min de atraso por conflito
    expect(s.trips[1]?.stops[0]?.latenessSeconds).toBe(10 * MIN)
    expect(s.trips[1]?.stops[0]?.lateReason).toBe('conflict')
    expect(s.objective).toMatchObject({ lateCount: 1, totalLatenessSeconds: 10 * MIN })
  })
})

describe('compareObjectives — hierarquia R1', () => {
  const base: Objective = {
    trips: 2,
    lateCount: 1,
    totalLatenessSeconds: 600,
    totalDurationSeconds: 3600,
    totalDistanceMeters: 10_000,
  }
  it('menos viagens vence mesmo com mais atrasos (o motor não cria viagem para reduzir atraso)', () => {
    expect(compareObjectives({ ...base, trips: 1, lateCount: 3 }, base)).toBeLessThan(0)
  })
  it('com o mesmo número de viagens, menos atrasados vence', () => {
    expect(compareObjectives({ ...base, lateCount: 0, totalDurationSeconds: 9999 }, base)).toBeLessThan(0)
  })
  it('depois atraso total, duração e distância, nessa ordem', () => {
    expect(compareObjectives({ ...base, totalLatenessSeconds: 1, totalDurationSeconds: 9999 }, base)).toBeLessThan(0)
    expect(compareObjectives({ ...base, totalDurationSeconds: 1, totalDistanceMeters: 99_999 }, base)).toBeLessThan(0)
    expect(compareObjectives({ ...base, totalDistanceMeters: 1 }, base)).toBeLessThan(0)
    expect(compareObjectives(base, { ...base })).toBe(0)
  })
})
