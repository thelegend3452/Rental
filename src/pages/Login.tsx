import { useState, type FormEvent } from 'react'
import {
    createUserWithEmailAndPassword,
    sendPasswordResetEmail,
    signInWithEmailAndPassword,
    signInWithPopup,
} from 'firebase/auth'
import { auth, googleProvider } from '../lib/firebase'
import { Button, Card, Field } from '../components/ui'
import {Title} from "../lib/Title.ts";
type Mode = 'login' | 'signup' | 'reset'

auth.languageCode = 'no'

export default function Login() {
    Title('Logg inn')
    const [email, setEmail] = useState('')
    const [password, setPassword] = useState('')
    const [mode, setMode] = useState<Mode>('login')
    const [error, setError] = useState('')
    const [info, setInfo] = useState('')

    const switchMode = (m: Mode) => {
        setMode(m)
        setError('')
        setInfo('')
    }

    const run = async (fn: () => Promise<unknown>) => {
        setError('')
        setInfo('')
        try {
            await fn()
        } catch (err) {
            const code = (err as { code?: string }).code ?? ''
            setError(
                code.includes('invalid-credential') ? 'Feil e-post eller passord'
                    : code.includes('invalid-email') ? 'Ugyldig e-postadresse'
                        : code.includes('email-already-in-use') ? 'E-posten er allerede i bruk'
                            : code.includes('weak-password') ? 'Passordet må ha minst 6 tegn'
                                : code.includes('admin-restricted-operation') ? 'Nye kontoer er ikke tillatt.'
                                    : code.includes('too-many-requests') ? 'For mange forsøk. Vent litt og prøv igjen.'
                                        : code.includes('popup-closed') ? ''
                                            : 'Noe gikk galt. Prøv igjen.',
            )
        }
    }
    const submit = (e: FormEvent) => {
        e.preventDefault()
        if (mode === 'reset') {
            run(async () => {
                await sendPasswordResetEmail(auth, email)
                setInfo('Hvis det finnes en konto med denne e-posten, har vi sendt en lenke for å lage nytt passord. Sjekk også søppelpost.')
            })
            return
        }
        run(() =>
            mode === 'login'
                ? signInWithEmailAndPassword(auth, email, password)
                : createUserWithEmailAndPassword(auth, email, password),
        )
    }

    const title = mode === 'reset' ? 'Glemt passord' : 'Utleie'
    const subtitle =
        mode === 'reset' ? 'Skriv inn e-posten din, så sender vi deg en lenke.' : 'Oversikt over boliger, husleie og utgifter'

    return (
        <div className="flex min-h-screen items-center justify-center bg-[url(/login-bg.svg)] bg-cover bg-bottom p-4">
            <Card className="w-full max-w-sm space-y-4 bg-surface/85 shadow-xl backdrop-blur-md">
                <div>
                    <div className="mb-3 grid h-11 w-11 place-items-center rounded-xl bg-accent text-lg font-bold text-ink">U</div>
                    <h1 className="text-2xl font-semibold">{title}</h1>
                    <p className="text-sm text-muted">{subtitle}</p>
                </div>

                {mode !== 'reset' && (
                    <>
                        <Button variant="ghost" className="w-full cursor-pointer" onClick={() => run(() => signInWithPopup(auth, googleProvider))}>
                            Fortsett med Google
                        </Button>
                        <div className="text-center text-xs text-faint">eller</div>
                    </>
                )}

                <form onSubmit={submit} className="space-y-3">
                    <Field label="E-post" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
                    {mode !== 'reset' && (
                        <div>
                            <Field label="Passord" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
                            {mode === 'login' && (
                                <button type="button" className="mt-1 text-xs text-muted hover:text-ink cursor-pointer" onClick={() => switchMode('reset')}>
                                    Glemt passord?
                                </button>
                            )}
                        </div>
                    )}
                    {error && <p className="text-sm text-red-600">{error}</p>}
                    {info && <p className="rounded-lg bg-sky-100 p-3 text-sm text-brand">{info}</p>}
                    <Button className="w-full cursor-pointer">
                        {mode === 'login' ? 'Logg inn' : mode === 'signup' ? 'Opprett konto' : 'Send lenke'}
                    </Button>
                </form>
                <button
                    className="w-full text-sm text-muted hover:text-ink cursor-pointer"
                    onClick={() => switchMode(mode === 'login' ? 'signup' : 'login')}
                >
                    {mode === 'login' ? 'Ny bruker? Opprett konto' : 'Tilbake til innlogging'}
                </button>
            </Card>
        </div>
    )
}