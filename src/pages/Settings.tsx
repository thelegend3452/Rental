import { useState, type FormEvent } from 'react'
import {
    EmailAuthProvider,
    deleteUser,
    reauthenticateWithCredential,
    reauthenticateWithPopup,
    signOut,
    updatePassword,
} from 'firebase/auth'
import { collection, doc, getDocs, writeBatch } from 'firebase/firestore'
import { auth, db, googleProvider, storage } from '../lib/firebase'
import { useAuth } from '../auth/AuthProvider'
import { useExpenses, useLeases, usePayments, useProperties } from '../lib/db'
import { Button, Card, Field } from '../components/ui'
import {deleteObject, ref as storageRef} from "firebase/storage";
import { toISO } from '../lib/rent'
import NotificationSettings from '../components/NotificationSettings'
import {Title} from "../lib/Title.ts";

export default function Settings() {
    Title('Innstillinger')
    const { user } = useAuth()
    const { data: properties } = useProperties()
    const { data: leases } = useLeases()
    const { data: payments } = usePayments()
    const { data: expenses } = useExpenses()

    const providers = user?.providerData.map((p) => p.providerId) ?? []
    const hasPassword = providers.includes('password')
    const created = user?.metadata.creationTime ? new Date(user.metadata.creationTime).toLocaleDateString('nb-NO') : '–'

    const exportData = () => {
        const blob = new Blob([JSON.stringify({ exportedAt: new Date().toISOString(), properties, leases, payments, expenses }, null, 2)], {
            type: 'application/json',
        })
        const url = URL.createObjectURL(blob)
        const a = Object.assign(document.createElement('a'), { href: url, download: `utleie-${toISO(new Date())}.json` })
        a.click()
        URL.revokeObjectURL(url)
    }

    return (
        <div className="space-y-6">
            <h1 className="text-2xl font-semibold">Innstillinger</h1>

            <Card>
                <h2 className="mb-3 font-semibold">Konto</h2>
                <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
                    <dt className="text-muted">E-post</dt>
                    <dd>{user?.email}</dd>
                    <dt className="text-muted">Innlogging</dt>
                    <dd>{providers.map((p) => (p === 'password' ? 'E-post og passord' : p === 'google.com' ? 'Google' : p)).join(', ')}</dd>
                    <dt className="text-muted">Opprettet</dt>
                    <dd>{created}</dd>
                </dl>
            </Card>
            <NotificationSettings />
            {hasPassword && <ChangePassword />}

            <Card>
                <h2 className="mb-1 font-semibold">Eksporter data</h2>
                <p className="mb-3 text-sm text-muted">
                    Last ned alle boliger, leieforhold, betalinger og utgifter som én JSON-fil.
                </p>
                <Button className="cursor-pointer" variant="ghost" onClick={exportData}>Last ned (.json)</Button>
            </Card>

            <Card>
                <h2 className="mb-3 font-semibold">Logg ut</h2>
                <Button variant="danger" className="-ml-3 cursor-pointer" onClick={() => signOut(auth)}>Logg ut av denne enheten</Button>
            </Card>

            <DeleteAccount
                hasPassword={hasPassword}
                files={leases.flatMap((l) => (l.documents ?? []).map((d) => d.path))}
                docs={{
                    properties: properties.map((d) => d.id),
                    leases: leases.map((d) => d.id),
                    payments: payments.map((d) => d.id),
                    expenses: expenses.map((d) => d.id),
                }}
            />
        </div>
    )
}

function ChangePassword() {
    const [current, setCurrent] = useState('')
    const [next, setNext] = useState('')
    const [repeat, setRepeat] = useState('')
    const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
    const [busy, setBusy] = useState(false)

    const submit = async (e: FormEvent) => {
        e.preventDefault()
        setMsg(null)
        if (next.length < 6) return setMsg({ ok: false, text: 'Nytt passord må ha minst 6 tegn.' })
        if (next !== repeat) return setMsg({ ok: false, text: 'Passordene er ikke like.' })
        const user = auth.currentUser
        if (!user?.email) return
        setBusy(true)
        try {
            await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, current))
            await updatePassword(user, next)
            setCurrent('')
            setNext('')
            setRepeat('')
            setMsg({ ok: true, text: 'Passordet er endret.' })
        } catch (err) {
            const code = (err as { code?: string }).code ?? ''
            setMsg({ ok: false, text: code.includes('invalid-credential') || code.includes('wrong-password') ? 'Nåværende passord er feil.' : 'Kunne ikke endre passord. Prøv igjen.' })
        } finally {
            setBusy(false)
        }
    }

    return (
        <Card>
            <h2 className="mb-3 font-semibold">Endre passord</h2>
            <form onSubmit={submit} className="max-w-sm space-y-3">
                <Field label="Nåværende passord" type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} required />
                <Field label="Nytt passord" type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} required />
                <Field label="Gjenta nytt passord" type="password" autoComplete="new-password" value={repeat} onChange={(e) => setRepeat(e.target.value)} required />
                {msg && <p className={`text-sm ${msg.ok ? 'text-emerald-700' : 'text-red-600'}`}>{msg.text}</p>}
                <Button className="cursor-pointer" disabled={busy}>{busy ? 'Lagrer…' : 'Endre passord'}</Button>
            </form>
        </Card>
    )
}

type DocIds = Record<'properties' | 'leases' | 'payments' | 'expenses', string[]>

function DeleteAccount({ hasPassword, docs, files }: { hasPassword: boolean; docs: DocIds; files: string[] }) {
    const [open, setOpen] = useState(false)
    const [confirmText, setConfirmText] = useState('')
    const [password, setPassword] = useState('')
    const [error, setError] = useState('')
    const [busy, setBusy] = useState(false)
    const total = Object.values(docs).reduce((s, ids) => s + ids.length, 0)

    const submit = async (e: FormEvent) => {
        e.preventDefault()
        const user = auth.currentUser
        if (!user || confirmText !== 'SLETT') return
        setBusy(true)
        setError('')
        try {
            if (hasPassword && user.email) {
                await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, password))
            } else {
                await reauthenticateWithPopup(user, googleProvider)
            }
            await Promise.all(files.map((path) => deleteObject(storageRef(storage, path)).catch(() => {})))

            const log = await getDocs(collection(db, 'users', user.uid, 'notificationLog'))
            const all = [
                ...Object.entries(docs).flatMap(([coll, ids]) => ids.map((id) => doc(db, 'users', user.uid, coll, id))),
                ...log.docs.map((d) => d.ref),
                doc(db, 'users', user.uid, 'settings', 'notifications'),
            ]
            for (let i = 0; i < all.length; i += 500) {
                const batch = writeBatch(db)
                all.slice(i, i + 500).forEach((ref) => batch.delete(ref))
                await batch.commit()
            }

            await deleteUser(user)
        } catch (err) {
            const code = (err as { code?: string }).code ?? ''
            setError(
                code.includes('invalid-credential') || code.includes('wrong-password') ? 'Feil passord.'
                    : code.includes('popup-closed') ? 'Bekreftelsen ble avbrutt.'
                        : code.includes('user-mismatch') ? 'Logg inn med samme Google-konto som du bruker her.'
                            : 'Kunne ikke slette kontoen. Prøv igjen.',
            )
            setBusy(false)
        }
    }

    return (
        <Card className="border-red-300 bg-red-50/60">
            <h2 className="mb-1 font-semibold text-red-700">Slett konto</h2>
            <p className="mb-3 text-sm text-muted">
                Sletter kontoen din og alle data permanent ({total} {total === 1 ? 'oppføring' : 'oppføringer'}: boliger, leieforhold,
                betalinger og utgifter). Dette kan ikke angres. Last gjerne ned dataene først.
            </p>
            {!open ? (
                <Button variant="danger" className="-ml-3 cursor-pointer" onClick={() => setOpen(true)}>Slett kontoen min</Button>
            ) : (
                <form onSubmit={submit} className="max-w-sm space-y-3">
                    <Field label='Skriv "SLETT" for å bekrefte' value={confirmText} onChange={(e) => setConfirmText(e.target.value)} autoComplete="off" required />
                    {hasPassword ? (
                        <Field label="Passord" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
                    ) : (
                        <p className="text-sm text-muted">Du blir bedt om å logge inn med Google én gang til for å bekrefte.</p>
                    )}
                    {error && <p className="text-sm text-red-600">{error}</p>}
                    <div className="flex gap-2">
                        <Button type="button" variant="ghost" onClick={() => { setOpen(false); setConfirmText(''); setPassword(''); setError('') }}>
                            Avbryt
                        </Button>
                        <button
                            disabled={busy || confirmText !== 'SLETT'}
                            className="rounded-lg cursor-pointer bg-red-600 px-3 py-2 text-sm font-medium text-white transition hover:bg-red-700 disabled:opacity-40"
                        >
                            {busy ? 'Sletter…' : 'Slett konto permanent'}
                        </button>
                    </div>
                </form>
            )}
        </Card>
    )
}