// Sending email from Cloudflare Workers.
import tls from 'node:tls';
import nodemailer from 'nodemailer';

// Nodemailer looks up the mail server's IP address and connects to that, which fails the certificate
// check on Workers. So the encrypted connection is opened here, by name, and handed to Nodemailer.
function openByName(host, port, done) {
  const socket = tls.connect({ host, port, servername: host });
  const timer = setTimeout(() => finish(new Error('the mail server did not answer')), 15_000);
  const failed = (err) => finish(err);
  let finished = false;
  function finish(err) {
    if (finished) return;
    finished = true;
    clearTimeout(timer);
    socket.off('error', failed);
    if (!err) return done(null, { connection: socket, secured: true });
    socket.on('error', () => {}); // already reported
    socket.destroy();
    done(err);
  }
  socket.on('error', failed);
  socket.once('secureConnect', () => finish());
}

export function mailer(env) {
  if (!env.SMTP_USER || !env.SMTP_PASS) throw new Error('SMTP_USER / SMTP_PASS are not set');
  const host = env.SMTP_HOST || 'smtp.gmail.com';
  const port = Number(env.SMTP_PORT) || 465;
  const secure = port === 465;
  return nodemailer.createTransport({
    host, port, secure,
    auth: { user: env.SMTP_USER, pass: env.SMTP_PASS },
    connectionTimeout: 15_000, greetingTimeout: 15_000, socketTimeout: 30_000,
    ...(secure && { getSocket: (options, done) => openByName(host, port, done) }),
  });
}
