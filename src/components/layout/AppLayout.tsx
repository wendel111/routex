import { NavLink, Outlet } from 'react-router-dom'
import { Logo } from '../Logo'
import { ConnectionBanner } from '../ConnectionBanner'
import { NAV_ITEMS } from './navigation'
import { DraftProvider } from '../../features/analysis/DraftContext'

/**
 * Estrutura da aplicação:
 * - celular: cabeçalho + conteúdo + navegação inferior com botões grandes (req. 8.2)
 * - desktop: barra lateral
 */
export function AppLayout() {
  return (
    <div className="min-h-dvh md:flex">
      <aside className="hidden md:flex md:w-64 md:flex-col md:gap-8 md:bg-navy-900 md:p-6 md:text-white">
        <Logo />
        <nav aria-label="Menu principal" className="flex flex-col gap-1">
          {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-lg px-3 py-2.5 font-medium transition-colors ${
                  isActive ? 'bg-white/15 text-white' : 'text-navy-200 hover:bg-white/10 hover:text-white'
                }`
              }
            >
              <Icon className="size-5" aria-hidden />
              {label}
            </NavLink>
          ))}
        </nav>
      </aside>

      <div className="flex min-h-dvh flex-1 flex-col">
        <header className="sticky top-0 z-10 bg-navy-900 px-4 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))] text-white md:hidden">
          <Logo />
        </header>

        <ConnectionBanner />

        <main className="mx-auto w-full max-w-3xl flex-1 px-4 pb-28 pt-5 md:px-8 md:pb-10 md:pt-8">
          <DraftProvider>
            <Outlet />
          </DraftProvider>
        </main>

        <nav
          aria-label="Menu principal"
          className="fixed inset-x-0 bottom-0 z-10 grid grid-cols-5 border-t border-navy-100 bg-white pb-[env(safe-area-inset-bottom)] md:hidden"
        >
          {NAV_ITEMS.map(({ to, label, icon: Icon, primary }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              className={({ isActive }) =>
                `flex min-h-16 flex-col items-center justify-center gap-1 px-1 text-[11px] font-medium leading-tight ${
                  isActive ? 'text-navy-900' : 'text-navy-400'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <span
                    className={`flex items-center justify-center rounded-full ${
                      primary ? 'size-9 bg-ok-600 text-white' : 'size-7'
                    } ${isActive && !primary ? 'bg-navy-100' : ''}`}
                  >
                    <Icon className="size-5" aria-hidden />
                  </span>
                  <span className="text-center">{label}</span>
                </>
              )}
            </NavLink>
          ))}
        </nav>
      </div>
    </div>
  )
}
