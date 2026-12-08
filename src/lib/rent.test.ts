import { describe, expect, it } from 'vitest'
import { leaseMilestones, leasePeriods, paymentStatus, periodRows, rentFor, toISO, outstanding, yearlySummary } from './rent'
import type { Lease, Payment } from './types'

const lease: Lease = {
    id: 'l1',
    propertyId: 'p1',
    tenantName: 'Test',
    tenantPhone: '',
    tenantEmail: '',
    startDate: '2024-03-15',
    endDate: null,
    rent: 14000,
    rentChanges: [{ from: '2025-04', rent: 14500, type: 'kpi' }],
    deposit: 42000,
    dueDay: 1,
    active: true,
    notes: '',
}

const pay = (period: string, amountPaid: number): Payment => ({
    id: `l1_${period}`, leaseId: 'l1', propertyId: 'p1', period, amountDue: 14500, amountPaid, paidDate: `${period}-01`,
})

describe('rent', () => {
    it('uses the latest rent change in effect', () => {
        expect(rentFor(lease, '2025-03')).toBe(14000)
        expect(rentFor(lease, '2025-04')).toBe(14500)
        expect(rentFor(lease, '2026-12')).toBe(14500)
    })

    it('lists periods from start month to today', () => {
        const periods = leasePeriods(lease, new Date(2024, 5, 10))
        expect(periods).toEqual(['2024-03', '2024-04', '2024-05', '2024-06'])
    })

    it('stops at lease end date', () => {
        const ended = { ...lease, endDate: '2024-04-30' }
        expect(leasePeriods(ended, new Date(2025, 0, 1))).toEqual(['2024-03', '2024-04'])
    })

    it('computes status', () => {
        const today = new Date(2026, 11, 5)
        expect(paymentStatus(lease, '2026-12', pay('2026-12', 14500), today)).toBe('paid')
        expect(paymentStatus(lease, '2026-12', pay('2026-12', 5000), today)).toBe('partial')
        expect(paymentStatus(lease, '2026-12', undefined, today)).toBe('overdue')
        expect(paymentStatus({ ...lease, dueDay: 20 }, '2026-12', undefined, today)).toBe('due')
    })

    it('sums outstanding rent', () => {
        const today = new Date(2024, 4, 20)
        const rows = periodRows(lease, [pay('2024-03', 14000), pay('2024-04', 4000)], today)
        expect(outstanding(rows)).toBe(10000 + 14000)
    })
})

describe('husleieloven milestones', () => {
    it('KPI is one year after last adjustment', () => {
        const ms = leaseMilestones(lease, new Date(2025, 9, 1))
        expect(toISO(ms.kpiEarliestEffective)).toBe('2026-04-01')
    })

    it('KPI respects 1 month notice when overdue', () => {
        const ms = leaseMilestones(lease, new Date(2026, 11, 5))
        expect(toISO(ms.kpiEarliestEffective)).toBe('2027-01-05')
    })

    it('market rent notice from 2.5 years after start', () => {
        const ms = leaseMilestones(lease, new Date(2025, 0, 1))
        expect(toISO(ms.marketNoticeFrom)).toBe('2026-09-15')
        expect(toISO(ms.marketEarliestEffective)).toBe('2027-03-15')
    })

    it('market change resets the 2-year window', () => {
        const l = { ...lease, rentChanges: [{ from: '2026-10', rent: 15500, type: 'market' as const }] }
        const ms = leaseMilestones(l, new Date(2026, 11, 5))
        expect(toISO(ms.marketNoticeFrom)).toBe('2028-10-01')
    })
})

describe('yearlySummary', () => {
    it('groups income and expenses by year', () => {
        const s = yearlySummary(
            [pay('2025-12', 14500), pay('2026-01', 14500)],
            [{ id: 'e', propertyId: 'p1', date: '2026-02-01', category: 'vedlikehold', amount: 3000, note: '' }],
        )
        expect(s).toEqual([
            { year: 2026, income: 14500, expenses: 3000, net: 11500 },
            { year: 2025, income: 14500, expenses: 0, net: 14500 },
        ])
    })
})