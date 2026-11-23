/**
 * Dwell Eye: minimal, non-invasive marketing enhancements.
 *
 * Existing React markup, styling, controls, app routes and tracking are untouched.
 * We only hide/show existing marketing sections; top menu markup isn't replaced.
 * No framework dependency or third-party package is added.
 */
(() => {
  'use strict';

  const VIEWS = ['home', 'features', 'how-it-works', 'who-it-helps', 'stories', 'pricing', 'contact'];
  const SECTION_TESTS = {
    features:      ['.dw-feature-grid'],
    'how-it-works': ['.dw-how-content', '.dw-steps'],
    'who-it-helps': ['.dw-audience-grid'],
    stories:       ['.dw-story-grid'],
    pricing:       ['.dw-pricing-grid'],
    contact:       ['.dw-contact-grid', '.dw-contact-form'],
  };
  const heroPhrases = [
    'Hello! My eyes can help me type.',
    'Look, it\u2019s possible.',
    'I want to communicate.',
    'Dwell Eye gives words a voice.'
  ];

  function keyFromLabel(input) {
    const label = String(input || '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
    if (!label) return null;
    if (/^(home|back to home)$/.test(label)) return 'home';
    if (label.includes('features') || label === 'feature') return 'features';
    if (label.includes('how it works') || label.includes('how dwell eye works')) return 'how-it-works';
    if (label.includes('who it helps') || label.includes('who we help') || label.includes('who it is for')) return 'who-it-helps';
    if (label.includes('stories') || label.includes('our story') || label.includes('real stories')) return 'stories';
    if (label.includes('pricing') || label.includes('plans')) return 'pricing';
    if (label.includes('contact') || label.includes('get in touch')) return 'contact';
    return null;
  }

  function viewFromURL() {
    // Hash routes don't require server rewrites on Vercel or GitHub Pages.
    const raw = decodeURIComponent(location.hash.replace(/^#\/?/, '').trim()).toLowerCase();
    return VIEWS.includes(raw) ? raw : 'home';
  }

  function routeURL(view) {
    return `${location.pathname}${location.search}${view === 'home' ? '' : '#'+view}`;
  }

  function scrollArea(site) {
    return site.closest('.dw-page-container') || document.scrollingElement;
  }

  function findMarketingSections(site) {
    // Only outermost marketing sections, never nested cards or app sections.
    const all = Array.from(site.querySelectorAll('.dw-section'))
      .filter(el => !el.parentElement?.closest('.dw-section'));
    const result = new Map();
    all.forEach(section => {
      for (const [key, selectors] of Object.entries(SECTION_TESTS)) {
        if (selectors.some(selector => section.matches(selector) || !!section.querySelector(selector))) {
          result.set(key, section);
          break;
        }
      }
    });
    return { all, result };
  }

  function showView(site, view, shouldScroll = true) {
    const { all, result } = findMarketingSections(site);
    const next = VIEWS.includes(view) && (view === 'home' || result.has(view)) ? view : 'home';
    const hero = site.querySelector('.dw-hero');
    const slimlines = site.querySelectorAll('.dw-slimline');
    if (hero) hero.classList.toggle('dw-view-hidden', next !== 'home');
    slimlines.forEach(node => node.classList.toggle('dw-view-hidden', next !== 'home'));
    all.forEach(section => section.classList.toggle('dw-view-hidden', result.get(next) !== section));

    // Maintain styling and accessibility on the ORIGINAL top menu buttons.
    site.querySelectorAll('.dw-site-links button, .dw-mobile-nav button').forEach(button => {
      if (keyFromLabel(button.textContent) === next) button.setAttribute('aria-current', 'page');
      else button.removeAttribute('aria-current');
    });

    // No forced layout changes; scroll to top of the original marketing viewport.
    if (shouldScroll) {
      const scroller = scrollArea(site);
      if (scroller && 'scrollTop' in scroller) scroller.scrollTop = 0;
      if (window.scrollY > 0) window.scrollTo({ top: 0, behavior: 'instant' });
    }
    document.title = next === 'home' ? 'Dwell Eye | Look, It\u2019s Possible' :
      `${next.split('-').map(w => w[0].toUpperCase() + w.slice(1)).join(' ')} | Dwell Eye`;
    site.dataset.dwActiveView = next;
    return next;
  }

  function useCompleteWhoItHelpsArtwork(site) {
    const photo = site.querySelector('.dw-audience-photo img');
    if (!photo) return;
    const completeImage = '/assets/dw-who-it-helps-full.png';
    if (photo.getAttribute('src') !== completeImage) {
      photo.setAttribute('src', completeImage);
    }
  }

  function addTypingToExistingPhoto(site) {
    const frame = site.querySelector('.dw-hero-image-frame');
    if (!frame || frame.querySelector('.dw-hero-type-overlay')) return;
    const overlay = document.createElement('div');
    overlay.className = 'dw-hero-type-overlay';
    overlay.setAttribute('aria-hidden', 'true');
    const label = document.createElement('span');
    label.className = 'dw-hero-type-label';
    label.textContent = 'DWELL EYE · LIVE TYPING';
    const line = document.createElement('span');
    line.className = 'dw-hero-type-line';
    const typed = document.createElement('span');
    const caret = document.createElement('span');
    caret.className = 'dw-hero-type-caret';
    line.append(typed, caret);
    overlay.append(label, line);
    frame.append(overlay); // Existing photo, border, positioning and note stay the same.

    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      typed.textContent = heroPhrases[0];
      return;
    }
    let phraseIndex = 0;
    let length = 0;
    let deleting = false;
    function tick() {
      if (!overlay.isConnected) return;
      const phrase = heroPhrases[phraseIndex];
      length += deleting ? -1 : 1;
      typed.textContent = phrase.slice(0, length);
      let delay = deleting ? 33 : 70;
      if (length >= phrase.length && !deleting) {
        deleting = true;
        delay = 1900;
      } else if (length <= 0 && deleting) {
        deleting = false;
        phraseIndex = (phraseIndex + 1) % heroPhrases.length;
        delay = 550;
      }
      window.setTimeout(tick, delay);
    }
    tick();
  }

  let observedSite = null;
  let scheduled = false;
  function refresh() {
    scheduled = false;
    const site = document.querySelector('.dw-site');
    if (!site) { observedSite = null; return; }
    const newSite = site !== observedSite;
    observedSite = site;
    useCompleteWhoItHelpsArtwork(site);
    addTypingToExistingPhoto(site);
    // If React has rerendered any sections, restore the active view safely.
    showView(site, viewFromURL(), newSite);
  }
  function scheduleRefresh() {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(refresh);
  }

  // Click ONLY the original navigation controls. App buttons remain untouched.
  document.addEventListener('click', event => {
    const site = event.target?.closest?.('.dw-site');
    if (!site) return;
    const button = event.target.closest('button');
    if (!button) return;
    const inNav = button.matches('.dw-brand-button') ||
      !!button.closest('.dw-site-links, .dw-mobile-nav, .dw-footer-links');
    const inHero = !!button.closest('.dw-hero-actions');
    if (!inNav && !inHero) return;
    const desired = button.matches('.dw-brand-button') ? 'home' : keyFromLabel(button.textContent);
    if (!desired) return;
    const { result } = findMarketingSections(site);
    if (desired !== 'home' && !result.has(desired)) return;
    // Capture before any existing React scroll-to-section handler, and do not
    // cancel the native/React event: original mobile-menu logic remains intact.
    history.pushState({ dwellMarketingView: desired }, '', routeURL(desired));
    showView(site, desired);
  }, true);

  window.addEventListener('popstate', scheduleRefresh);
  window.addEventListener('hashchange', scheduleRefresh);
  // Observes React mounting/replacing content. No attributes watched, so our
  // class toggles cannot cause an infinite MutationObserver render loop.
  new MutationObserver(scheduleRefresh).observe(document.body, { childList: true, subtree: true });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', scheduleRefresh, { once: true });
  else scheduleRefresh();
})();
