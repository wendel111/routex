/**
 * Construtores de cenários fictícios para os testes do motor. Nenhum dado
 * real nem chamada ao Google: as matrizes são montadas à mão.
 */
import type { EngineInput, EngineOrder, EngineSettings, TravelMatrix } from './types'

export const T0 = Date.UTC(2026, 11, 16, 13, 0, 0) / 1000 // 16/12/2026 10:00 em São Paulo
export const MIN = 60

export const BASE_SETTINGS: EngineSettings = {
  maxOrdersPerTrip: 3,
  maxLoadUnits: null,
  defaultServiceSeconds: 0,
  reloadSeconds: 0,
  returnPolicy: 'only_when_capacity_requires',
}

/** Pedido no ponto `index` (coordenadas distintas por índice). */
export function order(id: string, index: number, extra: Partial<EngineOrder> = {}): EngineOrder {
  return {
    id,
    location: { latitude: -23.5 - index * 0.01, longitude: -46.6 - index * 0.01 },
    loadUnits: 1,
    serviceSeconds: null,
    recipientAvailableFrom: null,
    deadline: null,
    ...extra,
  }
}

export function makeInput(orders: EngineOrder[], settings: Partial<EngineSettings> = {}): EngineInput {
  return {
    referenceTime: T0,
    origin: { latitude: -23.5, longitude: -46.6 },
    orders,
    settings: { ...BASE_SETTINGS, ...settings },
  }
}

/**
 * Matriz em que os pontos ficam numa reta: o ponto i está a `positions[i]`
 * minutos da origem. Duração = |Δ| minutos; distância = |Δ| km.
 * `overrides` permite criar assimetrias ou "rios" (pares caros).
 */
export function lineMatrix(positions: number[], overrides: [number, number, number][] = []): TravelMatrix {
  const size = positions.length
  const durations = positions.map((a) => positions.map((b) => Math.abs(a - b) * MIN))
  const distances = positions.map((a) => positions.map((b) => Math.abs(a - b) * 1000))
  for (const [i, j, minutes] of overrides) {
    const row = durations[i]
    if (row) row[j] = minutes * MIN
  }
  return { size, durations, distances }
}

/** Gerador pseudoaleatório determinístico (mulberry32) para testes de propriedade. */
export function rng(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
