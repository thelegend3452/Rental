import type { Lease, Payment, Property } from './types.js'
import {
    addMonths,
    daysBetween,
    dueDate,
    fmtDate,
    fmtPeriod,
    kr,
    leaseMilestones,
    periodRows,
    rentFor,
    toISO,
    toPeriod,
} from './rent.js'

export interface NotificationSettings {
    enabled: boolean
    email: string
    dueDays: number
    due: boolean
    overdue: boolean
    leaseEnd: boolean
    adjustments: boolean
}

export const DEFAULT_SETTINGS: NotificationSettings = {
    enabled: false,
    email: '',
    dueDays: 3,
    due: true,
    overdue: true,
    leaseEnd: true,
    adjustments: true,
}

export interface Notice {
    key: string
    kind: 'due' | 'overdue' | 'leaseEnd' | 'kpi' | 'market'
    propertyId: string
    title: string
    body: string
}

function isoWeek(d: Date): string {
    const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()))
    const day = t.getUTCDay() || 7
    t.setUTCDate(t.getUTCDate() + 4 - day)
    const yearStart = new Date(Date.UTC(t.getUTCFullYear(), 0, 1))
    const week = Math.ceil(((t.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7)
    return `${t.getUTCFullYear()}-W${String(week).padStart(2, '0')}`
}

export function noticesFor(
    settings: NotificationSettings,
    properties: Property[],
    leases: Lease[],
    payments: Payment[],
    today: Date,
): Notice[] {
    const out: Notice[] = []
    const todayISO = toISO(today)
    const name = (id: string) => properties.find((p) => p.id === id)?.name ?? 'Bolig'

    for (const lease of leases.filter((l) => l.active)) {
        const where = `${name(lease.propertyId)} (${lease.tenantName})`
        const rows = periodRows(lease, payments, today)

        if (settings.due) {
            const period = toPeriod(today)
            const row = rows.find((r) => r.period === period)
            const days = daysBetween(today, dueDate(period, lease.dueDay))
            if (row && row.status !== 'paid' && days >= 0 && days <= settings.dueDays) {
                out.push({
                    key: `due_${lease.id}_${period}`,
                    kind: 'due',
                    propertyId: lease.propertyId,
                    title: `Husleie forfaller ${days === 0 ? 'i dag' : `om ${days} ${days === 1 ? 'dag' : 'dager'}`}`,
                    body: `${where}: ${kr(rentFor(lease, period))} for ${fmtPeriod(period)}, forfall ${fmtDate(dueDate(period, lease.dueDay))}.`,
                })
            }
        }

        if (settings.overdue) {
            const late = rows.filter((r) => r.status === 'overdue' || r.status === 'partial')
            if (late.length) {
                const sum = late.reduce((s, r) => s + (r.due - r.paid), 0)
                const months = late.map((r) => fmtPeriod(r.period)).reverse()
                out.push({
                    key: `overdue_${lease.id}_${isoWeek(today)}`,
                    kind: 'overdue',
                    propertyId: lease.propertyId,
                    title: `Ubetalt husleie: ${kr(sum)}`,
                    body: `${where}: ${late.length === 1 ? months[0] : `${late.length} måneder (${months.slice(0, 3).join(', ')}${months.length > 3 ? ' …' : ''})`}.`,
                })
            }
        }

        const ms = leaseMilestones(lease, today)

        if (settings.leaseEnd && ms.endsInDays !== null && ms.endsInDays >= 0) {
            const step = ms.endsInDays <= 30 ? 30 : ms.endsInDays <= 90 ? 90 : null
            if (step) {
                out.push({
                    key: `end_${lease.id}_${step}`,
                    kind: 'leaseEnd',
                    propertyId: lease.propertyId,
                    title: `Leieforholdet utløper om ${ms.endsInDays} dager`,
                    body: `${where}: avtalen utløper ${fmtDate(lease.endDate!)}. Avklar forlengelse eller utflytting.`,
                })
            }
        }

        if (settings.adjustments) {
            const kpiNoticeFrom = addMonths(ms.lastAdjustment, 11)
            if (todayISO >= toISO(kpiNoticeFrom) && daysBetween(kpiNoticeFrom, today) <= 14) {
                out.push({
                    key: `kpi_${lease.id}_${toISO(kpiNoticeFrom)}`,
                    kind: 'kpi',
                    propertyId: lease.propertyId,
                    title: 'Du kan varsle KPI-justering',
                    body: `${where}: send skriftlig varsel nå, så kan ny leie gjelde fra ${fmtDate(addMonths(ms.lastAdjustment, 12))}.`,
                })
            }

            if (todayISO >= toISO(ms.marketNoticeFrom) && daysBetween(ms.marketNoticeFrom, today) <= 14) {
                out.push({
                    key: `market_${lease.id}_${toISO(ms.marketNoticeFrom)}`,
                    kind: 'market',
                    propertyId: lease.propertyId,
                    title: 'Du kan varsle justering til markedsleie',
                    body: `${where}: leieforholdet har vart 2,5 år. Med varsel nå kan ny leie gjelde fra ${fmtDate(ms.marketEarliestEffective)}.`,
                })
            }
        }
    }

    return out
}