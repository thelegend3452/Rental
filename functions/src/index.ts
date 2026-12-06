import { initializeApp } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { FieldValue, getFirestore } from 'firebase-admin/firestore'
import { setGlobalOptions } from 'firebase-functions/v2'
import { HttpsError, onCall } from 'firebase-functions/v2/https'
import { onSchedule } from 'firebase-functions/v2/scheduler'
import { defineSecret, defineString } from 'firebase-functions/params'
import { logger } from 'firebase-functions'
import { parseDate } from './rent.js'
import { DEFAULT_SETTINGS, noticesFor, type NotificationSettings } from './reminders.js'
import { createTransport, renderEmail } from './email.js'
import type { Lease, Payment, Property } from './types.js'

initializeApp()
setGlobalOptions({ region: 'europe-west1', maxInstances: 2 })

const BREVO_SMTP_USER = defineSecret('BREVO_SMTP_USER')
const BREVO_SMTP_KEY = defineSecret('BREVO_SMTP_KEY')
const MAIL_FROM = defineString('MAIL_FROM', { description: 'Avsender, f.eks. "Utleie <varsel@dittdomene.no>"' })
const APP_URL = defineString('APP_URL', { description: 'Adressen til appen, f.eks. https://utleie.web.app' })

const db = getFirestore()

function todayInOslo(): Date {
    const iso = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Oslo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
    return parseDate(iso)
}

async function loadUser(uid: string) {
    const base = db.collection('users').doc(uid)
    const [settingsSnap, props, leases, payments] = await Promise.all([
        base.collection('settings').doc('notifications').get(),
        base.collection('properties').get(),
        base.collection('leases').get(),
        base.collection('payments').get(),
    ])
    const list = <T>(s: FirebaseFirestore.QuerySnapshot) => s.docs.map((d) => ({ id: d.id, ...d.data() }) as T)
    return {
        base,
        settings: { ...DEFAULT_SETTINGS, ...(settingsSnap.data() as Partial<NotificationSettings> | undefined) },
        properties: list<Property>(props),
        leases: list<Lease>(leases),
        payments: list<Payment>(payments),
    }
}

export const dailyReminders = onSchedule(
    { schedule: 'every day 07:30', timeZone: 'Europe/Oslo', secrets: [BREVO_SMTP_USER, BREVO_SMTP_KEY] },
    async () => {
        const transport = createTransport(BREVO_SMTP_USER.value(), BREVO_SMTP_KEY.value())
        const today = todayInOslo()
        let pageToken: string | undefined
        let sent = 0

        do {
            const page = await getAuth().listUsers(1000, pageToken)
            pageToken = page.pageToken

            for (const authUser of page.users) {
                try {
                    const u = await loadUser(authUser.uid)
                    if (!u.settings.enabled) continue
                    const to = u.settings.email || authUser.email
                    if (!to) continue

                    const all = noticesFor(u.settings, u.properties, u.leases, u.payments, today)
                    if (!all.length) continue
                    const log = u.base.collection('notificationLog')
                    const seen = await Promise.all(all.map((n) => log.doc(n.key).get()))
                    const fresh = all.filter((_, i) => !seen[i].exists)
                    if (!fresh.length) continue
                    const mail = renderEmail(fresh, APP_URL.value())
                    await transport.sendMail({ from: MAIL_FROM.value(), to, ...mail })
                    const batch = db.batch()
                    fresh.forEach((n) => batch.set(log.doc(n.key), { kind: n.kind, sentAt: FieldValue.serverTimestamp() }))
                    await batch.commit()
                    sent++
                } catch (err) {
                    logger.error('Reminder failed', { uid: authUser.uid, err })
                }
            }
        } while (pageToken)

        logger.info(`Reminders done, ${sent} emails sent`)
    },
)

export const sendTestEmail = onCall({ secrets: [BREVO_SMTP_USER, BREVO_SMTP_KEY] }, async (req) => {
    if (!req.auth) throw new HttpsError('unauthenticated', 'Du må være logget inn.')
    const uid = req.auth.uid

    const meta = db.collection('users').doc(uid).collection('notificationLog').doc('_lastTest')
    const last = (await meta.get()).data()?.at?.toMillis?.() ?? 0
    if (Date.now() - last < 60_000) throw new HttpsError('resource-exhausted', 'Vent et minutt før du sender en ny test.')

    const u = await loadUser(uid)
    const to = u.settings.email || req.auth.token.email
    if (!to) throw new HttpsError('failed-precondition', 'Ingen e-postadresse er satt.')

    const notices = noticesFor({ ...u.settings, enabled: true }, u.properties, u.leases, u.payments, todayInOslo())
    const mail = renderEmail(notices, APP_URL.value(), 'Dette er en test. Slik ser varslene dine ut i dag:')
    await createTransport(BREVO_SMTP_USER.value(), BREVO_SMTP_KEY.value()).sendMail({
        from: MAIL_FROM.value(),
        to,
        ...mail,
        subject: `Test: ${mail.subject}`,
    })
    await meta.set({ at: FieldValue.serverTimestamp() })
    return { sentTo: to, notices: notices.length }
})