// Espelho de src/features/geocoding/types.ts (parte de resposta) — mantenha em sincronia.
export type GeocodePrecision = 'exact' | 'interpolated' | 'center' | 'approximate'

export interface GeocodeCandidate {
  formattedAddress: string
  latitude: number
  longitude: number
  precision: GeocodePrecision
  partialMatch: boolean
  components: {
    street?: string
    number?: string
    neighborhood?: string
    city?: string
    state?: string
    postalCode?: string
  }
}

export type GeocodeErrorCode = 'not_configured' | 'rate_limited' | 'provider_error' | 'invalid_request' | 'network'

export type GeocodeResponse =
  | { status: 'ok'; candidates: GeocodeCandidate[] }
  | { status: 'not_found' }
  | { status: 'error'; code: GeocodeErrorCode }
