import { normalizeText } from '../addresses/brStates'
import { NO_NUMBER, type AddressFields } from '../orders/types'
import type { GeocodeCandidate, GeocodeErrorCode, GeocodeResponse, GeocodeState } from './types'

/**
 * Decide se um endereço pode ser usado com segurança (req. 3.4):
 * - validado automaticamente só com UMA correspondência precisa, na cidade/UF informadas;
 * - várias correspondências ou dúvidas → o usuário escolhe/confirma;
 * - nada encontrado ou só localização aproximada → bloqueia até o endereço ser corrigido.
 */

export const ERROR_MESSAGES: Record<GeocodeErrorCode, string> = {
  not_configured: 'Serviço de endereços não configurado neste ambiente.',
  rate_limited: 'Limite de consultas atingido. Aguarde alguns instantes e tente novamente.',
  provider_error: 'O serviço de mapas não respondeu corretamente. Tente novamente.',
  invalid_request: 'Endereço com formato inválido para consulta. Revise os dados.',
  network: 'Falha de conexão ao consultar o endereço. Verifique a internet e tente novamente.',
}

function sameCity(a: string | undefined, b: string): boolean | undefined {
  return a === undefined ? undefined : normalizeText(a) === normalizeText(b)
}

function sameState(a: string | undefined, b: string): boolean | undefined {
  return a === undefined ? undefined : a.toUpperCase() === b.trim().toUpperCase()
}

/** true = confere, false = diverge, undefined = fornecedor não informou. */
function regionMatch(c: GeocodeCandidate, f: AddressFields): boolean | undefined {
  const city = sameCity(c.components.city, f.city)
  const state = sameState(c.components.state, f.state)
  if (city === false || state === false) return false
  if (city === undefined || state === undefined) return undefined
  return true
}

function numberMatch(c: GeocodeCandidate, f: AddressFields): boolean | undefined {
  const informed = f.number.trim().toUpperCase()
  if (!informed || informed === NO_NUMBER) return true
  if (!c.components.number) return undefined
  return normalizeText(c.components.number) === normalizeText(informed)
}

export function classifyGeocode(fields: AddressFields, response: GeocodeResponse): GeocodeState {
  if (response.status === 'error') {
    return { status: 'error', code: response.code, message: ERROR_MESSAGES[response.code] }
  }
  if (response.status === 'not_found' || response.candidates.length === 0) {
    return { status: 'not_found', reason: 'Endereço não encontrado. Revise rua, número, bairro e cidade.' }
  }

  const inRegion = response.candidates.filter((c) => regionMatch(c, fields) !== false)
  if (inRegion.length === 0) {
    return {
      status: 'not_found',
      reason: `Só encontramos endereços fora de ${fields.city.trim()} - ${fields.state.trim().toUpperCase()}. Revise a cidade e o estado.`,
    }
  }

  const usable = inRegion.filter((c) => c.precision !== 'approximate')
  if (usable.length === 0) {
    return {
      status: 'not_found',
      reason: 'Só foi possível localizar o bairro ou a cidade, o que não é preciso o suficiente. Confira rua e número.',
    }
  }

  if (usable.length > 1) {
    return {
      status: 'ambiguous',
      candidates: usable,
      reason: `Encontramos ${usable.length} endereços possíveis. Escolha o correto.`,
    }
  }

  const only = usable[0]!
  const region = regionMatch(only, fields)
  const number = numberMatch(only, fields)
  const precise = only.precision === 'exact' || only.precision === 'interpolated'

  if (precise && !only.partialMatch && region === true && number === true) {
    return { status: 'validated', candidate: only, confirmedBy: 'auto' }
  }

  let reason: string
  if (number === false) reason = `O número encontrado (${only.components.number}) difere do informado. Confirme se é o local certo.`
  else if (!precise || number === undefined) reason = 'O número não foi localizado com precisão. Confira o ponto no mapa antes de confirmar.'
  else if (region === undefined) reason = 'Não foi possível confirmar a cidade. Confira o endereço encontrado.'
  else reason = 'Correspondência parcial. Confira se é o endereço certo.'

  return { status: 'ambiguous', candidates: [only], reason }
}

/** Status persistido no banco (delivery_orders.validation_status). */
export function toValidationStatus(state: GeocodeState): 'pending' | 'validated' | 'ambiguous' | 'not_found' {
  switch (state.status) {
    case 'validated':
    case 'ambiguous':
    case 'not_found':
      return state.status
    default:
      return 'pending'
  }
}
