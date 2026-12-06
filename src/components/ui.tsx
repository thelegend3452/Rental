import type { InputHTMLAttributes, ReactNode, SelectHTMLAttributes } from 'react'
import type { PayStatus } from '../lib/rent'

export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
    return (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40 p-4 sm:items-center" onClick={onClose}>
            <div className="w-full max-w-md rounded-2xl border border-line bg-surface p-6 shadow-xl shadow-brand/10" onClick={(e) => e.stopPropagation()}>
                <div className="mb-4 flex items-center justify-between">
                    <h2 className="text-lg font-semibold">{title}</h2>
                    <button onClick={onClose} className="text-2xl leading-none text-faint hover:text-ink">×</button>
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
        primary: 'bg-accent text-ink shadow-sm hover:bg-accent-strong',
        ghost: 'border border-line text-ink hover:bg-page',
        danger: 'text-red-600 hover:bg-red-50',
    }[variant]
    return <button {...props} className={`rounded-lg px-3 py-2 text-sm font-medium transition disabled:opacity-50 ${styles} ${className}`} />
}

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
    const bg = /\bbg-/.test(className) ? '' : 'bg-surface'
    return <div className={`rounded-2xl border border-line p-5 shadow-sm shadow-brand/5 ${bg} ${className}`}>{children}</div>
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
        <Card className={highlight ? 'border-accent-strong bg-accent' : ''}>
            <div className={`text-sm ${highlight ? 'text-ink/70' : 'text-muted'}`}>{label}</div>
            <div className={`mt-1 text-2xl font-semibold tabular-nums ${color}`}>{value}</div>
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