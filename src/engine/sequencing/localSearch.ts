import { travel } from '../matrix'
import type { EngineContext } from '../feasibility'
import { compareTripObjectives, evaluateOrder, stopData, type StopData, type TripObjective } from './tripObjective'

/**
 * Ordem HEURÍSTICA das paradas (viagens com mais de 10 paradas, ou quando a
 * DP exata excede seus limites). Não há garantia de ser a melhor ordem.
 *
 * 1. Pontos de partida: vizinho mais próximo (por tempo) e prazo mais cedo.
 * 2. Busca local com melhoria: Or-opt (mover blocos de 1 a 3 paradas) e 2-opt
 *    (inverter trechos). Só aceita mudança que melhore o objetivo da viagem.
 * 3. Orçamento fixo em AVALIAÇÕES (não em tempo de relógio) para que o
 *    resultado seja sempre o mesmo para a mesma entrada.
 */

export const DEFAULT_LOCAL_SEARCH_BUDGET = 20_000

export interface HeuristicResult {
  order: number[]
  objective: TripObjective
  evaluations: number
}

function nearestNeighbor(ctx: EngineContext, stops: StopData[]): number[] {
  const left = new Set(stops.map((_, i) => i))
  const order: number[] = []
  let at = 0
  while (left.size > 0) {
    let best = -1
    let bestTime = Infinity
    for (const k of left) {
      const time = travel(ctx.matrix, at, stops[k]!.point).duration
      if (time < bestTime) {
        bestTime = time
        best = k
      }
    }
    order.push(best)
    left.delete(best)
    at = stops[best]!.point
  }
  return order
}

function earliestDeadline(stops: StopData[]): number[] {
  return stops
    .map((s, i) => ({ i, d: s.deadline, o: s.opens }))
    .sort((a, b) => a.d - b.d || a.o - b.o || a.i - b.i)
    .map((x) => x.i)
}

export function heuristicSequence(
  ctx: EngineContext,
  orderIds: readonly string[],
  departure: number,
  closed: boolean,
  budget = DEFAULT_LOCAL_SEARCH_BUDGET,
): HeuristicResult {
  const stops = stopData(ctx, orderIds)
  let evaluations = 0
  const evaluate = (order: number[]) => {
    evaluations++
    return evaluateOrder(ctx, stops, order, departure, closed)
  }

  let best = nearestNeighbor(ctx, stops)
  let bestObj = evaluate(best)
  const edd = earliestDeadline(stops)
  const eddObj = evaluate(edd)
  if (compareTripObjectives(eddObj, bestObj) < 0) {
    best = edd
    bestObj = eddObj
  }

  const n = best.length
  let improved = true
  while (improved && evaluations < budget) {
    improved = false

    // Or-opt: move um bloco de 1 a 3 paradas para outra posição.
    for (let len = 1; len <= 3 && !improved; len++) {
      for (let i = 0; i + len <= n && !improved; i++) {
        const block = best.slice(i, i + len)
        const rest = [...best.slice(0, i), ...best.slice(i + len)]
        for (let pos = 0; pos <= rest.length && !improved; pos++) {
          if (pos === i) continue
          if (evaluations >= budget) break
          const candidate = [...rest.slice(0, pos), ...block, ...rest.slice(pos)]
          const obj = evaluate(candidate)
          if (compareTripObjectives(obj, bestObj) < 0) {
            best = candidate
            bestObj = obj
            improved = true
          }
        }
      }
    }

    // 2-opt: inverte o trecho i..k.
    for (let i = 0; i < n - 1 && !improved; i++) {
      for (let k = i + 1; k < n && !improved; k++) {
        if (evaluations >= budget) break
        const candidate = [...best.slice(0, i), ...best.slice(i, k + 1).reverse(), ...best.slice(k + 1)]
        const obj = evaluate(candidate)
        if (compareTripObjectives(obj, bestObj) < 0) {
          best = candidate
          bestObj = obj
          improved = true
        }
      }
    }
  }

  return { order: best, objective: bestObj, evaluations }
}
