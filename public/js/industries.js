// "Industries we serve": one panel is open at a time.
// It moves on by itself while on screen, until the visitor touches it.
const row = document.querySelector('.ind-row');

if (row) {
  const panels = [...row.querySelectorAll('.ind')];
  let timer = null;
  let touched = false;

  const open = (panel) => {
    panels.forEach((item) => {
      item.classList.toggle('is-open', item === panel);
      item.querySelector('button').setAttribute('aria-expanded', item === panel);
    });
  };
  const stop = () => {
    clearInterval(timer);
    timer = null;
  };

  panels.forEach((panel) => {
    ['pointerenter', 'focusin', 'click'].forEach((type) => {
      panel.addEventListener(type, () => {
        touched = true;
        stop();
        if (!panel.classList.contains('is-open')) open(panel);
      });
    });
  });
  open(panels[0]);

  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const wide = window.matchMedia('(min-width: 961px)');
  new IntersectionObserver(([entry]) => {
    stop();
    if (!entry.isIntersecting || touched || calm || !wide.matches) return;
    timer = setInterval(() => {
      const current = panels.findIndex((item) => item.classList.contains('is-open'));
      open(panels[(current + 1) % panels.length]);
    }, 4500);
  }, { threshold: 0.5 }).observe(row);
}
