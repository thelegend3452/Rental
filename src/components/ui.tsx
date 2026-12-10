import type { InputHTMLAttributes, ReactNode, SelectHTMLAttributes } from 'react'
import type { PayStatus } from '../lib/rent'

export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
    return (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40 sm:items-center sm:p-4" onClick={onClose}>
            <div
                className="max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-t-2xl border border-line bg-surface p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-xl shadow-brand/10 sm:rounded-2xl sm:p-6"
                onClick={(e) => e.stopPropagation()}
            >
                <div className="mx-auto -mt-2 mb-3 h-1 w-10 rounded-full bg-line sm:hidden" />
                <div className="mb-4 flex items-center justify-between">
                    <h2 className="text-lg font-semibold">{title}</h2>
                    <button onClick={onClose} aria-label="Lukk" className="-mr-2 p-2 text-2xl leading-none text-faint hover:text-ink">
                        ×
                    </button>
                </div>
                {children}
            </div>
        </div>
    )
}

export function Field({ label, ...props }: { label: string } & InputHTMLAttributes<HTMLInputElement>) {
    return (
        <label className="block">
            <span className="mb-1 block text-sm text-muted">{label}</span>
            <input
                {...props}
                className="w-full rounded-lg border border-line bg-white px-3 py-2 outline-none focus:border-brand focus:ring-2 focus:ring-brand/20"
            />
        </label>
    )
}

export function Select({ label, children, ...props }: { label: string; children: ReactNode } & SelectHTMLAttributes<HTMLSelectElement>) {
    return (
        <label className="block">
            <span className="mb-1 block text-sm text-muted">{label}</span>
            <select {...props} className="w-full rounded-lg border border-line bg-white px-3 py-2 outline-none focus:border-brand">
                {children}
            </select>
        </label>
    )
}

export function Button({
   variant = 'primary',
   className = '',
   ...props
}: { variant?: 'primary' | 'ghost' | 'danger' } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
    const styles = {
        primary:
            'bg-accent text-ink border border-accent-strong shadow-[0_1px_0_0_var(--color-accent-strong),0_2px_6px_-2px_rgb(29_111_176/0.25)] hover:bg-[#ffdc5c] active:shadow-none',
        ghost:
            'bg-white/80 text-brand border border-line shadow-[0_1px_2px_rgb(29_111_176/0.08)] hover:bg-white hover:border-brand/40 active:bg-page',
        danger:
            'bg-white/80 text-red-600 border border-red-200 shadow-[0_1px_2px_rgb(220_38_38/0.08)] hover:bg-red-50 hover:border-red-300 active:bg-red-100',
    }[variant]
    return (
        <button
            {...props}
            className={`inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-sm font-semibold transition duration-150 select-none active:translate-y-px focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40 focus-visible:ring-offset-2 focus-visible:ring-offset-page disabled:pointer-events-none disabled:opacity-50 ${styles} ${className}`}
        />
    )
}

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
    const bg = /(^|\s)bg-/.test(className) ? '' : 'bg-surface'
    const pad = /(^|\s)p-\d/.test(className) ? '' : 'p-4 sm:p-5'
    return <div className={`rounded-2xl border border-line shadow-sm shadow-brand/5 ${bg} ${pad} ${className}`}>{children}</div>
}

export function Stat({
     label,
     value,
     tone,
     highlight,
     }: {
    label: string
    value: string
    tone?: 'good' | 'bad'
    highlight?: boolean
}) {
    const color = tone === 'good' ? 'text-emerald-700' : tone === 'bad' ? 'text-red-600' : 'text-ink'
    return (
        <Card className={highlight ? 'col-span-2 border-accent-strong bg-accent lg:col-span-1' : ''}>
            <div className={`text-sm ${highlight ? 'text-ink/70' : 'text-muted'}`}>{label}</div>
            <div className={`mt-1 text-xl font-semibold tabular-nums sm:text-2xl ${color}`}>{value}</div>
        </Card>
    )
}

const STATUS: Record<PayStatus, [string, string]> = {
    paid: ['Betalt', 'bg-emerald-100 text-emerald-800'],
    partial: ['Delvis', 'bg-amber-100 text-amber-800'],
    due: ['Ikke forfalt', 'bg-sky-100 text-brand'],
    overdue: ['Forfalt', 'bg-red-100 text-red-700'],
}

export function StatusBadge({ status }: { status: PayStatus }) {
    const [label, cls] = STATUS[status]
    return <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${cls}`}>{label}</span>
}