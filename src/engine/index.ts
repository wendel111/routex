/**
 * ROUTEX — motor de otimização (Etapa 3).
 *
 * Fase 3.0: base do motor — tipos, regras de tempo, matriz, simulação de
 * viagens com retorno e validador de invariantes.
 * Fase 3.1: ordem das paradas — DP exata com rótulos de Pareto (até 10
 * paradas) e 2-opt/Or-opt com orçamento fixo.
 * O agrupamento entra na fase 3.2.
 */
export * from './types'
export { validateEngineInput, lowerBoundTrips, exceedsVehicleCapacity, type InputIssue } from './input'
export {
  parseClock,
  resolveClockTime,
  resolveOrderTimes,
  deviceTimeZone,
  DEFAULT_PAST_TOLERANCE_SECONDS,
  type ResolvedOrderTimes,
} from './time'
export { buildPointIndex, matrixElements, validateMatrix, type PointIndex } from './matrix'
export { createContext, simulateTrip, simulatePlan, compareObjectives, type EngineContext } from './feasibility'
export { validatePlan, type PlanViolation, type PlanValidation } from './validate'
export {
  sequenceTrip,
  exactSequence,
  heuristicSequence,
  compareTripObjectives,
  EXACT_MAX_STOPS,
  type SequenceResult,
  type SequenceProof,
  type SequenceOptions,
  type TripObjective,
  type ExactLimits,
} from './sequencing'
