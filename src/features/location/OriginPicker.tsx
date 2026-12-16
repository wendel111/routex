import { useState, type FormEvent } from 'react'
import { AlertTriangle, CheckCircle2, Keyboard, LocateFixed, MapPinned, RotateCw, Search } from 'lucide-react'
import { Alert, Button } from '../../components/form'
import { useDraft } from '../analysis/DraftContext'
import type { Origin } from '../analysis/draft'
import { CandidateChoice } from '../geocoding/CandidateChoice'
import { classifyGeocode } from '../geocoding/classify'
import type { GeocodeCandidate, GeocodeState } from '../geocoding/types'
import { LocationMap } from '../maps/LocationMap'
import { AddressInputs } from '../orders/AddressInputs'
import { EMPTY_ORDER_FIELDS, buildGeocodeQuery, type AddressFields } from '../orders/types'
import { issuesByField, validateOrderFields } from '../orders/validation'
import { GPS_FAILURE_MESSAGES, LOW_ACCURACY_METERS, requestCurrentPosition, type GpsFailure } from './geolocation'

const timeFmt = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit' })

function originSummary(o: Origin): string {
  return o.source === 'gps'
    ? `Localização atual (GPS, precisão ±${Math.round(o.accuracyMeters)} m, capturada às ${timeFmt.format(new Date(o.capturedAt))})`
    : `Endereço informado: ${o.address}`
}

/** Ponto de partida: GPS com alternativa manual (req. 2.2). */
export function OriginPicker() {
  const { draft, dispatch, geocoder } = useDraft()
  const origin = draft.origin

  const [mode, setMode] = useState<'choose' | 'manual'>('choose')
  const [gpsLoading, setGpsLoading] = useState(false)
  const [gpsFailure, setGpsFailure] = useState<GpsFailure | null>(null)

  const [address, setAddress] = useState<AddressFields>(EMPTY_ORDER_FIELDS)
  const [submitted, setSubmitted] = useState(false)
  const [lookup, setLookup] = useState<GeocodeState | null>(null)

  async function useGps() {
    setGpsLoading(true)
    setGpsFailure(null)
    const result = await requestCurrentPosition()
    setGpsLoading(false)
    if (result.ok) {
      const { ok: _ok, ...pos } = result
      dispatch({ type: 'origin/set', origin: { source: 'gps', ...pos, confirmed: false } })
    } else {
      setGpsFailure(result.reason)
      setMode('manual')
    }
  }

  const addressErrors = validateOrderFields({ ...EMPTY_ORDER_FIELDS, ...address }).errors

  async function lookupAddress(e: FormEvent) {
    e.preventDefault()
    setSubmitted(true)
    if (addressErrors.length) return
    setLookup({ status: 'loading' })
    const response = await geocoder.geocode(buildGeocodeQuery(address)).catch(() => ({ status: 'error', code: 'network' }) as const)
    const state = classifyGeocode(address, response)
    setLookup(state)
    if (state.status === 'validated') setManualOrigin(state.candidate)
  }

  function setManualOrigin(c: GeocodeCandidate) {
    dispatch({
      type: 'origin/set',
      origin: { source: 'manual', latitude: c.latitude, longitude: c.longitude, address: c.formattedAddress, confirmed: false },
    })
    setLookup(null)
  }

  function restart() {
    dispatch({ type: 'origin/clear' })
    setMode('choose')
    setGpsFailure(null)
    setLookup(null)
  }

  // --- Partida definida --------------------------------------------------
  if (origin) {
    const lowAccuracy = origin.source === 'gps' && origin.accuracyMeters > LOW_ACCURACY_METERS
    return (
      <div className="flex flex-col gap-3">
        {origin.confirmed ? (
          <Alert tone="ok" icon={<CheckCircle2 className="size-4" aria-hidden />}>
            <strong>Partida confirmada.</strong> {originSummary(origin)}
          </Alert>
        ) : (
          <p className="text-sm text-navy-700">{originSummary(origin)}</p>
        )}
        {!origin.confirmed && lowAccuracy && (
          <Alert tone="warn" icon={<AlertTriangle className="size-4" aria-hidden />}>
            A precisão do GPS está baixa. Confira o ponto no mapa ou informe o endereço de partida.
          </Alert>
        )}
        {!origin.confirmed && (
          <LocationMap
            points={[{ id: 'origin', latitude: origin.latitude, longitude: origin.longitude, label: 'Partida', kind: 'origin' }]}
            className="h-56"
          />
        )}
        <div className="flex flex-wrap gap-2">
          {!origin.confirmed && (
            <Button variant="success" className="flex-1" icon={<CheckCircle2 className="size-5" aria-hidden />} onClick={() => dispatch({ type: 'origin/confirm' })}>
              Confirmar partida
            </Button>
          )}
          <Button variant="secondary" className={origin.confirmed ? '' : 'flex-1'} icon={<RotateCw className="size-5" aria-hidden />} onClick={restart}>
            Alterar
          </Button>
        </div>
      </div>
    )
  }

  // --- Escolha / endereço manual ------------------------------------------
  return (
    <div className="flex flex-col gap-3">
      {gpsFailure && (
        <Alert tone="warn" icon={<AlertTriangle className="size-4" aria-hidden />}>
          {GPS_FAILURE_MESSAGES[gpsFailure]}
        </Alert>
      )}

      {mode === 'choose' && (
        <div className="grid gap-2 sm:grid-cols-2">
          <Button variant="primary" loading={gpsLoading} icon={<LocateFixed className="size-5" aria-hidden />} onClick={useGps}>
            {gpsLoading ? 'Obtendo localização…' : 'Usar minha localização'}
          </Button>
          <Button variant="secondary" icon={<Keyboard className="size-5" aria-hidden />} onClick={() => setMode('manual')}>
            Informar endereço
          </Button>
        </div>
      )}

      {mode === 'manual' && (
        <form onSubmit={lookupAddress} noValidate className="flex flex-col gap-3">
          <AddressInputs
            value={address}
            onChange={(a) => {
              setAddress(a)
              setLookup(null)
            }}
            errors={submitted ? issuesByField(addressErrors) : {}}
            showComplement={false}
            showPostalCode={false}
          />

          {lookup?.status === 'ambiguous' && (
            <div className="flex flex-col gap-2">
              <p className="text-sm text-warn-700">{lookup.reason}</p>
              <CandidateChoice candidates={lookup.candidates} onChoose={setManualOrigin} confirmLabel="Usar este endereço" />
            </div>
          )}
          {lookup?.status === 'not_found' && <Alert tone="danger">{lookup.reason}</Alert>}
          {lookup?.status === 'error' && <Alert tone="danger">{lookup.message}</Alert>}

          <div className="flex gap-2">
            <Button variant="secondary" className="flex-1" icon={<MapPinned className="size-5" aria-hidden />} loading={gpsLoading} onClick={useGps}>
              Tentar GPS
            </Button>
            <Button type="submit" variant="primary" className="flex-1" loading={lookup?.status === 'loading'} icon={<Search className="size-5" aria-hidden />}>
              Localizar
            </Button>
          </div>
        </form>
      )}
    </div>
  )
}
