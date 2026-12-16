import { describe, expect, it } from 'vitest'
import { EMPTY_ORDER_FIELDS, type AddressFields } from '../orders/types'
import { classifyGeocode } from './classify'
import type { GeocodeCandidate } from './types'

const fields: AddressFields = {
  ...EMPTY_ORDER_FIELDS,
  street: 'Rua das Flores',
  number: '123',
  neighborhood: 'Centro',
  city: 'Sao Paulo',
  state: 'SP',
}

function candidate(overrides: Partial<GeocodeCandidate> = {}, components: GeocodeCandidate['components'] = {}): GeocodeCandidate {
  return {
    formattedAddress: 'R. das Flores, 123 - Centro, São Paulo - SP',
    latitude: -23.55,
    longitude: -46.63,
    precision: 'exact',
    partialMatch: false,
    ...overrides,
    components: { street: 'Rua das Flores', number: '123', city: 'São Paulo', state: 'SP', ...components },
  }
}

describe('classifyGeocode', () => {
  it('valida automaticamente uma correspondência única e precisa (acentos ignorados)', () => {
    const r = classifyGeocode(fields, { status: 'ok', candidates: [candidate()] })
    expect(r).toMatchObject({ status: 'validated', confirmedBy: 'auto' })
  })

  it('pede escolha quando há várias correspondências', () => {
    const r = classifyGeocode(fields, {
      status: 'ok',
      candidates: [candidate(), candidate({ latitude: -23.6 })],
    })
    expect(r).toMatchObject({ status: 'ambiguous', reason: expect.stringContaining('2 endereços') })
  })

  it('descarta candidatos de outra cidade', () => {
    const r = classifyGeocode(fields, { status: 'ok', candidates: [candidate({}, { city: 'Campinas' })] })
    expect(r).toMatchObject({ status: 'not_found', reason: expect.stringContaining('fora de Sao Paulo - SP') })
  })

  it('filtra outras cidades e mantém a correspondência certa', () => {
    const r = classifyGeocode(fields, {
      status: 'ok',
      candidates: [candidate({}, { city: 'Santos' }), candidate()],
    })
    expect(r.status).toBe('validated')
  })

  it('bloqueia localização apenas aproximada', () => {
    const r = classifyGeocode(fields, { status: 'ok', candidates: [candidate({ precision: 'approximate' })] })
    expect(r.status).toBe('not_found')
  })

  it('exige confirmação quando o número não foi localizado', () => {
    const r = classifyGeocode(fields, {
      status: 'ok',
      candidates: [candidate({ precision: 'center' }, { number: undefined })],
    })
    expect(r).toMatchObject({ status: 'ambiguous', reason: expect.stringContaining('número') })
  })

  it('exige confirmação quando o número encontrado é outro', () => {
    const r = classifyGeocode(fields, { status: 'ok', candidates: [candidate({}, { number: '321' })] })
    expect(r).toMatchObject({ status: 'ambiguous', reason: expect.stringContaining('321') })
  })

  it('exige confirmação em correspondência parcial', () => {
    const r = classifyGeocode(fields, { status: 'ok', candidates: [candidate({ partialMatch: true })] })
    expect(r.status).toBe('ambiguous')
  })

  it('aceita endereço sem número quando informado S/N', () => {
    const r = classifyGeocode({ ...fields, number: 'S/N' }, {
      status: 'ok',
      candidates: [candidate({ precision: 'interpolated' }, { number: undefined })],
    })
    expect(r.status).toBe('validated')
  })

  it('não encontrado', () => {
    expect(classifyGeocode(fields, { status: 'not_found' }).status).toBe('not_found')
  })

  it('erro do serviço vira mensagem amigável', () => {
    expect(classifyGeocode(fields, { status: 'error', code: 'rate_limited' })).toMatchObject({
      status: 'error',
      message: expect.stringContaining('Limite'),
    })
  })
})
