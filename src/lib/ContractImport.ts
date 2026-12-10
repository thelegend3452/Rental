export interface ContractFields {
    tenantName?: string
    tenantPhone?: string
    tenantEmail?: string
    startDate?: string
    endDate?: string
    rent?: number
    deposit?: number
    dueDay?: number
}

export const FIELD_LABELS: Record<keyof ContractFields, string> = {
    tenantName: 'Leietaker',
    tenantPhone: 'Telefon',
    tenantEmail: 'E-post',
    startDate: 'Startdato',
    endDate: 'Sluttdato',
    rent: 'Husleie',
    deposit: 'Depositum',
    dueDay: 'Forfallsdag',
}

const MONTHS = ['januar', 'februar', 'mars', 'april', 'mai', 'juni', 'juli', 'august', 'september', 'oktober', 'november', 'desember']
function toIsoDate(s: string): string | undefined {
    const numeric = s.match(/(\d{1,2})[./-](\d{1,2})[./-](\d{4})/)
    const written = s.match(/(\d{1,2})\.?\s+([a-zæøå]+)\s+(\d{4})/i)
    let day: number, month: number, y: string
    if (numeric) {
        ;[day, month, y] = [Number(numeric[1]), Number(numeric[2]), numeric[3]]
    } else if (written && MONTHS.includes(written[2].toLowerCase())) {
        ;[day, month, y] = [Number(written[1]), MONTHS.indexOf(written[2].toLowerCase()) + 1, written[3]]
    } else {
        return undefined
    }
    if (day < 1 || day > 31 || month < 1 || month > 12) return undefined
    return `${y}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

function toAmount(s: string): number | undefined {
    const n = Number(s.replace(/,-|,00/g, '').replace(/[\s.\u00a0]/g, ''))
    return Number.isFinite(n) && n > 0 && n < 10_000_000 ? n : undefined
}

const first = (text: string, patterns: RegExp[]) => {
    for (const p of patterns) {
        const m = text.match(p)
        if (m?.[1]) return m[1].trim()
    }
    return undefined
}

const AMOUNT = '(\\d{1,3}(?:[ .\\u00a0]\\d{3})+|\\d+)'
const DATE = `(\\d{1,2}[./-]\\d{1,2}[./-]\\d{4}|\\d{1,2}\\.?\\s+(?:${MONTHS.join('|')})\\s+\\d{4})`
function leadingAmount(line: string | undefined): number | undefined {
    const m = line?.match(/^\s*(\d{1,3}(?:[ .\u00a0]\d{3}(?!\d))*)(?!\d)/)
    return m ? toAmount(m[1]) : undefined
}
function looksValueFirst(raw: string) {
    return /^\s*Fornavn\s*\/?\s*Etternavn\s*$/m.test(raw) && /Avtalt husleie pr\.? måned/i.test(raw)
}

function parseValueFirst(raw: string): ContractFields {
    const lines = raw.split('\n').map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean)
    const labelAt = (re: RegExp, from = 0) => {
        for (let i = Math.max(from, 1); i < lines.length; i++) if (re.test(lines[i])) return i
        return -1
    }
    const valueBefore = (re: RegExp, from = 0) => {
        const i = labelAt(re, from)
        return i > 0 ? lines[i - 1] : undefined
    }
    const out: ContractFields = {}
    const t = labelAt(/^Leiers fullmektig$/i)
    if (t >= 0) {
        const nameIdx = labelAt(/^Fornavn\s*\/?\s*Etternavn$/i, t)
        if (nameIdx > 0) out.tenantName = lines[nameIdx - 1]
        const end = labelAt(/^Er det flere leiere\?/i, t)
        const section = end > 0 ? end : lines.length
        const emailIdx = labelAt(/^E-post$/i, t)
        if (emailIdx > 0 && emailIdx < section && /@/.test(lines[emailIdx - 1])) out.tenantEmail = lines[emailIdx - 1].toLowerCase()
        const phoneIdx = labelAt(/^Telefon(nummer)?$/i, nameIdx > 0 ? nameIdx : t)
        if (phoneIdx > 0 && phoneIdx < section && /^\+?[\d ]{8,15}$/.test(lines[phoneIdx - 1])) out.tenantPhone = lines[phoneIdx - 1]
    }

    out.rent = leadingAmount(valueBefore(/^Avtalt husleie pr\.? måned/i))
    const due = Number(valueBefore(/^Leien betales forskuddsvis hver måned innen denne datoen/i))
    if (due >= 1 && due <= 28) out.dueDay = due
    out.deposit = leadingAmount(valueBefore(/^Depositum på kr/i))

    const dates = lines
        .map((l, i) => (/^Dato( Klokkeslett)?$/i.test(l) && i > 0 ? toIsoDate(lines[i - 1]) : undefined))
        .filter((d): d is string => !!d)
    if (dates[0]) out.startDate = dates[0]
    if (dates[1] && dates[1] > dates[0]) out.endDate = dates[1]
    return out
}

export function parseContractText(raw: string): ContractFields {
    if (looksValueFirst(raw)) {
        return Object.fromEntries(Object.entries(parseValueFirst(raw)).filter(([, v])=> v !==undefined && v !== '')) as ContractFields
    }
    const text = raw.replace(/\s+/g, ' ')
    const out: ContractFields = {}
    const name = first(text, [
        /Leietaker\s*(?:1\s+)?:?\s*(?:Navn\s*:?\s*)?([A-ZÆØÅ][\p{L}'.-]+(?:\s+[A-ZÆØÅ][\p{L}'.-]+){0,4}?),?\s+(?:[Ff]ødsels(?:dato|nummer|nr)|[Ff]ødt|[Pp]ersonn(?:umme)?r|[Tt]elefon|[Tt]lf|E-post|[Aa]dresse|\d{1,2}\.\d{1,2}\.\d{4})/u,
        /\bog\s+([A-ZÆØÅ][\p{L}'.-]+(?:\s+[A-ZÆØÅ][\p{L}'.-]+){1,4})\s*\((?:f\.?\s*dato|født|fødselsdato|f\.)/u,
    ])
    if (name) out.tenantName = name
    const period = text.match(new RegExp(`\\bfra\\s+(?:og med\\s+)?(?:den\\s+)?${DATE}\\s+til\\s+(?:og med\\s+)?(?:den\\s+)?${DATE}`, 'i'))
    const tenantIdx = name ? text.indexOf(name) : text.search(/Leietaker/i)
    const afterTenant = tenantIdx >= 0 ? text.slice(tenantIdx, tenantIdx + 600) : ''
    const phone = first(afterTenant, [/(?:Telefon|Tlf\.?|Mobil)\s*:?\s*(\+?\d[\d ]{6,14}\d)/i])
    if (phone) out.tenantPhone = phone.replace(/\s+/g, ' ')
    const email = first(afterTenant, [/([\w.+-]+@[\w-]+(?:\.[\w-]+)+)/])
    if (email) out.tenantEmail = email.toLowerCase()
    const start = first(text, [new RegExp(`(?:Startdato|Leieforholdet (?:starter|begynner|løper fra)|tar til|disposisjon fra|Fra og med|Overtakelse(?:sdato)?|Innflytting(?:sdato)?)\\s*:?\\s*(?:den\\s*)?${DATE}`, 'i'),
        new RegExp(`${DATE}\\s*\\(overtakelse(?:sdato)?\\)`, 'i'),
    ]) ?? period?.[1]
    if (start) out.startDate = toIsoDate(start)
    const end = first(text, [new RegExp(`(?:Sluttdato|Leieforholdet opphører|Til og med)\\s*:?\\s*(?:den\\s*)?${DATE}`, 'i'), new RegExp(`opphører[^.]{0,60}?den\\s*${DATE}`, 'i'),
    ]) ?? period?.[2]
    if (end) out.endDate = toIsoDate(end)
    const rent = first(text, [
        new RegExp(`Leie p(?:e)?r\\.? m(?:åne)?d\\.?\\s*:?\\s*kr\\.?\\s*${AMOUNT}`, 'i'), // "pr" or "per"
        new RegExp(`(?:(?:Avtalt )?månedsleie|Månedlig leie(?:sum)?|Husleie p(?:e)?r\\.? måned|Leiebeløp|Husleie)\\s*(?:er\\s*)?:?\\s*(?:kr\\.?|NOK)\\s*${AMOUNT}`, 'i'),
        new RegExp(`(?:leievederlag|månedsleie|husleie|leie)\\s+p(?:e)?r\\.?\\s+måned\\s*:?\\s*${AMOUNT}\\s*(?:,-)?\\s*(?:kr|kroner|NOK)\\b`, 'i'),
    ])
    if (rent) out.rent = toAmount(rent)

    const deposit = first(text, [
        new RegExp(`Beløp\\s*:?\\s*kr\\.?\\s*${AMOUNT}\\s*Type\\s*:?\\s*(?:Depositum|Garanti|Depositumsgaranti)`, 'i'),
        new RegExp(`Depositum(?:(?!(?:husleie|leie)\\s*:?\\s*(?:kr|NOK))[^.]){0,120}?(?:kr\\.?|NOK)(?![a-zæøå])\\s*${AMOUNT}`, 'i'),
        new RegExp(`Depositum\\)?\\s*:?\\s*${AMOUNT}\\s*(?:,-)?\\s*(?:kr|kroner|NOK)\\b`, 'i'),
    ])
    if (deposit) out.deposit = toAmount(deposit)
    const due = first(text, [/betales[^.]{0,40}?den\s+(\d{1,2})\./i, /forfall[^.]{0,20}?den\s+(\d{1,2})\./i])
    if (due) {
        const d = Number(due)
        if (d >= 1 && d <= 28) out.dueDay = d
    }
    return Object.fromEntries(Object.entries(out).filter(([, v]) => v !== undefined && v !== '')) as ContractFields
}

export async function extractPdfText(file: File): Promise<string> {
    const pdfjs = await import('pdfjs-dist')
    const { default: workerUrl } = await import('pdfjs-dist/build/pdf.worker.min.mjs?url')
    pdfjs.GlobalWorkerOptions.workerSrc = workerUrl

    const pdf = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise
    const pages: string[] = []
    for (let i = 1; i <= Math.min(pdf.numPages, 15); i++) {
        const content = await (await pdf.getPage(i)).getTextContent()
        pages.push(content.items.map((it) => ('str' in it ? it.str + (it.hasEOL ? '\n' : ' ') : '')).join(''))
    }
    return pages.join('\n')
}