import { Bike, Navigation, Package, Ruler } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { Card, PageHeader, UpcomingNotice } from '../components/ui'

const ITEMS: { icon: LucideIcon; label: string; value: string }[] = [
  { icon: Package, label: 'Máximo de pedidos por viagem', value: '3' },
  { icon: Package, label: 'Capacidade máxima de carga', value: 'Sem limite' },
  { icon: Bike, label: 'Veículo', value: 'Motocicleta' },
  { icon: Navigation, label: 'Aplicativo de navegação', value: 'Google Maps' },
  { icon: Ruler, label: 'Unidade de distância', value: 'Quilômetros' },
]

export function SettingsPage() {
  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Configurações" description="Limites de capacidade e preferências." />
      <UpcomingNotice stage="Etapa 5">Os valores abaixo são os padrões; a edição será liberada com a conta.</UpcomingNotice>
      <Card className="divide-y divide-navy-100 p-0">
        {ITEMS.map(({ icon: Icon, label, value }) => (
          <div key={label} className="flex items-center justify-between gap-3 px-4 py-3.5">
            <span className="flex items-center gap-3 text-navy-900">
              <Icon className="size-5 text-navy-500" aria-hidden />
              {label}
            </span>
            <span className="text-sm font-medium text-navy-600">{value}</span>
          </div>
        ))}
      </Card>
    </div>
  )
}
