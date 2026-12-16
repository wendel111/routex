import { useState } from 'react'
import { AlertTriangle, ArrowLeft, ListChecks, Pencil, Trash2, XCircle } from 'lucide-react'
import { Alert, Button, SelectField, TextAreaField, TextField } from '../../components/form'
import { BR_STATES } from '../addresses/brStates'
import { newLocalId } from '../analysis/draft'
import { parseBatch } from './batchParser'
import { OrderForm } from './OrderForm'
import { formatAddressLine, type OrderFields } from './types'
import { validateOrderFields } from './validation'

interface ReviewItem {
  id: string
  raw: string
  fields: OrderFields
  parserWarnings: string[]
  looksLikeAddress: boolean
  /** Revisado pelo usuário no formulário. */
  edited: boolean
}

const PLACEHOLDER = `Cole um endereço por linha. Exemplo:
Rua das Flores, 123 - Centro, São Paulo - SP
Av. Paulista, 1578, apto 4 - Bela Vista, São Paulo/SP
Pedido 1042: Rua Augusta, 900, Consolação`

function issuesOf(item: ReviewItem) {
  const { errors, warnings } = validateOrderFields(item.fields)
  const blocking = errors.map((e) => e.message)
  if (!item.looksLikeAddress && !item.edited) blocking.unshift('Não parece um endereço. Edite ou remova.')
  const notices = warnings.map((w) => w.message)
  if (!item.edited) notices.push(...item.parserWarnings.filter((w) => w.startsWith('Parte do texto')))
  return { blocking, notices }
}

/** Inserção em lote (req. 3.3, método B): colar → revisar/editar/remover → confirmar. */
export function BatchImport({ onConfirm, onCancel }: { onConfirm: (orders: OrderFields[]) => void; onCancel: () => void }) {
  const [step, setStep] = useState<'input' | 'review'>('input')
  const [text, setText] = useState('')
  const [defaultCity, setDefaultCity] = useState('')
  const [defaultState, setDefaultState] = useState('')
  const [items, setItems] = useState<ReviewItem[]>([])
  const [editingId, setEditingId] = useState<string | null>(null)

  function identify() {
    const parsed = parseBatch(text, { city: defaultCity, state: defaultState })
    setItems(
      parsed.map((p) => ({
        id: newLocalId(),
        raw: p.raw,
        fields: p.fields,
        parserWarnings: p.warnings,
        looksLikeAddress: p.looksLikeAddress,
        edited: false,
      })),
    )
    setStep('review')
  }

  const editing = items.find((i) => i.id === editingId)
  if (editing) {
    return (
      <div className="flex flex-col gap-3">
        <p className="rounded-lg bg-navy-50 px-3 py-2 text-sm text-navy-600">
          <span className="font-medium">Texto original:</span> {editing.raw}
        </p>
        <OrderForm
          initial={editing.fields}
          submitLabel="Salvar alterações"
          onCancel={() => setEditingId(null)}
          onSubmit={(fields) => {
            setItems((list) => list.map((i) => (i.id === editing.id ? { ...i, fields, edited: true } : i)))
            setEditingId(null)
          }}
        />
      </div>
    )
  }

  if (step === 'input') {
    return (
      <div className="flex flex-col gap-4">
        <TextAreaField
          label="Endereços"
          rows={8}
          placeholder={PLACEHOLDER}
          value={text}
          onChange={(e) => setText(e.target.value)}
          hint="Separe por linha. Endereços em várias linhas devem ficar separados por uma linha em branco."
        />
        <div className="grid grid-cols-6 gap-3">
          <TextField
            label="Cidade padrão"
            containerClassName="col-span-4"
            hint="Usada quando o texto não informar"
            value={defaultCity}
            onChange={(e) => setDefaultCity(e.target.value)}
          />
          <SelectField
            label="UF padrão"
            containerClassName="col-span-2"
            value={defaultState}
            onChange={(e) => setDefaultState(e.target.value)}
          >
            <option value="">—</option>
            {BR_STATES.map((uf) => (
              <option key={uf} value={uf}>
                {uf}
              </option>
            ))}
          </SelectField>
        </div>
        <div className="flex gap-2">
          <Button variant="secondary" className="flex-1" onClick={onCancel}>
            Cancelar
          </Button>
          <Button
            variant="primary"
            className="flex-1"
            disabled={!text.trim()}
            icon={<ListChecks className="size-5" aria-hidden />}
            onClick={identify}
          >
            Identificar endereços
          </Button>
        </div>
      </div>
    )
  }

  const reviewed = items.map((item) => ({ item, ...issuesOf(item) }))
  const blockedCount = reviewed.filter((r) => r.blocking.length > 0).length

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-navy-600">
        {items.length === 0
          ? 'Nenhum registro restante.'
          : `${items.length} ${items.length === 1 ? 'registro identificado' : 'registros identificados'}. Revise antes de adicionar — a interpretação automática pode errar.`}
      </p>

      <ol className="flex flex-col gap-2">
        {reviewed.map(({ item, blocking, notices }, idx) => (
          <li
            key={item.id}
            className={`rounded-xl p-3 ring-1 ${blocking.length ? 'bg-danger-50/50 ring-danger-500/40' : 'bg-white ring-navy-200'}`}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-navy-500">
                  {idx + 1}.{item.fields.externalReference && ` Pedido ${item.fields.externalReference}`}
                </p>
                <p className="font-medium text-navy-900">{formatAddressLine(item.fields) || item.raw}</p>
                {!item.edited && formatAddressLine(item.fields) !== item.raw && (
                  <p className="mt-0.5 truncate text-xs text-navy-400" title={item.raw}>
                    Original: {item.raw}
                  </p>
                )}
              </div>
              <div className="flex shrink-0">
                <button
                  type="button"
                  className="flex size-11 items-center justify-center rounded-full text-navy-600 hover:bg-navy-100"
                  aria-label={`Editar registro ${idx + 1}`}
                  onClick={() => setEditingId(item.id)}
                >
                  <Pencil className="size-5" aria-hidden />
                </button>
                <button
                  type="button"
                  className="flex size-11 items-center justify-center rounded-full text-danger-600 hover:bg-danger-50"
                  aria-label={`Remover registro ${idx + 1}`}
                  onClick={() => setItems((list) => list.filter((i) => i.id !== item.id))}
                >
                  <Trash2 className="size-5" aria-hidden />
                </button>
              </div>
            </div>
            {blocking.length > 0 && (
              <ul className="mt-2 flex flex-col gap-0.5 text-sm text-danger-700">
                {blocking.map((m) => (
                  <li key={m} className="flex items-start gap-1.5">
                    <XCircle className="mt-0.5 size-4 shrink-0" aria-hidden /> {m}
                  </li>
                ))}
              </ul>
            )}
            {notices.length > 0 && (
              <ul className="mt-2 flex flex-col gap-0.5 text-sm text-warn-700">
                {notices.map((m) => (
                  <li key={m} className="flex items-start gap-1.5">
                    <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden /> {m}
                  </li>
                ))}
              </ul>
            )}
          </li>
        ))}
      </ol>

      {blockedCount > 0 && (
        <Alert tone="danger">
          {blockedCount === 1 ? '1 registro precisa' : `${blockedCount} registros precisam`} ser corrigidos ou removidos
          antes de adicionar.
        </Alert>
      )}

      <div className="sticky bottom-0 -mx-4 flex gap-2 border-t border-navy-100 bg-white px-4 pt-3">
        <Button variant="secondary" className="flex-1" icon={<ArrowLeft className="size-5" aria-hidden />} onClick={() => setStep('input')}>
          Voltar
        </Button>
        <Button
          variant="success"
          className="flex-1"
          disabled={items.length === 0 || blockedCount > 0}
          onClick={() => onConfirm(items.map((i) => i.fields))}
        >
          Adicionar {items.length} {items.length === 1 ? 'pedido' : 'pedidos'}
        </Button>
      </div>
    </div>
  )
}
