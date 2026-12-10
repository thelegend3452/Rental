import type { RecurringExpense, RecurringInterval } from './types'

export const INTERVAL_MONTHS: Record<RecurringInterval, number> = { monthly: 1, quarterly: 3, yearly: 12 }
export const INTERVAL_LABEL: Record<RecurringInterval, string> = { monthly: 'hver måned', quarterly: 'hvert kvartal', yearly: 'hvert år' }
const MAX_PER_RUN = 120
const shift = (period: string, months: number) => {
    const [y, m] = period.split('-').map(Number)
    const d = new Date(y, m - 1 + months, 1)
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

export const recurringExpenseId = (ruleId: string, period: string) => `r_${ruleId}_${period}`
export function dueOccurrences(rule: Pick<RecurringExpense, 'interval' | 'dayOfMonth' | 'startMonth' | 'endMonth' | 'lastGenerated' | 'active'>, today: string) {
    if (!rule.active) return []
    const step = INTERVAL_MONTHS[rule.interval]
    const day = String(Math.min(Math.max(rule.dayOfMonth, 1), 28)).padStart(2, '0')
    const out: { period: string; date: string }[] = []
    for (let period = rule.startMonth; out.length < MAX_PER_RUN; period = shift(period, step)) {
        if (rule.endMonth && period > rule.endMonth) break
        const date = `${period}-${day}`
        if (date > today) break
        if (!rule.lastGenerated || period > rule.lastGenerated) out.push({ period, date })
    }
    return out
}
export const backfillCount = (rule: Parameters<typeof dueOccurrences>[0], today: string) => dueOccurrences(rule, today).length
export const yearlyAmount = (rule: Pick<RecurringExpense, 'amount' | 'interval'>) => (rule.amount * 12) / INTERVAL_MONTHS[rule.interval]
export function nextDate(rule: Pick<RecurringExpense, 'interval' | 'dayOfMonth' | 'startMonth' | 'endMonth' | 'lastGenerated' | 'active'>): string | null {
    if (!rule.active) return null
    const step = INTERVAL_MONTHS[rule.interval]
    let period = rule.startMonth
    while (rule.lastGenerated && period <= rule.lastGenerated) period = shift(period, step)
    if (rule.endMonth && period > rule.endMonth) return null
    return `${period}-${String(rule.dayOfMonth).padStart(2, '0')}`
}