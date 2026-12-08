import { useRef, useState } from 'react'
import { extractPdfText, parseContractText } from '../lib/ContractImport'
import type { ImportPDF } from './forms'
import { Button } from './ui'

export default function ImportContractButton({ onImported }: { onImported: (c: ImportPDF) => void }) {
    const input = useRef<HTMLInputElement>(null)
    const [busy, setBusy] = useState(false)
    const [error, setError] = useState('')

    const read = async (file: File | undefined) => {
        if (input.current) input.current.value = ''
        if (!file) return
        setError('')
        if (file.type !== 'application/pdf') return setError('Velg kontrakten som PDF.')
        if (file.size > 15 * 1024 * 1024) return setError('Filen er større enn 15 MB.')
        setBusy(true)
        try {
            const text = await extractPdfText(file)
            console.log('[kontrakt]', text.slice(0, 4000))
            if (text.replace(/\s/g, '').length < 50) {
                setError('Fant ingen tekst i PDF-en. Er den skannet? Fyll inn leieforholdet manuelt og last opp kontrakten etterpå.')
                return
            }
            onImported({ fields: parseContractText(text), file })
        } catch {
            setError('Kunne ikke lese PDF-en. Er den passordbeskyttet?')
        } finally {
            setBusy(false)
        }
    }

    return (
        <div>
            <Button variant="ghost" disabled={busy} onClick={() => input.current?.click()}>
                {busy ? 'Leser kontrakt…' : 'Importer fra kontrakt (PDF)'}
            </Button>
            <input ref={input} type="file" accept="application/pdf" hidden onChange={(e) => read(e.target.files?.[0])} />
            {error && <p className="mt-2 max-w-xs text-sm text-red-600">{error}</p>}
        </div>
    )
}