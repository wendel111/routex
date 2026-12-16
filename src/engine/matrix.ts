import type { EngineInput, LatLng, TravelMatrix } from './types'

/**
 * Pontos da matriz. O ponto 0 é a origem; pedidos com as mesmas coordenadas
 * (ex.: mesmo prédio) compartilham um ponto, o que reduz elementos cobrados.
 */
export interface PointIndex {
  points: LatLng[]
  /** Ponto de cada pedido, pelo id. */
  pointOf: Map<string, number>
}

/** Precisão do agrupamento de coordenadas iguais: 6 casas ≈ 0,1 m. */
const COORD_DECIMALS = 6

function coordKey(p: LatLng): string {
  return `${p.latitude.toFixed(COORD_DECIMALS)},${p.longitude.toFixed(COORD_DECIMALS)}`
}

export function buildPointIndex(input: Pick<EngineInput, 'origin' | 'orders'>): PointIndex {
  const points: LatLng[] = [input.origin]
  const byKey = new Map<string, number>([[coordKey(input.origin), 0]])
  const pointOf = new Map<string, number>()
  for (const order of input.orders) {
    const key = coordKey(order.location)
    let idx = byKey.get(key)
    if (idx === undefined) {
      idx = points.length
      points.push(order.location)
      byKey.set(key, idx)
    }
    pointOf.set(order.id, idx)
  }
  return { points, pointOf }
}

/** Elementos cobrados pela matriz origem×destino que o motor precisa: (pontos)². */
export function matrixElements(pointCount: number): number {
  return pointCount * pointCount
}

/** Confere forma e valores da matriz: quadrada, inteiros >= 0, diagonal zero. */
export function validateMatrix(matrix: TravelMatrix, expectedSize: number): string[] {
  const errors: string[] = []
  if (matrix.size !== expectedSize) errors.push(`size ${matrix.size} != ${expectedSize}`)
  for (const [name, table] of [
    ['durations', matrix.durations],
    ['distances', matrix.distances],
  ] as const) {
    if (table.length !== matrix.size) {
      errors.push(`${name}: ${table.length} linhas`)
      continue
    }
    table.forEach((row, i) => {
      if (row.length !== matrix.size) errors.push(`${name}[${i}]: ${row.length} colunas`)
      row.forEach((v, j) => {
        if (!Number.isInteger(v) || v < 0) errors.push(`${name}[${i}][${j}] inválido`)
        if (i === j && v !== 0) errors.push(`${name}[${i}][${i}] != 0`)
      })
    })
  }
  return errors
}

export function travel(matrix: TravelMatrix, from: number, to: number): { duration: number; distance: number } {
  const duration = matrix.durations[from]?.[to]
  const distance = matrix.distances[from]?.[to]
  if (duration === undefined || distance === undefined) throw new RangeError(`Par ${from}→${to} fora da matriz`)
  return { duration, distance }
}
