import { Router } from 'express';
import { pool } from '../db.js';

const router = Router();
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Trim and limit the length of a text field
function clean(value, maxLength) {
  return typeof value === 'string' ? value.trim().slice(0, maxLength) : '';
}

// POST /api/enquiries  -> save a new enquiry
router.post('/', async (req, res) => {
  const body = req.body || {};

  // Honeypot: real users never fill the hidden "website" field, bots often do
  if (body.website) {
    return res.status(201).json({ ok: true });
  }

  const data = {
    name: clean(body.name, 120),
    email: clean(body.email, 255),
    phone: clean(body.phone, 30),
    company: clean(body.company, 160),
    product_interest: clean(body.product_interest, 160),
    message: clean(body.message, 3000),
  };

  const errors = {};
  if (!data.name) errors.name = 'Name is required';
  if (!EMAIL_RE.test(data.email)) errors.email = 'A valid email is required';
  if (!data.message) errors.message = 'Message is required';

  if (Object.keys(errors).length > 0) {
    return res.status(400).json({ ok: false, errors });
  }

  try {
    const { rows } = await pool.query(
      `INSERT INTO enquiries
         (name, email, phone, company, product_interest, message, ip_address, user_agent)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING id, created_at`,
      [
        data.name,
        data.email,
        data.phone || null,
        data.company || null,
        data.product_interest || null,
        data.message,
        req.ip || null,
        (req.get('user-agent') || '').slice(0, 500) || null,
      ]
    );

    res.status(201).json({ ok: true, id: rows[0].id });
  } catch (err) {
    console.error('[enquiries] insert failed:', err);
    res.status(500).json({ ok: false, error: 'Could not save your enquiry. Please try again.' });
  }
});

export default router;
