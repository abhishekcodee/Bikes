import nodemailer from 'nodemailer';
import { config, features } from '../config.js';
import { HttpError } from './errors.js';

let transport = null;
if (features.email && !config.brevoApiKey) {
  transport = nodemailer.createTransport({
    host: config.smtp.host,
    port: config.smtp.port,
    secure: config.smtp.secure,
    auth: config.smtp.user ? { user: config.smtp.user, pass: config.smtp.pass } : undefined,
  });
}

const escape = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

function layout(title, bodyHtml) {
  return `<!doctype html><html><body style="margin:0;background:#0b0b0c;font-family:Arial,Helvetica,sans-serif;color:#e8e8e8">
  <table width="100%" cellpadding="0" cellspacing="0" style="padding:32px 0"><tr><td align="center">
  <table width="520" cellpadding="0" cellspacing="0" style="background:#121214;border:1px solid #26262a">
  <tr><td style="padding:24px 32px;border-bottom:1px solid #26262a;letter-spacing:4px;font-weight:bold;font-size:13px">VANTA<span style="color:#ff5a1f">/</span>REGISTRY</td></tr>
  <tr><td style="padding:32px"><h1 style="margin:0 0 16px;font-size:20px;color:#fff">${escape(title)}</h1>${bodyHtml}</td></tr>
  <tr><td style="padding:16px 32px;border-top:1px solid #26262a;font-size:11px;color:#77777d">This is an automated message. If you did not request it, you can ignore it.</td></tr>
  </table></td></tr></table></body></html>`;
}

/** "Name <addr@x>" or "addr@x" → Brevo's sender object. */
function parseFrom(from) {
  const m = /^\s*(.*?)\s*<([^>]+)>\s*$/.exec(from);
  return m ? { name: m[1].replace(/^"|"$/g, '') || undefined, email: m[2].trim() } : { email: from.trim() };
}

async function sendViaBrevo({ to, subject, text, html }) {
  let res;
  try {
    res = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: { 'api-key': config.brevoApiKey, 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ sender: parseFrom(config.smtp.from), to: [{ email: to }], subject, htmlContent: html, textContent: text }),
      signal: AbortSignal.timeout(15000),
    });
  } catch (err) {
    console.error('[mail] Brevo unreachable:', err.message);
    throw new HttpError(502, 'The email service could not be reached. Try again in a minute.', 'EMAIL_FAILED');
  }
  if (!res.ok) {
    // Log Brevo's reason (e.g. unverified sender) without echoing it to users.
    console.error('[mail] Brevo rejected the message:', res.status, (await res.text()).slice(0, 300));
    throw new HttpError(502, 'The email could not be sent. Try again later.', 'EMAIL_FAILED');
  }
}

/**
 * Sends a transactional email. In development without SMTP configured the message is
 * printed to the server console so the flow can be exercised locally. In production a
 * missing SMTP configuration is an error — we never report a send that did not happen.
 */
export async function sendMail({ to, subject, title, html, text }) {
  if (config.brevoApiKey) {
    await sendViaBrevo({ to, subject, text, html: layout(title || subject, html) });
    return { dev: false };
  }
  if (!transport) {
    if (config.isProd) throw new HttpError(503, 'Email delivery is not configured on this server.', 'EMAIL_UNAVAILABLE');
    console.log(`\n[dev-mail] To: ${to}\n[dev-mail] Subject: ${subject}\n[dev-mail] ${text}\n`);
    return { dev: true };
  }
  await transport.sendMail({ from: config.smtp.from, to, subject, text, html: layout(title || subject, html) });
  return { dev: false };
}

export function otpEmail(code, purpose) {
  const what = purpose === 'reset' ? 'reset your password' : 'verify your email address';
  return {
    subject: purpose === 'reset' ? 'Your password reset code' : 'Verify your email',
    title: purpose === 'reset' ? 'Password reset code' : 'Confirm your email',
    text: `Use code ${code} to ${what}. It expires in 10 minutes.`,
    html: `<p style="color:#b5b5ba;line-height:1.6">Use the code below to ${what}. It expires in 10 minutes.</p>
      <p style="font-size:32px;letter-spacing:10px;font-weight:bold;color:#fff;margin:24px 0;font-family:Courier,monospace">${escape(code)}</p>`,
  };
}

export function statusEmail(app, statusLabel, remarks) {
  return {
    subject: `Application ${app.application_no}: ${statusLabel}`,
    title: `Application ${statusLabel}`,
    text: `Your application ${app.application_no} for ${app.brand} ${app.model} is now: ${statusLabel}.${remarks ? ` Remarks: ${remarks}` : ''}`,
    html: `<p style="color:#b5b5ba;line-height:1.6">Your application <b style="color:#fff">${escape(app.application_no)}</b> for
      ${escape(app.brand)} ${escape(app.model)} is now <b style="color:#ff5a1f">${escape(statusLabel)}</b>.</p>
      ${remarks ? `<p style="color:#b5b5ba;line-height:1.6;border-left:2px solid #ff5a1f;padding-left:12px">${escape(remarks)}</p>` : ''}`,
  };
}
