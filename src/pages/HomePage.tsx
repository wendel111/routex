import { Link } from 'react-router-dom'
import { ChevronRight, History, PlusCircle, Route, Settings, User } from 'lucide-react'
import { Card, EmptyState } from '../components/ui'

/** Dashboard (req. 3.2) — prioriza a criação rápida de uma nova rota. */
export function HomePage() {
  // Os números virão do histórico salvo no Supabase (Etapa 5).
  const analysesCount = 0

  return (
    <div className="flex flex-col gap-4">
      <div>
        <p className="text-navy-600">Olá, entregador</p>
        <h1 className="text-2xl font-bold text-navy-900">Pronto para a próxima rota?</h1>
      </div>

      <Link
        to="/nova-analise"
        className="flex min-h-20 items-center justify-between gap-3 rounded-2xl bg-ok-600 px-5 py-4 text-white shadow-md transition-colors hover:bg-ok-700"
      >
        <span className="flex items-center gap-3">
          <PlusCircle className="size-8" aria-hidden />
          <span>
            <span className="block text-lg font-bold">Nova análise</span>
            <span className="block text-sm text-white/85">Cadastre os endereços e receba as viagens</span>
          </span>
        </span>
        <ChevronRight className="size-6" aria-hidden />
      </Link>

      <div className="grid grid-cols-2 gap-3">
        <Card>
          <p className="text-sm text-navy-600">Análises realizadas</p>
          <p className="mt-1 text-3xl font-bold text-navy-900">{analysesCount}</p>
        </Card>
        <Link to="/configuracoes" className="block">
          <Card className="h-full transition-colors hover:ring-navy-300">
            <p className="flex items-center gap-1.5 text-sm text-navy-600">
              <Settings className="size-4" aria-hidden /> Capacidade
            </p>
            <p className="mt-1 font-semibold text-navy-900">Configurar limites</p>
          </Card>
        </Link>
      </div>

      <Card>
        <div className="flex items-center justify-between">
          <h2 className="font-semibold text-navy-900">Últimas rotas</h2>
          <Link to="/historico" className="flex items-center gap-1 text-sm font-medium text-navy-600 hover:text-navy-900">
            <History className="size-4" aria-hidden /> Ver histórico
          </Link>
        </div>
        <EmptyState
          icon={Route}
          title="Nenhuma rota planejada ainda"
          description="Suas análises aparecerão aqui depois da primeira otimização."
        />
      </Card>

      <Link
        to="/perfil"
        className="flex items-center justify-between rounded-2xl bg-white px-4 py-3 ring-1 ring-navy-100 hover:ring-navy-300"
      >
        <span className="flex items-center gap-2 font-medium text-navy-900">
          <User className="size-5 text-navy-500" aria-hidden /> Meu perfil
        </span>
        <ChevronRight className="size-5 text-navy-400" aria-hidden />
      </Link>
    </div>
  )
}
