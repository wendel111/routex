// Adaptador da Google Geocoding API para o contrato neutro do ROUTEX.
// Código puro (sem APIs do Deno) para poder ser testado com Vitest.
import type { GeocodeCandidate, GeocodePrecision, GeocodeResponse } from './geocodeTypes.ts'

interface GoogleAddressComponent {
  long_name: string
  short_name: string
  types: string[]
}

interface GoogleResult {
  formatted_address: string
  partial_match?: boolean
  address_components: GoogleAddressComponent[]
  geometry: {
    location: { lat: number; lng: number }
    location_type: 'ROOFTOP' | 'RANGE_INTERPOLATED' | 'GEOMETRIC_CENTER' | 'APPROXIMATE'
  }
}

export interface GoogleGeocodeBody {
  status: string
  results?: GoogleResult[]
}

export const MAX_CANDIDATES = 5

const PRECISION: Record<string, GeocodePrecision> = {
  ROOFTOP: 'exact',
  RANGE_INTERPOLATED: 'interpolated',
  GEOMETRIC_CENTER: 'center',
  APPROXIMATE: 'approximate',
}

function component(result: GoogleResult, type: string, short = false): string | undefined {
  const c = result.address_components.find((ac) => ac.types.includes(type))
  return c ? (short ? c.short_name : c.long_name) : undefined
}

function isValidCoordinate(lat: unknown, lng: unknown): lat is number {
  return (
    typeof lat === 'number' && typeof lng === 'number' &&
    Number.isFinite(lat) && Number.isFinite(lng) &&
    Math.abs(lat) <= 90 && Math.abs(lng) <= 180
  )
}

export function normalizeGoogleResult(result: GoogleResult): GeocodeCandidate | null {
  const { lat, lng } = result.geometry.location
  if (!isValidCoordinate(lat, lng)) return null
  return {
    formattedAddress: result.formatted_address,
    latitude: lat,
    longitude: lng,
    precision: PRECISION[result.geometry.location_type] ?? 'approximate',
    partialMatch: Boolean(result.partial_match),
    components: {
      street: component(result, 'route'),
      number: component(result, 'street_number'),
      neighborhood:
        component(result, 'sublocality_level_1') ?? component(result, 'sublocality') ?? component(result, 'neighborhood'),
      // No Brasil, a cidade vem como administrative_area_level_2; locality é alternativa.
      city: component(result, 'administrative_area_level_2') ?? component(result, 'locality'),
      state: component(result, 'administrative_area_level_1', true),
      postalCode: component(result, 'postal_code'),
    },
  }
}

export function normalizeGoogleResponse(body: GoogleGeocodeBody): GeocodeResponse {
  switch (body.status) {
    case 'OK': {
      const candidates = (body.results ?? [])
        .map(normalizeGoogleResult)
        .filter((c): c is GeocodeCandidate => c !== null)
        .slice(0, MAX_CANDIDATES)
      return candidates.length ? { status: 'ok', candidates } : { status: 'not_found' }
    }
    case 'ZERO_RESULTS':
      return { status: 'not_found' }
    case 'OVER_QUERY_LIMIT':
    case 'OVER_DAILY_LIMIT':
      return { status: 'error', code: 'rate_limited' }
    case 'INVALID_REQUEST':
      return { status: 'error', code: 'invalid_request' }
    default:
      // REQUEST_DENIED, UNKNOWN_ERROR e outros
      return { status: 'error', code: 'provider_error' }
  }
}
