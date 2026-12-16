import { History } from 'lucide-react'
import { Card, EmptyState, PageHeader, UpcomingNotice } from '../components/ui'

export function HistoryPage() {
  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Histórico" description="Consulte suas análises anteriores." />
      <UpcomingNotice stage="Etapa 5">O histórico será salvo na sua conta.</UpcomingNotice>
      <Card>
        <EmptyState icon={History} title="Nenhuma análise salva" description="Faça sua primeira análise para vê-la aqui." />
      </Card>
    </div>
  )
}
