import { travel } from '../matrix'
import type { EngineContext } from '../feasibility'
import { stopData, type StopData, type TripObjective, compareTripObjectives } from './tripObjective'

/**
 * Ordem EXATA das paradas de uma viagem (até 10 paradas) por programação
 * dinâmica com rótulos de Pareto — não é o Held-Karp convencional.
 *
 * Estado (S, j): conjunto S de paradas visitadas, terminando em j.
 * Rótulo: (τ = saída de j, nº de atrasados, atraso total, distância).
 * O rótulo X domina Y se todos os quatro componentes de X são <= os de Y.
 *
 * Por que é exato:
 *  1. Os tempos da matriz são fixos e o atendimento começa em
 *     max(chegada, disponibilidade do cliente); logo sair mais tarde de j
 *     nunca antecipa nenhuma chegada futura. Atrasos futuros, fim da viagem e
 *     nº de atrasados futuros são não decrescentes em τ; a distância futura
 *     não depende de τ.
 *  2. Trocar o começo de uma solução que passa por Y pelo começo de X (que
 *     domina Y) não piora nenhum componente; portanto descartar apenas
 *     rótulos dominados nunca perde a solução ótima.
 *  3. Não há horário-limite final do cliente e o prazo só pune chegada tardia,
 *     então esperar além da abertura nunca ajuda: basta o início mais cedo.
 *  4. Caminho aberto/fechado só muda o encerramento, aplicado no fim.
 *
 * "Exato" significa: a melhor ordem em relação a este modelo (tempos fixos da
 * matriz, sem trânsito em tempo real). Se algum limite de rótulos for
 * excedido, a função devolve `null` e quem chamou usa a heurística, nunca
 * chamando o resultado de exato.
 */

export const EXACT_MAX_STOPS = 10
export const DEFAULT_MAX_LABELS_PER_STATE = 256
export const DEFAULT_MAX_TOTAL_LABELS = 500_000

export interface ExactLimits {
  maxLabelsPerState: number
  maxTotalLabels: number
}

export interface ExactResult {
  /** Índices das paradas na ordem ótima. */
  order: number[]
  objective: TripObjective
  labels: number
}

interface Label {
  tau: number
  nLate: number
  sumLate: number
  dist: number
  stop: number
  parent: Label | null
}

function dominates(a: Label, b: Label): boolean {
  return a.tau <= b.tau && a.nLate <= b.nLate && a.sumLate <= b.sumLate && a.dist <= b.dist
}

class LimitExceeded extends Error {}

/**
 * Insere `label` no conjunto de Pareto do estado. Mantém o conjunto sem
 * rótulos dominados; em empate total, fica o que chegou primeiro (determinístico).
 */
function insert(set: Label[], label: Label, limits: ExactLimits, counter: { total: number }): Label[] {
  for (const existing of set) if (dominates(existing, label)) return set
  const kept = set.filter((existing) => !dominates(label, existing))
  kept.push(label)
  if (kept.length > limits.maxLabelsPerState) throw new LimitExceeded()
  counter.total++
  if (counter.total > limits.maxTotalLabels) throw new LimitExceeded()
  return kept
}

function extend(ctx: EngineContext, from: Label | null, fromPoint: number, s: StopData, stop: number, departure: number): Label {
  const leg = travel(ctx.matrix, fromPoint, s.point)
  const tau0 = from ? from.tau : departure
  const arrival = tau0 + leg.duration
  const late = arrival > s.deadline ? arrival - s.deadline : 0
  return {
    tau: Math.max(arrival, s.opens) + s.service,
    nLate: (from?.nLate ?? 0) + (late > 0 ? 1 : 0),
    sumLate: (from?.sumLate ?? 0) + late,
    dist: (from?.dist ?? 0) + leg.distance,
    stop,
    parent: from,
  }
}

export function exactSequence(
  ctx: EngineContext,
  orderIds: readonly string[],
  departure: number,
  closed: boolean,
  limits: ExactLimits = { maxLabelsPerState: DEFAULT_MAX_LABELS_PER_STATE, maxTotalLabels: DEFAULT_MAX_TOTAL_LABELS },
): ExactResult | null {
  const n = orderIds.length
  if (n === 0) return { order: [], objective: { lateCount: 0, totalLatenessSeconds: 0, end: departure, distanceMeters: 0 }, labels: 0 }
  if (n > EXACT_MAX_STOPS) return null

  const stops = stopData(ctx, orderIds)
  const full = (1 << n) - 1
  // labels[mask * n + j]
  const table: (Label[] | undefined)[] = new Array((full + 1) * n)
  const counter = { total: 0 }

  try {
    for (let j = 0; j < n; j++) {
      const s = stops[j]!
      table[(1 << j) * n + j] = insert([], extend(ctx, null, 0, s, j, departure), limits, counter)
    }
    // Máscaras em ordem crescente: todo subconjunto é processado antes dos que o contêm.
    for (let mask = 1; mask <= full; mask++) {
      for (let i = 0; i < n; i++) {
        const set = table[mask * n + i]
        if (!set) continue
        const fromPoint = stops[i]!.point
        for (let j = 0; j < n; j++) {
          if (mask & (1 << j)) continue
          const next = mask | (1 << j)
          const idx = next * n + j
          let target = table[idx] ?? []
          for (const label of set) target = insert(target, extend(ctx, label, fromPoint, stops[j]!, j, departure), limits, counter)
          table[idx] = target
        }
      }
    }
  } catch (err) {
    if (err instanceof LimitExceeded) return null
    throw err
  }

  let best: { label: Label; objective: TripObjective } | null = null
  for (let j = 0; j < n; j++) {
    for (const label of table[full * n + j] ?? []) {
      const back = closed ? travel(ctx.matrix, stops[j]!.point, 0) : { duration: 0, distance: 0 }
      const objective: TripObjective = {
        lateCount: label.nLate,
        totalLatenessSeconds: label.sumLate,
        end: label.tau + back.duration,
        distanceMeters: label.dist + back.distance,
      }
      if (!best || compareTripObjectives(objective, best.objective) < 0) best = { label, objective }
    }
  }
  if (!best) return null

  const order: number[] = []
  for (let l: Label | null = best.label; l; l = l.parent) order.push(l.stop)
  order.reverse()
  return { order, objective: best.objective, labels: counter.total }
}
