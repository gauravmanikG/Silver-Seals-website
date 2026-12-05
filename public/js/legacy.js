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
