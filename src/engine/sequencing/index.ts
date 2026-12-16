import type { EngineContext } from '../feasibility'
import { exactSequence, type ExactLimits } from './exact'
import { heuristicSequence } from './localSearch'
import type { TripObjective } from './tripObjective'

export type SequenceProof = 'exact' | 'heuristic'

export interface SequenceResult {
  orderIds: string[]
  objective: TripObjective
  /** 'exact' só quando a DP com rótulos terminou dentro dos limites. */
  proof: SequenceProof
  labels: number
  evaluations: number
}

export interface SequenceOptions {
  exactLimits?: ExactLimits
  localSearchBudget?: number
}

/**
 * Melhor ordem das paradas de uma viagem que sai da origem em `departure`.
 * `closed` = a viagem termina voltando à origem (todas, exceto a última).
 */
export function sequenceTrip(
  ctx: EngineContext,
  orderIds: readonly string[],
  departure: number,
  closed: boolean,
  options: SequenceOptions = {},
): SequenceResult {
  const exact = exactSequence(ctx, orderIds, departure, closed, options.exactLimits)
  if (exact) {
    return {
      orderIds: exact.order.map((k) => orderIds[k]!),
      objective: exact.objective,
      proof: 'exact',
      labels: exact.labels,
      evaluations: 0,
    }
  }
  const h = heuristicSequence(ctx, orderIds, departure, closed, options.localSearchBudget)
  return {
    orderIds: h.order.map((k) => orderIds[k]!),
    objective: h.objective,
    proof: 'heuristic',
    labels: 0,
    evaluations: h.evaluations,
  }
}

export { exactSequence, EXACT_MAX_STOPS, type ExactLimits } from './exact'
export { heuristicSequence } from './localSearch'
export { compareTripObjectives, evaluateOrder, type TripObjective } from './tripObjective'
