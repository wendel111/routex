import type { GeocodeState } from '../geocoding/types'

/** Campos de endereço do cadastro (req. 3.3). `street` corresponde a `address` no banco. */
export interface AddressFields {
  street: string
  /** Número do imóvel, ou "S/N" quando não se aplica. */
  number: string
  complement: string
  neighborhood: string
  city: string
  /** UF em maiúsculas. */
  state: string
  postalCode: string
}

export interface OrderFields extends AddressFields {
  externalReference: string
  /** Horário limite de entrega "HH:MM" (opcional, vazio = sem prazo). */
  deadline: string
  /** Horário em que o pedido fica disponível "HH:MM" (opcional). */
  availableFrom: string
  capacityUnits: number
  notes: string
}

export interface OrderDraft extends OrderFields {
  localId: string
  /** Número sequencial usado para rotular pedidos sem identificação. */
  seq: number
  geocode: GeocodeState
}

export const NO_NUMBER = 'S/N'

export const EMPTY_ORDER_FIELDS: OrderFields = {
  externalReference: '',
  street: '',
  number: '',
  complement: '',
  neighborhood: '',
  city: '',
  state: '',
  postalCode: '',
  deadline: '',
  availableFrom: '',
  capacityUnits: 1,
  notes: '',
}

export const ADDRESS_KEYS: readonly (keyof AddressFields)[] = [
  'street', 'number', 'complement', 'neighborhood', 'city', 'state', 'postalCode',
]

export function pickOrderFields(source: OrderFields): OrderFields {
  const { externalReference, street, number, complement, neighborhood, city, state, postalCode,
    deadline, availableFrom, capacityUnits, notes } = source
  return { externalReference, street, number, complement, neighborhood, city, state, postalCode,
    deadline, availableFrom, capacityUnits, notes }
}

export function addressChanged(a: AddressFields, b: AddressFields): boolean {
  return ADDRESS_KEYS.some((k) => a[k].trim() !== b[k].trim())
}

export function orderLabel(order: Pick<OrderDraft, 'externalReference' | 'seq'>): string {
  const ref = order.externalReference.trim()
  return ref ? ref : `Pedido ${String(order.seq).padStart(2, '0')}`
}

/** "Rua X, 123 - Apto 4 - Bairro, Cidade - UF" */
export function formatAddressLine(f: AddressFields): string {
  const streetPart = [f.street.trim(), f.number.trim()].filter(Boolean).join(', ')
  const first = [streetPart, f.complement.trim(), f.neighborhood.trim()].filter(Boolean).join(' - ')
  const cityPart = [f.city.trim(), f.state.trim()].filter(Boolean).join(' - ')
  return [first, cityPart].filter(Boolean).join(', ')
}

/** Texto enviado ao geocodificador. O complemento não ajuda a localizar e é omitido. */
export function buildGeocodeQuery(f: AddressFields): string {
  const number = f.number.trim().toUpperCase() === NO_NUMBER ? '' : f.number.trim()
  const streetPart = [f.street.trim(), number].filter(Boolean).join(', ')
  return [streetPart, f.neighborhood.trim(), `${f.city.trim()} - ${f.state.trim()}`, f.postalCode.trim(), 'Brasil']
    .filter(Boolean)
    .join(', ')
}
