// Standalone website analytics, interactive timeline/voice demos, and enquiry submission.
(function () {
  var cfg = window.PREZO_SITE_CONFIG || {};
  var apiBase = (cfg.apiBaseUrl || '').replace(/\/$/, '');

  function uuid() {
    if (window.crypto && typeof window.crypto.randomUUID === 'function') {
      return window.crypto.randomUUID();
    }
    return 'v_' + Math.random().toString(36).slice(2) + Date.now().toString(36);
  }

  function getOrCreate(storage, key) {
    try {
      var val = storage.getItem(key);
      if (!val) { val = uuid(); storage.setItem(key, val); }
      return val;
    } catch { return uuid(); }
  }

  var visitorId = getOrCreate(window.localStorage, 'prezo_visitor_id');
  var sessionId = getOrCreate(window.sessionStorage, 'prezo_session_id');

  function getAttribution() {
    var params = new URLSearchParams(window.location.search);
    var keys = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term'];
    var saved = {};
    try { saved = JSON.parse(window.sessionStorage.getItem('prezo_utm') || '{}'); } catch { saved = {}; }
    keys.forEach(function (k) {
      var v = params.get(k);
      if (v) saved[k] = v.slice(0, 120);
    });
    if (!saved.referrer && document.referrer) saved.referrer = document.referrer.slice(0, 300);
    if (!saved.landing_page) saved.landing_page = (window.location.pathname + window.location.search).slice(0, 300);
    try { window.sessionStorage.setItem('prezo_utm', JSON.stringify(saved)); } catch {}
    return saved;
  }

  var attr = getAttribution();

  function track(eventType, section, label, metadata) {
    if (!apiBase) return;
    var payload = {
      visitor_id: visitorId,
      session_id: sessionId,
      event_type: eventType,
      page_path: window.location.pathname || '/',
      section: section || undefined,
      label: label || undefined,
      referrer: attr.referrer || undefined,
      utm_source: attr.utm_source || undefined,
      utm_medium: attr.utm_medium || undefined,
      utm_campaign: attr.utm_campaign || undefined,
      utm_content: attr.utm_content || undefined,
      utm_term: attr.utm_term || undefined,
      metadata: metadata || undefined,
    };
    var url = apiBase + '/api/site/track';
    try {
      var body = JSON.stringify(payload);
      if (navigator.sendBeacon) {
        var blob = new Blob([body], { type: 'application/json' });
        if (navigator.sendBeacon(url, blob)) return;
      }
      fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: body, keepalive: true, mode: 'cors' }).catch(function () {});
    } catch {}
  }

  track('pageview', 'top', document.title);

  if ('IntersectionObserver' in window) {
    var seenSections = {};
    var io = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            var id = entry.target.getAttribute('id') || entry.target.getAttribute('data-track-section');
            if (id && !seenSections[id]) {
              seenSections[id] = true;
              track('section_view', id, id);
            }
          }
        });
      },
      { threshold: 0.25 }
    );
    document.querySelectorAll('[data-track-section]').forEach(function (sec) { io.observe(sec); });
  }

  document.addEventListener('click', function (e) {
    var target = e.target && e.target.closest ? e.target.closest('[data-track-event]') : null;
    if (!target) return;
    track(
      target.getAttribute('data-track-event') || 'cta_click',
      target.getAttribute('data-track-section') || 'page',
      target.getAttribute('data-track-label') || (target.textContent || '').trim().slice(0, 80)
    );
  });

  // Hero Screen Switcher (Full-Height Rep & Manager Preview)
  var HERO_SCREENS = {
    'rep-log': {
      main: 'assets/mobile/rep-visit-log.png',
      alt: 'Prezo rep 20-second mobile clinic check-in with Tamil, Malayalam, Hindi and English voice button',
      side: 'assets/mobile/mgr-team-visits.png',
      nextKey: 'mgr-feed',
      badge: 'Field Rep · Outside Clinic',
      text: 'Speak or tap commitment, products & vibe in 20 seconds — zero 9 PM Excel.',
    },
    'mgr-feed': {
      main: 'assets/mobile/mgr-team-visits.png',
      alt: 'Prezo manager multi-language team activity history across headquarters',
      side: 'assets/mobile/mgr-followups.png',
      nextKey: 'mgr-followup',
      badge: 'Manager · Live Team Feed',
      text: 'Inspect real clinic notes across Chennai, Madurai & Kochi in English, Hindi, Tamil or Malayalam.',
    },
    'mgr-followup': {
      main: 'assets/mobile/mgr-followups.png',
      alt: 'Prezo manager follow-up tracking roster with Planned, Done, Adhoc and Missed counts',
      side: 'assets/mobile/rep-doctors.png',
      nextKey: 'rep-log',
      badge: 'Manager · Follow-Up Queue',
      text: 'Spot planned vs completed vs missed calls per rep while clinics are still open.',
    },
  };

  var heroTabs = document.querySelectorAll('[data-hero-screen]');
  var heroMainImg = document.getElementById('hero-main-img');
  var heroSideImg = document.getElementById('hero-side-img');
  var heroSideTrigger = document.getElementById('hero-side-trigger');
  var heroCapBadge = document.getElementById('hero-cap-badge');
  var heroCapText = document.getElementById('hero-cap-text');
  var activeHeroKey = 'rep-log';

  function setHeroScreen(key) {
    var cfgScreen = HERO_SCREENS[key];
    if (!cfgScreen) return;
    activeHeroKey = key;
    heroTabs.forEach(function (t) { t.classList.toggle('active', t.getAttribute('data-hero-screen') === key); });
    if (heroMainImg) {
      heroMainImg.setAttribute('src', cfgScreen.main);
      heroMainImg.setAttribute('alt', cfgScreen.alt);
    }
    if (heroSideImg) heroSideImg.setAttribute('src', cfgScreen.side);
    if (heroCapBadge) heroCapBadge.textContent = cfgScreen.badge;
    if (heroCapText) heroCapText.textContent = cfgScreen.text;
  }

  heroTabs.forEach(function (tab) {
    tab.addEventListener('click', function () {
      var key = tab.getAttribute('data-hero-screen');
      setHeroScreen(key);
      track('cta_click', 'hero', 'Hero preview: ' + key);
    });
  });

  if (heroSideTrigger) {
    heroSideTrigger.addEventListener('click', function () {
      var cur = HERO_SCREENS[activeHeroKey];
      var nextKey = cur ? cur.nextKey : 'mgr-feed';
      setHeroScreen(nextKey);
      track('cta_click', 'hero', 'Hero side swap: ' + nextKey);
    });
  }

  // Day-in-the-Field Interactive Timeline + Role Filter
  var stepBtns = document.querySelectorAll('.step-btn');
  var tlImg = document.getElementById('timeline-img');
  var tlTitle = document.getElementById('timeline-title');
  var tlDesc = document.getElementById('timeline-desc');

  function activateStep(btn) {
    if (!btn) return;
    stepBtns.forEach(function (b) { b.classList.toggle('active', b === btn); });
    if (tlImg) tlImg.setAttribute('src', btn.getAttribute('data-img') || '');
    if (tlTitle) tlTitle.textContent = btn.getAttribute('data-title') || '';
    if (tlDesc) tlDesc.textContent = btn.getAttribute('data-desc') || '';
  }

  stepBtns.forEach(function (btn) {
    btn.addEventListener('click', function () {
      activateStep(btn);
      track('cta_click', 'views', btn.getAttribute('data-title') || 'timeline_step');
    });
  });

  document.querySelectorAll('[data-role-filter]').forEach(function (pill) {
    pill.addEventListener('click', function () {
      var filter = pill.getAttribute('data-role-filter');
      document.querySelectorAll('[data-role-filter]').forEach(function (p) { p.classList.toggle('active', p === pill); });
      var firstVisible = null;
      stepBtns.forEach(function (btn) {
        var show = filter === 'all' || btn.getAttribute('data-role') === filter;
        btn.hidden = !show;
        if (show && !firstVisible) firstVisible = btn;
      });
      if (firstVisible) activateStep(firstVisible);
      track('cta_click', 'views', 'Filter role: ' + filter);
    });
  });

  // Interactive 20-Second Voice Log Example Switcher
  var VOICE_EXAMPLES = {
    ta: {
      label: 'Rep speaks outside clinic (Tamil)',
      spoken: '“Dr. Priya paarthen. Vitaboost D3 drops pathi pesinen. 15 patients-ku prescribe pannuren-nu sonnanga. Next visit Nov 18.”',
      product: 'Vitaboost D3 Drops',
      commit: 'Promised (15 patients)',
      vibe: 'Interested',
      next: '18 Nov · Queued',
    },
    ml: {
      label: 'Rep speaks outside clinic (Malayalam)',
      spoken: '“Dr. Anandine kandu. Calcigrow syrup discuss cheythu. Stockist check cheythu prescribe cheyyam ennu paranju. Next Friday follow-up.”',
      product: 'Calcigrow Syrup',
      commit: 'Partial · Check Stockist',
      vibe: 'Interested',
      next: 'Next Friday · Queued',
    },
    hi: {
      label: 'Rep speaks outside clinic (Hindi)',
      spoken: '“Dr. Vinod se baat hui. Zincoplus drops ke 10 samples chahiye aur paas ki dukaan par stock check karne bola hai.”',
      product: 'Zincoplus Drops',
      commit: 'Samples Requested (10)',
      vibe: 'Interested',
      next: 'Stockist Check · Queued',
    },
    en: {
      label: 'Rep speaks outside clinic (English)',
      spoken: '“Met Dr. Elango for 2 minutes. Clinic was busy, discussed Rehydra sachet. Will review pricing next Tuesday.”',
      product: 'Rehydra Sachet',
      commit: 'Uncommitted · Follow up',
      vibe: 'Neutral',
      next: 'Next Tuesday · Queued',
    },
  };

  document.querySelectorAll('.voice-tab').forEach(function (tab) {
    tab.addEventListener('click', function () {
      var lang = tab.getAttribute('data-lang');
      var ex = VOICE_EXAMPLES[lang];
      if (!ex) return;
      document.querySelectorAll('.voice-tab').forEach(function (t) { t.classList.toggle('active', t === tab); });
      document.getElementById('voice-lang-label').textContent = ex.label;
      document.getElementById('voice-spoken').textContent = ex.spoken;
      document.getElementById('vp-product').textContent = ex.product;
      document.getElementById('vp-commit').textContent = ex.commit;
      document.getElementById('vp-vibe').textContent = ex.vibe;
      document.getElementById('vp-next').textContent = ex.next;
      track('cta_click', 'voice-demo', 'Voice sample: ' + lang);
    });
  });

  // Video play tracking
  var videoEl = document.getElementById('demo-video');
  if (videoEl) {
    var played = false;
    videoEl.addEventListener('play', function () {
      if (!played) { played = true; track('video_play', 'demo', 'Prezo Commercial Walkthrough'); }
    });
  }

  // Mobile nav drawer
  var menuBtn = document.getElementById('mobile-menu-btn');
  var drawer = document.getElementById('mobile-drawer');
  if (menuBtn && drawer) {
    menuBtn.addEventListener('click', function () {
      var isOpen = !drawer.hidden;
      drawer.hidden = isOpen;
      menuBtn.setAttribute('aria-expanded', String(!isOpen));
      menuBtn.textContent = isOpen ? '☰' : '✕';
    });
    drawer.querySelectorAll('a').forEach(function (link) {
      link.addEventListener('click', function () {
        drawer.hidden = true;
        menuBtn.setAttribute('aria-expanded', 'false');
        menuBtn.textContent = '☰';
      });
    });
  }

  // Sticky mobile bar (only between hero and #cta)
  var mobileBar = document.getElementById('mobile-bar');
  var heroSec = document.querySelector('.hero');
  var ctaSec = document.getElementById('cta');
  if (mobileBar && 'IntersectionObserver' in window) {
    var heroVisible = true;
    var ctaVisible = false;
    var syncBar = function () { mobileBar.hidden = heroVisible || ctaVisible; };
    var ioBar = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (entry.target === heroSec) heroVisible = entry.isIntersecting;
          if (entry.target === ctaSec) ctaVisible = entry.isIntersecting;
        });
        syncBar();
      },
      { threshold: 0.1 }
    );
    if (heroSec) ioBar.observe(heroSec);
    if (ctaSec) ioBar.observe(ctaSec);
  }

  // Enquiry Form submission
  var form = document.getElementById('pilot-form');
  if (form) {
    var started = false;
    form.addEventListener('focusin', function () {
      if (!started) { started = true; track('form_start', 'cta', 'pilot_form'); }
    });

    form.addEventListener('submit', async function (e) {
      e.preventDefault();
      var errEl = document.getElementById('pilot-error');
      var doneEl = document.getElementById('pilot-done');
      var waLink = document.getElementById('pilot-wa-link');
      var submitBtn = document.getElementById('pilot-submit');
      if (errEl) { errEl.hidden = true; errEl.textContent = ''; }

      var fd = new FormData(form);
      var payload = {
        name: String(fd.get('name') || ''),
        company: String(fd.get('company') || ''),
        role: String(fd.get('role') || ''),
        team_size: String(fd.get('team_size') || ''),
        contact: String(fd.get('contact') || ''),
        message: String(fd.get('message') || '') || undefined,
        consent: fd.get('consent') === 'on',
        website: String(fd.get('website') || '') || undefined,
        visitor_id: visitorId,
        utm_source: attr.utm_source || undefined,
        utm_medium: attr.utm_medium || undefined,
        utm_campaign: attr.utm_campaign || undefined,
        referrer: attr.referrer || undefined,
        landing_page: attr.landing_page || undefined,
      };

      if (submitBtn) { submitBtn.disabled = true; submitBtn.textContent = 'Sending…'; }
      try {
        var res = await fetch(apiBase + '/api/site/pilot', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
          mode: 'cors',
        });
        var data = await res.json().catch(function () { return {}; });
        if (!res.ok) throw new Error(data.error || 'Could not submit right now. Please check your entries.');
        track('form_submit', 'cta', payload.team_size, { role: payload.role });
        if (waLink) {
          var waText = 'Hi Maniraj, I just submitted a Prezo 30-day pilot enquiry for ' + payload.company + ' (' + payload.team_size + '). Name: ' + payload.name + '.';
          waLink.setAttribute('href', 'https://wa.me/919952190158?text=' + encodeURIComponent(waText));
        }
        form.hidden = true;
        if (doneEl) doneEl.hidden = false;
      } catch (err) {
        if (errEl) {
          errEl.textContent = err && err.message ? err.message : 'Something went wrong. Please try again.';
          errEl.hidden = false;
        }
        if (submitBtn) { submitBtn.disabled = false; submitBtn.textContent = 'Book 30-Day Pilot'; }
      }
    });
  }
})();
