import { describe, expect, it } from 'vitest'
import { requestCurrentPosition } from './geolocation'

function fakeGeo(outcome: { coords: GeolocationCoordinates; timestamp: number } | { code: number }) {
  return {
    getCurrentPosition(success: PositionCallback, failure?: PositionErrorCallback | null, options?: PositionOptions) {
      expect(options).toMatchObject({ maximumAge: 0, enableHighAccuracy: true })
      if ('code' in outcome) failure?.({ code: outcome.code } as GeolocationPositionError)
      else success(outcome as GeolocationPosition)
    },
  }
}

describe('requestCurrentPosition', () => {
  it('retorna coordenadas e precisão quando autorizado', async () => {
    const geolocation = fakeGeo({
      coords: { latitude: -23.5, longitude: -46.6, accuracy: 12 } as GeolocationCoordinates,
      timestamp: Date.UTC(2026, 11, 15, 12),
    })
    await expect(requestCurrentPosition({ geolocation, isSecureContext: true })).resolves.toEqual({
      ok: true,
      latitude: -23.5,
      longitude: -46.6,
      accuracyMeters: 12,
      capturedAt: '2026-12-15T12:00:00.000Z',
    })
  })

  it.each([
    [1, 'denied'],
    [2, 'unavailable'],
    [3, 'timeout'],
  ])('mapeia o erro %i para %s', async (code, reason) => {
    await expect(requestCurrentPosition({ geolocation: fakeGeo({ code }), isSecureContext: true })).resolves.toEqual({
      ok: false,
      reason,
    })
  })

  it('exige contexto seguro e suporte do navegador', async () => {
    await expect(requestCurrentPosition({ geolocation: fakeGeo({ code: 1 }), isSecureContext: false })).resolves.toEqual({
      ok: false,
      reason: 'insecure',
    })
    await expect(requestCurrentPosition({ isSecureContext: true })).resolves.toEqual({ ok: false, reason: 'unsupported' })
  })
})
