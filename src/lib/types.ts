export interface Property {
    id: string
    name: string
    address: string
    commonCosts: number
    createdAt: string
}

export interface RentChange {
    from: string
    rent: number
    type: 'kpi' | 'market' | 'other'
}

export interface Lease {
    id: string
    propertyId: string
    tenantName: string
    tenantPhone: string
    tenantEmail: string
    startDate: string
    endDate: string | null
    rent: number
    rentChanges: RentChange[]
    deposit: number
    dueDay: number
    active: boolean
    notes: string
    documents?: LeaseDocument[]
}

export interface Payment {
    id: string
    leaseId: string
    propertyId: string
    period: string
    amountDue: number
    amountPaid: number
    paidDate: string
    installments?: {amount: number; date: string}[]

}

export type ExpenseCategory =
    | 'felleskostnader'
    | 'vedlikehold'
    | 'forsikring'
    | 'kommunale avgifter'
    | 'strøm'
    | 'annet'

export const EXPENSE_CATEGORIES: ExpenseCategory[] = [
    'felleskostnader',
    'vedlikehold',
    'forsikring',
    'kommunale avgifter',
    'strøm',
    'annet',
]

export interface Expense {
    id: string
    propertyId: string
    date: string
    category: ExpenseCategory
    amount: number
    note: string
    recurringId?: string
}

export interface LeaseDocument {
    path: string
    name: string
    size: number
    contentType: string
    uploadedAt: string
}

export type RecurringInterval = 'monthly' | 'quarterly' | 'yearly'
export interface RecurringExpense {
    id: string
    propertyId: string
    category: ExpenseCategory
    amount: number
    note: string
    interval: RecurringInterval
    dayOfMonth: number
    startMonth: string
    endMonth: string | null
    lastGenerated: string | null
    active: boolean
}