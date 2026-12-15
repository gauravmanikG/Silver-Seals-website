// "Industries we serve": one panel is open at a time.
// It moves on by itself while on screen, until the visitor touches it.
// Clicking a panel that is already open follows its link (the Products page, filtered to that industry).
// With a mouse, hovering opens a panel, so one click goes straight through;
// on a touch screen the first tap opens the panel and a second tap follows the link.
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
  const activate = (panel) => {
    touched = true;
    stop();
    if (!panel.classList.contains('is-open')) open(panel);
  };

  panels.forEach((panel) => {
    const link = panel.querySelector('.ind-body a');
    let wasOpen = false;

    panel.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') activate(panel); });
    panel.addEventListener('focusin', () => activate(panel));
    // remember the state before this press: tapping a button focuses it, which opens the panel
    panel.addEventListener('pointerdown', () => { wasOpen = panel.classList.contains('is-open'); });
    panel.addEventListener('click', (e) => {
      const keyboard = e.detail === 0; // Enter or Space on the panel's button
      if (e.target.closest('a')) return; // the link itself works on its own
      if (link && (wasOpen || keyboard) && panel.classList.contains('is-open')) {
        if (e.ctrlKey || e.metaKey || e.button === 1) window.open(link.href, '_blank');
        else location.href = link.href;
        return;
      }
      activate(panel);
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
