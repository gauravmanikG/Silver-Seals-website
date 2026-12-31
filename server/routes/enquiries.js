import { Router } from 'express';
import { sendEnquiryEmail } from '../mailer.js';
import { NOT_SENT, readEnquiry } from '../../shared/enquiry.js';

const router = Router();

// POST /api/enquiries  -> email a new enquiry to sales
router.post('/', async (req, res) => {
  const body = req.body || {};
  // Honeypot: real users never fill the hidden "website" field, bots often do
  if (body.website) return res.status(201).json({ ok: true });

  const { data, errors } = readEnquiry(body);
  if (errors) return res.status(400).json({ ok: false, errors });

  // Nothing is stored, so the visitor only sees "thank you" once the mail server has accepted the email
  try {
    await sendEnquiryEmail(data);
    res.status(201).json({ ok: true });
  } catch (err) {
    console.error('[enquiries] email not sent:', err.message);
    res.status(502).json({ ok: false, error: NOT_SENT });
  }
});

export default router;
