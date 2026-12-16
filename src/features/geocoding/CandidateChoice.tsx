import { useId, useState } from 'react'
import { Check } from 'lucide-react'
import { Button } from '../../components/form'
import type { GeocodeCandidate, GeocodePrecision } from './types'

const PRECISION_LABEL: Record<GeocodePrecision, string> = {
  exact: 'local exato',
  interpolated: 'número estimado na quadra',
  center: 'centro da rua',
  approximate: 'aproximado',
}

/** Lista de correspondências para o usuário escolher/confirmar (req. 3.4: confirmação em ambiguidade). */
export function CandidateChoice({
  candidates,
  onChoose,
  confirmLabel = 'Confirmar endereço',
}: {
  candidates: GeocodeCandidate[]
  onChoose: (candidate: GeocodeCandidate) => void
  confirmLabel?: string
}) {
  const name = useId()
  const [selected, setSelected] = useState<number | null>(candidates.length === 1 ? 0 : null)

  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="sr-only">Escolha o endereço correto</legend>
      {candidates.map((c, i) => (
        <label
          key={`${c.latitude},${c.longitude},${i}`}
          className={`flex cursor-pointer items-start gap-3 rounded-xl p-3 ring-1 ${
            selected === i ? 'bg-navy-50 ring-navy-500' : 'bg-white ring-navy-200'
          }`}
        >
          <input
            type="radio"
            name={name}
            checked={selected === i}
            onChange={() => setSelected(i)}
            className="mt-1 size-4 accent-navy-900"
          />
          <span className="text-sm">
            <span className="block font-medium text-navy-900">{c.formattedAddress}</span>
            <span className="text-navy-500">Precisão: {PRECISION_LABEL[c.precision]}</span>
          </span>
        </label>
      ))}
      <Button
        variant="primary"
        icon={<Check className="size-5" aria-hidden />}
        disabled={selected === null}
        onClick={() => selected !== null && candidates[selected] && onChoose(candidates[selected])}
      >
        {confirmLabel}
      </Button>
    </fieldset>
  )
}
