import { History, Home, PlusCircle, Settings, User, type LucideIcon } from 'lucide-react'

export interface NavItem {
  to: string
  label: string
  icon: LucideIcon
  /** Destaque visual: a criação de rota é a ação principal (req. 3.2). */
  primary?: boolean
}

/** Menu principal, na ordem definida pelo req. 8.2. */
export const NAV_ITEMS: readonly NavItem[] = [
  { to: '/', label: 'Início', icon: Home },
  { to: '/nova-analise', label: 'Nova análise', icon: PlusCircle, primary: true },
  { to: '/historico', label: 'Histórico', icon: History },
  { to: '/configuracoes', label: 'Configurações', icon: Settings },
  { to: '/perfil', label: 'Perfil', icon: User },
]
