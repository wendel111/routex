import { isBrState } from '../addresses/brStates'
import { NO_NUMBER, type OrderFields } from './types'

export type FieldKey = keyof OrderFields

export interface ValidationIssue {
  field: FieldKey
  message: string
}

export interface ValidationResult {
  /** Impedem o cadastro do pedido. */
  errors: ValidationIssue[]
  /** Recomendações; não impedem o cadastro (req. 3.3: bairro "recomendado"). */
  warnings: ValidationIssue[]
}

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/
const CEP_RE = /^\d{5}-?\d{3}$/

export function validateOrderFields(f: OrderFields): ValidationResult {
  const errors: ValidationIssue[] = []
  const warnings: ValidationIssue[] = []

  const street = f.street.trim()
  if (street.length < 3) errors.push({ field: 'street', message: 'Informe a rua ou avenida.' })
  else if (street.length > 300) errors.push({ field: 'street', message: 'Endereço muito longo.' })

  const number = f.number.trim()
  if (!number) {
    errors.push({ field: 'number', message: 'Informe o número ou marque "sem número".' })
  } else if (number.toUpperCase() !== NO_NUMBER && (number.length > 20 || !/\d/.test(number))) {
    errors.push({ field: 'number', message: 'Número inválido. Use "sem número" quando não houver.' })
  }

  if (f.city.trim().length < 2) errors.push({ field: 'city', message: 'Informe a cidade.' })
  if (!isBrState(f.state.trim().toUpperCase())) errors.push({ field: 'state', message: 'Selecione o estado (UF).' })

  if (f.postalCode.trim() && !CEP_RE.test(f.postalCode.trim())) {
    errors.push({ field: 'postalCode', message: 'CEP deve ter 8 dígitos (00000-000).' })
  }

  if (f.deadline && !TIME_RE.test(f.deadline)) errors.push({ field: 'deadline', message: 'Horário inválido.' })
  if (f.availableFrom && !TIME_RE.test(f.availableFrom)) {
    errors.push({ field: 'availableFrom', message: 'Horário inválido.' })
  }
  if (TIME_RE.test(f.deadline) && TIME_RE.test(f.availableFrom) && f.availableFrom >= f.deadline) {
    errors.push({ field: 'deadline', message: 'O prazo deve ser depois do horário de disponibilidade.' })
  }

  if (!Number.isInteger(f.capacityUnits) || f.capacityUnits < 1 || f.capacityUnits > 1000) {
    errors.push({ field: 'capacityUnits', message: 'Use um número inteiro entre 1 e 1000.' })
  }

  if (f.externalReference.length > 60) {
    errors.push({ field: 'externalReference', message: 'Identificação muito longa (máx. 60).' })
  }
  if (f.notes.length > 500) errors.push({ field: 'notes', message: 'Observação muito longa (máx. 500).' })

  if (!f.neighborhood.trim()) {
    warnings.push({ field: 'neighborhood', message: 'Bairro não informado: a localização pode ficar menos precisa.' })
  }

  return { errors, warnings }
}

export function issuesByField(issues: ValidationIssue[]): Partial<Record<FieldKey, string>> {
  const out: Partial<Record<FieldKey, string>> = {}
  for (const i of issues) out[i.field] ??= i.message
  return out
}
