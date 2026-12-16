/**
 * Conversão dos horários "HH:MM" informados no cadastro em instantes absolutos
 * (epoch em segundos), considerando o fuso do aparelho e a virada da meia-noite.
 *
 * Regra do prazo (e de qualquer horário sem prazo associado):
 *   o horário vale para a ocorrência mais cedo que seja >= início da análise
 *   menos uma tolerância (padrão 6 h). Assim:
 *     - às 23:40, prazo "00:30"  → amanhã 00:30 (a de hoje passou há 23 h);
 *     - às 14:10, prazo "14:00"  → hoje 14:00 (já passou há 10 min: atraso real);
 *     - às 00:10, prazo "23:50"  → ontem 23:50 (passou há 20 min, não amanhã).
 *
 * Regra da disponibilidade do cliente quando há prazo:
 *   a ocorrência mais tardia que seja <= prazo (janela de no máximo 24 h).
 *   Ex.: às 22:00, "recebe a partir de 23:00" e prazo "00:30" → hoje 23:00 até amanhã 00:30.
 */

export const DEFAULT_PAST_TOLERANCE_SECONDS = 6 * 3600
const DAY = 86_400

export interface ClockTime {
  hours: number
  minutes: number
}

export function parseClock(value: string): ClockTime | null {
  const m = /^(\d{2}):(\d{2})$/.exec(value.trim())
  if (!m) return null
  const hours = Number(m[1])
  const minutes = Number(m[2])
  if (hours > 23 || minutes > 59) return null
  return { hours, minutes }
}

const formatters = new Map<string, Intl.DateTimeFormat>()
function formatter(timeZone: string): Intl.DateTimeFormat {
  let f = formatters.get(timeZone)
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
      second: 'numeric',
    })
    formatters.set(timeZone, f)
  }
  return f
}

interface LocalParts {
  year: number
  month: number
  day: number
  hour: number
  minute: number
  second: number
}

export function localParts(epochSeconds: number, timeZone: string): LocalParts {
  const parts: Record<string, number> = {}
  for (const p of formatter(timeZone).formatToParts(new Date(epochSeconds * 1000))) {
    if (p.type !== 'literal') parts[p.type] = Number(p.value)
  }
  return {
    year: parts.year ?? 0,
    month: parts.month ?? 0,
    day: parts.day ?? 0,
    hour: parts.hour ?? 0,
    minute: parts.minute ?? 0,
    second: parts.second ?? 0,
  }
}

/** Diferença (segundos) entre o horário local do fuso e UTC num instante. */
function offsetSeconds(epochSeconds: number, timeZone: string): number {
  const p = localParts(epochSeconds, timeZone)
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) / 1000 - epochSeconds
}

/** Converte uma data/hora local de um fuso em epoch (s). Aceita dia fora do mês (ex.: 32 → próximo mês). */
export function zonedToEpoch(
  year: number,
  month: number,
  day: number,
  hours: number,
  minutes: number,
  timeZone: string,
): number {
  const asUtc = Date.UTC(year, month - 1, day, hours, minutes, 0) / 1000
  const first = asUtc - offsetSeconds(asUtc, timeZone)
  // Segunda passada corrige mudanças de horário de verão entre os dois instantes.
  return asUtc - offsetSeconds(first, timeZone)
}

/** Ocorrências de um horário local no dia anterior, no dia e no dia seguinte ao instante de referência. */
function occurrences(clock: ClockTime, referenceTime: number, timeZone: string): number[] {
  const d = localParts(referenceTime, timeZone)
  return [-1, 0, 1].map((delta) => zonedToEpoch(d.year, d.month, d.day + delta, clock.hours, clock.minutes, timeZone))
}

/** Resolve um horário (prazo ou janela sem prazo) pela regra da meia-noite com tolerância. */
export function resolveClockTime(
  clock: ClockTime,
  referenceTime: number,
  timeZone: string,
  pastToleranceSeconds = DEFAULT_PAST_TOLERANCE_SECONDS,
): number {
  const threshold = referenceTime - pastToleranceSeconds
  const candidates = occurrences(clock, referenceTime, timeZone).filter((t) => t >= threshold)
  // A ocorrência de amanhã está sempre >= threshold (tolerância < 24 h).
  return Math.min(...candidates)
}

/** Resolve a disponibilidade do cliente como a ocorrência mais tardia <= prazo, dentro de 24 h. */
export function resolveWindowBeforeDeadline(
  clock: ClockTime,
  deadline: number,
  timeZone: string,
): number {
  const candidates = occurrences(clock, deadline, timeZone).filter((t) => t <= deadline && t > deadline - DAY)
  // Sempre existe exatamente uma ocorrência em (prazo − 24 h, prazo], salvo dias com horário de verão.
  return candidates.length > 0 ? Math.max(...candidates) : deadline
}

export interface OrderClockFields {
  deadline: string
  recipientAvailableFrom: string
}

export type ResolvedOrderTimes =
  | { ok: true; deadline: number | null; recipientAvailableFrom: number | null }
  | { ok: false; field: 'deadline' | 'recipientAvailableFrom' }

/** Converte os horários "HH:MM" de um pedido. Campos vazios viram `null` (sem restrição). */
export function resolveOrderTimes(
  fields: OrderClockFields,
  referenceTime: number,
  timeZone: string,
  pastToleranceSeconds = DEFAULT_PAST_TOLERANCE_SECONDS,
): ResolvedOrderTimes {
  const deadlineText = fields.deadline.trim()
  const windowText = fields.recipientAvailableFrom.trim()

  let deadline: number | null = null
  if (deadlineText) {
    const clock = parseClock(deadlineText)
    if (!clock) return { ok: false, field: 'deadline' }
    deadline = resolveClockTime(clock, referenceTime, timeZone, pastToleranceSeconds)
  }

  let recipientAvailableFrom: number | null = null
  if (windowText) {
    const clock = parseClock(windowText)
    if (!clock) return { ok: false, field: 'recipientAvailableFrom' }
    recipientAvailableFrom =
      deadline !== null
        ? resolveWindowBeforeDeadline(clock, deadline, timeZone)
        : resolveClockTime(clock, referenceTime, timeZone, pastToleranceSeconds)
  }

  return { ok: true, deadline, recipientAvailableFrom }
}

/** Fuso do aparelho (ex.: "America/Sao_Paulo"). */
export function deviceTimeZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone
}
