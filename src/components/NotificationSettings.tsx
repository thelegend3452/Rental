import { useEffect, useState } from 'react'
import { doc, getDoc, setDoc } from 'firebase/firestore'
import { httpsCallable } from 'firebase/functions'
import { db, functions } from '../lib/firebase'
import { useAuth } from '../auth/AuthProvider'
import { Button, Card, Field, Select } from './ui'

interface Settings {
    enabled: boolean
    email: string
    dueDays: number
    due: boolean
    overdue: boolean
    leaseEnd: boolean
    adjustments: boolean
}

const DEFAULTS: Settings = { enabled: false, email: '', dueDays: 3, due: true, overdue: true, leaseEnd: true, adjustments: true }

function Toggle({ checked, onChange, label, hint }: { checked: boolean; onChange: (v: boolean) => void; label: string; hint?: string }) {
    return (
        <label className="flex cursor-pointer items-start gap-3">
            <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="mt-0.5 h-4 w-4 accent-brand" />
            <span>
        <span className="block text-sm">{label}</span>
                {hint && <span className="block text-xs text-faint">{hint}</span>}
      </span>
        </label>
    )
}

export default function NotificationSettings() {
    const { user } = useAuth()
    const ref = doc(db, 'users', user!.uid, 'settings', 'notifications')
    const [s, setS] = useState<Settings | null>(null)
    const [saved, setSaved] = useState(false)
    const [testMsg, setTestMsg] = useState<{ ok: boolean; text: string } | null>(null)
    const [testing, setTesting] = useState(false)

    useEffect(() => {
        getDoc(ref)
            .then((snap) => setS({ ...DEFAULTS, ...(snap.data() as Partial<Settings> | undefined) }))
            .catch(() => setS(DEFAULTS))
    }, [user?.uid])

    if (!s) return null

    const update = (patch: Partial<Settings>) => {
        const next = { ...s, ...patch }
        setS(next)
        setSaved(false)
        setDoc(ref, next)
            .then(() => setSaved(true))
            .catch((err) => alert(`Kunne ikke lagre: ${err.message}`))
    }

    const sendTest = async () => {
        setTesting(true)
        setTestMsg(null)
        try {
            const res = await httpsCallable<unknown, { sentTo: string; notices: number }>(functions, 'sendTestEmail')()
            setTestMsg({ ok: true, text: `Test sendt til ${res.data.sentTo} (${res.data.notices} varsler i dag).` })
        } catch (err) {
            setTestMsg({ ok: false, text: err instanceof Error ? err.message : 'Kunne ikke sende test.' })
        } finally {
            setTesting(false)
        }
    }

    return (
        <Card>
            <div className="mb-1 flex items-center justify-between gap-3">
                <h2 className="font-semibold">E-postvarsler</h2>
                {saved && <span className="text-xs text-emerald-700">Lagret</span>}
            </div>
            <p className="mb-4 text-sm text-muted">Én samlet e-post om morgenen når det er noe du bør vite om. Ingenting sendes de dagene det ikke skjer noe.</p>

            <div className="space-y-4">
                <Toggle checked={s.enabled} onChange={(enabled) => update({ enabled })} label="Send meg e-postvarsler" />

                {s.enabled && (
                    <>
                        <div className="grid max-w-md gap-3 sm:grid-cols-2">
                            <Field
                                label="Send til"
                                type="email"
                                placeholder={user?.email ?? ''}
                                value={s.email}
                                onChange={(e) => setS({ ...s, email: e.target.value })}
                                onBlur={() => update({ email: s.email.trim() })}
                            />
                            <Select label="Påminnelse før forfall" value={s.dueDays} onChange={(e) => update({ dueDays: Number(e.target.value) })}>
                                <option value={0}>Samme dag</option>
                                <option value={1}>1 dag før</option>
                                <option value={3}>3 dager før</option>
                                <option value={7}>7 dager før</option>
                            </Select>
                        </div>
                        <p className="-mt-1 text-xs text-faint">Tom = {user?.email}</p>

                        <div className="space-y-3 border-t border-line pt-4">
                            <Toggle checked={s.due} onChange={(due) => update({ due })} label="Husleie forfaller snart" hint="Hvis måneden ikke er markert som betalt." />
                            <Toggle checked={s.overdue} onChange={(overdue) => update({ overdue })} label="Ubetalt husleie" hint="Én oppsummering per uke så lenge noe er ubetalt." />
                            <Toggle checked={s.leaseEnd} onChange={(leaseEnd) => update({ leaseEnd })} label="Leieforhold som utløper" hint="90 og 30 dager før sluttdato." />
                            <Toggle checked={s.adjustments} onChange={(adjustments) => update({ adjustments })} label="KPI- og markedsleie-justering" hint="Når du kan sende varsel om ny leie." />
                        </div>

                        <div className="flex flex-wrap items-center gap-3 border-t border-line pt-4">
                            <Button variant="ghost" onClick={sendTest} disabled={testing}>
                                {testing ? 'Sender…' : 'Send test-e-post'}
                            </Button>
                            {testMsg && <span className={`text-sm ${testMsg.ok ? 'text-emerald-700' : 'text-red-600'}`}>{testMsg.text}</span>}
                        </div>
                    </>
                )}
            </div>
        </Card>
    )
}