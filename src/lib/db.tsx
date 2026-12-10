import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { addDoc, arrayRemove, arrayUnion, collection, deleteDoc, doc, onSnapshot, setDoc, updateDoc, writeBatch } from 'firebase/firestore'
import { deleteObject, getDownloadURL, ref as storageRef, uploadBytes } from 'firebase/storage'
import { db, storage } from './firebase'
import { useAuth } from '../auth/AuthProvider'
import type { Expense, Lease, LeaseDocument, Payment, Property , RecurringExpense} from './types'
import { dueOccurrences, recurringExpenseId } from './recurring'
import { toISO } from './rent'


type Coll = 'properties' | 'leases' | 'payments' | 'expenses' | 'recurringExpense'
type WithoutId<T> = Omit<T, 'id'>

const col = (uid: string, name: Coll) => collection(db, 'users', uid, name)
const ref = (uid: string, name: Coll, id: string) => doc(db, 'users', uid, name, id)


interface Data {
    properties: Property[]
    leases: Lease[]
    payments: Payment[]
    expenses: Expense[]
    recurringExpense: RecurringExpense[]
    loading: boolean
}

const empty: Data = { properties: [], leases: [], payments: [], expenses: [], recurringExpense: [] ,loading: true }
const DataContext = createContext<Data>(empty)

export function DataProvider({ children }: { children: ReactNode }) {
    const { user } = useAuth()
    const [data, setData] = useState<Data>(empty)

    useEffect(() => {
        if (!user) return
        setData(empty)
        const names: Coll[] = ['properties', 'leases', 'payments', 'expenses', 'recurringExpense']
        const ready = new Set<Coll>()
        const unsubs = new Map<Coll, () => void>()
        const timers: number[] = []

        const listen = (name: Coll, attempt = 0) => {
            unsubs.get(name)?.()
            const unsub = onSnapshot(
                col(user.uid, name),
                (snap) => {
                    ready.add(name)
                    setData((prev) => ({
                        ...prev,
                        [name]: snap.docs.map((d) => ({ id: d.id, ...d.data() })),
                        loading: ready.size < names.length,
                    }))
                },
                () => {
                    if (attempt >= 1) {
                        ready.add(name)
                        setData((prev) => ({ ...prev, loading: ready.size < names.length }))
                    }
                    timers.push(window.setTimeout(() => listen(name, attempt + 1), Math.min(1000 * 2 ** attempt, 15000)))
                },
            )
            unsubs.set(name, unsub)
        }

        names.forEach((n) => listen(n))
        return () => {
            timers.forEach(clearTimeout)
            unsubs.forEach((u) => u())
        }
    }, [user])
    useRecurringSync(user?.uid, data)

    return <DataContext.Provider value={data}>{children}</DataContext.Provider>
}

const useData = () => useContext(DataContext)
export const useProperties = () => { const d = useData(); return { data: d.properties, loading: d.loading } }
export const useLeases = () => { const d = useData(); return { data: d.leases, loading: d.loading } }
export const usePayments = () => { const d = useData(); return { data: d.payments, loading: d.loading } }
export const useExpenses = () => { const d = useData(); return { data: d.expenses, loading: d.loading } }
export const useRecurringExpenses = () => { const d = useData(); return { data: d.recurringExpense, loading: d.loading } }

function useRecurringSync(uid: string | undefined, data: Data) {
    const [tick, setTick] = useState(0)

    useEffect(() => {
        const onVisible = () => document.visibilityState === 'visible' && setTick((t) => t + 1)
        document.addEventListener('visibilitychange', onVisible)
        return () => document.removeEventListener('visibilitychange', onVisible)
    }, [])
    useEffect(() => {
        if (!uid || data.loading) return
        const today = toISO(new Date())
        const propertyIds = new Set(data.properties.map((p) => p.id))
        const batch = writeBatch(db)
        let writes = 0
        for (const rule of data.recurringExpense) {
            if (!propertyIds.has(rule.propertyId)) continue
            const due = dueOccurrences(rule, today)
            if (!due.length) continue
            for (const { period, date } of due) {
                const expense: WithoutId<Expense> = {
                    propertyId: rule.propertyId,
                    date,
                    category: rule.category,
                    amount: rule.amount,
                    note: rule.note,
                    recurringId: rule.id,
                }
                batch.set(ref(uid, 'expenses', recurringExpenseId(rule.id, period)), expense)
            }
            batch.update(ref(uid, 'recurringExpense', rule.id), { lastGenerated: due[due.length - 1].period })
            writes += due.length + 1
            if (writes > 400) break
        }
        if (writes) report(batch.commit())
    }, [uid, data.loading, data.recurringExpense, data.properties, tick])
}

const report = (p: Promise<unknown>) => {
    p.catch((err) => alert(`Kunne ikke lagre: ${err instanceof Error ? err.message : err}`))
}

export function useDb() {
    const { user } = useAuth()
    const uid = user!.uid

    return {
        addProperty: (p: WithoutId<Property>) => report(addDoc(col(uid, 'properties'), p)),
        updateProperty: (id: string, p: Partial<Property>) => report(updateDoc(ref(uid, 'properties', id), p)),
        deleteProperty: (id: string, related: { leases: string[]; payments: string[]; expenses: string[]; recurring: string[]; files: string[] }) => {
            related.files.forEach((path) => deleteObject(storageRef(storage, path)).catch(() => {}))
            const batch = writeBatch(db)
            related.payments.forEach((d) => batch.delete(ref(uid, 'payments', d)))
            related.expenses.forEach((d) => batch.delete(ref(uid, 'expenses', d)))
            related.recurring.forEach((d) => batch.delete(ref(uid, 'recurringExpense', d)))
            batch.delete(ref(uid, 'properties', id))
            report(batch.commit())
        },
        addLeaseDocument: async (leaseId: string, file: File) => {
            const safe = file.name.replace(/[^\w.\-]+/g, '_').slice(-80)
            const path = `users/${uid}/leases/${leaseId}/${Date.now()}_${safe}`
            await uploadBytes(storageRef(storage, path), file, { contentType: file.type })
            const entry: LeaseDocument = {
                path,
                name: file.name.slice(0, 200),
                size: file.size,
                contentType: file.type || 'application/octet-stream',
                uploadedAt: new Date().toISOString().slice(0, 10),
            }
            await updateDoc(ref(uid, 'leases', leaseId), { documents: arrayUnion(entry) })
        },
        removeLeaseDocument: async (lease: Lease, d: LeaseDocument) => {
            await deleteObject(storageRef(storage, d.path)).catch(() => {})
            await updateDoc(ref(uid, 'leases', lease.id), { documents: arrayRemove(d) })
        },
        openDocument: async (d: LeaseDocument) => {
            const tab = window.open('', '_blank')
            if (tab) tab.opener = null
            const url = await getDownloadURL(storageRef(storage, d.path))
            if (tab) tab.location.href = url
            else window.location.href = url
        },

        addLease: (l: WithoutId<Lease>) => { const newRef = doc(col(uid, 'leases'))
            report(setDoc(newRef, l))
            return newRef.id
        },
        updateLease: (id: string, l: Partial<Lease>) => report(updateDoc(ref(uid, 'leases', id), l)),
        markPaid: (p: WithoutId<Payment>) => report(setDoc(ref(uid, 'payments', `${p.leaseId}_${p.period}`), p)),
        undoPayment: (id: string) => report(deleteDoc(ref(uid, 'payments', id))),
        addExpense: (e: WithoutId<Expense>) => report(addDoc(col(uid, 'expenses'), e)),
        deleteExpense: (id: string) => report(deleteDoc(ref(uid, 'expenses', id))),
        addRecurring: (r: WithoutId<RecurringExpense>) => report(addDoc(col(uid, 'recurringExpense'), r)),
        updateRecurring: (id: string, r: Partial<RecurringExpense>) => report(updateDoc(ref(uid, 'recurringExpense', id), r)),
        deleteRecurring: (id: string) => report(deleteDoc(ref(uid, 'recurringExpense', id))),
    }
}