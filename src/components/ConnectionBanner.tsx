import { WifiOff } from 'lucide-react'
import { useOnlineStatus } from '../hooks/useOnlineStatus'

/**
 * Aviso de falta de conexão (req. 5.2 / 8.4).
 * A geocodificação e o cálculo de rotas dependem de internet no MVP.
 */
export function ConnectionBanner() {
  const online = useOnlineStatus()
  if (online) return null

  return (
    <div role="alert" className="flex items-center gap-2 bg-warn-500 px-4 py-2 text-sm font-medium text-navy-950">
      <WifiOff className="size-4 shrink-0" aria-hidden />
      Sem conexão. Novas análises ficam indisponíveis até a internet voltar.
    </div>
  )
}
