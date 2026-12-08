import { useState, type FormEvent } from 'react'
import { useDb } from '../lib/db'
import {FIELD_LABELS, type ContractFields} from "../lib/ContractImport.ts";
import { toISO, toPeriod, addMonths, currentRent, kr } from '../lib/rent'
import { EXPENSE_CATEGORIES, type ExpenseCategory, type Lease, type Property, type RentChange, type Payment } from '../lib/types'
import { Button, Field, Modal, Select } from './ui'

const num = (v: string) => Number(v.replace(/\s/g, '').replace(',', '.')) || 0

function useSubmit(action: () => void, onDone: () => void) {
    const submit = (e: FormEvent) => {
        e.preventDefault()
        action()
        onDone()
    }
    return { busy: false, error: '', submit }
}

function Actions({ busy, error, onClose, label = 'Lagre' }: { busy: boolean; error: string; onClose: () => void; label?: string }) {
    return (
        <>
            {error && <p className="text-sm text-red-600">{error}</p>}
            <div className="sticky -bottom-5 -mx-5 flex justify-end gap-2 border-t border-line bg-surface px-5 py-3 sm:static sm:mx-0 sm:border-0 sm:px-0 sm:pb-0 sm:pt-2">
                <Button type="button" variant="ghost" onClick={onClose}>Avbryt</Button>
                <Button disabled={busy}>{busy ? 'Lagrer…' : label}</Button>
            </div>
        </>
    )
}

export function PropertyForm({ property, onClose }: { property?: Property; onClose: () => void }) {
    const db = useDb()
    const [name, setName] = useState(property?.name ?? '')
    const [address, setAddress] = useState(property?.address ?? '')
    const [commonCosts, setCommonCosts] = useState(String(property?.commonCosts ?? ''))

    const { busy, error, submit } = useSubmit(() => {
        const data = { name, address, commonCosts: num(commonCosts) }
        if (property) db.updateProperty(property.id, data)
        else db.addProperty({ ...data, createdAt: toISO(new Date()) })
    }, onClose)

    return (
        <Modal title={property ? 'Rediger bolig' : 'Ny bolig'} onClose={onClose}>
            <form onSubmit={submit} className="space-y-3">
                <Field label="Navn" placeholder="Kløfta" value={name} onChange={(e) => setName(e.target.value)} required />
                <Field label="Adresse" value={address} onChange={(e) => setAddress(e.target.value)} />
                <Field label="Felleskostnader per måned (kr)" inputMode="numeric" value={commonCosts} onChange={(e) => setCommonCosts(e.target.value)} />
                <Actions busy={busy} error={error} onClose={onClose} />
            </form>
        </Modal>
    )
}

export interface ImportPDF {
    fields: ContractFields
    file: File
}


export function LeaseForm({ propertyId, lease, imported, onClose }: { propertyId: string; lease?: Lease; imported?: ImportPDF; onClose: () => void }) {
    const db = useDb()
    const c = imported?.fields ?? {}
    const [f, setF] = useState({
        tenantName: lease?.tenantName ?? c.tenantName ?? '',
        tenantPhone: lease?.tenantPhone ?? c.tenantPhone ?? '',
        tenantEmail: lease?.tenantEmail ?? c.tenantEmail ?? '',
        startDate: lease?.startDate ?? c.startDate ?? toISO(new Date()),
        endDate: lease?.endDate ?? c.endDate ?? '',
        rent: String(lease?.rent ?? c.rent ?? ''),
        deposit: String(lease?.deposit ?? c.deposit ?? ''),
        dueDay: String(lease?.dueDay ?? c.dueDay ?? 1),
        notes: lease?.notes ?? '',
    })
    const found = (Object.keys(FIELD_LABELS) as (keyof ContractFields)[]).filter((k) => c[k] !== undefined)
    const missing = (Object.keys(FIELD_LABELS) as (keyof ContractFields)[]).filter((k) => c[k] === undefined && k !== 'endDate')
    const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value })

    const { busy, error, submit } = useSubmit(() => {
        const data = {
            ...f,
            endDate: f.endDate || null,
            rent: num(f.rent),
            deposit: num(f.deposit),
            dueDay: Math.min(28, Math.max(1, num(f.dueDay))),
        }
        if (lease) { db.updateLease(lease.id, data) }
        else {
            const id = db.addLease({...data, propertyId, rentChanges: [], active: true})
            if (imported) db.addLeaseDocument(id, imported.file).catch((err) => alert(`Leieforholdet er lagret, men kontrakten ble ikke lastet opp: ${err.message}`))
        }
    }, onClose)

    return (
        <Modal title={lease ? 'Rediger leieforhold' : imported ? 'Nytt leieforhold fra kontrakt' : 'Nytt leieforhold'} onClose={onClose}>
            <form onSubmit={submit} className="space-y-3">
                {imported && (
                    <div className="rounded-xl bg-sky-100 p-3 text-sm text-brand">
                        <div className="font-medium">
                            Fylt ut fra {imported.file.name}: fant {found.length} av {found.length + missing.length} felt.
                        </div>
                        {missing.length > 0 && <div className="mt-0.5">Fyll inn selv: {missing.map((k) => FIELD_LABELS[k]).join(', ')}.</div>}
                        <div className="mt-0.5 text-xs">Sjekk alt før du lagrer. Kontrakten legges ved leieforholdet automatisk.</div>
                    </div>
                )}
                <Field label="Leietaker" value={f.tenantName} onChange={set('tenantName')} required />
                <div className="grid gap-3 sm:grid-cols-2">
                    <Field label="Telefon" type="tel" value={f.tenantPhone} onChange={set('tenantPhone')} />
                    <Field label="E-post" type="email" value={f.tenantEmail} onChange={set('tenantEmail')} />
                    <Field label="Startdato" type="date" value={f.startDate} onChange={set('startDate')} required />
                    <Field label="Sluttdato (tom = tidsubestemt)" type="date" value={f.endDate} onChange={set('endDate')} />
                    <Field label={lease ? 'Opprinnelig husleie (kr)' : 'Husleie (kr/mnd)'} inputMode="numeric" value={f.rent} onChange={set('rent')} required />
                    <Field label="Depositum (kr)" inputMode="numeric" value={f.deposit} onChange={set('deposit')} />
                    <Field label="Forfallsdag (1–28)" type="number" min={1} max={28} value={f.dueDay} onChange={set('dueDay')} />
                </div>
                <Field label="Notater" value={f.notes} onChange={set('notes')} />
                <Actions busy={busy} error={error} onClose={onClose} />
            </form>
        </Modal>
    )
}


export function AdjustRentForm({ lease, onClose }: { lease: Lease; onClose: () => void }) {
    const db = useDb()
    const now = currentRent(lease)
    const [type, setType] = useState<RentChange['type']>('kpi')
    const [from, setFrom] = useState(toPeriod(addMonths(new Date(), 1)))
    const [kpiPct, setKpiPct] = useState('')
    const [rent, setRent] = useState(String(now))

    const applyPct = (pct: string) => {
        setKpiPct(pct)
        if (num(pct)) setRent(String(Math.round(now * (1 + num(pct) / 100))))
    }

    const { busy, error, submit } = useSubmit(() => {
        const changes = (lease.rentChanges ?? []).filter((c) => c.from !== from)
        db.updateLease(lease.id, { rentChanges: [...changes, { from, rent: num(rent), type }] })
    }, onClose)

    return (
        <Modal title="Juster husleie" onClose={onClose}>
            <form onSubmit={submit} className="space-y-3">
                <p className="text-sm text-muted">Nåværende husleie: {now.toLocaleString('nb-NO')} kr</p>
                <Select label="Type" value={type} onChange={(e) => setType(e.target.value as RentChange['type'])}>
                    <option value="kpi">KPI-justering (§ 4-2)</option>
                    <option value="market">Markedsleie (§ 4-3)</option>
                    <option value="other">Annet / avtalt</option>
                </Select>
                {type === 'kpi' && (
                    <Field label="KPI-endring siden sist (%)" inputMode="decimal" placeholder="f.eks. 3,1" value={kpiPct} onChange={(e) => applyPct(e.target.value)} />
                )}
                <Field label="Gjelder fra (måned)" type="month" value={from} onChange={(e) => setFrom(e.target.value)} required />
                <Field label="Ny husleie (kr)" inputMode="numeric" value={rent} onChange={(e) => setRent(e.target.value)} required />
                <Actions busy={busy} error={error} onClose={onClose} />
            </form>
        </Modal>
    )
}


export function PaymentForm({
    lease,
    period,
    due,
    existing,
    onClose,
    }: {
    lease: Lease
    period: string
    due: number
    existing?: Payment
    onClose: () => void
}) {
    const db = useDb()
    const alreadyPaid = existing?.amountPaid ?? 0
    const remaining = Math.max(0, due - alreadyPaid)
    const [amount, setAmount] = useState(String(remaining))
    const [paidDate, setPaidDate] = useState(toISO(new Date()))

    const earlier = existing ? (existing.installments ?? [{ amount: existing.amountPaid, date: existing.paidDate }]) : []

    const { busy, error, submit } = useSubmit(() => {
        const installments = [...earlier, { amount: num(amount), date: paidDate }]
        db.markPaid({
            leaseId: lease.id,
            propertyId: lease.propertyId,
            period,
            amountDue: due,
            amountPaid: installments.reduce((s, i) => s + i.amount, 0),
            paidDate,
            installments,
        })
    }, onClose)

    return (
        <Modal title={existing ? 'Registrer ny innbetaling' : 'Registrer betaling'} onClose={onClose}>
            <form onSubmit={submit} className="space-y-3">
                {existing && (
                    <div className="rounded-xl bg-sky-100 p-3 text-sm text-brand">
                        <div>Allerede betalt: {kr(alreadyPaid)} av {kr(due)}</div>
                        <div className="font-medium">Gjenstår: {kr(remaining)}</div>
                    </div>
                )}
                <div className="grid grid-cols-2 gap-3">
                    <Field label={existing ? 'Nytt beløp (kr)' : 'Beløp betalt (kr)'} inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value)} required />
                    <Field label="Betalt dato" type="date" value={paidDate} onChange={(e) => setPaidDate(e.target.value)} required />
                </div>
                <Actions busy={busy} error={error} onClose={onClose} />
            </form>
        </Modal>
    )
}


export function ExpenseForm({ propertyId, onClose }: { propertyId: string; onClose: () => void }) {
    const db = useDb()
    const [date, setDate] = useState(toISO(new Date()))
    const [category, setCategory] = useState<ExpenseCategory>('vedlikehold')
    const [amount, setAmount] = useState('')
    const [note, setNote] = useState('')

    const { busy, error, submit } = useSubmit(() => {
        db.addExpense({ propertyId, date, category, amount: num(amount), note })
    }, onClose)

    return (
        <Modal title="Ny utgift" onClose={onClose}>
            <form onSubmit={submit} className="space-y-3">
                <div className="grid grid-cols-2 gap-3">
                    <Field label="Dato" type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
                    <Field label="Beløp (kr)" inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value)} required />
                </div>
                <Select label="Kategori" value={category} onChange={(e) => setCategory(e.target.value as ExpenseCategory)}>
                    {EXPENSE_CATEGORIES.map((c) => (
                        <option key={c} value={c}>{c[0].toUpperCase() + c.slice(1)}</option>
                    ))}
                </Select>
                <Field label="Notat" placeholder="f.eks. ny oppvaskmaskin" value={note} onChange={(e) => setNote(e.target.value)} />
                <Actions busy={busy} error={error} onClose={onClose} />
            </form>
        </Modal>
    )
}