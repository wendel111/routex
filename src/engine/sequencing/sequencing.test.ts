import { describe, expect, it } from 'vitest'
import { createContext, simulateTrip, type EngineContext } from '../feasibility'
import { travel } from '../matrix'
import { lineMatrix, makeInput, MIN, order, rng, T0 } from '../testFixtures'
import type { TravelMatrix } from '../types'
import { exactSequence, EXACT_MAX_STOPS } from './exact'
import { heuristicSequence } from './localSearch'
import { sequenceTrip } from './index'
import { compareTripObjectives, evaluateOrder, stopData, type TripObjective } from './tripObjective'

/* ------------------------------------------------------------------ apoio */

/** Instância aleatória: pontos no plano, tempos assimétricos, prazos, janelas e atendimento. */
function randomInstance(seed: number, n: number): { ctx: EngineContext; ids: string[] } {
  const r = rng(seed)
  const pts = Array.from({ length: n + 1 }, () => ({ x: r() * 20, y: r() * 20 }))
  const durations = pts.map((a, i) =>
    pts.map((b, j) => (i === j ? 0 : Math.round((Math.hypot(a.x - b.x, a.y - b.y) + r() * 3) * MIN))),
  )
  const distances = pts.map((a, i) => pts.map((b, j) => (i === j ? 0 : Math.round(Math.hypot(a.x - b.x, a.y - b.y) * 400))))
  const matrix: TravelMatrix = { size: n + 1, durations, distances }
  const orders = Array.from({ length: n }, (_, i) => {
    const deadline = r() < 0.6 ? T0 + Math.floor(10 + r() * 80) * MIN : null
    const opens = r() < 0.3 ? T0 + Math.floor(r() * 60) * MIN : null
    return order(`p${i}`, i + 1, {
      deadline,
      recipientAvailableFrom: opens !== null && deadline !== null && opens > deadline ? deadline : opens,
      serviceSeconds: Math.floor(r() * 4) * MIN,
    })
  })
  return { ctx: createContext(makeInput(orders), matrix), ids: orders.map((o) => o.id) }
}

/** Força bruta independente: percorre TODAS as ordens, com cálculo incremental. */
function bruteForce(ctx: EngineContext, ids: string[], departure: number, closed: boolean): TripObjective {
  const stops = stopData(ctx, ids)
  const n = stops.length
  const used = new Array<boolean>(n).fill(false)
  let best: TripObjective | null = null
  const dfs = (depth: number, at: number, clock: number, late: number, lateSum: number, dist: number) => {
    if (depth === n) {
      const back = closed ? travel(ctx.matrix, at, 0) : { duration: 0, distance: 0 }
      const obj = { lateCount: late, totalLatenessSeconds: lateSum, end: clock + back.duration, distanceMeters: dist + back.distance }
      if (!best || compareTripObjectives(obj, best) < 0) best = obj
      return
    }
    for (let k = 0; k < n; k++) {
      if (used[k]) continue
      const s = stops[k]!
      const leg = travel(ctx.matrix, at, s.point)
      const arrival = clock + leg.duration
      const l = arrival > s.deadline ? arrival - s.deadline : 0
      used[k] = true
      dfs(depth + 1, s.point, Math.max(arrival, s.opens) + s.service, late + (l > 0 ? 1 : 0), lateSum + l, dist + leg.distance)
      used[k] = false
    }
  }
  dfs(0, 0, departure, 0, 0, 0)
  return best!
}

/** Held-Karp CONVENCIONAL: guarda só o menor horário por (conjunto, última). Referência do teste 28. */
function conventionalHeldKarp(ctx: EngineContext, ids: string[], departure: number, closed: boolean): TripObjective {
  const stops = stopData(ctx, ids)
  const n = stops.length
  type L = { tau: number; late: number; sum: number; dist: number }
  const table = new Map<number, L>()
  const key = (mask: number, j: number) => mask * n + j
  const step = (from: L | null, fromPoint: number, j: number): L => {
    const s = stops[j]!
    const leg = travel(ctx.matrix, fromPoint, s.point)
    const arrival = (from?.tau ?? departure) + leg.duration
    const l = arrival > s.deadline ? arrival - s.deadline : 0
    return {
      tau: Math.max(arrival, s.opens) + s.service,
      late: (from?.late ?? 0) + (l > 0 ? 1 : 0),
      sum: (from?.sum ?? 0) + l,
      dist: (from?.dist ?? 0) + leg.distance,
    }
  }
  for (let j = 0; j < n; j++) table.set(key(1 << j, j), step(null, 0, j))
  for (let mask = 1; mask < 1 << n; mask++) {
    for (let i = 0; i < n; i++) {
      const cur = table.get(key(mask, i))
      if (!cur) continue
      for (let j = 0; j < n; j++) {
        if (mask & (1 << j)) continue
        const next = step(cur, stops[i]!.point, j)
        const k = key(mask | (1 << j), j)
        const old = table.get(k)
        if (!old || next.tau < old.tau) table.set(k, next)
      }
    }
  }
  let best: TripObjective | null = null
  for (let j = 0; j < n; j++) {
    const l = table.get(key((1 << n) - 1, j))!
    const back = closed ? travel(ctx.matrix, stops[j]!.point, 0) : { duration: 0, distance: 0 }
    const obj = { lateCount: l.late, totalLatenessSeconds: l.sum, end: l.tau + back.duration, distanceMeters: l.dist + back.distance }
    if (!best || compareTripObjectives(obj, best) < 0) best = obj
  }
  return best!
}

/** O objetivo informado tem de bater com o cronograma oficial (simulateTrip). */
function expectConsistent(ctx: EngineContext, orderIds: string[], departure: number, closed: boolean, obj: TripObjective) {
  const trip = simulateTrip(ctx, orderIds, departure, closed)
  const late = trip.stops.filter((s) => s.latenessSeconds > 0)
  expect(obj).toEqual({
    lateCount: late.length,
    totalLatenessSeconds: late.reduce((a, s) => a + s.latenessSeconds, 0),
    end: trip.end,
    distanceMeters: trip.totalDistanceMeters,
  })
}

/* ------------------------------------------------------------------ testes */

describe('DP exata com rótulos de Pareto', () => {
  it('teste 28: o Held-Karp convencional erra com prazos; a DP com rótulos não', () => {
    let conventionalFailures = 0
    let firstFailingSeed = 0
    for (let seed = 1; seed <= 400; seed++) {
      const { ctx, ids } = randomInstance(seed, 6)
      const truth = bruteForce(ctx, ids, T0, false)
      const labeled = exactSequence(ctx, ids, T0, false)!
      expect(labeled.objective, `seed ${seed}`).toEqual(truth)
      if (compareTripObjectives(conventionalHeldKarp(ctx, ids, T0, false), truth) > 0) {
        conventionalFailures++
        firstFailingSeed ||= seed
      }
    }
    // Documenta por que os rótulos são necessários: o método convencional perde soluções.
    expect(conventionalFailures, `primeira falha na seed ${firstFailingSeed}`).toBeGreaterThan(0)
  })

  it('teste 29: igual à força bruta em 2.000 casos de até 8 paradas (aberto e fechado)', () => {
    for (let seed = 1; seed <= 2000; seed++) {
      const n = 1 + (seed % 8)
      const closed = seed % 2 === 0
      const { ctx, ids } = randomInstance(10_000 + seed, n)
      const result = exactSequence(ctx, ids, T0, closed)
      expect(result, `seed ${seed}`).not.toBeNull()
      expect(result!.objective, `seed ${seed}`).toEqual(bruteForce(ctx, ids, T0, closed))
      expectConsistent(ctx, result!.order.map((k) => ids[k]!), T0, closed, result!.objective)
    }
  })

  it('teste 30: igual à força bruta com 9 e 10 paradas (30 casos)', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const n = seed <= 20 ? 9 : 10
      const closed = seed % 2 === 1
      const { ctx, ids } = randomInstance(50_000 + seed, n)
      const result = exactSequence(ctx, ids, T0, closed)
      expect(result, `seed ${seed}`).not.toBeNull()
      expect(result!.objective, `seed ${seed}`).toEqual(bruteForce(ctx, ids, T0, closed))
    }
  }, 120_000)

  it('teste 31: a melhor ordem fechada pode ser diferente da aberta', () => {
    // A fica longe da origem na volta; B fica perto. Ida: O→A 5, O→B 6, A↔B 5.
    const m = lineMatrix([0, 0, 0])
    const set = (i: number, j: number, minutes: number) => (m.durations[i]![j] = minutes * MIN)
    set(0, 1, 5); set(0, 2, 6); set(1, 2, 5); set(2, 1, 5); set(1, 0, 2); set(2, 0, 20)
    // pontos: 1 = A, 2 = B → retorno A→O 2 min, B→O 20 min
    const ctx = createContext(makeInput([order('A', 1), order('B', 2)]), m)
    const open = sequenceTrip(ctx, ['A', 'B'], T0, false)
    const closed = sequenceTrip(ctx, ['A', 'B'], T0, true)
    expect(open.orderIds).toEqual(['A', 'B']) // 5 + 5 = 10 min
    expect(closed.orderIds).toEqual(['B', 'A']) // 6 + 5 + 2 = 13 min (A,B,O daria 30)
    expect(open.proof).toBe('exact')
    expect(closed.objective).toEqual(bruteForce(ctx, ['A', 'B'], T0, true))
  })

  it('espera pelo cliente entra na decisão: evita esperar se outra ordem não atrasa ninguém (teste 17)', () => {
    // A abre só aos 30 min; B está no caminho e não tem restrição.
    const ctx = createContext(
      makeInput([order('A', 1, { recipientAvailableFrom: T0 + 30 * MIN }), order('B', 2)]),
      lineMatrix([0, 10, 15]),
    )
    const r = sequenceTrip(ctx, ['A', 'B'], T0, false)
    // A,B: espera 20 em A, termina aos 35. B,A: B aos 15, A aos 20 + espera 10 → 30.
    expect(r.orderIds).toEqual(['B', 'A'])
    expect(r.objective.end).toBe(T0 + 30 * MIN)
  })

  it('tempo de atendimento muda a ordem por causa de prazo (teste 9)', () => {
    const build = (service: number) =>
      createContext(
        makeInput([order('A', 1, { serviceSeconds: service * MIN }), order('B', 2, { deadline: T0 + 25 * MIN })]),
        lineMatrix([0, 10, 20]),
      )
    expect(sequenceTrip(build(0), ['A', 'B'], T0, false).orderIds).toEqual(['A', 'B'])
    // Com 10 min de atendimento em A, passar por A antes atrasaria B (chegaria aos 30).
    expect(sequenceTrip(build(10), ['A', 'B'], T0, false).orderIds).toEqual(['B', 'A'])
  })

  it('teste 32: limite de rótulos excedido → heurística marcada como tal, resultado válido', () => {
    const { ctx, ids } = randomInstance(777, 8)
    const exact = exactSequence(ctx, ids, T0, true, { maxLabelsPerState: 256, maxTotalLabels: 5 })
    expect(exact).toBeNull()
    const r = sequenceTrip(ctx, ids, T0, true, { exactLimits: { maxLabelsPerState: 256, maxTotalLabels: 5 } })
    expect(r.proof).toBe('heuristic')
    expect([...r.orderIds].sort()).toEqual([...ids].sort())
    expectConsistent(ctx, r.orderIds, T0, true, r.objective)
  })

  it('teste 33: desempenho com 10 paradas (rótulos e tempo medidos)', () => {
    let maxLabels = 0
    let maxMs = 0
    for (let seed = 1; seed <= 20; seed++) {
      const { ctx, ids } = randomInstance(90_000 + seed, EXACT_MAX_STOPS)
      const start = performance.now()
      const r = exactSequence(ctx, ids, T0, seed % 2 === 0)
      maxMs = Math.max(maxMs, performance.now() - start)
      expect(r, `seed ${seed}`).not.toBeNull()
      maxLabels = Math.max(maxLabels, r!.labels)
    }
    console.info(`[teste 33] 10 paradas: até ${maxLabels} rótulos, até ${maxMs.toFixed(1)} ms (Node, máquina de desenvolvimento)`)
    expect(maxLabels).toBeLessThan(500_000)
    expect(maxMs).toBeLessThan(1000)
  })

  it('acima de 10 paradas nunca é chamado de exato', () => {
    const { ctx, ids } = randomInstance(4242, 11)
    expect(exactSequence(ctx, ids, T0, false)).toBeNull()
    const r = sequenceTrip(ctx, ids, T0, false)
    expect(r.proof).toBe('heuristic')
    expectConsistent(ctx, r.orderIds, T0, false, r.objective)
  })
})

describe('heurística 2-opt / Or-opt', () => {
  it('é determinística, respeita o orçamento e devolve ordem válida', () => {
    const { ctx, ids } = randomInstance(31337, 18)
    const a = heuristicSequence(ctx, ids, T0, true, 500)
    const b = heuristicSequence(ctx, ids, T0, true, 500)
    expect(a).toEqual(b)
    expect(a.evaluations).toBeLessThanOrEqual(500)
    expect([...a.order].sort((x, y) => x - y)).toEqual(ids.map((_, i) => i))
  })

  it('nunca é pior que os pontos de partida (vizinho mais próximo e prazo mais cedo)', () => {
    for (let seed = 1; seed <= 50; seed++) {
      const { ctx, ids } = randomInstance(70_000 + seed, 12)
      const stops = stopData(ctx, ids)
      const h = heuristicSequence(ctx, ids, T0, false)
      const edd = stops
        .map((s, i) => ({ i, d: s.deadline, o: s.opens }))
        .sort((x, y) => x.d - y.d || x.o - y.o || x.i - y.i)
        .map((x) => x.i)
      expect(compareTripObjectives(h.objective, evaluateOrder(ctx, stops, edd, T0, false))).toBeLessThanOrEqual(0)
    }
  })

  it('qualidade medida contra a força bruta em até 8 paradas', () => {
    let equal = 0
    let total = 0
    let extraLate = 0
    for (let seed = 1; seed <= 300; seed++) {
      const { ctx, ids } = randomInstance(20_000 + seed, 4 + (seed % 5))
      const truth = bruteForce(ctx, ids, T0, false)
      const h = heuristicSequence(ctx, ids, T0, false).objective
      total++
      if (compareTripObjectives(h, truth) === 0) equal++
      extraLate += h.lateCount - truth.lateCount
      expect(compareTripObjectives(h, truth)).toBeGreaterThanOrEqual(0) // nunca "melhor" que o ótimo
    }
    console.info(`[heurística] igual ao ótimo em ${equal}/${total} casos; atrasados a mais no total: ${extraLate}`)
  })
})
