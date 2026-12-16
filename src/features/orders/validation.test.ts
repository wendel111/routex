import { describe, expect, it } from 'vitest'
import { EMPTY_ORDER_FIELDS, buildGeocodeQuery, type OrderFields } from './types'
import { validateOrderFields } from './validation'

const valid: OrderFields = {
  ...EMPTY_ORDER_FIELDS,
  street: 'Rua das Flores',
  number: '123',
  neighborhood: 'Centro',
  city: 'São Paulo',
  state: 'SP',
}

describe('validateOrderFields', () => {
  it('aceita um pedido completo', () => {
    expect(validateOrderFields(valid)).toEqual({ errors: [], warnings: [] })
  })

  it('exige rua, número, cidade e UF', () => {
    const { errors } = validateOrderFields(EMPTY_ORDER_FIELDS)
    expect(errors.map((e) => e.field).sort()).toEqual(['city', 'number', 'state', 'street'])
  })

  it('aceita "S/N" como número', () => {
    expect(validateOrderFields({ ...valid, number: 'S/N' }).errors).toEqual([])
  })

  it('rejeita UF inexistente e CEP mal formado', () => {
    const { errors } = validateOrderFields({ ...valid, state: 'XX', postalCode: '123' })
    expect(errors.map((e) => e.field)).toEqual(['state', 'postalCode'])
  })

  it('exige prazo posterior à disponibilidade', () => {
    const { errors } = validateOrderFields({ ...valid, availableFrom: '18:00', deadline: '17:30' })
    expect(errors).toEqual([{ field: 'deadline', message: expect.stringContaining('depois') }])
  })

  it('valida unidades de capacidade', () => {
    expect(validateOrderFields({ ...valid, capacityUnits: 0 }).errors[0]?.field).toBe('capacityUnits')
    expect(validateOrderFields({ ...valid, capacityUnits: 1.5 }).errors[0]?.field).toBe('capacityUnits')
  })

  it('recomenda o bairro sem bloquear', () => {
    const r = validateOrderFields({ ...valid, neighborhood: '' })
    expect(r.errors).toEqual([])
    expect(r.warnings[0]?.field).toBe('neighborhood')
  })
})

describe('buildGeocodeQuery', () => {
  it('monta a consulta sem complemento e sem "S/N"', () => {
    expect(buildGeocodeQuery({ ...valid, number: 'S/N', complement: 'apto 3', postalCode: '01234-567' })).toBe(
      'Rua das Flores, Centro, São Paulo - SP, 01234-567, Brasil',
    )
  })
})
