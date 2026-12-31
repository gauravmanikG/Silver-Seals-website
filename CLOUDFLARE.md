# Going live on Cloudflare (free plan)

Everything in `public/` is served as plain static files. One small Worker (`worker/index.js`) makes the
OEM number pages, sends the enquiry emails and handles the customer login.

## First time

1. Create a free account at cloudflare.com, then sign in from this folder: `npx wrangler login`
2. Publish: `npm run deploy`. It prints a test address ending in `.workers.dev`.
3. Store the secrets (each command asks for the value; copy them from `.env`):
   ```
   npx wrangler secret put SMTP_PASS
   npx wrangler secret put PORTAL_EMAIL
   npx wrangler secret put PORTAL_PASSWORD
   npx wrangler secret put SESSION_SECRET
   ```
4. Check the test address, and send one enquiry from it.
5. Domain: add silverseals.com to Cloudflare. **Before changing the nameservers, check that Cloudflare copied
   every DNS record, above all the Google mail ones** (MX `smtp.google.com`, the SPF and verification TXT
   records, and any DKIM record). If they are missing, company email stops.
   Then: Workers & Pages > silver-seals > Settings > Domains & Routes > Add custom domain.
6. In Google Search Console, submit `sitemap.xml` and `sitemap-oem.xml`.

## Later

- After any change: `npm run deploy`. Preview first with `npm run preview` (http://localhost:8787).
- Undo the last release: `npx wrangler rollback`

## Free plan limits

- Static files: free and unlimited; at most 20,000 files (now about 7,500) of 25 MB each.
- Worker: 100,000 requests a day (OEM pages, searches, enquiries, login, unknown addresses).
