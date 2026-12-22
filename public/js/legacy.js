// Fill the timeline's centre line as the visitor scrolls past it
const journey = document.querySelector('.journey');

if (journey) {
  const update = () => {
    const box = journey.getBoundingClientRect();
    // 0 when the line's top reaches the middle of the screen, 1 when its bottom does
    const progress = (window.innerHeight / 2 - box.top) / box.height;
    journey.style.setProperty('--progress', Math.min(1, Math.max(0, progress)));
  };
  window.addEventListener('scroll', update, { passive: true });
  window.addEventListener('resize', update);
  update();
}

// "Where we are today" cards: a soft light follows the pointer
document.querySelectorAll('.tcard').forEach((card) => {
  card.addEventListener('pointermove', (e) => {
    const box = card.getBoundingClientRect();
    card.style.setProperty('--mx', `${e.clientX - box.left}px`);
    card.style.setProperty('--my', `${e.clientY - box.top}px`);
  });
});

// ...and the big numbers count up the first time they are seen
if ('IntersectionObserver' in window && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
  const counter = new IntersectionObserver((entries) => {
    entries.filter((entry) => entry.isIntersecting).forEach(({ target }) => {
      counter.unobserve(target);
      const end = Number(target.textContent.replace(/,/g, ''));
      const start = performance.now();
      const step = (now) => {
        const t = Math.min(1, Math.max(0, (now - start) / 1400));
        target.textContent = Math.round(end * (1 - (1 - t) ** 3)).toLocaleString('en-US');
        if (t < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    });
  }, { threshold: 0.6 });
  document.querySelectorAll('[data-count]').forEach((el) => counter.observe(el));
}
