import type { Expense, Lease, Payment } from './types.js'


export const parseDate = (iso: string): Date => {
    const [y, m, d] = iso.split('-').map(Number)
    return new Date(y, m - 1, d)
}

export const toISO = (d: Date): string =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

export const toPeriod = (d: Date): string =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`

export const addMonths = (d: Date, n: number): Date => {
    const target = new Date(d.getFullYear(), d.getMonth() + n, 1)
    const lastDay = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate()
    target.setDate(Math.min(d.getDate(), lastDay))
    return target
}

export const monthsBetween = (from: Date, to: Date): number => {
    let months = (to.getFullYear() - from.getFullYear()) * 12 + (to.getMonth() - from.getMonth())
    if (to.getDate() < from.getDate()) months--
    return Math.max(0, months)
}

export const daysBetween = (from: Date, to: Date): number =>
    Math.round((to.getTime() - from.getTime()) / 86_400_000)

export function rentFor(lease: Lease, period: string): number {
    const applicable = [...(lease.rentChanges ?? [])]
        .filter((c) => c.from <= period)
        .sort((a, b) => a.from.localeCompare(b.from))
    return applicable.length ? applicable[applicable.length - 1].rent : lease.rent
}

export const currentRent = (lease: Lease, today = new Date()) => rentFor(lease, toPeriod(today))

export function leasePeriods(lease: Lease, until = new Date()): string[] {
    const start = parseDate(lease.startDate)
    const endLimit = lease.endDate ? parseDate(lease.endDate) : until
    const end = endLimit < until ? endLimit : until
    const out: string[] = []
    const cursor = new Date(start.getFullYear(), start.getMonth(), 1)
    while (cursor <= end) {
        out.push(toPeriod(cursor))
        cursor.setMonth(cursor.getMonth() + 1)
    }
    return out
}

export function dueDate(period: string, dueDay: number): Date {
    const [y, m] = period.split('-').map(Number)
    const lastDay = new Date(y, m, 0).getDate()
    return new Date(y, m - 1, Math.min(dueDay, lastDay))
}

export type PayStatus = 'paid' | 'partial' | 'due' | 'overdue'

export function paymentStatus(
    lease: Lease,
    period: string,
    payment: Payment | undefined,
    today = new Date(),
): PayStatus {
    const due = rentFor(lease, period)
    if (payment && payment.amountPaid >= due) return 'paid'
    if (payment && payment.amountPaid > 0) return 'partial'
    const deadline = dueDate(period, lease.dueDay)
    return toISO(today) > toISO(deadline) ? 'overdue' : 'due'
}

export interface PeriodRow {
    period: string
    due: number
    paid: number
    status: PayStatus
    payment?: Payment
}

export function periodRows(lease: Lease, payments: Payment[], today = new Date()): PeriodRow[] {
    const byPeriod = new Map(payments.filter((p) => p.leaseId === lease.id).map((p) => [p.period, p]))
    return leasePeriods(lease, today)
        .map((period) => {
            const payment = byPeriod.get(period)
            return {
                period,
                due: rentFor(lease, period),
                paid: payment?.amountPaid ?? 0,
                status: paymentStatus(lease, period, payment, today),
                payment,
            }
        })
        .reverse()
}

export const outstanding = (rows: PeriodRow[]) =>
    rows.filter((r) => r.status === 'overdue' || r.status === 'partial').reduce((s, r) => s + (r.due - r.paid), 0)

export interface LeaseMilestones {
    monthsElapsed: number
    lastAdjustment: Date
    kpiEarliestEffective: Date
    marketNoticeFrom: Date
    marketEarliestEffective: Date
    endsInDays: number | null
}

export function leaseMilestones(lease: Lease, today = new Date()): LeaseMilestones {
    const start = parseDate(lease.startDate)
    const changes = [...(lease.rentChanges ?? [])].sort((a, b) => a.from.localeCompare(b.from))
    const last = changes.at(-1)
    const lastAdjustment = last ? parseDate(`${last.from}-01`) : start

    const kpiByYear = addMonths(lastAdjustment, 12)
    const kpiByNotice = addMonths(today, 1)
    const kpiEarliestEffective = kpiByYear > kpiByNotice ? kpiByYear : kpiByNotice

    const lastNonKpi = [...changes].reverse().find((c) => c.type !== 'kpi')
    const marketBase = addMonths(start, 30)
    const twoYearsAfterNonKpi = lastNonKpi ? addMonths(parseDate(`${lastNonKpi.from}-01`), 24) : marketBase
    const marketNoticeFrom = marketBase > twoYearsAfterNonKpi ? marketBase : twoYearsAfterNonKpi
    const noticeDate = marketNoticeFrom > today ? marketNoticeFrom : today
    const marketEarliestEffective = addMonths(noticeDate, 6)

    return {
        monthsElapsed: monthsBetween(start, today),
        lastAdjustment,
        kpiEarliestEffective,
        marketNoticeFrom,
        marketEarliestEffective,
        endsInDays: lease.endDate ? daysBetween(today, parseDate(lease.endDate)) : null,
    }
}
export interface YearSummary {
    year: number
    income: number
    expenses: number
    net: number
}

export function yearlySummary(payments: Payment[], expenses: Expense[]): YearSummary[] {
    const map = new Map<number, YearSummary>()
    const get = (year: number) => {
        if (!map.has(year)) map.set(year, { year, income: 0, expenses: 0, net: 0 })
        return map.get(year)!
    }
    for (const p of payments) get(Number(p.period.slice(0, 4))).income += p.amountPaid
    for (const e of expenses) get(Number(e.date.slice(0, 4))).expenses += e.amount
    return [...map.values()]
        .map((s) => ({ ...s, net: s.income - s.expenses }))
        .sort((a, b) => b.year - a.year)
}


const nok = new Intl.NumberFormat('nb-NO', { style: 'currency', currency: 'NOK', maximumFractionDigits: 0 })
export const kr = (n: number) => nok.format(n)

export const fmtDate = (d: Date | string) =>
    (typeof d === 'string' ? parseDate(d) : d).toLocaleDateString('nb-NO', { day: 'numeric', month: 'short', year: 'numeric' })

export const fmtPeriod = (period: string) => {
    const [y, m] = period.split('-').map(Number)
    return new Date(y, m - 1, 1).toLocaleDateString('nb-NO', { month: 'long', year: 'numeric' })
}

export const fmtDuration = (months: number) => {
    const y = Math.floor(months / 12)
    const m = months % 12
    return [y && `${y} år`, m && `${m} mnd`].filter(Boolean).join(' ') || '0 mnd'
}