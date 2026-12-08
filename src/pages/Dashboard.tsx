import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useExpenses, useLeases, usePayments, useProperties } from '../lib/db.tsx'
import { currentRent, fmtDate, fmtDuration, kr, leaseMilestones, outstanding, periodRows, toPeriod } from '../lib/rent'
import { Button, Card, Stat, StatusBadge } from '../components/ui'
import { PropertyForm } from '../components/forms'
import {Title} from "../lib/Title.ts";

export default function Dashboard() {
    Title('Oversikt')
    const { data: properties, loading } = useProperties()
    const { data: leases } = useLeases()
    const { data: payments } = usePayments()
    const { data: expenses } = useExpenses()
    const [adding, setAdding] = useState(false)

    const today = new Date()
    const thisPeriod = toPeriod(today)
    const year = String(today.getFullYear())
    const activeLeases = leases.filter((l) => l.active)

    const expectedThisMonth = activeLeases.reduce((s, l) => s + currentRent(l, today), 0)
    const receivedThisMonth = payments.filter((p) => p.period === thisPeriod).reduce((s, p) => s + p.amountPaid, 0)
    const totalOutstanding = leases.reduce((s, l) => s + outstanding(periodRows(l, payments, today)), 0)
    const incomeYear = payments.filter((p) => p.period.startsWith(year)).reduce((s, p) => s + p.amountPaid, 0)
    const expensesYear = expenses.filter((e) => e.date.startsWith(year)).reduce((s, e) => s + e.amount, 0)

    if (loading) return <p className="text-muted">Laster…</p>

    return (
        <div className="space-y-8">
            <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <Stat highlight label="Mottatt denne måneden" value={`${kr(receivedThisMonth)} / ${kr(expectedThisMonth)}`} />
                <Stat label="Utestående" value={kr(totalOutstanding)} tone={totalOutstanding > 0 ? 'bad' : 'good'} />
                <Stat label={`Leieinntekt ${year}`} value={kr(incomeYear)} />
                <Stat label={`Netto ${year}`} value={kr(incomeYear - expensesYear)} tone={incomeYear - expensesYear >= 0 ? 'good' : 'bad'} />
            </section>

            <section>
                <div className="mb-3 flex items-center justify-between cursor-pointer">
                    <h2 className="text-lg font-semibold">Boliger</h2>
                    <Button className="cursor-pointer" onClick={() => setAdding(true)}>+ Ny bolig</Button>
                </div>

                {properties.length === 0 && <Card className="text-center text-muted">Ingen boliger ennå. Legg til den første.</Card>}

                <div className="grid gap-3 md:grid-cols-2">
                    {properties.map((p) => {
                        const lease = activeLeases.find((l) => l.propertyId === p.id)
                        const rows = lease ? periodRows(lease, payments, today) : []
                        const owed = outstanding(rows)
                        const ms = lease ? leaseMilestones(lease, today) : null
                        return (
                            <Link key={p.id} to={`/bolig/${p.id}`}>
                                <Card className="h-full transition hover:border-brand hover:shadow-sm">
                                    <div className="flex items-start justify-between gap-2">
                                        <div>
                                            <h3 className="font-semibold">{p.name}</h3>
                                            <p className="text-sm text-muted">{p.address}</p>
                                        </div>
                                        {rows[0] && <StatusBadge status={rows[0].status} />}
                                    </div>
                                    {lease && ms ? (
                                        <dl className="mt-4 grid grid-cols-2 gap-y-2 text-sm">
                                            <dt className="text-muted">Leietaker</dt>
                                            <dd>{lease.tenantName}</dd>
                                            <dt className="text-muted">Husleie</dt>
                                            <dd className="tabular-nums">{kr(currentRent(lease, today))}</dd>
                                            <dt className="text-muted">Leid ut i</dt>
                                            <dd>{fmtDuration(ms.monthsElapsed)}</dd>
                                            <dt className="text-muted">Neste KPI</dt>
                                            <dd>{fmtDate(ms.kpiEarliestEffective)}</dd>
                                            {owed > 0 && (
                                                <>
                                                    <dt className="text-red-600">Utestående</dt>
                                                    <dd className="font-medium text-red-600 tabular-nums">{kr(owed)}</dd>
                                                </>
                                            )}
                                        </dl>
                                    ) : (
                                        <p className="mt-4 text-sm text-faint">Ikke utleid</p>
                                    )}
                                </Card>
                            </Link>
                        )
                    })}
                </div>
            </section>

            {adding && <PropertyForm onClose={() => setAdding(false)} />}
        </div>
    )
}