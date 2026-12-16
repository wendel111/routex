import { describe, expect, it } from 'vitest'
import { parseBatch, parseRecord, splitRecords } from './batchParser'

describe('splitRecords', () => {
  it('usa uma linha por registro quando não há blocos', () => {
    expect(splitRecords('Rua A, 1\n\nRua B, 2\nRua C, 3')).toEqual(['Rua A, 1', 'Rua B, 2', 'Rua C, 3'])
  })

  it('junta blocos de várias linhas separados por linha em branco', () => {
    const text = 'Rua A, 10\nCentro\nCampinas - SP\n\nRua B, 20\nCambuí\nCampinas - SP'
    expect(splitRecords(text)).toEqual(['Rua A, 10, Centro, Campinas - SP', 'Rua B, 20, Cambuí, Campinas - SP'])
  })

  it('ignora texto vazio', () => {
    expect(splitRecords('   \n  ')).toEqual([])
  })
})

describe('parseRecord', () => {
  it('interpreta o formato completo mais comum', () => {
    const r = parseRecord('Rua das Flores, 123 - Centro, São Paulo - SP, 01234-567')
    expect(r.fields).toMatchObject({
      street: 'Rua das Flores',
      number: '123',
      neighborhood: 'Centro',
      city: 'São Paulo',
      state: 'SP',
      postalCode: '01234-567',
    })
    expect(r.looksLikeAddress).toBe(true)
    expect(r.warnings).toEqual([])
  })

  it('separa número colado na rua, complemento e Cidade/UF', () => {
    const r = parseRecord('Av. Brasil 450, apto 12, Jardim América, Belo Horizonte/MG')
    expect(r.fields).toMatchObject({
      street: 'Av. Brasil',
      number: '450',
      complement: 'apto 12',
      neighborhood: 'Jardim América',
      city: 'Belo Horizonte',
      state: 'MG',
    })
  })

  it('não confunde números do nome da rua com o número do imóvel', () => {
    const r = parseRecord('Rua 25 de Março, 500 - Centro, São Paulo - SP')
    expect(r.fields.street).toBe('Rua 25 de Março')
    expect(r.fields.number).toBe('500')
  })

  it('extrai identificação do pedido e marcadores de lista', () => {
    const r = parseRecord('3) Pedido 1042: Rua Bahia, 77, Savassi, Belo Horizonte, MG')
    expect(r.fields.externalReference).toBe('1042')
    expect(r.fields.street).toBe('Rua Bahia')
    expect(r.fields.city).toBe('Belo Horizonte')
  })

  it('reconhece "s/n"', () => {
    expect(parseRecord('Estrada do Campo, s/n, Zona Rural, Itu - SP').fields.number).toBe('S/N')
  })

  it('aplica cidade e UF padrão quando ausentes', () => {
    const r = parseRecord('Rua Augusta, 900, Consolação', { city: 'São Paulo', state: 'sp' })
    expect(r.fields.city).toBe('São Paulo')
    expect(r.fields.state).toBe('SP')
  })

  it('sinaliza registros incompletos', () => {
    const r = parseRecord('Rua sem informações')
    expect(r.warnings).toContain('Número não identificado.')
    expect(r.warnings).toContain('Cidade não identificada.')
    expect(r.warnings).toContain('Estado (UF) não identificado.')
  })

  it('não presume que qualquer texto é endereço', () => {
    const r = parseRecord('Oi, tudo bem? Pode buscar os pedidos')
    expect(r.looksLikeAddress).toBe(false)
    expect(r.warnings).toContain('Não parece um endereço. Revise ou remova.')
  })
})

describe('parseBatch — critério de aceitação 2 (cinco endereços colados)', () => {
  it('separa os cinco registros', () => {
    const text = [
      '1. Rua das Flores, 123 - Centro, São Paulo - SP',
      '2. Av. Paulista, 1578 - Bela Vista, São Paulo - SP, 01310-200',
      '3. Rua Augusta, 900, Consolação, São Paulo/SP',
      '4. Alameda Santos, 45, apto 31, Jardim Paulista, São Paulo - SP',
      '5. Rua Oscar Freire, 379 - Pinheiros, São Paulo - SP',
    ].join('\n')
    const records = parseBatch(text)
    expect(records).toHaveLength(5)
    expect(records.every((r) => r.looksLikeAddress)).toBe(true)
    expect(records.map((r) => r.fields.number)).toEqual(['123', '1578', '900', '45', '379'])
    expect(records.every((r) => r.fields.state === 'SP' && r.fields.city === 'São Paulo')).toBe(true)
  })
})
