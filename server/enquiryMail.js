// Delivers enquiry emails without ever losing one.
// The enquiry is always saved in the database first; the email follows. If the mail server is
// down, the email is retried every few minutes (also after a restart), using the
// email_sent_at / email_attempts / email_error columns of the enquiries table.
import { pool } from './db.js';
import { mailEnabled, sendEnquiryEmail } from './mailer.js';

const RETRY_EVERY_MS = 5 * 60_000;
const MAX_ATTEMPTS = 10;
const inFlight = new Set(); // enquiry ids being sent right now, so none goes out twice
let tracking = true;        // false while the email columns are missing from the database

async function record(sql, params) {
  if (!tracking) return;
  try {
    await pool.query(sql, params);
  } catch (err) {
    if (err.code === '42703') { // undefined column: the new lines of schema.sql have not been run yet
      tracking = false;
      console.warn('[mail] email tracking columns are missing; enquiries are emailed but not retried after a restart.');
    } else {
      console.error('[mail] could not record email status:', err.message);
    }
  }
}

// Send one enquiry by email. Never throws.
export async function deliverEnquiry(enquiry, attempt = 1) {
  if (!mailEnabled || inFlight.has(enquiry.id)) return;
  inFlight.add(enquiry.id);
  try {
    await sendEnquiryEmail(enquiry);
    await record('UPDATE enquiries SET email_sent_at = NOW(), email_error = NULL WHERE id = $1', [enquiry.id]);
    console.log(`[mail] enquiry #${enquiry.id} emailed`);
  } catch (err) {
    console.error(`[mail] enquiry #${enquiry.id} not emailed (attempt ${attempt}):`, err.message);
    await record(
      'UPDATE enquiries SET email_attempts = email_attempts + 1, email_error = $2 WHERE id = $1',
      [enquiry.id, String(err.message).slice(0, 500)],
    );
    // without tracking columns there is no database retry, so retry from memory a few times
    const delays = [60_000, 5 * 60_000, 15 * 60_000];
    if (!tracking && attempt <= delays.length) {
      setTimeout(() => deliverEnquiry(enquiry, attempt + 1), delays[attempt - 1]).unref();
    }
  } finally {
    inFlight.delete(enquiry.id);
  }
}

// Every few minutes, send any recent enquiry whose email has not gone out yet
export function startEnquiryMailRetry() {
  if (!mailEnabled) return;
  const sweep = async () => {
    if (!tracking) return;
    try {
      const { rows } = await pool.query(
        `SELECT id, name, email, phone, company, oem_number, product_interest, message, created_at
           FROM enquiries
          WHERE email_sent_at IS NULL
            AND email_attempts < $1
            AND created_at > NOW() - INTERVAL '3 days'
          ORDER BY id
          LIMIT 20`,
        [MAX_ATTEMPTS],
      );
      for (const row of rows) await deliverEnquiry(row);
    } catch (err) {
      if (err.code === '42703') tracking = false;
      else console.error('[mail] retry check failed:', err.message);
    }
  };
  setTimeout(sweep, 15_000).unref(); // shortly after start: catches anything missed while stopped
  setInterval(sweep, RETRY_EVERY_MS).unref();
}
