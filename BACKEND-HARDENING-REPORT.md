# Backend hardening report

> **Update 2026-12-30:** the website no longer uses a database; enquiries are only emailed. The database points below are history.

**Website:** Silver Seals (Node.js + Express + PostgreSQL)
**Date:** 2 December 2026
**Goal:** nothing should be able to stop or take down the backend.

## Summary

| # | Risk | Before | After | Tested |
|---|------|--------|-------|--------|
| 1 | Database restarts or drops a connection | **The whole website crashed** (process exited) | Logged; the site keeps running and reconnects by itself | Yes: old setup exited with code 1, new server kept the same process |
| 2 | Any crash at all | Site stayed down until someone ran `npm start` again | Supervisor restarts it automatically | Yes: killed the process, back up in **1.4 s** |
| 3 | Database slow or unreachable | Requests could wait forever; 10 stuck requests blocked every API call | Gives up after 5 s (connect) / 10–12 s (query) with a clear error | Yes: pages 200 OK, API answered in ~3 s |
| 4 | Enquiry form spam | Unlimited submissions; could fill the database and use up connections | 5 enquiries per 10 minutes per visitor; 60 API calls per minute | Yes: 6th attempt got 429 with a friendly message |
| 5 | Health check hammered | Every call used a database connection | Database answer reused for 10 s | Yes |
| 6 | Slow "drip-feed" connections (slowloris) | No limit; connections could pile up | Headers must arrive within 20 s, the whole request within 30 s | Config |
| 7 | Stop / restart mid-request | Requests in progress were cut off | Finishes them, closes DB connections, then exits (max 10 s) | Config |
| 8 | Bandwidth / load | Text files sent uncompressed; no caching rules | Gzip for HTML/CSS/JS (e.g. style.css 13.7 KB → 4.0 KB, **71% smaller**); browser caching | Yes |
| 9 | Broken requests (bad JSON) | Returned 500 "server error" | Returns 400 "request could not be understood" | Yes |
| 10 | Behind a proxy, all visitors share one IP | Not configurable | `TRUST_PROXY=1` setting | n/a |

No new packages were installed. Everything uses Node.js and the packages the site already had.

## What was changed, and what it does

### 1. Database connection drops no longer crash the site (`server/db.js`)
**Before:** the database pool had no `error` handler. When PostgreSQL restarts, or a network blip closes an idle connection, Node treats it as an unhandled error and **stops the whole process**. Every page goes down, not only the enquiry form. This was the most serious gap.
**After:** `pool.on('error')` logs the problem (`[db] idle connection lost (the website keeps running)`). The pool discards that connection and opens a new one on the next query.
**Proof:** I cut the site's database connection on purpose (only user `silver_app` on database `silver_muller`; the ERP database was not touched).
- Old settings: process died with `Unhandled 'error' event`, exit code 1.
- New server: same process ID before and after, and `/api/health` reported `connected` again.

### 2. Database timeouts (`server/db.js`)
**Before:** no timeouts. A hung database meant hung requests, and once all 10 connections were stuck, every API request waited forever.
**After:**
- Connect timeout: 5 s
- Query cancelled by PostgreSQL after 10 s; app stops waiting at 12 s
- Idle connections closed after 30 s (so stale ones never build up)
- TCP keep-alive on

All values can be changed in `.env` (see `.env.example`).
**Effect:** with the database unreachable, pages still load (200 OK in 12–70 ms). The health check answers `503 database not connected` and the enquiry form answers "Could not save your enquiry. Please try again." within about 3 seconds instead of hanging.

### 3. Automatic restart (`server/supervisor.js`, `package.json`)
**Before:** `npm start` ran the server directly. If it ever stopped, the site was down until someone noticed.
**After:** `npm start` now runs a small supervisor that starts the website and **restarts it automatically** if it stops for any reason (crash, out of memory, killed). Restarts start at 1 s and back off up to 30 s if it keeps failing (for example, the port is busy). The delay resets after a healthy minute. Stopping the supervisor (Ctrl+C) stops the site cleanly without restarting.
`npm run start:direct` still runs the server without the supervisor, if ever needed.
**Proof:** I killed the website process; it was serving pages again **1.4 s** later under a new process ID.

### 4. Process safety net (`server/index.js`)
- **Unhandled promise rejections:** logged; the site keeps running.
- **Uncaught exceptions:** logged, then a clean exit. The supervisor starts a fresh copy within about a second. (Continuing after an uncaught exception is unsafe because the app may be in a broken state, so a fast clean restart is the reliable choice.)
- **Port already in use at startup:** a clear message instead of a stack trace.

### 5. Rate limiting (`server/rateLimit.js`)
**Before:** anyone could submit the enquiry form or call the API as fast as they liked.
**After:**
- Enquiries: **5 per 10 minutes** per visitor. The visitor sees: *"You have sent several enquiries in a short time. Please wait a few minutes and try again."*
- All `/api` routes: **60 per minute** per visitor.
- Memory use is capped (expired entries are swept; at most 50,000 tracked IPs).

**Proof:** 7 rapid empty submissions gave `400 ×5` and then `429 ×2` (empty submissions are rejected before the database, so nothing was saved).

### 6. Health check caching (`server/index.js`)
`/api/health` now reuses its database answer for 10 s and returns `503` (not `500`) when the database is down. Uptime monitors can poll it freely without using database connections.

### 7. Connection timeouts (`server/index.js`)
`headersTimeout` 20 s, `requestTimeout` 30 s, `keepAliveTimeout` 65 s. Slow or deliberately dripping connections are cut off instead of piling up. The keep-alive value also avoids random 502 errors behind a proxy.

### 8. Clean shutdown (`server/index.js`)
On stop or restart, the server stops accepting new connections, finishes requests in progress, closes database connections and exits. It never waits more than 10 s.

### 9. Compression and caching (`server/compress.js`, `server/index.js`)
- HTML, CSS, JS, JSON and SVG are sent gzip-compressed, and each file is compressed once and kept in memory until it changes. Home page 23.8 KB → 4.2 KB; style.css 13.7 KB → 4.0 KB.
- Browser caching:
  - Pages: always revalidated, so updates show at once (unchanged pages answer `304` with no body).
  - CSS/JS: 10 minutes.
  - Images, videos and logos (`/assets`): 1 day.
- Video seeking (range requests) still works (`206`).

**Effect:** less data per visit and fewer repeat downloads, so the server handles more visitors with the same machine.

### 10. Smaller fixes
- Bad JSON or oversized requests now return `400`/`413` with a short message instead of a generic `500`. Real server errors are still logged.
- Security headers on every response: `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy`. The `X-Powered-By: Express` header is removed.
- Tried path tricks such as `/..%2f.env` and `/.env`: all return 404 and the `.env` file is never exposed.
- The startup message now says "Silver Seals".

## Files

| File | Change |
|------|--------|
| `server/db.js` | Error handler, timeouts, keep-alive |
| `server/index.js` | Safety net, rate limits, health cache, timeouts, clean shutdown, compression, caching, headers |
| `server/supervisor.js` | **New**: automatic restart |
| `server/rateLimit.js` | **New**: rate limiter |
| `server/compress.js` | **New**: gzip for text files |
| `package.json` | `start` uses the supervisor; `start:direct` added |
| `.env.example` | Documents `TRUST_PROXY` and the database timeout settings |

## Still worth doing when you deploy

These depend on the hosting, so they can't be fully done in code:
1. **Start the site when the machine boots.** The supervisor restarts the website, but something must start `npm start` after a reboot: Windows Task Scheduler ("At startup"), a Windows service (e.g. NSSM), or systemd/PM2 on Linux.
2. **If the site is behind a proxy or CDN** (Nginx, IIS, Cloudflare, Render…), set `TRUST_PROXY=1` in `.env`. Otherwise every visitor looks like the same IP and the 5-enquiry limit would apply to everyone together.
3. **Database backups and uptime monitoring.** Point a monitor (e.g. UptimeRobot) at `/api/health`.
4. **Rate limits reset on restart and are per server.** That's fine for one server; with several servers behind a load balancer, a shared store (e.g. Redis) would be needed.
