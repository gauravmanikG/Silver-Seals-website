// Sends each new website enquiry to the sales inbox by email.
// Settings come from .env (see .env.example). Without SMTP_USER / SMTP_PASS the site still
// saves every enquiry in the database; it just does not email it.
import 'dotenv/config';
import nodemailer from 'nodemailer';

const env = process.env;
const port = Number(env.SMTP_PORT) || 465;

export const mailEnabled = Boolean(env.SMTP_USER && env.SMTP_PASS);
const recipients = env.ENQUIRY_TO || 'sales@silverseals.com';
const sender = env.MAIL_FROM || env.SMTP_USER;

const transporter = mailEnabled
  ? nodemailer.createTransport({
      host: env.SMTP_HOST || 'smtp.gmail.com', // Google Workspace hosts the silverseals.com mailboxes
      port,
      secure: port === 465, // 465 = TLS from the start; 587 upgrades with STARTTLS
      auth: { user: env.SMTP_USER, pass: env.SMTP_PASS },
      // never let a slow mail server hold things up for long
      connectionTimeout: 15_000,
      greetingTimeout: 15_000,
      socketTimeout: 30_000,
    })
  : null;

if (!mailEnabled) {
  console.warn('[mail] SMTP_USER / SMTP_PASS are not set: enquiries are saved but not emailed.');
}

const escapeHtml = (text) => String(text).replace(/[&<>"']/g, (c) => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
));
const oneLine = (text) => String(text).replace(/[\r\n]+/g, ' ').trim();

// The email for one enquiry (kept separate from sending so it can be previewed and tested)
export function buildEnquiryEmail(input) {
  // single-line fields never carry line breaks into the email
  const enquiry = { ...input, name: oneLine(input.name), company: input.company ? oneLine(input.company) : input.company };
  const received = new Date(enquiry.created_at || Date.now()).toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short',
  });
  const fields = [
    ['Name', enquiry.name],
    ['Email', enquiry.email],
    ['Phone', enquiry.phone],
    ['Company', enquiry.company],
    ['OEM / part number', enquiry.oem_number],
    ['Product interest', enquiry.product_interest],
    ['Received', `${received} IST`],
    ['Enquiry no.', `#${enquiry.id}`],
  ].filter(([, value]) => value).map(([label, value]) => [label, oneLine(value)]);

  const subject = oneLine(`New website enquiry #${enquiry.id}: ${enquiry.name}${enquiry.company ? ` (${enquiry.company})` : ''}`).slice(0, 160);

  const text = [
    'New enquiry from the Silver Seals website',
    '',
    ...fields.map(([label, value]) => `${label}: ${value}`),
    '',
    'Message:',
    enquiry.message,
    '',
    'Reply to this email to answer the customer directly.',
  ].join('\n');

  const rows = fields.map(([label, value]) => {
    let cell = escapeHtml(value);
    if (label === 'Email') cell = `<a href="mailto:${escapeHtml(value)}">${cell}</a>`;
    if (label === 'Phone') cell = `<a href="tel:${escapeHtml(String(value).replace(/[^\d+]/g, ''))}">${cell}</a>`;
    return `<tr><td style="padding:8px 14px 8px 0;color:#6b6762;white-space:nowrap;vertical-align:top">${label}</td><td style="padding:8px 0;color:#201e1d;font-weight:600">${cell}</td></tr>`;
  }).join('');

  const html = `<!DOCTYPE html><html><body style="margin:0;padding:24px;background:#f4f2ee;font-family:Segoe UI,Arial,sans-serif">
<div style="max-width:620px;margin:0 auto;background:#fff;border-top:4px solid #8F1D24;border-radius:6px;padding:28px">
  <p style="margin:0 0 4px;font-size:12px;letter-spacing:.12em;text-transform:uppercase;color:#C9972B;font-weight:700">Website enquiry</p>
  <h1 style="margin:0 0 20px;font-size:22px;color:#201e1d">${escapeHtml(enquiry.name)}${enquiry.company ? ` <span style="color:#6b6762;font-weight:400">from ${escapeHtml(enquiry.company)}</span>` : ''}</h1>
  <table style="border-collapse:collapse;font-size:15px">${rows}</table>
  <p style="margin:22px 0 8px;color:#6b6762;font-size:14px">Message</p>
  <div style="padding:16px;background:#f7f5f1;border-radius:6px;color:#201e1d;font-size:15px;line-height:1.6;white-space:pre-wrap">${escapeHtml(enquiry.message)}</div>
  <p style="margin:22px 0 0;color:#6b6762;font-size:13px">Reply to this email to answer ${escapeHtml(enquiry.name)} directly.</p>
</div></body></html>`;

  return {
    from: { name: 'Silver Seals Website', address: sender },
    to: recipients,
    replyTo: { name: oneLine(enquiry.name), address: enquiry.email }, // "Reply" goes to the customer
    subject,
    text,
    html,
  };
}

export async function sendEnquiryEmail(enquiry) {
  if (!transporter) throw new Error('email is not configured');
  return transporter.sendMail(buildEnquiryEmail(enquiry));
}
