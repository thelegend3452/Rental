import { useRef, useState } from 'react'
import { useDb } from '../lib/db'
import { fmtDate } from '../lib/rent'
import type { Lease, LeaseDocument } from '../lib/types'
import { Button, Card } from './ui'

const MAX_MB = 15
const ACCEPT = 'application/pdf,image/jpeg,image/png,image/heic,image/webp'

const size = (b: number) => (b < 1024 * 1024 ? `${Math.max(1, Math.round(b / 1024))} kB` : `${(b / 1024 / 1024).toFixed(1)} MB`)

function FileIcon({ type }: { type: string }) {
    const pdf = type === 'application/pdf'
    return (
        <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg text-[10px] font-bold ${pdf ? 'bg-red-100 text-red-700' : 'bg-sky-100 text-brand'}`}>
      {pdf ? 'PDF' : 'BILDE'}
    </span>
    )
}

export default function LeaseDocuments({ lease, compact = false }: { lease: Lease; compact?: boolean }) {
    const db = useDb()
    const input = useRef<HTMLInputElement>(null)
    const [busy, setBusy] = useState(false)
    const [error, setError] = useState('')
    const docs = [...(lease.documents ?? [])].sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt))

    const upload = async (files: FileList | null) => {
        if (!files?.length) return
        setError('')
        const list = [...files]
        const tooBig = list.find((f) => f.size > MAX_MB * 1024 * 1024)
        if (tooBig) return setError(`${tooBig.name} er større enn ${MAX_MB} MB.`)
        if (docs.length + list.length > 20) return setError('Maks 20 dokumenter per leieforhold.')
        setBusy(true)
        try {
            for (const f of list) await db.addLeaseDocument(lease.id, f)
        } catch (err) {
            setError(err instanceof Error ? `Opplasting feilet: ${err.message}` : 'Opplasting feilet.')
        } finally {
            setBusy(false)
            if (input.current) input.current.value = ''
        }
    }

    const remove = (d: LeaseDocument) => {
        if (!confirm(`Slette ${d.name}? Filen slettes permanent.`)) return
        db.removeLeaseDocument(lease, d).catch((err) => setError(`Kunne ikke slette: ${err.message}`))
    }

    const open = (d: LeaseDocument) => db.openDocument(d).catch(() => setError('Kunne ikke åpne filen.'))

    if (compact) {
        return docs.length ? (
            <span className="ml-1">
        ·{' '}
                {docs.map((d, i) => (
                    <button key={d.path} onClick={() => open(d)} className="text-brand hover:underline">
                        {d.name}
                        {i < docs.length - 1 ? ', ' : ''}
                    </button>
                ))}
      </span>
        ) : null
    }

    return (
        <Card className="p-0">
            <div className="flex items-start justify-between gap-3 p-5 pb-3">
                <div>
                    <h2 className="font-semibold">Kontrakt og dokumenter</h2>
                    <p className="text-xs text-faint">PDF eller bilde, maks {MAX_MB} MB. Kun synlig for deg.</p>
                </div>
                <Button variant="ghost" className="shrink-0 whitespace-nowrap" disabled={busy} onClick={() => input.current?.click()}>
                    {busy ? 'Laster opp…' : '+ Last opp'}
                </Button>
                <input ref={input} type="file" accept={ACCEPT} multiple hidden onChange={(e) => upload(e.target.files)} />
            </div>

            {error && <p className="px-5 pb-3 text-sm text-red-600">{error}</p>}

            {docs.length === 0 ? (
                <button
                    onClick={() => input.current?.click()}
                    className="mx-5 mb-5 block w-[calc(100%-2.5rem)] rounded-xl border-2 border-dashed border-line py-6 text-sm text-muted hover:border-brand hover:text-ink"
                >
                    Ingen kontrakt lastet opp ennå. Klikk for å legge til kontrakten.
                </button>
            ) : (
                <ul>
                    {docs.map((d) => (
                        <li key={d.path} className="flex items-center gap-3 border-t border-line px-5 py-3 text-sm">
                            <FileIcon type={d.contentType} />
                            <button onClick={() => open(d)} className="min-w-0 flex-1 text-left">
                                <div className="truncate font-medium hover:underline">{d.name}</div>
                                <div className="text-xs text-faint">
                                    {size(d.size)} · lastet opp {fmtDate(d.uploadedAt)}
                                </div>
                            </button>
                            <Button variant="ghost" onClick={() => open(d)}>Åpne</Button>
                            <button className="px-1 text-lg text-faint hover:text-red-600" onClick={() => remove(d)} aria-label="Slett">
                                ×
                            </button>
                        </li>
                    ))}
                </ul>
            )}
        </Card>
    )
}