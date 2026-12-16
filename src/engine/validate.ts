import { exceedsVehicleCapacity, lowerBoundTrips, validateEngineInput, type InputIssue } from './input'
import { validateMatrix } from './matrix'
import { createContext, simulatePlan } from './feasibility'
import type { EngineInput, Plan, PlanSchedule, TravelMatrix } from './types'

export type PlanViolation =
  | { code: 'invalid_input'; issue: InputIssue }
  | { code: 'invalid_matrix'; detail: string }
  | { code: 'unknown_order'; orderId: string }
  | { code: 'missing_order'; orderId: string }
  | { code: 'duplicate_order'; orderId: string }
  | { code: 'empty_trip'; trip: number }
  | { code: 'trip_over_order_limit'; trip: number; count: number }
  | { code: 'trip_over_load_limit'; trip: number; load: number }
  | { code: 'oversized_order_in_trip'; orderId: string }
  | { code: 'unassigned_without_valid_reason'; orderId: string }
  /** Regra R1: o número de viagens não pode passar do que a capacidade exige. */
  | { code: 'trip_count_not_minimal'; trips: number; lowerBound: number }
  | { code: 'mergeable_trips'; tripA: number; tripB: number }
  | { code: 'schedule_mismatch'; detail: string }

export interface PlanValidation {
  ok: boolean
  violations: PlanViolation[]
  /** Cronograma recalculado a partir do plano (nunca o informado). */
  schedule: PlanSchedule | null
}

/**
 * Confere todas as invariantes de um plano. É o mesmo código que o servidor vai
 * rodar antes de gravar (fase 3.5): nada calculado no navegador é aceito sem
 * ser recalculado aqui.
 *
 * Se `reported` for informado, o cronograma enviado precisa ser idêntico ao
 * recalculado (horários, esperas, atrasos, retornos e totais).
 */
export function validatePlan(
  input: EngineInput,
  matrix: TravelMatrix,
  plan: Plan,
  reported?: PlanSchedule,
): PlanValidation {
  const violations: PlanViolation[] = []

  for (const issue of validateEngineInput(input)) violations.push({ code: 'invalid_input', issue })
  const ctx = createContext(input, matrix)
  for (const detail of validateMatrix(matrix, ctx.points.points.length)) violations.push({ code: 'invalid_matrix', detail })
  if (violations.length > 0) return { ok: false, violations, schedule: null }

  const { maxOrdersPerTrip, maxLoadUnits } = input.settings
  const seen = new Map<string, number>()
  const count = (id: string) => seen.set(id, (seen.get(id) ?? 0) + 1)

  plan.trips.forEach((trip, t) => {
    if (trip.length === 0) violations.push({ code: 'empty_trip', trip: t })
    if (trip.length > maxOrdersPerTrip) violations.push({ code: 'trip_over_order_limit', trip: t, count: trip.length })
    let load = 0
    for (const id of trip) {
      count(id)
      const order = ctx.ordersById.get(id)
      if (!order) {
        violations.push({ code: 'unknown_order', orderId: id })
        continue
      }
      load += order.loadUnits
      if (exceedsVehicleCapacity(order, maxLoadUnits)) violations.push({ code: 'oversized_order_in_trip', orderId: id })
    }
    if (maxLoadUnits !== null && load > maxLoadUnits) violations.push({ code: 'trip_over_load_limit', trip: t, load })
  })

  for (const u of plan.unassigned) {
    count(u.orderId)
    const order = ctx.ordersById.get(u.orderId)
    if (!order) {
      violations.push({ code: 'unknown_order', orderId: u.orderId })
      continue
    }
    const valid = u.reason === 'EXCEEDS_VEHICLE_CAPACITY' && exceedsVehicleCapacity(order, maxLoadUnits)
    if (!valid) violations.push({ code: 'unassigned_without_valid_reason', orderId: u.orderId })
  }

  for (const order of input.orders) {
    const n = seen.get(order.id) ?? 0
    if (n === 0) violations.push({ code: 'missing_order', orderId: order.id })
    if (n > 1) violations.push({ code: 'duplicate_order', orderId: order.id })
  }

  checkTripCount(input, plan, ctx.ordersById, violations)

  if (violations.length > 0) return { ok: false, violations, schedule: null }

  const schedule = simulatePlan(ctx, plan)
  if (reported) {
    const detail = firstDifference(schedule, reported)
    if (detail) violations.push({ code: 'schedule_mismatch', detail })
  }
  return { ok: violations.length === 0, violations, schedule }
}

/**
 * Regra R1 — o motor não cria viagens além das exigidas pela capacidade:
 *  - sem limite de carga, o mínimo é exatamente ⌈n / limite de pedidos⌉;
 *  - com limite de carga, nenhuma dupla de viagens pode caber numa só
 *    (condição necessária; a prova de mínimo vem na fase 3.2).
 */
function checkTripCount(
  input: EngineInput,
  plan: Plan,
  ordersById: Map<string, { loadUnits: number }>,
  violations: PlanViolation[],
): void {
  const { maxOrdersPerTrip, maxLoadUnits } = input.settings
  const lowerBound = lowerBoundTrips(input.orders, maxOrdersPerTrip, maxLoadUnits)
  if (maxLoadUnits === null && plan.trips.length !== lowerBound) {
    violations.push({ code: 'trip_count_not_minimal', trips: plan.trips.length, lowerBound })
    return
  }
  const loads = plan.trips.map((trip) => trip.reduce((sum, id) => sum + (ordersById.get(id)?.loadUnits ?? 0), 0))
  for (let a = 0; a < plan.trips.length; a++) {
    for (let b = a + 1; b < plan.trips.length; b++) {
      const countFits = (plan.trips[a]?.length ?? 0) + (plan.trips[b]?.length ?? 0) <= maxOrdersPerTrip
      const loadFits = maxLoadUnits === null || (loads[a] ?? 0) + (loads[b] ?? 0) <= maxLoadUnits
      if (countFits && loadFits) violations.push({ code: 'mergeable_trips', tripA: a, tripB: b })
    }
  }
}

/** Compara dois cronogramas campo a campo; devolve o primeiro caminho diferente. */
function firstDifference(expected: unknown, actual: unknown, path = 'schedule'): string | null {
  if (typeof expected !== 'object' || expected === null) {
    return Object.is(expected, actual) ? null : path
  }
  if (typeof actual !== 'object' || actual === null) return path
  if (Array.isArray(expected) !== Array.isArray(actual)) return path
  const keys = new Set([...Object.keys(expected), ...Object.keys(actual)])
  for (const key of keys) {
    const diff = firstDifference(
      (expected as Record<string, unknown>)[key],
      (actual as Record<string, unknown>)[key],
      `${path}.${key}`,
    )
    if (diff) return diff
  }
  return null
}
