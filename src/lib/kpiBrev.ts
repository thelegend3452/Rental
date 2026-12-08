import { addMonths, fmtDate, fmtPeriod, kr, parseDate, toISO, toPeriod } from './rent'

export interface KpiCalc {
    newRent: number
    change: number
    pct: number
}

export function calcKpiRent(rent: number, kpiFrom: number, kpiTo: number): KpiCalc | null {
    if (!(rent > 0 && kpiFrom > 0 && kpiTo > 0)) return null
    const newRent = Math.round((rent * kpiTo) / kpiFrom)
    return { newRent, change: newRent - rent, pct: Math.round(((kpiTo - kpiFrom) / kpiFrom) * 1000) / 10 }
}
export function calcKpiRentFromPct(rent: number, pct: number): KpiCalc | null {
    if (!(rent > 0) || !Number.isFinite(pct) || pct <= -100) return null
    const newRent = Math.round(rent * (1 + pct / 100))
    return { newRent, change: newRent - rent, pct: Math.round(pct * 10) / 10 }
}

export function checkKpiDates(letterDate: string, effectiveDate: string, lastAdjustment: Date): string[] {
    const problems: string[] = []
    const effective = parseDate(effectiveDate)
    const minByNotice = addMonths(parseDate(letterDate), 1)
    const minByYear = addMonths(lastAdjustment, 12)
    if (effective < minByNotice) {
        problems.push(`Ny leie kan tidligst gjelde fra ${fmtDate(minByNotice)}: varselet må gis minst én måned før.`)
    }
    if (effective < minByYear) {
        problems.push(`Ny leie kan tidligst gjelde fra ${fmtDate(minByYear)}: det må ha gått ett år siden siste leiefastsetting (${fmtDate(lastAdjustment)}).`)
    }
    return problems
}

export function checkKpiPeriod(fromMonth: string, toMonth: string, today = new Date()): string[] {
    const problems: string[] = []
    const thisMonth = toPeriod(today)
    if (!fromMonth || !toMonth) return ['Velg både fra- og til-måned for KPI.']
    if (fromMonth >= toMonth) {
        problems.push(`KPI-perioden er i feil rekkefølge: ${fmtPeriod(fromMonth)} må være før ${fmtPeriod(toMonth)}.`)
    }
    if (toMonth >= thisMonth) {
        problems.push(`KPI for ${fmtPeriod(toMonth)} er ikke publisert ennå. Bruk siste måned SSB har publisert.`)
    }
    if (fromMonth >= thisMonth) {
        problems.push(`Fra-måneden (${fmtPeriod(fromMonth)}) ligger i framtiden. Sjekk at leiehistorikken ikke har en leieendring som ikke har skjedd.`)
    }
    return problems
}

export function firstPeriodFrom(effectiveDate: string, dueDay: number): string {
    const d = parseDate(effectiveDate)
    return d.getDate() <= dueDay ? toPeriod(d) : toPeriod(new Date(d.getFullYear(), d.getMonth() + 1, 1))
}

export interface LetterData {
    landlordName: string
    landlordAddress: string
    tenantName: string
    tenantAddress: string
    propertyAddress: string
    letterDate: string
    effectiveDate: string
    rent: number
    kpiFromMonth: string
    kpiToMonth: string
    kpiFrom?: number
    kpiTo?: number
    pct?: number
}
export function letterCalc(d: Pick<LetterData, 'rent' | 'kpiFrom' | 'kpiTo' | 'pct'>): KpiCalc | null {
    if (d.kpiFrom && d.kpiTo) return calcKpiRent(d.rent, d.kpiFrom, d.kpiTo)
    return d.pct !== undefined ? calcKpiRentFromPct(d.rent, d.pct) : null
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)
const lines = (s: string) => esc(s).replace(/\n/g, '<br>')
const fmtLongDate = (iso: string) => parseDate(iso).toLocaleDateString('nb-NO', { day: 'numeric', month: 'long', year: 'numeric' })
const krWords = (n: number) => `${n.toLocaleString('nb-NO')} kroner`
const num = (n: number) => n.toLocaleString('nb-NO', { minimumFractionDigits: 1, maximumFractionDigits: 1 })

/** A complete, printable A4 letter (open in a new window and print / save as PDF). */
export function letterHtml(d: LetterData): string {
    const calc = letterCalc(d)!
    const sign = calc.pct >= 0 ? '+' : ''
    const byIndex = !!(d.kpiFrom && d.kpiTo)
    const period = `${esc(fmtPeriod(d.kpiFromMonth))} – ${esc(fmtPeriod(d.kpiToMonth))}`
    return `<!doctype html><html lang="no"><head><meta charset="utf-8">
<title>Varsel om indeksregulering – ${esc(d.tenantName)}</title>
<style>
  @page { size: A4; margin: 22mm 20mm; }
  body { font: 11.5pt/1.55 Georgia, 'Times New Roman', serif; color: #111; max-width: 170mm; margin: 0 auto; padding: 16px; }
  .from { margin-bottom: 18px; }
  .date { margin: 0 0 28px; }
  .to { margin-bottom: 8px; }
  h1 { font-size: 15pt; margin: 28px 0 14px; }
  table { border-collapse: collapse; width: 100%; margin: 14px 0 18px; }
  th { text-align: left; font-weight: normal; color: #555; padding: 6px 0; border-bottom: 2px solid #111; }
  td { padding: 6px 0; border-bottom: 1px solid #ddd; }
  th:last-child, td:last-child { text-align: right; font-variant-numeric: tabular-nums; }
  tr.total td { font-weight: bold; border-bottom: 2px solid #111; }
  .sign { margin-top: 36px; margin-bottom: 36px; }
  .print { position: fixed; bottom: 16px; right: 16px; font: 600 13px system-ui; padding: 8px 14px; border-radius: 8px;
           border: 0; background: #ffd43b; color: #0b2a45; cursor: pointer; }
  @media print { .print { display: none; } body { padding: 0; } }
</style></head><body>
<button class="print" onclick="window.print()">Skriv ut / lagre som PDF</button>
<div class="from"><strong>${esc(d.landlordName)}</strong>${d.landlordAddress ? `<br>${lines(d.landlordAddress)}` : ''}</div>
<p class="date">${esc(fmtLongDate(d.letterDate))}</p>
<div class="to">Til:<br><strong>${esc(d.tenantName)}</strong><br>${lines(d.tenantAddress)}</div>

<h1>Varsel om indeksregulering av husleie</h1>
<p>Det vises til leieavtalen for ${esc(d.propertyAddress)}.</p>
<p>I medhold av husleieloven §&nbsp;4&#8209;2 varsles det om indeksregulering av husleien i samsvar med endringen
i konsumprisindeksen (KPI), publisert av Statistisk sentralbyrå (SSB), siden siste leiefastsetting i ${esc(fmtPeriod(d.kpiFromMonth))}.</p>

<table>
  <thead><tr><th>Beskrivelse</th><th>Beløp</th></tr></thead>
  <tbody>
  <tr><td>Nåværende husleie per måned</td><td>${kr(d.rent)}</td></tr>
  ${byIndex ? `<tr><td>KPI ${esc(fmtPeriod(d.kpiFromMonth))}</td><td>${num(d.kpiFrom!)}</td></tr>
  <tr><td>KPI ${esc(fmtPeriod(d.kpiToMonth))}</td><td>${num(d.kpiTo!)}</td></tr>` : ''}
  <tr><td>KPI-${calc.pct >= 0 ? 'økning' : 'endring'} ${period}</td><td>${sign}${num(calc.pct)} %</td></tr>
  <tr><td>${calc.change >= 0 ? 'Økning' : 'Endring'} per måned</td><td>${kr(Math.abs(calc.change))}</td></tr>
  <tr class="total"><td>Ny husleie per måned</td><td>${kr(calc.newRent)}</td></tr>
  </tbody>
</table>

<p>Den nye husleien gjelder fra og med <strong>${esc(fmtLongDate(d.effectiveDate))}</strong>.</p>
<p>Fra denne datoen skal det betales ${krWords(calc.newRent)} per måned, på samme måte som tidligere.</p>
<p>${byIndex
        ? `Reguleringen er beregnet som nåværende husleie × (KPI ${esc(fmtPeriod(d.kpiToMonth))} / KPI ${esc(fmtPeriod(d.kpiFromMonth))}), med indekstall fra Statistisk sentralbyrå.`
        : `Reguleringen er beregnet på grunnlag av endringen i konsumprisindeksen fra ${period.replace(' – ', ' til ')}, i henhold til Statistisk sentralbyrås husleiekalkulator.`}</p>
<p>Dette varselet gis skriftlig med minst én måneds frist, jf. husleieloven §&nbsp;4&#8209;2.</p>
<p>Ta gjerne kontakt dersom du har spørsmål.</p>

<p class="sign">Med vennlig hilsen</p>
<p><strong>${esc(d.landlordName)}</strong></p>
</body></html>`
}

export function defaultLetterDates(today: Date, kpiEarliestEffective: Date, dueDay: number) {
    const letterDate = toISO(today)
    const minByNotice = addMonths(today, 1)
    const earliest = kpiEarliestEffective > minByNotice ? kpiEarliestEffective : minByNotice
    const lastDay = (y: number, m: number) => new Date(y, m + 1, 0).getDate()
    let due = new Date(earliest.getFullYear(), earliest.getMonth(), Math.min(dueDay, lastDay(earliest.getFullYear(), earliest.getMonth())))
    if (due < earliest) {
        const y = earliest.getFullYear()
        const m = earliest.getMonth() + 1
        due = new Date(y, m, Math.min(dueDay, lastDay(y, m)))
    }
    const lastMonth = new Date(today.getFullYear(), today.getMonth() - 1, 1)
    return { letterDate, effectiveDate: toISO(due), kpiToMonth: toPeriod(lastMonth) }
}