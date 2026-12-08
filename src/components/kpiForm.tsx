import { useState } from 'react'
import { useAuth } from '../auth/AuthProvider'
import { useDb } from '../lib/db'
import { checkKpiDates, checkKpiPeriod, defaultLetterDates, firstPeriodFrom, letterCalc, letterHtml, type LetterData } from '../lib/kpiBrev'
import { currentRent, fmtPeriod, kr, leaseMilestones, toPeriod } from '../lib/rent'
import type { Lease, Property } from '../lib/types'
import { Button, Field, Modal } from './ui'

const SENDER_KEY = 'noklo.letterSender'
function loadSender(): { name: string; address: string } {
    try {
        return JSON.parse(localStorage.getItem(SENDER_KEY) ?? '') as { name: string; address: string }
    } catch {
        return { name: '', address: '' }
    }
}
function saveSender(s: { name: string; address: string }) {
    try {
        localStorage.setItem(SENDER_KEY, JSON.stringify(s))
    } catch {
    }
}

const decimal = (v: string) => Number(v.replace(',', '.')) || 0

export function KpiForm({ lease, property, onClose }: { lease: Lease; property: Property; onClose: () => void }) {
    const db = useDb()
    const { user } = useAuth()
    const ms = leaseMilestones(lease)
    const rent = currentRent(lease)
    const defaults = defaultLetterDates(new Date(), ms.kpiEarliestEffective, lease.dueDay)
    const sender = loadSender()

    const [f, setF] = useState({
        landlordName: sender.name || user?.displayName || '',
        landlordAddress: sender.address,
        tenantAddress: property.address,
        letterDate: defaults.letterDate,
        effectiveDate: defaults.effectiveDate,
        kpiFromMonth: toPeriod(ms.lastAdjustment),
        kpiFrom: '',
        kpiToMonth: defaults.kpiToMonth,
        kpiTo: '',
        pct: '',
    })
    const [mode, setMode] = useState<'pct' | 'index'>('pct')
    const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value })
    const [saved, setSaved] = useState(false)

    const inputs =
        mode === 'pct'
            ? { pct: f.pct.trim() ? decimal(f.pct) : undefined }
            : { kpiFrom: decimal(f.kpiFrom) || undefined, kpiTo: decimal(f.kpiTo) || undefined }
    const calc = letterCalc({ rent, ...inputs })
    const problems = [...checkKpiPeriod(f.kpiFromMonth, f.kpiToMonth), ...checkKpiDates(f.letterDate, f.effectiveDate, ms.lastAdjustment)]
    const ready = !!calc && problems.length === 0 && !!f.landlordName.trim() && !!f.tenantAddress.trim()
    const fromPeriod = firstPeriodFrom(f.effectiveDate, lease.dueDay)

    const data = (): LetterData => ({
        landlordName: f.landlordName.trim(),
        landlordAddress: f.landlordAddress.trim(),
        tenantName: lease.tenantName,
        tenantAddress: f.tenantAddress.trim(),
        propertyAddress: property.address || property.name,
        letterDate: f.letterDate,
        effectiveDate: f.effectiveDate,
        rent,
        kpiFromMonth: f.kpiFromMonth,
        kpiToMonth: f.kpiToMonth,
        ...inputs,
    })

    const openLetter = () => {
        saveSender({ name: f.landlordName.trim(), address: f.landlordAddress.trim() })
        const w = window.open('', '_blank')
        if (!w) return alert('Nettleseren blokkerte vinduet. Tillat popup-vinduer for denne siden og prøv igjen.')
        w.document.write(letterHtml(data()))
        w.document.close()
    }

    const saveRent = () => {
        if (!calc) return
        const changes = (lease.rentChanges ?? []).filter((c) => c.from !== fromPeriod)
        db.updateLease(lease.id, { rentChanges: [...changes, { from: fromPeriod, rent: calc.newRent, type: 'kpi' }] })
        setSaved(true)
    }

    return (
        <Modal title="Varsel om KPI-justering" onClose={onClose}>
            <div className="space-y-4">
                <div className="rounded-xl bg-sky-100 p-3 text-sm text-brand">
                    Nåværende leie: <strong>{kr(rent)}</strong>. Åpne{' '}
                    <a href="https://www.ssb.no/kalkulatorer/husleiekalkulator" target="_blank" rel="noreferrer" className="underline">
                        SSBs husleiekalkulator
                    </a>
                    , velg de to månedene under og skriv inn prosenten den viser.
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                    <Field label="Fra: måneden leien sist ble satt/endret" type="month" value={f.kpiFromMonth} onChange={set('kpiFromMonth')} />
                    <Field label="Til: siste publiserte KPI-måned" type="month" value={f.kpiToMonth} onChange={set('kpiToMonth')} />
                </div>

                {mode === 'pct' ? (
                    <Field label="Endring i KPI fra SSB (%)" inputMode="decimal" placeholder="f.eks. 7,3" value={f.pct} onChange={set('pct')} />
                ) : (
                    <div className="grid gap-3 sm:grid-cols-2">
                        <Field label={`KPI ${f.kpiFromMonth ? fmtPeriod(f.kpiFromMonth) : ''}`} inputMode="decimal" placeholder="f.eks. 97,2" value={f.kpiFrom} onChange={set('kpiFrom')} />
                        <Field label={`KPI ${f.kpiToMonth ? fmtPeriod(f.kpiToMonth) : ''}`} inputMode="decimal" placeholder="f.eks. 104,3" value={f.kpiTo} onChange={set('kpiTo')} />
                    </div>
                )}
                <button type="button" className="-mt-2 text-xs text-muted underline hover:text-ink" onClick={() => setMode(mode === 'pct' ? 'index' : 'pct')}>
                    {mode === 'pct' ? 'Har du indekstallene i stedet?' : 'Har du bare prosenten?'}
                </button>

                {calc && (
                    <div className="rounded-xl border border-accent-strong bg-accent/40 p-3">
                        <div className="text-sm text-ink/70">
                            Endring {calc.pct >= 0 ? '+' : ''}
                            {calc.pct.toLocaleString('nb-NO')} % · {calc.change >= 0 ? '+' : ''}
                            {kr(calc.change)} per måned
                        </div>
                        <div className="text-xl font-semibold tabular-nums">Ny husleie: {kr(calc.newRent)}</div>
                        {calc.change <= 0 && <div className="mt-1 text-sm text-amber-800">KPI har ikke steget, så leien går ikke opp.</div>}
                    </div>
                )}

                <div className="grid gap-3 sm:grid-cols-2">
                    <Field label="Dato for varselet" type="date" value={f.letterDate} onChange={set('letterDate')} />
                    <Field label="Ny leie gjelder fra" type="date" value={f.effectiveDate} onChange={set('effectiveDate')} />
                </div>
                {problems.length > 0 && (
                    <ul className="space-y-1 rounded-xl bg-red-50 p-3 text-sm text-red-700">
                        {problems.map((p) => (
                            <li key={p}>⚠️ {p}</li>
                        ))}
                    </ul>
                )}

                <div className="space-y-3 border-t border-line pt-4">
                    <Field label="Ditt navn (utleier)" value={f.landlordName} onChange={set('landlordName')} />
                    <label className="block">
                        <span className="mb-1 block text-sm text-muted">Din adresse</span>
                        <textarea
                            rows={2}
                            value={f.landlordAddress}
                            onChange={set('landlordAddress')}
                            className="w-full rounded-lg border border-line bg-white px-3 py-2 outline-none focus:border-brand"
                        />
                    </label>
                    <label className="block">
                        <span className="mb-1 block text-sm text-muted">Leietakers adresse ({lease.tenantName})</span>
                        <textarea
                            rows={2}
                            value={f.tenantAddress}
                            onChange={set('tenantAddress')}
                            className="w-full rounded-lg border border-line bg-white px-3 py-2 outline-none focus:border-brand"
                        />
                    </label>
                </div>

                <div className="sticky -bottom-5 -mx-5 flex flex-wrap justify-end gap-2 border-t border-line bg-surface px-5 py-3 sm:static sm:mx-0 sm:border-0 sm:px-0 sm:pb-0">
                    <Button variant="ghost" disabled={!calc || calc.change <= 0 || saved} onClick={saveRent}>
                        {saved ? `Lagret fra ${fmtPeriod(fromPeriod)}` : `Lagre ny leie fra ${fmtPeriod(fromPeriod)}`}
                    </Button>
                    <Button disabled={!ready} onClick={openLetter}>
                        Åpne varselbrev
                    </Button>
                </div>
                <p className="text-xs text-faint">
                    Brevet åpnes i en ny fane, der du kan skrive det ut eller lagre det som PDF. Send det skriftlig til leietaker, f.eks. på e-post,
                    og lagre ny leie her når varselet er sendt.
                </p>
            </div>
        </Modal>
    )
}