// About page: "The meaning in our mark". Plays through the three parts of the logo mark
// (red oil, sealing point, grey protection), then returns to the complete symbol.
// Copy for each step lives in about.html (data-kicker / data-title / data-text on each button).
// Visitors can click a step to take control; autoplay then stops.

const section = document.getElementById('mark-meaning');

if (section) {
  const stage = section.querySelector('.mm-stage');
  const card = stage.querySelector('.mm-card');
  const cardKicker = card.querySelector('.mm-kicker');
  const cardTitle = card.querySelector('.mm-title');
  const cardText = card.querySelector('.mm-text');
  const buttons = [...section.querySelectorAll('.mm-steps button[data-step]')];
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // The complete symbol is the first state; then each step in button order, then back to the start
  const ORDER = ['intro', ...buttons.map((b) => b.dataset.step)];
  const INTRO_SECONDS = 3.2;
  const STEP_SECONDS = 3.4;

  const intro = {
    kicker: cardKicker.textContent,
    title: cardTitle.textContent,
    text: cardText.textContent,
  };

  let index = 0;
  let timer = null;
  let manual = false;
  let started = false;

  function show(state) {
    stage.dataset.state = state;
    const button = buttons.find((b) => b.dataset.step === state);
    buttons.forEach((b) => b.setAttribute('aria-pressed', String(b === button)));

    const content = button
      ? { kicker: button.dataset.kicker, title: button.dataset.title, text: button.dataset.text }
      : intro;
    cardKicker.textContent = content.kicker;
    cardTitle.textContent = content.title;
    cardText.textContent = content.text;

    // restart the small fade-in on the card
    card.classList.remove('is-swap');
    void card.offsetWidth;
    card.classList.add('is-swap');
  }

  function schedule() {
    clearTimeout(timer);
    if (manual || reduceMotion) return;
    timer = setTimeout(() => {
      index = (index + 1) % ORDER.length;
      show(ORDER[index]);
      schedule();
    }, index === 0 ? INTRO_SECONDS * 1000 : STEP_SECONDS * 1000);
  }

  function start() {
    if (started) return;
    started = true;
    stage.classList.add('is-built'); // parts slide into place
    schedule();
  }

  buttons.forEach((button) => {
    button.addEventListener('click', () => {
      manual = true;
      clearTimeout(timer);
      index = ORDER.indexOf(button.dataset.step);
      show(button.dataset.step);
    });
  });

  show('intro');

  if (reduceMotion) {
    // No movement: show the finished mark, and let visitors choose a step if they want
    stage.classList.add('is-built');
  } else if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) {
        observer.disconnect();
        start();
      }
    }, { threshold: 0.35 });
    observer.observe(stage);
  } else {
    start();
  }
}
