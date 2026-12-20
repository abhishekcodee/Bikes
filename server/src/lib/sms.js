import { config, features } from '../config.js';
import { HttpError } from './errors.js';

/** Sends an SMS through Twilio's REST API. Only available when TWILIO_* variables are set. */
export async function sendSms(toIndianMobile, body) {
  if (!features.sms) throw new HttpError(501, 'SMS verification is not configured on this server.', 'SMS_UNAVAILABLE');
  const { sid, token, from } = config.twilio;
  const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
    method: 'POST',
    headers: {
      Authorization: 'Basic ' + Buffer.from(`${sid}:${token}`).toString('base64'),
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({ To: `+91${toIndianMobile}`, From: from, Body: body }),
  });
  if (!res.ok) {
    console.error('[sms] Twilio error', res.status, await res.text().catch(() => ''));
    throw new HttpError(502, 'We could not send the SMS. Please try again later.', 'SMS_FAILED');
  }
}
