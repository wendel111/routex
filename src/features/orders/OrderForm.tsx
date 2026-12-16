import { useState, type FormEvent } from 'react'
import { AlertTriangle } from 'lucide-react'
import { Alert, Button, TextAreaField, TextField } from '../../components/form'
import { AddressInputs } from './AddressInputs'
import type { AddressFields, OrderFields } from './types'
import { issuesByField, validateOrderFields } from './validation'

/** Cadastro individual de pedido (req. 3.3, método A). */
export function OrderForm({
  initial,
  onSubmit,
  onCancel,
  submitLabel = 'Salvar pedido',
}: {
  initial: OrderFields
  onSubmit: (fields: OrderFields) => void
  onCancel: () => void
  submitLabel?: string
}) {
  const [fields, setFields] = useState<OrderFields>(initial)
  const [submitted, setSubmitted] = useState(false)

  const { errors, warnings } = validateOrderFields(fields)
  const fieldErrors = submitted ? issuesByField(errors) : {}
  const set = <K extends keyof OrderFields>(key: K, v: OrderFields[K]) => setFields((f) => ({ ...f, [key]: v }))

  function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setSubmitted(true)
    if (errors.length === 0) onSubmit(fields)
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
      <TextField
        label="Identificação do pedido"
        hint="Opcional. Ex.: número do pedido no app ou nome do cliente."
        value={fields.externalReference}
        maxLength={60}
        error={fieldErrors.externalReference}
        onChange={(e) => set('externalReference', e.target.value)}
      />

      <AddressInputs
        value={fields}
        onChange={(addr: AddressFields) => setFields((f) => ({ ...f, ...addr }))}
        errors={fieldErrors}
      />

      <fieldset className="grid grid-cols-2 gap-3 rounded-xl bg-navy-50 p-3">
        <legend className="px-1 text-sm font-semibold text-navy-800">Horários e carga (opcionais)</legend>
        <TextField
          label="Entregar até"
          type="time"
          value={fields.deadline}
          error={fieldErrors.deadline}
          onChange={(e) => set('deadline', e.target.value)}
        />
        <TextField
          label="Pronto a partir de"
          type="time"
          value={fields.availableFrom}
          error={fieldErrors.availableFrom}
          onChange={(e) => set('availableFrom', e.target.value)}
        />
        <TextField
          label="Unidades de capacidade"
          type="number"
          inputMode="numeric"
          min={1}
          max={1000}
          step={1}
          containerClassName="col-span-2"
          hint="Quanto espaço o pedido ocupa no baú. Padrão: 1."
          value={Number.isNaN(fields.capacityUnits) ? '' : fields.capacityUnits}
          error={fieldErrors.capacityUnits}
          onChange={(e) => set('capacityUnits', e.target.value === '' ? Number.NaN : Number(e.target.value))}
        />
      </fieldset>
      <p className="-mt-2 text-xs text-navy-500">
        O prazo é uma restrição para o planejamento, não uma garantia de horário de chegada.
      </p>

      <TextAreaField
        label="Observações"
        rows={2}
        maxLength={500}
        value={fields.notes}
        error={fieldErrors.notes}
        onChange={(e) => set('notes', e.target.value)}
      />

      {warnings.length > 0 && (
        <Alert tone="warn" icon={<AlertTriangle className="size-4" aria-hidden />}>
          {warnings.map((w) => (
            <p key={w.field}>{w.message}</p>
          ))}
        </Alert>
      )}
      {submitted && errors.length > 0 && (
        <Alert tone="danger">Corrija os campos destacados para salvar.</Alert>
      )}

      <div className="sticky bottom-0 -mx-4 flex gap-2 border-t border-navy-100 bg-white px-4 pt-3">
        <Button variant="secondary" className="flex-1" onClick={onCancel}>
          Cancelar
        </Button>
        <Button type="submit" variant="primary" className="flex-1">
          {submitLabel}
        </Button>
      </div>
    </form>
  )
}
