import { serviceSecondsOf } from './input'
import { buildPointIndex, travel, type PointIndex } from './matrix'
import type {
  EngineInput,
  EngineOrder,
  LateReason,
  Objective,
  Plan,
  PlanSchedule,
  StopSchedule,
  TravelMatrix,
  TripSchedule,
} from './types'

/** Dados pré-calculados que a simulação consulta (montados uma vez por análise). */
export interface EngineContext {
  input: EngineInput
  matrix: TravelMatrix
  points: PointIndex
  ordersById: Map<string, EngineOrder>
}

export function createContext(input: EngineInput, matrix: TravelMatrix): EngineContext {
  return {
    input,
    matrix,
    points: buildPointIndex(input),
    ordersById: new Map(input.orders.map((o) => [o.id, o])),
  }
}

function pointOf(ctx: EngineContext, orderId: string): number {
  const p = ctx.points.pointOf.get(orderId)
  if (p === undefined) throw new RangeError(`Pedido ${orderId} sem ponto na matriz`)
  return p
}

function orderOf(ctx: EngineContext, orderId: string): EngineOrder {
  const o = ctx.ordersById.get(orderId)
  if (!o) throw new RangeError(`Pedido ${orderId} desconhecido`)
  return o
}

/**
 * Classifica um atraso: "inevitável" se o pedido atrasaria mesmo saindo sozinho
 * da origem no início da análise, direto para o endereço; senão é "conflito".
 */
export function classifyLateness(ctx: EngineContext, order: EngineOrder): LateReason {
  if (order.deadline === null) return 'conflict'
  const direct = ctx.input.referenceTime + travel(ctx.matrix, 0, pointOf(ctx, order.id)).duration
  return direct > order.deadline ? 'unavoidable' : 'conflict'
}

/**
 * Simula uma viagem: sai da origem em `departure`, visita os pedidos na ordem
 * dada e, se `requiresReturn`, volta à origem.
 *
 * Por parada:  chegada = saída anterior + deslocamento
 *              início do atendimento = max(chegada, cliente disponível a partir de)
 *              espera = início − chegada;  saída = início + atendimento
 *              atraso = max(0, chegada − prazo)   (o prazo vale para a chegada)
 */
export function simulateTrip(
  ctx: EngineContext,
  orderIds: readonly string[],
  departure: number,
  requiresReturn: boolean,
): TripSchedule {
  const { defaultServiceSeconds } = ctx.input.settings
  const stops: StopSchedule[] = []
  let at = 0
  let clock = departure
  let distance = 0
  let load = 0

  for (const orderId of orderIds) {
    const order = orderOf(ctx, orderId)
    const point = pointOf(ctx, orderId)
    const leg = travel(ctx.matrix, at, point)
    const arrival = clock + leg.duration
    const serviceStart = Math.max(arrival, order.recipientAvailableFrom ?? arrival)
    const serviceSeconds = serviceSecondsOf(order, defaultServiceSeconds)
    const lateness = order.deadline === null ? 0 : Math.max(0, arrival - order.deadline)
    stops.push({
      orderId,
      point,
      legDurationSeconds: leg.duration,
      legDistanceMeters: leg.distance,
      arrival,
      serviceStart,
      waitingSeconds: serviceStart - arrival,
      serviceSeconds,
      departure: serviceStart + serviceSeconds,
      latenessSeconds: lateness,
      lateReason: lateness > 0 ? classifyLateness(ctx, order) : null,
    })
    clock = serviceStart + serviceSeconds
    distance += leg.distance
    load += order.loadUnits
    at = point
  }

  const back = requiresReturn ? travel(ctx.matrix, at, 0) : { duration: 0, distance: 0 }
  const end = clock + back.duration
  return {
    stops,
    departure,
    end,
    requiresReturn,
    returnDurationSeconds: back.duration,
    returnDistanceMeters: back.distance,
    orderCount: orderIds.length,
    loadUnits: load,
    totalDurationSeconds: end - departure,
    totalDistanceMeters: distance + back.distance,
  }
}

/**
 * Simula o plano inteiro com a regra R1: as viagens são feitas em sequência
 * pelo mesmo entregador; toda viagem, exceto a última, volta à origem para
 * buscar os pedidos da seguinte. A viagem k+1 sai em
 *   fim da viagem k (já com o retorno) + tempo de recarga.
 */
export function simulatePlan(ctx: EngineContext, plan: Plan): PlanSchedule {
  const { referenceTime, settings } = ctx.input
  const trips: TripSchedule[] = []
  let departure = referenceTime
  plan.trips.forEach((orderIds, i) => {
    const isLast = i === plan.trips.length - 1
    const trip = simulateTrip(ctx, orderIds, departure, !isLast)
    trips.push(trip)
    departure = trip.end + settings.reloadSeconds
  })
  const lastTrip = trips[trips.length - 1]
  const end = lastTrip ? lastTrip.end : referenceTime
  return { trips, unassigned: plan.unassigned, objective: objectiveOf(trips, referenceTime, end), end }
}

function objectiveOf(trips: TripSchedule[], referenceTime: number, end: number): Objective {
  let lateCount = 0
  let totalLatenessSeconds = 0
  let totalDistanceMeters = 0
  for (const t of trips) {
    totalDistanceMeters += t.totalDistanceMeters
    for (const s of t.stops) {
      if (s.latenessSeconds > 0) lateCount++
      totalLatenessSeconds += s.latenessSeconds
    }
  }
  return {
    trips: trips.length,
    lateCount,
    totalLatenessSeconds,
    // Inclui recargas entre viagens: do início da análise até o fim da última viagem.
    totalDurationSeconds: end - referenceTime,
    totalDistanceMeters,
  }
}

const OBJECTIVE_ORDER: (keyof Objective)[] = [
  'trips',
  'lateCount',
  'totalLatenessSeconds',
  'totalDurationSeconds',
  'totalDistanceMeters',
]

/**
 * Compara objetivos na ordem da regra R1: menos viagens → menos atrasados →
 * menor atraso total → menor duração → menor distância. Negativo = `a` é melhor.
 */
export function compareObjectives(a: Objective, b: Objective): number {
  for (const key of OBJECTIVE_ORDER) {
    const diff = a[key] - b[key]
    if (diff !== 0) return diff
  }
  return 0
}
