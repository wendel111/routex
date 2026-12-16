import { User } from 'lucide-react'
import { Card, EmptyState, PageHeader, UpcomingNotice } from '../components/ui'
import { isSupabaseConfigured } from '../lib/supabase'

export function ProfilePage() {
  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Perfil" />
      <UpcomingNotice stage="Etapa 5">Criação de conta, login, recuperação de senha e exclusão de dados.</UpcomingNotice>
      <Card>
        <EmptyState
          icon={User}
          title="Você ainda não entrou"
          description={
            isSupabaseConfigured
              ? 'Backend conectado. A autenticação será habilitada em breve.'
              : 'Backend não configurado neste ambiente (defina as variáveis do .env.local).'
          }
        />
      </Card>
    </div>
  )
}
