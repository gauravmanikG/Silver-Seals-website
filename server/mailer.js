// Sends each new website enquiry to the sales inbox by email.
// Settings come from .env (see .env.example). The email is the only copy of an enquiry:
// nothing is stored on the server, so without SMTP_USER / SMTP_PASS the form cannot accept any.
import 'dotenv/config';
import nodemailer from 'nodemailer';
import { buildEnquiryEmail } from '../shared/enquiry.js';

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
  console.warn('[mail] SMTP_USER / SMTP_PASS are not set: the enquiry form cannot send anything.');
}

export async function sendEnquiryEmail(enquiry) {
  if (!transporter) throw new Error('email is not configured');
  return transporter.sendMail(buildEnquiryEmail(enquiry, { sender, recipients }));
}
