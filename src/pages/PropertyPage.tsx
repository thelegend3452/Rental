import { useState } from 'react'
import {Link, useNavigate, useParams } from 'react-router-dom'
import { useDb, useExpenses, useLeases, usePayments, useProperties, useRecurringExpenses  } from '../lib/db.tsx'
import LeaseDocuments from "../components/LeaseDocuments.tsx";
import { KpiForm } from '../components/kpiForm';
import { currentRent, fmtDate, fmtDuration, fmtPeriod, kr, leaseMilestones, outstanding, periodRows, toISO, yearlySummary } from '../lib/rent'
import type { Lease, Payment } from '../lib/types'
import { Button, Card, StatusBadge } from '../components/ui'
import { AdjustRentForm, ExpenseForm, LeaseForm, PaymentForm, PropertyForm } from '../components/forms'
import ImportContractButton from '../components/ImportPDF'
import type {ImportPDF} from "../components/forms";
import {Title} from "../lib/Title.ts";



type Dialog =
    | { kind: 'property' }
    | { kind: 'lease'; lease?: Lease; imported?: ImportPDF }
    | { kind: 'adjust'; lease: Lease }
    | { kind: 'kpiBrev'; lease: Lease }
    | { kind: 'expense' }
    | { kind: 'payment'; lease: Lease; period: string; due: number; existing?: Payment }
    | null

export default function PropertyPage() {
    Title('Boliger')
    const { id } = useParams()
    const navigate = useNavigate()
    const db = useDb()
    const { data: properties, loading } = useProperties()
    const { data: allLeases } = useLeases()
    const { data: allPayments } = usePayments()
    const { data: allExpenses } = useExpenses()
    const [dialog, setDialog] = useState<Dialog>(null)
    const [showAll, setShowAll] = useState(false)
    const {data: allRecurring} = useRecurringExpenses()
    const property = properties.find((p) => p.id === id)
    if (loading) return <p className="text-muted">Laster…</p>
    if (!property) return <p>Fant ikke boligen. <Link to="/" className="underline">Tilbake</Link></p>

    const today = new Date()
    const leases = allLeases.filter((l) => l.propertyId === id).sort((a, b) => b.startDate.localeCompare(a.startDate))
    const lease = leases.find((l) => l.active)
    const pastLeases = leases.filter((l) => !l.active)
    const payments = allPayments.filter((p) => p.propertyId === id)
    const expenses = allExpenses.filter((e) => e.propertyId === id).sort((a, b) => b.date.localeCompare(a.date))
    const rows = lease ? periodRows(lease, payments, today) : []
    const ms = lease ? leaseMilestones(lease, today) : null
    const summary = yearlySummary(payments, expenses)

    const removeRentChange = (l: Lease, from: string) => {
        const change = l.rentChanges.find((c) => c.from === from)
        if (!change || !confirm(`Slette leieendringen til ${kr(change.rent)} fra ${fmtPeriod(from)}?`)) return
        db.updateLease(l.id, { rentChanges: l.rentChanges.filter((c) => c.from !== from) })
    }

    const endLease = (l: Lease) => {
        if (confirm(`Avslutte leieforholdet med ${l.tenantName}?`)) {
            db.updateLease(l.id, { active: false, endDate: l.endDate ?? toISO(today) })
        }
    }

    const deleteProperty = () => {
        if (lease) return alert('Avslutt leieforholdet først, så kan boligen slettes.')
        const history = pastLeases.length || payments.length || expenses.length
        const msg = history
            ? `Slette ${property.name}? Tidligere leieforhold, betalinger, utgifter og opplastede kontrakter for boligen slettes også. Dette kan ikke angres.`
            : `Slette ${property.name}?`
        if (!confirm(msg)) return
        db.deleteProperty(property.id, {
            leases: leases.map((l) => l.id),
            payments: payments.map((p) => p.id),
            expenses: expenses.map((e) => e.id),
            recurring: allRecurring.filter((r) => r.propertyId === property.id).map((r) => r.id),
            files: leases.flatMap((l) => (l.documents ?? []).map((d) => d.path)),
        })
        navigate('/')
    }

    return (
        <div className="space-y-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                    <h1 className="text-2xl font-semibold">{property.name}</h1>
                    <p className="text-muted">
                        {property.address}
                        {property.commonCosts > 0 && ` · Felleskostnader ${kr(property.commonCosts)}/mnd`}
                    </p>
                </div>
                <div className="flex gap-2 cursor-pointer">
                    <Button className="cursor-pointer" variant="ghost" onClick={() => setDialog({ kind: 'property' })}>Rediger</Button>
                    <Button className="cursor-pointer" variant="danger" onClick={deleteProperty}>Slett</Button>
                </div>
            </div>

            {lease && ms ? (
                <div className="grid gap-3 lg:grid-cols-2">
                    <Card>
                        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                            <h2 className="font-semibold">Leieforhold</h2>
                            <div className="flex gap-1">
                                <Button variant="ghost" onClick={() => setDialog({ kind: 'kpiBrev', lease })}>KPI-varsel</Button>
                                <Button className="cursor-pointer" variant="ghost" onClick={() => setDialog({ kind: 'adjust', lease })}>Juster leie</Button>
                                <Button className="cursor-pointer" variant="ghost" onClick={() => setDialog({ kind: 'lease', lease })}>Rediger</Button>
                            </div>
                        </div>
                        <dl className="grid grid-cols-2 gap-y-2 text-sm">
                            <dt className="text-muted">Leietaker</dt>
                            <dd>{lease.tenantName}</dd>
                            {lease.tenantPhone && (<><dt className="text-muted">Telefon</dt><dd><a href={`tel:${lease.tenantPhone}`} className="underline">{lease.tenantPhone}</a></dd></>)}
                            {lease.tenantEmail && (<><dt className="text-muted">E-post</dt><dd className="truncate">{lease.tenantEmail}</dd></>)}
                            <dt className="text-muted">Husleie</dt>
                            <dd className="tabular-nums">{kr(currentRent(lease, today))} · forfall den {lease.dueDay}.</dd>
                            <dt className="text-muted">Depositum</dt>
                            <dd className="tabular-nums">{kr(lease.deposit)}</dd>
                            <dt className="text-muted">Periode</dt>
                            <dd>{fmtDate(lease.startDate)} – {lease.endDate ? fmtDate(lease.endDate) : 'tidsubestemt'}</dd>
                            {lease.notes && (<><dt className="text-muted">Notater</dt><dd>{lease.notes}</dd></>)}
                        </dl>
                        <Button variant="danger" className="mt-4 -ml-3 cursor-pointer" onClick={() => endLease(lease)}>Avslutt leieforhold</Button>
                    </Card>

                    <Card>
                        <h2 className="mb-3 font-semibold">Leietid og frister</h2>
                        <dl className="grid grid-cols-2 gap-y-2 text-sm">∫
                            <dt className="text-muted">Leid ut i</dt>
                            <dd className="font-medium">{fmtDuration(ms.monthsElapsed)}</dd>
                            {ms.endsInDays !== null && (<><dt className="text-muted">Utløper om</dt><dd className={ms.endsInDays < 90 ? 'font-medium text-amber-700' : ''}>{ms.endsInDays} dager</dd></>)}
                            <dt className="text-muted">Siste justering</dt>
                            <dd>{fmtDate(ms.lastAdjustment)}</dd>
                            <dt className="text-muted">KPI-justering (§ 4-2)</dt>
                            <dd>tidligst fra {fmtDate(ms.kpiEarliestEffective)}</dd>
                            <dt className="text-muted">Markedsleie (§ 4-3)</dt>
                            <dd>
                                {ms.marketNoticeFrom > today
                                    ? `kan varsles fra ${fmtDate(ms.marketNoticeFrom)}`
                                    : `kan varsles nå → virkning ${fmtDate(ms.marketEarliestEffective)}`}
                            </dd>
                            {lease.rentChanges?.length > 0 && (
                                <>
                                    <dt className="text-muted">Leiehistorikk</dt>
                                    <dd className="space-y-0.5">
                                        <div className="tabular-nums">{kr(lease.rent)} (start)</div>
                                        {[...lease.rentChanges].sort((a, b) => a.from.localeCompare(b.from)).map((c) => (
                                            <div key={c.from} className="group flex items-center gap-1 tabular-nums">
                                            <span>
                                              {kr(c.rent)} fra {fmtPeriod(c.from)} <span className="text-faint">({c.type})</span>
                                            </span>
                                                <button
                                                    aria-label={`Slett leieendring fra ${fmtPeriod(c.from)}`}
                                                    className="-my-1 px-1.5 text-faint hover:text-red-600"
                                                    onClick={() => removeRentChange(lease, c.from)}
                                                >
                                                    ×
                                                </button>
                                            </div>
                                        ))}
                                    </dd>
                                </>
                            )}
                        </dl>
                        <p className="mt-4 text-xs text-faint">
                            KPI: maks én gang i året, skriftlig varsel 1 mnd. Markedsleie: etter 2,5 år uten andre endringer enn KPI de siste 2 årene, varsel 6 mnd. Veiledende – sjekk husleieloven.
                        </p>
                    </Card>
                </div>
            ) : (
                <Card className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div>
                        <div className="font-medium">Ingen aktiv leietaker</div>
                        <p className="text-sm text-muted">Legg inn leieforholdet manuelt, eller last opp kontrakten fra dokumenter så fylles det ut for deg.</p>
                    </div>
                    <div className="flex flex-wrap items-start gap-2">
                        <ImportContractButton onImported={(imported) => setDialog({ kind: 'lease', imported })} />
                        <Button onClick={() => setDialog({ kind: 'lease' })}>+ Nytt leieforhold</Button>
                    </div>
                </Card>
            )}

            {lease && <LeaseDocuments lease={lease} />}

            {lease && (
                <Card className="p-0">
                    <div className="flex flex-wrap items-center justify-between gap-2 p-4 pb-3 sm:p-5 sm:pb-3">
                        <h2 className="font-semibold">Betalinger</h2>
                        {outstanding(rows) > 0 && <span className="text-sm font-medium text-red-600">Utestående {kr(outstanding(rows))}</span>}
                    </div>
                    <ul className="text-sm">
                        {(showAll ? rows : rows.slice(0, 12)).map((r) => (
                            <li key={r.period} className="flex items-center gap-3 border-t border-line px-4 py-3 sm:px-5">
                                <div className="min-w-0 flex-1">
                                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                                        <span className="font-medium capitalize">{fmtPeriod(r.period)}</span>
                                        <StatusBadge status={r.status} />
                                    </div>
                                    <div className="mt-0.5 text-muted tabular-nums">
                                        {r.status === 'partial' ? (
                                            <>
                                                {kr(r.paid)} av {kr(r.due)} · <span className="font-medium text-amber-700">rest {kr(r.due - r.paid)}</span>
                                            </>
                                        ) : (
                                            kr(r.due)
                                        )}
                                        {r.payment && <span className="text-faint"> · sist betalt {fmtDate(r.payment.paidDate)}</span>}
                                    </div>
                                    {r.payment?.installments && r.payment.installments.length > 1 && (
                                        <div className="mt-0.5 text-xs text-faint tabular-nums">
                                            {r.payment.installments.map((i) => `${kr(i.amount)} (${fmtDate(i.date)})`).join(' + ')}
                                        </div>
                                    )}
                                </div>
                                <div className="flex shrink-0 gap-1">
                                    {r.status === 'partial' && (
                                        <Button onClick={() => setDialog({ kind: 'payment', lease, period: r.period, due: r.due, existing: r.payment })}>
                                            <span className="sm:hidden">+ Beløp</span>
                                            <span className="hidden sm:inline">+ Ny innbetaling</span>
                                        </Button>
                                    )}
                                    {r.payment ? (
                                        <Button variant="danger" onClick={() => confirm('Fjerne alle innbetalinger for denne måneden?') && db.undoPayment(r.payment!.id)}>Angre</Button>
                                    ) : (
                                        <>
                                            <Button variant="ghost" onClick={() => setDialog({ kind: 'payment', lease, period: r.period, due: r.due })} aria-label="Registrer annet beløp">
                                                <span className="sm:hidden">Beløp</span>
                                                <span className="hidden sm:inline">Annet beløp</span>
                                            </Button>
                                            <Button onClick={() => db.markPaid({ leaseId: lease.id, propertyId: lease.propertyId, period: r.period, amountDue: r.due, amountPaid: r.due, paidDate: toISO(today), installments: [{ amount: r.due, date: toISO(today) }] })}>
                                                Betalt
                                            </Button>
                                        </>
                                    )}
                                </div>
                            </li>
                        ))}
                    </ul>
                    {rows.length > 12 && (
                        <button className="w-full border-t border-line py-3 text-sm text-muted hover:text-ink" onClick={() => setShowAll(!showAll)}>
                            {showAll ? 'Vis færre' : `Vis alle ${rows.length} måneder`}
                        </button>
                    )}
                </Card>
            )}

            <div className="grid gap-3 lg:grid-cols-2">
                <Card className="p-0">
                    <div className="flex items-center justify-between p-5 pb-3">
                        <h2 className="font-semibold">Utgifter</h2>
                        <Button className="cursor-pointer" variant="ghost" onClick={() => setDialog({ kind: 'expense' })}>+ Utgift</Button>
                    </div>
                    {expenses.length === 0 && <p className="px-5 pb-5 text-sm text-faint">Ingen utgifter registrert.</p>}
                    <ul>
                        {expenses.map((e) => (
                            <li key={e.id} className="flex items-center gap-3 border-t border-line px-5 py-2.5 text-sm">
                                <div className="flex-1">
                                    <div className="capitalize">{e.category}{e.note && <span className="normal-case text-muted"> · {e.note}</span>}</div>
                                    <div className="text-xs text-faint">{fmtDate(e.date)}</div>
                                </div>
                                <span className="tabular-nums">{kr(e.amount)}</span>
                                <button className="text-faint hover:text-red-600" onClick={() => confirm('Slette utgiften?') && db.deleteExpense(e.id)}>×</button>
                            </li>
                        ))}
                    </ul>
                </Card>

                <Card className="p-0">
                    <h2 className="p-5 pb-3 font-semibold">Årsoversikt (til skattemeldingen)</h2>
                    {summary.length === 0 ? (
                        <p className="px-5 pb-5 text-sm text-faint">Ingen data ennå.</p>
                    ) : (
                        <table className="w-full text-sm tabular-nums">
                            <thead>
                            <tr className="border-t border-line text-left text-muted">
                                <th className="py-2 pl-5 font-normal">År</th>
                                <th className="font-normal">Inntekt</th>
                                <th className="font-normal">Utgifter</th>
                                <th className="pr-5 text-right font-normal">Netto</th>
                            </tr>
                            </thead>
                            <tbody>
                            {summary.map((s) => (
                                <tr key={s.year} className="border-t border-line">
                                    <td className="py-2.5 pl-5">{s.year}</td>
                                    <td>{kr(s.income)}</td>
                                    <td>{kr(s.expenses)}</td>
                                    <td className={`pr-5 text-right font-medium ${s.net < 0 ? 'text-red-600' : ''}`}>{kr(s.net)}</td>
                                </tr>
                            ))}
                            </tbody>
                        </table>
                    )}
                </Card>
            </div>

            {pastLeases.length > 0 && (
                <Card>
                    <h2 className="mb-2 font-semibold">Tidligere leietakere</h2>
                    {pastLeases.length > 0 && (
                        <Card>
                            <h2 className="mb-2 font-semibold">Tidligere leietakere</h2>
                            <ul className="text-sm text-muted">
                                {pastLeases.map((l) => (
                                    <li key={l.id}>
                                        {l.tenantName} · {fmtDate(l.startDate)} – {l.endDate ? fmtDate(l.endDate) : '?'}
                                        <LeaseDocuments lease={l} compact />
                                    </li>
                                ))}
                            </ul>
                        </Card>
                    )}
                </Card>
            )}

            {dialog?.kind === 'property' && <PropertyForm property={property} onClose={() => setDialog(null)} />}
            {dialog?.kind === 'lease' && <LeaseForm propertyId={property.id} lease={dialog.lease} onClose={() => setDialog(null)} />}
            {dialog?.kind === 'adjust' && <AdjustRentForm lease={dialog.lease} onClose={() => setDialog(null)} />}
            {dialog?.kind === 'expense' && <ExpenseForm propertyId={property.id} onClose={() => setDialog(null)} />}
            {dialog?.kind === 'payment' && <PaymentForm lease={dialog.lease} period={dialog.period} due={dialog.due} onClose={() => setDialog(null)} />}
            {dialog?.kind === 'lease' && <LeaseForm propertyId={property.id} lease={dialog.lease} imported={dialog.imported} onClose={() => setDialog(null)} />}
            {dialog?.kind === 'kpiBrev' && <KpiForm lease={dialog.lease} property={property} onClose={() => setDialog(null)} />}
        </div>
    )
}