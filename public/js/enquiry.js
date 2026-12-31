const form = document.getElementById('enquiry-form');
const statusEl = document.getElementById('form-status');
const productField = document.getElementById('product_interest');
const submitBtn = form.querySelector('button[type="submit"]');

// Arriving from an "Enquire" button on the products page (e.g. ?product=European · Oil Seals – HCV):
// send that product along with the enquiry in a hidden field.
productField.value = (new URLSearchParams(location.search).get('product') || '').slice(0, 160);
document.getElementById('oem_number').value = (new URLSearchParams(location.search).get('oem') || '').slice(0, 100);

function setStatus(message, type) {
  statusEl.textContent = message;
  statusEl.className = `form-status ${type || ''}`;
}

function showFieldErrors(errors) {
  form.querySelectorAll('.field .error').forEach((el) => el.remove());
  Object.entries(errors).forEach(([field, message]) => {
    const input = form.elements[field];
    if (!input) return;
    const hint = document.createElement('span');
    hint.className = 'error';
    hint.textContent = message;
    input.closest('.field').appendChild(hint);
  });
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  showFieldErrors({});
  setStatus('Sending...', '');
  submitBtn.disabled = true;

  const payload = Object.fromEntries(new FormData(form));

  try {
    const res = await fetch('/api/enquiries', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));

    if (!res.ok) {
      showFieldErrors(data.errors || {});
      setStatus(data.error || 'Please check the highlighted fields.', 'error');
      return;
    }

    form.reset();
    setStatus('Thank you! Your enquiry has been received.', 'success');
  } catch (err) {
    setStatus('Network error. Please try again in a moment.', 'error');
  } finally {
    submitBtn.disabled = false;
  }
});
