// Edge Function: geocodificação de endereços brasileiros.
//
// A chave da Google Maps Platform fica SOMENTE aqui, como secret do Supabase
// (GOOGLE_MAPS_SERVER_KEY) — nunca no frontend (req. 5.3).
// Resultados não são armazenados (termos do fornecedor, req. 5.4) e os logs
// não registram endereços de clientes (LGPD, req. 7).
//
// Deploy:  npx supabase functions deploy geocode
// Secrets: npx supabase secrets set GOOGLE_MAPS_SERVER_KEY=... ALLOWED_ORIGINS=https://app.exemplo.com

import { normalizeGoogleResponse, type GoogleGeocodeBody } from '../_shared/googleGeocode.ts'
import type { GeocodeResponse } from '../_shared/geocodeTypes.ts'

const GOOGLE_KEY = Deno.env.get('GOOGLE_MAPS_SERVER_KEY')
const ALLOWED_ORIGINS = (Deno.env.get('ALLOWED_ORIGINS') ?? '')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean)
const TIMEOUT_MS = 8000

function corsHeaders(origin: string | null): HeadersInit {
  const allowed =
    origin && (ALLOWED_ORIGINS.includes(origin) || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin))
  return {
    'Access-Control-Allow-Origin': allowed ? origin : (ALLOWED_ORIGINS[0] ?? ''),
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    Vary: 'Origin',
  }
}

function json(body: GeocodeResponse | { error: string }, status: number, origin: string | null): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders(origin), 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  })
}

Deno.serve(async (req) => {
  const origin = req.headers.get('Origin')
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: corsHeaders(origin) })
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405, origin)

  let query: unknown
  try {
    ;({ query } = await req.json())
  } catch {
    return json({ status: 'error', code: 'invalid_request' }, 400, origin)
  }
  if (typeof query !== 'string' || query.trim().length < 5 || query.length > 400) {
    return json({ status: 'error', code: 'invalid_request' }, 400, origin)
  }

  if (!GOOGLE_KEY) {
    console.error('[geocode] GOOGLE_MAPS_SERVER_KEY não configurada')
    return json({ status: 'error', code: 'not_configured' }, 503, origin)
  }

  const url = new URL('https://maps.googleapis.com/maps/api/geocode/json')
  url.searchParams.set('address', query.trim())
  url.searchParams.set('components', 'country:BR')
  url.searchParams.set('region', 'br')
  url.searchParams.set('language', 'pt-BR')
  url.searchParams.set('key', GOOGLE_KEY)

  const started = Date.now()
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) })
    if (!res.ok) {
      console.error(`[geocode] HTTP ${res.status} do fornecedor`)
      return json({ status: 'error', code: 'provider_error' }, 502, origin)
    }
    const body = (await res.json()) as GoogleGeocodeBody
    const result = normalizeGoogleResponse(body)
    console.log(`[geocode] provider_status=${body.status} result=${result.status} ms=${Date.now() - started}`)
    const httpStatus = result.status === 'error' ? (result.code === 'rate_limited' ? 429 : 502) : 200
    return json(result, httpStatus, origin)
  } catch (err) {
    console.error(`[geocode] falha de rede: ${err instanceof Error ? err.name : 'desconhecida'}`)
    return json({ status: 'error', code: 'network' }, 504, origin)
  }
})
