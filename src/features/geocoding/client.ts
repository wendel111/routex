import { FunctionsFetchError, FunctionsHttpError } from '@supabase/supabase-js'
import { supabase } from '../../lib/supabase'
import type { GeocodeErrorCode, GeocodeResponse, Geocoder } from './types'

function isGeocodeResponse(v: unknown): v is GeocodeResponse {
  if (!v || typeof v !== 'object' || !('status' in v)) return false
  const s = (v as { status: unknown }).status
  if (s === 'ok') return Array.isArray((v as { candidates?: unknown }).candidates)
  return s === 'not_found' || s === 'error'
}

/**
 * Geocodificador que usa a Edge Function `geocode`. A chave do provedor de
 * mapas fica no servidor; o navegador só conhece a URL pública do Supabase.
 */
export const edgeFunctionGeocoder: Geocoder = {
  async geocode(query) {
    if (!supabase) return { status: 'error', code: 'not_configured' }

    const { data, error } = await supabase.functions.invoke<unknown>('geocode', { body: { query } })

    if (error) {
      if (error instanceof FunctionsHttpError) {
        // A função devolve um GeocodeResponse também nos erros HTTP.
        const body: unknown = await error.context.json().catch(() => null)
        if (isGeocodeResponse(body)) return body
        return { status: 'error', code: 'provider_error' }
      }
      const code: GeocodeErrorCode = error instanceof FunctionsFetchError ? 'network' : 'provider_error'
      return { status: 'error', code }
    }
    return isGeocodeResponse(data) ? data : { status: 'error', code: 'provider_error' }
  },
}
