import { useEffect } from 'react'
import { AdvancedMarker, APIProvider, Map, Pin, useMap } from '@vis.gl/react-google-maps'
import { ExternalLink, MapPin } from 'lucide-react'

export interface MapPoint {
  id: string
  latitude: number
  longitude: number
  label: string
  kind: 'origin' | 'order'
  /** Texto curto dentro do marcador (ex.: número do pedido). */
  glyph?: string
}

// Chave de NAVEGADOR (pública por natureza), restrita por domínio no console do Google.
// Diferente da chave de servidor usada na geocodificação.
const BROWSER_KEY = import.meta.env.VITE_GOOGLE_MAPS_BROWSER_KEY as string | undefined
const MAP_ID = (import.meta.env.VITE_GOOGLE_MAPS_MAP_ID as string | undefined) || 'DEMO_MAP_ID'

export const isMapConfigured = Boolean(BROWSER_KEY)

export function googleMapsPointUrl(lat: number, lng: number): string {
  return `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`
}

function FitBounds({ points }: { points: MapPoint[] }) {
  const map = useMap()
  const key = points.map((p) => `${p.latitude},${p.longitude}`).join('|')

  useEffect(() => {
    if (!map || points.length === 0) return
    if (points.length === 1) {
      map.setCenter({ lat: points[0]!.latitude, lng: points[0]!.longitude })
      map.setZoom(16)
      return
    }
    const bounds = new google.maps.LatLngBounds()
    for (const p of points) bounds.extend({ lat: p.latitude, lng: p.longitude })
    map.fitBounds(bounds, 48)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, key])

  return null
}

/** Mapa com a partida e os destinos validados. Sem chave configurada, lista os pontos com links. */
export function LocationMap({ points, className = 'h-64' }: { points: MapPoint[]; className?: string }) {
  if (points.length === 0) return null

  if (!BROWSER_KEY) {
    return (
      <div className="rounded-xl bg-navy-50 p-3 ring-1 ring-navy-100">
        <p className="mb-2 text-sm text-navy-600">
          Mapa indisponível neste ambiente (chave do Google Maps não configurada). Pontos localizados:
        </p>
        <ul className="flex flex-col gap-1.5">
          {points.map((p) => (
            <li key={p.id} className="flex items-center justify-between gap-2 text-sm">
              <span className="flex min-w-0 items-center gap-1.5">
                <MapPin className={`size-4 shrink-0 ${p.kind === 'origin' ? 'text-ok-600' : 'text-navy-600'}`} aria-hidden />
                <span className="truncate">{p.label}</span>
                <span className="shrink-0 text-navy-400 tabular-nums">
                  {p.latitude.toFixed(5)}, {p.longitude.toFixed(5)}
                </span>
              </span>
              <a
                href={googleMapsPointUrl(p.latitude, p.longitude)}
                target="_blank"
                rel="noreferrer"
                className="flex shrink-0 items-center gap-1 font-medium text-navy-700 underline"
              >
                Ver <ExternalLink className="size-3.5" aria-hidden />
              </a>
            </li>
          ))}
        </ul>
      </div>
    )
  }

  const first = points[0]!
  return (
    <APIProvider apiKey={BROWSER_KEY} language="pt-BR" region="BR">
      <div className={`overflow-hidden rounded-xl ring-1 ring-navy-100 ${className}`}>
        <Map
          mapId={MAP_ID}
          defaultCenter={{ lat: first.latitude, lng: first.longitude }}
          defaultZoom={14}
          gestureHandling="cooperative"
          disableDefaultUI
          zoomControl
          className="size-full"
        >
          {points.map((p) => (
            <AdvancedMarker key={p.id} position={{ lat: p.latitude, lng: p.longitude }} title={p.label}>
              {p.kind === 'origin' ? (
                <Pin background="#16a34a" borderColor="#15803d" glyphColor="#ffffff" />
              ) : (
                <Pin background="#0b1f3a" borderColor="#071427" glyphColor="#ffffff" glyph={p.glyph} />
              )}
            </AdvancedMarker>
          ))}
          <FitBounds points={points} />
        </Map>
      </div>
    </APIProvider>
  )
}
