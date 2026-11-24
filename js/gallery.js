/* Gallery carousels (data: media/gallery.js). Chips swap the NFE. Each track holds the cards twice and drifts
 * slowly to the left, wrapping by one copy's width so the loop is seamless. The drift pauses under the mouse,
 * for a few seconds after any touch, scroll or arrow press, and while the carousel is off screen.
 * Arrows move by one screenful; the counter shows the first visible card. Videos load and play only on screen. */
(function () {
  var G = window.GALLERY;
  if (!G) return;
  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var SPEED = 22;        /* px per second */
  var IDLE_MS = 3500;    /* pause after the reader touches the carousel */

  var io = new IntersectionObserver(function (es) {
    es.forEach(function (e) {
      var v = e.target;
      if (e.isIntersecting) {
        if (!v.src) v.src = v.dataset.src;
        if (!reduced) v.play().catch(function () {});
      } else v.pause();
    });
  }, { threshold: 0.5 });

  function card(kind, it, copy) {
    var fig = document.createElement('figure');
    fig.className = 'gal-card';
    if (copy) fig.setAttribute('aria-hidden', 'true');
    var box = document.createElement('div');
    box.className = 'gal-media';
    if (kind === 't2i') {
      var img = document.createElement('img');
      img.loading = 'lazy'; img.decoding = 'async'; img.src = it.src; img.alt = copy ? '' : it.prompt;
      box.appendChild(img);
    } else {
      var v = document.createElement('video');
      v.muted = true; v.loop = true; v.playsInline = true; v.preload = 'none';
      v.poster = it.poster; v.dataset.src = it.src;
      if (!copy) v.setAttribute('aria-label', it.prompt);
      if (reduced) v.controls = true;
      box.appendChild(v);
      io.observe(v);
    }
    var cap = document.createElement('figcaption');
    cap.textContent = it.prompt;
    cap.title = 'Show full prompt';
    cap.addEventListener('click', function () { cap.classList.toggle('open'); });
    fig.appendChild(box);
    fig.appendChild(cap);
    return fig;
  }

  document.querySelectorAll('.gal').forEach(function (gal) {
    var kind = gal.dataset.kind, track = gal.querySelector('.gal-track');
    var count = gal.querySelector('.gal-pager span');
    var chips = gal.querySelectorAll('.chip');
    var items = [], pos = 0, lastSet = -1, hover = false, idleUntil = 0, glideUntil = 0, prevT = 0;

    function step() {
      var c = track.firstElementChild;
      return c ? c.getBoundingClientRect().width + parseFloat(getComputedStyle(track).columnGap || 0) : 1;
    }
    function loopLen() { return items.length * step(); }
    function setLeft(x) { pos = x; track.scrollLeft = x; lastSet = track.scrollLeft; }
    function sync() {
      var n = items.length;
      if (!n) return;
      count.textContent = (((Math.round(track.scrollLeft / step()) % n) + n) % n + 1) + ' / ' + n;
    }
    function hold(ms) { idleUntil = performance.now() + ms; }
    function onScreen() {
      var r = track.getBoundingClientRect();
      return r.height > 0 && r.bottom > 0 && r.top < window.innerHeight;
    }

    function show(nfe) {
      items = G[kind][nfe] || [];
      track.querySelectorAll('video').forEach(function (v) { io.unobserve(v); v.pause(); });
      track.textContent = '';
      items.forEach(function (it) { track.appendChild(card(kind, it, false)); });
      items.forEach(function (it) { track.appendChild(card(kind, it, true)); });
      chips.forEach(function (c) {
        var on = c.dataset.nfe === nfe;
        c.classList.toggle('active', on);
        c.setAttribute('aria-selected', on ? 'true' : 'false');
      });
      setLeft(0);
      sync();
    }
    function move(dir) {
      var s = step(), L = loopLen(), shown = Math.max(1, Math.floor((track.clientWidth + 1) / s));
      var target = (Math.round(track.scrollLeft / s) + dir * shown) * s;
      if (target < 0) { setLeft(track.scrollLeft + L); target += L; }
      else if (target >= L) { setLeft(track.scrollLeft - L); target -= L; }
      hold(IDLE_MS);
      glideUntil = performance.now() + 1000;
      track.scrollTo({ left: target, behavior: reduced ? 'auto' : 'smooth' });
    }

    gal.querySelector('[data-dir="-1"]').addEventListener('click', function () { move(-1); });
    gal.querySelector('[data-dir="1"]').addEventListener('click', function () { move(1); });
    track.addEventListener('scroll', function () {
      if (Math.abs(track.scrollLeft - lastSet) > 2) {
        /* The reader (or an arrow's smooth scroll) moved it: follow, and wrap past the second copy. */
        hold(IDLE_MS);
        var L = loopLen();
        if (track.scrollLeft >= L && performance.now() > glideUntil) setLeft(track.scrollLeft - L);
        else { pos = track.scrollLeft; lastSet = pos; }
      }
      window.requestAnimationFrame(sync);
    }, { passive: true });
    track.addEventListener('pointerenter', function (e) { if (e.pointerType === 'mouse') hover = true; });
    track.addEventListener('pointerleave', function () { hover = false; });
    track.addEventListener('pointerdown', function () { hold(IDLE_MS); });
    track.addEventListener('touchstart', function () { hold(IDLE_MS); }, { passive: true });
    track.addEventListener('focusin', function () { hold(IDLE_MS * 2); });
    track.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowRight') { e.preventDefault(); move(1); }
      if (e.key === 'ArrowLeft') { e.preventDefault(); move(-1); }
    });
    chips.forEach(function (c) { c.addEventListener('click', function () { show(c.dataset.nfe); hold(1200); }); });
    window.addEventListener('resize', sync);

    function tick(t) {
      var dt = prevT ? Math.min(0.1, (t - prevT) / 1000) : 0;
      prevT = t;
      if (!reduced && !hover && !document.hidden && t > idleUntil && items.length && onScreen()) {
        var L = loopLen(), x = pos + SPEED * dt;
        if (x >= L) x -= L;
        setLeft(x);
        sync();
      }
      window.requestAnimationFrame(tick);
    }
    show(gal.dataset.nfe);
    window.requestAnimationFrame(tick);
  });
})();
