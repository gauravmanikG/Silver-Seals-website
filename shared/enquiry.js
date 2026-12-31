// The enquiry form: checking what was typed, and the email that goes to sales.
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Trim and limit the length of a text field
function clean(value, maxLength) {
  return typeof value === 'string' ? value.trim().slice(0, maxLength) : '';
}

export const NOT_SENT = 'Sorry, your enquiry could not be sent. Please try again, or email us at sales@silverseals.com.';

// -> { data, errors }; errors is null when everything is fine
export function readEnquiry(body) {
  const data = {
    name: clean(body.name, 120),
    email: clean(body.email, 255),
    phone: clean(body.phone, 30),
    company: clean(body.company, 160),
    oem_number: clean(body.oem_number, 100),
    product_interest: clean(body.product_interest, 160),
    message: clean(body.message, 3000),
  };

  const errors = {};
  if (!data.name) errors.name = 'Name is required';
  if (!EMAIL_RE.test(data.email)) errors.email = 'A valid email is required';
  if (!data.message) errors.message = 'Message is required';
  return { data, errors: Object.keys(errors).length ? errors : null };
}

const escapeHtml = (text) => String(text).replace(/[&<>"']/g, (c) => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
));
const oneLine = (text) => String(text).replace(/[\r\n]+/g, ' ').trim();

// The email for one enquiry (kept separate from sending so it can be previewed and tested)
export function buildEnquiryEmail(input, { sender, recipients }) {
  // single-line fields never carry line breaks into the email
  const enquiry = { ...input, name: oneLine(input.name), company: input.company ? oneLine(input.company) : input.company };
  const received = new Date().toLocaleString('en-IN', {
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
  ].filter(([, value]) => value).map(([label, value]) => [label, oneLine(value)]);

  const subject = oneLine(`New website enquiry: ${enquiry.name}${enquiry.company ? ` (${enquiry.company})` : ''}`).slice(0, 160);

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
