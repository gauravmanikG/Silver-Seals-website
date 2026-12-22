// Login form and OEM number search
const $ = (id) => document.getElementById(id);
const status = $('portal-status');
const say = (text, isError = false) => {
  status.textContent = text;
  status.className = `form-status${isError ? ' error' : ''}`;
};

async function call(url, options) {
  const res = await fetch(url, options).catch(() => null);
  const data = await res?.json().catch(() => null);
  return { status: res?.status, ...(data || { ok: false, error: 'Could not reach the server. Please try again.' }) };
}

$('login-form')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const button = e.target.querySelector('button');
  button.disabled = true;
  say('Checking...');
  const reply = await call('/api/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: $('email').value, password: $('password').value }),
  });
  if (reply.ok) return location.assign('/parts');
  button.disabled = false;
  say(reply.error, true);
});

$('search-form')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const oem = $('oem').value.trim();
  if (!oem) return;
  $('results').replaceChildren();
  say('Searching...');
  const reply = await call(`/api/parts?oem=${encodeURIComponent(oem)}`);
  if (reply.status === 401) return location.assign('/login');
  if (!reply.ok) return say(reply.error, true);
  if (!reply.results.length) return say(`No part found for "${oem}". Check the number, or send us an enquiry.`);
  say(`${reply.results.length} result${reply.results.length > 1 ? 's' : ''} for "${oem}"`);
  $('results').replaceChildren(...reply.results.map((record) => {
    const list = document.createElement('dl');
    list.className = 'portal-part';
    record.forEach(([name, value]) => {
      const item = document.createElement('div');
      const dt = document.createElement('dt');
      const dd = document.createElement('dd');
      dt.textContent = name;
      dd.textContent = value;
      item.append(dt, dd);
      list.append(item);
    });
    return list;
  }));
});

$('logout')?.addEventListener('click', async () => {
  await call('/api/logout', { method: 'POST' });
  location.assign('/login');
});
