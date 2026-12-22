// Shared behaviour for every page

// ---------- Feature switch ----------
// The 3D gallery is hidden from visitors for now. To show it again, set this to true
// here AND in server/index.js (SHOW_GALLERY). Its code stays in gallery.html / js/gallery.js.
const SHOW_GALLERY = false;
if (!SHOW_GALLERY) {
  document.querySelectorAll('.feature-gallery').forEach((el) => el.remove());
}

// Mobile menu toggle
const navToggle = document.querySelector('.nav-toggle');
const siteNav = document.querySelector('.site-nav');
if (navToggle && siteNav) {
  navToggle.addEventListener('click', () => siteNav.classList.toggle('open'));
}

// Highlight the current page in the menu
document.querySelectorAll('.site-nav a').forEach((link) => {
  if (link.getAttribute('href') === location.pathname) link.classList.add('active');
});

// Footer year
const yearEl = document.getElementById('year');
if (yearEl) yearEl.textContent = new Date().getFullYear();

// Banner: plays video 1, then video 2, then repeats. Visitors can also swipe,
// drag with the mouse, scroll sideways, use the arrow keys or click the bars.
const bannerTrack = document.querySelector('.banner-track');
const BANNER_SPEED = 2; // 1 = normal speed, 2 = twice as fast

if (bannerTrack) {
  const videos = [...bannerTrack.querySelectorAll('video')];
  const dotBox = document.querySelector('.banner-dots');
  let current = -1;
  let endTimer = null;
  const END_CARD_AT = 12.5; // seconds into the 2nd video: just before its baked-in text appears

  // move the row of slides; the scroll listener below then starts that video
  const goTo = (index) => {
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const next = (index + videos.length) % videos.length;
    bannerTrack.scrollTo({ left: next * bannerTrack.clientWidth, behavior: calm ? 'auto' : 'smooth' });
  };

  const dots = videos.map((video, i) => {
    const dot = document.createElement('button');
    dot.type = 'button';
    dot.setAttribute('aria-label', `Show video ${i + 1}`);
    dot.addEventListener('click', () => goTo(i));
    dotBox.append(dot);
    return dot;
  });

  const activate = (index) => {
    if (index === current) return;
    current = index;
    clearTimeout(endTimer);
    document.querySelectorAll('.banner-end').forEach((card) => card.classList.remove('show'));
    videos.forEach((video, i) => {
      dots[i].setAttribute('aria-current', i === index);
      if (i === index) {
        video.currentTime = 0;
        video.play().catch(() => {}); // autoplay can be blocked until the user interacts
      } else {
        video.pause();
      }
    });
  };

  videos.forEach((video) => {
    video.defaultPlaybackRate = BANNER_SPEED; // kept if the video reloads
    video.playbackRate = BANNER_SPEED;
    video.addEventListener('ended', () => goTo(current + 1));
    // a video with an end card stops early and fades the card in; then the banner moves on
    const card = video.parentElement.querySelector('.banner-end');
    if (card) {
      const watch = () => {
        if (video.paused) return;
        if (video.currentTime >= END_CARD_AT) {
          video.pause();
          card.classList.add('show');
          endTimer = setTimeout(() => goTo(current + 1), 3500);
          return;
        }
        requestAnimationFrame(watch);
      };
      video.addEventListener('play', () => requestAnimationFrame(watch));
    }
  });

  bannerTrack.addEventListener('scroll', () => {
    activate(Math.round(bannerTrack.scrollLeft / bannerTrack.clientWidth));
  }, { passive: true });

  // touch screens and trackpads swipe natively; this adds dragging with a mouse
  let dragStart = null;
  bannerTrack.addEventListener('pointerdown', (event) => {
    if (event.pointerType !== 'mouse' || event.button !== 0) return;
    event.preventDefault();
    dragStart = event.clientX;
    bannerTrack.setPointerCapture(event.pointerId);
  });
  bannerTrack.addEventListener('pointerup', (event) => {
    if (dragStart === null) return;
    const moved = event.clientX - dragStart;
    dragStart = null;
    // no wrapping here: right-to-left shows the next video, left-to-right the previous one
    const next = current + (moved < 0 ? 1 : -1);
    if (Math.abs(moved) > 60 && next >= 0 && next < videos.length) goTo(next);
  });

  bannerTrack.addEventListener('keydown', (event) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    goTo(current + (event.key === 'ArrowRight' ? 1 : -1));
  });

  // keep the same video in place when the window changes size
  window.addEventListener('resize', () => {
    bannerTrack.scrollLeft = current * bannerTrack.clientWidth;
  });

  bannerTrack.scrollLeft = 0;
  activate(0);
}

// Scroll reveal: elements with class "reveal" fade up as they enter the screen.
// The hidden state is only applied when this script runs (html.js), so the page
// still shows everything if JavaScript is off.
document.documentElement.classList.add('js');
const revealItems = document.querySelectorAll('.reveal');
if ('IntersectionObserver' in window && revealItems.length) {
  const observer = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.classList.add('is-visible');
        observer.unobserve(entry.target);
      }
    });
  }, { threshold: 0.15, rootMargin: '0px 0px -40px 0px' });
  revealItems.forEach((el) => observer.observe(el));
} else {
  revealItems.forEach((el) => el.classList.add('is-visible'));
}

// Home and About: give the transparent header a background after scrolling past the top area
const homeBanner = document.querySelector('.home-page .banner, .about-page .a-hero');
const siteHeader = document.querySelector('.site-header');
if (homeBanner && siteHeader) {
  const updateHeader = () => {
    siteHeader.classList.toggle('solid', window.scrollY > homeBanner.offsetHeight - siteHeader.offsetHeight);
  };
  window.addEventListener('scroll', updateHeader, { passive: true });
  window.addEventListener('resize', updateHeader);
  updateHeader();
}
