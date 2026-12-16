import { MAX_ORDERS_PER_ANALYSIS, type EngineInput, type EngineOrder, type LatLng } from './types'

export interface InputIssue {
  code:
    | 'too_many_orders'
    | 'no_orders'
    | 'duplicate_order_id'
    | 'invalid_order_id'
    | 'invalid_location'
    | 'invalid_load'
    | 'invalid_service_time'
    | 'invalid_time'
    | 'window_after_deadline'
    | 'invalid_settings'
    | 'invalid_reference_time'
  orderId?: string
  detail?: string
}

const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v)

export function isValidLocation(p: LatLng): boolean {
  return (
    Number.isFinite(p.latitude) &&
    Number.isFinite(p.longitude) &&
    p.latitude >= -90 &&
    p.latitude <= 90 &&
    p.longitude >= -180 &&
    p.longitude <= 180
  )
}

/** Tempo de atendimento efetivo de um pedido. */
export function serviceSecondsOf(order: EngineOrder, defaultServiceSeconds: number): number {
  return order.serviceSeconds ?? defaultServiceSeconds
}

/**
 * Confere a entrada antes de qualquer cálculo. O motor nunca trabalha com
 * pedido sem coordenadas válidas, carga inválida ou horários incoerentes.
 */
export function validateEngineInput(input: EngineInput): InputIssue[] {
  const issues: InputIssue[] = []
  const s = input.settings

  if (!isInt(input.referenceTime) || input.referenceTime < 0) issues.push({ code: 'invalid_reference_time' })
  if (!isValidLocation(input.origin)) issues.push({ code: 'invalid_location', detail: 'origin' })

  if (!isInt(s.maxOrdersPerTrip) || s.maxOrdersPerTrip < 1 || s.maxOrdersPerTrip > 30)
    issues.push({ code: 'invalid_settings', detail: 'maxOrdersPerTrip' })
  if (s.maxLoadUnits !== null && (!isInt(s.maxLoadUnits) || s.maxLoadUnits < 1 || s.maxLoadUnits > 1000))
    issues.push({ code: 'invalid_settings', detail: 'maxLoadUnits' })
  if (!isInt(s.defaultServiceSeconds) || s.defaultServiceSeconds < 0 || s.defaultServiceSeconds > 3600)
    issues.push({ code: 'invalid_settings', detail: 'defaultServiceSeconds' })
  if (!isInt(s.reloadSeconds) || s.reloadSeconds < 0 || s.reloadSeconds > 7200)
    issues.push({ code: 'invalid_settings', detail: 'reloadSeconds' })
  if (s.returnPolicy !== 'only_when_capacity_requires') issues.push({ code: 'invalid_settings', detail: 'returnPolicy' })

  if (input.orders.length === 0) issues.push({ code: 'no_orders' })
  if (input.orders.length > MAX_ORDERS_PER_ANALYSIS) issues.push({ code: 'too_many_orders' })

  const seen = new Set<string>()
  for (const o of input.orders) {
    if (typeof o.id !== 'string' || o.id.length === 0 || o.id.length > 64) {
      issues.push({ code: 'invalid_order_id' })
      continue
    }
    if (seen.has(o.id)) issues.push({ code: 'duplicate_order_id', orderId: o.id })
    seen.add(o.id)

    if (!isValidLocation(o.location)) issues.push({ code: 'invalid_location', orderId: o.id })
    if (!isInt(o.loadUnits) || o.loadUnits < 1 || o.loadUnits > 1000) issues.push({ code: 'invalid_load', orderId: o.id })
    if (o.serviceSeconds !== null && (!isInt(o.serviceSeconds) || o.serviceSeconds < 0 || o.serviceSeconds > 3600))
      issues.push({ code: 'invalid_service_time', orderId: o.id })
    if (o.deadline !== null && !isInt(o.deadline)) issues.push({ code: 'invalid_time', orderId: o.id, detail: 'deadline' })
    if (o.recipientAvailableFrom !== null && !isInt(o.recipientAvailableFrom))
      issues.push({ code: 'invalid_time', orderId: o.id, detail: 'recipientAvailableFrom' })
    if (
      o.deadline !== null &&
      o.recipientAvailableFrom !== null &&
      isInt(o.deadline) &&
      isInt(o.recipientAvailableFrom) &&
      o.recipientAvailableFrom > o.deadline
    )
      issues.push({ code: 'window_after_deadline', orderId: o.id })
  }
  return issues
}

/** Pedido que não cabe sozinho em nenhuma viagem (carga maior que o limite). */
export function exceedsVehicleCapacity(order: EngineOrder, maxLoadUnits: number | null): boolean {
  return maxLoadUnits !== null && order.loadUnits > maxLoadUnits
}

/**
 * Limite inferior do número de viagens (regra R1):
 * L = max(⌈n / limite de pedidos⌉, ⌈Σ carga / limite de carga⌉), contando só os
 * pedidos que cabem num veículo.
 */
export function lowerBoundTrips(orders: EngineOrder[], maxOrdersPerTrip: number, maxLoadUnits: number | null): number {
  const fitting = orders.filter((o) => !exceedsVehicleCapacity(o, maxLoadUnits))
  if (fitting.length === 0) return 0
  const byCount = Math.ceil(fitting.length / maxOrdersPerTrip)
  if (maxLoadUnits === null) return byCount
  const load = fitting.reduce((sum, o) => sum + o.loadUnits, 0)
  return Math.max(byCount, Math.ceil(load / maxLoadUnits))
}
