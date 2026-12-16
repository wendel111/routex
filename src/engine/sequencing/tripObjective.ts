import { serviceSecondsOf } from '../input'
import { travel } from '../matrix'
import type { EngineContext } from '../feasibility'

/**
 * Objetivo de UMA viagem, comparado nesta ordem:
 *   pedidos atrasados → atraso total → fim da viagem → distância.
 * Com a mesma saída, comparar o fim equivale a comparar a duração.
 */
export interface TripObjective {
  lateCount: number
  totalLatenessSeconds: number
  end: number
  distanceMeters: number
}

export function compareTripObjectives(a: TripObjective, b: TripObjective): number {
  return (
    a.lateCount - b.lateCount ||
    a.totalLatenessSeconds - b.totalLatenessSeconds ||
    a.end - b.end ||
    a.distanceMeters - b.distanceMeters
  )
}

/** Dados de uma parada já resolvidos para cálculo rápido. */
export interface StopData {
  id: string
  point: number
  service: number
  /** Cliente disponível a partir de (epoch s) ou -Infinity. */
  opens: number
  /** Prazo (epoch s) ou +Infinity. */
  deadline: number
}

export function stopData(ctx: EngineContext, orderIds: readonly string[]): StopData[] {
  const { defaultServiceSeconds } = ctx.input.settings
  return orderIds.map((id) => {
    const order = ctx.ordersById.get(id)
    const point = ctx.points.pointOf.get(id)
    if (!order || point === undefined) throw new RangeError(`Pedido ${id} desconhecido`)
    return {
      id,
      point,
      service: serviceSecondsOf(order, defaultServiceSeconds),
      opens: order.recipientAvailableFrom ?? -Infinity,
      deadline: order.deadline ?? Infinity,
    }
  })
}

/**
 * Avalia uma ordem de paradas com as mesmas regras de `simulateTrip`, sem
 * montar o cronograma completo (usado milhares de vezes nas buscas).
 */
export function evaluateOrder(
  ctx: EngineContext,
  stops: readonly StopData[],
  order: readonly number[],
  departure: number,
  closed: boolean,
): TripObjective {
  let at = 0
  let clock = departure
  let lateCount = 0
  let lateness = 0
  let distance = 0
  for (const k of order) {
    const s = stops[k]
    if (!s) throw new RangeError(`Parada ${k} inexistente`)
    const leg = travel(ctx.matrix, at, s.point)
    const arrival = clock + leg.duration
    if (arrival > s.deadline) {
      lateCount++
      lateness += arrival - s.deadline
    }
    clock = Math.max(arrival, s.opens) + s.service
    distance += leg.distance
    at = s.point
  }
  if (closed) {
    const back = travel(ctx.matrix, at, 0)
    clock += back.duration
    distance += back.distance
  }
  return { lateCount, totalLatenessSeconds: lateness, end: clock, distanceMeters: distance }
}
