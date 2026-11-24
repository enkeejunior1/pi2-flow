/* Scroll-driven intro stage:
 * 0.00 - 0.12: White screen, serif message ("Toward 2-Step FlowMap Distillation")
 * 0.11 - 0.22: 4-NFE wall, 5x2 T2I (top) + 5x2 T2V (bottom)
 * 0.22 - 0.68: The whole wall blurs out of 4 NFE (to 0.48), then sharpens into 2 NFE, every card at once
 * 0.68 - 0.88: Wall darkens and blurs behind the centered π²-Flow title
 * Phones run the same timeline with the 4 -> 2 swap at a third of its scroll length (see toTimeline).
 * Every stretch of scroll changes something: no still holds, which read as a frozen page on phones. */
(function () {
  'use strict';

  function clamp01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
  function invLerp(a, b, v) { return clamp01((v - a) / (b - a)); }
  function smooth(t) { return t * t * (3 - 2 * t); }

  function mkImg(src, alt, cls) {
    var im = document.createElement('img');
    im.className = cls;
    im.src = src; im.alt = alt; im.loading = 'eager'; im.decoding = 'async';
    return im;
  }
  // Each clip gets its own first-frame poster, so 4 and 2 NFE still differ when autoplay is blocked (iOS Low Power Mode).
  // The source is attached only while the stage is near the viewport: iOS caps how many videos can hold a decoder.
  function mkVid(src, cls) {
    var v = document.createElement('video');
    v.className = cls;
    v.dataset.src = src;
    v.poster = src.replace('assets/videos/', 'media/thumbs/').replace(/\.mp4$/, '.jpg');
    v.muted = true; v.loop = true; v.playsInline = true; v.preload = 'metadata';
    v.setAttribute('muted', ''); v.setAttribute('playsinline', '');
    return v;
  }

  function buildWall(stage) {
    var media = window.PI2_MEDIA;
    var out = { cards: [], vids: [] };
    if (!media) return out;

    function addCard(half, l4, l2) {
      var card = document.createElement('div');
      card.className = 'wall-card';
      var badge = document.createElement('span');
      badge.className = 'card-nfe-badge';
      badge.textContent = '4 NFE';
      card.appendChild(l4); card.appendChild(l2); card.appendChild(badge);
      half.appendChild(card);
      out.cards.push({ el: card, shown: true, l4: l4, l2: l2, badge: badge });
    }

    var t2iHalf = stage.querySelector('.wall-t2i');
    media.t2i.slice(0, 10).forEach(function (item) {
      addCard(t2iHalf,
        mkImg(item.ours4, item.title + ' (4 NFE)', 'layer-4nfe'),
        mkImg(item.ours2, item.title + ' (2 NFE)', 'layer-2nfe'));
    });

    var t2vHalf = stage.querySelector('.wall-t2v');
    media.quality.slice(0, 10).forEach(function (item) {
      var v4 = mkVid(item.ours[4], 'layer-4nfe');
      var v2 = mkVid(item.ours[2], 'layer-2nfe');
      addCard(t2vHalf, v4, v2);
      var card = out.cards[out.cards.length - 1];
      out.vids.push({ v: v4, key: 'v4', card: card }, { v: v2, key: 'v2', card: card });
    });
    return out;
  }

  function initIntro() {
    var stage = document.getElementById('intro');
    if (!stage) return;

    var pin = stage.querySelector('.intro-pin');
    var bar = document.getElementById('pill-bar');
    var darkBg = stage.querySelector('.intro-dark-bg');
    var msg = stage.querySelector('.intro-msg');
    var cue = stage.querySelector('.intro-scroll-cue');
    var wall = stage.querySelector('.intro-wall');
    var topHalf = stage.querySelector('.wall-t2i');
    var botHalf = stage.querySelector('.wall-t2v');
    var banner = stage.querySelector('.intro-stage-banner');
    var heading = stage.querySelector('.stage-heading');
    var nfePills = stage.querySelectorAll('.stage-nfe-bar button');
    var veil = stage.querySelector('.intro-veil');
    var title = stage.querySelector('.intro-title');
    var dots = Array.prototype.slice.call(stage.querySelectorAll('.intro-dots i'));

    var built = buildWall(stage);

    var playing = { v4: false, v2: false };
    function play(v) { var pr = v.play(); if (pr && pr.catch) pr.catch(function () {}); }
    function setPlay(key, on) {
      if (playing[key] === on) return;
      playing[key] = on;
      built.vids.forEach(function (o) {
        if (o.key !== key || !o.v.hasAttribute('src')) return;
        if (on) play(o.v); else o.v.pause();
      });
    }

    // Narrow screens hide some cards; their videos are never attached.
    function layout() {
      built.cards.forEach(function (c) { c.shown = getComputedStyle(c.el).display !== 'none'; });
    }

    var attached = null;
    function setAttached(near) {
      built.vids.forEach(function (o) {
        var want = near && o.card.shown;
        var has = o.v.hasAttribute('src');
        if (want && !has) {
          o.v.src = o.v.dataset.src;
          if (playing[o.key]) play(o.v);
        } else if (!want && has) {
          o.v.pause(); o.v.removeAttribute('src'); o.v.load();
        }
      });
      attached = near;
    }

    function setBanner(text, on4, on2) {
      if (heading.textContent !== text) heading.textContent = text;
      nfePills[0].classList.toggle('on', on4);
      nfePills[1].classList.toggle('on', on2);
      nfePills[0].setAttribute('aria-pressed', on4);
      nfePills[1].setAttribute('aria-pressed', on2);
    }

    var SWAP = [0.22, 0.68], SWAP_MID = 0.48;
    var phone = window.matchMedia('(max-width: 640px)');
    var SWAP_SCALE = 3;
    var phoneLen = SWAP[0] + (SWAP[1] - SWAP[0]) / SWAP_SCALE + (1 - SWAP[1]);
    // Scroll fraction -> timeline position. On phones the stage is shorter and only the swap is squeezed.
    function toTimeline(f) {
      if (!phone.matches) return f;
      var u = f * phoneLen, swapEnd = SWAP[0] + (SWAP[1] - SWAP[0]) / SWAP_SCALE;
      if (u <= SWAP[0]) return u;
      if (u <= swapEnd) return SWAP[0] + (u - SWAP[0]) * SWAP_SCALE;
      return u - swapEnd + SWAP[1];
    }
    function toScroll(t) {
      if (!phone.matches) return t;
      var u = t <= SWAP[0] ? t : t <= SWAP[1] ? SWAP[0] + (t - SWAP[0]) / SWAP_SCALE : t - SWAP[1] + SWAP[0] + (SWAP[1] - SWAP[0]) / SWAP_SCALE;
      return u / phoneLen;
    }
    var reduce = window.PV && window.PV.reduce && window.PV.reduce.matches;
    var raf = 0;

    function update() {
      raf = 0;
      var r = stage.getBoundingClientRect();
      var vh = window.innerHeight || 900;
      var p = toTimeline(clamp01(-r.top / Math.max(1, r.height - vh)));
      var inStage = r.bottom > vh * 0.25;
      var near = r.bottom > -vh && r.top < vh * 2;
      if (near !== attached) setAttached(near);

      document.body.classList.toggle('in-intro', inStage);

      if (reduce) {
        darkBg.style.opacity = '1';
        msg.style.opacity = '0';
        if (cue) cue.style.opacity = '0';
        topHalf.style.opacity = '1'; topHalf.style.transform = 'none';
        botHalf.style.opacity = '1'; botHalf.style.transform = 'none';
        built.cards.forEach(function (c) {
          c.l4.style.opacity = '0';
          c.l2.style.opacity = '1';
        });
        wall.style.filter = 'blur(4px)';
        veil.style.opacity = '1';
        title.style.opacity = '1'; title.style.transform = 'none'; title.classList.add('is-live');
        stage.classList.add('is-dark');
        if (bar) bar.classList.toggle('is-dark', inStage);
        return;
      }

      var bgT = smooth(invLerp(0.07, 0.14, p));
      darkBg.style.opacity = bgT.toFixed(3);
      stage.classList.toggle('is-dark', bgT > 0.5);
      if (bar) bar.classList.toggle('is-dark', bgT > 0.5 && inStage);

      var msgOut = smooth(invLerp(0.015, 0.12, p));
      msg.style.opacity = (1 - msgOut).toFixed(3);
      msg.style.transform = 'translateY(' + (-34 * msgOut).toFixed(1) + 'px)';
      // The cue dips while the message hands over to the wall, then stays until the title arrives.
      if (cue) cue.style.opacity = clamp01(1 - 0.7 * Math.sin(Math.PI * invLerp(0.015, 0.18, p)) - smooth(invLerp(0.66, 0.70, p))).toFixed(3);

      var t2iIn = smooth(invLerp(0.11, 0.19, p));
      var t2vIn = smooth(invLerp(0.14, 0.22, p));
      topHalf.style.opacity = t2iIn.toFixed(3);
      topHalf.style.transform = 'translateY(' + (20 * (1 - t2iIn)).toFixed(1) + 'px)';
      botHalf.style.opacity = t2vIn.toFixed(3);
      botHalf.style.transform = 'translateY(' + (20 * (1 - t2vIn)).toFixed(1) + 'px)';

      // First half of the swap window: 4 NFE fades out while the wall blurs. Second half: 2 NFE fades in as it sharpens.
      // Linear, so the long window keeps moving at a steady pace; 4 NFE dims to a blurred 20% instead of black.
      var fadeOut = invLerp(SWAP[0], SWAP_MID, p);
      var fadeIn = invLerp(SWAP_MID, SWAP[1], p);
      var o4 = ((1 - 0.8 * fadeOut) * (1 - fadeIn)).toFixed(3), o2 = fadeIn.toFixed(3), label = p > SWAP_MID ? '2 NFE' : '4 NFE';
      pin.classList.toggle('show-card-badge', p < 0.70);
      built.cards.forEach(function (c) {
        c.l4.style.opacity = o4;
        c.l2.style.opacity = o2;
        c.badge.textContent = label;
      });
      var swapBlur = 6 * (fadeOut - fadeIn);
      var halfFilter = swapBlur > 0.05 ? 'blur(' + swapBlur.toFixed(2) + 'px)' : 'none';
      topHalf.style.filter = halfFilter;
      botHalf.style.filter = halfFilter;

      var wallOn = inStage && t2vIn > 0.05;
      setPlay('v4', wallOn && fadeOut < 0.99);
      setPlay('v2', wallOn && fadeOut > 0.6);

      var banIn = smooth(invLerp(0.14, 0.21, p));
      var banOut = smooth(invLerp(0.68, 0.73, p));
      banner.style.opacity = (banIn * (1 - banOut)).toFixed(3);
      banner.classList.toggle('is-live', banIn * (1 - banOut) > 0.6);
      banner.style.transform = 'translateY(' + (12 * (1 - banIn) - 16 * banOut).toFixed(1) + 'px)';
      if (p <= SWAP_MID) setBanner('Make 4-NFE FlowMap Strong', true, false);
      else setBanner('Make 2-NFE FlowMap Stable', false, true);

      var revealT = smooth(invLerp(0.68, 0.86, p));
      veil.style.opacity = revealT.toFixed(3);
      wall.style.filter = revealT > 0.01 ? ('blur(' + (revealT * 5).toFixed(2) + 'px)') : 'none';

      var titleIn = smooth(invLerp(0.70, 0.88, p));
      title.style.opacity = titleIn.toFixed(3);
      title.style.transform = 'translateY(' + (20 * (1 - titleIn)).toFixed(1) + 'px) scale(' + (0.97 + 0.03 * titleIn).toFixed(4) + ')';
      title.classList.toggle('is-live', titleIn > 0.6);

      var beat = p < 0.12 ? 0 : p < SWAP[0] ? 1 : p < 0.70 ? 2 : 3;
      dots.forEach(function (d, i) { d.classList.toggle('on', i === beat); });
    }

    // The NFE buttons scroll to the edge of the swap where that wall is fully sharp.
    Array.prototype.forEach.call(nfePills, function (btn) {
      btn.addEventListener('click', function () {
        var vh = window.innerHeight || 900, at = btn.dataset.nfe === '4' ? SWAP[0] : SWAP[1];
        var top = stage.getBoundingClientRect().top + window.scrollY + toScroll(at) * Math.max(1, stage.offsetHeight - vh);
        window.scrollTo({ top: top, behavior: reduce ? 'auto' : 'smooth' });
      });
    });

    function onScroll() {
      if (!raf) raf = window.requestAnimationFrame(update);
    }
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', function () {
      layout();
      if (attached !== null) setAttached(attached);
      onScroll();
    }, { passive: true });
    layout();
    update();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initIntro);
  else initIntro();
})();
