import { isBrState } from '../addresses/brStates'
import { EMPTY_ORDER_FIELDS, NO_NUMBER, type OrderFields } from './types'

/**
 * Interpretação de endereços colados em lote (req. 3.3, método B).
 *
 * É uma heurística: o resultado SEMPRE passa por revisão do usuário antes de virar
 * pedido. Nenhum texto é presumido como endereço válido — registros duvidosos são
 * sinalizados e a validação final é feita pela geocodificação.
 */

export interface ParsedRecord {
  /** Texto original do registro. */
  raw: string
  fields: OrderFields
  /** Observações sobre o que não pôde ser identificado. */
  warnings: string[]
  /** false quando o texto não tem cara de endereço (sem tipo de logradouro nem número). */
  looksLikeAddress: boolean
}

export interface BatchDefaults {
  city?: string
  state?: string
}

const LIST_PREFIX_RE = /^(?:\d{1,3}\s*[).:-]\s+|[-•*·>]\s*)/
const ORDER_REF_RE = /^(?:pedido|ped\.?|entrega|ordem)\s*(?:n[ºo°.]?\s*)?#?\s*([\w-]{1,20})\s*[:\-–—]\s*/i
const HASH_REF_RE = /^#\s*([\w-]{1,20})\s*[:\-–—]?\s+/
const CEP_RE = /(?:cep[:\s]*)?\b(\d{5})-?(\d{3})\b/i
const SEGMENT_SPLIT_RE = /\s*[,;|]\s*|\s+[-–—]\s+/
const STREET_TYPE_RE =
  /^(?:rua|r\.|av\.?|avenida|alameda|al\.|travessa|trav\.?|tv\.?|estrada|estr\.?|rodovia|rod\.?|pra[çc]a|p[çc]\.?|largo|viela|beco|servid[ãa]o|ladeira|vila|via|quadra|qd\.?|setor|conjunto|parque|passagem|caminho|acesso|marginal)\b/i
const COMPLEMENT_RE =
  /^(?:apto?\.?|ap\.?|apartamento|bloco|bl\.?|casa|cs\.?|sala|sl\.?|conj\.?|lote|lt\.?|fundos|loja|lj\.?|andar|torre|cobertura|galp[ãa]o|box|km)\b/i
const NUMBER_ONLY_RE = /^(?:n[ºo°.]?\s*)?(\d{1,6}[A-Za-z]?|s\/?n|sem n[úu]mero)$/i
const TRAILING_NUMBER_RE = /^(.*?\D)\s*(?:,\s*)?(?:n[ºo°.]?\s*)?(\d{1,6}[A-Za-z]?)$/i

/** Linha que claramente inicia um novo endereço (logradouro, marcador de lista ou nº do pedido). */
function startsRecord(line: string): boolean {
  const stripped = line.replace(LIST_PREFIX_RE, '')
  return (
    stripped !== line ||
    STREET_TYPE_RE.test(stripped) ||
    ORDER_REF_RE.test(stripped) ||
    HASH_REF_RE.test(stripped)
  )
}

/**
 * Divide o texto em registros.
 * - Sem linhas em branco: uma linha por registro.
 * - Com linhas em branco: cada bloco é um registro em várias linhas, mas uma linha
 *   que começa um novo endereço (ex.: "Rua ...") abre outro registro dentro do bloco.
 */
export function splitRecords(text: string): string[] {
  const normalized = text.replace(/\r\n?/g, '\n').trim()
  if (!normalized) return []

  const blocks = normalized.split(/\n\s*\n/).map((b) => b.split('\n').map((l) => l.trim()).filter(Boolean))

  let records: string[]
  if (blocks.length === 1) {
    records = blocks[0] ?? []
  } else {
    records = []
    for (const block of blocks) {
      let current: string[] = []
      for (const line of block) {
        if (current.length > 0 && startsRecord(line)) {
          records.push(current.join(', '))
          current = []
        }
        current.push(line)
      }
      if (current.length) records.push(current.join(', '))
    }
  }
  return records.map((r) => r.replace(/\s+/g, ' ').trim()).filter((r) => r.length > 0)
}

function normalizeNumber(value: string): string {
  return /^s\/?n$|^sem n[úu]mero$/i.test(value) ? NO_NUMBER : value.toUpperCase()
}

export function parseRecord(raw: string, defaults: BatchDefaults = {}): ParsedRecord {
  const fields: OrderFields = { ...EMPTY_ORDER_FIELDS }
  const warnings: string[] = []
  let text = raw.trim().replace(LIST_PREFIX_RE, '')

  const refMatch = text.match(ORDER_REF_RE) ?? text.match(HASH_REF_RE)
  if (refMatch?.[1]) {
    fields.externalReference = refMatch[1]
    text = text.slice(refMatch[0].length)
  }

  const cep = text.match(CEP_RE)
  if (cep) {
    fields.postalCode = `${cep[1]}-${cep[2]}`
    text = text.replace(cep[0], ' ')
  }

  let segments = text
    .split(SEGMENT_SPLIT_RE)
    .map((s) => s.trim().replace(/^[-–—]+|[-–—]+$/g, '').trim())
    .filter(Boolean)

  // "Cidade/UF" ou "Cidade - UF" no fim
  const last = segments.at(-1)
  const cityUf = last?.match(/^(.+?)\s*\/\s*([A-Za-z]{2})$/)
  if (cityUf?.[1] && cityUf[2] && isBrState(cityUf[2].toUpperCase())) {
    segments = [...segments.slice(0, -1), cityUf[1], cityUf[2]]
  }

  // UF: último segmento com 2 letras válidas
  const ufCandidate = segments.at(-1)
  if (ufCandidate && /^[A-Za-z]{2}$/.test(ufCandidate) && isBrState(ufCandidate.toUpperCase())) {
    fields.state = ufCandidate.toUpperCase()
    segments.pop()
    // Cidade: segmento imediatamente anterior à UF (se não for número/complemento)
    const cityCandidate = segments.at(-1)
    if (cityCandidate && segments.length > 1 && !/\d/.test(cityCandidate) && !COMPLEMENT_RE.test(cityCandidate)) {
      fields.city = cityCandidate
      segments.pop()
    }
  }

  // Rua (+ número quando vem no mesmo segmento)
  const streetSegment = segments.shift() ?? ''
  const streetNum = streetSegment.match(TRAILING_NUMBER_RE)
  if (streetNum?.[1] && streetNum[2] && STREET_TYPE_RE.test(streetSegment)) {
    fields.street = streetNum[1].replace(/[,\s]+$/, '').trim()
    fields.number = normalizeNumber(streetNum[2])
  } else {
    fields.street = streetSegment
  }

  const leftovers: string[] = []
  const complements: string[] = []
  for (const seg of segments) {
    const num = seg.match(NUMBER_ONLY_RE)
    if (!fields.number && num?.[1]) {
      fields.number = normalizeNumber(num[1])
    } else if (COMPLEMENT_RE.test(seg)) {
      complements.push(seg)
    } else if (!fields.neighborhood && !/^\d+$/.test(seg)) {
      fields.neighborhood = seg.replace(/^bairro[:\s]+/i, '')
    } else {
      leftovers.push(seg)
    }
  }
  fields.complement = complements.join(' - ')
  if (leftovers.length) {
    fields.notes = `Trecho não identificado: ${leftovers.join(', ')}`
    warnings.push('Parte do texto não foi identificada (veja observações).')
  }

  if (!fields.city && defaults.city) fields.city = defaults.city.trim()
  if (!fields.state && defaults.state) fields.state = defaults.state.trim().toUpperCase()

  const looksLikeAddress = STREET_TYPE_RE.test(fields.street) || Boolean(fields.number)
  if (!looksLikeAddress) warnings.push('Não parece um endereço. Revise ou remova.')
  if (!fields.number) warnings.push('Número não identificado.')
  if (!fields.city) warnings.push('Cidade não identificada.')
  if (!fields.state) warnings.push('Estado (UF) não identificado.')
  if (!fields.neighborhood) warnings.push('Bairro não identificado.')

  return { raw, fields, warnings, looksLikeAddress }
}

export function parseBatch(text: string, defaults: BatchDefaults = {}): ParsedRecord[] {
  return splitRecords(text).map((r) => parseRecord(r, defaults))
}
