/**
 * Captura pontual da localização (req. 2.2). Sem rastreamento contínuo:
 * só getCurrentPosition, nunca watchPosition, e sempre uma leitura nova
 * (maximumAge 0) a cada análise.
 */

export type GpsFailure = 'denied' | 'unavailable' | 'timeout' | 'unsupported' | 'insecure'

export type GpsResult =
  | { ok: true; latitude: number; longitude: number; accuracyMeters: number; capturedAt: string }
  | { ok: false; reason: GpsFailure }

export const GPS_FAILURE_MESSAGES: Record<GpsFailure, string> = {
  denied: 'Permissão de localização negada. Informe o endereço de partida manualmente ou libere a localização nas configurações do navegador.',
  unavailable: 'Não foi possível obter sua localização (GPS indisponível). Informe o endereço de partida.',
  timeout: 'A localização demorou demais para responder. Tente de novo ou informe o endereço de partida.',
  unsupported: 'Este navegador não oferece localização. Informe o endereço de partida.',
  insecure: 'A localização só funciona em conexão segura (HTTPS). Informe o endereço de partida.',
}

/** Acima disso a posição é imprecisa demais para servir de partida sem confirmação atenta. */
export const LOW_ACCURACY_METERS = 150

interface GeoEnv {
  geolocation?: Pick<Geolocation, 'getCurrentPosition'>
  isSecureContext: boolean
}

export function requestCurrentPosition(
  env: GeoEnv = { geolocation: globalThis.navigator?.geolocation, isSecureContext: globalThis.isSecureContext },
  timeoutMs = 15_000,
): Promise<GpsResult> {
  if (!env.isSecureContext) return Promise.resolve({ ok: false, reason: 'insecure' })
  if (!env.geolocation) return Promise.resolve({ ok: false, reason: 'unsupported' })

  return new Promise((resolve) => {
    env.geolocation!.getCurrentPosition(
      (pos) =>
        resolve({
          ok: true,
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          accuracyMeters: pos.coords.accuracy,
          capturedAt: new Date(pos.timestamp).toISOString(),
        }),
      (err) => {
        // Códigos padronizados: 1 PERMISSION_DENIED, 2 POSITION_UNAVAILABLE, 3 TIMEOUT
        const reason: GpsFailure = err.code === 1 ? 'denied' : err.code === 3 ? 'timeout' : 'unavailable'
        resolve({ ok: false, reason })
      },
      { enableHighAccuracy: true, timeout: timeoutMs, maximumAge: 0 },
    )
  })
}
