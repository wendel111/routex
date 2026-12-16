import { describe, expect, it } from 'vitest'
import { formatDistance, formatDuration } from './format'

describe('formatDistance', () => {
  it('usa metros abaixo de 1 km', () => {
    expect(formatDistance(850.4)).toBe('850 m')
  })
  it('usa km com vírgula decimal', () => {
    expect(formatDistance(12_345)).toBe('12,3 km')
  })
  it('rejeita valores inválidos', () => {
    expect(formatDistance(-1)).toBe('—')
    expect(formatDistance(Number.NaN)).toBe('—')
  })
})

describe('formatDuration', () => {
  it('formata minutos', () => {
    expect(formatDuration(25 * 60)).toBe('25 min')
  })
  it('formata horas e minutos', () => {
    expect(formatDuration(95 * 60)).toBe('1 h 35 min')
    expect(formatDuration(120 * 60)).toBe('2 h')
  })
  it('trata durações muito curtas', () => {
    expect(formatDuration(10)).toBe('menos de 1 min')
  })
})
