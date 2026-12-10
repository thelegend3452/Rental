import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useDb, useExpenses, useProperties } from '../lib/db'
import { fmtDate, kr } from '../lib/rent'
import { Card, Stat } from '../components/ui'
import {Title} from "../lib/Title.ts";
import {RecurringExpensesCard} from "../components/RecurringExpense.tsx";

export default function Expenses() {
    Title('Utgifter')
    const db = useDb()
    const { data: expenses, loading } = useExpenses()
    const { data: properties } = useProperties()
    const years = [...new Set(expenses.map((e) => e.date.slice(0, 4)))].sort().reverse()
    const [year, setYear] = useState(String(new Date().getFullYear()))

    if (loading) return <p className="text-muted">Laster…</p>

    const name = (id: string) => properties.find((p) => p.id === id)?.name ?? 'Slettet bolig'
    const list = expenses.filter((e) => e.date.startsWith(year)).sort((a, b) => b.date.localeCompare(a.date))
    const total = list.reduce((s, e) => s + e.amount, 0)
    const byCategory = Object.entries(
        list.reduce<Record<string, number>>((acc, e) => ({ ...acc, [e.category]: (acc[e.category] ?? 0) + e.amount }), {}),
    ).sort((a, b) => b[1] - a[1])

    return (
        <div className="space-y-6">
            <div className="flex items-center justify-between">
                <h1 className="text-2xl font-semibold">Utgifter</h1>
                <select value={year} onChange={(e) => setYear(e.target.value)} className="rounded-lg border cursor pointer border-line bg-white px-3 py-2 text-sm">
                    {[...new Set([year, ...years])].map((y) => (
                        <option key={y}>{y}</option>
                    ))}
                </select>
            </div>

            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <Stat highlight label={`Totalt ${year}`} value={kr(total)} />
                {byCategory.slice(0, 3).map(([cat, sum]) => (
                    <Stat key={cat} label={cat[0].toUpperCase() + cat.slice(1)} value={kr(sum)} />
                ))}
            </div>
            <RecurringExpensesCard />
            <Card className="p-0">
                {list.length === 0 ? (
                    <p className="p-5 text-sm text-faint">Ingen utgifter i {year}. Legg til utgifter fra siden til hver bolig.</p>
                ) : (
                    <ul>
                        {list.map((e, i) => (
                            <li key={e.id} className={`flex items-center gap-3 px-5 py-3 text-sm ${i ? 'border-t border-line' : ''}`}>
                                <div className="flex-1">
                                    <div className="capitalize">
                                        {e.category}
                                        {e.note && <span className="normal-case text-muted"> · {e.note}</span>}
                                        {e.recurringId && <span className="ml-1.5 rounded bg-sky-100 px-1.5 py-0.5 text-[10px] font-medium normal-case text-brand">fast</span>}
                                    </div>
                                    <div className="text-xs text-faint">
                                        {fmtDate(e.date)} ·{' '}
                                        <Link to={`/bolig/${e.propertyId}`} className="hover:text-ink hover:underline">
                                            {name(e.propertyId)}
                                        </Link>
                                    </div>
                                </div>
                                <span className="tabular-nums">{kr(e.amount)}</span>
                                <button className="-mr-2 p-2 text-lg leading-none text-faint hover:text-red-600" aria-label="Slett utgift" onClick={() => confirm('Slette utgiften?') && db.deleteExpense(e.id)}>
                                    ×
                                </button>
                            </li>
                        ))}
                    </ul>
                )}
            </Card>
        </div>
    )
}