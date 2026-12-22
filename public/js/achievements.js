const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// certificate frames tilt towards the mouse
if (!calm && window.matchMedia('(pointer: fine)').matches) {
  document.querySelectorAll('.cert-view').forEach((frame) => {
    frame.addEventListener('pointermove', (event) => {
      const box = frame.getBoundingClientRect();
      const x = (event.clientX - box.left) / box.width - 0.5;
      const y = (event.clientY - box.top) / box.height - 0.5;
      frame.style.setProperty('--rx', `${-y * 10}deg`);
      frame.style.setProperty('--ry', `${x * 10}deg`);
    });
    frame.addEventListener('pointerleave', () => {
      frame.style.removeProperty('--rx');
      frame.style.removeProperty('--ry');
    });
  });
}

// tell the see-through header when a light section is behind it
const header = document.querySelector('.site-header');
const lightSections = document.querySelectorAll('.a-light');
function matchHeaderToBackground() {
  const middle = header.offsetHeight / 2;
  header.classList.toggle('on-light', [...lightSections].some((section) => {
    const box = section.getBoundingClientRect();
    return box.top <= middle && box.bottom > middle;
  }));
}
window.addEventListener('scroll', matchHeaderToBackground, { passive: true });
window.addEventListener('resize', matchHeaderToBackground);
matchHeaderToBackground();

