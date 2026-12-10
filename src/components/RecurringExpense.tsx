import { useState, type FormEvent } from 'react'
import { useDb, useExpenses, useProperties, useRecurringExpenses } from '../lib/db'
import { backfillCount, INTERVAL_LABEL, nextDate, yearlyAmount } from '../lib/recurring'
import { fmtDate, fmtPeriod, kr, toISO, toPeriod } from '../lib/rent'
import { EXPENSE_CATEGORIES, type ExpenseCategory, type RecurringExpense, type RecurringInterval } from '../lib/types'
import { Button, Card, Field, Modal, Select } from './ui'

const num = (v: string) => Number(v.replace(/\s/g, '').replace(',', '.')) || 0
const cap = (s: string) => s[0].toUpperCase() + s.slice(1)

export function RecurringExpensesCard() {
    const db = useDb()
    const { data: rules } = useRecurringExpenses()
    const { data: properties } = useProperties()
    const [editing, setEditing] = useState<RecurringExpense | 'new' | null>(null)

    const name = (id: string) => properties.find((p) => p.id === id)?.name ?? 'Slettet bolig'
    const sorted = [...rules].sort((a, b) => Number(b.active) - Number(a.active) || name(a.propertyId).localeCompare(name(b.propertyId)))
    const perYear = rules.filter((r) => r.active).reduce((s, r) => s + yearlyAmount(r), 0)

    const remove = (r: RecurringExpense) => {
        if (confirm(`Slette den faste utgiften "${cap(r.category)}" for ${name(r.propertyId)}? Utgifter som allerede er bokført blir liggende.`)) {
            db.deleteRecurring(r.id)
        }
    }

    return (
        <Card className="p-0">
            <div className="flex items-center justify-between gap-3 px-5 pt-4 pb-3">
                <div>
                    <h2 className="font-semibold">Faste utgifter</h2>
                    <p className="text-xs text-muted">
                        Bokføres automatisk{perYear > 0 && ` · ${kr(perYear)} per år`}
                    </p>
                </div>
                <Button className="shrink-0 whitespace-nowrap" onClick={() => setEditing('new')} disabled={!properties.length}>
                    + Fast utgift
                </Button>
            </div>

            {sorted.length === 0 ? (
                <p className="border-t border-line px-5 py-4 text-sm text-faint">
                    Legg inn felleskostnader, forsikring og andre faste kostnader én gang, så kommer de i Utgifter av seg selv.
                </p>
            ) : (
                <ul>
                    {sorted.map((r) => {
                        const next = nextDate(r)
                        return (
                            <li key={r.id} className={`flex items-center gap-3 border-t border-line px-5 py-3 text-sm ${r.active ? '' : 'opacity-60'}`}>
                                <button className="flex-1 text-left" onClick={() => setEditing(r)}>
                                    <div>
                                        {cap(r.category)}
                                        {r.note && <span className="text-muted"> · {r.note}</span>}
                                        <span className="text-muted"> · {name(r.propertyId)}</span>
                                    </div>
                                    <div className="text-xs text-faint">
                                        {INTERVAL_LABEL[r.interval]}, den {r.dayOfMonth}. ·{' '}
                                        {!r.active ? 'Pauset' : next ? `Neste ${fmtDate(next)}` : 'Avsluttet'}
                                    </div>
                                </button>
                                <span className="tabular-nums">{kr(r.amount)}</span>
                                <button
                                    className="rounded-md px-2 py-1 text-xs text-muted hover:bg-page hover:text-ink"
                                    onClick={() => db.updateRecurring(r.id, { active: !r.active })}
                                >
                                    {r.active ? 'Pause' : 'Fortsett'}
                                </button>
                                <button className="-mr-2 p-2 text-lg leading-none text-faint hover:text-red-600" aria-label="Slett fast utgift" onClick={() => remove(r)}>
                                    ×
                                </button>
                            </li>
                        )
                    })}
                </ul>
            )}

            {editing && <RecurringExpenseForm rule={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} />}
        </Card>
    )
}

export function RecurringExpenseForm({ rule, onClose }: { rule?: RecurringExpense; onClose: () => void }) {
    const db = useDb()
    const { data: properties } = useProperties()
    const { data: expenses } = useExpenses()
    const thisMonth = toPeriod(new Date())
    const [propertyId, setPropertyId] = useState(rule?.propertyId ?? properties[0]?.id ?? '')
    const [category, setCategory] = useState<ExpenseCategory>(rule?.category ?? 'felleskostnader')
    const commonCosts = (id: string) => properties.find((p) => p.id === id)?.commonCosts || 0
    const [amount, setAmount] = useState(String(rule?.amount ?? (commonCosts(propertyId) || '')))
    const [interval, setFreq] = useState<RecurringInterval>(rule?.interval ?? 'monthly')
    const [day, setDay] = useState(String(rule?.dayOfMonth ?? 1))
    const [startMonth, setStartMonth] = useState(rule?.startMonth ?? thisMonth)
    const [endMonth, setEndMonth] = useState(rule?.endMonth ?? '')
    const [note, setNote] = useState(rule?.note ?? '')
    const dayOfMonth = Math.min(Math.max(Math.round(num(day)), 1), 28)
    const draft = { interval, dayOfMonth, startMonth, endMonth: endMonth || null, lastGenerated: null, active: true }
    const willBook = rule ? 0 : backfillCount(draft, toISO(new Date()))
    const lastBackfill = `${thisMonth}-31`
    const manualOverlap = rule
        ? 0
        : expenses.filter((e) => !e.recurringId && e.propertyId === propertyId && e.category === category && e.date >= `${startMonth}-01` && e.date <= lastBackfill).length
    const pickProperty = (id: string) => {
        // Fill in felleskostnader from the property, unless an amount was typed already.
        if (category === 'felleskostnader' && (!amount || num(amount) === commonCosts(propertyId))) setAmount(String(commonCosts(id) || ''))
        setPropertyId(id)
    }

    const submit = (e: FormEvent) => {
        e.preventDefault()
        if (endMonth && endMonth < startMonth) return alert('Siste måned kan ikke være før første måned.')
        const common = { category, amount: num(amount), note: note.trim(), dayOfMonth, endMonth: endMonth || null }
        if (rule) db.updateRecurring(rule.id, common) // only future bookings change
        else db.addRecurring({ ...common, propertyId, interval, startMonth, lastGenerated: null, active: true })
        onClose()
    }

    return (
        <Modal title={rule ? 'Rediger fast utgift' : 'Ny fast utgift'} onClose={onClose}>
            <form onSubmit={submit} className="space-y-3">
                <Select label="Bolig" value={propertyId} onChange={(e) => pickProperty(e.target.value)} disabled={!!rule} required>
                    {properties.map((p) => (
                        <option key={p.id} value={p.id}>
                            {p.name}
                        </option>
                    ))}
                </Select>
                <div className="grid grid-cols-2 gap-3">
                    <Select label="Kategori" value={category} onChange={(e) => setCategory(e.target.value as ExpenseCategory)}>
                        {EXPENSE_CATEGORIES.map((c) => (
                            <option key={c} value={c}>
                                {cap(c)}
                            </option>
                        ))}
                    </Select>
                    <Field label="Beløp (kr)" inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value)} required />
                </div>
                <div className="grid grid-cols-2 gap-3">
                    <Select label="Hvor ofte" value={interval} onChange={(e) => setFreq(e.target.value as RecurringInterval)} disabled={!!rule}>
                        <option value="monthly">Hver måned</option>
                        <option value="quarterly">Hvert kvartal</option>
                        <option value="yearly">Hvert år</option>
                    </Select>
                    <Field label="Dag i måneden (1–28)" inputMode="numeric" value={day} onChange={(e) => setDay(e.target.value)} required />
                </div>
                <div className="grid grid-cols-2 gap-3">
                    <Field label="Første måned" type="month" value={startMonth} onChange={(e) => setStartMonth(e.target.value)} disabled={!!rule} required />
                    <Field label="Siste måned (valgfri)" type="month" value={endMonth} onChange={(e) => setEndMonth(e.target.value)} />
                </div>
                <Field label="Notat" placeholder="f.eks. Kløfta Borettslag" value={note} onChange={(e) => setNote(e.target.value)} />

                <div className="rounded-lg bg-page px-3 py-2 text-sm text-muted">
                    {rule ? (
                        <>Endringer gjelder neste bokføring. Utgifter som allerede er bokført endres ikke.</>
                    ) : willBook > 0 ? (
                        <>
                            Starter i {fmtPeriod(startMonth)}, så <b className="text-ink">{willBook} utgift{willBook > 1 ? 'er' : ''}</b> bokføres med en gang. Deretter
                            kommer {kr(num(amount))} {INTERVAL_LABEL[interval]} den {dayOfMonth}.
                        </>
                    ) : (
                        <>Første bokføring blir {fmtDate(`${startMonth}-${String(dayOfMonth).padStart(2, '0')}`)}.</>
                    )}
                </div>
                {manualOverlap > 0 && (
                    <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
                        Du har allerede {manualOverlap} {category} for denne boligen i perioden, lagt inn for hånd. Velg en senere første måned, eller slett de gamle
                        etterpå, så de ikke telles to ganger.
                    </p>
                )}

                <div className="sticky -bottom-5 -mx-5 flex justify-end gap-2 border-t border-line bg-surface px-5 py-3 sm:static sm:mx-0 sm:border-0 sm:px-0 sm:pb-0 sm:pt-2">
                    <Button type="button" variant="ghost" onClick={onClose}>
                        Avbryt
                    </Button>
                    <Button>Lagre</Button>
                </div>
            </form>
        </Modal>
    )
}