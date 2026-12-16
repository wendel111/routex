import { Link } from 'react-router-dom'
import { MapPinOff } from 'lucide-react'
import { EmptyState } from '../components/ui'

export function NotFoundPage() {
  return (
    <EmptyState
      icon={MapPinOff}
      title="Página não encontrada"
      description="O endereço acessado não existe."
      action={
        <Link to="/" className="rounded-lg bg-navy-900 px-4 py-2.5 font-medium text-white">
          Voltar ao início
        </Link>
      }
    />
  )
}
