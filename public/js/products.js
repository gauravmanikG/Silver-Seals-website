// Products page: highlights the current industry in the sticky bar while scrolling.
// (The fade-in of "reveal" elements is handled by js/main.js.)
const tabs = [...document.querySelectorAll('.p-tabs a')];
const bar = document.querySelector('.p-tabs');

const spy = new IntersectionObserver((entries) => {
  entries.forEach((e) => {
    if (!e.isIntersecting) return;
    tabs.forEach((a) => {
      const on = a.dataset.for === e.target.id; // false for all outside the industries
      a.classList.toggle('on', on);
      if (on) bar.scrollTo({ left: a.offsetLeft - 24, behavior: 'smooth' });
    });
  });
}, { rootMargin: '-45% 0px -50% 0px' });
// other sections are watched too, so no industry stays highlighted once you scroll past them
document.querySelectorAll('main > section').forEach((s) => spy.observe(s));

const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

// seal cards: a soft light follows the pointer
document.querySelectorAll('.p-card').forEach((card) => {
  card.addEventListener('pointermove', (e) => {
    const box = card.getBoundingClientRect();
    card.style.setProperty('--x', `${e.clientX - box.left}px`);
    card.style.setProperty('--y', `${e.clientY - box.top}px`);
  });
});

// seal name on an industry photo: jump to its card and flash it
document.querySelectorAll('.p-fits a').forEach((link) => {
  link.addEventListener('click', (e) => {
    e.preventDefault();
    const card = document.querySelector(link.getAttribute('href'));
    card.classList.add('is-visible');
    card.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'center' });
    card.classList.remove('flash');
    void card.offsetWidth; // restart the animation
    card.classList.add('flash');
  });
});

