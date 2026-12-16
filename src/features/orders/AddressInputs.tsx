import { SelectField, TextField } from '../../components/form'
import { BR_STATES } from '../addresses/brStates'
import { NO_NUMBER, type AddressFields } from './types'

type Errors = Partial<Record<keyof AddressFields, string>>

/** Campos de endereço reutilizados no cadastro de pedidos e na partida manual. */
export function AddressInputs({
  value,
  onChange,
  errors = {},
  showComplement = true,
  showPostalCode = true,
}: {
  value: AddressFields
  onChange: (next: AddressFields) => void
  errors?: Errors
  showComplement?: boolean
  showPostalCode?: boolean
}) {
  const set = <K extends keyof AddressFields>(key: K, v: AddressFields[K]) => onChange({ ...value, [key]: v })
  const noNumber = value.number.trim().toUpperCase() === NO_NUMBER

  return (
    <div className="grid grid-cols-6 gap-3">
      <TextField
        label="Rua / avenida"
        required
        containerClassName="col-span-6"
        autoComplete="address-line1"
        placeholder="Ex.: Rua das Flores"
        value={value.street}
        error={errors.street}
        onChange={(e) => set('street', e.target.value)}
      />
      <div className="col-span-3 flex flex-col gap-1.5">
        <TextField
          label="Número"
          required
          inputMode="numeric"
          disabled={noNumber}
          value={noNumber ? '' : value.number}
          placeholder={noNumber ? 'Sem número' : 'Ex.: 123'}
          error={errors.number}
          onChange={(e) => set('number', e.target.value)}
        />
        <label className="flex items-center gap-2 text-sm text-navy-700">
          <input
            type="checkbox"
            className="size-4 accent-navy-900"
            checked={noNumber}
            onChange={(e) => set('number', e.target.checked ? NO_NUMBER : '')}
          />
          Sem número
        </label>
      </div>
      {showComplement ? (
        <TextField
          label="Complemento"
          containerClassName="col-span-3"
          placeholder="Apto, bloco…"
          value={value.complement}
          error={errors.complement}
          onChange={(e) => set('complement', e.target.value)}
        />
      ) : (
        <div className="col-span-3" />
      )}
      <TextField
        label="Bairro"
        hint="Recomendado"
        containerClassName="col-span-6"
        value={value.neighborhood}
        error={errors.neighborhood}
        onChange={(e) => set('neighborhood', e.target.value)}
      />
      <TextField
        label="Cidade"
        required
        containerClassName="col-span-4"
        autoComplete="address-level2"
        value={value.city}
        error={errors.city}
        onChange={(e) => set('city', e.target.value)}
      />
      <SelectField
        label="UF"
        required
        containerClassName="col-span-2"
        value={value.state}
        error={errors.state}
        onChange={(e) => set('state', e.target.value)}
      >
        <option value="">—</option>
        {BR_STATES.map((uf) => (
          <option key={uf} value={uf}>
            {uf}
          </option>
        ))}
      </SelectField>
      {showPostalCode && (
        <TextField
          label="CEP"
          containerClassName="col-span-3"
          inputMode="numeric"
          autoComplete="postal-code"
          placeholder="00000-000"
          maxLength={9}
          value={value.postalCode}
          error={errors.postalCode}
          onChange={(e) => set('postalCode', e.target.value)}
        />
      )}
    </div>
  )
}
