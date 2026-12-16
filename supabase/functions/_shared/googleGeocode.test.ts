import { describe, expect, it } from 'vitest'
import { normalizeGoogleResponse, type GoogleGeocodeBody } from './googleGeocode.ts'

const result = {
  formatted_address: 'R. das Flores, 123 - Centro, São Paulo - SP, 01234-567, Brasil',
  address_components: [
    { long_name: '123', short_name: '123', types: ['street_number'] },
    { long_name: 'Rua das Flores', short_name: 'R. das Flores', types: ['route'] },
    { long_name: 'Centro', short_name: 'Centro', types: ['sublocality_level_1', 'sublocality', 'political'] },
    { long_name: 'São Paulo', short_name: 'São Paulo', types: ['administrative_area_level_2', 'political'] },
    { long_name: 'São Paulo', short_name: 'SP', types: ['administrative_area_level_1', 'political'] },
    { long_name: '01234-567', short_name: '01234-567', types: ['postal_code'] },
  ],
  geometry: { location: { lat: -23.55, lng: -46.63 }, location_type: 'ROOFTOP' as const },
}

describe('normalizeGoogleResponse', () => {
  it('converte um resultado para o contrato neutro', () => {
    const r = normalizeGoogleResponse({ status: 'OK', results: [result] })
    expect(r).toEqual({
      status: 'ok',
      candidates: [
        {
          formattedAddress: result.formatted_address,
          latitude: -23.55,
          longitude: -46.63,
          precision: 'exact',
          partialMatch: false,
          components: {
            street: 'Rua das Flores',
            number: '123',
            neighborhood: 'Centro',
            city: 'São Paulo',
            state: 'SP',
            postalCode: '01234-567',
          },
        },
      ],
    })
  })

  it('descarta coordenadas inválidas', () => {
    const bad = { ...result, geometry: { ...result.geometry, location: { lat: 200, lng: 0 } } }
    expect(normalizeGoogleResponse({ status: 'OK', results: [bad] })).toEqual({ status: 'not_found' })
  })

  it('limita a 5 candidatos', () => {
    const r = normalizeGoogleResponse({ status: 'OK', results: Array(8).fill(result) })
    expect(r.status === 'ok' && r.candidates.length).toBe(5)
  })

  it.each<[string, unknown]>([
    ['ZERO_RESULTS', { status: 'not_found' }],
    ['OVER_QUERY_LIMIT', { status: 'error', code: 'rate_limited' }],
    ['REQUEST_DENIED', { status: 'error', code: 'provider_error' }],
    ['INVALID_REQUEST', { status: 'error', code: 'invalid_request' }],
  ])('mapeia o status %s', (status, expected) => {
    expect(normalizeGoogleResponse({ status } as GoogleGeocodeBody)).toEqual(expected)
  })
})
