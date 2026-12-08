import nodemailer from 'nodemailer'
import type { Notice } from './reminders.js'

const ICON: Record<Notice['kind'], string> = {
    due: '📅',
    overdue: '⚠️',
    leaseEnd: '📄',
    kpi: '📈',
    market: '📈',
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)

export function renderEmail(notices: Notice[], appUrl: string, intro?: string) {
    const subject =
        notices.length === 1 ? notices[0].title : `${notices.length} varsler fra Nøklo`

    const items = notices
        .map(
            (n) => `
      <tr><td style="padding:14px 18px;border-top:1px solid #d6e9fa">
        <div style="font-weight:600;color:#0b2a45">${ICON[n.kind]} ${esc(n.title)}</div>
        <div style="margin-top:4px;color:#4a6f8f">${esc(n.body)}</div>
        <a href="${appUrl}/bolig/${encodeURIComponent(n.propertyId)}" style="display:inline-block;margin-top:8px;color:#1d6fb0;font-size:14px">Åpne boligen →</a>
      </td></tr>`,
        )
        .join('')

    const html = `<!doctype html><html><body style="margin:0;background:#dcefff;font-family:-apple-system,Segoe UI,Roboto,sans-serif">
      <table width="100%" cellpadding="0" cellspacing="0" style="padding:24px 12px"><tr><td align="center">
        <table width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#f2f9ff;border:1px solid #bfdcf5;border-radius:16px;overflow:hidden">
          <tr><td style="background:#1d6fb0;padding:16px 18px;color:#fff;font-weight:600;font-size:18px">
            <img src="${appUrl}/apple-touch-icon.png" width="28" height="28" alt="" style="vertical-align:middle;border-radius:8px;margin-right:8px">Nøklo
          </td></tr>
          ${intro ? `<tr><td style="padding:14px 18px;color:#4a6f8f">${esc(intro)}</td></tr>` : ''}
          ${items || `<tr><td style="padding:14px 18px;color:#4a6f8f">Ingen varsler akkurat nå.</td></tr>`}
          <tr><td style="padding:16px 18px;border-top:1px solid #d6e9fa">
            <a href="${appUrl}" style="display:inline-block;background:#ffd43b;color:#0b2a45;padding:10px 16px;border-radius:10px;text-decoration:none;font-weight:600">Åpne Nøklo</a>
          </td></tr>
        </table>
        <p style="color:#8aaac4;font-size:12px;margin-top:12px">Du får denne e-posten fordi varsler er slått på under Innstillinger i Nøklo.</p>
      </td></tr></table></body></html>`

    const text = [
        intro ?? '',
        ...notices.map((n) => `${n.title}\n${n.body}\n${appUrl}/bolig/${n.propertyId}`),
        '',
        `Åpne Utleie: ${appUrl}`,
        'Du får denne e-posten fordi varsler er slått på under Innstillinger.',
    ].join('\n\n')

    return { subject, html, text }
}

export function createTransport(user: string, pass: string) {
    return nodemailer.createTransport({
        host: 'smtp-relay.brevo.com',
        port: 587,
        secure: false,
        auth: { user, pass },
    })
}