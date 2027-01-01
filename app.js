/* CARVALHO & REYES — application. Classic script, hash router, no modules, no fetch. */
(function () {
  'use strict';

  var S = window.STUDIO_DATA, P = window.Plates, MEDIA = window.MEDIA;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  var view = $('#view'), hdr = $('#hdr'), ledger = $('#ledger'), curtain = $('#curtain'), curtainL = $('#curtainL');
  var floatEl = $('#float'), floatImg = floatEl.querySelector('img'), cur = $('#cur'), curT = $('.cur-t', cur);
  var menu = $('#menu'), menuBtn = $('#menuBtn'), progEl = $('#prog');
  var RM = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var FINE = window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  var isMobile = function () { return window.innerWidth <= 760; };
  var ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI'];

  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function pad(n, l) { n = String(n); while (n.length < (l || 2)) n = '0' + n; return n; }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

  /* ---------- markup helpers ---------- */
  function split(text, mult) {
    var i = 0; mult = mult || 1;
    return String(text).split('\n').map(function (line) {
      return line.split(' ').filter(Boolean).map(function (w) {
        return '<span class="wd">' + Array.from(w).map(function (ch) { return '<span class="ch" style="--i:' + (i++ * mult) + '">' + esc(ch) + '</span>'; }).join('') + '</span>';
      }).join(' ');
    }).join(' <br>');
  }
  function heading(tag, cls, text, label) {
    var plain = String(text).replace(/\n/g, ' ');
    return '<' + tag + ' class="disp lt ' + cls + '" aria-label="' + esc(plain) + '">' +
      (label ? '<span class="lbl-inline paren" aria-hidden="true">' + esc(label) + '</span> ' : '') +
      '<span aria-hidden="true">' + split(text) + '</span></' + tag + '>';
  }
  function plate(id, o) {
    o = o || {};
    return '<div class="plate ' + (o.cls || '') + '"' + (o.manual ? ' data-manual' : '') + (o.attrs ? ' ' + o.attrs : '') + (o.style ? ' style="' + o.style + '"' : '') + '>' +
      '<img data-media="' + id + '" data-ratio="' + (o.ratio || 1.25) + '" alt="" crossorigin="anonymous"></div>';
  }
  var ARR = '<svg viewBox="0 0 16 10"><path d="M0 5h14M10 1l4 4-4 4"/></svg>';
  function ab(label, href, cls, tag) {
    tag = tag || 'a';
    var attr = tag === 'a' ? ' href="' + href + '"' : (tag === 'button' ? ' type="' + (href || 'button') + '"' : '');
    return '<' + tag + ' class="ab ' + (cls || '') + '"' + attr + (cls && cls.indexOf('ab-pill') > -1 ? ' data-mag' : '') + '><span class="ab-t">' + label + '</span><span class="ab-i" aria-hidden="true">' + ARR + ARR + '</span></' + tag + '>';
  }
  function discLabel(p) { return p.disciplines.join(' + '); }
  function counts() {
    var c = { All: S.PROJECTS.length };
    S.DISCIPLINES.forEach(function (d) { c[d] = S.PROJECTS.filter(function (p) { return p.disciplines.indexOf(d) > -1; }).length; });
    return c;
  }
  function filterButtons(attr) {
    var c = counts();
    return ['All'].concat(S.DISCIPLINES).map(function (d, i) {
      return '<button class="ix-btn' + (i ? '' : ' is-on') + '" type="button" ' + attr + '="' + d + '">' + d + '<sup>' + pad(c[d]) + '</sup></button>';
    }).join('');
  }

  /* ---------- clocks ---------- */
  var fmtCache = {};
  function timeParts(tz) {
    var d = new Date(), h, m;
    try {
      if (!fmtCache[tz]) fmtCache[tz] = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', hour12: false, timeZone: tz });
      var s = fmtCache[tz].format(d).replace(/[^\d:]/g, '').split(':');
      h = parseInt(s[0], 10) % 24; m = parseInt(s[1], 10);
    } catch (e) { h = d.getHours(); m = d.getMinutes(); }
    var h12 = h % 12 === 0 ? 12 : h % 12;
    return { h: h, m: m, t: h12 + ':' + pad(m), ap: h < 12 ? 'AM' : 'PM' };
  }
  var lastMin = -1;
  function tickClocks(force) {
    var nowMin = new Date().getMinutes();
    var changed = nowMin !== lastMin; lastMin = nowMin;
    if (!changed && !force) return;
    $$('.clk[data-tz]').forEach(function (el) {
      var t = timeParts(el.getAttribute('data-tz'));
      el.textContent = t.t + ' ' + t.ap;
      if (changed && !force && !RM) { el.classList.remove('tick'); void el.offsetWidth; el.classList.add('tick'); }
    });
    $$('.so-city[data-tz]').forEach(updateCity);
  }
  function updateCity(el) {
    var t = timeParts(el.getAttribute('data-tz'));
    $('.so-t', el).textContent = t.t; $('.so-ap', el).textContent = t.ap;
    var hr = t.h + t.m / 60, rise = 6.5, set = 19.5, day = hr >= rise && hr <= set;
    var k = day ? (hr - rise) / (set - rise) : ((hr < rise ? hr + 24 : hr) - set) / (24 - (set - rise));
    var ang = Math.PI - k * Math.PI, cx = 200 + 190 * Math.cos(ang), cy = 200 - 190 * Math.sin(ang);
    var sun = $('.sun', el), trail = $('.trail', el);
    sun.setAttribute('cx', cx.toFixed(1)); sun.setAttribute('cy', cy.toFixed(1));
    sun.classList.toggle('is-night', !day);
    trail.setAttribute('d', 'M10 200 A190 190 0 0 1 ' + cx.toFixed(1) + ' ' + cy.toFixed(1));
    var left = day ? set - hr : (hr < rise ? rise - hr : 24 - hr + rise);
    var lh = Math.floor(left), lm = Math.round((left - lh) * 60);
    $('.so-day', el).textContent = day ? 'Daylight \u2014 ' + lh + 'h ' + pad(lm) + 'm left' : 'After dark \u2014 sunrise in ' + lh + 'h ' + pad(lm) + 'm';
  }

  /* ---------- shared footer ---------- */
  function footer() {
    var st = S.STUDIOS;
    var word = (function () {
      var k = 0;
      function part(t) { return '<span class="wd">' + Array.from(t).map(function (c) { return '<span class="ch" style="--i:' + (k++ * 12) + '">' + esc(c) + '</span>'; }).join('') + '</span>'; }
      return part('CARVALHO') + ' <i>' + part('&') + '</i> ' + part('REYES');
    })();
    return '<footer class="ft">' +
      '<div class="rule"></div>' +
      '<div class="g12 wrap ft-top">' +
      st.map(function (s) {
        return '<div class="ft-col"><span class="cap paren">' + s.city + '</span>' + s.addr.map(function (a) { return '<span class="cap-r">' + esc(a) + '</span>'; }).join('') +
          '<span class="cap-r">Local time <b class="clk num" data-tz="' + s.tz + '">--:--</b></span></div>';
      }).join('') +
      '<div class="ft-col"><span class="cap paren">Index</span><a class="cap-r ul" href="#home">Index</a><a class="cap-r ul" href="#work">Work</a><a class="cap-r ul" href="#about">Studio</a><a class="cap-r ul" href="#journal">Journal</a><a class="cap-r ul" href="#contact">Contact</a><a class="cap-r ul" href="#account">Account</a></div>' +
      '<div class="ft-col"><span class="cap paren">Dispatches</span><a class="ft-mail ul" href="mailto:' + S.EMAIL + '">' + S.EMAIL + '</a>' +
      '<form class="ft-news" id="ftNewsForm" novalidate>' +
      '<div class="ft-news-row"><input type="email" name="email" placeholder="Get quarterly dispatches" aria-label="Email for newsletter"><button class="cap ul" type="submit">Join</button></div>' +
      '<div class="ft-news-cities" role="group" aria-label="Dispatch city">' +
      '<button type="button" class="is-on" data-nc="Both">Both</button>' +
      '<button type="button" data-nc="New York">NY</button>' +
      '<button type="button" data-nc="Lisbon">Lisbon</button></div>' +
      '<span class="ft-news-msg" id="ftNewsMsg" role="status"></span></form></div>' +
      '</div>' +
      '<div class="ft-word" aria-label="Carvalho and Reyes"><span class="ft-word-in lt" aria-hidden="true">' + word + '</span></div>' +
      '<div class="wrap"><div class="ft-base"><span class="cap-r">Carvalho &amp; Reyes \u2014 Independent Brand Studio, New York &amp; Lisbon.</span><button class="cap-r ul" type="button" data-top>Back to top</button></div></div>' +
      '</footer>';
  }

  var BASE_PROJECTS = S.PROJECTS.slice();
  var BASE_JOURNAL = S.JOURNAL.slice();

  function seedHash(str) {
    var h = 2166136261;
    for (var i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return Math.abs(h >>> 0) % 9000 + 300;
  }

  function registerCmsMedia(id, scene, pal, seed, alt, imageUrl) {
    MEDIA[id] = {
      id: id,
      scene: scene,
      palette: pal,
      seed: seed,
      imageUrl: imageUrl || null,
      alt: alt || ''
    };
  }

  function cloud() { return window.StudioCloud || null; }
  function saveBtnMarkup(slug, kind, title, subtitle, media) {
    var c = cloud();
    var saved = c && c.isSaved(slug);
    return '<button class="save-btn' + (saved ? ' is-saved' : '') + '" type="button" data-save-slug="' + esc(slug) + '" data-save-kind="' + esc(kind) + '" data-save-title="' + esc(title) + '" data-save-subtitle="' + esc(subtitle) + '" data-save-media="' + esc(media) + '" aria-pressed="' + (saved ? 'true' : 'false') + '">' + (saved ? 'Saved' : 'Save') + '</button>';
  }

  /* ================= TEMPLATES ================= */
  var HS_H = [78, 56, 100, 64, 86, 52, 72, 90];
  var SALON = [
    { c: '1 / span 5', ar: '4 / 5', mt: '0vw', sp: 0.6 },
    { c: '8 / span 4', ar: '1 / 1', mt: '12vw', sp: 1.2 },
    { c: '2 / span 4', ar: '3 / 4', mt: '-2vw', sp: 0.9 },
    { c: '7 / span 6', ar: '5 / 4', mt: '8vw', sp: 0.5 },
    { c: '1 / span 4', ar: '1 / 1', mt: '0vw', sp: 1.1 },
    { c: '6 / span 3', ar: '3 / 4', mt: '14vw', sp: 0.7 },
    { c: '10 / span 3', ar: '4 / 5', mt: '4vw', sp: 1.3 },
    { c: '3 / span 6', ar: '16 / 10', mt: '4vw', sp: 0.8 }
  ];
  var STRIP_AR = ['3 / 4', '4 / 5', '2 / 3', '1 / 1', '3 / 4', '5 / 6', '2 / 3', '4 / 5'];

  var T = {};

  T.home = function () {
    var P8 = S.PROJECTS.slice(0, 8);
    return '' +
      '<section class="hero">' +
      '<div class="hs"><div class="hs-track" id="hsTrack" style="padding-top:28px">' +
      P8.map(function (p, i) {
        return '<a class="hs-it" href="#case/' + p.slug + '" style="--h:' + HS_H[i % HS_H.length] + '%" data-cur="Open">' +
          plate(p.slug + '-a', { style: '--pd:' + (i * 90) + 'ms' }) +
          '<span class="hs-cap cap" style="top:auto;bottom:calc(100% + 8px)">' + pad(i + 1) + ' ' + esc(p.client) + '</span></a>';
      }).join('') +
      '</div></div>' +
      '<div class="hero-txt g12">' +
      heading('h1', 'hero-h', 'Strategy with a\nsense of occasion.', 'Est. 2014') +
      '<div class="hero-side"><p class="st" data-rv>An independent studio for brand strategy, editorial campaigns and digital craft. Twenty-two people between New York and Lisbon.</p>' +
      '<div data-rv>' + ab('See the work', '#work', 'ab-pill') + '</div></div>' +
      '</div></section>' +
      '<div class="rule"></div>' +

      '<section class="ix" id="ix" data-view="salon">' +
      '<div class="ix-head g12 wrap">' +
      heading('h2', 'h2', 'Selected work,\n2022 to now.', 'Index') +
      '<div class="ix-ctrl" data-rv>' +
      '<div class="ix-row ix-views" role="group" aria-label="Layout">' +
      '<button class="ix-btn is-on" type="button" data-v="salon">Salon</button><span class="sep">/</span>' +
      '<button class="ix-btn" type="button" data-v="strip">Strip</button><span class="sep">/</span>' +
      '<button class="ix-btn" type="button" data-v="index">Index</button></div>' +
      '<div class="ix-row ix-filters" role="group" aria-label="Discipline">' + filterButtons('data-f') + '</div>' +
      '</div></div>' +
      '<div class="ix-list" id="ixList">' +
      P8.map(function (p, i) {
        return '<a class="it" href="#case/' + p.slug + '" data-d="' + p.disciplines.join(',') + '" data-media="' + p.slug + '-hero" data-cur="Open">' +
          plate(p.slug + '-hero', { cls: 'it-plate' }) +
          '<span class="it-cap"><span class="it-no">' + pad(i + 1) + '</span><span class="it-client">' + esc(p.client) + '</span>' +
          '<span class="it-title">' + esc(p.title) + '</span><span class="it-disc">' + discLabel(p) + '</span><span class="it-year">' + p.year + '</span></span></a>';
      }).join('') +
      '</div></section>' +

      '<section class="md dark" data-dark id="md">' +
      '<div class="g12 wrap md-grid"><div class="md-left">' +
      heading('h2', 'h2', 'Four movements,\none table.', 'Method') +
      '<div class="md-tabs" role="tablist">' +
      S.METHOD.map(function (m, i) {
        return '<button class="md-tab' + (i ? '' : ' is-on') + '" type="button" role="tab" data-i="' + i + '"><span class="md-tab-n">' + m.n + '</span><span class="md-tab-name">' + m.name + '</span><span class="md-tab-bar"></span></button>';
      }).join('') +
      '</div></div>' +
      '<div class="md-right"><div class="md-stage">' +
      S.METHOD.map(function (m, i) { return plate(m.media, { cls: i ? '' : 'is-on in', manual: true }); }).join('') +
      '</div><div class="md-body" id="mdBody"><p class="st in" data-rv>' + S.METHOD[0].body + '</p></div></div>' +
      '</div></section>' +

      '<section class="tk"><div class="wrap tk-head"><span class="cap paren">On the table this season</span></div>' +
      '<div class="tk-rail" aria-hidden="true">' + S.NOW.concat(S.NOW).map(function (t) { return '<span class="tk-item">' + esc(t) + '</span>'; }).join('') + '</div>' +
      '<p class="skip">' + S.NOW.join(', ') + '</p></section>';
  };

  T.work = function () {
    var total = S.PROJECTS.length;
    var workTitle = (total === 8 ? 'Eight' : String(total)) + ' briefs,\nanswered.';
    return '' +
      '<section class="wk-head wrap"><div class="g12">' +
      heading('h1', 'mega', workTitle, 'Archive') +
      '<p class="st wk-dek" data-rv>Every project here began as a conversation at one of two tables. Filter by discipline or sort by year, and hover a title to bring its plate forward.</p></div>' +
      '<div class="wk-bar" data-rv><div class="ix-row wk-filters" role="group" aria-label="Discipline">' + filterButtons('data-f') + '</div>' +
      '<div class="ix-row wk-sort" role="group" aria-label="Sort"><button class="search-trigger" type="button" data-open-search>Search</button><span class="cap-r" style="color:var(--ink-3)">Sort</span>' +
      '<button class="ix-btn is-on" type="button" data-s="new">Newest</button><button class="ix-btn" type="button" data-s="old">Oldest</button><button class="ix-btn" type="button" data-s="az">A\u2013Z</button></div></div>' +
      '</section>' +
      '<section class="wk-split g12 wrap">' +
      '<div class="wk-sticky"><div class="wk-stage">' +
      S.PROJECTS.map(function (p, i) { return plate(p.slug + '-hero', { cls: i ? '' : 'is-on in', manual: true, attrs: 'data-slug="' + p.slug + '"' }); }).join('') +
      '</div><div class="wk-stage-cap"><span class="cap num" id="wkN">01 / ' + pad(total) + '</span><span class="cap-r" id="wkC"></span></div></div>' +
      '<div class="wk-list" id="wkList">' +
      S.PROJECTS.map(function (p, i) {
        return '<a class="wk-row" href="#case/' + p.slug + '" data-slug="' + p.slug + '" data-d="' + p.disciplines.join(',') + '" data-y="' + p.year + '" data-i="' + i + '" data-cur="Read">' +
          plate(p.slug + '-hero') +
          '<span class="wk-row-n">' + pad(i + 1) + '</span><span class="wk-row-b"><span class="cap">' + esc(p.client) + '</span>' +
          '<span class="wk-row-t">' + esc(p.title) + '</span>' +
          '<span class="wk-row-m"><span class="cap-r">' + discLabel(p) + '</span><span class="cap-r">' + esc(p.city) + '</span><span class="cap-r num">' + p.year + '</span>' + (p.deep ? '<span class="cap-r" style="color:var(--ink-3)">Long read</span>' : '') + '</span>' +
          ab(p.deep ? 'Read the case' : 'See the project', '', '', 'span') + '</span></a>';
      }).join('') +
      '</div></section>';
  };

  function caseHead(p, idx) {
    var meta = [['Client', p.client + ', ' + p.city]].concat(Object.keys(p.meta).map(function (k) { return [k, p.meta[k]]; }));
    return '<section class="cs-head wrap"><div class="g12">' + heading('h1', 'mega', p.title, 'Case ' + pad(idx + 1) + ' \u2014 ' + p.year) + '</div>' +
      '<div class="cs-meta g12" data-rv>' + meta.map(function (m) { return '<div><span class="cap">' + m[0] + '</span><span class="cap-r">' + esc(m[1]) + '</span></div>'; }).join('') + '</div></section>' +
      '<div class="cs-hero" id="csHero">' + plate(p.slug + '-banner', { ratio: 0.56 }) + '</div>' +
      '<section class="cs-dek g12 wrap"><div class="cs-back action-row"><a class="cap ul" href="#work">\u2190 All work</a>' +
      saveBtnMarkup(p.slug, 'case', p.title, p.client + ' \u00b7 ' + p.year, p.slug + '-hero') +
      '<button class="save-btn" type="button" data-print-case>Print / PDF sheet</button>' +
      '</div><p class="st" data-rv>' + esc(p.dek) + '</p></section>';
  }
  function caseNext(idx) {
    var n = S.PROJECTS[(idx + 1) % S.PROJECTS.length];
    return '<a class="cs-next" href="#case/' + n.slug + '" data-cur="Next" data-float="' + n.slug + '-hero">' +
      '<span class="cap paren">Next case</span><span class="disp mega lt" style="display:block" aria-label="' + esc(n.title) + '"><span aria-hidden="true">' + split(n.title) + '</span></span>' +
      '<span class="cap-r" style="display:block;margin-top:3vh">' + esc(n.client) + ' \u2014 ' + n.year + '</span></a>';
  }
  function caseExtensions(p) {
    return '<section class="studio-ext wrap" id="csExt">' +
      '<div class="ext-grid">' +
      '<div class="ext-notes"><span class="cap paren">Private notes</span><h3 class="disp h3">Your table notes.</h3><p class="ext-meta">Stored privately in your account for this case study.</p><div id="csNotesBox"></div></div>' +
      '<div class="ext-comments"><span class="cap paren">Discussion</span><h3 class="disp h3">Reader reflections.</h3><p class="ext-meta">Notes shared by visitors and clients on ' + esc(p.client) + '.</p><div id="csCommentsBox"></div></div>' +
      '</div></section>';
  }
  function outcome(o) {
    return '<span class="disp mega"><span data-count="' + o.n + '">0</span><sub>' + (o.unit || '') + '</sub></span>';
  }

  T['case'] = function (r) {
    var p = r.p, idx = S.PROJECTS.indexOf(p), s = p.slug;
    if (!p.deep) {
      return caseHead(p, idx) +
        '<section class="cs-sum g12 wrap"><span class="cap paren">In short</span><p data-rv>' + esc(p.summary) + '</p></section>' +
        '<section class="cs-sum-pair g12 wrap">' + plate(s + '-hero', { ratio: 0.8 }) + plate(s + '-b', { ratio: 1.25 }) + '</section>' +
        '<section class="wrap"><div class="cs-one g12">' + outcome(p.outcomes[0]) + '<span class="cap">' + esc(p.outcomes[0].label) + '</span></div></section>' +
        caseExtensions(p) +
        caseNext(idx);
    }
    var ch = p.chapters;
    function chapter(i, afterMedia) {
      var c = ch[i];
      return '<article class="cs-ch" id="ch-' + i + '" data-ch="' + i + '"><span class="cap paren">' + ROMAN[i] + ' \u2014 ' + c.label + '</span>' +
        heading('h2', 'h2', c.title) +
        '<div class="cs-cols" data-rv>' + c.body.map(function (t) { return '<p>' + esc(t) + '</p>'; }).join('') + '</div>' +
        (afterMedia || '') +
        (c.threeCol ? '<div class="cs-cols-3" data-rv>' + c.threeCol.map(function (t) { return '<p>' + esc(t) + '</p>'; }).join('') + '</div>' : '') +
        (c.twoCol ? '<div class="cs-cols" data-rv>' + c.twoCol.map(function (t) { return '<p>' + esc(t) + '</p>'; }).join('') + '</div>' : '') +
        '</article>';
    }
    return caseHead(p, idx) +
      '<section class="cs-body g12 wrap">' +
      '<aside class="cs-rail" aria-label="Chapters"><div class="cs-rail-line"><span id="railP"></span></div><div><span class="cap paren" style="display:block;margin-bottom:16px">Chapters</span><ol>' +
      ch.map(function (c, i) { return '<li><button class="cap-r" type="button" data-go="' + i + '">' + ROMAN[i] + '. ' + c.label + '</button></li>'; }).join('') +
      '</ol></div></aside>' +
      '<div class="cs-content" id="csContent">' +
      chapter(0) + chapter(1) +
      '<div class="cs-pair">' + plate(s + '-hero', { ratio: 1.25 }) + plate(s + '-b', { ratio: 1.33 }) + '</div>' +
      chapter(2, '<figure class="cs-wide">' + plate(s + '-c', { ratio: 0.625 }) + '<figcaption class="cs-figcap cap-r">' + esc(MEDIA[s + '-c'].alt) + '</figcaption></figure>') +
      chapter(3) +
      '</div></section>' +
      '<section class="cs-quote">' + heading('blockquote', 'h1', '\u201c' + p.quote.text + '\u201d') + '<span class="cap-r" data-rv>' + esc(p.quote.by) + '</span></section>' +
      '<section class="wrap"><div class="cs-out g12">' + p.outcomes.map(function (o) { return '<div>' + outcome(o) + '<span class="cap">' + esc(o.label) + '</span></div>'; }).join('') + '</div></section>' +
      '<section class="cs-credits g12 wrap"><span class="cap paren">Credits</span><ul>' + p.credits.map(function (c) { return '<li class="cap-r">' + esc(c) + '</li>'; }).join('') + '</ul></section>' +
      caseExtensions(p) +
      caseNext(idx);
  };

  var MAN = ['Carvalho & Reyes is a studio of twenty-two people', { m: 's-room' }, 'working from two long tables, one on Crosby Street and one in Bairro Alto.', { m: 's-sea' },
    'We help hotels, makers, publishers and the occasional distillery', { m: 's-pots' }, 'find the one sentence they were already living by,', { m: 's-stems' },
    'then build everything around it: slowly, by hand, and for as long as it takes.'];

  T.about = function () {
    var man = MAN.map(function (t) {
      if (typeof t === 'object') return '<span class="inl" aria-hidden="true"><img data-media="' + t.m + '" data-ratio="0.55" alt="" crossorigin="anonymous"></span>';
      return t.split(' ').map(function (w) { return '<span class="mw">' + esc(w) + '</span>'; }).join(' ');
    }).join(' ');
    var ny = S.PEOPLE.filter(function (p) { return p.city === 'New York'; }).length;
    var PR = [['1 / span 1', '2 / span 9'], ['4 / span 1', '5 / span 8'], ['2 / span 1', '3 / span 9'], ['6 / span 1', '7 / span 6'], ['1 / span 1', '2 / span 10']];
    return '' +
      '<section class="so-open wrap"><p class="so-man" id="man">' + man + '</p></section>' +

      '<section class="so-ppl"><div class="so-ppl-head g12 wrap">' + heading('h2', 'h2', 'The people\nat the table.') +
      '<div class="ix-row so-filters" role="group" aria-label="City" data-rv>' +
      '<button class="ix-btn is-on" type="button" data-c="All">All<sup>' + pad(S.PEOPLE.length) + '</sup></button>' +
      '<button class="ix-btn" type="button" data-c="New York">New York<sup>' + pad(ny) + '</sup></button>' +
      '<button class="ix-btn" type="button" data-c="Lisbon">Lisbon<sup>' + pad(S.PEOPLE.length - ny) + '</sup></button></div></div>' +
      '<div class="so-list" id="soList">' +
      S.PEOPLE.map(function (p, i) {
        return '<div class="so-row" data-c="' + p.city + '" data-float="p-' + i + '"><span class="cap-r num">' + pad(i + 1) + '</span>' + plate('p-' + i) +
          '<span class="so-row-name">' + esc(p.name) + '</span><span class="cap-r">' + esc(p.role) + '</span><span class="cap-r so-row-city">' + p.city + '</span></div>';
      }).join('') +
      '</div><p class="cap-r wrap" style="margin-top:22px;color:var(--ink-2)">Plus twelve designers, writers, producers and developers across both studios.</p></section>' +

      '<section class="so-cities dark" data-dark><div class="wrap" style="margin-bottom:9vh">' + heading('h2', 'h2', 'Two cities,\nfive hours apart.') + '</div>' +
      '<div class="so-cities-grid">' +
      S.STUDIOS.map(function (s) {
        return '<div class="so-city" data-tz="' + s.tz + '"><span class="cap paren">' + s.city + '</span>' +
          '<div class="so-time"><span class="so-t">--:--</span><small class="so-ap">--</small></div>' +
          '<svg class="so-arc" viewBox="0 0 400 210" aria-hidden="true"><path class="arc" d="M10 200 A190 190 0 0 1 390 200"/><path class="trail" d="M10 200"/><line class="hz" x1="0" y1="200" x2="400" y2="200"/><circle class="sun" r="7" cx="10" cy="200"/></svg>' +
          '<span class="cap so-day">\u2014</span><span class="cap-r">' + s.addr.map(esc).join('<br>') + '</span></div>';
      }).join('') +
      '</div></section>' +

      '<section class="so-pr"><div class="wrap" style="margin-bottom:9vh"><span class="cap paren">Five things we hold to</span></div>' +
      S.PRINCIPLES.map(function (pr, i) {
        return '<div class="so-pr-row" style="--nc:' + PR[i][0] + ';--tc:' + PR[i][1] + '"><span class="cap paren">' + pr.n + '</span>' + heading('p', 'h1', pr.text) + '</div>';
      }).join('') + '</section>' +

      '<section class="so-cl"><div class="g12 wrap"><span class="cap paren" style="grid-column:1 / span 4">In good company</span>' +
      '<p class="st" style="grid-column:7 / span 6;margin:0" data-rv>A partial list of the people who have trusted us with their names, from 2014 to now.</p></div>' +
      '<div class="so-cl-grid">' + S.CLIENTS.map(function (c) { return '<span class="cap-r">' + esc(c) + '</span>'; }).join('') + '</div></section>';
  };

  T.contact = function () {
    function chips(group, list, multi) {
      return '<span class="ct-chips" data-group="' + group + '"' + (multi ? ' data-multi="1"' : '') + '>' +
        list.map(function (c) { return '<button class="ct-chip" type="button" aria-pressed="false" data-v="' + esc(c) + '">' + esc(c) + '</button>'; }).join('<span class="ct-slash">/</span>') + '</span>';
    }
    return '' +
      '<section class="ct-head wrap">' +
      '<form class="ct-form" id="ctForm" novalidate data-rv>' +
      '<span class="lbl-inline paren">Dear Studio</span> Hello Carvalho &amp; Reyes, my name is ' +
      '<input class="ct-in" name="name" placeholder="your name" autocomplete="name" aria-label="Your name"> and I look after ' +
      '<input class="ct-in" name="role" placeholder="what you do" aria-label="Your role"> at ' +
      '<input class="ct-in" name="company" placeholder="your company" autocomplete="organization" aria-label="Company">. ' +
      'We are hoping you can help with ' + chips('help', ['brand strategy', 'a campaign', 'an identity', 'a digital product'], true) +
      ', with a budget somewhere around ' + chips('budget', ['under $60k', '$60\u2013150k', '$150k or more']) +
      ', ideally starting ' + chips('start', ['this season', 'next season', 'when it is right']) + '. ' +
      'In short: <input class="ct-in" name="brief" placeholder="a short note on the brief" aria-label="Brief">. ' +
      'The best way to reach me is <input class="ct-in" type="email" name="email" placeholder="your email" autocomplete="email" aria-label="Email">.' +
      '<div class="ct-attach">' +
      '<div class="ct-attach-row"><span class="cap">Reference or moodboard URL</span><input class="ct-ref-in" type="url" name="referenceUrl" placeholder="https://are.na/... or shared deck / board (optional)" aria-label="Reference moodboard or URL"></div>' +
      '<div id="ctAttachSaved"></div>' +
      '</div>' +
      '<span class="ct-measure" id="ctMeasure" aria-hidden="true"></span>' +
      '<span class="ct-actions" style="display:flex">' + ab('Seal and send', 'submit', 'ab-pill', 'button') +
      '<span class="cap-r" style="max-width:30em">We reply within two working days, from whichever city is awake.</span></span>' +
      '<span class="ct-err cap" id="ctErr" role="alert" style="display:block;margin-top:18px"></span>' +
      '</form>' +
      '<div class="ct-done" id="ctDone" aria-live="polite"></div>' +
      '</section>' +

      '<section class="wrap"><div class="ct-studios g12">' +
      S.STUDIOS.map(function (s) {
        return '<div class="ct-studio"><span class="cap paren">' + s.short + '</span><span class="disp h3">' + s.city + '</span>' +
          s.addr.map(function (a) { return '<span class="cap-r">' + esc(a) + '</span>'; }).join('') +
          '<a class="cap-r ul" style="width:max-content" href="tel:' + s.phone.replace(/\s/g, '') + '">' + s.phone + '</a>' +
          '<span class="cap-r ct-studio-time">Local time <b class="clk" data-tz="' + s.tz + '">--:--</b></span></div>';
      }).join('') +
      '<div class="ct-studio"><span class="cap paren">Press &amp; careers</span><span class="disp h3">Elsewhere</span>' +
      '<a class="cap-r ul" style="width:max-content" href="mailto:' + S.EMAIL + '">' + S.EMAIL + '</a><span class="cap-r">Portfolios welcome. We read them slowly.</span></div>' +
      '</div></section>' +

      '<section class="ct-faq"><div class="wrap ct-faq-head">' + heading('h2', 'h2', 'Before you write.', 'Notes') + '</div>' +
      '<div class="ct-faq-list">' +
      S.FAQ.map(function (f, i) {
        return '<div class="qa"><button class="qa-q" type="button" aria-expanded="false"><span class="cap num">' + pad(i + 1) + '</span><span class="disp h3">' + esc(f.q) + '</span><span class="qa-plus" aria-hidden="true"></span></button>' +
          '<div class="qa-a"><div><p>' + esc(f.a) + '</p></div></div></div>';
      }).join('') +
      '</div></section>';
  };

  T.journal = function (r) {
    var list = S.JOURNAL || [];
    var topics = ['All', 'Strategy', 'Photography', 'Material', 'Craft'];
    var active = r.slug ? list.filter(function (x) { return x.slug === r.slug; })[0] : null;
    if (active) {
      var idx = list.indexOf(active);
      var next = list[(idx + 1) % list.length];
      return '' +
        '<section class="jn-read wrap">' +
        '<div class="jn-read-bar"><a class="cap ul" href="#journal">\u2190 All dispatches</a><div class="action-row"><span class="cap-r">' + esc(active.city) + ' \u2014 ' + esc(active.date) + ' \u00b7 ' + active.readMin + ' min read</span>' +
        saveBtnMarkup('journal-' + active.slug, 'journal', active.title, active.author + ' \u00b7 ' + active.date, active.media) + '</div></div>' +
        '<div class="g12 jn-read-head">' +
        '<div class="jn-read-title">' + heading('h1', 'h1', active.title, 'No. ' + active.n + ' \u2014 ' + active.topic) + '</div>' +
        '<p class="st jn-read-dek" data-rv>' + esc(active.dek) + '</p>' +
        '</div>' +
        '<div class="jn-read-hero">' + plate(active.media, { ratio: 0.56 }) + '</div>' +
        '<div class="g12 jn-read-body">' +
        '<aside class="jn-read-meta"><span class="cap">Written by</span><span class="cap-r">' + esc(active.author) + '</span><span class="cap" style="margin-top:16px">Desk</span><span class="cap-r">' + esc(active.city) + '</span><span class="cap" style="margin-top:16px">Filed under</span><span class="cap-r">' + esc(active.topic) + '</span></aside>' +
        '<div class="jn-read-prose" data-rv>' +
        '<p class="jn-lead">' + esc(active.body[0]) + '</p>' +
        '<blockquote class="jn-quote disp h2">\u201c' + esc(active.pullQuote) + '\u201d</blockquote>' +
        active.body.slice(1).map(function (para) { return '<p>' + esc(para) + '</p>'; }).join('') +
        '</div></div>' +
        '<section class="jn-ext"><span class="cap paren">Discussion</span><h3 class="disp h3">Reader reflections.</h3><div id="jnCommentsBox"></div></section>' +
        '<div class="rule"></div>' +
        '<a class="jn-next" href="#journal/' + next.slug + '" data-cur="(Read)">' +
        '<span class="cap paren">Next dispatch</span><span class="disp h2">' + esc(next.title) + '</span>' +
        '<span class="cap-r">' + esc(next.author) + ' \u2014 ' + esc(next.city) + ', ' + esc(next.date) + '</span></a>' +
        '</section>';
    }
    var lead = list[0];
    return '' +
      '<section class="jn-head wrap"><div class="g12">' +
      heading('h1', 'mega', 'Notes from\ntwo tables.', 'Journal') +
      '<p class="st jn-dek" data-rv>Occasional dispatches on brand strategy, daylight photography, paper stocks, and the quiet mechanics of craft between New York and Lisbon.</p></div>' +
      '<div class="wk-bar" data-rv><div class="ix-row jn-filters" role="group" aria-label="Topic">' +
      topics.map(function (t, i) {
        var cnt = t === 'All' ? list.length : list.filter(function (x) { return x.topic === t; }).length;
        return '<button class="ix-btn' + (i ? '' : ' is-on') + '" type="button" data-jt="' + t + '">' + t + '<sup>' + pad(cnt) + '</sup></button>';
      }).join('') +
      '</div><button class="search-trigger" type="button" data-open-search>Search</button></div></section>' +
      (lead ? '<section class="jn-feat wrap"><a class="jn-feat-card g12" href="#journal/' + lead.slug + '" data-cur="(Read)">' +
        '<div class="jn-feat-img">' + plate(lead.media, { ratio: 0.72 }) + '</div>' +
        '<div class="jn-feat-txt"><span class="cap paren">Lead essay \u2014 ' + esc(lead.topic) + '</span>' +
        '<h2 class="disp h2">' + esc(lead.title) + '</h2>' +
        '<p class="st">' + esc(lead.dek) + '</p>' +
        '<div class="jn-feat-meta"><span class="cap-r">' + esc(lead.author) + ' \u00b7 ' + esc(lead.city) + '</span><span class="cap-r">' + lead.readMin + ' min read \u2192</span></div></div></a></section>' : '') +
      '<section class="jn-list wrap" id="jnList">' +
      list.map(function (e) {
        return '<a class="jn-row" href="#journal/' + e.slug + '" data-topic="' + esc(e.topic) + '" data-float="' + esc(e.media) + '" data-cur="(Read)">' +
          '<span class="cap-r num">(' + esc(e.n) + ')</span>' +
          '<span class="jn-row-t disp h3">' + esc(e.title) + '</span>' +
          '<span class="cap-r">' + esc(e.topic) + '</span>' +
          '<span class="cap-r">' + esc(e.city) + '</span>' +
          '<span class="cap-r num">' + e.readMin + ' min</span>' +
          '</a>';
      }).join('') +
      '</section>';
  };

  T.account = function () {
    return '<div id="acRoot" class="ac-wrap"><section class="ac-signed-out"><span class="cap paren">Studio Account</span><h1 class="disp h1">Loading your table.</h1></section></div>';
  };

  /* ================= ROUTER ================= */
  function parse() {
    var h = (location.hash || '').replace(/^#\/?/, '');
    if (!h || h === 'home') return { name: 'home' };
    if (h === 'work') return { name: 'work' };
    if (h === 'about' || h === 'studio') return { name: 'about' };
    if (h === 'journal') return { name: 'journal' };
    if (h === 'account') return { name: 'account' };
    var jm = h.match(/^journal\/([\w-]+)$/);
    if (jm) return { name: 'journal', slug: jm[1] };
    if (h === 'contact') return { name: 'contact' };
    var m = h.match(/^case\/([\w-]+)$/);
    if (m) {
      var p = S.PROJECTS.filter(function (x) { return x.slug === m[1]; })[0];
      return p ? { name: 'case', p: p } : { name: 'work' };
    }
    return null;
  }
  function routeLabel(r) {
    if (r.name === 'home') return ['Index', 'Carvalho & Reyes'];
    if (r.name === 'work') return ['Archive', 'The work'];
    if (r.name === 'about') return ['Studio', 'Two tables'];
    if (r.name === 'journal') return ['Journal', r.slug ? 'Dispatch' : 'Notes'];
    if (r.name === 'account') return ['Account', 'Your table'];
    if (r.name === 'contact') return ['Contact', 'Dear Studio'];
    return ['Case ' + pad(S.PROJECTS.indexOf(r.p) + 1), r.p.client];
  }
  function routeTitle(r) {
    var l = r.name === 'case' ? r.p.client + ' \u2014 ' + r.p.title : { home: 'Brand Strategy, Editorial Campaigns & Digital Craft', work: 'Work', about: 'Studio', journal: 'Journal', account: 'Account', contact: 'Contact' }[r.name];
    return 'CARVALHO & REYES \u2014 ' + l;
  }

  var hooks = [], cleanups = [], darkEls = [], curRoute = null, revealIO = null;
  var INIT = {};

  function mount(r) {
    cleanups.forEach(function (f) { try { f(); } catch (e) { /* noop */ } });
    cleanups = []; hooks = []; setHover(null);
    curRoute = r;
    view.innerHTML = T[r.name](r) + footer();
    document.title = routeTitle(r);
    document.body.setAttribute('data-route', r.name);
    $$('[data-nav]').forEach(function (a) {
      var n = a.getAttribute('data-nav');
      a.classList.toggle('is-on', n === r.name || (n === 'work' && r.name === 'case'));
    });
    window.scrollTo(0, 0);
    darkEls = $$('[data-dark]', view);
    P.hydrate(view);
    if (INIT[r.name]) INIT[r.name](r);
    initCommon();
    tickClocks(true);
    forceHooks = true;
  }

  function startReveals() {
    if (revealIO) revealIO.disconnect();
    var els = $$('.lt, [data-rv], .plate, .rule, [data-count]', view).filter(function (el) { return !el.hasAttribute('data-manual') && !el.classList.contains('in'); });
    if (RM || !('IntersectionObserver' in window)) { els.forEach(inEl); return; }
    revealIO = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { inEl(e.target); revealIO.unobserve(e.target); } });
    }, { rootMargin: '0px 0px 0px 0px', threshold: 0 });
    els.forEach(function (el) { revealIO.observe(el); });
  }
  function inEl(el) {
    el.classList.add('in');
    if (el.hasAttribute('data-count')) countUp(el);
  }
  function countUp(el) {
    var n = +el.getAttribute('data-count');
    var fmt = function (v) { return v >= 1000 ? v.toLocaleString('en-US') : String(v); };
    if (RM) { el.textContent = fmt(n); return; }
    var t0 = performance.now(), D = 1600;
    (function f(t) {
      var k = Math.min(1, (t - t0) / D), e = k < 0.5 ? 16 * Math.pow(k, 5) : 1 - Math.pow(-2 * k + 2, 5) / 2;
      el.textContent = fmt(Math.round(n * e));
      if (k < 1) requestAnimationFrame(f);
    })(t0);
  }

  var first = true, busy = false, pending = false;
  function go() {
    var r = parse();
    if (!r) {
      if (!first) return;
      r = { name: 'home' };
    }
    closeMenu();
    if (first) {
      first = false;
      mount(r);
      if (RM) { curtain.className = 'curtain'; document.body.classList.remove('is-loading'); startReveals(); return; }
      curtainL.innerHTML = '<span class="disp lt" id="cLt">' + split('Carvalho & Reyes') + '</span>';
      requestAnimationFrame(function () { var c = $('#cLt'); if (c) c.classList.add('in'); });
      setTimeout(function () {
        curtain.classList.add('anim-out');
        document.body.classList.remove('is-loading');
        setTimeout(startReveals, 140);
        setTimeout(function () { curtain.className = 'curtain'; }, 940);
      }, 760);
      return;
    }
    if (busy) { pending = true; return; }
    if (RM) { mount(r); startReveals(); return; }
    busy = true;
    var lab = routeLabel(r);
    curtainL.innerHTML = '<span class="disp lt" id="cLt"><span class="lbl-inline paren">' + esc(lab[0]) + '</span> ' + split(lab[1]) + '</span>';
    curtain.className = 'curtain';
    void curtain.offsetWidth;
    curtain.classList.add('anim-in');
    requestAnimationFrame(function () { var c = $('#cLt'); if (c) c.classList.add('in'); });
    setTimeout(function () {
      mount(r);
      setTimeout(function () {
        curtain.classList.add('anim-out');
        setTimeout(startReveals, 140);
        setTimeout(function () {
          curtain.className = 'curtain'; busy = false;
          if (pending) { pending = false; var nr = parse(); if (nr && (nr.name !== curRoute.name || nr.p !== curRoute.p || nr.slug !== curRoute.slug)) go(); }
        }, 940);
      }, 240);
    }, 920);
  }

  /* ================= COMMON BEHAVIOUR ================= */
  function showToast(msg) {
    var t = $('#toast'); if (!t) return;
    t.textContent = msg; t.classList.add('is-on');
    clearTimeout(t.__timer);
    t.__timer = setTimeout(function () { t.classList.remove('is-on'); }, 3200);
  }

  function syncHeaderAuth() {
    var c = cloud(), snap = c ? c.getSnapshot() : null;
    var lbl = $('#authHeaderLabel'), mLbl = $('#menuAuthLabel');
    if (snap && snap.user) {
      var first = (snap.user.displayName || 'Account').split(' ')[0].slice(0, 14);
      if (lbl) lbl.textContent = first;
      if (mLbl) mLbl.textContent = 'Account';
    } else {
      if (lbl) lbl.textContent = 'Sign in';
      if (mLbl) mLbl.textContent = 'Sign in';
    }
    $$('[data-save-slug]', view).forEach(function (btn) {
      var saved = c && c.isSaved(btn.getAttribute('data-save-slug'));
      btn.classList.toggle('is-saved', !!saved);
      btn.setAttribute('aria-pressed', saved ? 'true' : 'false');
      btn.textContent = saved ? 'Saved' : 'Save';
    });
  }

  function initCommon() {
    var topBtn = $('[data-top]', view);
    if (topBtn) topBtn.addEventListener('click', function () { window.scrollTo({ top: 0, behavior: RM ? 'auto' : 'smooth' }); });
    $$('[data-open-search]', view).forEach(function (b) { b.addEventListener('click', openSearch); });
    $$('[data-print-case]', view).forEach(function (b) { b.addEventListener('click', function () { window.print(); }); });
    $$('[data-save-slug]', view).forEach(function (btn) {
      btn.addEventListener('click', function () {
        var c = cloud();
        if (!c || !c.getSnapshot().user) { openAuth('signin', 'Sign in to save items to your table.'); return; }
        btn.disabled = true;
        c.toggleSavedItem({
          slug: btn.getAttribute('data-save-slug'),
          kind: btn.getAttribute('data-save-kind'),
          title: btn.getAttribute('data-save-title'),
          subtitle: btn.getAttribute('data-save-subtitle'),
          media: btn.getAttribute('data-save-media')
        }).then(function (saved) {
          syncHeaderAuth();
          showToast(saved ? 'Saved to your table.' : 'Removed from saved items.');
        }).catch(function (err) {
          showToast(c.friendlyError(err));
        }).finally(function () { btn.disabled = false; });
      });
    });
    // Footer newsletter form
    var nf = $('#ftNewsForm', view);
    if (nf) {
      var selectedCity = 'Both', msg = $('#ftNewsMsg', view);
      $$('[data-nc]', nf).forEach(function (b) {
        b.addEventListener('click', function () {
          selectedCity = b.getAttribute('data-nc');
          $$('[data-nc]', nf).forEach(function (x) { x.classList.toggle('is-on', x === b); });
        });
      });
      nf.addEventListener('submit', function (e) {
        e.preventDefault();
        var c = cloud(), em = nf.elements.email.value.trim();
        if (!c) { msg.textContent = 'Connecting to studio database...'; return; }
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em)) { msg.textContent = 'Enter a valid email address.'; return; }
        var sb = $('button[type="submit"]', nf); sb.disabled = true;
        c.subscribeNewsletter(em, selectedCity).then(function () {
          msg.textContent = 'Subscribed \u2014 ' + selectedCity + '.';
          nf.elements.email.value = '';
          showToast('Joined quarterly dispatches.');
        }).catch(function (err) {
          msg.textContent = c.friendlyError(err);
        }).finally(function () { sb.disabled = false; });
      });
    }
    syncHeaderAuth();
  }

  /* ---------- hover: cursor label, floating preview, magnetic ---------- */
  var hoverEl = null, curOn = false, floatOn = false;
  var mx = window.innerWidth / 2, my = window.innerHeight / 2, cx = mx, cy = my, fx = mx, fy = my;

  function resetMag(el) {
    if (!el) return;
    var pl = $('.plate', el); if (!pl) return;
    pl.classList.remove('zoom');
    var img = $('img', pl); if (img) { img.style.removeProperty('--mx'); img.style.removeProperty('--my'); }
  }
  function setHover(el) {
    if (el === hoverEl) return;
    resetMag(hoverEl);
    hoverEl = el;
    if (!el || !FINE) { cur.classList.remove('is-on'); floatEl.classList.remove('is-on'); curOn = floatOn = false; return; }
    var ix = el.closest('.ix');
    var indexMode = ix && ix.getAttribute('data-view') === 'index' && el.classList.contains('it');
    var fl = indexMode ? el.getAttribute('data-media') : el.getAttribute('data-float');
    if (fl) {
      floatImg.src = P.render(fl, 1.25);
      if (!floatOn) { fx = mx; fy = my; }
      floatEl.classList.add('is-on'); floatOn = true;
    } else { floatEl.classList.remove('is-on'); floatOn = false; }
    var lab = el.getAttribute('data-cur');
    if (lab && !indexMode) {
      curT.textContent = lab;
      cur.classList.toggle('on-dark', !!el.closest('[data-dark]'));
      if (!curOn) { cx = mx; cy = my; }
      cur.classList.add('is-on'); curOn = true;
    } else { cur.classList.remove('is-on'); curOn = false; }
    if (!indexMode && (el.classList.contains('it') || el.classList.contains('hs-it'))) { var pl = $('.plate', el); if (pl) pl.classList.add('zoom'); }
  }
  document.addEventListener('pointerover', function (e) {
    var t = e.target && e.target.closest ? e.target.closest('[data-cur],[data-float]') : null;
    setHover(t);
  });
  document.addEventListener('pointerleave', function () { setHover(null); });
  var magEl = null;
  document.addEventListener('pointermove', function (e) {
    mx = e.clientX; my = e.clientY;
    if (hoverEl && FINE && (hoverEl.classList.contains('it') || hoverEl.classList.contains('hs-it'))) {
      var ix = hoverEl.closest('.ix');
      if (!(ix && ix.getAttribute('data-view') === 'index')) {
        var pl = $('.plate', hoverEl), img = pl && $('img', pl);
        if (img) {
          var r = pl.getBoundingClientRect();
          var dx = clamp((mx - (r.left + r.width / 2)) / r.width, -0.5, 0.5), dy = clamp((my - (r.top + r.height / 2)) / r.height, -0.5, 0.5);
          img.style.setProperty('--mx', (dx * 20).toFixed(1) + 'px'); img.style.setProperty('--my', (dy * 20).toFixed(1) + 'px');
        }
      }
    }
    var m = e.target && e.target.closest ? e.target.closest('[data-mag]') : null;
    if (magEl && magEl !== m) { magEl.style.transform = ''; magEl = null; }
    if (m && FINE) {
      magEl = m;
      var rr = m.getBoundingClientRect();
      m.style.transform = 'translate3d(' + ((mx - rr.left - rr.width / 2) * 0.22).toFixed(1) + 'px,' + ((my - rr.top - rr.height / 2) * 0.32).toFixed(1) + 'px,0)';
    }
  }, { passive: true });

  /* ---------- frame loop ---------- */
  var lastY = -1, forceHooks = true;
  function frame() {
    var y = window.scrollY || window.pageYOffset || 0;
    if (y !== lastY || forceHooks) {
      lastY = y; forceHooks = false;
      var vh = window.innerHeight;
      // header / ledger polarity
      var hd = false, ld = false;
      for (var i = 0; i < darkEls.length; i++) {
        var r = darkEls[i].getBoundingClientRect();
        if (r.top <= 30 && r.bottom >= 30) hd = true;
        if (r.top <= vh - 22 && r.bottom >= vh - 22) ld = true;
      }
      hdr.classList.toggle('on-dark', hd || menu.classList.contains('is-open'));
      ledger.classList.toggle('on-dark', ld);
      var ftEl = $('.ft', view);
      ledger.classList.toggle('is-hidden', !!(ftEl && ftEl.getBoundingClientRect().top < vh - 16));
      var max = Math.max(1, document.documentElement.scrollHeight - vh);
      progEl.textContent = pad(Math.round(clamp(y / max, 0, 1) * 100), 3);
      for (var k = 0; k < hooks.length; k++) hooks[k](y, vh);
    }
    if (curOn) { cx += (mx - cx) * 0.22; cy += (my - cy) * 0.22; cur.style.transform = 'translate3d(' + cx.toFixed(1) + 'px,' + cy.toFixed(1) + 'px,0)'; }
    if (floatOn) {
      fx += (mx - fx) * 0.14; fy += (my - fy) * 0.14;
      var fw = floatEl.offsetWidth, fh = floatEl.offsetHeight;
      var x = fx + 32, yy = fy - fh / 2;
      if (x + fw > window.innerWidth - 12) x = fx - fw - 32;
      yy = clamp(yy, 12, window.innerHeight - fh - 12);
      floatEl.style.transform = 'translate3d(' + x.toFixed(1) + 'px,' + yy.toFixed(1) + 'px,0)';
    }
    requestAnimationFrame(frame);
  }
  window.addEventListener('resize', function () { forceHooks = true; });

  /* ---------- FLIP ---------- */
  function flip(groups, mutate, opts) {
    opts = opts || {};
    var all = [];
    groups.forEach(function (g) { g.els.forEach(function (el, i) { all.push({ el: el, scale: g.scale, i: i, f: el.getBoundingClientRect() }); }); });
    mutate();
    if (RM) return;
    var dur = opts.dur || 1000, st = opts.stagger == null ? 18 : opts.stagger;
    all.forEach(function (o) {
      var el = o.el;
      if (el.offsetParent === null && getComputedStyle(el).position !== 'fixed') { o.skip = true; return; }
      var l = el.getBoundingClientRect(), f = o.f;
      if (!f.width || !f.height || !l.width || !l.height) { o.skip = true; return; }
      var dx = f.left - l.left, dy = f.top - l.top;
      var sx = o.scale ? f.width / l.width : 1, sy = o.scale ? f.height / l.height : 1;
      if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5 && Math.abs(sx - 1) < 0.01 && Math.abs(sy - 1) < 0.01) { o.skip = true; return; }
      el.style.transition = 'none';
      el.style.transformOrigin = '0 0';
      el.style.transform = 'translate3d(' + dx + 'px,' + dy + 'px,0) scale(' + sx + ',' + sy + ')';
    });
    void document.body.offsetWidth;
    all.forEach(function (o) {
      if (o.skip) return;
      o.el.style.transition = 'transform ' + dur + 'ms cubic-bezier(.84,0,.16,1) ' + (o.i * st) + 'ms';
      o.el.style.transform = '';
    });
    setTimeout(function () {
      all.forEach(function (o) { o.el.style.transition = ''; o.el.style.transformOrigin = ''; o.el.style.transform = ''; });
    }, dur + all.length * st + 60);
  }
  function anchored(section, fn) {
    var t0 = section.getBoundingClientRect().top;
    fn();
    var t1 = section.getBoundingClientRect().top;
    if (Math.abs(t1 - t0) > 1) window.scrollBy(0, t1 - t0);
  }

  /* ================= ROUTE INITIALISERS ================= */
  INIT.home = function () {
    var track = $('#hsTrack');
    hooks.push(function (y) { if (!isMobile()) track.style.transform = 'translate3d(' + (-y * 0.42).toFixed(1) + 'px,0,0)'; });

    var ix = $('#ix'), list = $('#ixList'), items = $$('.it', list);
    var state = { v: 'salon', f: 'All' };
    function visible() { return items.filter(function (it) { return !it.classList.contains('is-hidden'); }); }
    function layout() {
      visible().forEach(function (it, i) {
        var s = SALON[i % SALON.length];
        it.style.setProperty('--c', s.c); it.style.setProperty('--ar', s.ar); it.style.setProperty('--mt', s.mt);
        it.style.setProperty('--mmt', i % 2 ? '16vw' : '0vw'); it.style.setProperty('--mar', i % 2 ? '3 / 4' : '4 / 5');
        it.style.setProperty('--sar', STRIP_AR[i % STRIP_AR.length]);
        it.setAttribute('data-sp', s.sp);
      });
    }
    layout();
    function groups(vis) {
      return [
        { els: vis.map(function (it) { return $('.it-plate', it); }), scale: true },
        { els: vis.map(function (it) { return $('.it-title', it); }), scale: false },
        { els: vis.map(function (it) { return $('.it-client', it); }), scale: false }
      ];
    }
    function setView(v) {
      if (v === state.v) return;
      state.v = v;
      $$('.ix-views .ix-btn', ix).forEach(function (b) { b.classList.toggle('is-on', b.getAttribute('data-v') === v); });
      var vis = visible();
      setHover(null);
      flip(groups(vis), function () {
        anchored(ix, function () {
          ix.setAttribute('data-view', v);
          list.scrollLeft = 0;
          vis.forEach(function (it) { it.classList.remove('is-fresh'); void it.offsetWidth; it.classList.add('is-fresh'); });
          $$('.it-plate img', list).forEach(function (img) { img.style.removeProperty('--py'); });
        });
      });
      // reveal any plate that is now on screen (strip/index)
      setTimeout(function () { visible().forEach(function (it) { var p = $('.it-plate', it); if (!p.classList.contains('in')) { var r = p.getBoundingClientRect(); if (r.top < window.innerHeight && r.bottom > 0 && r.left < window.innerWidth) p.classList.add('in'); } }); }, 60);
      forceHooks = true;
    }
    var filterTimer = null;
    cleanups.push(function () { clearTimeout(filterTimer); });
    function setFilter(f) {
      if (f === state.f) return;
      state.f = f;
      clearTimeout(filterTimer);
      $$('.ix-filters .ix-btn', ix).forEach(function (b) { b.classList.toggle('is-on', b.getAttribute('data-f') === f); });
      var match = function (it) { return f === 'All' || it.getAttribute('data-d').split(',').indexOf(f) > -1; };
      items.forEach(function (it) { if (match(it)) it.classList.remove('is-out'); });
      var leaving = items.filter(function (it) { return !it.classList.contains('is-hidden') && !match(it); });
      var entering = items.filter(function (it) { return it.classList.contains('is-hidden') && match(it); });
      leaving.forEach(function (it) { it.classList.add('is-out'); });
      setHover(null);
      filterTimer = setTimeout(function () {
        if (state.f !== f) return;
        var stay = visible().filter(function (it) { return leaving.indexOf(it) < 0; });
        flip(groups(stay), function () {
          anchored(ix, function () {
            leaving.forEach(function (it) { it.classList.add('is-hidden'); it.classList.remove('is-out'); });
            entering.forEach(function (it) { it.classList.remove('is-hidden'); var p = $('.it-plate', it); p.classList.remove('in'); it.style.opacity = '0'; });
            layout();
          });
        });
        entering.forEach(function (it, i) {
          setTimeout(function () {
            if (state.f !== f) return;
            it.style.transition = 'opacity 600ms cubic-bezier(.65,.07,.075,.95)'; it.style.opacity = '1';
            var p = $('.it-plate', it); P.paint($('img', p)); p.classList.add('in');
            setTimeout(function () { it.style.transition = ''; it.style.opacity = ''; }, 700);
          }, 380 + i * 90);
        });
        forceHooks = true;
      }, leaving.length ? 320 : 0);
    }
    ix.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      if (b.hasAttribute('data-v')) setView(b.getAttribute('data-v'));
      if (b.hasAttribute('data-f')) setFilter(b.getAttribute('data-f'));
    });
    // strip view: reveal plates as the row scrolls horizontally
    list.addEventListener('scroll', function () {
      if (state.v !== 'strip') return;
      visible().forEach(function (it) { var p = $('.it-plate', it); if (!p.classList.contains('in')) { var r = p.getBoundingClientRect(); if (r.left < window.innerWidth) { P.paint($('img', p)); p.classList.add('in'); } } });
    }, { passive: true });
    // salon parallax
    hooks.push(function (y, vh) {
      if (state.v !== 'salon' || RM) return;
      visible().forEach(function (it) {
        var p = $('.it-plate', it), r = p.getBoundingClientRect();
        if (r.bottom < -100 || r.top > vh + 100) return;
        var prog = (r.top + r.height / 2 - vh / 2) / vh;
        var amp = Math.min(r.height * 0.05, 30);
        $('img', p).style.setProperty('--py', clamp(-prog * amp * 2 * (+it.getAttribute('data-sp') || 1), -amp, amp).toFixed(1) + 'px');
      });
    });

    // method tabs (auto-advance on bar completion)
    var md = $('#md'), tabs = $$('.md-tab', md), plates = $$('.md-stage .plate', md), body = $('#mdBody'), curTab = 0;
    function setTab(i) {
      if (i === curTab) return;
      var prev = curTab; curTab = i;
      tabs.forEach(function (t, k) { t.classList.remove('is-on'); t.setAttribute('aria-selected', k === i ? 'true' : 'false'); });
      void md.offsetWidth;
      tabs[i].classList.add('is-on');
      plates.forEach(function (p, k) { p.classList.remove('is-prev'); if (k !== i && k !== prev) p.classList.remove('is-on'); });
      plates[prev].classList.remove('is-on'); plates[prev].classList.add('is-prev');
      P.paint($('img', plates[i]));
      plates[i].classList.add('is-on', 'in');
      setTimeout(function () { plates[prev].classList.remove('is-prev'); }, 1000);
      body.innerHTML = '<p class="st" data-rv>' + S.METHOD[i].body + '</p>';
      requestAnimationFrame(function () { requestAnimationFrame(function () { var p = $('p', body); if (p) p.classList.add('in'); }); });
    }
    tabs.forEach(function (t, k) {
      t.addEventListener('click', function () { setTab(k); });
      if (!RM) $('.md-tab-bar', t).addEventListener('animationend', function () { if (t.classList.contains('is-on')) setTab((k + 1) % tabs.length); });
    });
    md.addEventListener('pointerenter', function () { md.classList.add('is-paused'); });
    md.addEventListener('pointerleave', function () { md.classList.remove('is-paused'); });
    S.METHOD.forEach(function (m) { P.render(m.media, 1.25); });
  };

  INIT.work = function () {
    var list = $('#wkList'), rows = $$('.wk-row', list), stage = $$('.wk-stage .plate'), nEl = $('#wkN'), cEl = $('#wkC');
    var active = null, state = { f: 'All', s: 'new' };
    function vis() { return rows.filter(function (r) { return !r.classList.contains('is-hidden'); }); }
    function setActive(slug) {
      if (slug === active) return;
      var prev = active; active = slug;
      rows.forEach(function (r) { r.classList.toggle('is-on', r.getAttribute('data-slug') === slug); });
      list.classList.add('has-active');
      stage.forEach(function (p) {
        var s = p.getAttribute('data-slug');
        p.classList.remove('is-prev');
        if (s === prev) { p.classList.remove('is-on'); p.classList.add('is-prev'); }
        else if (s !== slug) p.classList.remove('is-on');
      });
      var on = stage.filter(function (p) { return p.getAttribute('data-slug') === slug; })[0];
      if (on) { P.paint($('img', on)); on.classList.add('is-on', 'in'); }
      var v = vis(), idx = v.map(function (r) { return r.getAttribute('data-slug'); }).indexOf(slug);
      var p = S.PROJECTS.filter(function (x) { return x.slug === slug; })[0];
      nEl.textContent = pad(idx + 1) + ' / ' + pad(v.length);
      cEl.textContent = p.client + ' \u2014 ' + p.year;
    }
    setActive(rows[0].getAttribute('data-slug'));
    rows.forEach(function (r) { r.addEventListener('pointerenter', function () { if (!isMobile()) setActive(r.getAttribute('data-slug')); }); });
    hooks.push(function (y, vh) {
      if (isMobile()) return;
      var best = null, bd = 1e9;
      vis().forEach(function (r) {
        var b = r.getBoundingClientRect(), d = Math.abs(b.top + b.height / 2 - vh * 0.45);
        if (d < bd) { bd = d; best = r; }
      });
      if (best && y > 40) setActive(best.getAttribute('data-slug'));
    });
    function apply() {
      var match = function (r) { return state.f === 'All' || r.getAttribute('data-d').split(',').indexOf(state.f) > -1; };
      var order = rows.slice().sort(function (a, b) {
        if (state.s === 'az') return $('.wk-row-t', a).textContent.localeCompare($('.wk-row-t', b).textContent);
        var d = (+b.getAttribute('data-y')) - (+a.getAttribute('data-y'));
        if (state.s === 'old') d = -d;
        return d || ((+a.getAttribute('data-i')) - (+b.getAttribute('data-i')));
      });
      flip([{ els: vis(), scale: false }], function () {
        order.forEach(function (r) { list.appendChild(r); r.classList.toggle('is-hidden', !match(r)); });
        rows = order;
      }, { dur: 1000, stagger: 24 });
      var first = vis()[0];
      active = null;
      if (first) setActive(first.getAttribute('data-slug'));
      forceHooks = true;
    }
    $('.wk-bar').addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      if (b.hasAttribute('data-f')) { state.f = b.getAttribute('data-f'); $$('.wk-filters .ix-btn').forEach(function (x) { x.classList.toggle('is-on', x === b); }); }
      if (b.hasAttribute('data-s')) { state.s = b.getAttribute('data-s'); $$('.wk-sort .ix-btn').forEach(function (x) { x.classList.toggle('is-on', x === b); }); }
      apply();
    });
  };

  function renderCommentsBox(container, slug) {
    if (!container) return;
    var c = cloud();
    var snap = c ? c.getSnapshot() : { user: null, isAdmin: false };
    container.innerHTML = (snap.user
      ? '<form class="ext-form" data-comment-form><textarea name="text" maxlength="1000" placeholder="Share a quiet observation or note..." required></textarea><div class="ext-form-row"><span class="ext-meta">Posting as ' + esc(snap.user.displayName) + '</span><button class="save-btn" type="submit">Post note</button></div></form>'
      : '<div class="ext-form"><p class="ext-empty">Sign in to join the discussion.</p><button class="save-btn" type="button" data-prompt-auth>Sign in to post</button></div>') +
      '<div class="ext-list" data-comments-list><p class="ext-empty">Loading notes...</p></div>';
    var promptBtn = $('[data-prompt-auth]', container);
    if (promptBtn) promptBtn.addEventListener('click', function () { openAuth('signin', 'Sign in to post a note.'); });
    var listEl = $('[data-comments-list]', container);
    function load() {
      if (!c) { listEl.innerHTML = '<p class="ext-empty">Connecting...</p>'; return; }
      c.getComments(slug).then(function (items) {
        if (!items.length) { listEl.innerHTML = '<p class="ext-empty">No reflections yet. Start the margin notes.</p>'; return; }
        var curUid = c.getSnapshot().user ? c.getSnapshot().user.uid : null;
        var adm = c.getSnapshot().isAdmin;
        listEl.innerHTML = items.map(function (it) {
          var canDel = curUid && (it.authorId === curUid || adm);
          return '<div class="ext-item"><div class="ext-item-head"><span class="cap">' + esc(it.authorName) + '</span><span class="ext-meta">' + esc(it.dateLabel || '') + '</span></div>' +
            '<p>' + esc(it.text) + '</p>' +
            (canDel ? '<div class="ext-actions"><button type="button" data-del-comment="' + esc(it.id) + '">Delete</button></div>' : '') + '</div>';
        }).join('');
        $$('[data-del-comment]', listEl).forEach(function (b) {
          b.addEventListener('click', function () {
            c.deleteComment(slug, b.getAttribute('data-del-comment')).then(function () { showToast('Comment deleted.'); load(); }).catch(function (err) { showToast(c.friendlyError(err)); });
          });
        });
      }).catch(function () { listEl.innerHTML = '<p class="ext-empty">Could not load reflections right now.</p>'; });
    }
    var form = $('[data-comment-form]', container);
    if (form) {
      form.addEventListener('submit', function (e) {
        e.preventDefault();
        var txt = form.elements.text.value.trim(); if (!txt) return;
        var btn = $('button[type="submit"]', form); btn.disabled = true;
        c.addComment(slug, txt).then(function () { form.reset(); showToast('Reflection posted.'); load(); }).catch(function (err) { showToast(c.friendlyError(err)); }).finally(function () { btn.disabled = false; });
      });
    }
    load();
  }

  function renderCaseNotesBox(container, projectSlug, projectTitle) {
    if (!container) return;
    var c = cloud(), snap = c ? c.getSnapshot() : { user: null };
    if (!snap.user) {
      container.innerHTML = '<div class="ext-form"><p class="ext-empty">Keep private creative notes, material references, or feedback tied to this case study.</p><button class="save-btn" type="button" data-prompt-auth>Sign in for private notes</button></div>';
      $('[data-prompt-auth]', container).addEventListener('click', function () { openAuth('signin', 'Sign in to keep private notes.'); });
      return;
    }
    var editingNoteId = null;
    container.innerHTML = '<form class="ext-form" data-note-form><textarea name="text" maxlength="2000" placeholder="Add a private note on ' + esc(projectTitle) + '..." required></textarea><div class="ext-form-row"><span class="ext-meta">Only visible to you</span><button class="save-btn" type="submit">Save note</button></div></form><div class="ext-list" data-notes-list><p class="ext-empty">Loading notes...</p></div>';
    var listEl = $('[data-notes-list]', container);
    function renderNotesList(items) {
      if (!items.length) { listEl.innerHTML = '<p class="ext-empty">No private notes yet for this case.</p>'; return; }
      listEl.innerHTML = items.map(function (it) {
        if (editingNoteId === it.id) {
          return '<div class="ext-item"><form class="inline-edit-box" data-note-edit-id="' + esc(it.id) + '">' +
            '<textarea name="editText" maxlength="2000" required>' + esc(it.text) + '</textarea>' +
            '<div class="ext-form-row"><button class="save-btn" type="submit">Save changes</button><button class="cap ul" type="button" data-cancel-note>Cancel</button></div>' +
            '</form></div>';
        }
        return '<div class="ext-item"><div class="ext-item-head"><span class="ext-meta">' + esc(it.dateLabel || '') + '</span></div><p>' + esc(it.text) + '</p>' +
          '<div class="ext-actions"><button type="button" data-edit-note="' + esc(it.id) + '">Edit</button><button type="button" data-del-note="' + esc(it.id) + '">Delete</button></div></div>';
      }).join('');
      $$('[data-edit-note]', listEl).forEach(function (b) {
        b.addEventListener('click', function () {
          editingNoteId = b.getAttribute('data-edit-note');
          renderNotesList(items);
        });
      });
      $$('[data-cancel-note]', listEl).forEach(function (b) {
        b.addEventListener('click', function () {
          editingNoteId = null;
          renderNotesList(items);
        });
      });
      $$('[data-note-edit-id]', listEl).forEach(function (f) {
        f.addEventListener('submit', function (e) {
          e.preventDefault();
          var id = f.getAttribute('data-note-edit-id');
          var txt = f.elements.editText.value.trim();
          if (!txt) return;
          var sb = $('button[type="submit"]', f); sb.disabled = true;
          c.updateNote(id, projectSlug, projectTitle, txt).then(function () {
            editingNoteId = null;
            showToast('Note updated.');
            load();
          }).catch(function (err) {
            showToast(c.friendlyError(err));
            sb.disabled = false;
          });
        });
      });
      $$('[data-del-note]', listEl).forEach(function (b) {
        b.addEventListener('click', function () {
          c.deleteNote(b.getAttribute('data-del-note')).then(function () { showToast('Note deleted.'); load(); }).catch(function (err) { showToast(c.friendlyError(err)); });
        });
      });
    }
    function load() {
      c.getNotes(projectSlug).then(function (items) {
        renderNotesList(items);
      }).catch(function () { listEl.innerHTML = '<p class="ext-empty">Could not load notes.</p>'; });
    }
    var form = $('[data-note-form]', container);
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var txt = form.elements.text.value.trim(); if (!txt) return;
      var btn = $('button[type="submit"]', form); btn.disabled = true;
      c.addNote(projectSlug, projectTitle, txt).then(function () { form.reset(); showToast('Private note saved.'); load(); }).catch(function (err) { showToast(c.friendlyError(err)); }).finally(function () { btn.disabled = false; });
    });
    load();
  }

  INIT['case'] = function (r) {
    var hero = $('#csHero .plate'), img = hero && $('img', hero);
    hooks.push(function (y, vh) {
      if (!img || RM) return;
      var b = hero.getBoundingClientRect();
      if (b.bottom < 0 || b.top > vh) return;
      var amp = b.height * 0.06;
      img.style.setProperty('--py', clamp((vh / 2 - (b.top + b.height / 2)) * 0.12, -amp, amp).toFixed(1) + 'px');
    });
    // Lightbox for case study plates
    var galleryPlates = $$('.cs-hero .plate, .cs-pair .plate, .cs-wide .plate, .cs-sum-pair .plate', view);
    var lbItems = galleryPlates.map(function (pl) {
      var im = $('img', pl), id = im && im.getAttribute('data-media');
      return { src: im ? im.src : '', alt: (id && MEDIA[id] && MEDIA[id].alt) || r.p.title };
    });
    galleryPlates.forEach(function (pl, idx) {
      pl.setAttribute('role', 'button'); pl.setAttribute('tabindex', '0'); pl.setAttribute('aria-label', 'Inspect image');
      var open = function () { openLightbox(lbItems.map(function (x, k) { var im = $('img', galleryPlates[k]); return { src: im ? im.src : x.src, alt: x.alt }; }), idx); };
      pl.addEventListener('click', open);
      pl.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } });
    });
    // Notes & comments
    renderCaseNotesBox($('#csNotesBox', view), r.p.slug, r.p.client + ' \u2014 ' + r.p.title);
    renderCommentsBox($('#csCommentsBox', view), r.p.slug);
    var onCloud = function () {
      if (curRoute && curRoute.name === 'case' && curRoute.p.slug === r.p.slug) {
        renderCaseNotesBox($('#csNotesBox', view), r.p.slug, r.p.client + ' \u2014 ' + r.p.title);
        renderCommentsBox($('#csCommentsBox', view), r.p.slug);
      }
    };
    window.addEventListener('studio-cloud-change', onCloud);
    cleanups.push(function () { window.removeEventListener('studio-cloud-change', onCloud); });

    if (!r.p.deep) return;
    var content = $('#csContent'), chs = $$('.cs-ch', content), btns = $$('.cs-rail [data-go]'), rail = $('#railP');
    btns.forEach(function (b) {
      b.addEventListener('click', function () {
        var t = chs[+b.getAttribute('data-go')];
        window.scrollTo({ top: t.getBoundingClientRect().top + window.scrollY - 110, behavior: RM ? 'auto' : 'smooth' });
      });
    });
    hooks.push(function (y, vh) {
      var c = content.getBoundingClientRect();
      var p = clamp((vh * 0.4 - c.top) / Math.max(1, c.height), 0, 1);
      rail.style.setProperty('--p', p.toFixed(3));
      var on = 0;
      chs.forEach(function (ch, i) { if (ch.getBoundingClientRect().top < vh * 0.45) on = i; });
      btns.forEach(function (b, i) { b.classList.toggle('is-on', i === on); });
    });
  };

  INIT.about = function () {
    var man = $('#man'), parts = $$('.mw, .inl', man);
    hooks.push(function (y, vh) {
      var line = vh * 0.8;
      for (var i = 0; i < parts.length; i++) {
        var t = parts[i].getBoundingClientRect().top;
        var on = t < line;
        if (on !== parts[i].classList.contains('ink')) {
          parts[i].classList.toggle('ink', on);
          if (on && parts[i].classList.contains('inl')) P.paint($('img', parts[i]));
        }
      }
    });
    var soList = $('#soList'), rows = $$('.so-row', soList), f = 'All';
    $('.so-filters').addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      var c = b.getAttribute('data-c'); if (c === f) return; f = c;
      $$('.so-filters .ix-btn').forEach(function (x) { x.classList.toggle('is-on', x === b); });
      var match = function (r) { return f === 'All' || r.getAttribute('data-c') === f; };
      var leaving = rows.filter(function (r) { return !r.classList.contains('is-hidden') && !match(r); });
      leaving.forEach(function (r) { r.classList.add('is-out'); });
      setHover(null);
      setTimeout(function () {
        var stay = rows.filter(function (r) { return !r.classList.contains('is-hidden') && leaving.indexOf(r) < 0; });
        flip([{ els: stay, scale: false }], function () {
          rows.forEach(function (r) {
            var m = match(r), was = r.classList.contains('is-hidden');
            r.classList.toggle('is-hidden', !m); r.classList.remove('is-out');
            if (m && was) { r.style.opacity = '0'; requestAnimationFrame(function () { r.style.transition = 'opacity 600ms cubic-bezier(.65,.07,.075,.95) 300ms'; r.style.opacity = '1'; setTimeout(function () { r.style.transition = ''; r.style.opacity = ''; }, 1000); }); }
          });
        }, { stagger: 30 });
      }, leaving.length ? 320 : 0);
    });
    $$('.so-row .plate', soList).forEach(function () {});
  };

  INIT.contact = function () {
    var form = $('#ctForm'), meas = $('#ctMeasure'), err = $('#ctErr'), done = $('#ctDone');
    var attachBox = $('#ctAttachSaved', form);
    var inputs = $$('.ct-in', form);
    function fit(inp) {
      meas.textContent = inp.value || inp.placeholder;
      var maxW = Math.max(120, form.clientWidth - 8);
      inp.style.width = Math.min(maxW, meas.offsetWidth + 10) + 'px';
    }
    function renderSavedAttachments() {
      if (!attachBox) return;
      var c = cloud(), snap = c ? c.getSnapshot() : null;
      var savedCases = snap && snap.user ? (snap.savedItems || []).filter(function (x) { return x.kind === 'case'; }) : [];
      if (!savedCases.length) {
        attachBox.innerHTML = snap && snap.user
          ? '<span class="ext-meta">Save any case study while browsing to attach it here as a tonal reference.</span>'
          : '';
        return;
      }
      var selected = {};
      $$('[data-group="attach"] .ct-chip.is-on', attachBox).forEach(function (x) { selected[x.getAttribute('data-v')] = true; });
      attachBox.innerHTML = '<div class="ct-attach-chips"><span class="cap" style="margin-right:4px">Attach saved cases</span>' +
        '<span class="ct-chips" data-group="attach" data-multi="1">' +
        savedCases.slice(0, 8).map(function (it) {
          var on = !!selected[it.slug];
          return '<button class="ct-chip' + (on ? ' is-on' : '') + '" type="button" aria-pressed="' + (on ? 'true' : 'false') + '" data-v="' + esc(it.slug) + '">' + esc(it.title) + '</button>';
        }).join('<span class="ct-slash">/</span>') +
        '</span></div>';
    }
    renderSavedAttachments();
    window.addEventListener('studio-cloud-change', renderSavedAttachments);
    cleanups.push(function () { window.removeEventListener('studio-cloud-change', renderSavedAttachments); });

    inputs.forEach(function (inp) {
      fit(inp);
      inp.addEventListener('input', function () { fit(inp); inp.classList.remove('is-err'); });
    });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { inputs.forEach(fit); });
    var onR = function () { inputs.forEach(fit); };
    window.addEventListener('resize', onR);
    cleanups.push(function () { window.removeEventListener('studio-cloud-change', renderSavedAttachments); window.removeEventListener('resize', onR); });
    form.addEventListener('click', function (e) {
      var c = e.target.closest('.ct-chip'); if (!c) return;
      var g = c.parentNode, multi = g.hasAttribute('data-multi');
      if (!multi) $$('.ct-chip', g).forEach(function (x) { if (x !== c) { x.classList.remove('is-on'); x.setAttribute('aria-pressed', 'false'); } });
      var on = !c.classList.contains('is-on');
      c.classList.toggle('is-on', on); c.setAttribute('aria-pressed', on ? 'true' : 'false');
      err.textContent = '';
    });
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var name = form.elements.name, email = form.elements.email, bad = [];
      if (!name.value.trim()) { name.classList.add('is-err'); bad.push('your name'); }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.value.trim())) { email.classList.add('is-err'); bad.push('an email we can reply to'); }
      if (!$$('[data-group="help"] .ct-chip.is-on', form).length) bad.push('what we can help with');
      if (bad.length) { err.textContent = 'Almost \u2014 we still need ' + bad.join(', ') + '.'; return; }
      var nyH = timeParts('America/New_York').h, lsH = timeParts('Europe/Lisbon').h;
      var awake = (nyH >= 8 && nyH < 20) && (lsH >= 8 && lsH < 20) ? 'both studios' : (lsH >= 8 && lsH < 20 ? 'Lisbon' : 'New York');
      var assignedCity = awake === 'both studios' ? 'Both studios' : awake;
      var first = name.value.trim().split(' ')[0];
      var services = $$('[data-group="help"] .ct-chip.is-on', form).map(function (x) { return x.getAttribute('data-v'); });
      var budgetEl = $('[data-group="budget"] .ct-chip.is-on', form);
      var startEl = $('[data-group="start"] .ct-chip.is-on', form);
      var attachedSlugs = $$('[data-group="attach"] .ct-chip.is-on', form).map(function (x) { return x.getAttribute('data-v'); });
      var referenceUrl = form.elements.referenceUrl ? form.elements.referenceUrl.value.trim() : '';
      var submitBtn = $('button[type="submit"]', form);
      submitBtn.disabled = true; err.textContent = '';
      var c = cloud();
      var savePromise = c ? c.submitInquiry({
        name: name.value.trim(),
        role: form.elements.role.value.trim(),
        company: form.elements.company.value.trim(),
        email: email.value.trim(),
        services: services,
        budget: budgetEl ? budgetEl.getAttribute('data-v') : 'Not specified',
        start: startEl ? startEl.getAttribute('data-v') : 'Flexible',
        brief: form.elements.brief.value.trim(),
        attachedSlugs: attachedSlugs,
        referenceUrl: referenceUrl,
        assignedCity: assignedCity
      }) : Promise.resolve('');
      savePromise.then(function () {
        var signedIn = c && c.getSnapshot().user;
        showToast('Brief stored and sent to ' + awake + '.');
        form.style.transition = 'opacity 400ms cubic-bezier(.65,.07,.075,.95)'; form.style.opacity = '0';
        setTimeout(function () {
          form.style.display = 'none';
          done.innerHTML = heading('h2', 'h1', 'Thank you, ' + first + '. Your letter is on the table in ' + awake + '.', 'Received') +
            '<p class="st" data-rv style="margin-top:4vh">Saved to our studio ledger. Expect a reply within two working days.</p>' +
            '<div class="action-row" style="margin-top:4vh" data-rv>' + ab('Write another', '', '', 'button') +
            (signedIn ? '<a class="ab ab-pill" href="#account"><span class="ab-t">Track in account</span></a>' : '') + '</div>';
          done.classList.add('is-on');
          requestAnimationFrame(function () { requestAnimationFrame(function () { $$('.lt, [data-rv]', done).forEach(function (x) { x.classList.add('in'); }); }); });
          $('button', done).addEventListener('click', function () {
            form.reset(); $$('.ct-chip', form).forEach(function (x) { x.classList.remove('is-on'); x.setAttribute('aria-pressed', 'false'); });
            inputs.forEach(fit); done.classList.remove('is-on'); done.innerHTML = '';
            form.style.display = ''; requestAnimationFrame(function () { form.style.opacity = '1'; });
          });
        }, 420);
      }).catch(function (error) {
        err.textContent = c ? c.friendlyError(error) : 'Could not submit your brief right now.';
      }).finally(function () { submitBtn.disabled = false; });
    });
    $$('.qa').forEach(function (qa) {
      var q = $('.qa-q', qa);
      q.addEventListener('click', function () {
        var open = !qa.classList.contains('is-open');
        qa.classList.toggle('is-open', open); q.setAttribute('aria-expanded', open ? 'true' : 'false');
      });
    });
  };

  INIT.journal = function (r) {
    if (r && r.slug) {
      renderCommentsBox($('#jnCommentsBox', view), 'journal-' + r.slug);
      var onC = function () {
        if (curRoute && curRoute.name === 'journal' && curRoute.slug === r.slug) {
          renderCommentsBox($('#jnCommentsBox', view), 'journal-' + r.slug);
        }
      };
      window.addEventListener('studio-cloud-change', onC);
      cleanups.push(function () { window.removeEventListener('studio-cloud-change', onC); });
      return;
    }
    var btns = $$('.jn-filters [data-jt]', view);
    var rows = $$('#jnList .jn-row', view);
    btns.forEach(function (b) {
      b.addEventListener('click', function () {
        var t = b.getAttribute('data-jt');
        btns.forEach(function (x) { x.classList.toggle('is-on', x === b); });
        rows.forEach(function (r) {
          r.classList.toggle('is-hidden', t !== 'All' && r.getAttribute('data-topic') !== t);
        });
      });
    });
  };

  INIT.account = function () {
    var root = $('#acRoot', view), activeTab = 'saved', deskTab = 'briefs';
    var deskBriefFilter = 'All', editingBriefId = null, editingNoteId = null;
    var editingCaseSlug = null, editingJournalSlug = null;

    function resolveCaseLink(slug) {
      var p = S.PROJECTS.filter(function (x) { return x.slug === slug; })[0];
      return '<a href="#case/' + esc(slug) + '">' + esc(p ? p.client + ' \u2014 ' + p.title : slug) + '</a>';
    }
    function safeExternalUrl(u) {
      return u && /^https?:\/\//i.test(u) ? u : '';
    }
    function renderAttachmentLinks(it) {
      var links = [];
      if (it.attachedSlugs && it.attachedSlugs.length) {
        links.push('<span>Refs: ' + it.attachedSlugs.map(resolveCaseLink).join(', ') + '</span>');
      }
      var ext = safeExternalUrl(it.referenceUrl);
      if (ext) {
        links.push('<a href="' + esc(ext) + '" target="_blank" rel="noopener noreferrer">Moodboard / URL \u2197</a>');
      }
      return links.length ? '<div class="ac-meta-links">' + links.join(' \u00b7 ') + '</div>' : '';
    }

    function render() {
      var c = cloud();
      if (!c || !c.getSnapshot().authReady) {
        root.innerHTML = '<section class="ac-signed-out"><span class="cap paren">Studio Account</span><h1 class="disp h1">Connecting...</h1></section>';
        return;
      }
      var snap = c.getSnapshot();
      if (!snap.user) {
        root.innerHTML = '<section class="ac-signed-out"><span class="cap paren">Studio Account</span><h1 class="disp h1">Keep a seat at the table.</h1><p class="st">Sign in or create an account to save case studies, keep private project notes, manage your newsletter preferences, and track submitted briefs.</p><div class="action-row"><button class="auth-submit" style="width:auto" type="button" id="acSignInBtn">Sign in</button><button class="save-btn" type="button" id="acSignUpBtn">Create account</button></div></section>';
        $('#acSignInBtn', root).addEventListener('click', function () { openAuth('signin'); });
        $('#acSignUpBtn', root).addEventListener('click', function () { openAuth('signup'); });
        return;
      }
      var u = snap.user;
      var statusLabels = { received: 'Received', in_review: 'In review', scheduled: 'Scheduled', archived: 'Archived' };
      root.innerHTML = '<section class="ac-head wrap g12">' +
        '<div style="grid-column:1 / span 8"><span class="cap paren">Studio Account' + (snap.isAdmin ? ' \u00b7 Admin' : '') + '</span><h1 class="disp mega">' + esc(u.displayName) + '</h1></div>' +
        '<div class="ac-head-side"><span class="cap-r">' + esc(u.email) + '</span><button class="save-btn" type="button" id="acSignOut">Sign out</button></div></section>' +
        (!u.emailVerified ? '<div class="ac-verify"><span class="cap-r">Your email is not yet verified. Check your inbox to unlock full verification.</span><button class="cap ul" type="button" id="acResend">Resend link</button></div>' : '') +
        '<div class="ac-tabs"><div class="ac-tab-row" role="tablist">' +
        '<button class="ix-btn' + (activeTab === 'saved' ? ' is-on' : '') + '" type="button" data-ac-tab="saved">Saved<sup>' + pad(snap.savedItems.length) + '</sup></button>' +
        '<button class="ix-btn' + (activeTab === 'briefs' ? ' is-on' : '') + '" type="button" data-ac-tab="briefs">Briefs</button>' +
        '<button class="ix-btn' + (activeTab === 'notes' ? ' is-on' : '') + '" type="button" data-ac-tab="notes">Notes</button>' +
        '<button class="ix-btn' + (activeTab === 'profile' ? ' is-on' : '') + '" type="button" data-ac-tab="profile">Profile</button>' +
        (snap.isAdmin ? '<button class="ix-btn' + (activeTab === 'admin' ? ' is-on' : '') + '" type="button" data-ac-tab="admin">Studio Desk</button>' : '') +
        '</div><a class="cap ul" href="#contact">Start a brief \u2192</a></div>' +
        '<section class="ac-body" id="acBody"></section>';
      $('#acSignOut', root).addEventListener('click', function () { c.signOutUser().then(function () { showToast('Signed out.'); }); });
      var resend = $('#acResend', root);
      if (resend) resend.addEventListener('click', function () { c.resendVerification().then(function () { showToast('Verification email sent.'); }).catch(function (e) { showToast(c.friendlyError(e)); }); });
      $$('[data-ac-tab]', root).forEach(function (b) {
        b.addEventListener('click', function () { activeTab = b.getAttribute('data-ac-tab'); editingBriefId = null; editingNoteId = null; render(); });
      });
      var body = $('#acBody', root);

      if (activeTab === 'saved') {
        if (!snap.savedItems.length) {
          body.innerHTML = '<p class="ext-empty">Nothing saved yet. Open any case study or journal essay and click Save.</p><a class="ab ab-pill" style="margin-top:16px" href="#work"><span class="ab-t">Browse work</span></a>';
          return;
        }
        body.innerHTML = '<div class="ac-saved-grid">' + snap.savedItems.map(function (it) {
          var href = it.kind === 'journal' ? '#journal/' + it.slug.replace(/^journal-/, '') : '#case/' + it.slug;
          return '<div class="ac-card"><a href="' + esc(href) + '">' + plate(it.media || 'fennimore-hotel-hero', { cls: 'in' }) + '</a>' +
            '<div class="ac-card-meta"><span class="cap">' + esc(it.kind === 'journal' ? 'Journal' : 'Case study') + '</span><button class="cap ul" type="button" data-rm-saved="' + esc(it.slug) + '">Remove</button></div>' +
            '<a class="disp h3" href="' + esc(href) + '">' + esc(it.title) + '</a><span class="cap-r" style="color:var(--ink-2)">' + esc(it.subtitle) + '</span></div>';
        }).join('') + '</div>';
        P.hydrate(body);
        $$('[data-rm-saved]', body).forEach(function (b) {
          b.addEventListener('click', function () {
            var sl = b.getAttribute('data-rm-saved');
            var found = snap.savedItems.filter(function (x) { return x.slug === sl; })[0];
            if (!found) return;
            c.toggleSavedItem(found).then(function () { showToast('Removed from saved.'); render(); });
          });
        });

      } else if (activeTab === 'briefs') {
        body.innerHTML = '<p class="ext-empty">Loading your briefs...</p>';
        var savedCases = (snap.savedItems || []).filter(function (x) { return x.kind === 'case'; });
        c.getMyInquiries().then(function (items) {
          if (!items.length) { body.innerHTML = '<p class="ext-empty">You have not submitted any project briefs yet.</p><a class="ab ab-pill" style="margin-top:16px" href="#contact"><span class="ab-t">Write a brief</span></a>'; return; }
          body.innerHTML = items.map(function (it) {
            var canEdit = it.status !== 'archived';
            var attachedMap = {}; (it.attachedSlugs || []).forEach(function (s) { attachedMap[s] = true; });
            var editFormHtml = editingBriefId === it.id
              ? '<form class="inline-edit-box" data-brief-edit="' + esc(it.id) + '">' +
                '<label class="field"><span class="cap">Project brief</span><textarea name="brief" maxlength="2500">' + esc(it.brief || '') + '</textarea></label>' +
                '<div class="inline-edit-grid">' +
                '<label class="field"><span class="cap">Budget</span><select name="budget">' +
                ['Not specified', 'under $60k', '$60\u2013150k', '$150k or more'].map(function (opt) { return '<option value="' + esc(opt) + '"' + (it.budget === opt ? ' selected' : '') + '>' + esc(opt) + '</option>'; }).join('') +
                '</select></label>' +
                '<label class="field"><span class="cap">Target start</span><select name="start">' +
                ['Flexible', 'this season', 'next season', 'when it is right'].map(function (opt) { return '<option value="' + esc(opt) + '"' + (it.start === opt ? ' selected' : '') + '>' + esc(opt) + '</option>'; }).join('') +
                '</select></label></div>' +
                '<label class="field"><span class="cap">Moodboard / reference URL</span><input type="url" name="referenceUrl" value="' + esc(it.referenceUrl || '') + '" placeholder="https://..."></label>' +
                (savedCases.length ? '<div><span class="cap" style="display:block;margin-bottom:6px">Attached saved case studies</span><div class="desk-checks">' +
                  savedCases.map(function (sc) { return '<label class="desk-check"><input type="checkbox" name="attached" value="' + esc(sc.slug) + '"' + (attachedMap[sc.slug] ? ' checked' : '') + '><span>' + esc(sc.title) + '</span></label>'; }).join('') +
                  '</div></div>' : '') +
                '<div class="ext-form-row"><button class="save-btn" type="submit">Save brief</button><button class="cap ul" type="button" data-cancel-brief>Cancel</button></div></form>'
              : '';
            return '<div class="ac-row"><span class="cap-r num">' + esc(it.dateLabel || '') + '</span>' +
              '<div class="ac-row-b"><span class="disp h3">' + esc(it.company || it.name) + '</span><p>' + esc(it.brief || 'No extra note provided.') + '</p>' +
              '<span class="ext-meta">' + esc((it.services || []).join(' \u00b7 ')) + ' \u00b7 ' + esc(it.budget) + ' \u00b7 ' + esc(it.start || 'Flexible') + '</span>' +
              renderAttachmentLinks(it) +
              (it.studioReply ? '<div class="ac-reply"><span class="cap">Studio reply</span><p>' + esc(it.studioReply) + '</p></div>' : '') +
              editFormHtml +
              '</div>' +
              '<span class="cap-r">' + esc(it.assignedCity) + '</span>' +
              '<span class="ac-status ac-status-' + esc(it.status) + '">' + esc(statusLabels[it.status] || it.status) + '</span>' +
              '<div class="ac-row-actions">' +
              (canEdit ? '<button class="cap ul" type="button" data-edit-inq="' + esc(it.id) + '">Edit</button>' : '') +
              '<button class="cap ul" type="button" data-del-inq="' + esc(it.id) + '">Withdraw</button></div></div>';
          }).join('');
          $$('[data-edit-inq]', body).forEach(function (b) {
            b.addEventListener('click', function () { editingBriefId = b.getAttribute('data-edit-inq'); render(); });
          });
          $$('[data-cancel-brief]', body).forEach(function (b) {
            b.addEventListener('click', function () { editingBriefId = null; render(); });
          });
          $$('[data-brief-edit]', body).forEach(function (f) {
            f.addEventListener('submit', function (e) {
              e.preventDefault();
              var id = f.getAttribute('data-brief-edit');
              var checked = $$('input[name="attached"]:checked', f).map(function (cb) { return cb.value; });
              var sb = $('button[type="submit"]', f); sb.disabled = true;
              c.updateMyInquiry(id, {
                brief: f.elements.brief.value.trim(),
                budget: f.elements.budget.value,
                start: f.elements.start.value,
                referenceUrl: f.elements.referenceUrl.value.trim(),
                attachedSlugs: checked
              }).then(function () {
                editingBriefId = null;
                showToast('Brief updated.');
                render();
              }).catch(function (err) {
                showToast(c.friendlyError(err));
                sb.disabled = false;
              });
            });
          });
          $$('[data-del-inq]', body).forEach(function (b) {
            b.addEventListener('click', function () {
              c.deleteInquiry(b.getAttribute('data-del-inq')).then(function () { showToast('Brief withdrawn.'); render(); }).catch(function (e) { showToast(c.friendlyError(e)); });
            });
          });
        }).catch(function () { body.innerHTML = '<p class="ext-empty">Could not load briefs right now.</p>'; });

      } else if (activeTab === 'notes') {
        body.innerHTML = '<p class="ext-empty">Loading your private notes...</p>';
        c.getNotes().then(function (items) {
          if (!items.length) { body.innerHTML = '<p class="ext-empty">No private notes yet. Open any case study to jot down thoughts.</p>'; return; }
          body.innerHTML = items.map(function (it) {
            var editHtml = editingNoteId === it.id
              ? '<form class="inline-edit-box" data-ac-note-edit="' + esc(it.id) + '" data-slug="' + esc(it.projectSlug) + '" data-title="' + esc(it.projectTitle) + '">' +
                '<textarea name="editText" maxlength="2000" required>' + esc(it.text) + '</textarea>' +
                '<div class="ext-form-row"><button class="save-btn" type="submit">Save note</button><button class="cap ul" type="button" data-cancel-ac-note>Cancel</button></div></form>'
              : '<p style="margin:0;line-height:1.55">' + esc(it.text) + '</p>';
            return '<div class="ac-note-row"><div class="ac-row-b"><a class="cap ul" href="#case/' + esc(it.projectSlug) + '">' + esc(it.projectTitle) + '</a><span class="ext-meta">' + esc(it.dateLabel || '') + '</span></div>' +
              '<div>' + editHtml + '</div>' +
              '<div class="ac-row-actions"><button class="cap ul" type="button" data-edit-ac-note="' + esc(it.id) + '">Edit</button><button class="cap ul" type="button" data-del-note="' + esc(it.id) + '">Delete</button></div></div>';
          }).join('');
          $$('[data-edit-ac-note]', body).forEach(function (b) {
            b.addEventListener('click', function () { editingNoteId = b.getAttribute('data-edit-ac-note'); render(); });
          });
          $$('[data-cancel-ac-note]', body).forEach(function (b) {
            b.addEventListener('click', function () { editingNoteId = null; render(); });
          });
          $$('[data-ac-note-edit]', body).forEach(function (f) {
            f.addEventListener('submit', function (e) {
              e.preventDefault();
              var sb = $('button[type="submit"]', f); sb.disabled = true;
              c.updateNote(f.getAttribute('data-ac-note-edit'), f.getAttribute('data-slug'), f.getAttribute('data-title'), f.elements.editText.value.trim()).then(function () {
                editingNoteId = null;
                showToast('Note updated.');
                render();
              }).catch(function (err) {
                showToast(c.friendlyError(err));
                sb.disabled = false;
              });
            });
          });
          $$('[data-del-note]', body).forEach(function (b) {
            b.addEventListener('click', function () {
              c.deleteNote(b.getAttribute('data-del-note')).then(function () { showToast('Note deleted.'); render(); });
            });
          });
        }).catch(function () { body.innerHTML = '<p class="ext-empty">Could not load notes right now.</p>'; });

      } else if (activeTab === 'profile') {
        var prof = snap.profile || { displayName: u.displayName, company: '', role: '', preferredCity: 'New York' };
        body.innerHTML = '<div class="ac-prof-grid">' +
          '<form class="ac-prof-form" id="acProfForm"><span class="cap paren">Account details</span>' +
          '<label class="field"><span class="cap">Display name</span><input name="displayName" value="' + esc(prof.displayName || '') + '" required></label>' +
          '<label class="field"><span class="cap">Company</span><input name="company" value="' + esc(prof.company || '') + '" placeholder="Your studio or company"></label>' +
          '<label class="field"><span class="cap">Role</span><input name="role" value="' + esc(prof.role || '') + '" placeholder="Founder, Brand Director..."></label>' +
          '<label class="field"><span class="cap">Preferred studio</span><select name="preferredCity"><option value="New York"' + (prof.preferredCity === 'New York' ? ' selected' : '') + '>New York</option><option value="Lisbon"' + (prof.preferredCity === 'Lisbon' ? ' selected' : '') + '>Lisbon</option></select></label>' +
          '<button class="auth-submit" style="width:max-content" type="submit">Save profile</button></form>' +
          '<div class="ac-prof-side"><span class="cap paren">Newsletter dispatch</span><div id="acNewsBox"><p class="ext-empty">Checking subscription...</p></div></div></div>';
        $('#acProfForm', body).addEventListener('submit', function (e) {
          e.preventDefault();
          var f = e.target, btn = $('button[type="submit"]', f); btn.disabled = true;
          c.updateUserProfile({
            displayName: f.elements.displayName.value,
            company: f.elements.company.value,
            role: f.elements.role.value,
            preferredCity: f.elements.preferredCity.value
          }).then(function () { showToast('Profile updated.'); }).catch(function (err) { showToast(c.friendlyError(err)); }).finally(function () { btn.disabled = false; });
        });
        c.getMyNewsletterSub().then(function (sub) {
          var box = $('#acNewsBox', body); if (!box) return;
          if (!sub) {
            box.innerHTML = '<p class="ext-empty">You are not subscribed to quarterly dispatches.</p><button class="save-btn" type="button" id="acSubBtn">Subscribe (' + esc(prof.preferredCity || 'Both') + ')</button>';
            $('#acSubBtn', box).addEventListener('click', function () {
              c.subscribeNewsletter(u.email, prof.preferredCity || 'Both').then(function () { showToast('Subscribed.'); render(); });
            });
          } else {
            box.innerHTML = '<p style="margin:0 0 12px">Subscribed for <strong>' + esc(sub.city) + '</strong> dispatches at ' + esc(sub.email) + '.</p>' +
              '<div class="action-row"><select class="ac-select" id="acNewsCity"><option value="Both"' + (sub.city === 'Both' ? ' selected' : '') + '>Both</option><option value="New York"' + (sub.city === 'New York' ? ' selected' : '') + '>New York</option><option value="Lisbon"' + (sub.city === 'Lisbon' ? ' selected' : '') + '>Lisbon</option></select>' +
              '<button class="save-btn" type="button" id="acUnsubBtn">Unsubscribe</button></div>';
            $('#acNewsCity', box).addEventListener('change', function (e) {
              c.updateMyNewsletterCity(sub.email, e.target.value).then(function () { showToast('Dispatch preference updated.'); });
            });
            $('#acUnsubBtn', box).addEventListener('click', function () {
              c.unsubscribeNewsletter().then(function () { showToast('Unsubscribed.'); render(); });
            });
          }
        });

      } else if (activeTab === 'admin' && snap.isAdmin) {
        var subNavHtml = '<div class="desk-subtabs"><div class="desk-subtabs-nav" role="tablist">' +
          '<button class="ix-btn' + (deskTab === 'briefs' ? ' is-on' : '') + '" type="button" data-desk-tab="briefs">Briefs</button>' +
          '<button class="ix-btn' + (deskTab === 'cases' ? ' is-on' : '') + '" type="button" data-desk-tab="cases">Case Studies<sup>' + pad(snap.dynamicCases.length) + '</sup></button>' +
          '<button class="ix-btn' + (deskTab === 'journal' ? ' is-on' : '') + '" type="button" data-desk-tab="journal">Journal<sup>' + pad(snap.dynamicJournals.length) + '</sup></button>' +
          '<button class="ix-btn' + (deskTab === 'subscribers' ? ' is-on' : '') + '" type="button" data-desk-tab="subscribers">Subscribers</button>' +
          '<button class="ix-btn' + (deskTab === 'comments' ? ' is-on' : '') + '" type="button" data-desk-tab="comments">Comments</button>' +
          '</div><span class="cap-r" style="color:var(--ink-2)">Partner CMS &amp; Ledger</span></div><div id="deskPanel"><p class="ext-empty">Loading...</p></div>';
        body.innerHTML = subNavHtml;
        $$('[data-desk-tab]', body).forEach(function (b) {
          b.addEventListener('click', function () { deskTab = b.getAttribute('data-desk-tab'); render(); });
        });
        var panel = $('#deskPanel', body);

        if (deskTab === 'briefs') {
          c.getAllInquiriesAdmin().then(function (items) {
            var inRev = items.filter(function (x) { return x.status === 'in_review'; }).length;
            var sched = items.filter(function (x) { return x.status === 'scheduled'; }).length;
            var filtered = deskBriefFilter === 'All' ? items : items.filter(function (x) { return x.status === deskBriefFilter; });
            panel.innerHTML = '<div class="ac-stats">' +
              '<div class="ac-stat"><span class="disp h2 num">' + pad(items.length) + '</span><span class="cap-r">Total briefs</span></div>' +
              '<div class="ac-stat"><span class="disp h2 num">' + pad(inRev) + '</span><span class="cap-r">In review</span></div>' +
              '<div class="ac-stat"><span class="disp h2 num">' + pad(sched) + '</span><span class="cap-r">Scheduled</span></div></div>' +
              '<div class="desk-filter-bar"><span class="cap">Filter status</span>' +
              ['All', 'received', 'in_review', 'scheduled', 'archived'].map(function (st) {
                return '<button class="ix-btn' + (deskBriefFilter === st ? ' is-on' : '') + '" type="button" data-bf="' + st + '">' + (st === 'All' ? 'All' : statusLabels[st]) + '</button>';
              }).join('') + '</div>' +
              (filtered.length ? filtered.map(function (it) {
                return '<div class="desk-adm-brief" data-adm-id="' + esc(it.id) + '">' +
                  '<span class="cap-r num">' + esc(it.dateLabel || '') + '</span>' +
                  '<div class="ac-row-b"><span class="disp h3">' + esc(it.name) + (it.company ? ' \u2014 ' + esc(it.company) : '') + '</span>' +
                  '<p>' + esc(it.brief || 'No note provided.') + '</p>' +
                  '<span class="ext-meta">' + esc(it.email) + (it.role ? ' \u00b7 ' + esc(it.role) : '') + ' \u00b7 ' + esc((it.services || []).join(', ')) + ' \u00b7 ' + esc(it.budget) + ' \u00b7 ' + esc(it.start || 'Flexible') + '</span>' +
                  renderAttachmentLinks(it) + '</div>' +
                  '<div class="desk-adm-controls">' +
                  '<select class="ac-select" data-adm-city><option value="New York"' + (it.assignedCity === 'New York' ? ' selected' : '') + '>New York</option><option value="Lisbon"' + (it.assignedCity === 'Lisbon' ? ' selected' : '') + '>Lisbon</option><option value="Both studios"' + (it.assignedCity === 'Both studios' ? ' selected' : '') + '>Both studios</option></select>' +
                  '<select class="ac-select" data-adm-status><option value="received"' + (it.status === 'received' ? ' selected' : '') + '>Received</option><option value="in_review"' + (it.status === 'in_review' ? ' selected' : '') + '>In review</option><option value="scheduled"' + (it.status === 'scheduled' ? ' selected' : '') + '>Scheduled</option><option value="archived"' + (it.status === 'archived' ? ' selected' : '') + '>Archived</option></select>' +
                  '<button class="cap ul" style="width:max-content" type="button" data-adm-del>Delete</button></div>' +
                  '<div class="desk-adm-reply"><textarea data-adm-reply maxlength="2000" placeholder="Write a studio partner reply visible in client account...">' + esc(it.studioReply || '') + '</textarea>' +
                  '<button class="save-btn" type="button" data-adm-save-reply>Save reply &amp; status</button></div>' +
                  '</div>';
              }).join('') : '<p class="ext-empty">No matching client briefs.</p>');
            $$('[data-bf]', panel).forEach(function (b) {
              b.addEventListener('click', function () { deskBriefFilter = b.getAttribute('data-bf'); render(); });
            });
            $$('[data-adm-id]', panel).forEach(function (row) {
              var id = row.getAttribute('data-adm-id');
              var citySel = $('[data-adm-city]', row), statusSel = $('[data-adm-status]', row), replyBox = $('[data-adm-reply]', row);
              function save(msgText) {
                c.updateInquiryStatusAdmin(id, statusSel.value, citySel.value, replyBox.value.trim()).then(function () {
                  showToast(msgText || 'Brief updated.');
                }).catch(function (err) { showToast(c.friendlyError(err)); });
              }
              citySel.addEventListener('change', function () { save('Studio routing updated.'); });
              statusSel.addEventListener('change', function () { save('Brief status updated.'); });
              $('[data-adm-save-reply]', row).addEventListener('click', function () { save('Reply saved to client portal.'); });
              $('[data-adm-del]', row).addEventListener('click', function () {
                c.deleteInquiry(id).then(function () { showToast('Brief deleted.'); render(); });
              });
            });
          }).catch(function () { panel.innerHTML = '<p class="ext-empty">Could not load incoming briefs.</p>'; });

        } else if (deskTab === 'cases') {
          var cmsCases = snap.dynamicCases || [];
          var editCase = editingCaseSlug ? cmsCases.filter(function (x) { return x.slug === editingCaseSlug; })[0] : null;
          var discSet = {};
          ((editCase && editCase.disciplines) || ['Strategy']).forEach(function (d) { discSet[d] = true; });
          panel.innerHTML = '<div class="desk-split">' +
            '<div><span class="cap paren" style="display:block;margin-bottom:14px">Published CMS case studies (' + pad(cmsCases.length) + ')</span>' +
            '<div class="desk-list">' +
            (cmsCases.length ? cmsCases.map(function (cs) {
              return '<div class="desk-item"><div class="desk-item-main"><span class="cap">' + esc(cs.client) + ' \u00b7 ' + cs.year + '</span><span class="desk-item-title">' + esc(cs.title) + '</span><span class="ext-meta">' + esc((cs.disciplines || []).join(', ')) + ' \u00b7 ' + esc(cs.city) + '</span></div>' +
                '<div class="desk-item-actions"><a class="cap ul" href="#case/' + esc(cs.slug) + '">Open</a><button class="cap ul" type="button" data-cms-edit-case="' + esc(cs.slug) + '">Edit</button><button class="cap ul" type="button" data-cms-del-case="' + esc(cs.slug) + '">Delete</button></div></div>';
            }).join('') : '<p class="ext-empty">No CMS case studies published yet. Curated archive entries remain live; use the form to publish new client work directly to Firestore.</p>') +
            '</div></div>' +
            '<form class="desk-panel" id="cmsCaseForm"><span class="cap paren">' + (editCase ? 'Edit case study' : 'Publish new case study') + '</span>' +
            '<div class="desk-row-2"><label class="field"><span class="cap">Client</span><input name="client" maxlength="100" value="' + esc((editCase && editCase.client) || '') + '" required></label>' +
            '<label class="field"><span class="cap">Slug ID</span><input name="slug" maxlength="80" value="' + esc((editCase && editCase.slug) || '') + '" placeholder="auto-from-client-title"' + (editCase ? ' readonly' : '') + '></label></div>' +
            '<label class="field"><span class="cap">Project title</span><input name="title" maxlength="160" value="' + esc((editCase && editCase.title) || '') + '" required></label>' +
            '<div class="desk-row-2"><label class="field"><span class="cap">Year</span><input type="number" name="year" min="2000" max="2100" value="' + esc((editCase && editCase.year) || 2026) + '" required></label>' +
            '<label class="field"><span class="cap">City</span><input name="city" maxlength="80" value="' + esc((editCase && editCase.city) || 'New York') + '" required></label></div>' +
            '<div><span class="cap" style="display:block;margin-bottom:4px">Disciplines</span><div class="desk-checks">' +
            S.DISCIPLINES.map(function (d) { return '<label class="desk-check"><input type="checkbox" name="disciplines" value="' + d + '"' + (discSet[d] ? ' checked' : '') + '><span>' + d + '</span></label>'; }).join('') +
            '</div></div>' +
            '<label class="field"><span class="cap">Editorial dek</span><textarea name="dek" maxlength="500" required>' + esc((editCase && editCase.dek) || '') + '</textarea></label>' +
            '<label class="field"><span class="cap">Case summary</span><textarea name="summary" maxlength="2000" required>' + esc((editCase && editCase.summary) || '') + '</textarea></label>' +
            '<div class="desk-row-2"><label class="field"><span class="cap">Role</span><input name="role" maxlength="120" value="' + esc((editCase && editCase.role) || 'Brand strategy, identity') + '"></label>' +
            '<label class="field"><span class="cap">Markets</span><input name="markets" maxlength="120" value="' + esc((editCase && editCase.markets) || 'Global') + '"></label></div>' +
            '<div class="desk-row-2"><label class="field"><span class="cap">Duration</span><input name="duration" maxlength="80" value="' + esc((editCase && editCase.duration) || '6 months') + '"></label>' +
            '<label class="field"><span class="cap">Team</span><input name="team" maxlength="120" value="' + esc((editCase && editCase.team) || 'Carvalho & Reyes') + '"></label></div>' +
            '<label class="field"><span class="cap">Cover image URL (optional — procedural studio plate if blank)</span><input type="url" name="imageUrl" maxlength="500" value="' + esc((editCase && editCase.imageUrl) || '') + '" placeholder="https://..."></label>' +
            '<div class="desk-row-2"><label class="field"><span class="cap">Outcome number</span><input type="number" name="outcomeNum" value="' + esc(editCase ? editCase.outcomeNum : 42) + '"></label>' +
            '<label class="field"><span class="cap">Unit &amp; label</span><div style="display:flex;gap:10px"><input name="outcomeUnit" maxlength="16" style="width:70px" value="' + esc((editCase && editCase.outcomeUnit) || '%') + '" placeholder="%"><input name="outcomeLabel" maxlength="80" value="' + esc((editCase && editCase.outcomeLabel) || 'Direct growth') + '" placeholder="Metric label"></div></label></div>' +
            '<div class="action-row"><button class="auth-submit" style="width:auto" type="submit">' + (editCase ? 'Update case study' : 'Publish case study') + '</button>' +
            (editCase ? '<button class="cap ul" type="button" id="cmsCancelCase">Cancel edit</button>' : '') + '</div></form></div>';
          $$('[data-cms-edit-case]', panel).forEach(function (b) {
            b.addEventListener('click', function () { editingCaseSlug = b.getAttribute('data-cms-edit-case'); render(); });
          });
          var cancelCase = $('#cmsCancelCase', panel);
          if (cancelCase) cancelCase.addEventListener('click', function () { editingCaseSlug = null; render(); });
          $$('[data-cms-del-case]', panel).forEach(function (b) {
            b.addEventListener('click', function () {
              var sl = b.getAttribute('data-cms-del-case');
              c.deleteCaseStudy(sl).then(function () { if (editingCaseSlug === sl) editingCaseSlug = null; showToast('Case study removed.'); }).catch(function (err) { showToast(c.friendlyError(err)); });
            });
          });
          $('#cmsCaseForm', panel).addEventListener('submit', function (e) {
            e.preventDefault();
            var f = e.target;
            var discs = $$('input[name="disciplines"]:checked', f).map(function (cb) { return cb.value; });
            if (!discs.length) { showToast('Select at least one discipline.'); return; }
            var sb = $('button[type="submit"]', f); sb.disabled = true;
            c.upsertCaseStudy({
              slug: f.elements.slug.value.trim(),
              client: f.elements.client.value.trim(),
              title: f.elements.title.value.trim(),
              year: Number(f.elements.year.value),
              city: f.elements.city.value.trim(),
              disciplines: discs,
              dek: f.elements.dek.value.trim(),
              summary: f.elements.summary.value.trim(),
              role: f.elements.role.value.trim(),
              markets: f.elements.markets.value.trim(),
              duration: f.elements.duration.value.trim(),
              team: f.elements.team.value.trim(),
              imageUrl: f.elements.imageUrl.value.trim(),
              outcomeNum: Number(f.elements.outcomeNum.value),
              outcomeUnit: f.elements.outcomeUnit.value.trim(),
              outcomeLabel: f.elements.outcomeLabel.value.trim()
            }).then(function () {
              editingCaseSlug = null;
              showToast('Case study published.');
            }).catch(function (err) {
              showToast(c.friendlyError(err));
            }).finally(function () { sb.disabled = false; });
          });

        } else if (deskTab === 'journal') {
          var cmsJournals = snap.dynamicJournals || [];
          var editJn = editingJournalSlug ? cmsJournals.filter(function (x) { return x.slug === editingJournalSlug; })[0] : null;
          panel.innerHTML = '<div class="desk-split">' +
            '<div><span class="cap paren" style="display:block;margin-bottom:14px">Published CMS dispatches (' + pad(cmsJournals.length) + ')</span>' +
            '<div class="desk-list">' +
            (cmsJournals.length ? cmsJournals.map(function (jn) {
              return '<div class="desk-item"><div class="desk-item-main"><span class="cap">' + esc(jn.topic) + ' \u00b7 ' + esc(jn.city) + '</span><span class="desk-item-title">' + esc(jn.title) + '</span><span class="ext-meta">' + esc(jn.author) + ' \u00b7 ' + esc(jn.dateLabel) + '</span></div>' +
                '<div class="desk-item-actions"><a class="cap ul" href="#journal/' + esc(jn.slug) + '">Read</a><button class="cap ul" type="button" data-cms-edit-jn="' + esc(jn.slug) + '">Edit</button><button class="cap ul" type="button" data-cms-del-jn="' + esc(jn.slug) + '">Delete</button></div></div>';
            }).join('') : '<p class="ext-empty">No CMS journal dispatches published yet. Publish a new studio essay on the right.</p>') +
            '</div></div>' +
            '<form class="desk-panel" id="cmsJnForm"><span class="cap paren">' + (editJn ? 'Edit journal dispatch' : 'Publish journal dispatch') + '</span>' +
            '<div class="desk-row-2"><label class="field"><span class="cap">Title</span><input name="title" maxlength="160" value="' + esc((editJn && editJn.title) || '') + '" required></label>' +
            '<label class="field"><span class="cap">Slug ID</span><input name="slug" maxlength="80" value="' + esc((editJn && editJn.slug) || '') + '" placeholder="auto-from-title"' + (editJn ? ' readonly' : '') + '></label></div>' +
            '<div class="desk-row-2"><label class="field"><span class="cap">Topic</span><select name="topic">' +
            ['Strategy', 'Photography', 'Material', 'Craft'].map(function (t) { return '<option value="' + t + '"' + (editJn && editJn.topic === t ? ' selected' : '') + '>' + t + '</option>'; }).join('') +
            '</select></label>' +
            '<label class="field"><span class="cap">Desk city</span><select name="city"><option value="New York"' + (editJn && editJn.city === 'New York' ? ' selected' : '') + '>New York</option><option value="Lisbon"' + (editJn && editJn.city === 'Lisbon' ? ' selected' : '') + '>Lisbon</option></select></label></div>' +
            '<div class="desk-row-2"><label class="field"><span class="cap">Author</span><input name="author" maxlength="100" value="' + esc((editJn && editJn.author) || u.displayName) + '" required></label>' +
            '<label class="field"><span class="cap">Date &amp; read time (min)</span><div style="display:flex;gap:10px"><input name="dateLabel" maxlength="40" value="' + esc((editJn && editJn.dateLabel) || new Date().toLocaleDateString('en-US', { month: 'long', year: 'numeric' })) + '"><input type="number" name="readMin" min="1" max="60" style="width:74px" value="' + esc((editJn && editJn.readMin) || 4) + '"></div></label></div>' +
            '<label class="field"><span class="cap">Dek</span><textarea name="dek" maxlength="500" required>' + esc((editJn && editJn.dek) || '') + '</textarea></label>' +
            '<label class="field"><span class="cap">Pull quote</span><input name="pullQuote" maxlength="400" value="' + esc((editJn && editJn.pullQuote) || '') + '"></label>' +
            '<label class="field"><span class="cap">Essay paragraphs (separate paragraphs with a blank line)</span><textarea name="bodyText" style="min-height:140px" maxlength="6000" required>' + esc((editJn && editJn.bodyText) || '') + '</textarea></label>' +
            '<label class="field"><span class="cap">Hero image URL (optional — procedural studio plate if blank)</span><input type="url" name="imageUrl" maxlength="500" value="' + esc((editJn && editJn.imageUrl) || '') + '" placeholder="https://..."></label>' +
            '<div class="action-row"><button class="auth-submit" style="width:auto" type="submit">' + (editJn ? 'Update dispatch' : 'Publish dispatch') + '</button>' +
            (editJn ? '<button class="cap ul" type="button" id="cmsCancelJn">Cancel edit</button>' : '') + '</div></form></div>';
          $$('[data-cms-edit-jn]', panel).forEach(function (b) {
            b.addEventListener('click', function () { editingJournalSlug = b.getAttribute('data-cms-edit-jn'); render(); });
          });
          var cancelJn = $('#cmsCancelJn', panel);
          if (cancelJn) cancelJn.addEventListener('click', function () { editingJournalSlug = null; render(); });
          $$('[data-cms-del-jn]', panel).forEach(function (b) {
            b.addEventListener('click', function () {
              var sl = b.getAttribute('data-cms-del-jn');
              c.deleteJournalPost(sl).then(function () { if (editingJournalSlug === sl) editingJournalSlug = null; showToast('Dispatch removed.'); }).catch(function (err) { showToast(c.friendlyError(err)); });
            });
          });
          $('#cmsJnForm', panel).addEventListener('submit', function (e) {
            e.preventDefault();
            var f = e.target, sb = $('button[type="submit"]', f); sb.disabled = true;
            c.upsertJournalPost({
              slug: f.elements.slug.value.trim(),
              title: f.elements.title.value.trim(),
              topic: f.elements.topic.value,
              city: f.elements.city.value,
              author: f.elements.author.value.trim(),
              dateLabel: f.elements.dateLabel.value.trim(),
              readMin: Number(f.elements.readMin.value),
              dek: f.elements.dek.value.trim(),
              pullQuote: f.elements.pullQuote.value.trim(),
              bodyText: f.elements.bodyText.value.trim(),
              imageUrl: f.elements.imageUrl.value.trim()
            }).then(function () {
              editingJournalSlug = null;
              showToast('Dispatch published.');
            }).catch(function (err) {
              showToast(c.friendlyError(err));
            }).finally(function () { sb.disabled = false; });
          });

        } else if (deskTab === 'subscribers') {
          c.getAllNewsletterAdmin().then(function (subs) {
            panel.innerHTML = '<div class="action-row" style="justify-content:space-between;margin-bottom:20px">' +
              '<span class="cap paren">Quarterly dispatches (' + pad(subs.length) + ' subscribers)</span>' +
              (subs.length ? '<button class="save-btn" type="button" id="deskExportCsv">Export CSV</button>' : '') + '</div>' +
              (subs.length ? subs.map(function (s) {
                return '<div class="desk-sub-row"><span>' + esc(s.email) + '</span><span class="cap-r">' + esc(s.city) + '</span><span class="ext-meta">' + esc(s.ownerId === 'guest' ? 'Guest' : 'Member') + (s.dateLabel ? ' \u00b7 ' + esc(s.dateLabel) : '') + '</span>' +
                  '<button class="cap ul" type="button" data-del-sub="' + esc(s.id) + '">Remove</button></div>';
              }).join('') : '<p class="ext-empty">No newsletter subscribers yet.</p>');
            var expBtn = $('#deskExportCsv', panel);
            if (expBtn) {
              expBtn.addEventListener('click', function () {
                var csvCell = function (v) { return '"' + String(v || '').replace(/"/g, '""') + '"'; };
                var lines = ['email,city,type,subscribedAt'].concat(subs.map(function (s) {
                  return [csvCell(s.email), csvCell(s.city), csvCell(s.ownerId === 'guest' ? 'guest' : 'member'), csvCell(s.dateLabel || '')].join(',');
                }));
                var blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
                var url = URL.createObjectURL(blob);
                var a = document.createElement('a');
                a.href = url; a.download = 'carvalho-reyes-subscribers.csv';
                document.body.appendChild(a); a.click(); document.body.removeChild(a);
                setTimeout(function () { URL.revokeObjectURL(url); }, 500);
                showToast('Subscriber CSV exported.');
              });
            }
            $$('[data-del-sub]', panel).forEach(function (b) {
              b.addEventListener('click', function () {
                c.deleteNewsletterAdmin(b.getAttribute('data-del-sub')).then(function () { showToast('Subscriber removed.'); render(); }).catch(function (err) { showToast(c.friendlyError(err)); });
              });
            });
          }).catch(function () { panel.innerHTML = '<p class="ext-empty">Could not load subscribers.</p>'; });

        } else if (deskTab === 'comments') {
          var threadSlugs = S.PROJECTS.map(function (p) { return p.slug; }).concat(S.JOURNAL.map(function (j) { return 'journal-' + j.slug; }));
          c.getAllCommentsAdmin(threadSlugs).then(function (comments) {
            panel.innerHTML = '<div style="margin-bottom:18px"><span class="cap paren">Reader moderation (' + pad(comments.length) + ' reflections)</span></div>' +
              (comments.length ? comments.map(function (cm) {
                var isJn = cm.slug.indexOf('journal-') === 0;
                var href = isJn ? '#journal/' + cm.slug.replace(/^journal-/, '') : '#case/' + cm.slug;
                return '<div class="ext-item"><div class="ext-item-head"><span class="cap">' + esc(cm.authorName) + ' \u00b7 <a class="ul" href="' + esc(href) + '">' + esc(cm.slug) + '</a></span><span class="ext-meta">' + esc(cm.dateLabel || '') + '</span></div>' +
                  '<p>' + esc(cm.text) + '</p>' +
                  '<div class="ext-actions"><button type="button" data-mod-del="' + esc(cm.id) + '" data-mod-slug="' + esc(cm.slug) + '">Remove comment</button></div></div>';
              }).join('') : '<p class="ext-empty">No reader comments across published cases or dispatches yet.</p>');
            $$('[data-mod-del]', panel).forEach(function (b) {
              b.addEventListener('click', function () {
                c.deleteComment(b.getAttribute('data-mod-slug'), b.getAttribute('data-mod-del')).then(function () { showToast('Comment removed.'); render(); }).catch(function (err) { showToast(c.friendlyError(err)); });
              });
            });
          }).catch(function () { panel.innerHTML = '<p class="ext-empty">Could not load reader comments.</p>'; });
        }
      }
    }
    render();
    var onCloud = function () { if (curRoute && curRoute.name === 'account') render(); };
    window.addEventListener('studio-cloud-change', onCloud);
    cleanups.push(function () { window.removeEventListener('studio-cloud-change', onCloud); });
  };

  /* ---------- Auth Drawer ---------- */
  var authBack = $('#authBack'), authForm = $('#authForm'), authMsg = $('#authMsg'), authMode = 'signin';
  function setAuthMode(mode) {
    authMode = mode;
    $$('[data-auth-mode]', authBack).forEach(function (b) {
      var on = b.getAttribute('data-auth-mode') === mode;
      b.classList.toggle('is-on', on); b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    $('#authNameWrap').style.display = mode === 'signup' ? '' : 'none';
    $('#authPassWrap').style.display = mode === 'reset' ? 'none' : '';
    $('#authTitle').textContent = mode === 'signup' ? 'Create an account.' : (mode === 'reset' ? 'Reset password.' : 'Welcome back.');
    $('#authSubmitBtn').textContent = mode === 'signup' ? 'Create account' : (mode === 'reset' ? 'Send reset link' : 'Sign in');
    authMsg.textContent = ''; authMsg.className = 'auth-msg';
  }
  function openAuth(mode, sub) {
    setAuthMode(mode || 'signin');
    if (sub) $('#authSub').textContent = sub;
    authBack.classList.add('is-open'); authBack.setAttribute('aria-hidden', 'false');
  }
  function closeAuth() {
    authBack.classList.remove('is-open'); authBack.setAttribute('aria-hidden', 'true');
  }
  $('#authHeaderBtn').addEventListener('click', function () {
    var c = cloud();
    if (c && c.getSnapshot().user) { location.hash = '#account'; }
    else { openAuth('signin'); }
  });
  $('#authClose').addEventListener('click', closeAuth);
  authBack.addEventListener('click', function (e) { if (e.target === authBack) closeAuth(); });
  $$('[data-auth-mode]', authBack).forEach(function (b) { b.addEventListener('click', function () { setAuthMode(b.getAttribute('data-auth-mode')); }); });
  $('#googleSignInBtn').addEventListener('click', function () {
    var c = cloud(); if (!c) return;
    authMsg.textContent = ''; authMsg.className = 'auth-msg';
    c.signInWithGoogle().then(function () {
      closeAuth(); showToast('Signed in with Google.');
    }).catch(function (err) {
      authMsg.textContent = c.friendlyError(err);
    });
  });
  authForm.addEventListener('submit', function (e) {
    e.preventDefault();
    var c = cloud(); if (!c) return;
    var email = authForm.elements.email.value.trim();
    var pass = authForm.elements.password.value;
    var name = authForm.elements.displayName.value.trim();
    var btn = $('#authSubmitBtn'); btn.disabled = true; authMsg.textContent = ''; authMsg.className = 'auth-msg';
    var p;
    if (authMode === 'signup') p = c.signUpWithEmail(email, pass, name).then(function (res) { closeAuth(); showToast(res.verificationSent ? 'Account created. Check your email to verify.' : 'Account created.'); });
    else if (authMode === 'reset') p = c.sendResetPassword(email).then(function () { authMsg.className = 'auth-msg is-ok'; authMsg.textContent = 'Reset link sent to ' + email + '.'; });
    else p = c.signInWithEmail(email, pass).then(function () { closeAuth(); showToast('Signed in.'); });
    p.catch(function (err) { authMsg.textContent = c.friendlyError(err); }).finally(function () { btn.disabled = false; });
  });

  /* ---------- Search Palette ---------- */
  var searchBack = $('#searchBack'), searchInput = $('#searchInput'), searchRes = $('#searchRes');
  var SEARCH_INDEX = [];
  function rebuildSearchIndex() {
    SEARCH_INDEX = [].concat(
      S.PROJECTS.map(function (p) { return { kind: 'Case', title: p.client + ' \u2014 ' + p.title, meta: p.year, href: '#case/' + p.slug, q: (p.client + ' ' + p.title + ' ' + p.city + ' ' + p.disciplines.join(' ')).toLowerCase() }; }),
      S.JOURNAL.map(function (j) { return { kind: 'Journal', title: j.title, meta: j.topic, href: '#journal/' + j.slug, q: (j.title + ' ' + j.topic + ' ' + j.author + ' ' + j.city).toLowerCase() }; }),
      S.PEOPLE.map(function (p) { return { kind: 'Studio', title: p.name, meta: p.city, href: '#about', q: (p.name + ' ' + p.role + ' ' + p.city).toLowerCase() }; })
    );
  }
  rebuildSearchIndex();
  function renderSearch(q) {
    var needle = String(q || '').trim().toLowerCase();
    var hits = needle ? SEARCH_INDEX.filter(function (x) { return x.q.indexOf(needle) > -1; }) : SEARCH_INDEX.slice(0, 8);
    searchRes.innerHTML = hits.length ? hits.slice(0, 12).map(function (h) {
      return '<a class="search-item" href="' + esc(h.href) + '"><span class="cap-r" style="color:var(--ink-2)">' + esc(h.kind) + '</span><span class="search-item-t">' + esc(h.title) + '</span><span class="cap-r" style="color:var(--ink-3)">' + esc(h.meta) + '</span></a>';
    }).join('') : '<p class="ext-empty" style="padding:18px 22px">No matches found.</p>';
  }
  function openSearch() {
    searchBack.classList.add('is-open'); searchBack.setAttribute('aria-hidden', 'false');
    searchInput.value = ''; renderSearch('');
    setTimeout(function () { searchInput.focus(); }, 60);
  }
  function closeSearch() { searchBack.classList.remove('is-open'); searchBack.setAttribute('aria-hidden', 'true'); }
  searchInput.addEventListener('input', function () { renderSearch(searchInput.value); });
  $('#searchClose').addEventListener('click', closeSearch);
  searchBack.addEventListener('click', function (e) { if (e.target === searchBack) closeSearch(); });
  searchRes.addEventListener('click', function (e) { if (e.target.closest('a')) closeSearch(); });

  /* ---------- Fullscreen Lightbox ---------- */
  var lbBack = $('#lbBack'), lbImg = $('#lbImg'), lbCap = $('#lbCap'), lbItemsState = [], lbIdx = 0;
  function showLb(i) {
    if (!lbItemsState.length) return;
    lbIdx = (i + lbItemsState.length) % lbItemsState.length;
    lbImg.src = lbItemsState[lbIdx].src;
    lbImg.alt = lbItemsState[lbIdx].alt || '';
    lbCap.textContent = (lbIdx + 1) + ' / ' + lbItemsState.length + (lbItemsState[lbIdx].alt ? ' \u2014 ' + lbItemsState[lbIdx].alt : '');
  }
  function openLightbox(items, idx) {
    lbItemsState = items; showLb(idx || 0);
    lbBack.classList.add('is-open'); lbBack.setAttribute('aria-hidden', 'false');
  }
  function closeLightbox() { lbBack.classList.remove('is-open'); lbBack.setAttribute('aria-hidden', 'true'); }
  $('#lbClose').addEventListener('click', closeLightbox);
  $('#lbPrev').addEventListener('click', function () { showLb(lbIdx - 1); });
  $('#lbNext').addEventListener('click', function () { showLb(lbIdx + 1); });
  lbBack.addEventListener('click', function (e) { if (e.target === lbBack) closeLightbox(); });

  /* ---------- menu ---------- */
  function closeMenu() {
    if (!menu.classList.contains('is-open')) return;
    menu.classList.remove('is-open'); menu.setAttribute('aria-hidden', 'true');
    hdr.classList.remove('is-menu');
    menuBtn.setAttribute('aria-expanded', 'false'); $('.hdr-menu-t', menuBtn).textContent = 'Menu';
    forceHooks = true;
  }
  menuBtn.addEventListener('click', function () {
    var open = !menu.classList.contains('is-open');
    if (!open) { closeMenu(); return; }
    menu.classList.add('is-open'); menu.setAttribute('aria-hidden', 'false');
    hdr.classList.add('is-menu');
    menuBtn.setAttribute('aria-expanded', 'true'); $('.hdr-menu-t', menuBtn).textContent = 'Close';
    forceHooks = true;
  });
  menu.addEventListener('click', function (e) { if (e.target.closest('a')) setTimeout(closeMenu, 30); });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') { closeMenu(); closeAuth(); closeSearch(); closeLightbox(); setHover(null); }
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); openSearch(); }
    if (lbBack.classList.contains('is-open')) {
      if (e.key === 'ArrowLeft') showLb(lbIdx - 1);
      if (e.key === 'ArrowRight') showLb(lbIdx + 1);
    }
  });

  var lastCmsSig = '';
  function syncCmsData() {
    var c = cloud(), snap = c ? c.getSnapshot() : null;
    if (!snap || !snap.cmsLoaded) return;
    var cmsCases = snap.dynamicCases || [];
    var cmsJournals = snap.dynamicJournals || [];
    var sig = cmsCases.map(function (x) { return x.slug + ':' + x.title + ':' + x.year + ':' + (x.imageUrl || ''); }).join('|') + '||' +
      cmsJournals.map(function (x) { return x.slug + ':' + x.title + ':' + (x.imageUrl || ''); }).join('|');
    if (sig === lastCmsSig) return;
    lastCmsSig = sig;

    var cmsCaseMap = {};
    var mappedCases = cmsCases.map(function (cs) {
      cmsCaseMap[cs.slug] = true;
      var s = seedHash(cs.slug);
      var pal = ['stone', 'fennimore', 'orla', 'halden', 'atlas', 'mira', 'cote', 'northbound', 'vessel'][s % 9];
      registerCmsMedia(cs.slug + '-hero', 'still', pal, s, cs.title, cs.imageUrl);
      registerCmsMedia(cs.slug + '-banner', 'room', pal, s + 1, cs.title, cs.imageUrl);
      registerCmsMedia(cs.slug + '-a', 'arch', pal, s + 2, cs.title, cs.imageUrl);
      registerCmsMedia(cs.slug + '-b', 'vessels', pal, s + 3, cs.title, cs.imageUrl);
      registerCmsMedia(cs.slug + '-c', 'fold', pal, s + 4, cs.title, cs.imageUrl);
      return {
        slug: cs.slug,
        client: cs.client,
        title: cs.title,
        year: cs.year,
        city: cs.city,
        disciplines: cs.disciplines && cs.disciplines.length ? cs.disciplines : ['Strategy'],
        deep: false,
        dek: cs.dek,
        meta: {
          Role: cs.role || 'Brand strategy',
          Markets: cs.markets || 'Global',
          Duration: cs.duration || '6 months',
          Team: cs.team || 'Carvalho & Reyes'
        },
        summary: cs.summary,
        outcomes: [{ n: cs.outcomeNum || 100, unit: cs.outcomeUnit || '', label: cs.outcomeLabel || 'Outcome' }]
      };
    });
    S.PROJECTS = mappedCases.concat(BASE_PROJECTS.filter(function (p) { return !cmsCaseMap[p.slug]; }));

    var cmsJnMap = {};
    var mappedJournals = cmsJournals.map(function (jn, i) {
      cmsJnMap[jn.slug] = true;
      var s = seedHash(jn.slug);
      var pal = ['stone', 'fennimore', 'orla', 'halden', 'atlas', 'mira'][s % 6];
      var mediaId = 'journal-' + jn.slug;
      registerCmsMedia(mediaId, 'fold', pal, s, jn.title, jn.imageUrl);
      var paras = String(jn.bodyText || '').split(/\n+/).map(function (p) { return p.trim(); }).filter(Boolean);
      if (!paras.length) paras = [jn.dek];
      return {
        slug: jn.slug,
        n: pad(i + 1),
        title: jn.title,
        topic: jn.topic || 'Strategy',
        city: jn.city || 'New York',
        date: jn.dateLabel || '2026',
        readMin: jn.readMin || 4,
        author: jn.author || 'Carvalho & Reyes',
        media: mediaId,
        dek: jn.dek,
        pullQuote: jn.pullQuote || jn.dek,
        body: paras
      };
    });
    var staticJournals = BASE_JOURNAL.filter(function (j) { return !cmsJnMap[j.slug]; });
    S.JOURNAL = mappedJournals.concat(staticJournals).map(function (j, i) { return Object.assign({}, j, { n: pad(i + 1) }); });

    var workSup = $('[data-nav="work"] sup', hdr);
    if (workSup) workSup.textContent = pad(S.PROJECTS.length);
    var jnSup = $('[data-nav="journal"] sup', hdr);
    if (jnSup) jnSup.textContent = pad(S.JOURNAL.length);
    rebuildSearchIndex();

    if (curRoute) {
      var parsed = parse();
      if (curRoute.name === 'home' || curRoute.name === 'work' || curRoute.name === 'journal' || (parsed && parsed.name === 'case' && curRoute.name !== 'case')) {
        mount(parsed || curRoute);
        startReveals();
      }
    }
  }

  function onCloudEvent() {
    syncHeaderAuth();
    syncCmsData();
  }
  window.addEventListener('studio-cloud-ready', onCloudEvent);
  window.addEventListener('studio-cloud-change', onCloudEvent);

  /* ---------- boot ---------- */
  window.addEventListener('hashchange', go);
  var clockTimer = setInterval(tickClocks, 1000);
  window.addEventListener('pagehide', function () { clearInterval(clockTimer); });
  go();
  onCloudEvent();
  requestAnimationFrame(frame);

  // test hooks for automated verification
  window.__studio = { state: function () { return { route: curRoute && curRoute.name, busy: busy }; } };
})();
