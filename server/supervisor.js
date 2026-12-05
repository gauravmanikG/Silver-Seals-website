// Keeps the website up: runs server/index.js and starts it again whenever it stops
// unexpectedly (crash, out of memory, killed). No extra packages needed.
//   npm start          -> runs this supervisor (use this in production)
//   npm run start:direct -> runs the server without it
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const serverFile = path.join(path.dirname(fileURLToPath(import.meta.url)), 'index.js');
const MIN_DELAY = 1000;   // first restart after 1 s
const MAX_DELAY = 30_000; // if it keeps failing (e.g. port busy), wait up to 30 s between tries
const STABLE_AFTER = 60_000; // a run that lasted a minute counts as healthy: reset the delay

let child = null;
let delay = MIN_DELAY;
let stopping = false;

function stamp() {
  return new Date().toISOString();
}

function start() {
  const startedAt = Date.now();
  child = spawn(process.execPath, [serverFile], { stdio: 'inherit', env: process.env });
  console.log(`[supervisor ${stamp()}] website started (pid ${child.pid})`);

  child.on('exit', (code, signal) => {
    child = null;
    if (stopping) return process.exit(0);
    if (Date.now() - startedAt > STABLE_AFTER) delay = MIN_DELAY;
    console.error(`[supervisor ${stamp()}] website stopped (code ${code}, signal ${signal}); restarting in ${delay / 1000}s`);
    setTimeout(start, delay);
    delay = Math.min(delay * 2, MAX_DELAY);
  });
  child.on('error', (err) => {
    console.error(`[supervisor ${stamp()}] could not start the website:`, err.message);
  });
}

// When the supervisor itself is asked to stop, stop the website cleanly and do not restart it
function stop() {
  if (stopping) return;
  stopping = true;
  if (!child) return process.exit(0);
  child.kill('SIGTERM');
  setTimeout(() => { child?.kill('SIGKILL'); process.exit(0); }, 12_000).unref();
}
process.on('SIGINT', stop);
process.on('SIGTERM', stop);

start();
