import { useEffect, useState, type ReactNode } from 'react'
import { Link, NavLink, useLocation } from 'react-router-dom'
import { signOut } from 'firebase/auth'
import { auth } from '../lib/firebase'
import { useAuth } from '../auth/AuthProvider'
import { useProperties } from '../lib/db'


const icons = {
    house: 'M3 11 12 4l9 7M5 9.5V20h14V9.5M10 20v-5h4v5M16 6.5V4h2v4',
    dashboard: 'M4 4h7v7H4zM13 4h7v4h-7zM13 10h7v10h-7zM4 13h7v7H4z',
    receipt: 'M6 2h12v20l-3-2-3 2-3-2-3 2zM9 7h6M9 11h6M9 15h4',
    settings:
        'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z',
    logout: 'M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9',
    menu: 'M3 6h18M3 12h18M3 18h18',
}

function Icon({ d }: { d: string }) {
    return (
        <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
            <path d={d} />
        </svg>
    )
}

const linkClass = ({ isActive }: { isActive: boolean }) =>
    `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
        isActive ? 'bg-accent text-ink shadow-sm' : 'text-white/80 hover:bg-white/10 hover:text-white'
    }`

function Sidebar({ onNavigate }: { onNavigate: () => void }) {
    const { user } = useAuth()
    const { data: properties } = useProperties()
    const sorted = [...properties].sort((a, b) => a.name.localeCompare(b.name, 'nb'))

    return (
        <div className="sidebar-bg flex h-full flex-col px-3 pt-[max(1.25rem,env(safe-area-inset-top))] pb-[max(1.25rem,env(safe-area-inset-bottom))] text-white">
            <Link to="/" onClick={onNavigate} className="mb-8 flex items-center gap-2 px-3 text-lg font-semibold">
                <span className="grid h-8 w-8 place-items-center rounded-lg bg-accent text-ink">U</span>
                Utleie
            </Link>

            <nav className="flex-1 space-y-1 overflow-y-auto">
                <NavLink to="/" end className={linkClass} onClick={onNavigate}>
                    <Icon d={icons.dashboard} /> Oversikt
                </NavLink>

                <div className="pt-4 pb-1 px-3 text-base font-semibold w-fit border-b-2 border-yellow-400 pr-6 tracking-wide text-white/50 uppercase">Boliger</div>
                {sorted.length === 0 && <p className="px-3 text-sm text-white/50">Ingen ennå</p>}
                {sorted.map((p) => (
                    <NavLink key={p.id} to={`/bolig/${p.id}`} className={linkClass} onClick={onNavigate}>
                        <Icon d={icons.house} />
                        <span className="truncate uppercase">{p.name}</span>
                    </NavLink>
                ))}

                <div className="pt-4 pb-1 px-3 text-base font-semibold tracking-wide w-fit border-b-2 border-yellow-400 pr-6  text-white/50 uppercase">Økonomi</div>
                <NavLink to="/utgifter" className={linkClass} onClick={onNavigate}>
                    <Icon d={icons.receipt} /> Utgifter
                </NavLink>
            </nav>

            <div className="space-y-1 border-t border-white/15 pt-4">
                <NavLink to="/innstillinger" className={linkClass} onClick={onNavigate}>
                    <Icon d={icons.settings} /> Innstillinger
                </NavLink>
                <button onClick={() => signOut(auth)} className="flex w-full cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-white/80 hover:bg-white/10 hover:text-white">
                    <Icon d={icons.logout} /> Logg ut
                </button>
                <p className="truncate px-3 pt-2 text-xs text-white/50">{user?.email}</p>
            </div>
        </div>
    )
}

export default function Layout({ children }: { children: ReactNode }) {
    const [open, setOpen] = useState(false)
    const location = useLocation()
    const close = () => setOpen(false)
    useEffect(() => {
        document.body.style.overflow = open ? 'hidden' : ''
        return () => {
            document.body.style.overflow = ''
        }
    }, [open])

    return (
        <div className="app-bg min-h-screen text-ink lg:flex">
            <aside className="hidden lg:fixed lg:inset-y-0 lg:block lg:w-64">
                <Sidebar onNavigate={close} />
            </aside>
            <header className="sticky top-0 z-30 flex items-center justify-between bg-brand px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3 text-white lg:hidden">
                <Link to="/" className="flex items-center gap-2 font-semibold">
                    <span className="grid h-7 w-7 place-items-center rounded-lg bg-accent text-sm text-ink">U</span>
                    Utleie
                </Link>
                <button onClick={() => setOpen(true)} aria-label="Meny" className="-mr-1.5 rounded-lg p-2 hover:bg-white/10">
                    <Icon d={icons.menu} />
                </button>
            </header>
            {open && (
                <div className="fixed inset-0 z-40 lg:hidden" onClick={close}>
                    <div className="absolute inset-0 bg-ink/40" />
                    <div className="absolute inset-y-0 left-0 w-72" onClick={(e) => e.stopPropagation()}>
                        <Sidebar onNavigate={close} />
                    </div>
                </div>
            )}

            <main key={location.pathname} className="flex-1 px-3 py-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:px-4 sm:py-6 lg:ml-64 lg:px-10 lg:py-8">
                <div className="mx-auto max-w-5xl">{children}</div>
            </main>
        </div>
    )
}