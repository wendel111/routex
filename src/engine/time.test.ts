import { describe, expect, it } from 'vitest'
import { localParts, parseClock, resolveClockTime, resolveOrderTimes, zonedToEpoch } from './time'

const SP = 'America/Sao_Paulo'
const at = (y: number, mo: number, d: number, h: number, mi: number, tz = SP) => zonedToEpoch(y, mo, d, h, mi, tz)
const clock = (v: string) => {
  const c = parseClock(v)
  if (!c) throw new Error(v)
  return c
}

describe('parseClock', () => {
  it('aceita HH:MM válido e recusa o resto', () => {
    expect(parseClock('00:30')).toEqual({ hours: 0, minutes: 30 })
    expect(parseClock('23:59')).toEqual({ hours: 23, minutes: 59 })
    for (const bad of ['24:00', '12:60', '9:00', '', 'ab:cd']) expect(parseClock(bad)).toBeNull()
  })
})

describe('zonedToEpoch', () => {
  it('converte horário de São Paulo (UTC−3) para epoch', () => {
    expect(at(2026, 12, 16, 10, 0)).toBe(Date.UTC(2026, 11, 16, 13, 0) / 1000)
  })
  it('respeita horário de verão em outro fuso (Nova York, março)', () => {
    // 09/03/2026 já em EDT (UTC−4)
    expect(at(2026, 3, 9, 12, 0, 'America/New_York')).toBe(Date.UTC(2026, 2, 9, 16, 0) / 1000)
    // 06/03/2026 ainda em EST (UTC−5)
    expect(at(2026, 3, 6, 12, 0, 'America/New_York')).toBe(Date.UTC(2026, 2, 6, 17, 0) / 1000)
  })
  it('aceita dia excedente (virada de mês e de ano)', () => {
    expect(at(2026, 12, 32, 0, 30)).toBe(at(2027, 1, 1, 0, 30))
  })
})

describe('resolveClockTime — regra da meia-noite (teste 8)', () => {
  it('às 23:40, prazo 00:30 vale para amanhã', () => {
    expect(resolveClockTime(clock('00:30'), at(2026, 12, 16, 23, 40), SP)).toBe(at(2026, 12, 17, 0, 30))
  })
  it('às 23:40, prazo 23:10 é de hoje (já passou: atraso real)', () => {
    expect(resolveClockTime(clock('23:10'), at(2026, 12, 16, 23, 40), SP)).toBe(at(2026, 12, 16, 23, 10))
  })
  it('às 00:10, prazo 23:50 é de ontem (passou há 20 min), não de amanhã', () => {
    expect(resolveClockTime(clock('23:50'), at(2026, 12, 17, 0, 10), SP)).toBe(at(2026, 12, 16, 23, 50))
  })
  it('na virada do ano', () => {
    expect(resolveClockTime(clock('00:15'), at(2026, 12, 31, 23, 50), SP)).toBe(at(2027, 1, 1, 0, 15))
  })
  it('horário mais de 6 h no passado vai para o dia seguinte', () => {
    expect(resolveClockTime(clock('08:00'), at(2026, 12, 16, 20, 0), SP)).toBe(at(2026, 12, 17, 8, 0))
  })
  it('resultado está sempre em [referência − 6 h, referência + 18 h]', () => {
    const ref = at(2026, 12, 16, 15, 37)
    for (let h = 0; h < 24; h++) {
      for (const m of [0, 37, 59]) {
        const t = resolveClockTime({ hours: h, minutes: m }, ref, SP)
        expect(t).toBeGreaterThanOrEqual(ref - 6 * 3600)
        expect(t).toBeLessThan(ref + 18 * 3600)
        const p = localParts(t, SP)
        expect([p.hour, p.minute]).toEqual([h, m])
      }
    }
  })
})

describe('resolveOrderTimes', () => {
  const ref = at(2026, 12, 16, 22, 0)

  it('campos vazios viram null (sem restrição)', () => {
    expect(resolveOrderTimes({ deadline: '', recipientAvailableFrom: '' }, ref, SP)).toEqual({
      ok: true,
      deadline: null,
      recipientAvailableFrom: null,
    })
  })

  it('janela que atravessa a meia-noite: recebe a partir de 23:00, prazo 00:30', () => {
    expect(resolveOrderTimes({ deadline: '00:30', recipientAvailableFrom: '23:00' }, ref, SP)).toEqual({
      ok: true,
      deadline: at(2026, 12, 17, 0, 30),
      recipientAvailableFrom: at(2026, 12, 16, 23, 0),
    })
  })

  it('janela já aberta antes do início da análise fica no passado (sem espera)', () => {
    const r = resolveOrderTimes({ deadline: '23:30', recipientAvailableFrom: '21:00' }, ref, SP)
    expect(r).toEqual({ ok: true, deadline: at(2026, 12, 16, 23, 30), recipientAvailableFrom: at(2026, 12, 16, 21, 0) })
  })

  it('disponibilidade nunca fica depois do prazo', () => {
    const r = resolveOrderTimes({ deadline: '22:30', recipientAvailableFrom: '23:00' }, ref, SP)
    expect(r.ok).toBe(true)
    if (r.ok) expect(r.recipientAvailableFrom).toBeLessThanOrEqual(r.deadline ?? Infinity)
  })

  it('recusa horário mal formatado', () => {
    expect(resolveOrderTimes({ deadline: '25:00', recipientAvailableFrom: '' }, ref, SP)).toEqual({
      ok: false,
      field: 'deadline',
    })
  })
})
