import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef, useState,
  type Dispatch, type ReactNode } from 'react'
import { classifyGeocode } from '../geocoding/classify'
import { edgeFunctionGeocoder } from '../geocoding/client'
import type { GeocodeResponse, Geocoder } from '../geocoding/types'
import { addressChanged, buildGeocodeQuery, type AddressFields } from '../orders/types'
import { draftReducer, getReadiness, loadDraft, saveDraft, type AnalysisDraft, type DraftAction, type Readiness } from './draft'

interface DraftContextValue {
  draft: AnalysisDraft
  dispatch: Dispatch<DraftAction>
  readiness: Readiness
  geocoder: Geocoder
  /** Geocodifica os pedidos indicados, ou todos os pendentes/com erro. */
  validateOrders: (localIds?: string[]) => Promise<void>
  validating: boolean
}

const DraftContext = createContext<DraftContextValue | null>(null)

/** Consultas simultâneas ao geocodificador: baixo para respeitar limites e custos (req. 5.4). */
const CONCURRENCY = 2

export function DraftProvider({ children, geocoder = edgeFunctionGeocoder }: { children: ReactNode; geocoder?: Geocoder }) {
  const [draft, dispatch] = useReducer(draftReducer, undefined, () => loadDraft())
  const draftRef = useRef(draft)
  const [running, setRunning] = useState(0)

  useEffect(() => {
    draftRef.current = draft
    saveDraft(draft)
  }, [draft])

  const validateOrders = useCallback(
    async (localIds?: string[]) => {
      const targets = draftRef.current.orders.filter((o) =>
        localIds ? localIds.includes(o.localId) : o.geocode.status === 'pending' || o.geocode.status === 'error',
      )
      if (!targets.length) return
      for (const o of targets) dispatch({ type: 'orders/geocode', localId: o.localId, geocode: { status: 'loading' } })

      setRunning((n) => n + 1)
      const queue = [...targets]
      const worker = async () => {
        for (let o = queue.shift(); o; o = queue.shift()) {
          let response: GeocodeResponse
          try {
            response = await geocoder.geocode(buildGeocodeQuery(o))
          } catch {
            response = { status: 'error', code: 'network' }
          }
          // Pedido removido ou com endereço editado durante a consulta: descarta o resultado.
          const current = draftRef.current.orders.find((x) => x.localId === o.localId)
          if (!current || addressChanged(current, o as AddressFields)) continue
          dispatch({ type: 'orders/geocode', localId: o.localId, geocode: classifyGeocode(o, response) })
        }
      }
      try {
        await Promise.all(Array.from({ length: CONCURRENCY }, worker))
      } finally {
        setRunning((n) => n - 1)
      }
    },
    [geocoder],
  )

  const value = useMemo<DraftContextValue>(
    () => ({
      draft,
      dispatch,
      readiness: getReadiness(draft),
      geocoder,
      validateOrders,
      validating: running > 0,
    }),
    [draft, geocoder, validateOrders, running],
  )

  return <DraftContext.Provider value={value}>{children}</DraftContext.Provider>
}

export function useDraft(): DraftContextValue {
  const ctx = useContext(DraftContext)
  if (!ctx) throw new Error('useDraft deve ser usado dentro de <DraftProvider>')
  return ctx
}
