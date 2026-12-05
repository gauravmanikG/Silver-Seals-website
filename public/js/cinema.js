// About page: film-style truck photo. Opens when it comes into view and follows the scroll.
const shot = document.querySelector('.a-cinema');
const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

if (shot && !calm && 'IntersectionObserver' in window) {
  shot.classList.add('is-ready');
  let visible = false;
  let waiting = false;

  const follow = () => {
    waiting = false;
    const box = shot.getBoundingClientRect();
    const progress = (innerHeight - box.top) / (innerHeight + box.height);
    shot.style.setProperty('--p', Math.min(1, Math.max(0, progress)).toFixed(4));
  };
  const request = () => {
    if (!visible || waiting) return;
    waiting = true;
    requestAnimationFrame(follow);
  };

  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (entry.intersectionRatio >= 0.35) shot.classList.add('is-on');
    if (!visible) shot.classList.remove('is-on'); // plays again on the next visit
    request();
  }, { threshold: [0, 0.35] }).observe(shot);

  addEventListener('scroll', request, { passive: true });
  addEventListener('resize', request);
  follow();
}
