/**
 * Contrato de geocodificação independente de fornecedor (req. 4.7 / 5.4).
 * O formato espelha a resposta da Edge Function `geocode`
 * (supabase/functions/_shared/geocodeTypes.ts) — mantenha os dois em sincronia.
 */

/**
 * - exact: imóvel localizado (ex.: ROOFTOP)
 * - interpolated: número estimado ao longo da quadra
 * - center: centro geométrico de rua/área — o número não foi localizado
 * - approximate: apenas bairro/cidade — não serve para entrega
 */
export type GeocodePrecision = 'exact' | 'interpolated' | 'center' | 'approximate'

export interface GeocodeCandidate {
  formattedAddress: string
  latitude: number
  longitude: number
  precision: GeocodePrecision
  /** O fornecedor não encontrou correspondência para todo o texto. */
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

/** Estado de validação de um endereço na interface. */
export type GeocodeState =
  | { status: 'pending' }
  | { status: 'loading' }
  | { status: 'validated'; candidate: GeocodeCandidate; confirmedBy: 'auto' | 'user' }
  | { status: 'ambiguous'; candidates: GeocodeCandidate[]; reason: string }
  | { status: 'not_found'; reason: string }
  | { status: 'error'; message: string; code: GeocodeErrorCode }

export interface Geocoder {
  geocode(query: string, signal?: AbortSignal): Promise<GeocodeResponse>
}
