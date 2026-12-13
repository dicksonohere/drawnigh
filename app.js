/* DrawNigh — app.js (UI only; all rules live in engine.js) */
(function () {
  'use strict';
  var E = self.DrawNighEngine;
  var $ = function (id) { return document.getElementById(id); };
  /* v1.1.5 — ONE app.js for both builds. The add-on and the website were two
     copies that had drifted (the website carried the NLT, the long press and
     Quick access; the add-on did not). Sync needs the two to be one program,
     so they are: the page tells which it is running in, and the few things
     that genuinely differ ask this flag. */
  var IS_EXT = (typeof location !== 'undefined') && /^(moz|chrome)-extension:$/.test(location.protocol);
  var XAPI = IS_EXT ? ((typeof browser !== 'undefined' && browser.runtime) ? browser : (typeof chrome !== 'undefined' ? chrome : null)) : null;

  var BIBLE = null;       // full text, loaded once
  var state = null;
  var mode = 'plan';      // 'book' | 'random' | 'plan'
  var currentBook = 0;
  var current = null;     // { ref:[b,c,v], counted:bool, planId:string|null }
  var NOTES = {};         // v13: translators' margin notes, keyed "b.c.v"
  var view = null;        // v13: {ref, planId} while on a review trip; null = live
  var randTrail = [];     // Random mode has no order, so it keeps a session trail
  var randPos = -1;
  var momentTimer = null;
  var cuPlanId = null;

  function verseText(b, c, v) { return BIBLE[b][1][c][v]; }
  function verseNote(b, c, v) { return NOTES[b + '.' + c + '.' + v] || ''; }

  // v13 — Prev works from POSITION, not from a remembered trail, so it
  // survives a restore, a restart, and a Catch me up jump.
  function stepFrom(ref, dir) {
    if (mode === 'plan') {
      var plan = state.activePlanId ? E.getPlan(state, state.activePlanId) : null;
      if (!plan) return null;
      var gi = dir < 0 ? E.planPrevIndex(plan, E.refToIndex(ref[0], ref[1], ref[2]))
                       : E.planNextInOrder(plan, E.refToIndex(ref[0], ref[1], ref[2]));
      return gi < 0 ? null : E.indexToRef(gi);
    }
    if (mode === 'book') {
      return dir < 0 ? E.bookPrevRef(ref[0], ref[1], ref[2])
                     : E.bookNextRef(ref[0], ref[1], ref[2]);
    }
    return null;  // random: handled by its own trail
  }
  function shownRef() { return view ? view.ref : (current ? current.ref : null); }

  /* v1.1.1, findings F1 and F4 — DATA WAS ALWAYS RIGHT; THE SCREEN WAS LATE.
     Two sightings of one fault. After a Replace the book card kept showing the
     pre-repair lap until you left the screen and came back — so on a new phone
     a reader sees his old unbanked state staring back and concludes the fix
     failed. And a milestone banked while the badge sheet was open never
     appeared in the list until the sheet was closed and reopened; that was
     what made Jude look as though it had not been recorded when it had.
     Both are the same thing: nothing redrew the sheet after the state moved.
     save() is the one place every change passes through, so the redraw lives
     here. It costs nothing when the sheet is shut. */
  /* v1.1.5 — save() also notes, thing by thing, what changed (so two synced
     copies can tell a removal from something the other side never had), seals
     the room's letters if the room is open, and tells sync there is something
     new to carry. */
  var lwSnap = null;
  function save() {
    try { lwSnap = E.lwwTrack(lwSnap, state); } catch (e) {}
    E.saveState(state);
    if (roomKey) roomPersist();
    syncNote('state');
    if ($('badgeSheet').classList.contains('show')) {
      renderBadgeSheet();
      if (bShown != null) showBookCard(bShown);
    }
  }

  // ---------- Rendering ----------
  function renderBadges() {
    var plan = state.activePlanId ? E.getPlan(state, state.activePlanId) : null;
    // v9: two honest counters. 🎯 = verses credited to the active plan today
    // (owns the progress bar); 📖 = everything read today, anywhere.
    var bp = $('badgePlan');
    /* v1.1.0, finding 1 — a Well has no daily number BY DESIGN, so it has no
       target pill: "no daily number, and therefore no end date, no percentage,
       no progress bar and no ladder" (v16.1 §4). v1.0.9 shipped without this
       guard and rendered "🎯 0 / null" on every Well, which is developer output
       in front of a reader. The pill belongs to a target; no target, no pill. */
    if (plan && E.isDaysPlan(plan)) {
      var dn = E.daysNow(plan);
      bp.style.display = dn ? '' : 'none';
      if (dn) {
        var dp = Math.min(100, Math.round(100 * dn.read / Math.max(1, dn.size)));
        // Built as nodes, so the add-on's linter list does not grow (v15.2 §6).
        while (bp.firstChild) bp.removeChild(bp.firstChild);
        bp.appendChild(document.createTextNode('🎯 Day ' + dn.day + ' · ' + dn.read + ' / ' + dn.size + ' '));
        var bar = document.createElement('span'); bar.className = 'bar';
        var fill = document.createElement('span'); fill.style.width = dp + '%';
        bar.appendChild(fill); bp.appendChild(bar);
        bp.title = plan.name + ' — today\u2019s day';
      }
    } else if (plan && plan.target) {
      var pt = E.planTodayCount(plan);
      var pct = Math.min(100, Math.round(100 * pt / plan.target));
      bp.style.display = '';
      bp.innerHTML = '🎯 ' + pt + ' / ' + plan.target + ' ' +
        '<span class="bar"><span style="width:' + pct + '%"></span></span>';
      bp.title = plan.name + ' — today';
    } else {
      bp.style.display = 'none';
    }
    $('badgeCount').textContent = '📖 ' + state.today.count + ' verse' + (state.today.count === 1 ? '' : 's') + ' today';
    $('badgeStreak').textContent = '🔥 ' + state.streak.days + '-day streak' + (E.repairOpenNow(state) ? ' 🔧' : '');
    updateCatchChip(); // v10: plan may have changed (activate/delete/restore)
    if ($('dotsDot')) updateDots();   // v1.0.4: a new badge or offer may be waiting
  }

  // The KJV, with its drop cap and its Psalm title, exactly as it has always
  // been drawn. Lifted out of showVerse so the NLT can use the same stage.
  function kjvInto(el, t, cap) {
    var first = t.charAt(0), rest = t.slice(1);
    if (t.charAt(0) === '[') { // Psalm titles like "[A Psalm of David.] The LORD…"
      var close = t.indexOf(']');
      first = t.charAt(close + 2) || t.charAt(0);
      rest = t.slice(0, close + 2) === '' ? rest : t.slice(t.indexOf(first, close) + 1);
      el.innerHTML = cap ? '<span class="cap">' + esc(first) + '</span>' + esc(rest) : esc(t.slice(close + 2));
      if (cap) el.insertAdjacentHTML('afterbegin', '<div class="verse-foot" style="margin:0 0 8px">' + esc(t.slice(1, close)) + '</div>');
    } else {
      plainInto(el, t, cap);     // F3 — the BSB opens with quotation marks too
    }
  }
  // v1.1.5 — built as nodes, not markup, as every new control has been since
  // v1.1.0, so the add-on's linter list does not grow (v15.2 §6's practice).
  /* F3 — a verse opening with a quotation mark: the big letter is the first
     LETTER, and the mark sits small beside it inside the same block. */
  function capSplit(t) {
    var m = /^([“"‘'«(]+)(\S)/.exec(t);
    return m ? { q: m[1], ch: m[2], rest: t.slice(m[0].length) } : { q: '', ch: t.charAt(0), rest: t.slice(1) };
  }
  function plainInto(el, t, cap) {
    if (!cap) { el.textContent = t; return; }
    while (el.firstChild) el.removeChild(el.firstChild);
    var sp = capSplit(t);
    var c = document.createElement('span');
    c.className = 'cap';
    if (sp.q) { var q = document.createElement('span'); q.className = 'cap-q'; q.textContent = sp.q; c.appendChild(q); }
    c.appendChild(document.createTextNode(sp.ch));
    el.appendChild(c);
    el.appendChild(document.createTextNode(sp.rest));
  }

  /* The reference line. The Bible named on it is ALWAYS the Bible of the words
     underneath it — Decision 196's quiet lie is the app naming one translation
     while showing another's words, and this is where that is prevented.
     Decision 416: a Bible standing in is named in the normal style, with a
     small ⓘ beside it; nothing about it reads as lower. `name` of null leaves
     the line bare (the finished-plan screen). */
  function refLine(text, name, standIn) {
    $('verseRefText').textContent = text;
    var sep = $('verseRefSep'), flip = $('btnFlip'), why = $('btnWhy');
    if (!name) { sep.style.display = 'none'; flip.style.display = 'none'; why.style.display = 'none'; return; }
    sep.style.display = ''; flip.style.display = '';
    flip.textContent = name;
    why.style.display = standIn ? '' : 'none';
    // Decision 424 — while the BSB stands in, "BSB ⓘ" is in the ember of the
    // warning line; the reference before it stays gold. Gold again when the
    // chosen Bible returns.
    flip.classList.toggle('standin', !!standIn);
    why.classList.toggle('standin', !!standIn);
  }
  /* Decision 424 — the red line is said on the FIRST verse a Bible stands in,
     by itself. After that only "BSB ⓘ" shows, and ⓘ gives the reason on a
     tap. Said again when the Bible changes again. */
  var standNoted = '';
  function standInNote(top) {
    if (!top || !top.wanted) { standNoted = ''; return; }
    var k = top.wanted + '>' + top.id + '|' + top.why;
    if (standNoted === k) return;
    standNoted = k;
    if (top.why === 'perm') return;              // that line already shows, with its button
    if (!bibSaid) bibSaid = bibWhy(top);
  }

  /* Compare is offered wherever more than one Bible can be shown. Random mode
     stays with the Bibles on the phone (192), so it is not offered there. */
  function paintTools() {
    var fixed = bibBarred();
    var cb = $('btnCompare');
    cb.style.display = fixed ? 'none' : '';
    cb.classList.toggle('on', cmpMode > 0 && !fixed);
    cb.textContent = cmpMode === 2 ? '⇅ All' : '⇅';
    cb.title = cmpMode === 0 ? 'Compare with your reference Bible'
             : cmpMode === 1 ? 'Tap again for all your Bibles' : 'Tap again to go back';
  }

  function bodyWords(t) {
    return (t && t.charAt(0) === '[') ? t.slice(t.indexOf(']') + 2) : (t || '');
  }
  var lastFoot = '', shownTop = null;
  function showVerse(ref, foot) {
    var b = ref[0], c = ref[1], v = ref[2];
    lastFoot = foot || '';
    var tEl = $('verseText'), aEl = $('verseAlt');
    var chosen = bibChosen();
    var top = bibResolve(chosen, ref);
    shownTop = top;
    var multi = cmpMode > 0 && !bibBarred();
    $('verseStage').classList.toggle('two-up', multi);

    if (top.st === 'loading') {
      // Nothing is pretended while it is on its way. It says what it is doing.
      tEl.innerHTML = '';
      tEl.textContent = 'Loading the ' + BIB[top.id].name + '…';
      tEl.classList.add('waiting-text');
      refLine(E.refLabel(b, c, v), BIB[top.id].name, null);
      $('btnFlip').classList.add('waiting');
    } else {
      tEl.classList.remove('waiting-text');
      $('btnFlip').classList.remove('waiting');
      if (BIB[top.id].local) kjvInto(tEl, top.text, true); else plainInto(tEl, top.text, true);
      refLine(E.refLabel(b, c, v), BIB[top.id].name, top.wanted ? top : null);
      standInNote(top);
    }

    // Decision 419 — compare: the reference Bible, or every Bible he ticked.
    aEl.innerHTML = '';
    aEl.style.display = 'none';
    var shownIds = [top.id];
    if (multi) {
      var others = cmpMode === 1 ? [bibRef()] : bibTicked().filter(function (id) { return id !== chosen; });
      others.forEach(function (id) {
        if (shownIds.indexOf(id) >= 0) return;
        var st = bibState(id, ref);
        var box = document.createElement('div'); box.className = 'alt-one';
        var lab = document.createElement('div'); lab.className = 'alt-label'; lab.textContent = BIB[id].long;
        var body = document.createElement('div'); body.className = 'alt-text';
        if (st === 'ok') { body.textContent = bodyWords(bibText(id, ref)); shownIds.push(id); }
        else {
          body.className = 'alt-text waiting-text';
          body.textContent = st === 'loading' ? 'Loading the ' + BIB[id].name + '…'
            : st === 'out' ? 'The monthly limit is reached until ' + apiOutUntilText() + '.'
            : st === 'perm' ? 'Needs your permission to reach API.Bible.'
            : st === 'missing' ? 'This verse is not in the ' + BIB[id].name + '.'
            : st === 'joined' ? 'In the ' + BIB[id].name + ' these words are part of the verse before.'
            : 'Needs a connection.';
        }
        box.appendChild(lab); box.appendChild(body);
        aEl.appendChild(box);
      });
      if (aEl.firstChild) aEl.style.display = '';
    }

    paintNltLine(top);
    paintTools();
    bibWanted().forEach(function (id) { bibEnsure(id, ref); bibAhead(id, ref); });
    // 413 — every licensed passage shown is reported, once per chapter per sitting.
    shownIds.forEach(function (id) { if (BIB[id].api) fumsReport(id, b, c); });
    // 355 — a marked licensed verse, opened, keeps its fresh words for 30 days more.
    if (!top.wanted && BIB[top.id].api && top.text &&
        (E.isFavorite(state, b, c, v) || E.isGem(state, b, c, v))) keepWords(ref);

    // v13: the translators' margin note — the 1611 translators' notes belong
    // to the King James text, so they show only while it is on screen.
    var note = verseNote(b, c, v);
    var nEl = $('verseNote');
    if (note && state.settings.showNotes && top.id === 'kjv') { nEl.textContent = note; nEl.style.display = ''; }
    else { nEl.textContent = ''; nEl.style.display = 'none'; }

    $('verseFoot').textContent = foot || '';
    $('verseBookFoot').textContent = bookFoot(b);
    $('verseChapFoot').textContent = chapFoot(b, c, v);
    var fav = E.isFavorite(state, b, c, v);
    $('btnFav').classList.toggle('on', fav);
    $('btnGem').classList.toggle('on', E.isGem(state, b, c, v));
    maybeMarkHint();
    updatePrevButton();
    renderBadges();
    if (chapOpen) chapPaint();
  }

  /* The line that states what is true, under the verse — used only where the
     reader can do something about it (Firefox's permission), and for a one-off
     word about this verse. Decision 416: the reason a Bible is standing in
     comes from the ⓘ, on a tap; nothing else goes under the verse. */
  function paintNltLine(top) {
    var el = $('nltLine');
    el.innerHTML = '';
    var say = bibSaid || '';
    var perm = top && top.why === 'perm';
    if (perm && !say) say = bibWhy(top);
    if (!say) { el.style.display = 'none'; return; }
    el.style.display = '';
    el.appendChild(document.createTextNode(say));
    if (perm) {
      var allow = document.createElement('button');
      allow.className = 'small-btn gold'; allow.style.marginTop = '8px'; allow.style.display = 'block';
      allow.textContent = 'Allow API.Bible';
      allow.onclick = function (ev) { ev.stopPropagation(); apiAskPermission(); };
      el.appendChild(allow);
    }
    if (voiceChoice) {
      var row = document.createElement('div'); row.className = 'plan-actions'; row.style.marginTop = '8px';
      ['nlt', 'kjv', 'bsb'].forEach(function (id) {
        var btn = document.createElement('button');
        btn.className = 'small-btn gold'; btn.textContent = '▶ ' + BIB[id].name;
        btn.onclick = function (ev) {
          ev.stopPropagation();
          voiceChoice = false; bibSaid = '';
          flipHold = id;
          if (BIB[id].api && !apiAllowed) { apiAskPermission(); }
          repaintVerse();
          startAudio(true);
        };
        row.appendChild(btn);
      });
      el.appendChild(row);
    }
  }
  function repaintVerse() {
    var r = shownRef();
    if (r) showVerse(r, lastFoot);
  }

  // v1.0.9 item 13 — the third line. The two above it say how far there is to
  // go across the whole plan and across this book; this one says where he is
  // standing right now. Counted the same inclusive way as both of them: the
  // verse on screen is one of the verses that remain.
  //
  // Unlike the book line it does NOT need a plan — a chapter is a fact about
  // the Bible, not about a plan, so it is true in Book and Random mode too.
  function chapFoot(b, c, v) {
    if (b == null || c == null) return '';
    var ci = E.chapterInfo(b, c, v);
    return 'Chapter ' + ci.chapter + ' out of ' + ci.chapters +
           (ci.chapters === 1 ? ' chapter' : ' chapters') + ' — ' +
           ci.remain.toLocaleString() + (ci.remain === 1 ? ' verse remains' : ' verses remain');
  }

  // ♥ and ⚡ side by side are two symbols a reader must guess between. Said
  // once, at first use, and never again.
  function maybeMarkHint() {
    var el = $('markHint');
    if (!el) return;
    var known = (state.favorites.length + (state.gems || []).length) > 0;
    el.style.display = known ? 'none' : '';
  }

  // v1.0.3: the book line. Under the plan line, it names the book the reader is
  // in and how much of it is left — so a long plan shows near ground as well as
  // far. Plan mode only: in Book and Random mode there is no plan to measure
  // against. Counts nothing; it only reads what the plan already knows.
  function bookFoot(bookIndex) {
    if (mode !== 'plan' || bookIndex == null) return '';
    var plan = state.activePlanId ? E.getPlan(state, state.activePlanId) : null;
    if (!plan) return '';
    var left = E.planBookRemaining(plan, bookIndex);
    if (left <= 0) return '';
    return E.BOOKS[bookIndex] + ' — ' + left.toLocaleString() +
           (left === 1 ? ' verse left in this book' : ' verses left in this book');
  }
  function esc(s) { return s.replace(/&/g, '&amp;').replace(/</g, '&lt;'); }

  /* ============================================================
     v1.1.10 — FIVE BIBLES (Decisions 350–357, 391, 392, 413, 416–420)

     The KJV and the BSB live on the phone: no key, no limit, no
     connection. The NLT, NKJV and AMP come from API.Bible, the
     American Bible Society's licensed service, under the
     Outreach's Starter plan: 5,000 calls a MONTH for every reader
     together, resetting on the 5th.

     THE CHAPTER HABIT still holds the whole thing up: one call
     brings a whole chapter, and every verse is served from it.
     A chapter fetched is kept on the phone for 30 days (392) —
     API.Bible's own refresh rule — so going back costs nothing.

     His rule (9 Dec), for every build: "we never steal or take
     anyone's copyright. We follow their rules, and seek
     permission where there is need for a deviation."
     ============================================================ */
  var API_KEY   = '5bf--OYnUj3EYfLv_-yG2';
  var API_BASE  = 'https://rest.api.bible/v1';
  var API_ORIGIN = 'https://rest.api.bible/*';
  var FUMS_URL  = 'https://fums.api.bible/f3';
  var API_WAIT  = 12000;   // one request is given this long, then it has failed
  var API_AHEAD = 7;       // Decision 201 / 420 — his number: verses from the chapter's end
  var KEEP_DAYS = 30;      // Decision 392 — API.Bible's refresh rule
  var CACHE_MAX = 150;     // chapters kept on the phone at most; the oldest go first
  var DAY_MS = 86400000;

  /* The five, in the order the drop-down shows them (418). `voice` is
     Decision 391: Tyndale have given written permission for read-aloud of the
     NLT through API.Bible; HarperCollins (NKJV) and Lockman (AMP) have not. */
  var BIB = {
    kjv:  { name: 'KJV',  long: 'King James Version',     local: true, voice: true },
    bsb:  { name: 'BSB',  long: 'Berean Standard Bible',  local: true, voice: true },
    nlt:  { name: 'NLT',  long: 'New Living Translation', api: true,   voice: true,
            match: function (b) { return /^NLT$/i.test(b.abbreviationLocal || b.abbreviation || '') || /new living/i.test(b.name || ''); } },
    nkjv: { name: 'NKJV', long: 'New King James Version', api: true,   voice: false,
            match: function (b) { return /^NKJV$/i.test(b.abbreviationLocal || b.abbreviation || '') || /new king james/i.test(b.name || ''); } },
    amp:  { name: 'AMP',  long: 'Amplified Bible',        api: true,   voice: false,
            match: function (b) { return /^AMP/i.test(b.abbreviationLocal || b.abbreviation || '') || /amplified/i.test(b.name || ''); } }
  };
  var BIB_ORDER = ['kjv', 'bsb', 'nlt', 'nkjv', 'amp'];
  /* Decision 417 — API.Bible's Citation Reference Sheet, word for word. */
  var CITE = {
    nlt:  'Holy Bible, New Living Translation, Copyright © 2014, Tyndale House Publishers. All rights reserved. tyndale.com',
    nkjv: 'New King James Version®, Copyright © 1982, Thomas Nelson. All rights reserved. http://harpercollins.com',
    amp:  'Amplified® Bible, Copyright © 2015, The Lockman Foundation. All rights reserved. lockman.org'
  };
  var CITE_ABS = 'To learn more about American Bible Society, visit americanbible.org.';
  /* USFM book codes, the ones API.Bible's chapter addresses are built from. */
  var USFM = ['GEN','EXO','LEV','NUM','DEU','JOS','JDG','RUT','1SA','2SA','1KI','2KI','1CH','2CH','EZR',
    'NEH','EST','JOB','PSA','PRO','ECC','SNG','ISA','JER','LAM','EZK','DAN','HOS','JOL','AMO','OBA','JON',
    'MIC','NAM','HAB','ZEP','HAG','ZEC','MAL','MAT','MRK','LUK','JHN','ACT','ROM','1CO','2CO','GAL','EPH',
    'PHP','COL','1TH','2TH','1TI','2TI','TIT','PHM','HEB','JAS','1PE','2PE','1JN','2JN','3JN','JUD','REV'];

  /* v1.1.5, Decisions 214 and 218, kept — THE ADD-ON ASKS FIRST. Firefox does
     not grant a host permission that arrives in an update, so the add-on asks
     the first time a reader chooses the NLT, NKJV or AMP; until he says yes,
     a Bible from the phone is here and the line says why. The website needs
     nothing: a page can reach API.Bible as it stands. */
  var apiAllowed = !IS_EXT;
  var syncAllowed = !IS_EXT;    // v1.1.6 — Firefox has already allowed Drive
  var dcSupported = false;
  /* 1.1.10 — FOUND AT BUILD: Firefox does not allow "technical and
     interaction" data to be REQUIRED; it may only ever be optional, and a
     daily "+1" and API.Bible's fair-use report are exactly that kind of data.
     So the add-on asks, as Mozilla's rule says: the fair-use report together
     with the permission to reach API.Bible (as the NLT has since 1.1.5), and
     the reader count once, with a yes or no. The website counts as designed. */
  var DC_OPTIONAL = true;
  var tallyGranted = false;
  function extPermFor(origins) {
    var p = { origins: origins };
    if (dcSupported && DC_OPTIONAL) p.data_collection = ['technicalAndInteraction'];
    return p;
  }
  // Resolves true (allowed), false (the reader said no), or null (this
  // Firefox could not even ask — an older version without the permission).
  function extAsk(origins) {
    if (!IS_EXT || !XAPI || !XAPI.permissions) return Promise.resolve(true);
    try {
      var r = XAPI.permissions.request(extPermFor(origins));
      return (r && r.then) ? r.then(function (ok) { return !!ok; }, function () { return null; }) : Promise.resolve(!!r);
    } catch (e) { return Promise.resolve(null); }
  }
  function extHas(origins) {
    if (!IS_EXT || !XAPI || !XAPI.permissions) return Promise.resolve(true);
    try {
      return XAPI.permissions.contains({ origins: origins }).then(function (ok) { return !!ok; }, function () { return false; });
    } catch (e) { return Promise.resolve(false); }
  }
  function extPermsInit() {
    if (!IS_EXT || !XAPI || !XAPI.permissions) return Promise.resolve();
    return XAPI.permissions.getAll().then(function (all) {
      dcSupported = !!(all && Array.isArray(all.data_collection));
      tallyGranted = !!(dcSupported && all.data_collection.indexOf('technicalAndInteraction') >= 0);
      return Promise.all([extHas([API_ORIGIN]), extHas(['https://www.googleapis.com/*'])]);
    }).then(function (ok) {
      /* F4 — on a real install Firefox grants the API.Bible address at install
         time, but the fair-use report (FUMS) is "technical and interaction"
         data, which the reader may switch off. API.Bible's licence needs the
         report, so the NLT, NKJV and AMP show only while both are allowed. */
      apiAllowed = ok[0] && (!dcSupported || tallyGranted);
      syncAllowed = ok[1];
    }, function () {});
  }
  /* v1.1.6, Decision 258, kept — before Firefox raises its own box, DrawNigh
     says in a plain line what really happens. */
  var DC_OPEN = 'Firefox will now ask you to allow this. It uses a standard phrase. What really happens: ';
  var dcThen = null;
  function dcExplain(kind, then) {
    dcThen = then;
    $('dcText').textContent = DC_OPEN + (kind === 'sync'
      ? 'your copy goes to your own Google Drive, never to us.'
      : 'the NLT, NKJV and AMP come from API.Bible (American Bible Society), who license them. As their licence requires, API.Bible is told which passages are shown, with a random number that is new each time DrawNigh opens. Nothing about you, ever.');
    $('dcOverlay').classList.add('show');
  }
  // Called from inside a tap, so Firefox will show its question.
  function apiAskPermission(fromLine) {
    if (apiAllowed) return Promise.resolve(true);
    if (IS_EXT && !fromLine) {
      return new Promise(function (res) {
        dcExplain('api', function (go) {
          if (!go) { repaintVerse(); res(false); return; }
          apiAskPermission(true).then(res);
        });
      });
    }
    return extAsk([API_ORIGIN]).then(function (ok) {
      apiAllowed = (ok !== false);
      if (ok && dcSupported) tallyGranted = true;   // asked together (extPermFor)
      if (ok) bibTryAgain(); else repaintVerse();
      return ok;
    });
  }

  /* ---------- The BSB, on the phone (352) ----------
     The add-on carries it inside. The website fetches it quietly in the
     background after the first open, and its offline copy keeps it. */
  var BSB = null, BSB_HEADS = {}, bsbLoading = null;
  /* Two places where DrawNigh's King James numbering has one verse more than
     the BSB: the words are there, in the verse before. Said plainly. */
  var BSB_JOINED = { '8.19.42': 1, '10.21.53': 1 };
  function bsbLoad() {
    if (BSB) return Promise.resolve(true);
    if (bsbLoading) return bsbLoading;
    bsbLoading = Promise.all([
      fetch('bsb.json').then(function (r) { if (!r.ok) throw new Error('bsb'); return r.json(); }),
      fetch('bsb-heads.json').then(function (r) { return r.ok ? r.json() : {}; }).catch(function () { return {}; })
    ]).then(function (both) {
      BSB = both[0]; BSB_HEADS = both[1] || {};
      repaintVerse();
      return true;
    }, function () { bsbLoading = null; return false; });
    return bsbLoading;
  }
  function bsbText(b, c, v) {
    try { return (BSB && BSB[b][1][c][v]) || ''; } catch (e) { return ''; }
  }
  function bsbHead(b, c, v) { return BSB_HEADS[b + '.' + c + '.' + v] || ''; }

  /* ---------- What is being read ---------- */
  var flipHold = null;  // 195 — the flip: a Bible id, lasts until the app is closed
  var cmpMode = 0;      // 419 — 0 off · 1 main + reference · 2 every ticked Bible
  var bibSaid = '';     // a one-off word to the reader about THIS verse
  function bibMain() {
    var t = state && state.settings && state.settings.translation;
    return BIB[t] ? t : 'kjv';
  }
  function bibChosen() { return (flipHold && BIB[flipHold]) ? flipHold : bibMain(); }
  function bibRef() {
    var r = state && state.settings && state.settings.refBible;
    r = BIB[r] ? r : 'kjv';
    if (r === bibChosen()) r = (r === 'kjv') ? 'bsb' : 'kjv';
    return r;
  }
  function bibTicked() {
    var t = state && state.settings && state.settings.allBibles;
    if (!Array.isArray(t) || !t.length) t = BIB_ORDER.slice();
    return BIB_ORDER.filter(function (id) { return t.indexOf(id) >= 0; });
  }
  // Decision 192, kept — anything that jumps at random stays on the phone.
  function bibBarred() { return mode === 'random'; }

  /* ---------- The month's allowance (5,000 calls, resets on the 5th) ---------- */
  function apiResetDate(now) {
    var d = new Date(now || Date.now());
    var y = d.getFullYear(), m = d.getMonth();
    if (d.getDate() >= 5) { m++; if (m > 11) { m = 0; y++; } }
    return y + '-' + String(m + 1).padStart(2, '0') + '-05';
  }
  function apiOut() {
    var o = state && state.api && state.api.outUntil;
    return !!(o && E.todayStr() < o);
  }
  var MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December'];
  function apiOutUntilText() {
    var o = (state && state.api && state.api.outUntil) || apiResetDate();
    var p = o.split('-');
    return parseInt(p[2], 10) + ' ' + MONTHS[parseInt(p[1], 10) - 1];
  }

  /* ---------- The chapter store on the phone (392) ----------
     Kept apart from the reading state: it is never synced, never put in a
     backup code, and never leaves the phone. Each chapter carries the day it
     was fetched; past 30 days it is fetched fresh. */
  /* 1.1.10 rebuild — v2: chapters kept by b7q2 were read before the LORD and
     AMP fixes (F5, F6), so they are let go and fetched fresh. */
  var CH_KEY = 'drawnigh-chapters-v2', CH_OLD = 'drawnigh-chapters-v1';
  var chapStore = {}, chapSaveT = null, chapReady = null;
  function chapLoad() {
    if (chapReady) return chapReady;
    chapReady = new Promise(function (res) {
      try {
        if (IS_EXT && XAPI && XAPI.storage) {
          try { XAPI.storage.local.remove(CH_OLD); } catch (e0) {}
          XAPI.storage.local.get(CH_KEY).then(function (o) { chapStore = (o && o[CH_KEY]) || {}; res(); }, function () { res(); });
          return;
        }
        try { localStorage.removeItem(CH_OLD); } catch (e0) {}
        chapStore = JSON.parse(localStorage.getItem(CH_KEY) || '{}') || {};
      } catch (e) { chapStore = {}; }
      res();
    }).then(function () { chapPrune(); });
    return chapReady;
  }
  function chapPrune() {
    var now = Date.now(), keys = Object.keys(chapStore), k;
    for (var i = 0; i < keys.length; i++) {
      k = keys[i];
      if (!chapStore[k] || !chapStore[k].at || now - chapStore[k].at > KEEP_DAYS * DAY_MS) delete chapStore[k];
    }
    keys = Object.keys(chapStore).sort(function (a, b) { return chapStore[a].at - chapStore[b].at; });
    while (keys.length > CACHE_MAX) delete chapStore[keys.shift()];
  }
  function chapSave() {
    clearTimeout(chapSaveT);
    chapSaveT = setTimeout(function () {
      chapPrune();
      try {
        if (IS_EXT && XAPI && XAPI.storage) { var o = {}; o[CH_KEY] = chapStore; XAPI.storage.local.set(o); }
        else localStorage.setItem(CH_KEY, JSON.stringify(chapStore));
      } catch (e) {
        // The website's store is small. Halve what is held and try once more.
        var ks = Object.keys(chapStore).sort(function (a, b) { return chapStore[a].at - chapStore[b].at; });
        ks.slice(0, Math.ceil(ks.length / 2)).forEach(function (q) { delete chapStore[q]; });
        try { localStorage.setItem(CH_KEY, JSON.stringify(chapStore)); } catch (e2) {}
      }
    }, 400);
  }
  function chapKey(id, b, c) { return id + '.' + b + '.' + c; }
  function chapGetHeld(id, b, c) {
    var e = chapStore[chapKey(id, b, c)];
    if (!e) return null;
    if (Date.now() - e.at > KEEP_DAYS * DAY_MS) { delete chapStore[chapKey(id, b, c)]; return null; }
    return e;
  }

  /* ---------- FUMS — API.Bible's fair-use report (413) ----------
     Compulsory for web apps and add-ons. Each time a licensed passage shows,
     API.Bible is told which one, with the token that came with it, a random
     device number and a number for this sitting. No user ID: DrawNigh has
     no logins. The KJV and the BSB send nothing. Reported once per chapter
     per sitting — a reader moving verse by verse through one chapter is one
     passage shown.
     1.1.10 rebuild (his choice, 12 Dec 2026) — the device number is FRESH
     EACH TIME DrawNigh opens and is never stored, so no reading history can
     be linked from one sitting to the next. API.Bible agreed in writing on
     11 Dec 2026 (Benjamin Pluym, support@api.bible). The number the earlier
     builds kept on the phone is deleted. */
  var FUMS_DEV_KEY = 'drawnigh-fums-device';
  try { localStorage.removeItem(FUMS_DEV_KEY); } catch (e) {}
  var fumsDev = Math.random().toString(36).slice(2, 12) + Math.random().toString(36).slice(2, 12);
  var fumsSess = Math.random().toString(36).slice(2, 12) + Date.now().toString(36);
  var fumsSent = {};
  function fumsDevice() { return fumsDev; }
  function fumsReport(id, b, c) {
    var e = chapStore[chapKey(id, b, c)];
    if (!e || !e.f) return;
    var once = chapKey(id, b, c) + '|' + e.f;
    if (fumsSent[once]) return;
    fumsSent[once] = true;
    var url = FUMS_URL + '?t=' + encodeURIComponent(e.f) + '&dId=' + encodeURIComponent(fumsDevice()) +
              '&sId=' + encodeURIComponent(fumsSess);
    try { fetch(url, { mode: 'no-cors', credentials: 'omit', cache: 'no-store', keepalive: true }).catch(function () {}); } catch (err) {}
  }

  /* ---------- Asking API.Bible ---------- */
  var apiIds = null;       // { nlt: '…', nkjv: '…', amp: '…' } — which Bible is which on their shelf
  var apiIdsAsking = null;
  var apiAsking = {};      // chapter key -> promise, so one chapter is never asked for twice
  var apiBad = {};         // chapter key -> 'off' | 'none'
  function apiHeaders() { return { 'api-key': API_KEY, 'accept': 'application/json' }; }
  function apiFetch(url) {
    var stop = null, timer = null;
    try { if (typeof AbortController !== 'undefined') stop = new AbortController(); } catch (e) {}
    timer = setTimeout(function () { if (stop) { try { stop.abort(); } catch (e) {} } }, API_WAIT);
    var opts = { headers: apiHeaders(), credentials: 'omit' };
    if (stop) opts.signal = stop.signal;
    return fetch(url, opts).then(function (res) {
      clearTimeout(timer);
      return res.json().then(function (j) { return { code: res.status, ok: res.ok, json: j }; },
                             function () { return { code: res.status, ok: res.ok, json: null }; });
    }, function () { clearTimeout(timer); return { code: 0, ok: false, json: null }; });
  }
  function apiMarkOut() {
    if (!state) return;
    state.api = state.api || {};
    state.api.outUntil = apiResetDate();
    save();
  }
  /* Their shelf is asked once, and the answer kept: which of the Bibles
     licensed to this key is the NLT, which the NKJV, which the AMP. The
     addresses are never guessed. */
  function apiShelf() {
    if (apiIds) return Promise.resolve(apiIds);
    try {
      var kept = JSON.parse(localStorage.getItem('drawnigh-api-shelf') || 'null');
      if (kept && kept.nlt && kept.nkjv && kept.amp) { apiIds = kept; return Promise.resolve(apiIds); }
    } catch (e) {}
    if (apiIdsAsking) return apiIdsAsking;
    apiIdsAsking = apiFetch(API_BASE + '/bibles').then(function (r) {
      apiIdsAsking = null;
      if (r.code === 429) { apiMarkOut(); return null; }
      if (!r.ok || !r.json || !Array.isArray(r.json.data)) return null;
      var ids = {};
      ['nlt', 'nkjv', 'amp'].forEach(function (k) {
        var hit = r.json.data.filter(function (bb) { return /^en/i.test((bb.language && bb.language.id) || 'eng') && BIB[k].match(bb); });
        if (hit.length) ids[k] = hit[0].id;
      });
      apiIds = ids;
      try { localStorage.setItem('drawnigh-api-shelf', JSON.stringify(ids)); } catch (e) {}
      return ids;
    });
    return apiIdsAsking;
  }
  /* The chapter comes as JSON: blocks of text, each word-run marked with the
     verse it belongs to. Notes and section titles are not asked for. The
     words themselves are never changed — only the runs of one verse are put
     side by side.
     1.1.10 rebuild — FOUND IN TESTING:
     · F6 / Decision 426 — the Bibles mark the divine name (USFM "nd"; small
       capitals "sc"), and DrawNigh dropped the mark, so the NLT and NKJV
       showed "Lord" where the Bible prints LORD, and the AMP's "L" + small
       capitals "ord" came apart as "L ord". The marked words are now shown
       in capitals, as printed, and a word split across marks is joined.
     · F5 / Decision 425 — the AMP's "see also" pointers, e.g.
       [1 Kin 14:11; 16:4], are left out. The AMP's own added words in
       brackets, e.g. [domestic], are part of the text and stay. */
  var API_SKIP_STYLE = { x: 1, xo: 1, xt: 1, xk: 1, xq: 1, rq: 1, f: 1, fr: 1, ft: 1, fq: 1 };
  var API_CAPS_STYLE = { nd: 1, sc: 1 };
  function apiWalk(node, out, ctx) {
    if (!node) return;
    if (Array.isArray(node)) { for (var i = 0; i < node.length; i++) apiWalk(node[i], out, ctx); return; }
    if (node.name === 'note') return;
    var st = node.attrs && node.attrs.style;
    if (node.type === 'tag' && st && API_SKIP_STYLE[st]) return;
    if (node.name === 'para') ctx.para++;
    if (node.type === 'text') {
      var vid = node.attrs && node.attrs.verseId;
      var m = vid ? /\.(\d+)(?:-[A-Z0-9]+\.\d+\.\d+)?$/.exec(vid) : null;
      var vi = m ? parseInt(m[1], 10) - 1 : ctx.vi;
      if (m) ctx.vi = vi;
      if (vi == null || vi < 0) return;
      var t = String(node.text || '');
      if (ctx.caps) t = t.toUpperCase();
      var prev = out[vi];
      if (prev == null) { out[vi] = t; }
      else {
        // Joined with nothing when the run carries on inside one paragraph and
        // neither side has a space (a word split across marks); with a space
        // when a new paragraph or poetry line begins.
        var glue = (ctx.lastPara !== ctx.para) ? ' ' : (/\s$/.test(prev) || /^\s/.test(t) ? '' : (ctx.lastMark || ctx.caps ? '' : ' '));
        out[vi] = prev + glue + t;
      }
      ctx.lastPara = ctx.para; ctx.lastMark = ctx.caps;
      return;
    }
    if (node.items) {
      var was = ctx.caps;
      if (st && API_CAPS_STYLE[st]) ctx.caps = true;
      apiWalk(node.items, out, ctx);
      ctx.caps = was;
    }
  }
  // F5 / 425 — a bracket holding only Bible references, e.g. [1 Kin 14:11; 16:4].
  var XREF_ONE = /^(?:(?:[1-3]\s?)?[A-Z][A-Za-z]*\.?(?:\s(?:of\s)?[A-Z][a-z]*\.?)*\s)?\d+(?::\d+(?:[-–]\d+)?(?:,\s?\d+(?:[-–]\d+)?)*)?(?:[-–]\d+(?::\d+)?)?\.?$/;
  function isXref(inner) {
    var s = inner.replace(/^(?:see(?:\s+also)?|cf\.?)\s+/i, '').trim();
    if (!/\d/.test(s)) return false;
    var parts = s.split(/\s*;\s*/);
    for (var i = 0; i < parts.length; i++) if (!XREF_ONE.test(parts[i].trim())) return false;
    return /:/.test(s) || /[A-Za-z]/.test(s);
  }
  function dropXrefs(t) {
    return t.replace(/\s*\[([^\[\]]*)\]/g, function (all, inner) { return isXref(inner) ? '' : all; });
  }
  function apiRead(json, id) {
    var raw = {}, out = {}, n = 0;
    try { apiWalk(json && json.data && json.data.content, raw, { para: 0, lastPara: -1, vi: null, caps: false, lastMark: false }); }
    catch (e) { return { verses: out, n: 0 }; }
    for (var k in raw) {
      var t = raw[k];
      if (id === 'amp') t = dropXrefs(t);
      t = t.replace(/\s+/g, ' ').replace(/\s+([,.;:!?’”])/g, '$1').trim();
      if (t) { out[k] = t; n++; }
    }
    return { verses: out, n: n };
  }
  function apiGet(id, b, c) {
    var key = chapKey(id, b, c);
    if (chapGetHeld(id, b, c)) return Promise.resolve({ ok: true });
    if (!apiAllowed) return Promise.resolve({ ok: false, why: 'perm' });
    if (apiOut()) return Promise.resolve({ ok: false, why: 'out' });
    if (apiAsking[key]) return apiAsking[key];
    var run = apiShelf().then(function (ids) {
      if (apiOut()) return { ok: false, why: 'out' };
      if (!ids || !ids[id]) return { ok: false, why: 'off' };
      var url = API_BASE + '/bibles/' + ids[id] + '/chapters/' + USFM[b] + '.' + (c + 1) +
        '?content-type=json&include-notes=false&include-titles=false&include-chapter-numbers=false' +
        '&include-verse-numbers=false&include-verse-spans=false&fums-version=3';
      return apiFetch(url).then(function (r) {
        if (r.code === 429) { apiMarkOut(); return { ok: false, why: 'out' }; }
        if (r.code === 400 || r.code === 404) {
          // The shelf may have moved; it is asked again next time.
          try { localStorage.removeItem('drawnigh-api-shelf'); } catch (e) {}
          apiIds = null;
          return { ok: false, why: 'off' };
        }
        if (!r.ok || !r.json) return { ok: false, why: 'off' };
        var got = apiRead(r.json, id);
        if (!got.n) return { ok: false, why: 'off' };
        chapStore[key] = { at: Date.now(), v: got.verses,
                           f: (r.json.meta && r.json.meta.fumsToken) || '' };
        chapSave();
        return { ok: true };
      });
    }).then(function (r) {
      delete apiAsking[key];
      if (r.ok) { delete apiBad[key]; keptRefill(id, b, c); }
      else if (r.why === 'off') apiBad[key] = 'off';
      return r;
    });
    apiAsking[key] = run;
    return run;
  }

  /* The state of one Bible at one verse:
       ok      — its words are here
       loading — on their way, nothing pretended
       missing — this verse is not in that Bible
       joined  — in this Bible the words are part of the verse before
       off     — could not be reached
       out     — the month's allowance is used up
       perm    — the add-on has not been allowed to ask yet
       random  — Random mode, which stays with the Bibles on the phone */
  function bibState(id, ref) {
    var b = ref[0], c = ref[1], v = ref[2];
    if (id === 'kjv') return 'ok';
    if (id === 'bsb') {
      if (!BSB) { bsbLoad(); return 'loading'; }
      if (bsbText(b, c, v)) return 'ok';
      return BSB_JOINED[b + '.' + c + '.' + v] ? 'joined' : 'missing';
    }
    if (bibBarred()) return 'random';
    if (!apiAllowed) return 'perm';     // F4 — a kept chapter is not shown without the fair-use report
    var held = chapGetHeld(id, b, c);
    if (held) return held.v[v] ? 'ok' : 'missing';
    if (apiOut()) return 'out';
    return apiBad[chapKey(id, b, c)] ? 'off' : 'loading';
  }
  function bibText(id, ref) {
    var b = ref[0], c = ref[1], v = ref[2];
    if (id === 'kjv') return verseText(b, c, v);
    if (id === 'bsb') return bsbText(b, c, v);
    var held = chapGetHeld(id, b, c);
    return (held && held.v[v]) || '';
  }
  /* Decision 416 — when a chosen Bible cannot be shown, the BSB stands in,
     named in the normal style with a small ⓘ that gives the reason. The KJV
     stands in only if the BSB itself is not on the phone yet. */
  function bibResolve(id, ref) {
    var st = bibState(id, ref);
    if (st === 'ok') return { id: id, text: bibText(id, ref), st: 'ok' };
    if (st === 'loading' && id !== 'bsb') return { id: id, text: '', st: 'loading' };
    var standIn = (id !== 'bsb' && BSB && bsbText(ref[0], ref[1], ref[2])) ? 'bsb' : 'kjv';
    return { id: standIn, text: bibText(standIn, ref), st: 'ok', wanted: id, why: st };
  }
  function bibWhy(r) {
    var n = BIB[r.wanted] ? BIB[r.wanted].name : '';
    var is = BIB[r.id].name;
    if (r.why === 'off')     return 'The ' + n + ' needs a connection, so you’re reading the ' + is + '.';
    if (r.why === 'out')     return 'The ' + n + '’s monthly limit is reached until ' + apiOutUntilText() + ', so you’re reading the ' + is + '.';
    if (r.why === 'perm')    return 'Firefox needs your permission for DrawNigh to use API.Bible, so you’re reading the ' + is + '.';
    if (r.why === 'random')  return 'Random verses stay with the Bibles on this phone, so you’re reading the ' + is + '.';
    if (r.why === 'missing') return 'This verse is not in the ' + n + ', so you’re reading the ' + is + '.';
    if (r.why === 'joined')  return 'In the ' + n + ' these words are part of the verse before, so you’re reading the ' + is + '.';
    if (r.why === 'loading') return 'The ' + n + ' is still on its way, so you’re reading the ' + is + '.';
    return '';
  }

  /* Ask for what is on screen, and paint again when it lands — but only if the
     reader is still standing on that same chapter. */
  function bibEnsure(id, ref) {
    if (!BIB[id] || !BIB[id].api) { if (id === 'bsb') bsbLoad(); return; }
    if (bibBarred() || apiOut() || !apiAllowed) return;
    var b = ref[0], c = ref[1];
    if (chapGetHeld(id, b, c) || apiBad[chapKey(id, b, c)]) return;
    apiGet(id, b, c).then(function () {
      var now = shownRef();
      if (now && now[0] === b && now[1] === c) repaintVerse();
    });
  }
  /* Decision 201 / 420 — one chapter ahead, always, from 7 verses before the
     end. The next chapter is whatever the READING goes to next. */
  function bibAhead(id, ref) {
    if (!BIB[id] || !BIB[id].api || bibBarred() || apiOut() || !apiAllowed) return;
    var b = ref[0], c = ref[1], v = ref[2];
    var last = E.COUNTS[b][1][c] - 1;
    if (last - v > API_AHEAD) return;
    var next = stepFrom([b, c, last], 1);
    if (!next && mode === 'book') next = E.bookNextRef(b, c, last);
    if (!next || (next[0] === b && next[1] === c)) return;
    if (chapGetHeld(id, next[0], next[1]) || apiBad[chapKey(id, next[0], next[1])]) return;
    apiGet(id, next[0], next[1]);
  }
  function bibWanted() {
    var want = [bibChosen()];
    if (cmpMode === 1) want.push(bibRef());
    if (cmpMode === 2) bibTicked().forEach(function (id) { if (want.indexOf(id) < 0) want.push(id); });
    return want;
  }
  // Decision 196.4 — when the connection returns, the chosen Bible loads and replaces the stand-in.
  function bibTryAgain() {
    apiBad = {};
    var r = shownRef();
    if (r) { bibWanted().forEach(function (id) { bibEnsure(id, r); }); repaintVerse(); }
  }

  /* ---------- Saved verses keep their words for 30 days (355, 392) ----------
     A ♥ or ⚡ on a licensed verse keeps its words with the mark, dated. After
     30 days only the reference is kept; opening the verse fetches it fresh. */
  function keepWords(r) {
    var top = shownTop;
    if (!top || top.wanted || !BIB[top.id] || !BIB[top.id].api || !top.text) return;
    E.nltKeep(state, r[0], r[1], r[2], top.text, BIB[top.id].name, Date.now());
  }
  function dropWords(r) {
    if (E.isFavorite(state, r[0], r[1], r[2]) || E.isGem(state, r[0], r[1], r[2])) return;
    E.nltDrop(state, r[0], r[1], r[2]);
  }
  /* When a marked verse's chapter arrives, its words are refreshed — the
     30 days start again from today. */
  function keptRefill(id, b, c) {
    var kept = state && state.nlt && state.nlt.kept, changed = false;
    if (!kept) return;
    var held = chapGetHeld(id, b, c);
    if (!held) return;
    for (var key in kept) {
      var p = key.split('.');
      if (+p[0] !== b || +p[1] !== c) continue;
      var e = kept[key] || {};
      if ((e.v || 'NLT') !== BIB[id].name) continue;
      var t = held.v[+p[2]];
      if (t) { kept[key] = { t: String(t), v: BIB[id].name, at: Date.now() }; changed = true; }
    }
    if (changed) save();
  }


  /* ============================================================
     v1.1.10 — the reading screen
     ============================================================ */

  /* ---------- Share a verse (395, 396) ----------
     In this order: the verse with its reference and Bible; the copyright line
     for the NLT, NKJV or AMP (the KJV and BSB are free of copyright); and where
     it came from. His name never appears. API.Bible requires every copyright
     cited wherever their text appears (356) — breaking it risks the key for
     every reader, so the line always travels. */
  var SHARE_FROM = 'Shared from DrawNigh · Counsel of God International Outreach · drawnigh.counselofgod.org';
  function shareText(ref) {
    var top = shownTop || bibResolve(bibChosen(), ref);
    if (top.st === 'loading') return '';
    var words = bodyWords(top.text);
    // F8 / Decision 429 — no added quote marks when the verse already opens
    // with one (the NLT often does): ““Give… was two.
    var quoted = /^[“"‘'«]/.test(words) ? words : '“' + words + '”';
    var lines = [quoted, '— ' + E.refLabel(ref[0], ref[1], ref[2]) + ' (' + BIB[top.id].name + ')'];
    if (CITE[top.id]) { lines.push(''); lines.push(CITE[top.id] + ' ' + CITE_ABS); }
    lines.push(''); lines.push(SHARE_FROM);
    return lines.join('\n');
  }
  function shareVerse() {
    var r = shownRef();
    if (!r) return;
    var text = shareText(r);
    if (!text) return;
    var done = function () { toastVerse('The verse is copied, ready to paste.', 'Shared'); };
    if (navigator.share) {
      navigator.share({ text: text }).catch(function (e) {
        if (e && e.name === 'AbortError') return;          // he closed the share sheet
        copyText(text).then(done, function () {});
      });
      return;
    }
    copyText(text).then(done, function () { toastVerse(text, 'Copy this'); });
  }
  function copyText(t) {
    if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(t);
    return new Promise(function (res, rej) {
      try {
        var ta = document.createElement('textarea'); ta.value = t; ta.style.position = 'fixed'; ta.style.opacity = '0';
        document.body.appendChild(ta); ta.select();
        var ok = document.execCommand('copy'); document.body.removeChild(ta);
        if (ok) res(); else rej();
      } catch (e) { rej(e); }
    });
  }

  /* ---------- Text size (408) ----------
     Five steps; the middle one is today's size. */
  var TEXT_STEPS = [0.85, 0.93, 1, 1.12, 1.25];
  var TEXT_NAMES = ['Smallest', 'Small', 'Normal', 'Large', 'Largest'];
  function textStep() {
    var n = state && state.settings ? (state.settings.textSize || 0) : 0;
    return Math.max(-2, Math.min(2, n));
  }
  function textSizeLabel() { return TEXT_NAMES[textStep() + 2]; }
  function applyTextSize() {
    document.documentElement.style.setProperty('--verse-scale', String(TEXT_STEPS[textStep() + 2]));
    if ($('setTextSize')) $('setTextSize').textContent = textSizeLabel();
  }
  function textSizeBy(d) {
    state.settings.textSize = Math.max(-2, Math.min(2, textStep() + d));
    save(); applyTextSize();
  }

  /* ---------- Plan mode holds Next until the countdown ends (386) ----------
     The read countdown (about a second for every four words, never under 2
     nor over 8 — Decision 359) now holds Next in Plan mode, as on the pop-up
     card. Book and Random move freely and do not count toward the plan.
     ‹ look back is free. Read-aloud moves on by itself. */
  function planHoldLeft(now) {
    if (mode !== 'plan' || view || !current || current.counted || !current.at || !current.planId) return 0;
    if (audioOn) return 0;
    return Math.max(0, tReadMs(current.ref) - ((now || Date.now()) - current.at));
  }
  var HOLD_LINE = 'Wait for the countdown, or use Book to move freely.';
  function tryNext() {
    if (planHoldLeft() > 0) {
      bibSaid = HOLD_LINE; paintNltLine(shownTop);
      return;
    }
    if (bibSaid === HOLD_LINE) bibSaid = '';
    serveNext();
  }

  /* ---------- The whole chapter (397–399, 423) ----------
     The current verse sits in a lit block in the middle, a thin gold line
     filling across it as its countdown runs. Decision 423 (1.1.10 rebuild,
     changes 398): it does NOT move on by itself. The lit verse moves only by
     Next or a tap; read-aloud is the only way it moves alone. His reasons:
     readers may want to move it themselves; on a phone a tap meant to scroll
     paused it by accident; and the light running ahead gave ticks and stones
     for verses not truly read. With read-aloud on, the block follows the voice.
     Verses count only in order from the reader's place; a verse already read
     shows ✓ and earns nothing again. BSB section headings show here, and only
     here (378). */
  var chapOpen = false, chapPaused = false, chapTimer = null, chapStartAt = 0, chapRef = null;
  function chapCanCount() {
    var cur = current;
    return !!(cur && !cur.counted && !view && shownRef() && cur.ref === shownRef());
  }
  function openChapter() {
    var r = shownRef();
    if (!r) return;
    chapOpen = true; chapPaused = false;
    $('chapOverlay').classList.add('show');
    chapPaint();
  }
  function closeChapter() {
    chapOpen = false;
    clearTimeout(chapTimer); chapTimer = null;
    $('chapOverlay').classList.remove('show');
  }
  function chapPaint() {
    if (!chapOpen) return;
    var r = shownRef();
    if (!r) { closeChapter(); return; }
    var b = r[0], c = r[1];
    var chosen = bibChosen();
    $('chapTitle').textContent = E.BOOKS[b] + ' ' + (c + 1) + ' · ' + BIB[(shownTop && shownTop.id) || chosen].name;
    var box = $('chapScroll');
    var key = b + '.' + c + '.' + chosen;
    if (box.dataset.key !== key || box.dataset.top !== String(shownTop && shownTop.id)) {
      while (box.firstChild) box.removeChild(box.firstChild);
      box.dataset.key = key; box.dataset.top = String(shownTop && shownTop.id);
      var n = E.COUNTS[b][1][c];
      for (var v = 0; v < n; v++) {
        var ref = [b, c, v];
        var head = bsbHead(b, c, v);
        if (head) {
          var h = document.createElement('div'); h.className = 'chap-head-line'; h.textContent = head;
          box.appendChild(h);
        }
        var res = bibResolve(chosen, ref);
        var row = document.createElement('div');
        row.className = 'chap-v';
        row.dataset.v = String(v);
        var num = document.createElement('span'); num.className = 'chap-n'; num.textContent = String(v + 1);
        var txt = document.createElement('span'); txt.className = 'chap-t';
        txt.textContent = res.st === 'loading' ? '…' : bodyWords(res.text);
        var tick = document.createElement('span'); tick.className = 'chap-tick';
        var bar = document.createElement('span'); bar.className = 'chap-bar';
        row.appendChild(num); row.appendChild(txt); row.appendChild(tick); row.appendChild(bar);
        (function (vv) {
          row.onclick = function (e) {
            e.stopPropagation();
            var here = shownRef();
            if (here && here[2] === vv) return;   // 423 — no tap-to-pause: nothing moves by itself
            chapGo(vv);
          };
        })(v);
        box.appendChild(row);
      }
    }
    var gi0 = E.refToIndex(b, c, 0);
    var read = null;
    try { read = state.globalRead ? E.bitsFromB64(state.globalRead, E.TOTAL_VERSES) : null; } catch (e) { read = null; }
    box.querySelectorAll('.chap-v').forEach(function (row) {
      var v = +row.dataset.v;
      var lit = v === r[2];
      row.classList.toggle('lit', lit);
      row.classList.toggle('done', !!(read && E.bitGet(read, gi0 + v)));
    });
    var litRow = box.querySelector('.chap-v.lit');
    if (litRow) {
      var want = litRow.offsetTop - box.clientHeight / 2 + litRow.offsetHeight / 2;
      try { box.scrollTo({ top: want, behavior: 'smooth' }); } catch (e) { box.scrollTop = want; }
    }
    if ($('chapLine').textContent !== HOLD_LINE || planHoldLeft() <= 0) $('chapLine').textContent = '';
    chapRun();
  }
  // The countdown for the lit verse. Read-aloud carries it by itself.
  function chapRun() {
    clearTimeout(chapTimer); chapTimer = null;
    if (!chapOpen || audioOn || mode === 'random') { chapBar(0, false); return; }
    var r = shownRef();
    if (!r) return;
    if (!chapCanCount()) { chapBar(1, false); return; }     // already counted, or a look back
    var need = tReadMs(r), spent = Date.now() - current.at;
    var left = Math.max(0, need - spent);
    chapBar(Math.min(1, spent / need), true, left);
    /* Decision 423 (changes 398) — the lit verse moves only by Next or a tap.
       When the countdown is full the line says so and waits; read-aloud is
       the only thing that moves it by itself. The counting rules stand. */
    if (left <= 0) {
      if ($('chapLine').textContent === HOLD_LINE) $('chapLine').textContent = '';
      return;
    }
    chapTimer = setTimeout(chapRun, Math.min(250, left));
  }
  function chapBar(frac, running, left) {
    var lit = $('chapScroll').querySelector('.chap-v.lit .chap-bar');
    if (!lit) return;
    lit.style.transition = 'none';
    lit.style.width = (frac * 100) + '%';
    if (running && left > 0) {
      // eslint-disable-next-line no-unused-expressions
      lit.offsetWidth;
      lit.style.transition = 'width ' + left + 'ms linear';
      lit.style.width = '100%';
    }
  }
  /* A tap on another verse. Back is free and counts nothing. Ahead: in Plan
     mode it holds and says 386's line; in Read (Book) mode it moves, but a
     verse counts only if it sat in the block for its full countdown. */
  function chapGo(v) {
    var r = shownRef();
    if (!r) return;
    if (v < r[2]) {
      view = { ref: [r[0], r[1], v], planId: current ? current.planId : null };
      showVerse(view.ref, footFor(view));
      return;
    }
    // 423 — a tap on the very next verse is the same as Next.
    if (v === r[2] + 1) { chapNext(); return; }
    if (mode === 'plan') { $('chapLine').textContent = HOLD_LINE; return; }
    if (mode === 'book') { jumpTo(r[0], r[1], v); return; }
  }
  function chapNext() {
    if (planHoldLeft() > 0) { $('chapLine').textContent = HOLD_LINE; return; }
    $('chapLine').textContent = '';
    tryNext();
  }

  /* ---------- One tab speaks (387) ----------
     The likely cause of "The device stopped speaking." was several DrawNigh
     tabs holding the one voice. The tab where ▶ is pressed takes the voice,
     and the others let go. */
  var VOICE_CH = 'drawnigh-voice';
  var voiceBus = null, voiceTab = Math.random().toString(36).slice(2);
  function voiceBusInit() {
    try {
      if (typeof BroadcastChannel === 'undefined') return;
      voiceBus = new BroadcastChannel(VOICE_CH);
      voiceBus.onmessage = function (ev) {
        var m = ev && ev.data;
        if (m && m.t === 'mine' && m.tab !== voiceTab && (audioOn || audioWaiting)) {
          stopAudio('');
          $('verseFoot').textContent = 'Reading aloud moved to another DrawNigh tab.';
        }
      };
    } catch (e) { voiceBus = null; }
  }
  function voiceClaim() {
    try { if (voiceBus) voiceBus.postMessage({ t: 'mine', tab: voiceTab }); } catch (e) {}
  }

  /* ---------- "Still listening?" (409) ----------
     The light stays on only while the voice reads. After 60 minutes with no
     tap, a gentle line asks; with no tap within a minute, reading stops where
     it is and the screen may sleep. The place is kept. */
  var LISTEN_ASK = 60 * 60 * 1000, LISTEN_WAIT = 60 * 1000;
  var listenTouch = Date.now(), listenAsked = 0, listenT = null;
  function listenTick() {
    clearTimeout(listenT); listenT = null;
    if (!audioOn) { listenAsked = 0; return; }
    var now = Date.now();
    if (!listenAsked && now - listenTouch >= LISTEN_ASK) {
      listenAsked = now;
      audioBar('Still listening? Tap anywhere to carry on.', false);
    }
    if (listenAsked && now - listenAsked >= LISTEN_WAIT) {
      listenAsked = 0;
      stopAudio('Reading stopped here. Your place is kept.');
      return;
    }
    listenT = setTimeout(listenTick, 15000);
  }
  function listenTouched() {
    listenTouch = Date.now();
    if (listenAsked) { listenAsked = 0; if (audioOn) audioBar('Reading aloud…', false); }
  }


  /* ============================================================
     v1.1.10 — counting readers, the new address, what's new
     ============================================================ */

  /* ---------- The reader tally (389, 404) ----------
     Once a day the phone sends a single "+1" and which DrawNigh it is
     (website or add-on). No code, no identity, nothing about reading: the
     counter only adds up. The phone remembers "already counted today" in its
     own storage. A day DrawNigh is not opened sends nothing, and there is no
     catching up. The counter is the Outreach's own, on its Cloudflare
     account; no other company receives anything. */
  var TALLY_URL = 'https://count.counselofgod.org/hit';
  var TALLY_DAY = 'drawnigh-tally-day';
  /* F1 (1.1.10 rebuild) — the add-on counts a reader only with a yes that
     was really given. Firefox's "technical and interaction" switch also
     carries API.Bible's fair-use report, and it is on by default, so on its
     own it is not a yes to the count. The count needs BOTH Firefox's switch
     AND DrawNigh's own yes: "Count me in" for a reader updating, or a new
     install, whose first screen says it plainly beside Firefox's own
     install question. Words never claim a yes that was not given. */
  function tallySaidYes() {
    var st = state && state.settings;
    return !!(st && (st.tallyOk || st.tallyNew));
  }
  function tallyAllowed() {
    if (!IS_EXT) return true;
    if (!tallySaidYes()) return false;
    return !dcSupported || tallyGranted;
  }
  // From a tap: Count me in. Firefox's own box where its switch is off.
  function tallyAsk() {
    if (!IS_EXT) return;
    state.settings.tallyAsked = true; state.settings.tallyOk = true; save();
    if (dcSupported && !tallyGranted && XAPI && XAPI.permissions) {
      try {
        XAPI.permissions.request({ data_collection: ['technicalAndInteraction'] }).then(function (ok) {
          tallyGranted = !!ok;
          if (!ok) { state.settings.tallyOk = false; save(); }
          paintTallyAbout();
          if (ok) tallyTick();
        }, function () { state.settings.tallyOk = false; save(); paintTallyAbout(); });
      } catch (e) {}
    } else tallyTick();
    paintTallyAbout();
  }
  function tallyStop() {
    state.settings.tallyOk = false; state.settings.tallyNew = false; save();
    paintTallyAbout();
  }
  // Settings → About: the add-on reader can change his answer here too.
  function paintTallyAbout() {
    var el = $('tallyAbout');
    if (!el) return;
    if (!IS_EXT) { el.style.display = 'none'; return; }
    el.style.display = '';
    var on = tallyAllowed();
    $('tallyAboutText').textContent = on
      ? 'Reader count: on. You said yes.'
      : 'Reader count: off. Nothing is sent.';
    $('tallyAboutBtn').textContent = on ? 'Stop counting me' : 'Count me in';
  }
  function tallyTick() {
    if (!tallyAllowed()) return;
    try {
      var today = E.todayStr();
      if (localStorage.getItem(TALLY_DAY) === today) return;
      localStorage.setItem(TALLY_DAY, today);
      fetch(TALLY_URL + '?v=' + (IS_EXT ? 'addon' : 'web'),
            { mode: 'no-cors', credentials: 'omit', cache: 'no-store', keepalive: true }).catch(function () {});
    } catch (e) {}
  }

  /* ---------- The move to drawnigh.counselofgod.org (403) ----------
     His name comes out of the address. Both addresses work fully for at
     least a month. On the old one, a prompt offers the move; one tap carries
     streak, stones, plans, Gems and settings INSIDE the link, in the same
     progress code "Save the file" uses — no server. "Later" asks again the
     next day. The prompt only appears once this phone's own network has
     shown it can reach the new address (November's lesson, 1.1.9: some
     networks here cannot look up addresses run through Cloudflare). */
  var NEW_HOME = 'https://drawnigh.counselofgod.org/';
  var OLD_HOST = 'dicksonohere.github.io';
  function onOldAddress() { return !IS_EXT && location.hostname === OLD_HOST; }
  function moveOffer() {
    if (!onOldAddress()) return;
    if (state.moveLater === E.todayStr()) return;
    var probe = NEW_HOME + 'manifest.webmanifest?probe=' + Date.now();
    /* His decision, 12 Dec 2026 (web 1.1.10 rebuild): the move is automatic from today. Once this
       phone's network has shown it can reach the new address, the reader is carried there with all
       their progress, no tap. A network that cannot reach it yet stays here, as before. */
    fetch(probe, { mode: 'no-cors', cache: 'no-store', credentials: 'omit' }).then(function () {
      moveGo();
    }, function () { /* this network cannot reach it yet: say nothing */ });
  }
  function moveGo() {
    var go = function (code) {
      location.href = NEW_HOME + '#move=' + encodeURIComponent(code);
    };
    var body = E.exportCode(state);
    if (state.room && state.room.sealed) return go(body + '~' + state.room.sealed);
    if (E.roomIsLocked(state.room)) { var blob = E.roomBlob(state.room); return go(blob ? body + '~' + blob : body); }
    go(body);
  }
  // On the new address: the progress arrives in the link, and is merged.
  function moveIn() {
    var m = /[#&]move=([^&]+)/.exec(location.hash || '');
    if (!m) return false;
    var code = '';
    try { code = decodeURIComponent(m[1]); } catch (e) { code = ''; }
    try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {}
    if (!code) return false;
    $('backupBox').value = code;
    try { $('btnMerge').onclick(); } catch (e) { return false; }
    $('backupBox').value = '';
    toastVerse('Your streak, stones, plans and Gems came with you. Add this page to your Home Screen to open DrawNigh from here.', 'Welcome to the new address');
    return true;
  }

  /* ---------- What's new (411) ----------
     No extra pop-up for a new reader: the tally is said on the first screen.
     A reader updating gets this one card, once, with the tally last. The
     detail is always in Settings → About. */
  // Rebuild: the key moved on, so testers who saw b7q2's card see the corrected one.
  // Real readers never had b7q2 (it was never uploaded): they see it once, as before.
  var NEWS_VER = '1.1.10-r2';
  var NEWS = [
    'Five Bibles: KJV and BSB on your phone, and the NLT, NKJV and AMP. Tap the Bible’s name beside the verse to switch; ⇅ compares.',
    'Share a verse: the new button between ♥ and ⚡.',
    'The whole chapter: tap the chapter line under the verse.',
    '90 Days and 180 Days Through the Bible, in Plans.',
    'Repair the Breach: a broken streak can be mended, in Badges.',
    'One tap on ▶ reads aloud and keeps the screen on.',
    'Text size, in Settings.',
    'Reader count: once a day, a single anonymous “+1”, so we can plan for growth. No name, no account, nothing about what you read. Details in Settings → About.'
  ];
  // F1 — in the add-on, until the reader says yes, the last line asks rather than tells.
  var NEWS_ASK = 'Reader count (new): if you agree, once a day a single anonymous “+1” is sent, so we can plan for growth. No name, no account, nothing about what you read. Nothing is sent unless you tap Count me in. You can change it any time in Settings → About.';
  function newsMaybe() {
    if (state.newsSeen === NEWS_VER) return;
    if (!state.declaredAsked) {
      // A new reader: the first screen says it, beside Firefox's own install question.
      state.newsSeen = NEWS_VER;
      if (IS_EXT && state.settings.tallyOk == null) state.settings.tallyNew = true;
      save(); paintTallyAbout(); tallyTick(); return;
    }
    var ul = $('newsList');
    while (ul.firstChild) ul.removeChild(ul.firstChild);
    var ask = IS_EXT && !tallyAllowed();
    NEWS.forEach(function (t, i) {
      var li = document.createElement('li');
      li.textContent = (ask && i === NEWS.length - 1) ? NEWS_ASK : t;
      ul.appendChild(li);
    });
    $('newsCount').style.display = ask ? '' : 'none';
    $('newsOk').textContent = ask ? 'Not now' : 'Amen';
    if ($('vodOverlay').classList.contains('show')) return;   // waits its turn: Amen brings it
    setTimeout(function () { $('newsOverlay').classList.add('show'); }, 600);
  }

  /* ============================================================
     v1.0.4 — the prayer timer
     Its value is not in stopping the reader. It is in giving them
     permission to stop watching the clock. It counts nothing.
     ============================================================ */
  /* v1.0.9 — Decisions 50-53, 74, 91.
     The prayer no longer counts ticks. It knows the MOMENT it ends and reads
     the clock against it, so a sleeping phone cannot freeze it; it is written
     down with the rest of the state, so closing the app cannot kill it; and its
     bell is booked ahead on the audio clock, so it can sound while nobody is
     watching. The screen is held awake for its length and not one moment
     longer. What remains — a phone locked by hand — is stated in Settings
     rather than hidden. */
  var prayPaint = null, audioCtx = null, bookedChime = [], wakeLock = null;
  /* WEB BUILD — the long press. `audioHold` is true for a sitting begun with a
     long press on the listen button; `holdRefused` records that this browser
     would not hold the screen, so the app can say so instead of staying mute. */
  var audioHold = false, holdRefused = false;

  function prayVisible() {
    var on = !!(state.settings && state.settings.pray);
    /* v1.1.0 — the slot holds two things now. Reading aloud must not depend on
       the prayer timer being switched on: they sit together because both belong
       to the verse on screen, not because one needs the other. */
    var listen = !!(state.settings && state.settings.audio) && speechOK();
    /* v1.1.4 (NLT) — FOUND IN TESTING: the slot held only the prayer timer and
       the listen button, so with both switched off it was hidden — and it took
       the new compare button down with it. Compare belongs to the verse, not to
       either of them, so the slot now always stands and each button inside it
       decides for itself. */
    $('praySlot').style.display = '';
    $('btnPray').style.display = on ? '' : 'none';
    if (!on) $('prayLive').style.display = 'none';
    if (!on && E.prayActive(state)) endPray();
  }
  function fmt(s) {
    var m = Math.floor(s / 60), r = s % 60;
    return m + ':' + (r < 10 ? '0' : '') + r;
  }
  // v1.0.5: a paused prayer says so in words. Nothing here is ever ambiguous —
  // the reader should not have to guess whether the clock is still moving.
  function paintPray() {
    var live = E.prayActive(state);
    $('prayLive').style.display = live ? '' : 'none';
    $('btnPray').style.display = live ? 'none' : '';
    if (!live) { $('prayLeft').classList.remove('paused'); return; }
    var paused = E.prayIsPaused(state);
    var el = $('prayLeft');
    el.textContent = paused ? '❙❙ Paused' : fmt(Math.ceil(E.prayLeftMs(state) / 1000));
    el.classList.toggle('paused', paused);
    el.title = paused ? 'Tap to carry on' : 'Tap to pause';
    $('btnPrayStretch').textContent = stretchLabel();
  }
  // Lengths are seconds now, so a breath prayer — the thing this was built for —
  // finally fits inside the timer.
  function praySetting(k, fallback) {
    var v = state.settings && state.settings[k];
    return (typeof v === 'number' && v > 0) ? v : fallback;
  }
  function stretchLabel() {
    var s = praySetting('prayStretchSecs', 300);
    return s < 60 ? '+' + s + 's' : '+' + Math.round(s / 60);
  }

  /* Decision 74 — the screen is held while a prayer RUNS, and given straight
     back when it ends, is cancelled, or is paused. A paused prayer holds
     nothing: nothing is counting down, so nothing needs the screen, and a
     prayer paused overnight must not keep the phone awake till morning.
     A phone that does not offer this, or refuses it, still prays and still
     rings — the fallback is untouched. */
  /* v1.1.0 — two things can want the screen now: a prayer running, and a
     reading aloud with the hold switched on (v18 §4.1). The hold is taken while
     either wants it and given straight back when neither does. */
  /* WEB BUILD, settled 13 Sep 2026 — the long press.

     What changed and why. The old rule read the `audioWake` SETTING, and it
     was on by default, and his screen still went dark: Firefox refused the
     request and said nothing. Two faults, not one — the wrong control, and
     silence when it failed.

     The control is now the press itself. A normal press listens; the phone may
     sleep, which is right for cooking and driving. A LONG press says "keep the
     light on", because he reads along with the voice and a dark screen breaks
     that. One long press covers the whole sitting.

     `audioWaiting` is deliberately included. The reading stops at each chapter
     and waits for a tap (Decision 107) — and the old rule dropped the light at
     exactly that moment, so a man reading along was pushed back into tapping
     his phone awake at every chapter. He is standing right there, about to
     carry on. The light stays.

     `audioHold` is a sitting, not a setting: it lives only as long as the
     reading does, and stopping the reading clears it. */
  function screenWanted() {
    if (E.prayRunning(state)) return true;
    // v1.1.10 (393, item 3) — the away timer holds the screen too, so its
    // chime is heard on time with the phone set down.
    if (state && state.tithe && state.tithe.awayRun && E.titheAwayLeft(state, Date.now()) > 0) return true;
    if (audioOn && audioHold) return true;        // 409 — only while the voice reads
    return false;
  }
  function holdScreen() {
    if (!screenWanted()) { return releaseScreen(); }
    if (wakeLock) return;
    // Decision 3 — say it, rather than leave a man tapping and wondering.
    if (!navigator.wakeLock) { holdRefused = true; paintAudioBar(); return; }
    try {
      navigator.wakeLock.request('screen').then(function (l) {
        // Whatever wanted it may have ended while the request was in the air.
        if (!screenWanted()) { try { l.release(); } catch (e) {} return; }
        wakeLock = l;
        holdRefused = false; paintAudioBar();
        l.addEventListener('release', function () { wakeLock = null; });
      }, function () {
        // Refused. The prayer still runs and the reading still reads.
        holdRefused = true; paintAudioBar();
      });
    } catch (e) { holdRefused = true; paintAudioBar(); }
  }
  function releaseScreen() {
    if (screenWanted()) return;                   // the other one still wants it
    if (!wakeLock) return;
    try { wakeLock.release(); } catch (e) {}
    wakeLock = null;
  }

  // The painter only draws. Every reading it shows comes from the wall clock,
  // so however long the screen was dark the number is the truth.
  function prayLoop() {
    if (prayPaint) { clearInterval(prayPaint); prayPaint = null; }
    if (!E.prayActive(state)) return;
    prayPaint = setInterval(function () {
      if (E.prayExpired(state)) { finishPray(); return; }
      paintPray();
    }, 250);
  }
  function startPray() {
    E.prayStart(state, praySetting('praySecs', 300));
    save();
    bookChime(E.prayLeftMs(state));
    paintPray(); prayLoop(); holdScreen();
    // The clock has begun running. On the door verse that is where the first
    // gap starts, if its owner chose the prayer as the start (Decision 117).
    knockOnRun(shownRef());
  }
  // Tapping the countdown holds it where it is; tapping again carries on from
  // exactly there. A held prayer is held for as long as it needs to be.
  function togglePausePray() {
    if (!E.prayActive(state)) return;
    if (E.prayIsPaused(state)) {
      E.prayResume(state); bookChime(E.prayLeftMs(state)); holdScreen();
      /* v1.1.1 — the clock is running again, so a gap begins here and the
         settle is armed. The knock ends on a RESUME: five unbroken seconds
         from this moment open the word panel (Decision 116). */
      knockOnRun(shownRef());
    } else {
      E.prayPause(state); cancelChime(); releaseScreen();
      /* v1.1.0 — The Secret Place, lock two. The clock pauses every time, on
         every verse, INCLUDING the door verse; the count runs silently
         underneath and nothing marks a tap. A door that behaved differently
         would give itself away with one tap (v0.4 §2.2). */
      knockOnPause();
    }
    save(); paintPray();
  }
  // A stretch ADDS to the time remaining. Nothing restarts, there is no limit,
  // and it works while paused too — someone still praying is not being counted
  // down to anything.
  function stretchPray() {
    if (!E.prayActive(state)) return;
    E.prayStretch(state, praySetting('prayStretchSecs', 300));
    save();
    // A held prayer stays held. Adding time is not a decision to carry on yet.
    if (E.prayRunning(state)) bookChime(E.prayLeftMs(state));
    paintPray();
  }
  // v1.0.5: ✕ ends the prayer at once and in silence — no chime, and nothing to
  // confirm, because nothing is lost. Built for the moment a customer walks up.
  function endPray() {
    tCreditPray(false);   // v1.1.8 — what was prayed, to the tithe
    E.prayCancel(state); save();
    cancelChime(); releaseScreen();
    if (prayPaint) { clearInterval(prayPaint); prayPaint = null; }
    paintPray();
    knockReset();   // no clock, no knock
  }
  // A prayer that ran out — whether or not anyone was looking.
  function finishPray() {
    var wasBooked = bookedChime.length > 0;
    tCreditPray(true);    // v1.1.8
    E.prayCancel(state); save();
    releaseScreen();
    knockReset();   // the clock ran out mid-knock; nothing is carried over
    if (prayPaint) { clearInterval(prayPaint); prayPaint = null; }
    paintPray();
    // Decision 53: if the bell was booked it has already sounded on time. If the
    // page was suspended and never got there, it lands now — the instant the
    // phone is picked up. Recorded, not hidden.
    if (!wasBooked) chime();
    bookedChime = [];
  }
  // Reopening inside the window returns you to the prayer, still running.
  // A prayer that ended while the app was closed resolves quietly on opening.
  function resumePrayOnLoad() {
    if (!E.prayActive(state)) return;
    if (E.prayStale(state)) { endPray(); return; }      // v1.1.10, 394
    if (E.prayExpired(state)) { finishPray(); return; }
    if (E.prayRunning(state)) { bookChime(E.prayLeftMs(state)); holdScreen(); }
    paintPray(); prayLoop();
  }

  // The chime is generated, not a file — no download, no network, and it works
  // with the extension offline. Soft and brief: built for a desk with a customer
  // sitting across it, not for a bedside alarm.
  //
  // Decision 53 — it is BOOKED AHEAD on the audio clock the moment the prayer
  // starts, so it can sound with the screen out rather than waiting for someone
  // to be looking. The media-track method that would guarantee it is refused:
  // it takes audio focus and stops whatever the man is listening to, and §16
  // says no notifications and means it.
  function chimeParts() {
    /* v1.1.0, Ruling 95 — the shared-timer exception closes here.
       Order My Steps has carried one-to-five chimes (Decision 68) and a
       nine-position volume (Decision 67) since v11; DrawNigh kept single/double
       and a slider. One timer again, in both products. */
    var mode = (state.settings && state.settings.prayChime) || 'single';
    var vol = (state.settings && state.settings.prayVol);
    if (vol === undefined) vol = 0.55;
    var COUNT = { off: 0, single: 1, double: 2, three: 3, four: 4, five: 5 };
    var n = COUNT[mode];
    if (n === undefined) n = 1;
    var times = [];
    for (var i = 0; i < n; i++) times.push(i * 0.42);
    return { mode: mode, vol: vol, times: times };
  }
  function audio() {
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    audioCtx = audioCtx || new AC();
    if (audioCtx.state === 'suspended') audioCtx.resume();
    return audioCtx;
  }
  function strike(ctx, at, vol) {
    var o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'sine';
    o.frequency.value = 880;                       // gentle, bell-like
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol * 0.28), at + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, at + 0.9);
    o.connect(g); g.connect(ctx.destination);
    o.start(at); o.stop(at + 1.0);
    return o;
  }
  function bookChime(msFromNow) {
    cancelChime();
    var p = chimeParts();
    if (p.mode === 'off' || p.vol <= 0) return;
    try {
      var ctx = audio(); if (!ctx) return;
      var base = ctx.currentTime + Math.max(0, msFromNow) / 1000;
      p.times.forEach(function (t) { bookedChime.push(strike(ctx, base + t, p.vol)); });
    } catch (e) { /* a silent failure is better than a broken screen */ }
  }
  function cancelChime() {
    bookedChime.forEach(function (o) { try { o.stop(); } catch (e) {} });
    bookedChime = [];
  }
  function chime(force) {
    var p = chimeParts();
    if (p.mode === 'off' && !force) return;
    if (p.vol <= 0 && !force) return;
    try {
      var ctx = audio(); if (!ctx) return;
      var vol = force ? Math.max(p.vol, 0.2) : p.vol;
      p.times.forEach(function (t) { strike(ctx, ctx.currentTime + t, vol); });
    } catch (e) { /* a silent failure is better than a broken screen */ }
  }

  // v1.0.4: the history question is asked ONCE, at setup, and never again —
  // never assumed, never nudged, and never stacked on top of another card.
  // Refusing it is a complete answer.
  function maybeAskDeclare() {
    if (state.declaredAsked) return;
    if ($('vodOverlay').classList.contains('show')) return;   // wait its turn
    state.declaredAsked = true; save();
    setTimeout(function () { $('declareOverlay').classList.add('show'); }, 500);
  }

  /* ============================================================
     v1.0.4 — the ⋮ menu
     A dot means something is waiting. It does NOT clear from merely
     opening the menu — only from answering, or from looking at the
     badge itself. God's word should stay on the reader's mind.
     ============================================================ */
  function openMenu() {
    refreshMenu();
    positionMenuAnchor();
    $('menuSheet').classList.add('show');
  }
  // v1.0.7: on desktop/laptop the panel drops from directly under the ⋮
  // button. header/main are centered in a 720px column at these widths, so
  // the button is not at the window's true right edge — measure it fresh
  // each time, rather than guessing a fixed offset in CSS.
  function positionMenuAnchor() {
    var panel = document.querySelector('#menuSheet .sheet-panel');
    if (window.innerWidth < 700) { panel.style.top = ''; panel.style.right = ''; return; }
    var btn = $('btnDots').getBoundingClientRect();
    panel.style.top = Math.round(btn.bottom + 8) + 'px';
    panel.style.right = Math.round(window.innerWidth - btn.right) + 'px';
  }
  function closeMenu() { $('menuSheet').classList.remove('show'); }
  function refreshMenu() {
    updateCatchChip();
    fillJump(shownRef() || [currentBook, 0, 0]);
    var offer = pendingOffer();
    $('miLadder').style.display = offer ? '' : 'none';
    if (offer) $('miLadderText').textContent = 'A word about ' + planName();
    $('badgeDot').style.display = E.unseenBadges(state).length ? '' : 'none';
    $('titheDot').style.display = tDotWanted() ? '' : 'none';   // v1.1.8
  }
  function planName() {
    var p = state.activePlanId ? E.getPlan(state, state.activePlanId) : null;
    return p ? p.name : 'your plan';
  }
  function updateDots() {
    var waiting = !!pendingOffer() || E.unseenBadges(state).length > 0 || tDotWanted();   // v1.1.8
    $('dotsDot').style.display = waiting ? '' : 'none';
  }

  /* ============================================================
     v1.0.4 — the plan ladder
     It can only ever offer to lighten. It never proposes reading more,
     never counts what was not read, and the word "behind" appears
     nowhere in it.
     ============================================================ */
  var cachedOffer = null;
  function pendingOffer() {
    if (!E.ladderDue(state)) return state.ladder && state.ladder.offer;
    cachedOffer = E.ladderOffer(state);
    if (state.ladder) state.ladder.offer = cachedOffer;
    return cachedOffer;
  }
  function openLadder() {
    var o = pendingOffer();
    if (!o) return;
    closeMenu();
    $('ladderTitle').textContent = planName();
    $('ladderText').textContent = o.text;
    $('ladderNote').textContent = o.half
      ? 'Each day cut in two, order kept. Every verse you have read stays read.'
      : o.voice === 'absent'
      ? 'One verse a day. Nothing is lost, and nothing is owed.'
      : 'This would set the plan to about ' + o.suggested + ' a day. Nothing already read is touched.';
    $('ladderAccept').textContent = o.half ? 'Half pace, please' : o.voice === 'absent' ? 'Yes, one verse' : 'Match my pace';
    $('ladderOverlay').classList.add('show');
  }

  /* ============================================================
     v1.0.4 — badges
     Everything badged is time, never throughput. Discovered rather
     than announced: nothing ever appears over a verse.
     ============================================================ */
  function openBadges() {
    closeMenu();
    bShown = null;
    renderBadgeSheet();
    $('badgeSheet').classList.add('show');
    E.markBadgesSeen(state);      // the dot clears from LOOKING, per the rule
    save();
    updateDots();
  }
  /* v1.1.10, Decisions 400, 401 — the Repair Station. The streak drawn as a
     bridge: planks for the old streak, a broken section for each missed day,
     planks again for the new streak. Tap a broken section for its price. */
  var repairShown = false;
  function renderRepair() {
    var box = $('repairBox'), info = E.repairInfo(state);
    if (!info) { box.style.display = 'none'; return; }
    box.style.display = '';
    var br = $('repairBridge');
    while (br.firstChild) br.removeChild(br.firstChild);
    function planks(n) {
      for (var i = 0; i < Math.min(n, 14); i++) { var p = document.createElement('span'); p.className = 'plank'; br.appendChild(p); }
    }
    planks(info.old);
    info.gaps.forEach(function (g) {
      var gp = document.createElement('span');
      var mended = info.mended.indexOf(g) >= 0;
      gp.className = 'gap' + (mended ? ' mended' : '');
      gp.title = longDate(g) + (mended ? ' — mended' : ' — broken');
      gp.onclick = function () { repairShown = true; renderRepair(); };
      br.appendChild(gp);
    });
    planks(state.streak.days || 0);
    var left = info.gaps.length - info.mended.length;
    $('repairLine').textContent = 'Your ' + info.old + '-day bridge waits. ' + left +
      (left === 1 ? ' broken day stands' : ' broken days stand') + ' between it and today. Tap a broken section.';
    $('repairCard').style.display = repairShown ? '' : 'none';
    if (!repairShown) return;
    var msg;
    if (info.price === null) {
      msg = 'Seven days have passed since you came back, so stones can no longer mend this day.';
    } else if (info.paidToday) {
      msg = 'Today\u2019s stones have already mended a day. Another day can be mended tomorrow, for ' +
        (info.price + 50).toLocaleString() + ' stones.';
    } else {
      msg = 'Mending ' + longDate(info.next) + ' costs ' + info.price.toLocaleString() + ' stones, earned today. ' +
        'Today: ' + info.have.toLocaleString() + ' (away time counts up to 720). ' +
        'The price rises by 50 each day; after the seventh day only a King Repair can mend it.';
    }
    if (info.kingFree) msg += ' You have ' + info.kingFree + ' free King Repair' + (info.kingFree === 1 ? '' : 's') + '.';
    if (!tOn()) msg += ' Stones come with Tithe of the Day, in the \u22ee menu.';
    $('repairPrice').textContent = msg;
    $('repairStones').style.display = info.price === null ? 'none' : '';
    $('repairStones').disabled = !info.canStones;
    $('repairKing').style.display = info.kingFree ? '' : 'none';
  }
  function repairDo(how) {
    var r = E.repairMend(state, how);
    if (!r.ok) { renderRepair(); return; }
    save(); renderBadges();
    if (r.joined) {
      repairShown = false;
      toastVerse('The bridge is whole again: a ' + r.days + '-day streak.', 'Repaired');
    }
    renderBadgeSheet();
  }
  function renderBadgeSheet() {
    renderRepair();
    // v1.0.9, Decision 89 — the count AND the gap, on every card. Not the count
    // alone, and never a progress bar: a bar is the one visual language that
    // exists purely to make an incomplete thing feel unfinished. Hiding a number
    // the app already knows, to protect a man from a thought the inscription has
    // already answered, would be the pretending the house rule forbids.
    var rank = E.rankFor(state), done = E.bibleCompletions(state);
    $('bRank').textContent = rank[1];
    var nextR = E.nextTier(E.RANKS, done);
    $('bRankNote').textContent = done + ' whole Bible' + (done === 1 ? '' : 's') +
      (nextR ? ' — ' + (nextR[0] - done) + ' more to ' + nextR[1] : ' — the last rung');

    var sb = E.streakBadge(state), days = state.streak.days || 0;
    var nextS = E.nextTier(E.STREAK_BADGES, days);
    $('bStreakName').textContent = sb ? '🔥 ' + sb[1] : '🔥 Not lit yet';
    $('bStreakNote').textContent = days + ' day' + (days === 1 ? '' : 's') +
      (nextS ? ' — ' + (nextS[0] - days) + ' more to ' + nextS[1] : ' — nothing burns longer');

    var grid = $('bTiles');
    grid.innerHTML = '';
    for (var b = 0; b < 66; b++) {
      (function (bi) {
        var t = document.createElement('button');
        var comp = E.bookCompletions(state, bi);
        t.className = 'tile' + (comp > 0 ? ' done' : (E.bookTouched(state, bi) ? ' on' : ''));
        t.textContent = E.BOOKS[bi].slice(0, 3);
        t.title = E.BOOKS[bi];
        t.onclick = function () { showBookCard(bi); };
        grid.appendChild(t);
      })(b);
    }
    $('bDetail').style.display = 'none';
    $('bLadder').style.display = 'none';
    renderMilestones();
  }

  /* v1.0.9, Decision 88 + 90 — every tier is visible from the first day,
     beneath the fixed inscription. Hiding the names makes them a reward for
     progress; showing them makes them a description of the road, which is what
     they were written to be. One screen, sections, each heading opening its own
     full ladder — nothing scrolls forever and nothing hides. */
  function openTierLadder(which) {
    var el = $('bLadder');
    while (el.firstChild) el.removeChild(el.firstChild);
    var table, now, unit, title;
    if (which === 'rank') {
      table = E.RANKS; now = E.bibleCompletions(state); unit = 'whole Bibles'; title = 'The ranks';
    } else {
      table = E.STREAK_BADGES; now = state.streak.days || 0; unit = 'days'; title = 'The flame';
    }
    var block = document.createElement('div'); block.className = 'badge-block';
    var h = document.createElement('div'); h.className = 'badge-title'; h.textContent = title;
    block.appendChild(h);
    var note = document.createElement('div'); note.className = 'note';
    note.textContent = 'The whole road, from the first day. ' + now.toLocaleString() + ' ' + unit + ' so far.';
    block.appendChild(note);
    var reachedIdx = -1, i;
    for (i = 0; i < table.length; i++) if (now >= table[i][0]) reachedIdx = i;
    for (i = 0; i < table.length; i++) {
      var r = document.createElement('div');
      r.className = 'ladder-row' + (i < reachedIdx ? ' reached' : (i === reachedIdx ? ' here' : ''));
      var a = document.createElement('span'); a.textContent = table[i][1];
      var c = document.createElement('span'); c.className = 'n';
      c.textContent = (i === reachedIdx ? 'you are here · ' : '') + table[i][0].toLocaleString();
      r.appendChild(a); r.appendChild(c); block.appendChild(r);
    }
    el.appendChild(block);
    el.style.display = '';
    el.scrollIntoView({ block: 'nearest' });
  }

  /* v1.0.9, v16.1 §2.1 — a date says something happened. A rank says where you
     stand. Nothing already earned on the day this landed is backfilled: history
     starts when dates start. */
  /* v1.1.1, Decisions 113 and 115 — THE LAST FIVE, AND THE DATE SAYS BANKED.
     Dickson asked what the list was for, and he was right to: the book card
     already carries The Road and The Well, the streak card carries its tier,
     rank carries its own. The only thing the list held that nothing else did
     was the date — and it grew to a hundred rows saying it.
     So it is the last five, across the whole journey: streak, rank, books and
     wells all come through earnedBadges() and all have always been recorded
     here. Nothing is destroyed — the store still keeps 400.
     And the date is the date BANKED, not the date reached. The app cannot know
     when a book was finished (reading history carries no per-verse dates), and
     the one-time lap repair therefore stamps today on books finished long ago.
     Keeping the date and fixing the label is truer than either keeping it
     falsely or throwing away a real fact. It is also true of every other row:
     a milestone earned in the ordinary way is banked the day it is reached. */
  var MILESTONES_SHOWN = 5;
  // v1.1.2 — a first completion always earns The Road and The Well's first
  // tier together, in the same instant (recordMilestones pushes road:B then
  // well:B:1 in one call, both dated today). One event, not two — collapsed
  // to one row. A later lap that earns a new Well tier (no new Road) still
  // gets its own row, because there is no road entry beside it to collapse
  // with.
  function milestoneNameFirst(book) {
    return '📖🪣 ' + E.BOOKS[book] + ' — walked · A First Draw';
  }
  function renderMilestones() {
    var ms = (state.milestones || []).slice().reverse().slice(0, MILESTONES_SHOWN);
    var wrap = $('bMilestones'), list = $('bMilestoneList');
    while (list.firstChild) list.removeChild(list.firstChild);
    if (!ms.length) { wrap.style.display = 'none'; return; }
    var rows = [];
    for (var i = 0; i < ms.length; i++) {
      var m = ms[i], p = m.id.split(':');
      if (p[0] === 'well' && p[2] === '1' && i + 1 < ms.length) {
        var n = ms[i + 1], q = n.id.split(':');
        if (q[0] === 'road' && q[1] === p[1] && n.date === m.date) {
          rows.push({ name: milestoneNameFirst(+p[1]), date: m.date });
          i++;
          continue;
        }
      }
      rows.push({ name: milestoneName(m.id), date: m.date });
    }
    rows.forEach(function (r) {
      var row = document.createElement('div'); row.className = 'milestone-row';
      var a = document.createElement('b'); a.textContent = r.name;
      var c = document.createElement('span'); c.textContent = 'banked ' + longDate(r.date);
      row.appendChild(a); row.appendChild(c); list.appendChild(row);
    });
    wrap.style.display = '';
  }
  function milestoneName(id) {
    var p = id.split(':');
    if (p[0] === 'streak') { var s = tierName(E.STREAK_BADGES, +p[1]); return s ? '🔥 ' + s : id; }
    if (p[0] === 'rank') { var r = tierName(E.RANKS, +p[1]); return r ? '★ ' + r : id; }
    if (p[0] === 'road') return '📖 ' + E.BOOKS[+p[1]] + ' — walked';
    if (p[0] === 'well') { var w = tierName(E.WELL_TIERS, +p[2]); return '🪣 ' + E.BOOKS[+p[1]] + ' — ' + (w || p[2] + '×'); }
    return id;
  }
  function tierName(table, threshold) {
    for (var i = 0; i < table.length; i++) if (table[i][0] === threshold) return table[i][1];
    return null;
  }
  // One book at a time, because the rank star is LIVE — it shows the rank the
  // reader holds now, not the one they held when the book was finished. Drawing
  // that for all 66 at once would be needless work and an unreadable screen.
  var bShown = null;      // which book card is open, so a redraw can find it
  function showBookCard(b) {
    bShown = b;
    var comp = E.bookCompletions(state, b), well = E.wellTier(state, b);
    var prog = E.bookProgress(state, b), rank = E.rankFor(state);
    var nextW = E.nextTier(E.WELL_TIERS, comp);
    // Built as nodes, not markup, so this screen adds nothing to the linter's
    // list — the release baseline stays exactly where it has always been.
    var el = $('bDetail');
    while (el.firstChild) el.removeChild(el.firstChild);
    var card = document.createElement('div'); card.className = 'detail-card';
    var title = document.createElement('div'); title.className = 'badge-title';
    title.textContent = E.BOOKS[b];
    card.appendChild(title);
    function row(k, v) {
      var r = document.createElement('div'); r.className = 'detail-row';
      var a = document.createElement('span'); a.textContent = k;
      var c = document.createElement('span'); c.textContent = v;
      r.appendChild(a); r.appendChild(c); card.appendChild(r);
    }
    row('The Road', comp > 0 ? 'Walked' : prog.read + ' / ' + prog.size + ' this time round');
    row('The Well', well ? well[1] + ' · ' + comp + '×' : 'not yet drawn');
    if (nextW) row('Next', nextW[1] + ' at ' + nextW[0] + '×');
    row('Rank', '★ ' + rank[1]);
    el.appendChild(card);
    el.style.display = '';
    el.scrollIntoView({ block: 'nearest' });
  }

  // v13: at a book's first verse the button names its destination rather
  // than greying out — visible, one tap, impossible to trigger by accident.
  function updatePrevButton() {
    var btn = $('btnPrev'), here = shownRef();
    if (!here) { btn.disabled = true; btn.textContent = '‹ Prev'; return; }
    if (mode === 'random') {
      btn.textContent = '‹ Prev';
      btn.disabled = randTrail.length < 2 || randPos === 0;
      return;
    }
    var p = stepFrom(here, -1);
    btn.disabled = !p;
    btn.textContent = (p && mode === 'book' && p[0] !== here[0])
      ? '‹ ' + E.refLabel(p[0], p[1], p[2])
      : '‹ Prev';
  }

  // ---------- Serving verses ----------
  function serveNext() {
    // v13 — a review trip retraces forward first. Nothing on a review trip
    // counts: the reader is walking back over ground already covered, and the
    // live position was never moved.
    if (view) {
      var fwd = stepFrom(view.ref, 1);
      if (!fwd || (current && fwd[0] === current.ref[0] && fwd[1] === current.ref[1] && fwd[2] === current.ref[2])) {
        view = null;                              // caught up: normal reading resumes
        showVerse(current.ref, footFor(current));
        if (mode === 'book') fillJump(current.ref);
        return;
      }
      view = { ref: fwd, planId: view.planId };
      showVerse(fwd, footFor(view));
      if (mode === 'book') fillJump(fwd);
      return;
    }
    if (mode === 'random' && randPos >= 0 && randPos < randTrail.length - 1) {
      randPos++;
      current = randTrail[randPos];
      showVerse(current.ref, footFor(current));
      return;
    }
    randPos = -1;
    // Count the verse being left behind FIRST, so plan pointers and book
    // positions have moved before we ask "what comes next?"
    if (current && !current.counted) countCurrent();
    var ref, planId = null, foot = '';
    if (mode === 'plan') {
      var plan = state.activePlanId ? E.getPlan(state, state.activePlanId) : null;
      if (!plan) { switchScreen('plans'); return; }
      var gi = E.planNextIndex(plan);
      if (gi < 0) {
        // v1.0.9 — a Well does not finish. The lap ends, it names the count,
        // and he chooses: draw again, or stop. Nothing rolls over silently,
        // because the returns are the whole point of the Well.
        if (E.isWell(plan)) { askWell(plan); return; }
        refLine(plan.name, null, null);
        $('verseText').innerHTML = '<span class="cap">F</span>inished! Every verse in this plan has been read. 🎉';
        $('verseNote').style.display = 'none';
        $('verseFoot').textContent = 'Start a new plan, or read on in Book or Random mode.';
        $('verseBookFoot').textContent = '';   // v1.0.3: nothing left to measure
        $('verseChapFoot').textContent = '';
        return;
      }
      ref = E.indexToRef(gi);
      planId = plan.id;
      // A Well counts depth, not pace: how far down the rope, and nothing else.
      foot = E.isWell(plan)
        ? '🪣 ' + plan.name + ' — ' + E.planRemaining(plan).toLocaleString() + ' verses to the bottom of this draw'
        : E.isDaysPlan(plan) ? daysFoot(plan)
        : plan.name + ' — ' + E.planRemaining(plan).toLocaleString() + ' verses remain';
    } else if (mode === 'random') {
      ref = E.randomVerse();
    } else {
      var p = E.bookPosition(state, currentBook);
      ref = [currentBook, p[0], p[1]];
    }
    // A verse is counted when the reader moves past it with Next › —
    // a verse merely shown is never counted (same rule as the pop-up cards).
    bibSaid = ''; voiceChoice = false;   // the word about the last verse was about the last verse
    cmpMode = 0;                  // 419 — moving to the next verse puts compare back to normal
    current = { ref: ref, counted: false, planId: planId, at: Date.now() };
    tPaintNext();                     // 345
    if (mode === 'random') {
      randTrail.push(current);
      if (randTrail.length > 500) randTrail.shift();
      randPos = -1;
    }
    showVerse(ref, foot);
    if (mode === 'book') fillJump(ref);
  }

  function footFor(cur) {
    if (cur.planId) {
      var plan = E.getPlan(state, cur.planId);
      if (plan && E.isDaysPlan(plan)) return daysFoot(plan);
      if (plan) return plan.name + ' — ' + E.planRemaining(plan).toLocaleString() + ' verses remain';
    }
    return '';
  }
  // P2, P4 — the reading screen shows only "Day 5", and which part of it.
  function daysFoot(plan) {
    var d = E.daysNow(plan);
    if (!d) return plan.name;
    return plan.name + ' — Day ' + d.day + (d.parts > 1 ? ' \u00b7 ' + d.part + ' of ' + d.parts : '');
  }

  // v8: the jump row (Book · Chapter · Verse) always reflects the verse on stage.
  function fillJump(ref) {
    var b = ref[0], c = ref[1], v = ref[2];
    var bs = $('bookSelect'), cs = $('chapSelect'), vs = $('verseSelect');
    bs.value = String(b);
    if (cs.dataset.book !== String(b)) {
      cs.innerHTML = '';
      E.COUNTS[b][1].forEach(function (_, i) {
        var o = document.createElement('option'); o.value = i; o.textContent = 'Ch ' + (i + 1); cs.appendChild(o);
      });
      cs.dataset.book = String(b);
      vs.dataset.key = '';
    }
    cs.value = String(c);
    var key = b + ':' + c;
    if (vs.dataset.key !== key) {
      vs.innerHTML = '';
      for (var i = 0; i < E.COUNTS[b][1][c]; i++) {
        var o = document.createElement('option'); o.value = i; o.textContent = 'v ' + (i + 1); vs.appendChild(o);
      }
      vs.dataset.key = key;
    }
    vs.value = String(v);
  }

  // v8: jumping shows a verse and moves the book's bookmark there.
  // Jumping itself counts nothing — only reading (Next ›) counts.
  function jumpTo(b, c, v) {
    currentBook = b;
    state.positions[b] = [c, v];
    save();
    current = null;             // the verse being left was never read past — not counted
    serveNext();
  }

  function countCurrent() {
    if (!current || current.counted) return;
    var r = current.ref;
    E.countRead(state, r[0], r[1], r[2], { planInOrder: current.planId });
    current.counted = true;
    tStoneForVerse(current);          // v1.1.8, Decision 337 — one stone a verse
    if (mode === 'book' && current.planId === null) {
      // advance the bookmark only when the verse actually belongs to book mode
      var p = E.bookPosition(state, currentBook);
      if (p[0] === r[1] && p[1] === r[2] && r[0] === currentBook) E.bookAdvance(state, currentBook);
    }
    // v1.0.9 — a tier reached now gets a date. It records that something
    // happened; it is not a standing and it is never counted.
    E.recordMilestones(state);
    save();
  }

  /* v1.0.9, v16.1 §4.4 — the end of a lap. Rolling over silently was rejected:
     a man would pass his own milestone without noticing. Offering another book
     was rejected too — that quietly nudges him out, which contradicts stay. */
  var wellPending = null;
  function askWell(plan) {
    wellPending = plan.id;
    var n = (plan.laps || 0) + 1;
    $('wellTitle').textContent = plan.name + ', ' + ordinal(n) + ' time';
    $('wellText').textContent = 'You have drawn ' + plan.name + ' through, ' + ordinal(n) +
      ' time since this Well was dug. Draw again, or stop here.';
    $('wellOverlay').classList.add('show');
  }
  function ordinal(n) {
    var s = ['th', 'st', 'nd', 'rd'], v = n % 100;
    return n + (s[(v - 20) % 10] || s[v] || s[0]);
  }

  // v13 — Prev is navigation only. It NEVER decrements the daily total,
  // plan progress or the streak, and it never moves the live position.
  function goPrev() {
    if (mode === 'random') {
      if (randTrail.length === 0) return;
      if (randPos === -1) randPos = randTrail.length - 1;
      if (randPos > 0) randPos--;
      current = randTrail[randPos];
      showVerse(current.ref, footFor(current));
      return;
    }
    var here = shownRef();
    if (!here) return;
    var p = stepFrom(here, -1);
    if (!p) return;                       // Genesis 1:1, or the plan's first verse
    if (mode === 'book' && p[0] !== currentBook) {
      currentBook = p[0];                 // crossing books: the pill follows
      var bs = $('bookSelect'); if (bs) bs.value = String(currentBook);
    }
    bibSaid = ''; voiceChoice = false;   // the word about that verse was about that verse
    cmpMode = 0;                  // 419
    view = { ref: p, planId: current ? current.planId : null };
    showVerse(p, footFor(view));
    fillJump(p);
  }

  // ---------- Screens ----------
  function switchScreen(name) {
    document.querySelectorAll('.screen').forEach(function (s) { s.classList.remove('active'); });
    $('screen-' + name).classList.add('active');
    document.querySelectorAll('nav button').forEach(function (b) {
      b.classList.toggle('on', b.dataset.screen === name);
    });
    if (name === 'books') renderBooks();
    if (name === 'plans') renderPlans();
    if (name === 'favs') renderFavs();
    if (name === 'settings') renderSettings();
  }

  // ---------- Books ----------
  function renderBooks() {
    var g = $('booksGrid'); g.innerHTML = '';
    E.BOOKS.forEach(function (name, b) {
      var pos = state.positions[b];
      var el = document.createElement('button');
      el.className = 'book-card' + (pos ? ' started' : '');
      el.innerHTML = '<b>' + name + '</b><span>' +
        (pos ? 'Resume at ' + (pos[0] + 1) + ':' + (pos[1] + 1) : E.COUNTS[b][1].length + ' chapters') + '</span>';
      el.onclick = function () {
        currentBook = b; mode = 'book';
        setPills(); $('bookSelect').value = b;
        switchScreen('read'); serveNext();
      };
      g.appendChild(el);
    });
  }

  // ---------- Plans ----------
  function renderPlans() {
    var list = $('plansList'); list.innerHTML = '';
    if (!state.plans.length) {
      list.innerHTML = '<div class="empty">No plans yet. The ⭐ Thanksgiving &amp; Wisdom starter (Psalms + Proverbs in a month) is one tap away below.</div>';
    }
    state.plans.forEach(function (plan) {
      var read = E.planReadCount(plan);
      var pct = Math.round(100 * read / plan.size);
      var el = document.createElement('div');
      el.className = 'plan-card' + (plan.featured ? ' featured' : '');
      // v1.0.9 — a Well counts depth, not pace. Verses remaining and nothing
      // else: no daily number, no end date, no percentage and no bar. A bar is
      // the one visual language that exists to make an incomplete thing feel
      // unfinished, and a man drawing water is not behind on anything.
      // P4 — every plan shows the date it began, here on the Plans screen only.
      var began = plan.created ? '<div class="note">Begun ' + esc(longDate(plan.created)) + '</div>' : '';
      var dn = E.isDaysPlan(plan) ? E.daysNow(plan) : null;
      var body = E.isDaysPlan(plan)
        ? '<div class="plan-title"><b>📖 ' + esc(plan.name) + '</b></div>' +
          '<div class="plan-meta">' + (dn ? 'Day ' + dn.day + ' of ' + dn.days + ' · ' : 'Finished · ') +
          read.toLocaleString() + ' / ' + plan.size.toLocaleString() + ' verses · ' + pct + '%' +
          (dn ? ' · finishing ' + esc(longDate(E.planEndDate(plan))) : '') + '</div>' +
          '<div class="progress"><span style="width:' + pct + '%"></span></div>' + began +
          '<div class="note"><i>' + esc(plan.credit || 'From Strive: The Bible for Men (Zondervan).') + '</i>' +
          (plan.mergedFrom ? ' Merged with ' + esc(plan.mergedFrom) + '.' : '') + '</div>'
        : E.isWell(plan)
        ? '<div class="plan-title"><b>🪣 ' + esc(plan.name) + '</b><span class="star">the Well</span></div>' +
          '<div class="well-meta">' + E.planRemaining(plan).toLocaleString() + ' verses to the bottom of this draw</div>' +
          '<div class="note">' + (plan.laps
            ? esc(plan.name) + ' drawn ' + plan.laps + (plan.laps === 1 ? ' time' : ' times') + ' since this Well was dug.'
            : 'Finish it and it begins again at the first verse.') + '</div>'
        : '<div class="plan-title"><b>' + esc(plan.name) + '</b>' +
          (plan.featured ? '<span class="star">⭐ featured</span>' : '') + '</div>' +
          '<div class="plan-meta">' + read.toLocaleString() + ' / ' + plan.size.toLocaleString() +
          ' verses · ' + plan.target.toLocaleString() + '/day · ' + pct + '%</div>' +
          '<div class="progress"><span style="width:' + pct + '%"></span></div>' + began;
      el.innerHTML = body + '<div class="plan-actions"></div>';
      var acts = el.querySelector('.plan-actions');

      var readBtn = document.createElement('button');
      readBtn.className = 'small-btn gold';
      readBtn.textContent = state.activePlanId === plan.id ? '▶ Reading' : 'Read this plan';
      readBtn.onclick = function () {
        state.activePlanId = plan.id; save();
        mode = 'plan'; setPills(); switchScreen('read'); serveNext();
      };
      acts.appendChild(readBtn);

      if (plan.scopeType !== 'favorites' && !E.isWell(plan)) {
        var cuBtn = document.createElement('button');
        cuBtn.className = 'small-btn';
        cuBtn.textContent = 'Catch up';
        cuBtn.onclick = function () { openCatchUp(plan.id); };
        acts.appendChild(cuBtn);
      }

      var tog = document.createElement('label');
      tog.className = 'toggle';
      tog.innerHTML = '<input type="checkbox"' + (plan.countEverything ? ' checked' : '') + '> Count everything';
      tog.querySelector('input').onchange = function (e) {
        plan.countEverything = e.target.checked; save();
      };
      acts.appendChild(tog);

      var del = document.createElement('button');
      del.className = 'small-btn danger';
      del.textContent = 'Remove';
      del.onclick = function () {
        if (!confirm('Remove the plan "' + plan.name + '"? Its progress record goes with it.')) return;
        state.plans = state.plans.filter(function (p) { return p.id !== plan.id; });
        if (state.activePlanId === plan.id) state.activePlanId = state.plans.length ? state.plans[0].id : null;
        save(); renderPlans();
      };
      acts.appendChild(del);

      /* v1.0.9 item 2 — self-service plan controls (v15.1 §3.8).
         Both numbers are on screen, because the whole point is seeing one move
         when you change the other. It goes BOTH ways — stretch, tighten, or
         finish sooner — unlike the ladder, which can only ever lighten.
         Nothing here touches a verse already read, the daily total or the
         streak: it changes only what the plan asks of tomorrow.
         A Well has no daily number by design, so it is offered none. */
      // P6 — a 90 can become a 180, every verse read staying read.
      if (E.isDaysPlan(plan) && plan.daysKey === '90' && E.planRemaining(plan) > 0) {
        var half = document.createElement('button');
        half.className = 'small-btn';
        half.textContent = 'Half pace: 180 days';
        half.onclick = function () {
          if (!confirm('Make this the 180-day plan? The same readings, each day cut in two. Every verse you have read stays read.')) return;
          E.daysToHalf(state, plan); save(); renderPlans(); renderBadges();
        };
        acts.appendChild(half);
      }
      if (!E.isWell(plan) && !E.isDaysPlan(plan) && E.planRemaining(plan) > 0) {
        var ed = document.createElement('div');
        ed.className = 'plan-edit';
        function mkRow(labelText, input) {
          var r = document.createElement('div'); r.className = 'row';
          var l = document.createElement('label'); l.textContent = labelText;
          r.appendChild(l); r.appendChild(input); ed.appendChild(r);
        }
        var tIn = document.createElement('input');
        tIn.type = 'number'; tIn.min = '1'; tIn.className = 'pe-target';
        mkRow('Verses a day', tIn);
        var dIn = document.createElement('input');
        dIn.type = 'date'; dIn.className = 'pe-end';
        mkRow('Finish by', dIn);
        var eff = document.createElement('div'); eff.className = 'effect'; ed.appendChild(eff);
        var edActs = document.createElement('div'); edActs.className = 'plan-actions';
        var keepBtn = document.createElement('button');
        keepBtn.className = 'small-btn gold pe-keep'; keepBtn.textContent = 'Keep it';
        var undoBtn = document.createElement('button');
        undoBtn.className = 'small-btn pe-undo'; undoBtn.textContent = 'Put it back';
        edActs.appendChild(keepBtn); edActs.appendChild(undoBtn); ed.appendChild(edActs);
        var was = plan.target, draft = plan.target;
        function paintEffect() {
          var left = E.planRemaining(plan);
          var days = Math.ceil(left / draft);
          var end = E.addDays(E.todayStr(), days - 1);
          tIn.value = draft; dIn.value = end;
          eff.textContent = left.toLocaleString() + ' verses left · ' +
            draft.toLocaleString() + ' a day · ' + days.toLocaleString() +
            (days === 1 ? ' day' : ' days') + ' · finishing ' + longDate(end) +
            (draft === was ? '' : '  (was ' + was.toLocaleString() + ' a day)');
        }
        tIn.oninput = function () {
          var n = parseInt(tIn.value, 10);
          if (!(n >= 1)) return;
          draft = Math.min(n, E.planRemaining(plan)); paintEffect();
        };
        dIn.onchange = function () {
          if (!dIn.value) return;
          var span = E.daysBetween(E.todayStr(), dIn.value) + 1;
          if (!(span >= 1)) span = 1;
          draft = Math.max(1, Math.ceil(E.planRemaining(plan) / span)); paintEffect();
        };
        keepBtn.onclick = function () {
          E.planSetTarget(state, plan, draft); save(); renderPlans();
        };
        undoBtn.onclick = function () { draft = was; paintEffect(); };
        paintEffect();
        el.appendChild(ed);
      }

      list.appendChild(el);
    });
    updateCatchChip(); // v10: activating, locking, or deleting plans changes the chip
  }
  function longDate(d) {
    try {
      return new Date(d + 'T12:00:00').toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' });
    } catch (e) { return d; }
  }

  function pbScopeOpts() {
    var scope = $('pbScope').value;
    var well = scope === 'well';
    // v1.1.10 — 90/180 Days: the days are the book's, so no duration is asked.
    var dp = scope === 'days90' || scope === 'days180';
    $('pbDaysNote').style.display = dp ? '' : 'none';
    $('pbMergeField').style.display = dp ? '' : 'none';
    if (dp) {
      var mg = $('pbMerge');
      while (mg.firstChild) mg.removeChild(mg.firstChild);
      var o0 = document.createElement('option'); o0.value = ''; o0.textContent = 'Fresh — every day starts unread'; mg.appendChild(o0);
      state.plans.forEach(function (pl) {
        if (E.isWell(pl) || E.isDaysPlan(pl)) return;
        var o = document.createElement('option'); o.value = pl.id;
        o.textContent = 'Merge ' + pl.name + ' — its read verses come ticked, and it closes into this one';
        mg.appendChild(o);
      });
      $('pbDays').parentNode.style.display = 'none';
      $('pbCustomField').style.display = 'none'; $('pbDateField').style.display = 'none'; $('pbPerDayField').style.display = 'none';
      $('pbBookField').style.display = 'none'; $('pbGroupField').style.display = 'none';
      $('pbWellNote').style.display = 'none';
      $('pbCalc').style.display = '';
      $('pbCalc').textContent = (scope === 'days90' ? '90 days' : '180 days') + ' through the whole Bible, 31,100 verses. Lock it in?';
      return;
    }
    $('pbBookField').style.display = (scope === 'book' || well) ? 'block' : 'none';
    $('pbGroupField').style.display = scope === 'group' ? 'block' : 'none';
    // v1.0.9 — a Well carries no daily number, so it is offered no duration.
    // The rope has an end; he is not measuring pulls.
    $('pbDays').parentNode.style.display = well ? 'none' : '';
    pbShapeFields();
    $('pbWellNote').style.display = well ? '' : 'none';
    $('pbCalc').style.display = well ? 'none' : '';
    pbCalc();
  }
  /* v1.1.4, Decision 149 — two more ways of saying the same thing. A man with a
     date in mind should not have to count the days to it, and a man who knows
     what he can read in a sitting should not have to work backwards from a
     duration. Each reveals its own box, exactly as Custom… already does, and the
     presets stay untouched. */
  function pbShapeFields() {
    var well = $('pbScope').value === 'well', v = $('pbDays').value;
    $('pbCustomField').style.display = (!well && v === 'custom') ? 'block' : 'none';
    $('pbDateField').style.display = (!well && v === 'date') ? 'block' : 'none';
    $('pbPerDayField').style.display = (!well && v === 'perday') ? 'block' : 'none';
  }
  // Days to a chosen finish date. null when nothing is chosen; zero or less when
  // the date is today or already past, which Decision 149 says plainly rather
  // than turning into a nonsense plan.
  function pbDateDays() {
    var s = $('pbDate').value;
    if (!s) return null;
    var target = new Date(s + 'T00:00:00');
    if (isNaN(target.getTime())) return null;
    var today = new Date(); today.setHours(0, 0, 0, 0);
    return Math.round((target.getTime() - today.getTime()) / 86400000);
  }
  function pbScopeSize() {
    var def = pbScopeDef();
    if (!def) return 0;
    var pv = E.previewPlan(def.type, def.books, state.favorites.length, 1);
    return (pv && pv.size) || 0;
  }
  function pbDaysVal() {
    // Blank until the user decides — no quietly pre-chosen duration.
    var v = $('pbDays').value;
    if (v === '') return null;
    if (v === 'custom') {
      var n = parseInt($('pbCustom').value, 10);
      return n >= 1 ? n : null;
    }
    if (v === 'date') {
      var d = pbDateDays();
      return (d !== null && d >= 1) ? d : null;
    }
    if (v === 'perday') {
      var per = parseInt($('pbPerDay').value, 10);
      if (!(per >= 1)) return null;
      var size = pbScopeSize();
      if (!size) return null;
      return Math.max(1, Math.ceil(size / per));
    }
    return parseInt(v, 10);
  }
  // The date a plan of this many days finishes on, said in full — so the choice
  // is seen before Lock it in, not discovered afterwards.
  function pbFinishOn(days) {
    var d = new Date(); d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() + Math.max(0, days - 1));
    try {
      return d.toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' });
    } catch (e) { return ''; }
  }
  function pbScopeDef() {
    var scope = $('pbScope').value;
    if (scope === '') return null;
    if (scope === 'full') return { type: 'full', books: null, name: 'Full Bible' };
    if (scope === 'nt') return { type: 'nt', books: null, name: 'New Testament' };
    if (scope === 'ot') return { type: 'ot', books: null, name: 'Old Testament' };
    if (scope === 'favorites') return { type: 'favorites', books: null, name: 'My Favorites' };
    if (scope === 'featured') return { type: 'books', books: [18, 19], name: 'Thanksgiving & Wisdom', featured: true };
    if (scope === 'well') {
      if ($('pbBook').value === '') return null;
      var wb = parseInt($('pbBook').value, 10);
      return { type: 'well', books: [wb], name: E.BOOKS[wb] };
    }
    if (scope === 'book') {
      if ($('pbBook').value === '') return null;
      var b = parseInt($('pbBook').value, 10);
      return { type: 'books', books: [b], name: E.BOOKS[b] };
    }
    var books = [];
    document.querySelectorAll('#pbGroup input:checked').forEach(function (i) { books.push(parseInt(i.value, 10)); });
    var nm = books.length ? books.map(function (b) { return E.BOOKS[b]; }).join(', ') : 'Choose books';
    if (nm.length > 42) nm = books.length + ' books';
    return { type: 'books', books: books, name: nm };
  }
  function pbCalc() {
    if ($('pbScope').value === 'well') return;      // v1.0.9: no pace to compute
    if (/^days/.test($('pbScope').value)) return;   // v1.1.10: the days are the book's
    var def = pbScopeDef(), days = pbDaysVal();
    if (def === null) {
      $('pbCalc').textContent = $('pbScope').value === 'book'
        ? 'Choose which book you will read.'
        : 'Choose what you will read to begin.';
      return;
    }
    if (def.type === 'books' && (!def.books || !def.books.length)) {
      $('pbCalc').textContent = 'Choose at least one book to see the daily requirement.';
      return;
    }
    if (def.type === 'favorites' && !state.favorites.length) {
      $('pbCalc').textContent = 'You have no favorites saved yet — tap ♥ on verses you love first.';
      return;
    }
    if (days === null) {
      var pv0 = E.previewPlan(def.type, def.books, state.favorites.length, 1);
      var shape = $('pbDays').value;
      /* v1.1.4, Decision 149's first guard — a finish date of today or earlier
         is said plainly rather than made into a nonsense plan. */
      var dd = (shape === 'date') ? pbDateDays() : null;
      $('pbCalc').textContent =
        (shape === 'date' && dd !== null && dd < 1)
          ? (dd === 0
              ? 'That is today. A plan needs at least one day ahead of it — choose tomorrow or later.'
              : 'That date has already passed. Choose one ahead of today.')
        : (shape === 'date')
          ? def.name + ' has ' + pv0.size.toLocaleString() + ' verses. Choose the day you want to finish on.'
        : (shape === 'perday')
          ? def.name + ' has ' + pv0.size.toLocaleString() + ' verses. Say how many you will read a day.'
        : def.name + ' has ' + pv0.size.toLocaleString() + ' verses. Choose how long you want to take.';
      return;
    }
    var pv = E.previewPlan(def.type, def.books, state.favorites.length, days);
    /* v1.1.4, Decision 149's second guard — the line beneath shows what the
       choice works out to, in both directions, before Lock it in. */
    $('pbCalc').textContent = def.name + ' has ' + pv.size.toLocaleString() +
      ' verses. That is ' + pv.perDay.toLocaleString() + ' a day for ' +
      days.toLocaleString() + ' day' + (days === 1 ? '' : 's') +
      ', finishing ' + pbFinishOn(days) + '. Lock it in?';
  }
  function pbReset() {
    // A truly fresh sheet every time the form opens — nothing carries over.
    $('pbScope').value = '';
    $('pbBook').value = '';
    document.querySelectorAll('#pbGroup input').forEach(function (i) { i.checked = false; });
    $('pbDays').value = '';
    $('pbCustom').value = '';
    $('pbDate').value = '';
    $('pbPerDay').value = '';
    $('pbBookField').style.display = 'none';
    $('pbGroupField').style.display = 'none';
    $('pbCustomField').style.display = 'none';
    $('pbDateField').style.display = 'none';
    $('pbPerDayField').style.display = 'none';
  }
  function lockPlan() {
    // v1.1.10, P5 — Fresh or Merge.
    var sc = $('pbScope').value;
    if (sc === 'days90' || sc === 'days180') {
      var mid = $('pbMerge').value || null;
      var make = function () {
        var np = E.makeDaysPlan(state, sc.slice(4), mid);
        if (mid) state.activePlanId = np.id;
        save();
        $('planBuilder').style.display = 'none';
        renderPlans();
      };
      var old = mid ? E.getPlan(state, mid) : null;
      // F11 / Decision 432 — asked in DrawNigh's own box, same words.
      if (old) {
        roomAsk('Merge plans?', 'Merge "' + old.name + '" into ' + E.DAYS_NAME[sc.slice(4)] + '? Every verse you read in it comes across ticked, and "' + old.name + '" closes into the new plan.', 'Merge', make);
        return;
      }
      make();
      return;
    }
    var def = pbScopeDef();
    if (def === null) return;
    // v1.0.9 — the Well takes no duration, and only one may stand at a time.
    if (def.type === 'well') {
      if (!E.makeWell(state, def.books[0])) {
        $('pbCalc').style.display = '';
        $('pbCalc').textContent = 'You are already digging ' + E.activeWell(state).name +
          '. One Well at a time — digging two books at once is not digging.';
        return;
      }
      save();
      $('planBuilder').style.display = 'none';
      renderPlans();
      return;
    }
    var days = pbDaysVal();
    if (days === null) return;
    if (def.type === 'books' && (!def.books || !def.books.length)) return;
    if (def.type === 'favorites' && !state.favorites.length) return;
    E.makePlan(state, { name: def.name, scopeType: def.type, scopeBooks: def.books, days: days, featured: def.featured });
    save();
    $('planBuilder').style.display = 'none';
    renderPlans();
  }

  // ---------- Catch Up ----------
  function openCatchUp(planId) {
    cuPlanId = planId;
    var plan = E.getPlan(state, planId);
    // v10 nameplate: from the Read screen you haven't just tapped a named
    // card, so the window itself says which plan it will credit.
    $('cuTitle').textContent = 'Catch up — ' + plan.name;
    var sel = $('cuBook'); sel.innerHTML = '';
    var books = [];
    if (plan.scopeType === 'full') books = E.BOOKS.map(function (_, i) { return i; });
    else if (plan.scopeType === 'ot') books = E.BOOKS.slice(0, 39).map(function (_, i) { return i; });
    else if (plan.scopeType === 'nt') books = E.BOOKS.slice(39).map(function (_, i) { return i + 39; });
    else books = plan.scopeBooks.slice().sort(function (a, b) { return a - b; });
    books.forEach(function (b) {
      var o = document.createElement('option'); o.value = b; o.textContent = E.BOOKS[b];
      sel.appendChild(o);
    });
    cuChapters(); cuVerses(); cuUpdate();
    $('cuOverlay').classList.add('show');
  }
  function cuChapters() {
    var b = parseInt($('cuBook').value, 10);
    var sel = $('cuChapter'); sel.innerHTML = '';
    E.COUNTS[b][1].forEach(function (_, c) {
      var o = document.createElement('option'); o.value = c; o.textContent = 'Ch ' + (c + 1);
      sel.appendChild(o);
    });
  }
  // v13.1: the verse dropdown. It lands on the chapter's LAST verse, so the
  // dialog opened and confirmed without touching it behaves exactly as it
  // always has — a whole chapter. Stopping partway is now one tap away.
  function cuVerses() {
    var b = parseInt($('cuBook').value, 10), c = parseInt($('cuChapter').value, 10);
    var sel = $('cuVerse'); sel.innerHTML = '';
    var n = E.COUNTS[b][1][c];
    for (var v = 0; v < n; v++) {
      var o = document.createElement('option'); o.value = v; o.textContent = 'v ' + (v + 1);
      sel.appendChild(o);
    }
    sel.value = String(n - 1);
  }
  function cuUpdate() {
    var plan = E.getPlan(state, cuPlanId);
    var b = parseInt($('cuBook').value, 10), c = parseInt($('cuChapter').value, 10),
        v = parseInt($('cuVerse').value, 10);
    var pv = E.catchUpPreview(plan, b, c, v);
    var where = E.BOOKS[b] + ' ' + (c + 1) + ':' + (v + 1);
    $('cuPreview').textContent = pv.ok
      ? (pv.count === 0
        ? 'Everything up to there is already marked read. Nothing to do.'
        : pv.count.toLocaleString() + ' unread verse' + (pv.count === 1 ? '' : 's') +
          ' will be marked as read, through ' + where + '. Reading continues from the verse after.')
      : 'That verse is outside this plan.';
  }
  function cuConfirm() {
    var b = parseInt($('cuBook').value, 10), c = parseInt($('cuChapter').value, 10),
        v = parseInt($('cuVerse').value, 10);
    var n = E.catchUpApply(state, cuPlanId, b, c, v, $('cuToday').checked);
    save();
    $('cuOverlay').classList.remove('show');
    renderPlans(); renderBadges();
    if (n > 0) toastVerse('Marked ' + n.toLocaleString() + ' verses as read. The plan continues from the next verse.', 'Catch up');
  }

  // ---------- Gems of Light — v1.0.9 (v16.1 §1) ----------
  // ONE list, newest first, every kept verse together, each carrying ⚡ or ♥ or
  // both. Two lists would be tidier on paper and would make a man choose a
  // drawer before he could look — and §1.2 is exactly that sometimes he does
  // not yet know why the verse stopped him.
  var gemFilter = 'all';
  function renderFavs() {
    var list = $('favsList'); list.innerHTML = '';
    /* v1.1.0, finding 2 — ONE list, genuinely. v1.0.9 added every gem, then
       every favourite, then reversed the lot, which could only ever produce two
       stacked blocks: hearts above bolts, whatever their age. The ordering now
       lives in the engine, on the day each mark was made. */
    var rows = E.gemRows(state);
    var shown = rows.filter(function (r) {
      return gemFilter === 'all' || (gemFilter === 'gem' ? r.gem : r.fav);
    });
    if (!shown.length) {
      // A node, not markup: this screen must add nothing to the linter's list,
      // so the release baseline stays exactly where it has always been.
      var empty = document.createElement('div');
      empty.className = 'empty';
      empty.textContent = rows.length
        ? 'Nothing under that mark yet.'
        : 'Nothing kept yet. While reading, tap ⚡ for a verse that stopped you, or ♥ for one you want again.';
      list.appendChild(empty);
      return;
    }
    shown.forEach(function (r) {
      var f = r.ref;
      var row = document.createElement('div');
      row.className = 'fav-row';
      /* Decision 200 — a small NLT marker, and the words that were actually
         kept. A row with no kept words shows the King James text and no
         marker: the app never labels one translation and shows another's. */
      var kept = E.nltWords(state, f[0], f[1], f[2]);
      var keptV = kept ? E.nltWordsVersion(state, f[0], f[1], f[2]) : '';
      var t = kept || verseText(f[0], f[1], f[2]);
      var marks = (r.gem ? '<span class="gem-mark">⚡</span>' : '') + (r.fav ? '<span class="fav-mark">♥</span>' : '');
      row.innerHTML = '<div><div class="ref">' + marks + E.refLabel(f[0], f[1], f[2]) +
        (kept ? '<span class="nlt-mark">' + esc(keptV) + '</span>' : '') + '</div>' +
        '<div class="txt">' + esc(t) + '</div></div><button title="Remove">✕</button>';
      row.querySelector('button').onclick = function (e) {
        e.stopPropagation();
        // Removing takes off whichever marks it carries — both, if it has both.
        if (r.fav) E.toggleFavorite(state, f[0], f[1], f[2]);
        if (r.gem) E.toggleGem(state, f[0], f[1], f[2]);
        E.nltDrop(state, f[0], f[1], f[2]);        // the mark is gone; so are its words
        save(); renderFavs();
      };
      row.onclick = function () {
        // read it in context: Book mode at that verse
        mode = 'book'; currentBook = f[0];
        state.positions[f[0]] = [f[1], f[2]];
        setPills(); $('bookSelect').value = f[0];
        switchScreen('read'); serveNext();
      };
      list.appendChild(row);
    });
  }

  // ---------- Settings ----------
  /* Decision 431 (F14) — the card's two timings, in one place. The old
     "Minutes on a page first" is gone: the first card comes after "First
     card after" (default 5 seconds); after a card is closed, the next waits
     "After closing, next card in". With No wait, every new page shows the
     card after the first wait. */
  function cardAgainMins() {
    var st = state.settings;
    if (typeof st.cardAgainMins === 'number' && st.cardAgainMins >= 0) return st.cardAgainMins;
    return st.siteMins || 20;
  }
  function paintCardTiming() {
    var fc = state.settings.firstCardSecs === undefined ? 5 : state.settings.firstCardSecs;
    var sel = $('setFirstCard'), ag = $('setCardAgain');
    if (!sel || !ag) return;
    [[sel, fc, function (v) { return v + (v === 1 ? ' second' : ' seconds'); }], [ag, cardAgainMins(), function (v) { return v + (v === 1 ? ' minute' : ' minutes'); }]].forEach(function (p) {
      var want = String(p[1]);
      if (![].some.call(p[0].options, function (o) { return o.value === want; })) {
        var o = document.createElement('option'); o.value = want; o.textContent = p[2](p[1]); p[0].appendChild(o);
      }
      p[0].value = want;
    });
    var first = fc === 0 ? 'at once' : 'after ' + fc + (fc === 1 ? ' second' : ' seconds');
    $('setCardNote').textContent = cardAgainMins() === 0
      ? 'Every new page shows the card ' + first + '.'
      : 'A new page shows the card ' + first + ', unless you closed one less than ' + cardAgainMins() + (cardAgainMins() === 1 ? ' minute' : ' minutes') + ' ago.';
  }
  function renderSettings() {
    paintSync();                                   // v1.1.5
    roomStatusLine();                              // v1.1.6 — a take-down falls due, a room waits
    $('setSiteEnabled').checked = state.settings.siteEnabled;
    $('setShowNotes').checked = !!state.settings.showNotes;   // v13
    paintCardTiming();                             // 431
    $('setMomentMins').value = String(state.settings.momentMins);
    // v7: the plan option names the active plan live, so the choice is never a mystery.
    var planOpt = $('setMomentSource').querySelector('option[value="plan"]');
    var active = state.activePlanId ? E.getPlan(state, state.activePlanId) : null;
    planOpt.textContent = active
      ? 'My reading plan (now: ' + active.name + ')'
      : 'My reading plan (none active — Psalms & Proverbs for now)';
    $('setMomentSource').value = state.settings.momentSource || 'plan';
    // v1.0.4: prayer timer + dry-out interval
    var s = state.settings;
    $('setPray').checked = !!s.pray;
    $('setPrayMins').value = String(s.praySecs || 300);
    $('setPrayStretch').value = String(s.prayStretchSecs || 300);
    $('setPrayChime').value = s.prayChime || 'single';
    // v1.1.0
    $('setAudio').checked = !!s.audio;
    $('setAudioStop').checked = s.audioStop === undefined ? true : !!s.audioStop;
    $('setAudioNums').checked = !!s.audioNums;
    $('setAudioWake').checked = s.audioWake === undefined ? true : !!s.audioWake;
    $('setAudioRate').value = String(s.audioRate === undefined ? 1 : s.audioRate);
    $('setPrayVol').value = String(s.prayVol === undefined ? 0.55 : s.prayVol);
    // v1.0.9, Decision 77 — the confession door stands only while a claim does.
    $('confessRow').style.display = state.gapClaim ? '' : 'none';
    $('setDryMins').value = String(s.dryMins === undefined ? 5 : s.dryMins);
    $('setTranslation').value = bibMain();
    $('setRefBible').value = (BIB[s.refBible] ? s.refBible : 'kjv');
    var ticked = bibTicked();
    document.querySelectorAll('#setAllBibles input').forEach(function (i) { i.checked = ticked.indexOf(i.value) >= 0; });
    $('setTextSize').textContent = textSizeLabel();
    // 355 — the words kept with marks are refreshed every 30 days.
    var keptNote = $('nltKeptNote'), n = E.nltKeptCount(state);
    if (keptNote) {
      keptNote.style.display = n ? '' : 'none';
      keptNote.textContent = n + (n === 1 ? ' marked verse keeps' : ' marked verses keep') +
        ' its words from the NLT, NKJV or AMP. API.Bible asks that kept words are refreshed every 30 days, so after that only the reference is kept, and the words come again when you open the verse.';
    }
    renderAboutLinks();
  }
  // v1.0.0 ships with support links hidden.
  // v1.0.2 switches on the suggestion box (design v14.1).
  // v1.0.8 switches on giving. Note the domain is paystack.SHOP, not .com —
  // that is what Paystack issued for this page; do not "correct" it.
  var LINKS = {
    /* v1.1.5 — EMPTY ON PURPOSE. The personal "Support DrawNigh" Paystack page
       was deleted on 12 October 2026: gifts are to go to the Outreach, never to
       him, and giving is paused until the Outreach has its own Paystack. A link
       to a page that no longer exists must not stand in About. Empty hides the
       link and its note together; the Outreach's page goes here when it exists. */
    donate:  '',
    suggest: 'https://forms.gle/pLpcUCw14qr3KBVj9',  // v1.0.2 — live.
    email:   '',
    // v1.1.5 — the privacy page Google's sign-in points to, on the Outreach's domain.
    privacy: 'https://counselofgod.org/privacy.html'
  };
  function renderAboutLinks() {
    var bits = [];
    if (LINKS.donate) bits.push('<a href="' + LINKS.donate + '" target="_blank" rel="noopener noreferrer" style="color:var(--gold-bright)">🤲 Support DrawNigh</a>');
    if (LINKS.email) bits.push('<a href="mailto:' + LINKS.email + '" style="color:var(--gold-bright)">✉ Contact</a>');
    if (LINKS.privacy) bits.push('<a href="' + LINKS.privacy + '" target="_blank" rel="noopener noreferrer" style="color:var(--gold-bright)">Privacy</a>');
    $('aboutLinks').innerHTML = bits.join(' · ');
    // v1.0.8: the "this leaves DrawNigh" note rides with the giving link and
    // disappears with it. No donate link, no note.
    var dn = $('donateNote');
    if (dn) dn.style.display = LINKS.donate ? '' : 'none';
    // v1.0.2: the suggestion box has its own block below Backup & Restore, so it is
    // not repeated inline here. An empty LINKS.suggest keeps that whole block hidden.
    var fb = $('feedbackSetting');
    if (fb) {
      if (LINKS.suggest) {
        $('feedbackLink').href = LINKS.suggest;
        fb.style.display = '';
      } else {
        fb.style.display = 'none';
      }
    }
  }

  // ---------- Verse of the Day / Moment ----------
  function toastVerse(text, title, ref) {
    $('vodTitle').textContent = title || 'Verse of the Day';
    if (ref) {
      var t = verseText(ref[0], ref[1], ref[2]);
      $('vodText').innerHTML = '<span class="cap">' + esc(t.charAt(0)) + '</span>' + esc(t.slice(1));
      $('vodRef').textContent = E.refLabel(ref[0], ref[1], ref[2]);
    } else {
      $('vodText').textContent = text;
      $('vodRef').textContent = '';
    }
    $('vodOverlay').classList.add('show');
  }
  function greetVOD() {
    var shownKey = 'dn-vod-shown';
    var t = E.todayStr();
    try { if (sessionStorage.getItem(shownKey) === t) return; sessionStorage.setItem(shownKey, t); } catch (e) {}
    var ref = E.verseOfTheDay(state); save();
    toastVerse(null, 'Verse of the Day', ref);
  }
  function armMoment() {
    if (momentTimer) clearTimeout(momentTimer);
    var mins = state.settings.momentMins;
    if (!mins) return;
    momentTimer = setTimeout(function () {
      var ref = E.momentVerse(state);
      toastVerse(null, 'Verse of the Moment', ref);
      armMoment();
    }, mins * 60 * 1000);
  }

  // ---------- Wiring ----------
  // v10: the Catch me up chip lives beside the mode pills. It shows only when
  // mode is Plan AND there is an active plan AND that plan is not a Favorites
  // plan (Favorites has no catch-up). It re-decides at every point this
  // knowledge can change: mode switches, plan changes, restore-from-code.
  // v1.0.4: Catch me up moved into the ⋮ menu, so the chip is gone from the
  // reading screen and the item inside the menu is what shows or hides.
  function updateCatchChip() {
    var item = $('miCatchUp');
    if (!item) return;
    var plan = state.activePlanId ? E.getPlan(state, state.activePlanId) : null;
    var show = plan && plan.scopeType !== 'favorites';
    item.style.display = show ? '' : 'none';
    /* WEB BUILD — Quick access follows the same rule as the ⋮ item, governed
       here rather than separately, so the two can never disagree about whether
       there is a plan to catch up on. */
    var quick = $('setCatchUp');   // website only: the add-on page has no Quick access
    if (quick) quick.style.display = show ? '' : 'none';
  }

  function setPills() {
    document.querySelectorAll('.pill').forEach(function (p) {
      p.classList.toggle('on', p.dataset.mode === mode);
    });
    // v1.0.7: the jump row is back on the main screen — show it only in Book mode.
    $('bookPicker').classList.toggle('show', mode === 'book');
    updateCatchChip();
  }

  // ================= v1.1.0 =================

  // ---------- Seasons (v16.1 §3) ----------
  // A general feature, on purpose. A season drawn from The Secret Place would
  // have been a tell: a line on the main screen that could only have come from
  // one place. Any reader can set one, so a season on screen says nothing about
  // whether a room exists.
  function renderSeasonLine() {
    var el = $('seasonLine'), s = E.seasonCurrent(state);
    while (el.firstChild) el.removeChild(el.firstChild);
    if (!s) { el.style.display = 'none'; return; }
    var lbl = document.createElement('span');
    lbl.className = 'season-lbl'; lbl.textContent = 'This season';
    var txt = document.createElement('span'); txt.textContent = s.text;
    el.appendChild(lbl); el.appendChild(txt);
    el.style.display = '';
  }
  function renderRemindLine() {
    var el = $('remindLine');
    while (el.firstChild) el.removeChild(el.firstChild);
    if (!E.reminderDue(state)) { el.style.display = 'none'; return; }
    el.textContent = state.room.reminder.text || '';
    el.style.display = '';
    E.reminderShown(state); save();
  }
  function renderSeasonSheet() {
    var s = E.seasonCurrent(state);
    $('seasonBox').value = s ? s.text : '';
    $('seasonNote').textContent = s
      ? 'Standing since ' + longDate(s.from) + '.'
      : 'Nothing set. A season is optional, and an empty one costs nothing.';
    var wrap = $('seasonPast');
    while (wrap.firstChild) wrap.removeChild(wrap.firstChild);
    var past = ((state.seasons && state.seasons.past) || []).slice().reverse();
    if (!past.length) {
      var none = document.createElement('div');
      none.className = 'note'; none.textContent = 'None yet.';
      wrap.appendChild(none); return;
    }
    past.forEach(function (p) {
      var row = document.createElement('div'); row.className = 'room-entry';
      var when = document.createElement('div'); when.className = 'when';
      when.textContent = longDate(p.from) + ' — ' + (p.to ? longDate(p.to) : 'now');
      var body = document.createElement('div'); body.className = 'body';
      body.textContent = p.text;
      row.appendChild(when); row.appendChild(body); wrap.appendChild(row);
    });
  }
  function openSeasons() {
    renderSeasonSheet();
    $('seasonSheet').classList.add('show');
  }

  // ---------- Reading aloud (v18) ----------
  // The voice already in the phone. Nothing downloaded, nothing sent, offline
  // like everything else. A verse heard is a verse read — so the audio simply
  // drives the ordinary reading path, and the counting is the counting the app
  // has always done.
  var audioOn = false, audioWaiting = false, audioVoices = [], audioLastCh = null;
  function aSet(k, d) {
    var v = state.settings ? state.settings[k] : undefined;
    return v === undefined ? d : v;
  }
  function speechOK() { return typeof speechSynthesis !== 'undefined' && typeof SpeechSynthesisUtterance !== 'undefined'; }
  function loadVoices() {
    if (!speechOK()) return;
    audioVoices = speechSynthesis.getVoices() || [];
    var sel = $('setAudioVoice');
    while (sel.firstChild) sel.removeChild(sel.firstChild);
    var any = document.createElement('option');
    any.value = ''; any.textContent = 'Whatever this device offers';
    sel.appendChild(any);
    audioVoices.forEach(function (v, i) {
      var o = document.createElement('option');
      o.value = String(i); o.textContent = v.name;
      sel.appendChild(o);
    });
    // Where the device offers no choice, nothing is shown — no empty picker,
    // and no apology for something that was never DrawNigh's to give.
    $('voiceRow').style.display = audioVoices.length ? '' : 'none';
    var want = aSet('audioVoice', '');
    if (want !== '') sel.value = want;
  }
  /* The bar remembers what it was last told, so the refusal line can be added
     or removed without the caller having to say the whole sentence again. */
  var barText = '', barWaiting = false;
  function audioBar(text, waiting) {
    barText = text; barWaiting = waiting;
    paintAudioBar();
  }
  function paintAudioBar() {
    var t = barText;
    /* The hold clause is added HERE rather than baked into any one message,
       so it survives every state the bar passes through — reading, and the
       chapter pause especially. Caught in testing: the hold outlived the
       chapter stop correctly, but the bar stopped saying so the moment the
       chapter ended, which is the one place a man most needs to know the
       light is still his. Nothing is said to a man who pressed normally: he
       is not being refused anything.

       Decision 3, settled 13 Sep 2026 — when the browser will not hold the
       screen, say so rather than leave him tapping and wondering. */
    if (audioHold && (audioOn || barWaiting)) {
      t = t + (holdRefused
        ? ' This browser will not hold the screen.'
        : ' Screen held.');
    }
    $('audioState').textContent = t;
    $('btnAudioGo').style.display = barWaiting ? '' : 'none';
    $('audioBar').style.display = (audioOn || barWaiting) ? '' : 'none';
  }
  /* v1.1.1 — one utterance per part, spoken in turn. The gap between two
     utterances IS the pause: "Verse one." … "In the beginning God created…".
     Dickson's own correction — a bare number runs into the sentence behind it
     and is heard as part of it. */
  /* v1.1.5, Decision 224 — read-aloud waited 4–8 seconds on the Oppo before
     a word came. The cause is NOT diagnosed, so three things are done and the
     Oppo is the judge: (1) the voice is woken by the reader's first touch once
     read-aloud is switched on, and again when it is switched on; (2) the next
     verse is handed to the voice while this one is still being spoken, so the
     voice never starts cold between verses; (3) any wait longer than a moment
     is said out loud on the bar — "Getting the voice ready…" — never silence.
     A `token` marks one verse's utterances, so a verse the reader has moved
     away from is quietly dropped rather than read as the device failing. */
  var voiceWarm = false;
  function warmVoice() {
    if (voiceWarm || !speechOK() || !aSet('audio', false)) return;
    voiceWarm = true;
    try {
      speechSynthesis.getVoices();
      var u = new SpeechSynthesisUtterance(' ');
      u.volume = 0; u.rate = 2;
      speechSynthesis.speak(u);
    } catch (e) {}
  }
  /* Decision 387 — if the voice stops, the same verse is tried once more by
     itself. On a second stop, "▶ Continue" shows under the verse, and it
     restarts reading from that verse. The light goes off meanwhile (409). */
  var voiceRetried = false;
  function voiceStopped() {
    if (!audioOn) return;
    if (!voiceRetried) {
      voiceRetried = true;
      voiceDrop();
      try { speechSynthesis.cancel(); } catch (e) {}
      setTimeout(function () { if (audioOn) speakNow(shownRef()); }, 500);
      return;
    }
    voiceDrop();
    try { speechSynthesis.cancel(); } catch (e) {}
    audioOn = false; audioWaiting = true;
    releaseScreen();
    audioBar('The voice stopped.', true);
    $('btnAudioGo').textContent = '\u25b6 Continue';
  }
  var voiceWaitTimer = null;
  function speakParts(parts, onDone, token) {
    var rate = parseFloat(aSet('audioRate', 1)) || 1;
    var vi = aSet('audioVoice', '');
    var last = parts.length - 1;
    token = token || {};
    /* Decision 391 — API.Bible's condition for the NLT: the voice must work ON
       the phone, never send the words to a cloud voice service. A voice the
       browser marks as not local is not used for a licensed Bible; the
       phone's own local voice reads it instead. */
    var licensed = !!(shownTop && BIB[shownTop.id] && BIB[shownTop.id].api);
    var pick = (vi !== '' && audioVoices[vi]) ? audioVoices[vi] : null;
    if (licensed && pick && pick.localService === false) pick = null;
    if (licensed && !pick) {
      var loc = audioVoices.filter(function (vv) { return vv.localService !== false && /^en/i.test(vv.lang || ''); });
      if (loc.length) pick = loc.filter(function (vv) { return vv['default']; })[0] || loc[0];
    }
    /* Decision 385 — the slow start, the general fix: the language is named
       so the engine need not wait to choose one, and a voice left paused by
       the browser is woken before each reading. */
    try { speechSynthesis.resume(); } catch (e) {}
    parts.forEach(function (text, i) {
      var u = new SpeechSynthesisUtterance(text);
      u.rate = rate;
      if (pick) { u.voice = pick; u.lang = pick.lang || 'en'; }
      else u.lang = 'en';
      u.onerror = function (ev) {
        if (token.dead) return;                        // a verse moved away from, not a failure
        var code = ev && ev.error;
        if (code === 'interrupted' || code === 'canceled') return;
        voiceStopped();
      };
      u.onstart = function () {
        token.started = true;
        if (voiceWaitTimer) { clearTimeout(voiceWaitTimer); voiceWaitTimer = null; }
        if (barText === 'Getting the voice ready…') audioBar('Reading aloud…', false);
      };
      if (i === last) u.onend = function () { if (!token.dead) { voiceRetried = false; onDone(); } };
      try { speechSynthesis.speak(u); } catch (e) { stopAudio(''); }
    });
    return token;
  }
  function waitSaid(token) {
    if (voiceWaitTimer) clearTimeout(voiceWaitTimer);
    voiceWaitTimer = setTimeout(function () {
      voiceWaitTimer = null;
      if (audioOn && !token.started && !token.dead) audioBar('Getting the voice ready…', false);
    }, 700);
  }
  function speakNow(ref) {
    if (!speechOK() || !ref) return;
    /* The voice reads what the eye reads. If the NLT for this verse is still
       on its way, the voice waits for it rather than speaking one translation
       while the screen shows another. */
    var top = bibResolve(bibChosen(), ref);
    if (top.st === 'loading') {
      (BIB[top.id].api ? apiGet(top.id, ref[0], ref[1]) : bsbLoad()).then(function () {
        var now = shownRef();
        if (audioOn && now && now[0] === ref[0] && now[1] === ref[1] && now[2] === ref[2]) {
          repaintVerse(); speakNow(ref);
        }
      });
      return;
    }
    // Only a voice that is actually speaking is stopped: on some phones a
    // cancel on an idle voice makes the next verse start cold (Decision 224).
    voiceDrop();
    try { if (speechSynthesis.speaking || speechSynthesis.pending) speechSynthesis.cancel(); } catch (e) {}
    /* Decision 391 — the voice reads only a Bible whose publisher allows it:
       the KJV and BSB (free of copyright) and the NLT (Tyndale's written
       permission through API.Bible). The NKJV and AMP stay on the screen. */
    if (!BIB[top.id].voice) { stopAudio(''); voiceRefused(top.id); return; }
    var t = top.text;
    var parts = [];
    /* FINDING F5 — the chapter is named when the reading crosses into it.
       v18 §3 required this and it was never built: with the chapter stop turned
       off — the walking, cooking, driving case the whole feature exists for —
       there was no marker of any kind that a chapter had changed. The one man
       who cannot look at the screen was the one man with nothing to tell him.
       Never before the first chapter he chose himself, which he already knows. */
    if (audioLastCh && (audioLastCh[0] !== ref[0] || audioLastCh[1] !== ref[1])) {
      parts.push(E.BOOKS[ref[0]] + ', chapter ' + (ref[1] + 1) + '.');
    }
    audioLastCh = [ref[0], ref[1]];
    // D2 — "verse one", then a pause, then the verse. The app already speaks
    // the word for chapters, so a bare number was out of step with its own
    // voice. Off by default: the flow is what the voice adds.
    if (aSet('audioNums', false)) parts.push('Verse ' + (ref[2] + 1) + '.');
    // notes.json is never spoken. The margin notes were separated from
    // Scripture for exactly this reason — a stray word can be skipped on
    // screen and cannot be un-heard.
    parts.push(sayable(t));
    E.audioMark(state, ref);
    var tok = speakParts(parts, function () { if (audioOn) afterSpoken(ref); });
    voiceNow = tok;
    waitSaid(tok);
    queueAhead(ref);
  }
  /* The next verse, handed to the voice early. Only within the chapter when
     the chapter stop is on (a stop must stop), only where the words are
     already here, and never in Random — Random has no "next" to know. */
  var voiceNow = null, voiceNext = null;
  function voiceDrop() {
    if (voiceNext) { voiceNext.tok.dead = true; voiceNext = null; }
    if (voiceNow) { voiceNow.dead = true; voiceNow = null; }
  }
  function speechTextFor(ref) {
    var r = bibResolve(bibChosen(), ref);
    if (r.st === 'loading' || !BIB[r.id].voice) return null;
    return sayable(r.text);
  }
  /* F7 / Decision 427 — the voice says "Lord" for LORD and "God" for GOD; a
     voice given capitals spells them out letter by letter. The screen keeps
     the capitals as printed. */
  function sayable(t) {
    return String(t || '')
      .replace(/\bLORD(['’])S\b/g, 'Lord$1s')
      .replace(/\bGOD(['’])S\b/g, 'God$1s')
      .replace(/\bLORD\b/g, 'Lord')
      .replace(/\bGOD\b/g, 'God');
  }
  /* F12 / Decision 428 — a Bible switched while the voice reads: it carries
     on from the same verse in the new Bible. The NKJV and AMP may not be read
     aloud, so there it stops and the "not permitted" line shows with its
     three buttons. */
  function voiceFollowSwitch() {
    if (!audioOn) return;
    var r = shownRef();
    if (!r) return;
    var top = bibResolve(bibChosen(), r);
    if (!BIB[top.id].voice) { stopAudio(''); voiceRefused(top.id); return; }
    voiceDrop();
    try { speechSynthesis.cancel(); } catch (e) {}
    audioLastCh = [r[0], r[1]];              // same chapter: nothing to announce
    speakNow(r);
  }
  /* Decision 391 — ▶ on the NKJV or AMP: a plain line, with a one-tap switch
     to a Bible that may be read aloud. */
  var voiceChoice = false;
  function voiceRefused(id) {
    bibSaid = 'Read-aloud isn\u2019t permitted for the ' + BIB[id].name + '. Tap to listen in NLT, KJV or BSB.';
    voiceChoice = true;
    paintNltLine(shownTop);
  }
  function queueAhead(ref) {
    if (mode === 'random' || !audioOn) return;
    var nx = null;
    try { nx = stepFrom(ref, 1); } catch (e) { nx = null; }
    if (!nx) return;
    var crossing = (nx[0] !== ref[0] || nx[1] !== ref[1]);
    if (crossing && aSet('audioStop', true)) return;
    var t = speechTextFor(nx);
    if (t == null) return;
    var parts = [];
    if (crossing) parts.push(E.BOOKS[nx[0]] + ', chapter ' + (nx[1] + 1) + '.');
    if (aSet('audioNums', false)) parts.push('Verse ' + (nx[2] + 1) + '.');
    parts.push(t);
    var q = { ref: nx };
    q.tok = speakParts(parts, function () {
      if (audioOn && voiceNow === q.tok) afterSpoken(nx);
    });
    voiceNext = q;
  }
  function afterSpoken(spokenRef) {
    serveNext();                                  // counts it, exactly like reading
    var next = shownRef();
    if (!next) { voiceDrop(); try { speechSynthesis.cancel(); } catch (e) {} stopAudio('That is the end of it.'); return; }
    // The next verse was already handed over and is the one now on screen:
    // the voice carries straight on, and the verse after it is handed over.
    if (voiceNext && voiceNext.ref[0] === next[0] && voiceNext.ref[1] === next[1] && voiceNext.ref[2] === next[2]) {
      var q = voiceNext; voiceNext = null;
      voiceNow = q.tok;
      audioLastCh = [next[0], next[1]];
      E.audioMark(state, next);
      if (!q.tok.started) waitSaid(q.tok);
      queueAhead(next);
      return;
    }
    if (voiceNext) { voiceNext.tok.dead = true; voiceNext = null; try { speechSynthesis.cancel(); } catch (e) {} }
    // Decision 107 — it reads a chapter, then stops and waits. A man cooking
    // can tap. A phone on a table cannot. Decision 108 turns it off in Settings,
    // and Settings says plainly what that means.
    var crossed = (next[0] !== spokenRef[0] || next[1] !== spokenRef[1]);
    if (crossed && aSet('audioStop', true)) {
      audioOn = false; audioWaiting = true;
      releaseScreen();
      audioBar('Chapter ended. ' + E.BOOKS[next[0]] + ' ' + (next[1] + 1) + ' is next.', true);
      return;
    }
    speakNow(next);
  }
  /* `fresh` false means we are carrying on from a chapter stop, so audioLastCh
     is deliberately left holding the OLD chapter and the crossing is announced.
     A fresh start from the verse announces nothing: he chose that chapter. */
  /* `hold` is only passed on a FRESH start, from the press itself. Carrying on
     from a chapter stop leaves it exactly as it was — that is the whole point:
     one long press covers the sitting, chapter stops and all. */
  function startAudio(fresh, hold) {
    if (!speechOK()) return;
    if (fresh !== false) {
      var r0 = shownRef(); audioLastCh = r0 ? [r0[0], r0[1]] : null;
      audioHold = !!hold; holdRefused = false;
    }
    audioHold = true;                     // 360 — one tap plays and holds the light, like prayer
    voiceClaim();                         // 387 — this tab takes the voice; the others let go
    voiceRetried = false;
    listenTouch = Date.now(); listenAsked = 0;
    audioOn = true; audioWaiting = false;
    $('btnAudioGo').textContent = 'Carry on';
    $('btnListen').classList.add('on');
    $('btnListen').classList.toggle('holding', audioHold);
    audioBar('Reading aloud…', false);   // paintAudioBar adds the hold clause
    holdScreen();
    speakNow(shownRef());
    listenTick();
  }
  function stopAudio(msg) {
    voiceDrop();
    if (voiceWaitTimer) { clearTimeout(voiceWaitTimer); voiceWaitTimer = null; }
    audioOn = false; audioWaiting = false; audioLastCh = null;
    // The hold is a sitting, not a setting. Stopping the reading ends it.
    audioHold = false; holdRefused = false;
    try { speechSynthesis.cancel(); } catch (e) {}
    $('btnListen').classList.remove('on');
    $('btnListen').classList.remove('holding');
    $('audioBar').style.display = 'none';
    if (msg) $('verseFoot').textContent = msg;
    releaseScreen();
    E.audioMark(state, null);
    save();
  }
  function audioVisible() {
    var on = !!aSet('audio', false) && speechOK();
    $('btnListen').style.display = on ? '' : 'none';
    if (!on && (audioOn || audioWaiting)) stopAudio('');
    prayVisible();
  }

  // ---------- The square (v17) ----------
  var sqSet = null, sqAt = 0;
  function drawSquare(text) {
    var cv = $('squareCanvas'), ctx = cv.getContext('2d');
    var q = qrcode(0, 'Q');                       // Decision 101: error correction Q
    q.addData(text, 'Alphanumeric');
    q.make();
    /* A full square runs to about 170 modules a side. Drawn into 360px that is
       two pixels a module, which a phone camera struggles with — the format is
       fine and the picture was the problem. Rendered at 4 pixels a module and
       let CSS scale it down, so the square is crisp at whatever size the screen
       gives it. */
    var n = q.getModuleCount(), quiet = 4, px = 4;
    var size = (n + quiet * 2) * px;
    cv.width = size; cv.height = size;
    ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = '#000000';
    for (var r = 0; r < n; r++) {
      for (var c = 0; c < n; c++) {
        if (q.isDark(r, c)) ctx.fillRect((c + quiet) * px, (r + quiet) * px, px, px);
      }
    }
  }
  function paintSquare() {
    if (!sqSet) return;
    drawSquare(sqSet.squares[sqAt]);
    $('squareCount').textContent = sqSet.total === 1
      ? 'One square. Point the other phone at it.'
      : 'Square ' + (sqAt + 1) + ' of ' + sqSet.total + '.';
    $('squarePrev').style.display = sqSet.total > 1 ? '' : 'none';
    $('squareNext').style.display = sqSet.total > 1 ? '' : 'none';
  }
  /* v1.1.4, Decision 155 — the same code, redrawn looser. The code itself is
     held so that changing the row never asks for the word a second time. */
  var sqCode = null, sqMode = 'fewest';
  var SQ_WORDS = {
    fewest: 'Densest squares, fewest scans. This is what DrawNigh has always drawn.',
    balanced: 'A middle setting — a little looser, a few more squares.',
    easiest: 'The loosest squares DrawNigh draws. Most squares to scan, and each one the kindest to a camera that is struggling.'
  };
  function rebuildSquares() {
    if (sqCode === null) return;
    sqSet = E.qrChunks(sqCode, sqMode); sqAt = 0;
    document.querySelectorAll('#squareModes .pill').forEach(function (p) {
      if (p.dataset.sqmode === sqMode) p.classList.add('on'); else p.classList.remove('on');
    });
    $('squareModeNote').textContent = SQ_WORDS[sqMode] +
      ' · ' + sqSet.total + (sqSet.total === 1 ? ' square' : ' squares');
    // Decision 103 — above three squares the app states the count and the
    // file is offered as the easier road. It does not hide the button, grey
    // it out, or decide for him.
    $('squareNote').textContent = sqSet.total > 3
      ? 'This is ' + sqSet.total + ' squares, so ' + sqSet.total + ' scans. Saving the file is the easier road — but if you have no way to move a file, this still works, and you can do all ' + sqSet.total + '.'
      : 'Any phone’s own camera reads this. It does not need DrawNigh to be installed there yet — read it, then paste the code into Restore.';
    paintSquare();
  }
  function openSquare() {
    /* v1.1.5, Decision 227 — 500 kept NLT verses made 65 squares to photograph.
       The square now carries only the MARKS on NLT verses; the words come back
       from Tyndale when the verse is next opened with a connection. The text
       code and the saved file still carry the words, so nothing is lost by
       anyone who uses those. */
    backupCode(function (code) {
      sqCode = code; sqMode = 'fewest';
      $('squareWrap').classList.remove('full');
      rebuildSquares();
      $('squareSheet').classList.add('show');
    }, { marksOnly: true });
  }

  // ---------- Scanning one (Decisions 99 and 102) ----------
  var scanStream = null, scanTimer = null, scanBag = null;
  function scanTell() {
    if (!scanBag) { $('scanCount').textContent = 'Point this phone at the other one.'; return; }
    var miss = E.qrMissing(scanBag);
    $('scanCount').textContent = miss.length
      ? 'Got ' + (scanBag.total - miss.length) + ' of ' + scanBag.total + '. Still needed: ' + miss.join(', ') + '.'
      : 'All ' + scanBag.total + ' captured.';
  }
  function openScan() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return;
    scanBag = null; scanTell();
    $('scanNote').textContent = '';
    $('scanSheet').classList.add('show');
    navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } }).then(function (st) {
      scanStream = st;
      var v = $('scanVideo');
      v.srcObject = st; v.play();
      var cv = document.createElement('canvas');
      scanTimer = setInterval(function () {
        if (!v.videoWidth) return;
        cv.width = v.videoWidth; cv.height = v.videoHeight;
        var g = cv.getContext('2d');
        g.drawImage(v, 0, 0, cv.width, cv.height);
        var img = g.getImageData(0, 0, cv.width, cv.height);
        var found = null;
        try { found = jsQR(img.data, img.width, img.height); } catch (e) { return; }
        if (!found) return;
        var part = E.qrParse(found.data);
        if (!part) { $('scanNote').textContent = 'That square is not a DrawNigh code.'; return; }
        if (scanBag && scanBag.tag !== part.tag) {
          // A square from another code is refused by name, never merged in.
          $('scanNote').textContent = 'That square belongs to a different code. Start again with one set.';
          return;
        }
        scanBag = E.qrCollect(scanBag, part);
        scanTell();
        if (!E.qrMissing(scanBag).length) {
          var code = E.qrAssemble(scanBag);
          closeScan();
          $('backupBox').value = code || '';
          $('backupNote').textContent = code
            ? 'Code read from the square. Choose Merge or Replace.'
            : 'Those squares did not come back as a code.';
        }
      }, 300);
    }, function (err) {
      /* v1.1.5, Decision 225 — said plainly, with the way round it beside it.
         What the browser gave as its reason is shown too, small, because the
         reason Firefox refuses here was not found at BUILD and only a real
         phone can tell us. */
      $('scanNote').textContent = cameraWhy(err) + ' A picture of the square works instead — tap “Load a picture”. Or read the square with the phone’s own camera or Google Lens, and paste the code into the box.';
      $('scanFile').classList.add('gold');
    });
  }
  /* v1.1.6, Decision 260 — the browser's reason stays in brackets, so the
     Oppo can still report it, with plain words before it. */
  var CAMERA_WORDS = {
    NotAllowedError: 'the camera was refused',
    PermissionDeniedError: 'the camera was refused',
    NotFoundError: 'no camera was found',
    DevicesNotFoundError: 'no camera was found',
    NotReadableError: 'the camera is already in use by another app',
    TrackStartError: 'the camera is already in use by another app',
    OverconstrainedError: 'this camera could not do what was asked of it',
    SecurityError: 'this browser does not allow the camera here',
    AbortError: 'the camera stopped before it started'
  };
  function cameraWhy(err) {
    var name = (err && err.name) ? String(err.name) : '';
    if (!name) return 'The camera didn’t open.';
    var plain = CAMERA_WORDS[name] || 'something stopped it';
    return 'The camera didn’t open: ' + plain + ' (' + name + ').';
  }
  // A photo of a square, read the same way the camera reads one.
  function scanPicture() {
    var inp = document.createElement('input');
    inp.type = 'file'; inp.accept = 'image/*';
    inp.onchange = function () {
      var f = inp.files && inp.files[0];
      if (!f) return;
      var url = URL.createObjectURL(f), img = new Image();
      img.onload = function () {
        var cv = document.createElement('canvas');
        var scale = Math.min(1, 1600 / Math.max(img.width, img.height));
        cv.width = Math.round(img.width * scale); cv.height = Math.round(img.height * scale);
        var g = cv.getContext('2d');
        g.drawImage(img, 0, 0, cv.width, cv.height);
        URL.revokeObjectURL(url);
        var data = g.getImageData(0, 0, cv.width, cv.height), found = null;
        try { found = jsQR(data.data, data.width, data.height); } catch (e) {}
        var part = found ? E.qrParse(found.data) : null;
        if (!part) { $('scanNote').textContent = 'No DrawNigh square could be read in that picture. Try a closer, straighter photo.'; return; }
        if (scanBag && scanBag.tag !== part.tag) { $('scanNote').textContent = 'That square belongs to a different code. Start again with one set.'; return; }
        scanBag = E.qrCollect(scanBag, part);
        scanTell();
        $('scanNote').textContent = '';
        if (!E.qrMissing(scanBag).length) {
          var code = E.qrAssemble(scanBag);
          closeScan();
          $('backupBox').value = code || '';
          $('backupNote').textContent = code ? 'Code read from the picture. Choose Merge or Replace.' : 'Those squares did not come back as a code.';
        } else {
          $('scanNote').textContent = 'Got it. Load the next picture.';
        }
      };
      img.onerror = function () { URL.revokeObjectURL(url); $('scanNote').textContent = 'That file could not be opened as a picture.'; };
      img.src = url;
    };
    inp.click();
  }
  function closeScan() {
    if (scanTimer) { clearInterval(scanTimer); scanTimer = null; }
    if (scanStream) { scanStream.getTracks().forEach(function (t) { try { t.stop(); } catch (e) {} }); scanStream = null; }
    $('scanVideo').srcObject = null;
    $('scanSheet').classList.remove('show');
  }
  // Decision 99 — the button exists only if the phone answers. A button that
  // cannot work does not stand on the screen.
  function scanVisible() {
    var ok = !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia) && typeof jsQR === 'function';
    $('btnScan').style.display = ok ? '' : 'none';
  }

  // ---------- The Secret Place (v0.4) ----------
  // The clock pauses every time, on every verse, including the door verse. The
  // count runs silently underneath, and nothing marks a tap. A door that
  // behaved differently would give itself away with one tap.
  var knockRef = null, roomOpen = false, pinFor = null;
  var makeStep = 0, makeDoor = null, makeKnock = null;
  // v1.1.2, Decision 127 — the room the making flow is building. It is not
  // committed to state.room until "I have it" is pressed at the reveal, so
  // the reveal is a confirmation and not a receipt; Back and Cancel before
  // then discard it cleanly.
  var pendingRoom = null;
  // v1.1.2, Decision 126 — null while making a brand-new room; 'door', 'knock'
  // or 'word' while changing one part of the room that already exists. The
  // same overlay and the same step markup serve both, entered at the one step
  // that matters and completed by mutating state.room rather than creating a
  // new one.
  var editMode = null;
  /* v1.1.3, F18 — the new door verse, held while a fresh word is set for it.
     A word taken from the door verse cannot survive that door moving: the
     chip that stands for it is gone, and the box that holds it is masked, so
     the owner has nothing left to type. The door and the word therefore move
     together in one act, or neither moves. Nothing is written to state.room
     until both are in hand. */
  var editDoorPending = null;
  /* v1.1.1 — A GAP IS RUNNING TIME, RESUME TO PAUSE. Finding F9.
     v1.1.0 pushed Date.now() on every pause and took the differences, so every
     gap silently included however long the reader sat paused before pressing
     resume. A gap was hesitation PLUS run-time delivered as one number, with no
     way to see how it split — hesitate half a second longer and the clock must
     run half a second shorter to compensate, which nobody can do. It also made
     the making and the door measure different things, since only the door has a
     resume press inside every gap.
     Now: knockSince is the moment the clock last STARTED RUNNING, and a gap is
     closed by a pause. One measurement, in both places. */
  var KNOCK_STALE = 15;     // seconds; a gap this long is not part of a knock
  /* v1.1.2, Decision 123 — Dickson's own arithmetic. Every gap is 1-9 seconds,
     so at the loosest tolerance (+/-3) anything past 12 has already failed.
     15 sits clear of every legitimate tap while catching abandonment twice as
     fast as the 30 this replaces. */
  var knockRun = [];        // completed gaps, in running seconds
  var knockSince = null;    // ms when the clock last began running, null while paused
  var knockMarked = false;  // the marker pause has been seen (start === 'pause')
  var knockSettleAt = null; // timer id for the settle

  function knockClearSettle() {
    if (knockSettleAt) { clearTimeout(knockSettleAt); knockSettleAt = null; }
  }
  function knockReset() {
    knockClearSettle();
    knockRun = []; knockSince = null; knockMarked = false; knockRef = null;
  }
  function knockSameVerse(ref) {
    return !!(knockRef && ref && knockRef[0] === ref[0] && knockRef[1] === ref[1] && knockRef[2] === ref[2]);
  }
  function knockStartMode() {
    var r = state.room;
    return (r && r.knock && r.knock.start === 'pause') ? 'pause' : 'prayer';
  }
  // The clock has begun running: a prayer started, or a held one carried on.
  function knockOnRun(ref) {
    if (!ref) return;
    if (!knockSameVerse(ref)) { knockReset(); knockRef = ref.slice(); }
    knockSince = Date.now();
    knockArmSettle();
  }
  // The clock has stopped: a gap is closed. Nothing is marked, on any verse.
  function knockOnPause() {
    var ref = shownRef();
    knockClearSettle();
    if (!ref || !knockSameVerse(ref) || knockSince == null) {
      knockReset();
      if (ref) knockRef = ref.slice();
      knockSince = null;
      return;
    }
    var gap = (Date.now() - knockSince) / 1000;
    knockSince = null;
    /* A gap this long is a man doing something else, not knocking. The attempt
       starts again — which is also the only way back for a man who has
       miscounted, and it costs a guesser half a minute for every fresh run at
       it. The shipped code had the same idea at ninety seconds, when gaps were
       wall-clock; gaps are at most nine seconds now, so fifteen is plenty. */
    if (gap > KNOCK_STALE) { knockRun = []; knockMarked = false; return; }
    /* Decision 117 — where the first gap starts counting is the owner's choice,
       and a stranger does not know which he is facing. With 'pause', the first
       pause is only a marker saying NOW and the counting begins on the resume
       after it — which is what lets a man ten minutes into a prayer still go to
       his room without stopping and starting again. */
    if (knockStartMode() === 'pause' && !knockMarked) { knockMarked = true; return; }
    /* NO SLIDING WINDOW. A first cut kept the last few gaps and dropped the
       rest, which quietly turned the knock into a window a persistent tapper
       could sweep through — he would keep tapping until the right sequence
       happened to be the trailing one, which is the free shot Decision 116
       exists to close. Caught by the steady-tapper test, not by reading.
       Once the count runs past the longest knock allowed it can never equal
       any of them again, so the attempt is simply dead until it resets. */
    if (knockRun.length <= E.KNOCK_MAX) knockRun.push(gap);
  }
  /* Decision 116 — THE SETTLE. The knock ends on a RESUME. Five unbroken
     seconds of running clock open the word panel, and the door opens while the
     man is praying. A stranger working through rhythms is pausing constantly,
     so he never leaves it running that long: he passes straight through the
     moment he was right and never learns he was.
     A PARTIAL knock can never match — knockMatches compares the whole sequence
     or nothing — so a five-second silence inside a six- or seven-second gap
     passes harmlessly and the reader carries on. The two rules do not collide. */
  function knockArmSettle() {
    knockClearSettle();
    if (!state.room || state.room.sealed || !state.room.knock) return;
    var armedAt = knockSince, armedRef = knockRef;
    knockSettleAt = setTimeout(function () {
      knockSettleAt = null;
      if (knockSince == null || knockSince !== armedAt) return;   // paused or re-armed since
      if (!E.prayRunning(state)) return;                          // the clock must be running
      if (!knockSameVerse(armedRef)) return;
      var ref = shownRef();
      if (ref && E.roomKnockOk(state, ref, knockRun)) {
        knockReset();
        askPin('room');
      }
    }, E.KNOCK_SETTLE * 1000);
  }
  /* ================= v1.1.5 — THE ROOM LOCKED ON THIS DEVICE =================
     Decisions 234–237 (the shape is explained in engine.js). Here: the letter
     key is held in memory only while the room is open; every change inside is
     sealed before it is written; and leaving the room forgets the key and the
     letters both. Nothing readable is ever written to this device's storage —
     engine.saveState() refuses to, for every part of the app at once. */
  var roomKey = null;        // the letter key: memory only, and only while open
  var roomSnap = null;       // each letter as last sealed, to stamp what changed
  var roomLastSealed = '';   // what was last sealed, so nothing reseals for nothing
  var roomBusy = null, roomAgain = false;
  function randomMark(n) {
    var a = new Uint8Array(n), out = '', abc = 'abcdefghijkmnpqrstuvwxyz23456789';
    try { crypto.getRandomValues(a); } catch (e) { for (var i = 0; i < n; i++) a[i] = Math.floor(Math.random() * 256); }
    for (var j = 0; j < n; j++) out += abc.charAt(a[j] % abc.length);
    return out;
  }
  // This device's own short mark. It never travels: two devices writing a
  // letter each while apart must never hand them the same id.
  function devMark() { if (!state.dev) state.dev = randomMark(4); return state.dev; }
  function entryJson(e) { var c = {}, k; for (k in e) if (k !== 'at') c[k] = e[k]; return JSON.stringify(c); }
  function roomSnapTake(r) {
    roomSnap = {};
    (r.entries || []).forEach(function (e) { roomSnap[e.id] = entryJson(e); });
    roomLastSealed = JSON.stringify([E.roomContents(r), E.roomLocks(r)]);
  }
  function roomTakeContents(r, c) {
    r.entries = c.entries || []; r.cats = c.cats || []; r.seq = c.seq || 0; r.gone = c.gone || {};
  }
  // Every letter changed since the last seal gets the moment of the change; a
  // letter deleted leaves its id behind, so another device cannot hand it back.
  function roomStampChanges(r, now) {
    if (!roomSnap) return;
    var seen = {};
    (r.entries || []).forEach(function (e) {
      seen[e.id] = 1;
      if (roomSnap[e.id] !== entryJson(e)) e.at = now;
    });
    for (var id in roomSnap) if (!seen[id]) { r.gone = r.gone || {}; r.gone[id] = now; }
  }
  function roomPersist() {
    var r = state && state.room;
    if (!roomKey || !r || !E.roomIsLocked(r) || r.entries === undefined) return Promise.resolve();
    if (roomBusy) { roomAgain = true; return roomBusy; }
    var now = Date.now();
    roomStampChanges(r, now);
    var contents = E.roomContents(r), locks = E.roomLocks(r);
    var flat = JSON.stringify([contents, locks]);
    if (flat === roomLastSealed) return Promise.resolve();
    var key = roomKey;
    roomBusy = Promise.all([E.vaultSeal(key, contents), E.vaultSeal(key, locks)]).then(function (b) {
      if (state.room !== r) return;
      r.vault = b[0]; r.lockVault = b[1];
      r.rev = (r.rev || 0) + 1; r.at = now;
      roomLastSealed = flat;
      roomSnap = {};
      (r.entries || []).forEach(function (e) { roomSnap[e.id] = entryJson(e); });
      E.saveState(state);
      syncNote('room');
    }).catch(function () {}).then(function () {
      roomBusy = null;
      if (roomAgain) { roomAgain = false; return roomPersist(); }
    });
    return roomBusy;
  }
  // Leaving the room: the last change is sealed, then the key and the letters
  // are forgotten. Nothing of them stays in memory once the room is shut.
  function roomForget() {
    var r = state && state.room;
    roomKey = null; roomSnap = null; roomLastSealed = '';
    if (r && E.roomIsLocked(r)) { delete r.entries; delete r.cats; delete r.seq; delete r.gone; }
  }
  /* Another device's copy of the room, brought down by sync while the room was
     shut (Decision 238). It can only be read with the letter key, so it waits
     here until the room is next opened, and is combined then. */
  function roomTakeIncoming(r) {
    var jobs = [], changed = false;
    if (r.locksStale && r.lockVault) {
      jobs.push(E.vaultUnseal(roomKey, r.lockVault).then(function (L) {
        ['door', 'knock', 'made', 'badgeChoice', 'badgeChosen', 'reminder', 'wordShape', 'hint', 'showWords']
          .forEach(function (k) { if (L[k] !== undefined) r[k] = L[k]; });
        delete r.locksStale; changed = true;
      }, function () { delete r.locksStale; }));
    }
    if (r.incoming) {
      var info = E.roomBlobRead(r.incoming);
      if (info && info.kind === 'R2' && info.id === r.id) {
        jobs.push(Promise.all([
          E.vaultUnseal(roomKey, info.vault),
          info.lockVault ? E.vaultUnseal(roomKey, info.lockVault) : Promise.resolve(null)
        ]).then(function (both) {
          roomTakeContents(r, E.roomMergeContents(E.roomContents(r), both[0]));
          if (both[1] && (info.at || 0) > (r.at || 0)) {
            var L = both[1];
            ['door', 'knock', 'made', 'badgeChoice', 'badgeChosen', 'reminder', 'wordShape', 'hint', 'showWords']
              .forEach(function (k) { if (L[k] !== undefined) r[k] = L[k]; });
            r.keys = info.keys;
          }
          r.rev = Math.max(r.rev || 0, info.rev || 0);
          delete r.incoming;
          changed = true;               // the combined room is sealed afresh
        }, function () { delete r.incoming; }));
      } else {
        delete r.incoming;
      }
    }
    return Promise.all(jobs).then(function () { return changed; });
  }
  function wordCheck(r, pin) {
    return E.roomIsLocked(r) ? E.vaultOpen(r.keys, pin) : E.unsealRoom(r.pinCheck, pin);
  }
  // A new word, sealing only the letter key again. The letters are untouched,
  // and the spare key from the making goes on working.
  function relockWord(word) {
    var r = state.room;
    if (!r || !E.roomIsLocked(r) || !roomKey) return Promise.reject(new Error('not-open'));
    return E.vaultRewrap(r.keys, roomKey, word, (r.keys && r.keys.m) || 'any').then(function (k) {
      r.keys = k; roomLastSealed = '';
    });
  }
  /* Decision 237 — a room made before v1.1.5 is locked the first time its word
     is given after the update. It seals, shows the spare key once, and only
     then goes on. There is no "later": the word is in hand right now, and the
     lock is built from it. */
  var spareAfter = null;
  function lockLegacyRoom(pin, why, after) {
    var r = state.room;
    E.vaultCreate(pin, 'any').then(function (v) {
      r.keys = v.keys; r.id = r.id || randomMark(10);
      if (r.badgeChosen === undefined) r.badgeChosen = false;
      r.gone = r.gone || {};
      roomKey = v.dek;
      return Promise.all([E.vaultSeal(v.dek, E.roomContents(r)), E.vaultSeal(v.dek, E.roomLocks(r))]).then(function (b) {
        r.vault = b[0]; r.lockVault = b[1]; r.rev = 1; r.at = Date.now(); r.syncedRev = 0;
        delete r.pinCheck;
        roomSnapTake(r);
        E.saveState(state);               // from here the letters leave only sealed
        showSpare(v.spare, why, after);
      });
    }).catch(function () {
      // A browser with no locking at all is the only way here. The room opens
      // as it always has, and nothing is lost.
      roomKey = null;
      if (after) after();
    });
  }
  function showSpare(spare, why, after) {
    spareAfter = after || null;
    $('spareLead').textContent = (why === 'make') ? ''
      : 'Your letters are now locked with your word on this device too, not only in your backup code.';
    $('spareLead').style.display = (why === 'make') ? 'none' : '';
    $('spareWords').textContent = spare.split(' ').join(' · ');
    $('spareOld').style.display = (why === 'make') ? 'none' : '';
    $('spareWrote').checked = false;
    $('spareDone').disabled = true;
    $('spareOverlay').classList.add('show');
  }
  // Came in with the spare key: a new word is set before anything else
  // (Decision 235). The spare goes on working afterwards.
  var spareEntry = false, caseWanted = 'any', pendingSpare = null;
  function afterSpare() { spareEntry = true; openEdit('word'); }

  /* ---------- v1.1.1: the word panel (Decisions 118, 119) ----------
     Decision 119a — A WRONG WORD COSTS A WAIT THAT GROWS: 5s, 15s, a minute,
     then five. The word may be one tapped out of the door verse, and by the
     time this panel is open that verse is on the screen — about twenty-five
     candidates in plain sight. Hiding which shape the owner used does not stop
     a guesser trying them; it only stops him concluding anything when they
     fail. THE WAIT IS WHAT DOES THE WORK, and it turns twenty-five guesses
     from a minute of tapping into hours of holding a phone.
     It is kept in state so that closing the app does not wipe it. It is not
     exported: exportCode names the fields it carries, one by one. */
  var pinWaitTick = null;
  function pinWrongCount() { return (state.roomTry && state.roomTry.n) || 0; }
  function pinWaitLeftMs() {
    var t = state.roomTry && state.roomTry.until;
    return t ? Math.max(0, t - Date.now()) : 0;
  }
  function paintPinWait() {
    var left = pinWaitLeftMs();
    $('pinGo').disabled = left > 0;
    if (left > 0) {
      $('pinNote').textContent = 'Wait ' + Math.ceil(left / 1000) + 's.';
    } else if (pinWaitTick) {
      clearInterval(pinWaitTick); pinWaitTick = null;
      $('pinNote').textContent = '';
    }
  }
  function armPinWait() {
    if (pinWaitTick) { clearInterval(pinWaitTick); pinWaitTick = null; }
    if (pinWaitLeftMs() > 0) pinWaitTick = setInterval(paintPinWait, 250);
    paintPinWait();
  }
  function askPin(why) {
    pinFor = why;
    $('pinBox').value = '';
    resetReveal('pinBox', 'pinShow');
    /* v1.1.4 — the panel says what the word is being asked FOR at the two places
       where that is not obvious. At the door it says nothing, as it always has:
       a panel that explained itself would be telling a stranger what he had
       reached. (The old 'unseal' test never fired — the caller passes
       "unseal:NAME" — and it is gone with Decision 168, which ends the second
       ask at an unsealing altogether.) */
    $('pinNote').textContent =
      why === 'sealed' ? 'Your word opens what you have put away. Sealed categories and sealed letters are both behind it.'
      : why === 'delEntry' ? 'Your word, once more. Deleting is the one act here that cannot be undone.'
      : why === 'forgotKnock' ? 'Give your word or your spare key. Then you set a new knock; nothing inside is changed.'
      : why === 'keepIt' ? 'Give your word or your spare key, and the room stays.'
      : why === 'joinMine' ? 'First, this device\u2019s room: its word, or its spare key.'
      : why === 'joinTheirs' ? 'Now the room in your sync: its word, or its spare key.'
      : '';
    $('pinTitle').textContent = why === 'joinMine' ? 'This device\u2019s room'
      : why === 'joinTheirs' ? 'The room in your sync'
      : why === 'forgotKnock' ? 'Forgot the knock?'
      : 'Your word';
    var r = state.room;
    /* v1.1.6 — these panels are reached from ordinary Settings, without the
       verse or the knock, so they show neither the verse's words nor the hint:
       either would hand a stranger part of the door. */
    var bare = (why === 'forgotKnock' || why === 'keepIt' || why === 'joinMine' || why === 'joinTheirs');
    // The same box and the same chips for everyone who gets chips at all,
    // whatever shape was chosen — Decision 119. Decision 128 adds a second,
    // independent choice: whether the panel shows any word list. A bare box
    // never proves the word was typed, because it might belong to any of the
    // three shapes with chips simply turned off.
    var chips = $('pinWords');
    if (!bare && r && !r.sealed && r.door && r.showWords !== false) {
      fillWordChips(chips, r.door, function (w) { $('pinBox').value = w; });
      chips.style.display = '';
    } else {
      while (chips.firstChild) chips.removeChild(chips.firstChild);
      chips.style.display = 'none';
    }
    /* Decision 118a — the owner's own hint, after two wrong words. Nobody
       reaches this panel without the verse and the knock, and nobody sees the
       hint without also having failed at the word. It unlocks nothing, so §7
       stands: this is not recovery, it is his own cue handed back to him. */
    var hint = !bare && r && !r.sealed && r.hint;
    if (hint && pinWrongCount() >= 2) {
      $('pinHint').textContent = 'Your hint: ' + hint;
      $('pinHint').style.display = '';
    } else {
      $('pinHint').textContent = ''; $('pinHint').style.display = 'none';
    }
    $('pinOverlay').classList.add('show');
    armPinWait();
    setTimeout(function () { try { $('pinBox').focus(); } catch (e) {} }, 60);
  }
  function pinWrong() {
    var n = pinWrongCount() + 1;
    state.roomTry = { n: n, until: Date.now() + E.tryWaitMs(n) };
    save();
    var r = state.room;
    var bare = (pinFor === 'forgotKnock' || pinFor === 'keepIt' || pinFor === 'joinMine' || pinFor === 'joinTheirs');
    if (!bare && r && !r.sealed && r.hint && n >= 2) {
      $('pinHint').textContent = 'Your hint: ' + r.hint;
      $('pinHint').style.display = '';
    }
    $('pinNote').textContent = 'That is not the word.';
    armPinWait();
  }
  function pinRight() {
    if (state.roomTry) { state.roomTry = null; save(); }
    if (pinWaitTick) { clearInterval(pinWaitTick); pinWaitTick = null; }
    $('pinGo').disabled = false;
  }
  function pinEntered(pin) {
    if (pinWaitLeftMs() > 0) return;      // the wait is the lock's own patience
    var r = state.room;
    // v1.1.6 — Decisions 261, 262, 263.
    if (pinFor === 'forgotKnock') { forgotKnockGo(pin); return; }
    if (pinFor === 'keepIt') { keepItGo(pin); return; }
    if (pinFor === 'joinMine') { if (join && r) joinOpenMine(pin); else $('pinOverlay').classList.remove('show'); return; }
    if (pinFor === 'joinTheirs') { if (join) joinOpenTheirs(pin); else $('pinOverlay').classList.remove('show'); return; }
    /* v1.1.4, Decision 161 — F42, second guard. 'open' is the WORD-ALONE door
       offered in Settings after a restore, and it was one-off by design and not
       in the build: the button stayed on screen for the rest of the session and
       still worked, falling through to the pinCheck branch and opening the room
       on the word with no verse and no knock. A word alone can now only ever
       open a room that is still genuinely sealed. Once it is unsealed on this
       device the path refuses, whatever calls it — so if some future screen ever
       reaches for that door by mistake it cannot quietly reopen the hole, and
       nobody would have to notice it had. */
    if (pinFor === 'open') {
      if (!r || !r.sealed) {
        $('pinOverlay').classList.remove('show');
        roomStatusLine();
        return;
      }
      /* v1.1.5 — a room that travelled locked (R2): the word or the spare key
         opens it, and it arrives exactly as it was, already locked. */
      var info = E.roomBlobRead(r.sealed);
      if (info && info.kind === 'R2') {
        $('pinNote').textContent = 'Opening…';
        var fromSync = (r.from === 'sync');
        E.roomFromBlob(info, pin).then(function (got) {
          var room = got.room;
          restoredWords(fromSync);
          room.syncedRev = 0;
          // The copy it was opened from is the one sync last saw (Decision 238).
          room.syncedIv = ivOf(info.vault); room.syncedSpare = spareHalf(info.keys);
          state.room = room; roomKey = got.dek; roomSnapTake(room);
          pinRight(); save();
          $('pinOverlay').classList.remove('show');
          roomStatusLine();
          restoreMustChange = false; restoredSpare = (got.via === 'spare');
          $('restoredKeep').style.display = '';
          $('restoredOverlay').classList.add('show');
        }, function () { $('pinNote').textContent = ''; pinWrong(); });
        return;
      }
      E.unsealRoom(r.sealed, pin).then(function (opened) {
        /* v1.1.5, Decision 237 — a code made before v1.1.5 (R1) opens with the
           word as it always did, and the room is locked on the spot, before
           anything else, with its spare key shown once. */
        if (E.vaultCreate) {
          opened.pinCheck = null;
          state.room = opened; pinRight();
          $('pinOverlay').classList.remove('show');
          lockLegacyRoom(pin, 'restore', function () {
            roomStatusLine();
            restoredWords(false);
            restoreMustChange = false; restoredSpare = false;
            $('restoredKeep').style.display = '';
            $('restoredOverlay').classList.add('show');
          });
          return;
        }
        /* v1.1.4, Decision 159 — F40, the worst of the twelve. unsealRoom hands
           back pinCheck null and nothing ever wrote a new one, so a restored
           room opened once could never be opened again: the door had nothing
           left to test a word against and the panel closed in silence. At this
           instant the app is holding the correct word — it has just decrypted
           the room with it — so it seals a fresh check-scrap and asks nothing.
           The door mends itself quietly; Decision 157's screen is what speaks. */
        E.sealCheck(opened, pin).then(function (blob) {
          opened.pinCheck = blob;
          finishRestore(opened, true);
        }, function () {
          // No crypto at all is the only way here. The room still opens, but the
          // door cannot be mended silently, so the new door is not optional.
          finishRestore(opened, false);
        });
      }, pinWrong);
      return;
    }
    if (pinFor === 'room') {
      /* v1.1.5 — the word now opens the letters themselves, not only the door.
         The spare key is typed into this same box (Decision 235): a separate
         button here would tell a stranger which panel he had reached. */
      if (r && E.roomIsLocked(r)) {
        $('pinNote').textContent = 'Opening…';
        E.vaultOpen(r.keys, pin).then(function (got) {
          return E.vaultUnseal(got.dek, r.vault).then(function (c) {
            roomKey = got.dek; roomTakeContents(r, c);
            roomSnap = null;
            return roomTakeIncoming(r).then(function (changed) { return { via: got.via, changed: changed }; });
          });
        }).then(function (o) {
          var via = o.via;
          roomSnapTake(r);
          if (o.changed) roomLastSealed = '';
          if (roomDownStop(r)) { save(); roomStatusLine(); }   // v1.1.6, Decision 262
          pinRight();
          $('pinOverlay').classList.remove('show');
          openRoom();
          roomPersist();
          if (via === 'spare') afterSpare();
        }, function () { roomKey = null; $('pinNote').textContent = ''; pinWrong(); });
        return;
      }
      if (!r || !r.pinCheck) { $('pinOverlay').classList.remove('show'); return; }
      E.unsealRoom(r.pinCheck, pin).then(function () {
        pinRight();
        if (roomDownStop(r)) roomStatusLine();               // v1.1.6, Decision 262
        $('pinOverlay').classList.remove('show');
        // Decision 237 — locked now, the spare key shown once, then in.
        lockLegacyRoom(pin, 'door', openRoom);
      }, pinWrong);
      return;
    }
    /* v1.1.5, Decision 236 — capitals in the word. Changing the rule rebuilds
       the lock around the word, so the word itself is asked for: the spare key
       can open the room, but it cannot tell the app what the word is. */
    if (pinFor === 'case') {
      if (!r || !E.roomIsLocked(r)) { $('pinOverlay').classList.remove('show'); return; }
      var want = caseWanted;
      E.vaultOpen(r.keys, pin).then(function (got) {
        if (got.via !== 'word') { var e = new Error('spare'); e.spare = true; throw e; }
        return E.vaultRewrap(r.keys, got.dek, pin, want);
      }).then(function (k) {
        r.keys = k; roomLastSealed = '';
        pinRight(); save();
        $('pinOverlay').classList.remove('show');
        renderRoomAdmin();
        $('roomCaseNote').textContent = (want === 'exact')
          ? 'Capitals now count. From now on, type your word exactly as you just did.'
          : 'Capitals no longer count. Faith, faith and FAITH all open the room.';
      }, function (err) {
        if (err && err.spare) { $('pinNote').textContent = 'Type your word itself here, not the spare key.'; return; }
        pinWrong();
      });
      return;
    }
    /* v1.1.4, Decision 171 — the word stands at the door of the Sealed list,
       once, and Decision 168 is what follows from that: lifting a category or a
       letter back out from inside asks nothing further. §10's second word is
       not lost, it has moved one step earlier — and it now covers letters as
       well as categories. Decision 173 keeps a second ask where it matters. */
    if (pinFor === 'sealed' || pinFor === 'delEntry' || (pinFor && pinFor.indexOf('unseal:') === 0)) {
      if (!r || !(r.pinCheck || E.roomIsLocked(r))) { $('pinOverlay').classList.remove('show'); return; }
      var was = pinFor;
      wordCheck(r, pin).then(function () {
        pinRight();
        $('pinOverlay').classList.remove('show');
        if (was === 'sealed') { sealedUnlocked = true; renderRoomAdmin(); return; }
        if (was === 'delEntry') { doDeleteSealedEntry(); return; }
        E.roomSealCat(state.room, was.slice(7), false); save();
        renderRoomList();
      }, pinWrong);
    }
  }
  /* v1.1.4, Decisions 157 + 159 + 161. One moment, not three: the lock is
     repaired, the screen repaints so the stale "A room arrived with a restored
     code…" line and the open-it-once button both go at once, and the man is
     told plainly that the ordinary door is back. */
  var restoreMustChange = false, restoredSpare = false;
  // v1.1.6 — the screen after the first opening says where the room came from.
  function restoredWords(fromSync) {
    $('restoredFrom').textContent = fromSync ? 'in your sync' : 'inside this code';
    $('restoredMend').textContent = fromSync
      ? 'This device now knows where the door is.'
      : 'The door is mended and this device knows where it is again.';
    $('restoredOnly').textContent = fromSync
      ? 'this device will hold a room you cannot reach'
      : 'this code stays your only way in, and if you lose it you lose the room';
  }
  function finishRestore(opened, mended) {
    state.room = opened; pinRight(); save();
    $('pinOverlay').classList.remove('show');
    roomStatusLine();
    restoreMustChange = !mended;
    restoredWords(false);
    $('restoredKeep').style.display = mended ? '' : 'none';
    $('restoredOverlay').classList.add('show');
  }

  /* v1.1.4, Decision 144 — the room's questions are asked by the room. A
     browser confirm() is visibly the browser's: in the extension it is headed
     with the add-on's name, and on the web build it would carry the web
     address instead. The same reasoning that took prompt() out of a man's
     writing in Decision 134. One box, reused, so every question in the room
     looks like the room. */
  var askCb = null;
  function roomAsk(title, text, okLabel, cb) {
    askCb = cb;
    $('askTitle').textContent = title;
    $('askText').textContent = text;
    $('askGo').textContent = okLabel || 'Yes';
    $('askOverlay').classList.add('show');
  }
  function askClose() { $('askOverlay').classList.remove('show'); askCb = null; }
  /* v1.1.4, Decision 151 — one reveal, wired the same way on every word box.
     Dots by default; the tap is the owner's own choice, which is what keeps it
     safe in a public place. */
  function wireReveal(inputId, btnId, alsoId) {
    var box = $(inputId), btn = $(btnId), also = alsoId ? $(alsoId) : null;
    if (!box || !btn) return;
    btn.onclick = function () {
      var showing = box.type === 'text';
      box.type = showing ? 'password' : 'text';
      // Where a word is typed twice, one control covers the pair: a man checking
      // his own word is usually checking whether the two agree.
      if (also) also.type = box.type;
      btn.textContent = showing ? 'Show' : 'Hide';
      try { box.focus(); } catch (e) {}
    };
  }
  function resetReveal(inputId, btnId, alsoId) {
    var box = $(inputId), btn = $(btnId), also = alsoId ? $(alsoId) : null;
    if (box) box.type = 'password';
    if (also) also.type = 'password';
    if (btn) btn.textContent = 'Show';
  }
  // v1.1.4, Decision 171 — the word opens the Sealed list for this visit only.
  // Closing the room closes it again; nothing is remembered across a visit.
  var sealedUnlocked = false;
  function roomShow(which) {
    // v1.1.2 — 'roomFile' no longer exists as its own screen (Decision 132:
    // filing now happens on the writing page itself, plus the fileOverlay).
    ['roomWrite', 'roomList', 'roomThread', 'roomAdmin'].forEach(function (id) {
      $(id).style.display = (id === which) ? '' : 'none';
    });
    /* v1.1.3, Decisions 135 + 143 — one Back, in the head, beside Close. The
       screens used to carry their own, stacked under a Close that looked like
       the way out of the screen rather than the way out of the room.

       v1.1.4, Decision 145 — Back only where there is something behind it. The
       writing page is the room's main panel and the list sits beside it, not
       behind it: each already has its own way across ("Just reading today" and
       "Write something"). So Back belongs to the two screens you reach FROM the
       list, and nowhere else. An arrow that does nothing is worse than none. */
    $('roomHeadBack').style.display = (which === 'roomThread' || which === 'roomAdmin') ? '' : 'none';
  }
  function renderRoomSeason() {
    var el = $('roomSeason'), s = E.seasonCurrent(state);
    while (el.firstChild) el.removeChild(el.firstChild);
    // v1.1.2, F14 — a category a reader names himself and this header could
    // say the same bare word with nothing to tell them apart (Dickson named a
    // category SEASONS and then asked why the room still said "No season
    // set"). This label is fixed chrome a typed category can never carry, so
    // the header always reads as the app's own furniture.
    var label = document.createElement('span'); label.className = 'season-label'; label.textContent = 'This season';
    el.appendChild(label);
    var span = document.createElement('span');
    if (s) { span.className = 'season-value'; span.textContent = s.text; } else { span.className = 'none'; span.textContent = 'No season set.'; }
    el.appendChild(span);
  }
  // §4.6 — badges in the room, in the ⋮ menu, or both. Decided from inside,
  // and obeyed outside.
  function applyBadgeChoice() {
    var where = (state.room && !state.room.sealed && state.room.badgeChoice) || 'menu';
    if (!state.room || state.room.sealed) where = 'menu';
    $('miBadges').style.display = (where === 'room') ? 'none' : '';
    $('roomBadges').style.display = (where === 'room' || where === 'both') ? '' : 'none';
  }
  function openRoom() {
    roomOpen = true;
    // v1.1.4, Decision 171 — every visit asks for the word at the Sealed door.
    sealedUnlocked = false;
    applyBadgeChoice();
    renderRoomSeason();
    $('roomBox').value = '';
    if ($('roomTitle')) $('roomTitle').value = '';   // v1.1.5, Decision 223
    // Write first, file after. Nothing is asked of him at the door — and the
    // page can be walked past, because a man may come only to read.
    $('roomWriteNote').textContent = 'Nothing here is counted, scored or seen. You can also just read what is here.';
    roomShow('roomWrite');
    $('roomSheet').classList.add('show');
  }
  function closeRoom() {
    roomOpen = false; sealedUnlocked = false;
    $('roomSheet').classList.remove('show');
    // v1.1.5 — the last change sealed, then the key and the letters forgotten.
    roomPersist().then(function () { if (!roomOpen) roomForget(); });
  }

  var fileTarget = null;
  /* v1.1.3, Decision 141 — F28. Struggle and Testimony stop being labels a man
     can only see once he has already opened the letter, and become lists he
     can walk into, exactly as a category he named himself.

     The reasoning, recorded because the finding was raised as a question and
     not a fault: the filing prompt offers Struggle, Testimony and "Put it
     under" side by side, as three ways of filing the same letter. If two of
     them only tag it while the third makes a real list, one screen behaves
     three different ways depending on which word is tapped. And a man reading
     his own faithfulness back to himself wants all of it at once — every
     testimony together is the whole point of writing them down.

     The two keys are NUL-prefixed so no category a man could ever type can
     collide with them. */
  var LIST_STRUGGLES = '\u0000struggles', LIST_TESTIMONIES = '\u0000testimonies';
  function isBuiltInList(key) { return key === LIST_STRUGGLES || key === LIST_TESTIMONIES; }
  /* One filter, used by both the list and the thread, so the count on the row
     and the letters behind it can never disagree. A letter marked Struggle
     leaves Dated Letters the same way a named category takes it out — that is
     what "the same as a named category" means. It can stand in more than one
     list at once, which named categories already allow. */
  /* v1.1.4, Decision 167 — a sealed letter leaves completely. Filtered here, at
     the one place both the list and the thread read from, so no screen can ever
     disagree about it. In Dickson's words: "GONE COMPLETELY… BUT WITHIN THE
     LETTERS, NOTHING REMINDS YOU OF ANY SEALED LETTER." No row holding its
     place, no count at the foot of the category, no gap. A middle was put to
     him — the letter gone with a small line reading "2 sealed letters here" —
     and refused: a count is a reminder, and the point of sealing is to stop
     being reminded. The only place it exists is the Sealed list, behind the
     word, in the room's own Settings. */
  function roomEntriesFor(key) {
    var all = ((state.room && state.room.entries) || []).filter(function (e) { return !e.sealed; });
    if (key === LIST_STRUGGLES) return all.filter(function (e) { return !!e.struggle; });
    if (key === LIST_TESTIMONIES) return all.filter(function (e) { return !!e.testimony; });
    if (key) return all.filter(function (e) { return (e.cats || []).indexOf(key) >= 0; });
    return all.filter(function (e) {
      return !(e.cats || []).length && !e.struggle && !e.testimony;
    });
  }
  // Whether a category holds anything a man has sealed by hand. Used only to
  // decide whether an emptied category row would itself be the reminder
  // Decision 167 forbids — never to show a count.
  function catHoldsSealed(key) {
    if (!key || isBuiltInList(key)) return false;
    return ((state.room && state.room.entries) || []).some(function (e) {
      return e.sealed && (e.cats || []).indexOf(key) >= 0;
    });
  }
  function renderRoomList() {
    renderRoomSeason();
    var wrap = $('roomCats');
    while (wrap.firstChild) wrap.removeChild(wrap.firstChild);
    var cats = E.roomCats(state.room);
    /* v1.1.4, Decision 167 — a category emptied by sealing does not stand there
       empty. A row he knows held letters, now saying "Nothing under this yet",
       is exactly the reminder the decision forbids. A category that never held
       anything still shows, as it always has: that is a folder he made, not a
       trace of something put away. It comes back the moment a letter in it is
       lifted out of the seal. */
    var open = cats.filter(function (c) {
      if (c.sealed) return false;
      if (roomEntriesFor(c.name).length) return true;
      return !catHoldsSealed(c.name);
    });
    if (!open.length && !roomEntriesFor('').length &&
        !roomEntriesFor(LIST_STRUGGLES).length && !roomEntriesFor(LIST_TESTIMONIES).length) {
      var none = document.createElement('div');
      none.className = 'note'; none.textContent = 'Nothing written yet.';
      wrap.appendChild(none);
    }
    // Categories, then threads, then the entry. Never testimony first — a man
    // knows what he came to read; he was there when he wrote it.
    open.forEach(function (c) { wrap.appendChild(catRow(c.name, c.name)); });
    // v1.1.2, Decision 136 — "Dated Letters", not "Unfiled". Nothing here is
    // incomplete; it is simply letters shown by date.
    if (roomEntriesFor('').length) wrap.appendChild(catRow('Dated Letters', ''));
    if (roomEntriesFor(LIST_STRUGGLES).length) wrap.appendChild(catRow('Struggles', LIST_STRUGGLES));
    if (roomEntriesFor(LIST_TESTIMONIES).length) wrap.appendChild(catRow('Thanksgiving / Testimonies', LIST_TESTIMONIES));
    roomShow('roomList');
  }
  function catRow(label, key) {
    var row = document.createElement('div'); row.className = 'room-cat';
    var nm = document.createElement('div'); nm.className = 'nm'; nm.textContent = label;
    row.appendChild(nm);
    // Sealed, never deleted. Put away, not thrown away — nothing a man wrote is
    // destroyed by a tap on a bad day (§10). Decision 138: only a category he
    // named himself is sealed whole. Dated Letters cannot be, and v1.1.3 holds
    // Struggles and Testimonies to the same rule — they are the room's own
    // lists, not folders he built.
    if (key && !isBuiltInList(key)) {
      /* v1.1.4, Decisions 174–177 — renaming, raised in v1.1.2 and carried
         undesigned until Decision 160 ruled it in. It is the same folder with a
         new name on it: every letter follows, nothing is left behind, and the
         old name vanishes rather than sitting underneath in small grey text. */
      var ren = document.createElement('button'); ren.className = 'small-btn';
      ren.textContent = 'Rename';
      ren.onclick = function (e) { e.stopPropagation(); openRename(row, key); };
      row.appendChild(ren);
      var seal = document.createElement('button'); seal.className = 'small-btn';
      seal.textContent = 'Seal';
      seal.onclick = function (e) {
        e.stopPropagation();
        // v1.1.4, Decision 144 — the room's own box, not the browser's.
        roomAsk('Seal “' + key + '”?',
          'It goes out of sight, not out of existence. Everything in it stays exactly as you wrote it, and nothing in it can be deleted for three months. You will find it under Sealed, in this room’s Settings.',
          'Seal it',
          function () { E.roomSealCat(state.room, key, true); save(); renderRoomList(); });
      };
      row.appendChild(seal);
    }
    // v1.1.4, Decision 147 — F32. Open holds the last column on every row.
    // Seal is the rare button and takes the inner place; it used to push Open
    // into the middle on sealable rows and leave it at the end everywhere else.
    var go = document.createElement('button'); go.className = 'small-btn'; go.textContent = 'Open';
    go.onclick = function (e) { e.stopPropagation(); openThread(key); };
    row.appendChild(go);
    row.onclick = function () { openThread(key); };
    return row;
  }
  /* v1.1.4, Decisions 174–177 — renaming happens on the row, in the room's own
     look, the same way Decision 134 put editing on the letter. */
  function openRename(row, key) {
    while (row.firstChild) row.removeChild(row.firstChild);
    row.className = 'room-cat renaming';
    // The row's own tap opened the thread. While it is a rename it opens nothing.
    row.onclick = null;
    var lead = document.createElement('div'); lead.className = 'note';
    lead.textContent = 'A new name for this. Every letter filed under it follows, and the old name is not kept anywhere.';
    row.appendChild(lead);
    var box = document.createElement('input');
    box.type = 'text'; box.className = 'edit-title'; box.value = key;
    row.appendChild(box);
    var warn = document.createElement('div'); warn.className = 'note'; row.appendChild(warn);
    var acts = document.createElement('div'); acts.className = 'edit-acts';
    var ok = document.createElement('button'); ok.className = 'small-btn'; ok.textContent = 'Rename it';
    var no = document.createElement('button'); no.className = 'small-btn'; no.textContent = 'Leave it as it was';
    acts.appendChild(ok); acts.appendChild(no); row.appendChild(acts);
    no.onclick = function (e) { e.stopPropagation(); renderRoomList(); };
    ok.onclick = function (e) {
      e.stopPropagation();
      var res = E.roomRenameCat(state.room, key, box.value);
      if (!res.ok) {
        // Decision 177 — said plainly, and a sealed category is counted without
        // being named, opened or revealed.
        warn.textContent =
          res.why === 'empty' ? 'A category needs a name.'
          : res.why === 'same' ? 'That is the name it already has.'
          : res.why === 'sealed' ? 'This is sealed. Lift it out of the seal first, and it can be renamed in the room.'
          : 'You already have a category called “' + res.taken + '”. Capital letters do not make it a different name. Choose another.';
        return;
      }
      save(); renderRoomList();
    };
    box.onkeydown = function (e) { if (e.key === 'Enter') ok.onclick(e); };
    setTimeout(function () { try { box.focus(); box.select(); } catch (err) {} }, 60);
  }
  // v1.1.3 — which list the thread screen is showing, so an edit finished on
  // the page returns to the list it was opened from and not to another.
  var currentThread = '';
  function openThread(cat) {
    currentThread = cat || '';
    var wrap = $('roomEntries');
    while (wrap.firstChild) wrap.removeChild(wrap.firstChild);
    var list = roomEntriesFor(cat).slice().reverse();   // newest first
    list.forEach(function (e) { wrap.appendChild(entryRow(e)); });
    if (!list.length) {
      var none = document.createElement('div'); none.className = 'note';
      none.textContent = 'Nothing under this yet.'; wrap.appendChild(none);
    }
    roomShow('roomThread');
  }
  /* v1.1.2, Decision 132 item 3 — "one of his own named categories offered
     right there". A box he has to retype from memory is not an offer, and a
     typo in it makes a second category rather than finding the first. Built
     as nodes, never markup. */
  function fillCatList() {
    var dl = document.getElementById('catList');
    if (!dl) return;
    while (dl.firstChild) dl.removeChild(dl.firstChild);
    if (!state.room || state.room.sealed) return;
    E.roomCats(state.room).forEach(function (c) {
      var o = document.createElement('option'); o.value = c.name; dl.appendChild(o);
    });
  }
  /* v1.1.3, Decision 140 — the full list, on a button beside the box.
     Type-ahead is only an offer to a man who remembers how the name begins.
     Sealed categories are left out: they were put away on purpose, and
     offering one back here would be the room deciding he had changed his
     mind. */
  function toggleCatPicker(pickerId, inputId) {
    var wrap = $(pickerId), input = $(inputId);
    if (!wrap || !input) return;
    if (wrap.style.display !== 'none') { wrap.style.display = 'none'; return; }
    while (wrap.firstChild) wrap.removeChild(wrap.firstChild);
    var cats = (state.room && !state.room.sealed)
      ? E.roomCats(state.room).filter(function (c) { return !c.sealed; })
      : [];
    if (!cats.length) {
      var none = document.createElement('div'); none.className = 'none';
      none.textContent = 'No categories yet. Type a name and this becomes the first.';
      wrap.appendChild(none);
    }
    cats.forEach(function (c) {
      var b = document.createElement('button');
      b.type = 'button'; b.textContent = c.name;
      b.onclick = function () { input.value = c.name; wrap.style.display = 'none'; };
      wrap.appendChild(b);
    });
    wrap.style.display = '';
  }
  // v1.1.2, Decision 132 — top-level (not nested in wire()) because
  // entryRow's own "Filed as..." button needs to call this too.
  /* v1.1.4, Decision 146 — in 'auto' mode the thing being filed is a DRAFT that
     has not been written yet, so Back returns to the writing and nothing is
     saved. In 'manual' mode the letter really does exist (it was reached from
     its own "Filed as…" button), so Back must simply close and change nothing. */
  var fileDraft = null;
  function openFileOverlay(entry, mode) {
    fileTarget = (mode === 'auto') ? null : entry;
    fillCatList();
    $('foStruggle').checked = !!entry.struggle;
    $('foTestimony').checked = !!entry.testimony;
    $('foCat').value = (entry.cats && entry.cats[0]) || '';
    $('foCatPicker').style.display = 'none';   // v1.1.3 — opens closed, every time
    /* v1.1.6, Decisions 253 + 254 — Keep this always opens this box, and it is
       always asked: "Don't ask me this again" is gone, because this box is now
       the only place a letter is filed. */
    $('foTitle').textContent = 'Where do you want to file it?';
    $('foNote').textContent = mode === 'auto'
      ? 'If you choose nothing, it is kept as a letter to God.'
      : 'If you choose nothing, it is kept as a letter to God. It can always be changed again later.';
    $('foBack').textContent = mode === 'auto' ? '‹ Back to the writing' : '‹ Back';
    $('fileOverlay').classList.add('show');
  }
  function entryRow(e, sealedView) {
    var row = document.createElement('div'); row.className = 'room-entry';
    /* v1.1.3, Decision 133 — F21/F22. The heading is whatever names the letter.
       A title, when there is one, stands centred with its date small beneath
       it; with no title the date itself takes that place, rather than sitting
       above the writing as a caption a man's eye slides straight past. §4.5
       is kept either way — the date is always there, and always his. */
    var head = document.createElement('div'); head.className = 'head';
    head.textContent = e.title ? e.title : longDate(e.date);
    row.appendChild(head);
    if (e.title) {
      var sub = document.createElement('div'); sub.className = 'sub';
      sub.textContent = longDate(e.date);
      row.appendChild(sub);
    }
    var body = document.createElement('div'); body.className = 'body'; body.textContent = e.body;
    row.appendChild(body);
    var marks = [];
    if (e.letter) marks.push('Letter');
    if (e.struggle) marks.push(e.endAt ? 'Struggle — ended ' + longDate(e.endAt) : 'Struggle — open');
    if (e.testimony) marks.push('Thanksgiving / Testimony');
    if (e.other) marks.push('Other');
    if (marks.length) {
      var m = document.createElement('div'); m.className = 'marks'; m.textContent = marks.join(' · ');
      row.appendChild(m);
    }
    if (e.endNote) {
      var en = document.createElement('div'); en.className = 'body';
      en.textContent = '— ' + e.endNote; row.appendChild(en);
    }
    /* v1.1.3, Decision 134 — an edit is not a silent overwrite. What he wrote
       on the day stands as the letter; that it was touched later is said
       quietly underneath, with the moment it happened. */
    if (e.editedAt) {
      var edm = document.createElement('div'); edm.className = 'edited';
      edm.textContent = 'edited ' + stampWhen(e.editedAt);
      row.appendChild(edm);
    }
    // A struggle is ended with a note, and the note is the testimony. Both stay
    // editable: a struggle changes shape over months, and an answer often looks
    // like one thing in September and something larger the following year.
    /* v1.1.4, Decision 170 — inside the Sealed list a letter is READ, not
       changed. Put away means put away, and the writing should not change while
       the three months are counting on it. So the sealed view carries none of
       the three ordinary actions; renderSealedLetters gives it its own. */
    if (sealedView) return row;
    if (e.struggle && !e.endAt) {
      var end = document.createElement('button'); end.className = 'small-btn';
      end.textContent = 'It ended'; row.appendChild(end);
      /* v1.1.3, Decision 134 — ending a struggle is writing, so it happens on
         the page in the room's own hand, not in a box the browser drew. The
         old prompt() lost every line break the moment it opened. */
      end.onclick = function (ev) {
        ev.stopPropagation();
        openEntryEditor(row, e, 'end');
      };
    }
    /* v1.1.4, Decision 166 — three actions in one row, in the same place on
       every letter: Edit, Filed as…, and Seal. Nothing hidden behind a dot menu
       and nothing moving about. Seal stays confirm-only with no word asked,
       unchanged from Decision 138's session-two confirmation — the word's job is
       guarding what has already been put away, not putting it away. */
    var acts = document.createElement('div'); acts.className = 'entry-acts';
    row.appendChild(acts);
    var ed = document.createElement('button'); ed.className = 'small-btn'; ed.textContent = 'Edit';
    acts.appendChild(ed);
    ed.onclick = function (ev) {
      ev.stopPropagation();
      openEntryEditor(row, e, 'edit');
    };
    // v1.1.2, Decision 132 item 5 — filing can always be changed afterward.
    var rf = document.createElement('button'); rf.className = 'small-btn'; rf.textContent = 'Filed as…';
    acts.appendChild(rf);
    rf.onclick = function (ev) { ev.stopPropagation(); openFileOverlay(e, 'manual'); };
    var sl = document.createElement('button'); sl.className = 'small-btn'; sl.textContent = 'Seal';
    acts.appendChild(sl);
    sl.onclick = function (ev) {
      ev.stopPropagation();
      roomAsk('Seal this letter?',
        'It leaves this list completely — nothing here will show that it was ever filed under it. You will find it under Sealed, in this room’s Settings, behind your word. Nothing in it can be deleted for three months.',
        'Seal it',
        function () {
          E.roomSealEntry(state.room, e.id, true); save();
          openThread(currentThread);
        });
    };
    return row;
  }
  // v1.1.3 — the moment an edit happened, to the minute. A date alone would
  // not tell two edits on the same afternoon apart.
  function stampWhen(ms) {
    try {
      return new Date(ms).toLocaleString(undefined, {
        day: 'numeric', month: 'long', year: 'numeric',
        hour: 'numeric', minute: '2-digit'
      });
    } catch (err) { return ''; }
  }
  /* v1.1.3, Decision 134 — F19/F20. Editing happens ON the letter, in the
     room's own look, and never in a browser dialog.

     Two things were wrong with prompt(). It is visibly the browser's, not the
     room's — it even offers to stop the page making more of them, which on a
     page holding a man's letters to God reads as a fault. And it is a single
     line: an entry written as two paragraphs came back as one run-on
     sentence, because the newline never survived the box. A textarea keeps
     what he wrote exactly as he wrote it. */
  function openEntryEditor(row, e, mode) {
    while (row.firstChild) row.removeChild(row.firstChild);
    row.className = 'room-entry editing';
    var isEnd = (mode === 'end');
    var lead = document.createElement('div'); lead.className = 'note';
    lead.textContent = isEnd
      ? 'What ended it? This is the testimony, in your words.'
      : 'Your letter, as you wrote it. A title is optional — with none, the date is the heading.';
    row.appendChild(lead);
    var tIn = null;
    if (!isEnd) {
      tIn = document.createElement('input');
      tIn.type = 'text'; tIn.className = 'edit-title';
      tIn.placeholder = 'A title, if one has come';
      tIn.value = e.title || '';
      row.appendChild(tIn);
    }
    var bIn = document.createElement('textarea');
    bIn.className = 'edit-body'; bIn.rows = isEnd ? 4 : 8;
    bIn.value = isEnd ? (e.endNote || '') : (e.body || '');
    row.appendChild(bIn);
    /* The testimony question, asked on the page rather than in a confirm(),
       and still only a mark he makes himself — the app never decides that an
       answered struggle is a testimony. */
    var tickWrap = null, tick = null;
    if (isEnd) {
      tickWrap = document.createElement('label'); tickWrap.className = 'edit-tick';
      tick = document.createElement('input'); tick.type = 'checkbox';
      tick.checked = !!e.endIsTestimony;
      var tx = document.createElement('span');
      tx.textContent = 'Let this stand among my testimonies. It appears as you wrote it, carrying a small mark that it closed a struggle. Left unticked, it stays an end-note, found only here.';
      tickWrap.appendChild(tick); tickWrap.appendChild(tx);
      row.appendChild(tickWrap);
    }
    var acts = document.createElement('div'); acts.className = 'edit-acts';
    var ok = document.createElement('button'); ok.className = 'small-btn';
    ok.textContent = isEnd ? 'That is how it ended' : 'Keep the change';
    var no = document.createElement('button'); no.className = 'small-btn';
    no.textContent = 'Leave it as it was';
    acts.appendChild(ok); acts.appendChild(no);
    row.appendChild(acts);
    function backToList() { openThread(currentThread); }
    no.onclick = function (ev) { ev.stopPropagation(); backToList(); };
    ok.onclick = function (ev) {
      ev.stopPropagation();
      if (isEnd) {
        e.endNote = bIn.value;
        e.endAt = E.todayStr();
        e.endIsTestimony = !!tick.checked;
        if (e.endIsTestimony) e.testimony = true;
      } else {
        var newTitle = String(tIn.value || ''), newBody = String(bIn.value || '');
        // Only an actual change is stamped. Opening the editor and closing it
        // again untouched is not an edit, and should not say it was one.
        if (newTitle !== (e.title || '') || newBody !== (e.body || '')) {
          e.title = newTitle; e.body = newBody;
          e.editedAt = Date.now();
        }
      }
      save(); backToList();
    };
    setTimeout(function () { try { (isEnd ? bIn : (tIn || bIn)).focus(); } catch (err) {} }, 60);
  }
  function renderRoomAdmin() {
    $('roomSeasonBox').value = (E.seasonCurrent(state) || {}).text || '';
    var r = state.room.reminder || { on: false, text: '' };
    $('remOn').checked = !!r.on;
    $('remText').value = r.text || '';
    $('roomBadgeChoice').value = state.room.badgeChoice || 'menu';
    if ($('roomWordCase')) {
      $('roomWordCase').value = (state.room.keys && state.room.keys.m === 'exact') ? 'exact' : 'any';
      $('roomWordCase').disabled = !E.roomIsLocked(state.room);
    }
    /* v1.1.4, Decision 171 — ONE sealed door, in two parts, behind the word.
       Sealed categories were already here; sealed letters join them, because a
       sealed letter has nowhere else to exist (Decision 167). The word is asked
       once, at the door of the list, and from inside nothing asks again —
       Decision 168. §10's second word is not lost; it has moved one step
       earlier, and it now covers letters as well as categories. */
    $('roomSealedGate').style.display = sealedUnlocked ? 'none' : '';
    $('roomSealedBody').style.display = sealedUnlocked ? '' : 'none';
    if (sealedUnlocked) { renderSealedCats(); renderSealedLetters(); }
    roomShow('roomAdmin');
  }
  function renderSealedCats() {
    var wrap = $('roomSealed');
    while (wrap.firstChild) wrap.removeChild(wrap.firstChild);
    var sealed = E.roomCats(state.room).filter(function (c) { return c.sealed; });
    if (!sealed.length) {
      var none = document.createElement('div'); none.className = 'note';
      none.textContent = 'No categories sealed.'; wrap.appendChild(none);
      return;
    }
    sealed.forEach(function (c) {
      var row = document.createElement('div'); row.className = 'room-entry';
      var nm = document.createElement('div'); nm.className = 'title'; nm.textContent = c.name;
      row.appendChild(nm);
      var when = E.catDeletableAt(c);
      var can = E.catCanDelete(c);
      var note = document.createElement('div'); note.className = 'when';
      // The room states the exact moment, to the second. A man can argue with a
      // fuzzy delay; there is nothing to argue with in a timestamp.
      note.textContent = can
        ? 'Deletable now.'
        : 'Deletable from ' + when.toLocaleString() + '.';
      row.appendChild(note);
      var acts = document.createElement('div'); acts.className = 'entry-acts';
      row.appendChild(acts);
      var un = document.createElement('button'); un.className = 'small-btn';
      un.textContent = 'Lift it out of the seal'; acts.appendChild(un);
      /* v1.1.4, Decision 168 — no second ask. The word opened this list; asking
         again seconds later guards nothing. Decision 169 is why the letters
         inside are untouched: each seal stands on its own, so a letter he sealed
         by hand stays sealed with its own clock still running. */
      un.onclick = function () {
        E.roomSealCat(state.room, c.name, false); save();
        renderSealedCats(); renderSealedLetters();
      };
      if (can) {
        var del = document.createElement('button'); del.className = 'small-btn';
        del.textContent = 'Delete for good'; acts.appendChild(del);
        del.onclick = function () {
          roomAsk('Delete “' + c.name + '” for good?',
            'This removes the category and every letter filed under it. Three months have passed and it is yours to do. There is no recovery and nobody can undo it for you.',
            'Delete it',
            function () {
              state.room.entries = (state.room.entries || []).filter(function (e) {
                return (e.cats || []).indexOf(c.name) < 0;
              });
              state.room.cats = (state.room.cats || []).filter(function (x) { return x.name !== c.name; });
              save(); renderSealedCats(); renderSealedLetters();
            });
        };
      }
      wrap.appendChild(row);
    });
  }
  /* v1.1.4, Decision 172 — what a row shows before it is opened: the letter's
     date, its title if it has one, and the category it was sealed out of. He has
     to be able to find the one he means without opening five, and the row reads
     like the letter's own heading — which is what he saw when he wrote it.
     The category is read off the letter itself rather than stored, so a rename
     (Decision 174) carries here too and no stale name is ever kept. */
  function entryHome(e) {
    if ((e.cats || []).length) return e.cats.join(' · ');
    if (e.struggle && e.testimony) return 'Struggles · Thanksgiving / Testimonies';
    if (e.struggle) return 'Struggles';
    if (e.testimony) return 'Thanksgiving / Testimonies';
    return 'Dated Letters';
  }
  var sealedOpenId = null;
  function renderSealedLetters() {
    var wrap = $('roomSealedLetters');
    while (wrap.firstChild) wrap.removeChild(wrap.firstChild);
    var list = E.roomSealedEntries(state.room).slice().reverse();   // newest first
    if (!list.length) {
      var none = document.createElement('div'); none.className = 'note';
      none.textContent = 'No letters sealed.'; wrap.appendChild(none);
      return;
    }
    list.forEach(function (e) {
      if (sealedOpenId === e.id) { wrap.appendChild(sealedLetterOpen(e)); return; }
      var row = document.createElement('div'); row.className = 'room-entry';
      var head = document.createElement('div'); head.className = 'head';
      head.textContent = e.title ? e.title : longDate(e.date);
      row.appendChild(head);
      var sub = document.createElement('div'); sub.className = 'sub';
      sub.textContent = (e.title ? longDate(e.date) + ' · ' : '') + entryHome(e);
      row.appendChild(sub);
      var when = E.entryDeletableAt(e), can = E.entryCanDelete(e);
      var note = document.createElement('div'); note.className = 'when';
      note.textContent = can ? 'Deletable now.' : 'Deletable from ' + when.toLocaleString() + '.';
      row.appendChild(note);
      var acts = document.createElement('div'); acts.className = 'entry-acts';
      row.appendChild(acts);
      var rd = document.createElement('button'); rd.className = 'small-btn';
      rd.textContent = 'Read it'; acts.appendChild(rd);
      rd.onclick = function () { sealedOpenId = e.id; renderSealedLetters(); };
      var un = document.createElement('button'); un.className = 'small-btn';
      un.textContent = 'Lift it out of the seal'; acts.appendChild(un);
      un.onclick = function () {
        E.roomSealEntry(state.room, e.id, false); save();
        sealedOpenId = null; renderSealedLetters(); renderSealedCats();
      };
      wrap.appendChild(row);
    });
  }
  /* v1.1.4, Decisions 170 and 173. The letter is read where it lies and edited
     nowhere but its own place among the others. And deletion is not on the row:
     he opens the letter, reads what he is about to destroy, and the word is
     asked at the foot of it. The three months cool the heat; this puts the
     writing itself in front of him at the moment it goes. */
  var pendingDelete = null;
  function sealedLetterOpen(e) {
    var row = entryRow(e, true);
    var home = document.createElement('div'); home.className = 'when';
    home.textContent = 'Sealed out of ' + entryHome(e) + '.';
    row.appendChild(home);
    var can = E.entryCanDelete(e), when = E.entryDeletableAt(e);
    var clock = document.createElement('div'); clock.className = 'when';
    clock.textContent = can
      ? 'Three months have passed. This can be deleted.'
      : 'Deletable from ' + when.toLocaleString() + '.';
    row.appendChild(clock);
    var note = document.createElement('div'); note.className = 'note';
    note.textContent = 'Read here, and lifted out before it can be edited. Nothing in the seal is changed while its three months are counting.';
    row.appendChild(note);
    var acts = document.createElement('div'); acts.className = 'entry-acts';
    row.appendChild(acts);
    var back = document.createElement('button'); back.className = 'small-btn';
    back.textContent = '‹ Back'; acts.appendChild(back);
    back.onclick = function () { sealedOpenId = null; renderSealedLetters(); };
    var un = document.createElement('button'); un.className = 'small-btn';
    un.textContent = 'Lift it out of the seal'; acts.appendChild(un);
    un.onclick = function () {
      E.roomSealEntry(state.room, e.id, false); save();
      sealedOpenId = null; renderSealedLetters(); renderSealedCats();
    };
    if (can) {
      var del = document.createElement('button'); del.className = 'small-btn';
      del.textContent = 'Delete for good'; acts.appendChild(del);
      del.onclick = function () {
        pendingDelete = e.id;
        askPin('delEntry');
      };
    }
    return row;
  }
  function doDeleteSealedEntry() {
    if (!pendingDelete) return;
    var id = pendingDelete; pendingDelete = null;
    E.roomDeleteEntry(state.room, id); save();
    sealedOpenId = null;
    renderSealedLetters(); renderSealedCats();
  }
  // v1.1.2, F11 — the version currently in the manifest, shown in both
  // About & Support and Settings, so a hand-tester running several builds in
  // a row can always say which one he is on.
  /* WEB BUILD, settled 13 Sep 2026. A website has no manifest to ask, so this
     returned nothing and the version line stayed blank — the exact confusion
     F11 existed to end. The number matches the add-on it was built from; the
     word "Web" is what tells the two apart, because they are not identical:
     this build carries the long-press screen hold and the add-on does not. */
  /* v1.1.5 — the version label changes on EVERY upload (lesson of 23 Sep:
     two web uploads both called themselves "Web 1.1.4 (NLT)" and nobody could
     tell which was live). The add-on reads its own manifest; the website
     carries its label here, with the word Web to tell them apart. */
  var WEB_VERSION = 'Web 1.1.10';
  function extVersion() {
    if (!IS_EXT) return WEB_VERSION;
    try { return 'Version ' + ((XAPI && XAPI.runtime.getManifest().version) || ''); } catch (e) { return ''; }
  }
  function paintVersion() {
    var v = extVersion();
    if (!v) return;
    /* No "Version" prefix on the web build — the string already carries the
       word that tells it apart from the add-on. */
    $('aboutVersion').textContent = v;
    $('settingsVersion').textContent = v;
  }
  function roomStatusLine() {
    var el = $('roomStatus');
    if (!el || !state) return;
    roomDownCheck();
    var r = state.room, sy = syncState();
    var show = function (id, on) { var b = $(id); if (b) b.style.display = on ? '' : 'none'; };
    ['btnRoomBring', 'btnRoomMake', 'btnRoomOpenSealed', 'btnRoomForgot', 'btnRoomDown', 'btnRoomKeepIt'].forEach(function (id) { show(id, false); });
    show('roomBringLine', false);
    // Decision 263 — the question stands until it is answered.
    show('roomClashBox', !!(sy.roomClash && r && syncOn()));
    if (!r) {
      /* v1.1.6, Decision 255 — a room kept in sync is offered first, and Make a
         room is not offered while it waits, so the synced room cannot be
         overwritten by mistake. */
      if (syncOn() && sy.roomWaits) {
        el.textContent = 'Your room is kept in your sync. Bring it to this device?';
        show('btnRoomBring', true);
        return;
      }
      el.textContent = state.roomDownOn
        ? 'The room on this device was taken down on ' + longDate(state.roomDownOn) + '. Any copy in your sync or in a backup code was not touched.'
        : '';
      show('btnRoomMake', true);
      show('roomBringLine', true);      // Decision 256
      return;
    }
    if (r.sealed) {
      el.textContent = (r.from === 'sync')
        ? 'Your room has come from your sync. Open it once with your word or your spare key, and it stands on this device.'
        : 'A room arrived with a restored code. It is sealed, and this device does not know where its door is until it is opened once.';
      $('btnRoomOpenSealed').textContent = (r.from === 'sync') ? 'Open my room' : 'Open the room in this code';
      show('btnRoomOpenSealed', true);
      return;
    }
    /* v1.1.6, Decision 262 — a take-down under way says when, and the owner
       stops it by opening the room with the word or the spare key. */
    if (r.downAt) {
      el.textContent = 'This room will be taken down on ' + longDate(E.todayStr(new Date(r.downAt))) + '. To keep it, open it with your word or your spare key.';
      show('btnRoomKeepIt', true);
      return;
    }
    /* v1.1.5, Decision 237 — said plainly while it is still true: a room made
       before this version is locked the next time its word is given. */
    el.textContent = E.roomIsLocked(r)
      ? 'A room stands. Go to your verse and knock.'
      : 'A room stands. Go to your verse and knock. The next time you go in, your letters will be locked with your word on this device too, and you will be given a spare key.';
    show('btnRoomForgot', true);       // Decision 261
    show('btnRoomDown', true);
  }

  /* ================= v1.1.6 — DECISIONS 255, 256, 261, 262, 263 ================= */
  // Decision 255 — the room waiting in sync, brought down as a locked room
  // that opens at the door with the word or the spare key, as usual.
  function roomBring() {
    var sy = syncState();
    if (state.room || !sy.roomWaits) { roomStatusLine(); return; }
    state.room = { door: null, knock: null, sealed: sy.roomWaits, from: 'sync' };
    sy.roomWaits = '';
    sy.room = true;                    // once brought, room sync is on for this device
    E.saveState(state);
    roomStatusLine(); applyBadgeChoice(); paintSync();
    askPin('open');
  }
  // Decision 256 — from a device that has no room yet.
  function openBring() {
    var sy = syncState();
    var canSync = syncAvailable(), on = syncOn();
    $('bringSync').style.display = (canSync && !on) ? '' : 'none';
    $('bringSyncNow').style.display = on ? '' : 'none';
    var code = 'Or paste a backup code from your other device. Your room comes with it, and opens with your word or your spare key.';
    $('bringText').textContent = !canSync
      ? 'Paste a backup code from your other device. Your room comes with it, and opens with your word or your spare key.'
      : on
        ? 'Sync is on, and your sync holds no room yet. On the other device, turn on “Also keep The Secret Place in sync” and tap Sync now there; then tap Sync now here. ' + code
        : 'Turn on sync, and if your room is kept in your sync, this device offers to bring it. ' + code;
    $('bringOverlay').classList.add('show');
  }
  function bringByCode() {
    $('bringOverlay').classList.remove('show');
    $('backupNote').textContent = 'Paste the backup code from your other device here, then press Merge. Your room comes with it.';
    try { $('backupBox').scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (e) {}
    setTimeout(function () { try { $('backupBox').focus(); } catch (e) {} }, 300);
  }

  /* Decision 262 — "Take down this room": this device only, after 7 days.
     It never touches the sync copy or any backup code, so the room can come
     back from either. Anyone holding the phone could already wipe the room by
     removing the add-on or clearing the site's data; the wait is so the owner
     has a week to notice and stop it, which takes the word or the spare key. */
  var DOWN_WAIT_MS = 7 * 24 * 3600 * 1000;
  function roomDownAsk() {
    roomAsk('Take down this room?',
      'Only for a room nobody can open any more: the knock, the word and the spare key all lost. ' +
      'After 7 days the room is taken off this device, and the letters on this device can never be read again. ' +
      'Any copy in your sync or in a backup code is not touched, so the room can still come back from either. ' +
      'Until then, opening the room with your word or your spare key stops it.',
      'Take it down in 7 days',
      function () {
        askClose();
        if (!state.room) return;
        state.room.downAt = Date.now() + DOWN_WAIT_MS;
        save(); roomStatusLine();
      });
  }
  function roomDownCheck() {
    var r = state && state.room;
    if (!r || !r.downAt || Date.now() < r.downAt) return;
    if (roomOpen) closeRoom();
    roomKey = null; roomSnap = null; roomLastSealed = '';
    state.room = null;
    state.roomDownOn = E.todayStr();
    var sy = syncState();
    sy.room = false;                   // the copy in sync is left exactly as it is
    E.saveState(state);
    applyBadgeChoice();
  }
  // Any opening with the word or the spare key stops a take-down.
  function roomDownStop(r) {
    if (r && r.downAt) { delete r.downAt; return true; }
    return false;
  }

  /* Decision 261 — "Forgot the knock?": the word or the spare key, then a
     new knock. Nothing inside is changed. */
  var forgotFlow = false, forgotSpare = false;
  function forgotKnockGo(pin) {
    var r = state.room;
    if (!r) return;
    if (E.roomIsLocked(r)) {
      $('pinNote').textContent = 'Opening…';
      E.vaultOpen(r.keys, pin).then(function (got) {
        return E.vaultUnseal(got.dek, r.vault).then(function (c) {
          roomKey = got.dek; roomTakeContents(r, c); roomSnap = null;
          return roomTakeIncoming(r).then(function () { return got.via; });
        });
      }).then(function (via) {
        roomSnapTake(r); roomLastSealed = '';
        roomDownStop(r);
        pinRight(); save();
        $('pinOverlay').classList.remove('show');
        forgotFlow = true; forgotSpare = (via === 'spare');
        openEdit('knock');
        $('makeNote').textContent = forgotSpare
          ? 'Set a new knock. Because you came in with your spare key, you then set a new word. Your verse and your letters stay exactly as they are.'
          : 'Set a new knock. Your verse, your word and your letters stay exactly as they are.';
      }, function () { roomKey = null; $('pinNote').textContent = ''; pinWrong(); });
      return;
    }
    if (!r.pinCheck) { $('pinOverlay').classList.remove('show'); return; }
    // A room from before v1.1.5: locked first, as at the door (Decision 237).
    E.unsealRoom(r.pinCheck, pin).then(function () {
      roomDownStop(r);
      pinRight();
      $('pinOverlay').classList.remove('show');
      lockLegacyRoom(pin, 'door', function () {
        forgotFlow = true; forgotSpare = false;
        openEdit('knock');
        $('makeNote').textContent = 'Set a new knock. Your verse, your word and your letters stay exactly as they are.';
      });
    }, pinWrong);
  }
  // The making overlay has closed after a change made from outside the room:
  // the change is sealed, then the key and the letters are forgotten.
  function makeClosedOutside() {
    if (roomOpen || $('makeOverlay').classList.contains('show')) return;
    forgotFlow = false; forgotSpare = false;
    if (roomKey) roomPersist().then(function () { if (!roomOpen) roomForget(); });
  }
  function keepItGo(pin) {
    var r = state.room;
    if (!r) return;
    wordCheck(r, pin).then(function () {
      roomDownStop(r);
      pinRight(); save();
      $('pinOverlay').classList.remove('show');
      roomStatusLine();
      $('roomStatus').textContent = 'Your room stays. Nothing will be taken down. ' + $('roomStatus').textContent;
    }, pinWrong);
  }

  /* Decision 263 — this device has a room, and sync brings a different one.
     Bring them together: each room is opened with its own word (or spare
     key); every letter from both is kept in one room; the joined room keeps
     ONE of the two locks, its verse, knock, word and spare key together. It
     takes the synced room's identity, so the room's other devices receive it
     as their own room changed. No new spare key is made. */
  var join = null;
  function joinStart() {
    var sy = syncState();
    if (!sy.roomClash || !state.room) { roomStatusLine(); return; }
    join = { step: 'mine' };
    askPin('joinMine');
  }
  function syncedRoomBlob() {
    return (state.sync && state.sync.clashBlob) || '';
  }
  function joinOpenMine(pin) {
    var r = state.room;
    var done = function (o) {
      join.mine = o;
      pinRight();
      join.step = 'theirs';
      askPin('joinTheirs');
    };
    if (r.sealed) {
      var S = E.roomBlobRead(r.sealed);
      if (!S || S.kind !== 'R2') { $('pinOverlay').classList.remove('show'); return; }
      $('pinNote').textContent = 'Opening…';
      E.roomFromBlob(S, pin).then(function (got) {
        done({ room: got.room, dek: got.dek });
      }, function () { $('pinNote').textContent = ''; pinWrong(); });
      return;
    }
    $('pinNote').textContent = 'Opening…';
    E.vaultOpen(r.keys, pin).then(function (got) {
      return Promise.all([E.vaultUnseal(got.dek, r.vault),
        r.lockVault ? E.vaultUnseal(got.dek, r.lockVault).catch(function () { return null; }) : Promise.resolve(null)])
        .then(function (b) {
          var c = b[0], room = {};
          for (var k in r) room[k] = r[k];
          room.entries = c.entries || []; room.cats = c.cats || []; room.seq = c.seq || 0; room.gone = c.gone || {};
          done({ room: room, dek: got.dek });
        });
    }).catch(function () { $('pinNote').textContent = ''; pinWrong(); });
  }
  function joinOpenTheirs(pin) {
    var info = E.roomBlobRead(syncedRoomBlob());
    if (!info || info.kind !== 'R2') { $('pinOverlay').classList.remove('show'); join = null; return; }
    $('pinNote').textContent = 'Opening…';
    E.roomFromBlob(info, pin).then(function (got) {
      join.theirs = { room: got.room, dek: got.dek, info: info };
      pinRight();
      $('pinOverlay').classList.remove('show');
      $('joinNote').textContent = '';
      $('joinOverlay').classList.add('show');
    }, function () { $('pinNote').textContent = ''; pinWrong(); });
  }
  // Two rooms can each have a letter called e1. One of a clashing pair is
  // renamed, so both are kept.
  function joinContents(a, b) {
    var ids = {};
    (a.entries || []).forEach(function (e) { ids[e.id] = e; });
    var mark = randomMark(3), bb = { entries: [], cats: b.cats || [], seq: b.seq || 0, gone: {} };
    (b.entries || []).forEach(function (e) {
      var had = ids[e.id];
      if (had && JSON.stringify(had) !== JSON.stringify(e)) {
        var c = {}; for (var k in e) c[k] = e[k];
        c.id = e.id + '.j' + mark; bb.entries.push(c);
      } else bb.entries.push(e);
    });
    for (var g in (b.gone || {})) if (!ids[g]) bb.gone[g] = b.gone[g];
    return E.roomMergeContents(a, bb);
  }
  function joinFinish(keepMine) {
    if (!join || !join.mine || !join.theirs) return;
    var A = join.mine.room, B = join.theirs.room, info = join.theirs.info;
    var lock = keepMine ? A : B, dek = keepMine ? join.mine.dek : join.theirs.dek;
    var c = joinContents(B, A);
    var now = Date.now();
    var room = {
      door: lock.door, knock: lock.knock, made: lock.made,
      badgeChoice: lock.badgeChoice || 'menu', badgeChosen: !!lock.badgeChosen,
      reminder: lock.reminder || null, wordShape: lock.wordShape || 'typed',
      hint: lock.hint || '', showWords: lock.showWords !== false,
      id: info.id, keys: lock.keys,
      rev: Math.max(A.rev || 0, B.rev || 0) + 1, at: now,
      entries: c.entries, cats: c.cats, seq: c.seq, gone: c.gone,
      pinCheck: null, sealed: null,
      syncedIv: ivOf(info.vault), syncedSpare: spareHalf(info.keys)
    };
    $('joinNote').textContent = 'Joining…';
    Promise.all([E.vaultSeal(dek, E.roomContents(room)), E.vaultSeal(dek, E.roomLocks(room))]).then(function (b) {
      room.vault = b[0]; room.lockVault = b[1];
      if (roomOpen) closeRoom();
      roomKey = null; roomSnap = null; roomLastSealed = '';
      delete room.entries; delete room.cats; delete room.seq; delete room.gone;
      state.room = room;
      var sy = syncState();
      sy.room = true; sy.roomClash = false; sy.clashBlob = '';
      sy.note = 'Your two rooms are now one. It opens with ' + (keepMine ? 'this device’s' : 'the synced room’s') + ' verse, knock, word and spare key.';
      join = null;
      E.saveState(state);
      $('joinOverlay').classList.remove('show');
      roomStatusLine(); applyBadgeChoice(); paintSync();
      syncNote('room');
      runSync('room');
    }, function () { $('joinNote').textContent = 'This browser would not lock the room. Nothing has changed.'; });
  }
  function joinCancel() {
    join = null;
    $('joinOverlay').classList.remove('show');
  }
  // Decision 263 — Keep them apart: room sync stays off on this device; the
  // other room waits in sync, untouched.
  function keepApart() {
    var sy = syncState();
    sy.room = false; sy.roomClash = false; sy.clashBlob = '';
    sy.note = 'Kept apart. Room sync is off on this device; the room in your sync is untouched.';
    E.saveState(state);
    roomStatusLine(); paintSync();
  }

  function fillMakePickers() {
    var b = $('mkBook');
    if (b.options.length) return;
    E.BOOKS.forEach(function (n, i) {
      var o = document.createElement('option'); o.value = i; o.textContent = n; b.appendChild(o);
    });
    function chaps() {
      var bi = parseInt(b.value, 10) || 0, c = $('mkChap');
      while (c.firstChild) c.removeChild(c.firstChild);
      E.COUNTS[bi][1].forEach(function (_, i) {
        var o = document.createElement('option'); o.value = i; o.textContent = String(i + 1); c.appendChild(o);
      });
      verses();
    }
    function verses() {
      var bi = parseInt(b.value, 10) || 0, ci = parseInt($('mkChap').value, 10) || 0, v = $('mkVerse');
      while (v.firstChild) v.removeChild(v.firstChild);
      for (var i = 0; i < E.COUNTS[bi][1][ci]; i++) {
        var o = document.createElement('option'); o.value = i; o.textContent = String(i + 1); v.appendChild(o);
      }
    }
    b.onchange = chaps; $('mkChap').onchange = verses;
    chaps();
  }
  /* ---------- v1.1.1: the words of a verse, as chips ----------
     Punctuation is stripped and duplicates dropped, so what is offered is what
     a man would call "a word in that verse". Built as nodes, never markup. */
  function verseWords(ref) {
    if (!ref) return [];
    var raw = String(verseText(ref[0], ref[1], ref[2]) || '').split(/\s+/);
    var seen = {}, out = [];
    for (var i = 0; i < raw.length; i++) {
      var w = raw[i].replace(/[^A-Za-z'-]/g, '');
      if (!w) continue;
      var k = w.toLowerCase();
      if (seen[k]) continue;
      seen[k] = 1; out.push(w);
    }
    return out;
  }
  function fillWordChips(el, ref, onPick) {
    while (el.firstChild) el.removeChild(el.firstChild);
    var words = verseWords(ref);
    words.forEach(function (w) {
      var b = document.createElement('button');
      b.type = 'button'; b.textContent = w;
      b.onclick = function () { onPick(w); };
      el.appendChild(b);
    });
    return words.length;
  }
  // "4567" -> [4,5,6,7]. Anything that is not a digit 1–9 is simply not a knock.
  function knockDigits(str) {
    var out = [], s = String(str || '');
    for (var i = 0; i < s.length; i++) {
      var n = s.charCodeAt(i) - 48;
      if (n < 1 || n > 9) return null;
      out.push(n);
    }
    return out.length ? out : null;
  }
  /* The app states what a choice costs and leaves the choice alone. It does not
     refuse a knock a steady tapper could walk through — it says so. */
  function knockWarnText(knock) {
    var codes = E.knockCheck(knock), out = [];
    if (codes.indexOf('short') >= 0) out.push('Three digits at least — two is close to something a man could stumble into.');
    if (codes.indexOf('long') >= 0) out.push('Six digits at most. Seven was what shut the last room, and nobody remembers seven.');
    if (codes.indexOf('spread') >= 0) {
      out.push('Your digits sit too close together for that tolerance: a man tapping steadily every ' +
        Math.round((Math.min.apply(null, knock.gaps) + Math.max.apply(null, knock.gaps)) / 2) +
        ' seconds would match all of them without knowing anything. Spread them further apart, or allow yourself less.');
    }
    return out.join(' ');
  }
  function knockFits(knock) {
    var need = E.knockSeconds(knock), have = praySetting('praySecs', 300);
    return { need: need, have: have, ok: need <= have };
  }

  var padRunning = false, padSince = 0, padGaps = [], padTick = null;
  function padStop() { if (padTick) { clearInterval(padTick); padTick = null; } padRunning = false; }
  function padReset() {
    padStop(); padGaps = [];
    $('knockPad').classList.remove('armed');
    $('knockPad').textContent = 'Tap to practise — the seconds run here';
    $('mkKnockNote').textContent = '';
  }
  function padPaint() {
    var live = padRunning ? ((Date.now() - padSince) / 1000) : 0;
    $('knockPad').textContent = padRunning
      ? live.toFixed(1) + 's — tap to pause'
      : (padGaps.length ? 'paused — tap to carry on' : 'Tap to practise — the seconds run here');
  }
  /* v1.1.2 — these four were declared inside wire(). openEdit (Decision 126)
     is a top-level function and calls paintKnockWarn/paintWordShape to preset
     the step it opens at, which threw ReferenceError: a function declared in
     wire() is invisible to one declared beside it. They live out here now;
     wire() can still see them to hang its handlers on. */
  // v1.1.2, F17 — Settings states the prayer length in the same words it
  // shows on its own screen ("5 minutes", not "300"). Every value here
  // comes from that one select, so the same handful of labels always apply.
  function fmtPraySecs(s) {
    s = s | 0;
    if (s >= 60 && s % 60 === 0) { var m = s / 60; return m + (m === 1 ? ' minute' : ' minutes'); }
    return s + (s === 1 ? ' second' : ' seconds');
  }
  function paintKnockWarn() {
    var g = knockDigits($('mkKnockNum').value);
    if (!g) { $('mkKnockWarn').textContent = ''; $('mkKnockWarn2').textContent = ''; return; }
    var k = { gaps: g, tol: parseInt($('mkKnockTol').value, 10), start: $('mkKnockStart').value };
    var msg = knockWarnText(k), fit = knockFits(k);
    // The knock is made by pausing a RUNNING clock, so all of it — the settle
    // included — has to fit inside the prayer. A door that makes a man stretch
    // the timer before he can reach it is friction at best, and the room says
    // so here rather than letting him find out at the door.
    // v1.1.2, F17 — the second figure now carries its unit too.
    var fitMsg = 'Your knock takes ' + E.knockSeconds(k) + ' seconds of praying, the five-second wait included. Your prayer is set to ' + fmtPraySecs(fit.have) + '.';
    if (!fit.ok) fitMsg += ' That is not long enough — lengthen the prayer in Settings, or use smaller digits.';
    // v1.1.2 — the spread/length warning and the fit-line warning were one
    // dense paragraph. Two separate lines now, in their own notes.
    $('mkKnockWarn').textContent = msg;
    $('mkKnockWarn2').textContent = fitMsg;
  }

  /* Decision 119 — three shapes for the word. The shape steers the making and
     nothing else: the panel at the door offers the same box and the same chips
     to everyone, because a panel that asked differently would announce which
     of the three a stranger was facing. */
  function paintWordShape() {
    var shape = $('mkWordShape').value, chips = $('mkWordChips');
    if (shape === 'door') {
      var n = fillWordChips(chips, makeDoor, function (w) { $('mkPin').value = w; $('mkPin2').value = w; });
      chips.style.display = '';
      // Decision 119b — "Jesus wept" offers two candidates. A verse too short
      // to hide a word in is not a lock, and the room says so at the making.
      $('mkWordNote').textContent = n < 8
        ? 'That verse holds only ' + n + ' words, and every one of them is on the screen when the panel opens. It is too short to hide a word in — choose another shape, or another door.'
        : 'Tap the word you will remember. Nothing new to learn: you already know this verse.';
    } else {
      chips.style.display = 'none';
      $('mkWordNote').textContent = shape === 'kjv'
        ? 'Type a word from a verse only you would think of. Nothing on the screen will narrow it down for anyone.'
        : 'Type anything. This is the only shape that can be covered from someone watching over your shoulder.';
    }
  }
  /* v1.1.4, Decision 152 — a typed word that is not in the door verse is quietly
     let through as an ordinary typed word.

     The shape matters for exactly one thing: F18's rule that a door-shaped word
     cannot outlive its door moving, so moving the door carries straight on to a
     new word. If a man chose "a word from my door verse" and then typed
     something that is not in that verse, the shape is simply wrong — and making
     him set a new word every time he moves his door would be a price paid for a
     label, not for a lock.

     NOTHING IS REFUSED AND NOTHING IS ANNOUNCED. The only change the owner ever
     feels is that moving his door stops forcing a new word for a word that never
     came from the verse. */
  function settleWordShape(shape, word, door) {
    if (shape !== 'door') return shape;
    var ref = door || makeDoor || (state.room && state.room.door);
    if (!ref) return 'typed';
    var want = E.normPin ? E.normPin(word) : String(word || '').trim().toLowerCase();
    var words = verseWords(ref).map(function (w) { return String(w).trim().toLowerCase(); });
    return words.indexOf(want) >= 0 ? 'door' : 'typed';
  }
  // v1.1.2, Decision 128 — the vault's warning is said once, plainly, when
  // the choice is made, not discovered later at a locked door.
  function paintVaultNote() {
    $('mkVaultNote').style.display = ($('mkShowWords').value === 'no') ? '' : 'none';
  }
  function openMake() {
    editMode = null; pendingRoom = null;
    makeStep = 1; makeDoor = null; makeKnock = null;
    fillMakePickers();
    $('makeStep1').style.display = ''; $('makeStep2').style.display = 'none';
    $('makeStep3').style.display = 'none'; $('makeStep4').style.display = 'none';
    $('makeStep5').style.display = 'none';
    $('makeCancel').style.display = ''; $('makeBack').style.display = 'none';
    $('makeStartAgain').style.display = 'none';
    $('makeNext').textContent = 'Next';
    $('makeNext').disabled = false;
    $('makeNote').textContent = '';
    // v1.1.4, Decisions 164 + 165 — both belong to the making, and both start clean.
    $('mkWroteRow').style.display = 'none'; $('mkWrote').checked = false;
    $('mkWroteNote').textContent = '';
    $('mkRemText').value = '';
    resetReveal('mkPin', 'mkPinShow', 'mkPin2');
    $('mkKnockNum').value = ''; $('mkKnockWarn').textContent = ''; $('mkKnockWarn2').textContent = '';
    $('mkKnockStart').value = 'prayer'; $('mkKnockTol').value = '1';
    $('mkWordShape').value = 'door'; $('mkWordNote').textContent = '';
    $('mkWordChips').style.display = 'none';
    $('mkShowWords').value = 'yes'; $('mkVaultNote').style.display = 'none';
    $('mkPin').value = ''; $('mkPin2').value = ''; $('mkHint').value = '';
    padReset();
    $('makeOverlay').classList.add('show');
  }
  /* v1.1.2, Decision 126 — F15. Reuses the making overlay for one field of an
     existing room. Enters directly at the relevant step, preset with the
     room's current value, and completes by mutating state.room rather than
     creating a new one (see the editMode branch in makeNext's handler). */
  function openEdit(which) {
    editMode = which; pendingRoom = null; editDoorPending = null;
    fillMakePickers();
    $('makeStep1').style.display = 'none'; $('makeStep2').style.display = 'none';
    $('makeStep3').style.display = 'none'; $('makeStep4').style.display = 'none';
    $('makeStep5').style.display = 'none';
    $('makeCancel').style.display = ''; $('makeBack').style.display = 'none';
    $('makeStartAgain').style.display = 'none';
    $('makeNote').textContent = '';
    $('makeNext').disabled = false;
    $('mkWroteRow').style.display = 'none'; $('mkWrote').checked = false;
    $('mkWroteNote').textContent = '';
    resetReveal('mkPin', 'mkPinShow', 'mkPin2');
    var r = state.room;
    /* v1.1.4, Decision 158 — all three in one pass, reusing the making flow
       exactly. It walks verse → knock → word and writes nothing until the word
       is sealed, so Cancel or Back at any point leaves the room as it stands. */
    if (which === 'all') {
      makeStep = 1;
      makeDoor = null; makeKnock = null;
      $('mkBook').value = r.door[0]; $('mkBook').dispatchEvent(new Event('change'));
      $('mkChap').value = r.door[1]; $('mkChap').dispatchEvent(new Event('change'));
      $('mkVerse').value = r.door[2];
      $('mkKnockNum').value = r.knock.gaps.join('');
      $('mkKnockTol').value = String(r.knock.tol);
      $('mkKnockStart').value = r.knock.start === 'pause' ? 'pause' : 'prayer';
      $('mkWordShape').value = r.wordShape || 'typed';
      $('mkShowWords').value = (r.showWords === false) ? 'no' : 'yes';
      $('mkHint').value = r.hint || '';
      $('mkPin').value = ''; $('mkPin2').value = '';
      $('mkKnockWarn').textContent = ''; $('mkKnockWarn2').textContent = '';
      padReset();
      $('makeStep1').style.display = '';
      $('makeNote').textContent = 'All three, in one pass: the verse, then the knock, then the word. Nothing changes until the word at the end is set — cancel or go back at any point and the room stands exactly as it does now. Your letters are unaffected either way.';
      $('makeNext').textContent = 'Next — the knock';
      $('makeOverlay').classList.add('show');
      return;
    }
    if (which === 'door') {
      makeStep = 1;
      $('mkBook').value = r.door[0]; $('mkBook').dispatchEvent(new Event('change'));
      $('mkChap').value = r.door[1]; $('mkChap').dispatchEvent(new Event('change'));
      $('mkVerse').value = r.door[2];
      $('makeStep1').style.display = '';
      // v1.1.3, F18 — said before he moves anything, not after he is stranded.
      if ((r.wordShape || 'typed') === 'door') {
        $('makeNote').textContent = 'Your word came from this verse. Move the door and that word can never be offered to you again, so you will set a new word on the next screen — the two move together, or neither does. Your letters are unaffected either way.';
        $('makeNext').textContent = 'Next — then your new word';
      } else {
        $('makeNext').textContent = 'Save the new verse';
      }
    } else if (which === 'knock') {
      makeStep = 2;
      $('mkKnockNum').value = r.knock.gaps.join('');
      $('mkKnockTol').value = String(r.knock.tol);
      $('mkKnockStart').value = r.knock.start === 'pause' ? 'pause' : 'prayer';
      padReset();
      paintKnockWarn();
      $('makeStep2').style.display = '';
      $('makeNext').textContent = 'Save the new knock';
    } else if (which === 'word') {
      makeStep = 3;
      makeDoor = r.door; makeKnock = r.knock;
      $('mkWordShape').value = r.wordShape || 'typed';
      $('mkShowWords').value = (r.showWords === false) ? 'no' : 'yes';
      $('mkHint').value = r.hint || '';
      $('mkPin').value = ''; $('mkPin2').value = '';
      paintWordShape();
      $('makeStep3').style.display = '';
      $('makeNext').textContent = 'Save the new word';
      // v1.1.5, Decision 235 — in by the spare key: a new word, before anything.
      if (spareEntry) {
        $('makeNote').textContent = 'You came in with your spare key. Set a new word now — your spare key goes on working afterwards.';
        $('makeCancel').style.display = 'none';
      }
    }
    $('makeOverlay').classList.add('show');
  }

  function backupCode(cb, opts) {
    // The room travels with the code, sealed with the PIN. A man with no room
    // carries no dead weight — the code is exactly the code.
    var body = E.exportCode(state, opts);
    if (!state.room || state.room.sealed) return cb(state.room && state.room.sealed ? body + '~' + state.room.sealed : body);
    /* v1.1.5 — a locked room is already sealed on the device, so it travels as
       it stands and no word is asked for here any more. F39's danger was a
       stranger sealing the letters under a word of HIS choosing; there is now
       nothing readable for anyone to seal, and the copy that leaves opens only
       with the owner's word or spare key. */
    if (E.roomIsLocked(state.room)) {
      var go = function () { var blob = E.roomBlob(state.room); cb(blob ? body + '~' + blob : body); };
      if (roomBusy) roomBusy.then(go, go); else go();
      return;
    }
    askPinFor(function (pin) {
      if (!pin) return cb(body);
      E.sealRoom(state.room, pin).then(function (blob) { cb(body + '~' + blob); },
                                       function () { cb(body); });
    });
  }
  /* v1.1.4, Decision 150 — F33 and F39. This used to be a browser prompt() that
     took whatever was typed and handed it straight to sealRoom, comparing it
     against nothing. Two costs, and the second is the one that mattered:

       F33 — a mistyped word sealed the room under the typo, silently, and the
             file downloaded with no warning. Reproduced by hand on 8 September.
       F39 — Backup & Restore sits in ORDINARY Settings, outside the room. No
             verse, no knock, no word is needed to reach it. So a stranger
             holding the unlocked phone could press "Copy my backup code", type
             any word he liked, and walk away with every letter, the door verse
             and the knock, sealed under a word HE chose — then restore it on his
             own machine and open it with his own word. He never needed the
             owner's. The three locks guarded the screen; this door handed the
             contents to whoever asked.

     So: DrawNigh's own box (never the browser's), dots by default with a tap to
     reveal (Decision 151), and THE WORD CHECKED AGAINST THE ROOM before
     anything is sealed. Anything but the room's own word is refused, exactly as
     at the door — and the same growing wait applies, because this is now a
     second place a word can be guessed at. */
  var bkCb = null, bkWaitTick = null;
  function paintBkWait() {
    var left = pinWaitLeftMs();
    $('bkGo').disabled = left > 0;
    if (left > 0) {
      $('bkNote').textContent = 'Wait ' + Math.ceil(left / 1000) + 's.';
    } else if (bkWaitTick) {
      clearInterval(bkWaitTick); bkWaitTick = null;
      $('bkNote').textContent = '';
    }
  }
  function armBkWait() {
    if (bkWaitTick) { clearInterval(bkWaitTick); bkWaitTick = null; }
    if (pinWaitLeftMs() > 0) bkWaitTick = setInterval(paintBkWait, 250);
    paintBkWait();
  }
  function askPinFor(cb) {
    bkCb = cb;
    $('bkPin').value = '';
    resetReveal('bkPin', 'bkPinShow');
    $('bkNote').textContent = '';
    armBkWait();
    $('bkOverlay').classList.add('show');
    setTimeout(function () { try { $('bkPin').focus(); } catch (e) {} }, 60);
  }
  function bkClose() {
    if (bkWaitTick) { clearInterval(bkWaitTick); bkWaitTick = null; }
    bkCb = null;
    $('bkOverlay').classList.remove('show');
  }
  function bkSubmit() {
    if (pinWaitLeftMs() > 0) return;
    var pin = $('bkPin').value;
    if (!pin) { $('bkNote').textContent = 'A word is needed to seal the room into the code.'; return; }
    var r = state.room;
    if (!r || !r.pinCheck) {
      // There is nothing on this device to test a word against. Rather than seal
      // under an unchecked word — which is the whole of F39 — the room stays out
      // of the code and the reason is said plainly.
      $('bkNote').textContent = 'This device cannot check your word yet. Open the room once first, and the code will carry it.';
      return;
    }
    $('bkNote').textContent = 'Checking…';
    E.unsealRoom(r.pinCheck, pin).then(function () {
      if (state.roomTry) { state.roomTry = null; save(); }
      var cb = bkCb;
      bkClose();
      if (cb) cb(pin);
    }, function () {
      var n = pinWrongCount() + 1;
      state.roomTry = { n: n, until: Date.now() + E.tryWaitMs(n) };
      save();
      $('bkNote').textContent = 'That is not the word. Nothing has been sealed.';
      armBkWait();
    });
  }

  /* ================= v1.1.5 — SYNC (Decisions 238–242, 245, 249) =================
     Your reading, combined with the copy in your own Google Drive whenever the
     app opens or comes back to the front, and sent up a few seconds after
     anything changes. The rules of combining are in engine.js (syncMerge);
     the road to Google is sync.js. This is the part between: when to go, what
     to send, what to keep, and what to say on the screen.

     Decision 245 — Google's approval is still under review, so sync is hidden
     from every reader until it arrives. SYNC_OPEN becomes true in the small
     update that follows the approval. Until then it can be opened on a single
     device for testing: tap the version line under About seven times. */
  /* v1.1.7 — Google approved DrawNigh's sign-in (31 Oct 2026). Sync is open
     to every reader. */
  var SYNC_OPEN = true;
  var DRIVE = self.DrawNighDrive || null;
  function syncState() {
    if (!state.sync) state.sync = { on: false, room: false, asked: false };
    return state.sync;
  }
  function syncAvailable() { return !!DRIVE && (SYNC_OPEN || !!syncState().preview); }
  function syncOn() { return syncAvailable() && !!syncState().on; }
  // Something changed: it goes up a few seconds later, so a run of taps is one
  // trip, not twenty.
  var pushTimer = null;
  function syncNote(kind) {
    if (!state || !state.sync || !state.sync.on || !syncAvailable()) return;
    var sy = state.sync;
    sy.dirtyN = (sy.dirtyN || 0) + 1;
    if (!sy.dirty) { sy.dirty = true; E.saveState(state); }
    if (pushTimer) clearTimeout(pushTimer);
    pushTimer = setTimeout(function () { pushTimer = null; runSync('push'); }, 15000);
  }
  // What the reading IS, without what belongs to one device (its settings, its
  // verse of the day, its ladder clock). Two copies with the same print need
  // nothing sent either way.
  function syncPrint(st) {
    var p = E.toPacked(st);
    delete p.S; delete p.vo; delete p.ld;
    return JSON.stringify(p);
  }
  function ivOf(v) { return String(v || '').split('.')[0]; }

  /* A sign-in key has run out (they last an hour). In the add-on a tab is
     opened behind the reader and closes by itself; on the website the page
     hops to Google and straight back, but only as the app opens or returns —
     never while a man is reading. If Google wants him to choose or agree to
     something, nothing is forced: sync says it is waiting, and he taps. */
  function ensureToken(why) {
    var sy = syncState();
    return DRIVE.hasToken().then(function (has) {
      if (has) return true;
      var hint = sy.email || '';
      var failedLately = sy.silentFail && (Date.now() - sy.silentFail < 6 * 3600 * 1000);
      if (IS_EXT) {
        if (failedLately && why !== 'now') return false;
        return DRIVE.signIn({ silent: true, hint: hint }).then(function (r) {
          if (r && r.ok) { sy.silentFail = 0; return true; }
          sy.silentFail = Date.now(); E.saveState(state);
          if (why === 'now') return DRIVE.signIn({ silent: false, hint: hint }).then(function (r2) { return !!(r2 && r2.ok); });
          return false;
        });
      }
      var triedLately = sy.silentTry && (Date.now() - sy.silentTry < 10 * 60 * 1000);
      if (why === 'now') {
        DRIVE.signIn({ silent: false, hint: hint });   // the page leaves for Google here
        return new Promise(function () {});
      }
      if ((why === 'open' || why === 'resume') && !failedLately && !triedLately) {
        sy.silentTry = Date.now(); E.saveState(state);
        DRIVE.signIn({ silent: true, hint: hint });    // the page leaves for Google here
        return new Promise(function () {});
      }
      return false;
    });
  }

  var syncing = null, syncAgain = false;
  function runSync(why) {
    if (!syncOn()) return Promise.resolve();
    if (syncing) { syncAgain = true; return syncing; }
    var sy = syncState();
    sy.busy = true; paintSync();
    var retried = false;
    function attempt() {
      return ensureToken(why).then(function (ok) {
        if (!ok) { sy.err = 'auth'; return; }
        return pass();
      }).catch(function (err) {
        // A key Google has already let go of (it can end before its hour is
        // up): forgotten, and asked for again once.
        if (err && err.auth && !retried) { retried = true; return attempt(); }
        throw err;
      });
    }
    function pass() {
      var startN = sy.dirtyN || 0;
      // Unchanged since this device last saw it, and nothing new here: there is
      // nothing to fetch and nothing to send.
      var known = sy.dirty ? null : sy.ver;
      return DRIVE.read(known).then(function (remote) {
        if (remote && remote.same) { sy.ver = remote.version; sy.fileId = remote.fileId; return; }
        if (remote && remote.data && remote.data.code && E.codeKind(remote.data.code) === 'newer') {
          sy.err = 'newer'; return;
        }
        var theirsPrint = null, changed = false;
        if (remote && remote.data) {
          var took = syncTakeRemote(remote.data);
          changed = took.changed; theirsPrint = took.theirsPrint;
        }
        var remoteRoom = (remote && remote.data) ? (remote.data.room || null) : null;
        var rm = syncRoom(remoteRoom, remote && remote.data ? remote.data.roomGone : null);
        var mine = syncPrint(state);
        var needWrite = !remote || remote.broken || sy.dirty || rm.changed ||
          (theirsPrint !== null && theirsPrint !== mine);
        if (changed) syncRepaint(why);
        if (!needWrite) {
          sy.ver = remote.version; sy.fileId = remote.fileId;
          return;
        }
        var data = {
          app: 'DrawNigh', format: 1, at: Date.now(), by: IS_EXT ? 'add-on' : 'web',
          code: E.exportCode(state),
          room: rm.out || null
        };
        if (sy.roomGone) data.roomGone = sy.roomGone;
        else if (remote && remote.data && remote.data.roomGone && !data.room) data.roomGone = remote.data.roomGone;
        return DRIVE.write(remote ? remote.fileId : null, data).then(function (w) {
          sy.ver = w.version; sy.fileId = w.fileId;
          if ((sy.dirtyN || 0) === startN) sy.dirty = false;
          if (rm.iv && state.room) { state.room.syncedIv = rm.iv; state.room.syncedSpare = spareHalf(state.room.keys); }
          if (sy.roomGone && !data.room) sy.roomGone = '';
        });
      }).then(function () {
        if (sy.err === 'newer') return;
        sy.last = Date.now(); sy.err = '';
        if (!sy.email) DRIVE.who().then(function (em) { if (em) { sy.email = em; E.saveState(state); paintSync(); } });
      });
    }
    syncing = attempt().catch(function (err) {
      sy.err = (err && err.auth) ? 'auth' : (err && err.net) ? 'net' : 'other';
    }).then(function () {
      sy.busy = false;
      E.saveState(state);
      paintSync();
      syncing = null;
      if (syncAgain) { syncAgain = false; return runSync('again'); }
    });
    return syncing;
  }
  // The reading from Drive, combined with this device's.
  function syncTakeRemote(data) {
    var theirs = E.importCode(data.code);
    if (!theirs) return { changed: false, theirsPrint: null };
    var theirsPrint = syncPrint(theirs);
    var before = syncPrint(state);
    var merged = E.syncMerge(state, theirs);
    // What belongs to this device stays exactly as it is — the very same
    // objects, so an open room and a prayer under way are not disturbed.
    merged.room = state.room; merged.sync = state.sync; merged.dev = state.dev;
    merged.roomTry = state.roomTry; merged.settings = state.settings;
    merged.prayRun = state.prayRun; merged.audioRun = state.audioRun;
    if (merged.nlt && state.nlt) merged.nlt.out = state.nlt.out;
    merged.api = state.api || { outUntil: null };   // 1.1.10 — a fact about this phone
    var after = syncPrint(merged);
    if (after === before) return { changed: false, theirsPrint: theirsPrint };
    state = merged;
    lwSnap = E.lwwSnap(state);
    E.saveState(state);
    return { changed: true, theirsPrint: theirsPrint };
  }
  function syncRepaint(why) {
    renderBadges(); updateDots();
    var on = document.querySelector('.screen.active');
    var id = on ? on.id : '';
    if (id === 'screen-plans') renderPlans();
    if (id === 'screen-favs') renderFavs();
    if (id === 'screen-settings') renderSettings();
    renderSeasonLine();
    // As the app opens, the reading takes up where the other device stopped.
    if ((why === 'open' || why === 'resume') && mode !== 'random' && !audioOn) {
      view = null; current = null; serveNext();
    }
  }
  /* The Secret Place in sync (Decision 238): only when he turns it on, and
     only ever as the locked copy. Returns what goes into the file. */
  /* v1.1.6, F1 — the cause. A device with no room had the room switch off,
     and the switch is only shown where a room exists, so this function
     returned at its first line and the room in Drive was never even looked
     at. Now a device with no room notes that a room waits in sync
     (Decision 255) and Settings offers to bring it, whatever the switch. */
  function syncRoom(remoteRoom, remoteGone) {
    var sy = syncState(), L = state.room;
    var R = remoteRoom ? E.roomBlobRead(remoteRoom) : null;
    if (R && R.kind !== 'R2') R = null;
    var waits = (!L && R && remoteGone !== R.id) ? remoteRoom : '';
    if (waits !== (sy.roomWaits || '')) { sy.roomWaits = waits; setTimeout(roomStatusLine, 0); }
    if (!sy.room) {
      if (sy.roomClash) { sy.roomClash = false; setTimeout(roomStatusLine, 0); }
      return { out: remoteRoom, changed: false };
    }
    if (!L) {
      if (R && remoteGone !== R.id) {
        // A room from another device arrives as a restored one does: locked,
        // and opened once from Settings with the word or the spare key.
        state.room = { door: null, knock: null, sealed: remoteRoom, from: 'sync' };
        sy.roomWaits = '';
        E.saveState(state); roomStatusLine(); applyBadgeChoice();
      }
      return { out: remoteRoom, changed: false };
    }
    if (L.sealed) {
      var S = E.roomBlobRead(L.sealed);
      // Decision 263 — a different room, still unopened here: asked, never overwritten.
      if (R && S && S.kind === 'R2' && S.id !== R.id) { clashFlag(true, remoteRoom); return { out: remoteRoom, changed: false }; }
      clashFlag(false);
      if (R && S && S.kind === 'R2' && S.id === R.id && remoteRoom !== L.sealed) { L.sealed = remoteRoom; E.saveState(state); }
      if (!R && S && S.kind === 'R2') return { out: L.sealed, changed: true };
      return { out: remoteRoom, changed: false };
    }
    if (!E.roomIsLocked(L)) return { out: remoteRoom, changed: false };   // it goes up once it is locked
    var mine = E.roomBlob(L);
    if (!R) {
      if (remoteGone && remoteGone === L.id && ivOf(L.vault) === (L.syncedIv || '')) {
        // Closed for good on the other device, and nothing new written here since.
        roomKey = null; state.room = null; E.saveState(state);
        if (roomOpen) closeRoom();
        roomStatusLine(); applyBadgeChoice();
        sy.note = 'The Secret Place was closed for good on your other device, so it is closed here too.';
        return { out: null, changed: false };
      }
      return { out: mine, changed: true, iv: ivOf(L.vault) };
    }
    var rIv = ivOf(R.vault), lIv = ivOf(L.vault), sIv = L.syncedIv || '';
    var remoteMoved = rIv !== sIv, localMoved = lIv !== sIv;
    /* Decision 263 — neither room is ever overwritten without the reader's
       say. A different room is one case. The other: this same room was joined
       with another on a different device and now has another lock (its spare
       key half differs), while this device has changes of its own — those
       could not be combined without the other lock's word, so it is asked
       the same way. */
    var lockMoved = spareHalf(R.keys) !== (L.syncedSpare !== undefined ? L.syncedSpare : spareHalf(L.keys));
    if (R.id !== L.id || (lockMoved && rIv !== lIv && (localMoved || roomOpen))) {
      clashFlag(true, remoteRoom); return { out: remoteRoom, changed: false };
    }
    clashFlag(false);
    if (rIv === lIv) { L.syncedIv = lIv; L.syncedSpare = spareHalf(R.keys); return { out: mine, changed: false }; }
    if (localMoved && !remoteMoved) return { out: mine, changed: true, iv: lIv };
    if (roomOpen && roomKey) {
      // Open right now: combined at once, sealed afresh, and sent up next time.
      L.incoming = remoteRoom; L.syncedIv = rIv; L.syncedSpare = spareHalf(R.keys);
      roomTakeIncoming(L).then(function (ch) { if (ch) { roomLastSealed = ''; roomPersist(); } });
      return { out: remoteRoom, changed: false };
    }
    if (remoteMoved && !localMoved) {
      if (lockMoved) sy.note = 'Your room was joined with another room on your other device. It now opens with the word (or spare key) of the lock kept there. Knock at your verse as before.';
      L.keys = R.keys; L.vault = R.vault; L.lockVault = R.lockVault;
      L.rev = R.rev; L.at = R.at; L.locksStale = true; L.syncedIv = rIv; L.syncedSpare = spareHalf(R.keys);
      E.saveState(state);
      return { out: remoteRoom, changed: false };
    }
    // Both changed while apart. The letters can only be combined with the
    // letter key, so this waits for the next time the room is opened.
    L.incoming = remoteRoom; L.syncedIv = rIv; L.syncedSpare = spareHalf(R.keys);
    E.saveState(state);
    return { out: remoteRoom, changed: false };
  }

  function spareHalf(keys) { return (keys && keys.s && keys.s.d) || ''; }
  function clashFlag(on, blob) {
    var sy = syncState();
    if (on && blob) sy.clashBlob = blob;
    if (!on) sy.clashBlob = '';
    if (!!sy.roomClash === !!on) return;
    sy.roomClash = !!on;
    setTimeout(roomStatusLine, 0);
  }

  // ---- what the reader sees ----
  function agoText(ms) {
    var s = Math.max(0, Math.round((Date.now() - ms) / 1000));
    if (s < 45) return 'just now';
    var m = Math.round(s / 60);
    if (m < 60) return m + (m === 1 ? ' minute ago' : ' minutes ago');
    var h = Math.round(m / 60);
    if (h < 24) return h + (h === 1 ? ' hour ago' : ' hours ago');
    var d = Math.round(h / 24);
    return d + (d === 1 ? ' day ago' : ' days ago');
  }
  var syncAcctShown = false;
  function paintSync() {
    var box = $('syncSetting');
    if (!box || !state) return;
    var sy = syncState();
    box.style.display = syncAvailable() ? '' : 'none';
    if ($('syncInvite')) $('syncInvite').style.display = (syncAvailable() && !sy.on) ? '' : 'none';
    if (!syncAvailable()) return;
    $('syncOff').style.display = sy.on ? 'none' : '';
    $('syncOnBox').style.display = sy.on ? '' : 'none';
    // v1.1.6, Decision 259 — the account name behind View; tap again hides it.
    $('syncWho').textContent = 'Sync is on';
    $('syncView').style.display = sy.email ? '' : 'none';
    $('syncView').textContent = syncAcctShown ? 'Hide' : 'View';
    $('syncAcct').textContent = sy.email ? ('Google account: ' + sy.email) : '';
    $('syncAcct').style.display = (syncAcctShown && sy.email) ? '' : 'none';
    var line = '';
    if (sy.busy) line = 'Syncing…';
    else if (sy.err === 'auth') line = 'Sync is waiting for you to sign in to Google again. Tap Sync now.';
    else if (sy.err === 'net') line = 'No connection just now. Your reading is safe here, and goes up when the connection is back.';
    else if (sy.err === 'newer') line = 'The copy in your Drive was made by a newer DrawNigh. Update this one, and sync carries on.';
    else if (sy.err === 'other') line = 'Google did not answer as expected. Your reading is safe here; sync tries again next time.';
    else if (sy.last) line = 'Last synced: ' + agoText(sy.last) + '.';
    else line = 'Not synced yet.';
    $('syncLast').textContent = line;
    var hasRoom = !!(state.room && (E.roomIsLocked(state.room) || state.room.sealed));
    $('syncRoomRow').style.display = hasRoom ? '' : 'none';
    $('setSyncRoom').checked = !!sy.room;
    $('syncRoomNote').style.display = (hasRoom && sy.room) ? '' : 'none';
    var extra = sy.note || '';
    if (sy.roomClash) extra = (extra ? extra + ' ' : '') + 'Your sync holds another room. Neither room has been changed — choose what to do under The Secret Place.';
    else if (sy.roomWaits && !state.room) extra = (extra ? extra + ' ' : '') + 'Your room is kept in your sync. You can bring it to this device under The Secret Place.';
    $('syncNote').textContent = extra;
  }
  // Decision 249 — on first open, the offer. "Yes, back it up" is the
  // highlighted choice; "Not now" leaves it off, and the same offer stays in
  // Settings. Shown once.
  var offerTries = 0;
  function maybeOfferSync() {
    var sy = syncState();
    if (!syncAvailable() || sy.on || sy.asked) return;
    /* never two at once. v1.1.7 — found when sync opened: a new reader's first
       open always has another box up (the setup, the verse of the day), so the
       offer was skipped for good. It now waits for that box to close. */
    // v1.1.8 — an open sheet (Tithe of the Day, Badges…) is a box too.
    if (document.querySelector('.overlay.show, .sheet.show')) {
      if (++offerTries < 150) setTimeout(maybeOfferSync, 2000);
      return;
    }
    $('syncAskOverlay').classList.add('show');
  }
  function syncTurnOn() {
    var sy = syncState();
    sy.asked = true;
    $('syncAskOverlay').classList.remove('show');
    var go = function () {
      sy.turningOn = true; sy.silentFail = 0; E.saveState(state);
      if (!IS_EXT) { DRIVE.signIn({ silent: false, choose: true }); return; }   // the page leaves for Google
      $('syncNote').textContent = 'A Google sign-in has opened in a new tab.';
      DRIVE.signIn({ silent: false, choose: true }).then(syncSignedIn);
    };
    if (IS_EXT && !syncAllowed) {
      // v1.1.6, Decision 258 — the plain line first; its button is the tap
      // Firefox's own question is asked inside (Decision 243).
      dcExplain('sync', function (yes) {
        if (!yes) { $('syncNote').textContent = 'Sync was not turned on. Nothing was changed.'; paintSync(); return; }
        extAsk(['https://www.googleapis.com/*']).then(function (ok) {
          if (ok === false) { sy.turningOn = false; $('syncNote').textContent = 'Sync needs Firefox\u2019s permission to reach Google Drive. Nothing was changed.'; paintSync(); return; }
          syncAllowed = true;
          go();
        });
      });
      return;
    }
    if (IS_EXT) {
      // Firefox's own question first, inside the same tap (Decision 243).
      extAsk(['https://www.googleapis.com/*']).then(function (ok) {
        // null: this Firefox could not ask; the reader's own tap on "Turn on
        // sync", after the explanation above it, is the consent.
        if (ok === false) { sy.turningOn = false; $('syncNote').textContent = 'Sync needs Firefox’s permission to reach Google Drive. Nothing was changed.'; paintSync(); return; }
        go();
      });
      return;
    }
    go();
  }
  function syncSignedIn(r) {
    var sy = syncState();
    if (r && r.ok) {
      if (sy.turningOn) { sy.on = true; sy.dirty = true; sy.dirtyN = (sy.dirtyN || 0) + 1; }
      sy.turningOn = false; sy.err = ''; sy.silentFail = 0; sy.note = '';
      E.saveState(state);
      paintSync();
      if (sy.after === 'remove') { sy.after = ''; syncRemoveCopy(); return; }
      runSync('first');
      return;
    }
    var was = sy.turningOn;
    sy.turningOn = false;
    if (sy.after === 'remove') { sy.after = ''; $('syncNote').textContent = 'Google did not sign in, so the copy in your Drive was not removed. You can delete it from Google Drive → Settings → Manage apps → DrawNigh.'; }
    else if (was) $('syncNote').textContent = 'Google did not finish the sign-in, so sync was not turned on. Nothing was changed.';
    E.saveState(state); paintSync();
  }
  // Decision 242 — turning it off offers to remove the Drive copy.
  function syncTurnOff() {
    var sy = syncState();
    sy.on = false; sy.busy = false; sy.dirty = false;
    E.saveState(state); paintSync();
    $('syncOffNote').textContent = '';
    $('syncOffOverlay').classList.add('show');
  }
  function syncRemoveCopy() {
    var sy = syncState();
    $('syncOffNote').textContent = 'Removing…';
    DRIVE.hasToken().then(function (has) {
      if (!has) {
        if (IS_EXT) return DRIVE.signIn({ silent: true, hint: sy.email || '' }).then(function (r) { return !!(r && r.ok); });
        // The website must hop to Google first; the removal finishes on return.
        sy.after = 'remove'; E.saveState(state);
        DRIVE.signIn({ silent: true, hint: sy.email || '' });
        return new Promise(function () {});
      }
      return true;
    }).then(function (ok) {
      if (!ok) throw new Error('auth');
      return DRIVE.remove(sy.fileId || null);
    }).then(function () {
      return DRIVE.forget();
    }).then(function () {
      state.sync = { on: false, room: false, asked: true, preview: sy.preview };
      E.saveState(state);
      $('syncOffOverlay').classList.remove('show');
      paintSync();
      $('syncNote').textContent = 'Removed. DrawNigh has left nothing in your Google Drive.';
    }, function () {
      $('syncOffNote').textContent = 'It could not be removed just now. You can delete it any time from Google Drive → Settings → Manage apps → DrawNigh.';
    });
  }
  function syncLeaveCopy() {
    var sy = syncState();
    DRIVE.forget();
    state.sync = { on: false, room: false, asked: true, preview: sy.preview };
    E.saveState(state);
    $('syncOffOverlay').classList.remove('show');
    paintSync();
    $('syncNote').textContent = 'Sync is off. Your copy stays in your Drive until you remove it.';
  }
  // At start: the answer from Google if the website has just come back, then
  // a first pass, or the offer.
  function syncBoot(back) {
    if (!DRIVE) return;
    var sy = syncState();
    paintSync();
    if (back && back.error === 'state') back = null;     // not this device's sign-in: nothing to do
    if (back && back.ok) { syncSignedIn({ ok: true }); return; }
    if (back && back.error) {
      if (back.silent) {
        sy.silentFail = Date.now(); sy.err = 'auth';
        if (sy.after === 'remove') { syncSignedIn({ error: back.error }); return; }
        E.saveState(state); paintSync();
      } else {
        syncSignedIn({ error: back.error });
      }
      return;
    }
    if (syncOn()) runSync('open');
    else setTimeout(maybeOfferSync, 1500);
  }
  var lastResume = 0;
  function syncWake() {
    if (!syncOn()) return;
    var sy = syncState();
    if (sy.dirty || !sy.last || Date.now() - sy.last > 60000) {
      if (Date.now() - lastResume < 5000) return;
      lastResume = Date.now();
      runSync('resume');
    }
  }

  /* ============================================================
     v1.1.8 — Tithe of the Day (Decisions 274–331, 335–336)
     The counting rules live in engine.js. This is the screen, the clocks
     that feed it, and the few places the rest of the app hands it seconds.
     ============================================================ */
  var tLastTouch = Date.now(), tLastTick = Date.now(), tPending = 0, tHeld = 0;
  var tMedit = false, tMeditAt = 0, tStillAt = 0, tTickT = null, tFlushAt = Date.now(), tAwayChimed = false;
  var T_IDLE = 120000;           // a ⏳ sitting untouched this long is held until somebody answers
  var T_STILL = 30 * 60000;      // 279 — "Still with the Word?" after half an hour
  var T_STILL_WAIT = 60000;      // and a minute to answer
  var T_INBOX = 'drawnigh-tithe-inbox';

  function tOn() { return !!(state && state.tithe && state.tithe.on); }
  function tSheetOpen() { return $('titheSheet').classList.contains('show'); }
  function tReadScreen() { var s = $('screen-read'); return !!(s && s.classList.contains('active')); }

  // Every touch is a sign somebody is there.
  function tTouch() {
    tLastTouch = Date.now();
    if (tHeld) { tPending += tHeld; tHeld = 0; }       // a meditation confirmed by a touch
  }

  /* v1.1.8 test sitting, Decisions 337–339 — reading counts by the verse,
     not by the clock. Each verse moved past with Next is one stone (see
     tStoneForVerse); the screen merely being open counts nothing. Time on a
     verse counts only while ⏳ is running, until Stop. And while the away
     timer runs, nothing else counts: the phone is meant to be set down. */
  function tAwayRunning(now) { return !!(state.tithe.awayRun && E.titheAwayLeft(state, now) > 0); }
  function tTick() {
    var now = Date.now(), dt = now - tLastTick;
    tLastTick = now;
    if (!tOn()) return;
    if (dt <= 0 || dt > 2500) dt = 0;
    var showing = !document.hidden && tReadScreen() && !!current;
    // 344 — while 🙏 is counting down, the prayer carries this time; ⏳ adds
    // nothing, so the same minute is never given twice.
    if (tMedit && showing && dt && !tAwayRunning(now) && !E.prayRunning(state)) {
      if (now - tLastTouch < T_IDLE) tPending += dt;
      else tHeld += dt;                                  // 278 — kept aside until somebody answers
    }
    if (tMedit && !tStillAt && now - tLastTouch >= T_STILL) {
      tStillAt = now; $('stillOverlay').classList.add('show');
    }
    if (tStillAt && now - tStillAt >= T_STILL_WAIT) tStillNo();
    // The away timer ends itself.
    if (state.tithe.awayRun && E.titheAwayLeft(state, now) <= 0) tAwayFinish(true);
    if (E.prayStale(state, now)) endPray();             // v1.1.10, 394 — midnight passed
    if (tPending >= 15000 || (tPending && now - tFlushAt > 15000)) tFlush();
    if (tSheetOpen()) tPaintLive();
    if (tMedit) tPaintMedit();                           // 341 — the count-up moves every second
    tPaintNext();                                        // 345
    if (now % 5000 < 1000) { tPaintChip(); tPaintMedit(); }
  }
  // 337 — one stone for a verse moved past with Next, given only if the verse
  // was in front of the reader as long as it takes to read: about a second for
  // every four words, never under 2 nor over 8 — the browsing card's own rule.
  // Next is never held back here; a verse skipped past simply adds no stone.
  function tReadMs(ref) {
    var t = '';
    try { t = BIBLE[ref[0]][1][ref[1]][ref[2]] || ''; } catch (e) {}
    var words = String(t).split(/\s+/).filter(Boolean).length;
    return Math.max(2, Math.min(8, Math.round(words / 4))) * 1000;
  }
  function tStoneForVerse(cur) {
    if (!tOn() || !cur || !cur.at) return;
    var now = Date.now();
    if (tAwayRunning(now)) return;                       // 339
    if (E.prayRunning(state)) return;                    // 344 — the prayer already carries it
    if (now - cur.at < tReadMs(cur.ref)) return;
    E.titheAdd(state, 'r', 5, now);
    tPaintChip();                                        // 347 — the stone shows at once
  }
  // 345 — Next shows how many seconds are left before it earns a stone
  // ("Next › 5"). It is never held back; at 0 the number goes, and that
  // Next gives the stone. No number when no stone can come (Tithe off,
  // away timer, 🙏 running, or the verse already counted).
  var tNextT = null;
  function tStoneWait(now) {
    if (!tOn() || !current || current.counted || !current.at || view) return 0;   // a look back counts nothing
    if (tAwayRunning(now) || E.prayRunning(state)) return 0;
    return Math.max(0, tReadMs(current.ref) - (now - current.at));
  }
  function tPaintNext() {
    var b = $('btnNext');
    if (!b) return;
    clearTimeout(tNextT); tNextT = null;
    var left = Math.max(tStoneWait(Date.now()), planHoldLeft(Date.now()));
    if (left > 0) {
      var n = String(Math.ceil(left / 1000)), w = b.querySelector('.next-wait');
      if (!w) {
        b.textContent = 'Next › ';
        w = document.createElement('span'); w.className = 'next-wait'; b.appendChild(w);
      }
      if (w.textContent !== n) w.textContent = n;
      tNextT = setTimeout(tPaintNext, (left % 1000) || 1000);
    } else if (b.textContent !== 'Next ›') b.textContent = 'Next ›';
  }
  function tFlush() {
    tFlushAt = Date.now();
    if (!tPending || !tOn()) { tPending = 0; return; }
    var now = Date.now();
    E.titheAddSpan(state, 'r', now - tPending, now);
    tPending = 0;
    save();
    tPaintChip();
  }
  function tStillYes() {
    $('stillOverlay').classList.remove('show'); tStillAt = 0; tTouch();
  }
  function tStillNo() {
    $('stillOverlay').classList.remove('show'); tStillAt = 0;
    tHeld = 0; tMedit = false; tMeditAt = 0; tPaintMedit(); tFlush();
  }

  // 278 — stay with one verse.
  function tToggleMedit() {
    tTouch();
    tMedit = !tMedit;
    tMeditAt = tMedit ? Date.now() : 0;
    if (!tMedit) { tHeld = 0; tFlush(); }
    tPaintMedit();
  }
  // 341 — while running, ⏳ counts up (0:01, 0:02…) so the time stayed is seen;
  // the 🙏 timer at the other end of the row counts down.
  function tPaintMedit() {
    var b = $('btnMedit');
    b.style.display = 'none';                 // 381 — removed in 1.1.10; the 📖 switch comes in 1.1.11
    b.classList.toggle('medit-on', tMedit);
    if (tMedit) {
      var s = Math.max(0, Math.floor((Date.now() - (tMeditAt || Date.now())) / 1000));
      var up = s >= 3600 ? Math.floor(s / 3600) + ':' + ('0' + Math.floor(s % 3600 / 60)).slice(-2) + ':' + ('0' + s % 60).slice(-2)
                         : Math.floor(s / 60) + ':' + ('0' + s % 60).slice(-2);
      b.textContent = '⏳ ' + up + ' · Stop';
    } else b.textContent = '⏳';
    b.title = tMedit ? 'Stop staying with this verse' : 'Stay with this verse — the time counts until you tap Stop';
  }

  // The 🙏 timer hands over what was prayed, when it ends or is stopped.
  function tCreditPray(ranOut) {
    if (!tOn() || !state.prayRun) return;
    var r = state.prayRun, now = Date.now();
    var total = (r.total || 0) * 1000;
    var left = ranOut ? 0 : E.prayLeftMs(state, now);
    var given = Math.max(0, total - left);
    var end = ranOut && r.endsAt ? Math.min(now, r.endsAt) : now;
    if (given > 0) E.titheAddSpan(state, 'p', end - given, end);
  }

  // ---------- Away timer ----------
  /* v1.1.10 (393, item 3) — the away timer's chime with the screen off.
     Both: the screen is kept awake while it runs (as the 🙏 timer), AND, in
     the add-on, a Firefox notification is booked for its end as a backup for
     a screen locked by hand. Never a double ring: whichever comes first marks
     the bell as rung, and the other stays quiet. The website gets the
     screen-awake part only. */
  var BELL_RANG = 'drawnigh-bell-rang';
  function bellBook(id, end, title, msg) {
    if (!IS_EXT || !XAPI) return;
    try { XAPI.runtime.sendMessage({ type: 'dnBell', id: id, end: end, title: title, msg: msg }); } catch (e) {}
  }
  function bellCancel(id) {
    if (!IS_EXT || !XAPI) return;
    try { XAPI.runtime.sendMessage({ type: 'dnBellClear', id: id }); } catch (e) {}
  }
  // Calls ring() only if the notification has not already sounded for this end.
  function bellRing(id, end, ring) {
    if (!IS_EXT || !XAPI || !XAPI.storage) { ring(); return; }
    var done = false;
    function take(o) {
      if (done) return; done = true;
      var m = (o && o[BELL_RANG]) || {};
      if (m[id] && m[id].end === end) return;            // the notification rang it
      m[id] = { end: end, by: 'page' };
      var w = {}; w[BELL_RANG] = m;
      try { XAPI.storage.local.set(w); } catch (e) {}
      ring();
    }
    try { var r = XAPI.storage.local.get(BELL_RANG, take); if (r && r.then) r.then(take, function () { take(null); }); }
    catch (e) { take(null); }
  }
  function awayNotifyAsk() {
    if (!IS_EXT || !XAPI || !XAPI.permissions || state.settings.awayNotifyAsked) return;
    state.settings.awayNotifyAsked = true;
    try { XAPI.permissions.request({ permissions: ['notifications'] }).catch(function () {}); } catch (e) {}
  }
  function tAwayGo(secs) {
    if (state.tithe.awayRun) return;
    awayNotifyAsk();                                     // from the tap itself, once
    E.titheAwayStart(state, secs);
    state.tithe.lastAway = state.tithe.awayRun.dur;
    tAwayChimed = false;
    var run = state.tithe.awayRun;
    bellBook('away', run.start + run.dur * 1000, 'Time away is done', 'Tithe of the Day \u2014 your time with God is counted.');
    save(); renderTithe();
    holdScreen();
  }
  function tAwayFinish(ranOut) {
    var run = state.tithe.awayRun, end = run ? run.start + run.dur * 1000 : 0;
    E.titheAwayEnd(state);
    if (ranOut) bellRing('away', end, function () { chime(true); });
    else bellCancel('away');
    releaseScreen();
    save(); tPaintChip();
    if (tSheetOpen()) {
      renderTithe();
      if (ranOut) $('titheAwayAgain').style.display = '';
    }
  }

  // ---------- The browsing card's inbox (add-on) ----------
  function tFoldInbox() {
    if (!IS_EXT || !XAPI || !XAPI.storage) return;
    // v1.1.10 (393, item 1) — a card prayer left by a page that closed is given
    // here too, up to the moment the page closed.
    try {
      var cp = XAPI.storage.local.get('drawnigh-card-pray');
      if (cp && cp.then) cp.then(function (o) {
        var m = (o && o['drawnigh-card-pray']) || {}, changed = false, gave = false;
        for (var id in m) {
          var x = m[id]; if (!x || !x.closed) continue;
          var end = Math.min(x.end, x.closed);
          if (end - x.start >= 1000 && tOn()) { E.titheAddSpan(state, 'p', x.start, end); gave = true; }
          delete m[id]; changed = true;
        }
        if (changed) XAPI.storage.local.set({ 'drawnigh-card-pray': m });
        if (gave) { save(); tPaintChip(); if (tSheetOpen()) renderTithe(); }
      }, function () {});
    } catch (e) {}
    try {
      var res = XAPI.storage.local.get(T_INBOX, function (o) { take(o); });
      if (res && res.then) res.then(take);
    } catch (e) {}
    var done = false;
    function take(o) {
      if (done) return; done = true;
      var items = o && o[T_INBOX];
      if (!items || !items.length) return;
      var clear = {}; clear[T_INBOX] = [];
      XAPI.storage.local.set(clear);
      if (E.titheFold(state, items)) { save(); tPaintChip(); if (tSheetOpen()) renderTithe(); }
    }
  }

  // ---------- Painting ----------
  function tPaintChip() {
    var c = $('badgeTithe');
    if (!tOn()) { c.style.display = 'none'; return; }
    var d = E.titheToday(state), tgt = E.titheTarget(state);
    var st = Math.floor(d.t / 5), ts = Math.max(1, Math.floor(tgt / 5));
    c.style.display = '';
    if (state.settings.stoneShow === 'stones') {
      c.textContent = d.t >= tgt ? '⏳ ' + st + ' stone' + (st === 1 ? '' : 's') + ' ✓'
                                 : '⏳ ' + st + ' of ' + ts + ' stone' + (ts === 1 ? '' : 's');
    } else {
      c.textContent = '⏳ ' + E.titheStoneText(d.t) + (d.t >= tgt ? ' ✓' : '');
    }
    c.classList.toggle('kept', d.t >= tgt);
  }
  function tDotWanted() {
    if (!state.tithe) return false;
    var t = state.tithe;
    if (!t.asked) return true;                              // 327 — until yes or no
    if (!t.on) return false;
    if (t.offer || t.ck.due || t.resume) return true;
    var tt = E.titheTitles(state);
    return !!(tt.lastWeek && tt.lastWeek !== t.seen);       // 313 — a new title, found quietly
  }
  /* 402 — the week so far, from 6pm Saturday. F13 (1.1.10 rebuild): in
     testing the line never showed. It was painted LAST in renderTithe, so
     anything that failed above it on a real reader's data left it blank.
     It is now painted first, on its own, with the live numbers, and a
     failure here cannot take anything else down (nor anything else this). */
  function tPaintWeek() {
    var el = $('titheWeek');
    if (!el) return;
    try {
      var wk = E.titheWeekSoFar(state);
      var secs = wk.secs + Math.floor(tPending / 1000);
      el.textContent = wk.days
        ? 'This week: ' + wk.kept + ' of ' + wk.days + (wk.days === 1 ? ' day' : ' days') + ' tithed \u00b7 ' + E.titheShowText(state, secs)
        : 'This week: just begun \u00b7 ' + E.titheShowText(state, secs);
    } catch (e) {
      el.textContent = 'This week: —';
      try { console.warn('DrawNigh: week line', e); } catch (e2) {}
    }
  }
  function tPaintLive() {
    tPaintWeek();
    var d = E.titheToday(state), tgt = E.titheTarget(state);
    var shownT = d.t + Math.floor(tPending / 1000);
    $('titheStonesToday').textContent = E.titheStoneText(shownT);
    $('titheTimeToday').textContent = E.titheTimeText(shownT);
    var frac = Math.min(1, shownT / Math.max(1, tgt));
    $('titheRingFg').style.strokeDashoffset = String(326.7 * (1 - frac));
    document.querySelector('#titheSheet .tithe-ring').classList.toggle('kept', shownT >= tgt);
    var n = $('titheNudge');
    if (shownT < tgt) { n.textContent = 'One more stone.'; n.className = 'tithe-nudge'; }
    else if (shownT > E.TITHE_FULL) { n.textContent = 'Tithe kept ✓ · Freewill offering: ' + E.titheTimeText(shownT - E.TITHE_FULL); n.className = 'tithe-nudge kept'; }
    else { n.textContent = 'Tithe kept ✓'; n.className = 'tithe-nudge kept'; }
    $('titheSplit').textContent = 'Reading ' + E.titheTimeText(d.r + Math.floor(tPending / 1000)) +
      ' · Prayer ' + E.titheTimeText(d.p) + ' · Away ' + E.titheTimeText(d.a);
    var run = state.tithe.awayRun;
    $('titheAwayPick').style.display = run ? 'none' : '';
    $('titheAwayLive').style.display = run ? '' : 'none';
    if (run) {
      var left = Math.ceil(E.titheAwayLeft(state) / 1000);
      $('titheAwayLeft').textContent = fmt(left);
      $('titheAwayAgain').style.display = 'none';
    }
  }
  function tAsk(text, btns) {
    $('titheAsk').style.display = '';
    // Built from pieces, never from markup: a {b:'…'} piece is shown bold.
    var tx = $('titheAskText'); tx.textContent = '';
    [].concat(text).forEach(function (pc) {
      if (pc && typeof pc === 'object') { var bb = document.createElement('b'); bb.textContent = pc.b; tx.appendChild(bb); }
      else tx.appendChild(document.createTextNode(pc));
    });
    var box = $('titheAskBtns'); box.textContent = '';
    btns.forEach(function (b) {
      var el = document.createElement('button');
      el.className = 'small-btn' + (b.gold ? ' gold' : '');
      el.textContent = b.label;
      el.onclick = function () { b.go(); save(); if (!b.stay) renderTithe(); updateDots(); tPaintChip(); };
      box.appendChild(el);
    });
  }
  /* v1.1.8 test sitting, F9 — coming back is not starting out. Somebody who
     turned it off once sees what is kept, and "Carry on", not the words for a
     first beginning. */
  function tPaintWelcome() {
    var t = state.tithe;
    var back = !!(t.dd || (t.days && Object.keys(t.days).length) || (t.years && Object.keys(t.years).length));
    $('titheIntroStart').style.display = back ? 'none' : '';
    $('titheIntroBack').style.display = back ? '' : 'none';
    if (back) {
      var y = E.titheYear(state, E.todayStr().slice(0, 4));
      var b = $('titheIntroBack'); b.textContent = '';
      b.appendChild(document.createTextNode('Welcome back. Everything you have given is kept — '));
      var k = document.createElement('b'); k.textContent = E.titheStoneText(y.t); b.appendChild(k);
      b.appendChild(document.createTextNode(' this year — and your target is still '));
      var g = document.createElement('b'); g.textContent = E.titheStoneText(t.target); b.appendChild(g);
      b.appendChild(document.createTextNode('. Carry on from here.'));
    }
    $('titheBegin').textContent = back ? 'Carry on' : 'Begin with one stone';
  }
  function renderTithe() {
    var t = state.tithe;
    $('titheOffBox').style.display = t.on ? 'none' : '';
    $('titheOnBox').style.display = t.on ? '' : 'none';
    if (!t.on) { tPaintWelcome(); return; }
    tPaintLive();
    var tgt = E.titheTarget(state);
    $('titheTargetText').textContent = E.titheStoneText(tgt);
    $('titheTargetTime').textContent = '(' + E.titheTimeText(tgt) + ')';
    var sn = $('titheSeasonNote');
    if (t.season && t.season.until >= E.todayStr()) {
      sn.style.display = '';
      sn.textContent = 'A lighter season until ' + longDate(t.season.until) + ': one stone a day, and your target of ' +
        E.titheStoneText(t.target) + ' waits for you.';
    } else sn.style.display = 'none';

    // One question at a time: the end of a season, the check-in, an offer.
    $('titheAsk').style.display = 'none';
    if (t.resume) {
      tAsk('Your lighter season has come to its end. Ready to pick up where you were?', [
        { label: 'Yes, carry on', gold: true, go: function () { E.titheResume(state, true); } },
        { label: 'One more week', go: function () { E.titheResume(state, false); } }
      ]);
    } else if (t.ck.due) {
      tAsk('Life may be pulling at you. What’s happening?', [
        { label: 'Busy season', stay: true, go: function () { tSeasonPick('busy'); } },
        { label: 'Unwell or resting', stay: true, go: function () { tSeasonPick('unwell'); } },
        { label: 'I just drifted', go: function () {
            E.titheCheckin(state, 'drift'); toastVerse('Draw nigh to God, and he will draw nigh to you. Start again today — one stone is enough.', 'James 4:8');
          } },
        { label: 'Skip', go: function () { E.titheCheckin(state, 'skip'); } }
      ]);
    } else if (t.offer) {
      var o = t.offer;
      if (o.k === 'up') {
        tAsk(['This week you gave God about ', { b: E.titheTimeText(o.s, true) }, ' a day. Raise your daily tithe to that?'], [
          { label: 'Yes', gold: true, go: function () { E.titheOfferAnswer(state, true); } },
          { label: 'Not now', go: function () { E.titheOfferAnswer(state, false); } }
        ]);
      } else {
        tAsk(['You showed up, week after week. That’s what matters. Set your daily tithe where you are — ',
              { b: E.titheTimeText(o.s, true) }, ' — and grow from there?'], [
          { label: 'Yes', gold: true, go: function () { E.titheOfferAnswer(state, true); } },
          { label: 'No, keep my target', go: function () { E.titheOfferAnswer(state, false); } }
        ]);
      }
    }

    // The week.
    var tt = E.titheTitles(state);
    if (!tt.lastWeek) {
      $('titheTitleNow').textContent = 'Your first title comes on Saturday at 6pm';
      $('titheTitleNote').textContent = '';
    } else {
      $('titheTitleNow').textContent = tt.current ? tt.current.name : E.TITHE_WAITING;
      var nx = E.titheNextTitle(tt.lastAvg);
      $('titheTitleNote').textContent = 'Week to ' + longDate(tt.lastWeek) + ': about ' + E.titheTimeText(tt.lastAvg, true) + ' a day.' +
        (nx ? ' ' + E.titheTimeText(nx.s - tt.lastAvg, true) + ' more a day to ' + nx.name + '.' : '');
    }
    $('titheTitleHigh').textContent = tt.highest ? 'Highest: ' + tt.highest.name : '';
    var tl = $('titheTitleList'); tl.textContent = '';
    E.TITHE_TITLES.slice().reverse().forEach(function (x) {
      var n = tt.counts[x.id] || 0;
      var row = tRow2(x.name, E.titheTimeText(x.s) + (n ? ' · ×' + n : ''), !n);
      tl.appendChild(row);
    });
    t.seen = tt.lastWeek;

    // The year.
    var year = E.todayStr().slice(0, 4), y = E.titheYear(state, year);
    $('titheBag').textContent = E.titheStoneText(y.t);
    $('titheBagTime').textContent = E.titheTimeText(y.t) + ' with God in ' + year +
      (y.free ? ' · freewill ' + E.titheTimeText(y.free) : '');
    var yl = $('titheYears'); yl.textContent = '';
    E.titheYearList(state).forEach(function (yy) {
      if (yy === year) return;
      var r = E.titheYear(state, yy), row = tRow2(yy, E.titheStoneText(r.t), false);
      yl.appendChild(row);
    });

    // 325 — the mirror.
    var d = E.titheToday(state);
    $('titheMirror').textContent = d.ps ? 'Today you read ' + d.pv + ' of ' + d.ps + ' popup verse' + (d.ps === 1 ? '' : 's') + '.'
                                        : 'No verse cards yet today.';

    // Settings.
    $('titheAuto').checked = !!t.auto;
    $('titheAwayOn').checked = !!t.awayOn;
    $('titheAwayBox').style.display = t.awayOn ? '' : 'none';
    $('titheStoneBtn').checked = !!state.settings.stoneBtn;
    $('titheOpenCard').checked = !!state.settings.openCard;
    $('titheStoneShow').value = state.settings.stoneShow === 'stones' ? 'stones' : 'rocks';
    $('titheRemM').value = t.rem.m; $('titheRemN').value = t.rem.n;
    $('titheRemOn').checked = !!t.rem.on;
  }
  function tRow2(left, right, dimLeft) {
    var row = document.createElement('div'), a1 = document.createElement('span'), a2 = document.createElement('span');
    a1.textContent = left; if (dimLeft) a1.className = 'dim';
    a2.textContent = right; a2.className = 'dim';
    row.appendChild(a1); row.appendChild(a2);
    return row;
  }
  function tSeasonPick(why) {
    tAsk('How long a lighter season? One stone a day, and nothing you have built is lost.', [
      { label: '1 week', go: function () { E.titheCheckin(state, why, 1); } },
      { label: '2 weeks', go: function () { E.titheCheckin(state, why, 2); } }
    ]);
  }
  function openTithe() {
    closeMenu();
    tFlush();
    renderTithe();
    $('titheSheet').classList.add('show');
    save(); updateDots();
  }

  // ---------- Reminders (329) ----------
  function tRemSync() {
    if (!IS_EXT || !XAPI || !XAPI.runtime) return;
    try { XAPI.runtime.sendMessage({ type: 'dnRemind' }); } catch (e) {}
  }
  function tRemToggle(on) {
    var t = state.tithe;
    if (!on) { t.rem.on = false; save(); tRemSync(); $('titheRemNote').textContent = ''; return; }
    if (!XAPI || !XAPI.permissions || !XAPI.permissions.request) {
      $('titheRemOn').checked = false;
      $('titheRemNote').textContent = 'This Firefox cannot show reminders. The calendar button below works instead.';
      return;
    }
    var ask;
    try { ask = XAPI.permissions.request({ permissions: ['notifications'] }); } catch (e) { ask = null; }
    Promise.resolve(ask).then(function (granted) {
      if (!granted) {
        $('titheRemOn').checked = false;
        $('titheRemNote').textContent = 'Firefox was not allowed to show reminders. The calendar button below works instead.';
        return;
      }
      t.rem.on = true; save(); tRemSync();
      $('titheRemNote').textContent = 'Reminders on at ' + t.rem.m + ' and ' + t.rem.n + ', while Firefox is running.';
    }, function () {
      $('titheRemOn').checked = false;
      $('titheRemNote').textContent = 'This Firefox cannot show reminders. The calendar button below works instead.';
    });
  }
  // A calendar file with two daily reminders. The phone's own calendar keeps
  // them; DrawNigh never hears of them again.
  function tCalendar() {
    var t = state.tithe;
    function stamp(hm) {
      var d = new Date(), p = hm.split(':');
      d.setHours(+p[0], +p[1], 0, 0);
      return d.getFullYear() + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0') +
        'T' + String(d.getHours()).padStart(2, '0') + String(d.getMinutes()).padStart(2, '0') + '00';
    }
    function ev(id, hm, title) {
      return ['BEGIN:VEVENT', 'UID:drawnigh-tithe-' + id + '@counselofgod.org', 'DTSTAMP:' + stamp('00:00'),
        'DTSTART:' + stamp(hm), 'DURATION:PT15M', 'RRULE:FREQ=DAILY', 'SUMMARY:' + title,
        'DESCRIPTION:Tithe of the Day — one more stone.',
        'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + title, 'TRIGGER:PT0M', 'END:VALARM', 'END:VEVENT'].join('\r\n');
    }
    var ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Counsel of God International Outreach//DrawNigh//EN',
      ev('morning', t.rem.m, 'Morning with God'), ev('night', t.rem.n, 'Night with God'), 'END:VCALENDAR'].join('\r\n');
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' }));
    a.download = 'DrawNigh-reminders.ics';
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
  }

  function wireTithe() {
    ['pointerdown', 'keydown', 'wheel', 'touchmove', 'scroll'].forEach(function (ev) {
      document.addEventListener(ev, tTouch, { capture: true, passive: true });
    });
    $('badgeTithe').onclick = openTithe;
    $('miTithe').onclick = openTithe;
    $('titheClose').onclick = function () { $('titheSheet').classList.remove('show'); updateDots(); };
    $('titheBegin').onclick = function () {
      E.titheTurnOn(state); save(); renderTithe(); tPaintChip(); tPaintMedit(); updateDots();
    };
    $('titheNotNow').onclick = function () {
      state.tithe.asked = true; save(); updateDots();
      $('titheSheet').classList.remove('show');
    };
    $('titheOff').onclick = function () {
      tFlush(); state.tithe.on = false; save(); renderTithe(); tPaintChip(); tMedit = false; tMeditAt = 0; tPaintMedit(); updateDots();
    };
    $('btnMedit').onclick = function (e) { e.stopPropagation(); tToggleMedit(); };
    $('stillYes').onclick = tStillYes;
    $('stillNo').onclick = tStillNo;
    Array.prototype.forEach.call(document.querySelectorAll('[data-away]'), function (b) {
      b.onclick = function () { tAwayGo(parseInt(b.dataset.away, 10)); };
    });
    $('titheAwayOwnGo').onclick = function () {
      var m = parseInt($('titheAwayOwn').value, 10);
      if (!(m >= 1)) return;
      tAwayGo(Math.min(60, m) * 60);
    };
    $('titheAwayStop').onclick = function () { tAwayFinish(false); };
    $('titheAwayRound').onclick = function () {
      var last = state.tithe.lastAway || 900;
      tAwayGo(last);
    };
    $('titheAuto').onchange = function (e) { state.tithe.auto = !!e.target.checked; save(); };
    $('titheAwayOn').onchange = function (e) { state.tithe.awayOn = !!e.target.checked; save(); renderTithe(); };
    $('titheStoneBtn').onchange = function (e) { state.settings.stoneBtn = !!e.target.checked; save(); };
    $('titheOpenCard').onchange = function (e) { state.settings.openCard = !!e.target.checked; save(); };
    $('titheStoneShow').onchange = function (e) { state.settings.stoneShow = e.target.value; save(); tPaintChip(); renderTithe(); };
    $('titheRemM').onchange = function (e) { state.tithe.rem.m = e.target.value || '06:30'; save(); tRemSync(); };
    $('titheRemN').onchange = function (e) { state.tithe.rem.n = e.target.value || '21:30'; save(); tRemSync(); };
    $('titheRemOn').onchange = function (e) { tRemToggle(!!e.target.checked); };
    $('titheCal').onclick = tCalendar;
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) { tFlush(); return; }
      tLastTick = Date.now();
      if (state) { E.rollover(state); tFoldInbox(); tPaintChip(); updateDots(); }
    });
    if (IS_EXT && XAPI && XAPI.storage && XAPI.storage.onChanged) {
      XAPI.storage.onChanged.addListener(function (ch) {
        // Only a tab somebody is looking at folds the card's inbox in. A tab
        // left open in the background used to fold it and then write its own
        // older copy of the reading over everything else (F8, F13).
        if (ch[T_INBOX] && ch[T_INBOX].newValue && ch[T_INBOX].newValue.length && !document.hidden) tFoldInbox();
        if (ch[E.KEY] && ch[E.KEY].newValue) takeOutside(ch[E.KEY].newValue);
      });
    } else {
      // The website: another tab of DrawNigh writing the same reading.
      window.addEventListener('storage', function (ev) {
        if (ev.key !== E.KEY || !ev.newValue) return;
        try { takeOutside(JSON.parse(ev.newValue)); } catch (e) {}
      });
    }
    window.addEventListener('pagehide', tFlush);
  }
  /* v1.1.8 test sitting, F8 and F13 — one reading, many writers.
     The browsing card, the toolbar popup and a second DrawNigh tab all write
     the same stored reading. This tab used to keep its own copy in memory and
     write it back over theirs at its next save: the card's verses fell back
     (the card kept returning to the same verse), and seconds already given
     were taken away. Now a write that did not come from this tab is taken up
     here, at once, so this tab never writes an older copy over a newer one. */
  var ownW = {};
  (function () {
    var plain = E.saveState;
    E.saveState = function (st) {
      var out = plain.apply(E, arguments);
      if (st && st._w) {
        ownW[st._w] = Date.now();
        var cut = Date.now() - 600000;
        for (var k in ownW) if (ownW[k] < cut) delete ownW[k];
      }
      return out;
    };
  })();
  function takeOutside(fresh) {
    if (!state || !fresh || typeof fresh !== 'object') return;
    if (fresh._w && (ownW[fresh._w] || fresh._w === state._w)) return;   // our own write coming back
    fresh = JSON.parse(JSON.stringify(fresh));
    // The room: its letters live only in this tab's memory while it is open.
    // If nobody else changed them, they stay exactly as they are here. If
    // another tab did, this tab's open copy is shut so it cannot write over them.
    var mine = state.room;
    if (mine && fresh.room && roomKey && mine.entries !== undefined) {
      if ((fresh.room.rev || 0) === (mine.rev || 0) && fresh.room.vault === mine.vault) fresh.room = mine;
      else { roomForget(); roomOpen = false; $('roomSheet').classList.remove('show'); }
    } else if (mine && !fresh.room && roomKey) {
      fresh.room = mine;
    }
    /* v1.1.10, Decision 415 — "Not synced yet" stayed on after a sync had
       finished. The cause: a write from the card or another tab, taken up
       here, carried an older copy of this device's sync status, and the screen
       read that one. The newer status always stands now, and the line is
       painted again at once. */
    if (state.sync) {
      var fs = fresh.sync || {};
      if ((fs.last || 0) > (state.sync.last || 0)) { state.sync.last = fs.last; state.sync.err = fs.err || ''; }
      fresh.sync = state.sync;
    }
    if (state.api && state.api.outUntil && !(fresh.api && fresh.api.outUntil >= state.api.outUntil)) fresh.api = state.api;
    E.rollover(fresh);
    state = fresh;
    E.titheMigrate(state);
    paintSync();
    try { lwSnap = E.lwwTrack(lwSnap, state); } catch (e) {}
    // The verse on screen: if the card has read past it, show where the
    // reading now stands. Nothing is counted by this.
    if (!view && current && !current.counted) {
      var moved = false, r0 = current.ref;
      if (mode === 'plan') {
        var plan = state.activePlanId ? E.getPlan(state, state.activePlanId) : null;
        var gi = plan ? E.planNextIndex(plan) : -1;
        var nx = gi >= 0 ? E.indexToRef(gi) : null;
        moved = !nx || nx[0] !== r0[0] || nx[1] !== r0[1] || nx[2] !== r0[2];
      } else if (mode === 'book') {
        var p = E.bookPosition(state, currentBook);
        moved = r0[0] === currentBook && (p[0] !== r0[1] || p[1] !== r0[2]);
      }
      if (moved) { current = null; serveNext(); }
    }
    renderBadges();
    tPaintChip();
    if (tSheetOpen()) renderTithe();
    if ($('badgeSheet').classList.contains('show')) { renderBadgeSheet(); if (bShown != null) showBookCard(bShown); }
    updateDots();
  }
  function bootTithe() {
    E.titheMigrate(state);
    // A timer that ran out while DrawNigh was closed is settled now, quietly.
    if (state.tithe.awayRun && E.titheAwayLeft(state) <= 0) { E.titheAwayEnd(state); save(); }
    tFoldInbox();
    tPaintChip(); tPaintMedit();
    tTickT = setInterval(tTick, 1000);
  }

  function wire() {
    document.querySelectorAll('nav button').forEach(function (b) {
      b.onclick = function () { switchScreen(b.dataset.screen); };
    });
    document.querySelectorAll('.pill').forEach(function (p) {
      p.onclick = function () { mode = p.dataset.mode; setPills(); view = null; randTrail = []; randPos = -1; current = null; bibSaid = ''; cmpMode = 0; serveNext(); };
    });
    var bs = $('bookSelect');
    E.BOOKS.forEach(function (n, i) {
      var o = document.createElement('option'); o.value = i; o.textContent = n; bs.appendChild(o);
    });
    // v8: choosing a book resumes at its bookmark (same as the Books screen);
    // choosing a chapter jumps to its verse 1; choosing a verse jumps straight there.
    bs.onchange = function () { currentBook = parseInt(bs.value, 10); view = null; current = null; serveNext(); };
    // v1.0.4: Catch me up now opens from inside the ⋮ menu.
    $('miCatchUp').onclick = function () {
      closeMenu();
      if (state.activePlanId) openCatchUp(state.activePlanId);
    };
    $('chapSelect').onchange = function (e) {
      jumpTo(currentBook, parseInt(e.target.value, 10), 0);
    };
    $('verseSelect').onchange = function (e) {
      jumpTo(currentBook, parseInt($('chapSelect').value, 10), parseInt(e.target.value, 10));
    };

    /* Decision 418 — tap the Bible's name on the reference line and a list
       of all five opens. Choosing one changes what is being read NOW and holds
       until the app is closed (195); it never rewrites the saved setting. */
    function bibMenuOpen() {
      var m = $('bibMenu');
      while (m.firstChild) m.removeChild(m.firstChild);
      BIB_ORDER.forEach(function (id) {
        var btn = document.createElement('button');
        btn.className = 'menu-item' + (id === bibChosen() ? ' on' : '');
        var nm = document.createElement('b'); nm.textContent = BIB[id].name;
        var lg = document.createElement('span'); lg.className = 'bib-long'; lg.textContent = ' ' + BIB[id].long;
        btn.appendChild(nm); btn.appendChild(lg);
        btn.onclick = function (ev) {
          ev.stopPropagation();
          $('bibSheet').classList.remove('show');
          flipHold = (id === bibMain()) ? null : id;
          bibSaid = ''; voiceChoice = false; standNoted = '';
          if (BIB[id].api && !apiAllowed) apiAskPermission();
          if (audioOn && !BIB[id].voice) { stopAudio(''); voiceRefused(id); }
          repaintVerse();
          voiceFollowSwitch();
        };
        m.appendChild(btn);
      });
      // 417 — every citation is reachable from here: the credits in About.
      var cr = document.createElement('button');
      cr.className = 'menu-item quiet';
      cr.textContent = 'Copyright & credits \u203a';
      cr.onclick = function (ev) {
        ev.stopPropagation();
        $('bibSheet').classList.remove('show');
        switchScreen('settings');
        setTimeout(function () { try { $('credits').scrollIntoView({ block: 'center' }); } catch (e) {} }, 60);
      };
      m.appendChild(cr);
      $('bibSheet').classList.add('show');
    }
    $('btnFlip').onclick = function (e) { e.stopPropagation(); bibMenuOpen(); };
    $('bibClose').onclick = function (e) { e.stopPropagation(); $('bibSheet').classList.remove('show'); };
    $('bibSheet').onclick = function (e) { if (e.target === $('bibSheet')) $('bibSheet').classList.remove('show'); };
    // Decision 416 — the ⓘ gives the reason, on a tap.
    $('btnWhy').onclick = function (e) {
      e.stopPropagation();
      if (!shownTop || !shownTop.wanted) return;
      bibSaid = bibSaid ? '' : bibWhy(shownTop);
      paintNltLine(shownTop);
    };
    /* Decision 419 — ⇅ in three taps: Compare (main + reference), then All
       (every Bible he ticked), then back to normal. Moving on also ends it. */
    $('btnCompare').onclick = function (e) {
      e.stopPropagation();
      cmpMode = (cmpMode + 1) % 3;
      if (cmpMode && !apiAllowed && bibWanted().some(function (id) { return BIB[id].api; })) apiAskPermission();
      repaintVerse();
    };
    $('setTranslation').onchange = function (e) {
      state.settings.translation = BIB[e.target.value] ? e.target.value : 'kjv';
      if (BIB[state.settings.translation].api && !apiAllowed) apiAskPermission();
      flipHold = null;                           // the setting takes effect at once
      save();
      repaintVerse();
      voiceFollowSwitch();
    };
    $('setRefBible').onchange = function (e) {
      state.settings.refBible = BIB[e.target.value] ? e.target.value : 'kjv';
      save(); repaintVerse();
    };
    document.querySelectorAll('#setAllBibles input').forEach(function (i) {
      i.onchange = function () {
        var t = [];
        document.querySelectorAll('#setAllBibles input').forEach(function (j) { if (j.checked) t.push(j.value); });
        if (t.length < 2) { i.checked = true; return; }   // "All" means at least two
        state.settings.allBibles = t; save(); repaintVerse();
      };
    });
    // Decision 196.4 — when the connection returns, the chosen Bible loads and replaces the stand-in.
    window.addEventListener('online', bibTryAgain);
    document.addEventListener('visibilitychange', function () {
      if (!document.hidden) bibTryAgain();
    });

    $('btnNext').onclick = tryNext;                 // 386 — Plan mode holds until the countdown ends
    $('verseStage').onclick = tryNext;
    $('btnShare').onclick = function (e) { e.stopPropagation(); shareVerse(); };   // 395, 396
    // 397 — the chapter line opens the whole chapter (and must not move on).
    $('verseChapFoot').onclick = function (e) { e.stopPropagation(); openChapter(); };
    $('miChapter').onclick = function () { closeMenu(); switchScreen('read'); openChapter(); };
    $('chapClose').onclick = function (e) { e.stopPropagation(); closeChapter(); };
    $('chapNext').onclick = function (e) { e.stopPropagation(); chapNext(); };
    // 408 — text size
    $('setTextSmaller').onclick = function () { textSizeBy(-1); };
    $('setTextBigger').onclick = function () { textSizeBy(1); };
    // 361 — the chips are shortcuts: 🔥 to Badges, 🎯 to Plans (⏳ already opens Tithe).
    $('badgeStreak').onclick = function () { openBadges(); };
    $('badgePlan').onclick = function () { switchScreen('plans'); };
    // 409 — any touch is someone listening.
    document.addEventListener('pointerdown', listenTouched, true);
    voiceBusInit();
    $('btnPrev').onclick = goPrev;
    $('btnFav').onclick = function () {
      if (!current) return;
      var r = current.ref;
      var on = E.toggleFavorite(state, r[0], r[1], r[2]);
      $('btnFav').classList.toggle('on', on);
      if (on) keepWords(r); else dropWords(r);   // 355
      save(); maybeMarkHint();
    };
    // v1.0.9 — ⚡ a verse that arrested him. Independent of ♥: starred in March
    // and struck in July loses neither event.
    $('btnGem').onclick = function () {
      if (!current) return;
      var r = current.ref;
      var on = E.toggleGem(state, r[0], r[1], r[2]);
      $('btnGem').classList.toggle('on', on);
      if (on) keepWords(r); else dropWords(r);   // 355
      save(); maybeMarkHint();
    };
    document.querySelectorAll('[data-gemfilter]').forEach(function (p) {
      p.onclick = function () {
        gemFilter = p.dataset.gemfilter;
        document.querySelectorAll('[data-gemfilter]').forEach(function (q) {
          q.classList.toggle('on', q === p);
        });
        renderFavs();
      };
    });
    // v1.0.9, Decision 90 — each heading opens its own full ladder.
    $('bRank').onclick = function () { openTierLadder('rank'); };
    $('repairStones').onclick = function () { repairDo('stones'); };
    $('repairKing').onclick = function () { repairDo('king'); };
    $('bStreakName').onclick = function () { openTierLadder('streak'); };

    // Plan builder
    var pb = $('pbBook');
    var ph = document.createElement('option'); ph.value = ''; ph.textContent = 'Choose…'; pb.appendChild(ph);
    E.BOOKS.forEach(function (n, i) {
      var o = document.createElement('option'); o.value = i; o.textContent = n; pb.appendChild(o);
    });
    // v7: Old Testament down the left, New Testament down the right,
    // each in biblical order with the checkbox snug beside its name.
    var colOT = $('pbGroupOT'), colNT = $('pbGroupNT');
    E.BOOKS.forEach(function (n, i) {
      var l = document.createElement('label');
      l.innerHTML = '<input type="checkbox" value="' + i + '"> ' + n;
      l.querySelector('input').onchange = pbCalc;
      (i < 39 ? colOT : colNT).appendChild(l);
    });
    $('btnNewPlan').onclick = function () { pbReset(); $('planBuilder').style.display = 'block'; pbCalc(); };
    $('btnCancelPlan').onclick = function () { $('planBuilder').style.display = 'none'; };
    $('pbScope').onchange = pbScopeOpts;
    $('pbBook').onchange = pbCalc;
    $('pbDays').onchange = function () {
      pbShapeFields();
      pbCalc();
    };
    $('pbCustom').oninput = pbCalc;
    // v1.1.4, Decision 149 — both new shapes recalculate as he types or picks.
    $('pbDate').onchange = pbCalc;
    $('pbDate').oninput = pbCalc;
    $('pbPerDay').oninput = pbCalc;
    $('btnLockPlan').onclick = lockPlan;

    // Catch up
    $('cuBook').onchange = function () { cuChapters(); cuVerses(); cuUpdate(); };
    $('cuChapter').onchange = function () { cuVerses(); cuUpdate(); };   // v13.1
    $('cuVerse').onchange = cuUpdate;                                    // v13.1
    $('cuCancel').onclick = function () { $('cuOverlay').classList.remove('show'); };
    $('cuConfirm').onclick = cuConfirm;

    // Settings
    // ---- v1.0.4 wiring: ⋮ menu, prayer timer, ladder, badges ----
    $('btnDots').onclick = openMenu;
    $('miClose').onclick = closeMenu;
    $('menuSheet').onclick = function (e) { if (e.target === $('menuSheet')) closeMenu(); };

    // ---------- v1.1.0 wiring ----------
    $('miSeasons').onclick = function () { closeMenu(); openSeasons(); };
    $('seasonClose').onclick = function () { $('seasonSheet').classList.remove('show'); };
    $('seasonSheet').onclick = function (e) { if (e.target === $('seasonSheet')) $('seasonSheet').classList.remove('show'); };
    $('seasonSave').onclick = function () {
      E.seasonSet(state, $('seasonBox').value); save();
      renderSeasonLine(); renderSeasonSheet();
    };
    $('seasonClear').onclick = function () {
      if (!E.seasonCurrent(state)) return;
      if (!confirm('End this season? It is kept, dated, among your former seasons — nothing is deleted.')) return;
      E.seasonSet(state, ''); save();
      renderSeasonLine(); renderSeasonSheet();
    };

    // Reading aloud
    /* WEB BUILD — the long press, settled 13 Sep 2026.

       A normal press listens. A press held for half a second listens AND keeps
       the light on for the whole sitting. The press is timed on pointerdown and
       read on the click that follows, so one handler serves finger and mouse
       alike. Any movement away cancels it — a scroll that began on the button
       must never be read as a long press. */
    var holdTimer = null, holdFired = false;
    function listenPressStart() {
      holdFired = false;
      clearTimeout(holdTimer);
      holdTimer = setTimeout(function () {
        holdFired = true;
        $('btnListen').classList.add('arming');
      }, 500);
    }
    function listenPressCancel(keep) {
      clearTimeout(holdTimer); holdTimer = null;
      $('btnListen').classList.remove('arming');
      if (!keep) holdFired = false;
    }
    var bl = $('btnListen');
    bl.addEventListener('pointerdown', listenPressStart);
    bl.addEventListener('pointerup', function () { listenPressCancel(true); });
    bl.addEventListener('pointerleave', function () { listenPressCancel(false); });
    bl.addEventListener('pointercancel', function () { listenPressCancel(false); });
    // A long press on a phone otherwise raises the text-selection menu.
    bl.addEventListener('contextmenu', function (e) { e.preventDefault(); });

    bl.onclick = function (e) {
      e.stopPropagation();
      var wasLong = holdFired; holdFired = false;
      if (audioOn || audioWaiting) { stopAudio(''); return; }
      startAudio(true, wasLong);
    };
    $('btnAudioStop').onclick = function (e) { e.stopPropagation(); stopAudio(''); };
    $('btnAudioGo').onclick = function (e) { e.stopPropagation(); startAudio(false); };
    $('setAudio').onchange = function (e) {
      state.settings.audio = e.target.checked; save(); audioVisible();
      if (e.target.checked) { voiceWarm = false; warmVoice(); }   // v1.1.5, Decision 224
    };
    $('setAudioStop').onchange = function (e) { state.settings.audioStop = e.target.checked; save(); };
    $('setAudioNums').onchange = function (e) { state.settings.audioNums = e.target.checked; save(); };
    $('setAudioWake').onchange = function (e) { state.settings.audioWake = e.target.checked; save(); };
    $('setAudioRate').onchange = function (e) { state.settings.audioRate = parseFloat(e.target.value); save(); };
    $('setAudioVoice').onchange = function (e) { state.settings.audioVoice = e.target.value; save(); };
    if (typeof speechSynthesis !== 'undefined') {
      loadVoices();
      speechSynthesis.onvoiceschanged = loadVoices;
    }

    // The square, and reading one
    $('btnShowSquare').onclick = openSquare;
    $('squareClose').onclick = function () {
      $('squareWrap').classList.remove('full');
      $('squareSheet').classList.remove('show');
    };
    $('squareSheet').onclick = function (e) { if (e.target === $('squareSheet')) $('squareSheet').classList.remove('show'); };
    // v1.1.4, Decision 155 — three budgets, opening on Fewest squares.
    document.querySelectorAll('#squareModes .pill').forEach(function (p) {
      p.onclick = function () { sqMode = p.dataset.sqmode; rebuildSquares(); };
    });
    /* v1.1.4, Decision 156 — tapping the square fills the screen: heading,
       buttons and the bottom bar out of the way, for the most modules-per-inch
       obtainable without adding a square. Tapping again comes back. */
    $('squareWrap').onclick = function (e) {
      e.stopPropagation();
      $('squareWrap').classList.toggle('full');
    };
    $('squareNext').onclick = function () { if (!sqSet) return; sqAt = (sqAt + 1) % sqSet.total; paintSquare(); };
    $('squarePrev').onclick = function () { if (!sqSet) return; sqAt = (sqAt + sqSet.total - 1) % sqSet.total; paintSquare(); };
    $('btnScan').onclick = openScan;
    $('scanClose').onclick = closeScan;

    // The Secret Place
    $('btnRoomMake').onclick = openMake;
    $('btnRoomOpenSealed').onclick = function () { askPin('open'); };
    // v1.1.6 — Decisions 255, 256, 258, 259, 261, 262, 263.
    $('btnRoomBring').onclick = roomBring;
    $('roomBringGo').onclick = function (e) { e.preventDefault(); openBring(); };
    $('bringSync').onclick = function () { $('bringOverlay').classList.remove('show'); syncTurnOn(); };
    $('bringSyncNow').onclick = function () { $('bringOverlay').classList.remove('show'); syncState().note = ''; runSync('now'); };
    $('bringCode').onclick = bringByCode;
    $('bringNo').onclick = function () { $('bringOverlay').classList.remove('show'); };
    $('btnRoomForgot').onclick = function () { askPin('forgotKnock'); };
    $('btnRoomDown').onclick = roomDownAsk;
    $('btnRoomKeepIt').onclick = function () { askPin('keepIt'); };
    $('btnClashJoin').onclick = joinStart;
    $('btnClashApart').onclick = function () {
      roomAsk('Keep them apart?', 'Room sync stays off on this device. The room in your sync waits there, untouched, on its own devices. This device\u2019s room stays as it is.', 'Keep them apart', function () { askClose(); keepApart(); });
    };
    $('joinMine').onclick = function () { joinFinish(true); };
    $('joinTheirs').onclick = function () { joinFinish(false); };
    $('joinNo').onclick = joinCancel;
    $('dcGo').onclick = function () { $('dcOverlay').classList.remove('show'); var t = dcThen; dcThen = null; if (t) t(true); };
    $('dcNo').onclick = function () { $('dcOverlay').classList.remove('show'); var t = dcThen; dcThen = null; if (t) t(false); };
    $('syncView').onclick = function () { syncAcctShown = !syncAcctShown; paintSync(); };
    /* v1.1.3, Decision 143 — F29. Close no longer walks a man out of his own
       room on one tap. Nothing inside is lost by leaving, but getting back in
       costs the verse, the knock and the word again, and that is enough to be
       asked first. */
    /* v1.1.4, Decision 144 — the room's own screen, not the browser's box. In
       the extension that box is headed with the add-on's name; on the web build
       at dicksonohere.github.io it would carry the web address instead, which is
       worse still on a page holding a man's letters. */
    $('roomClose').onclick = function () {
      roomAsk('Leave the room?',
        'Nothing here is lost. To come back in you will need your verse, your knock and your word again.',
        'Leave it',
        closeRoom);
    };
    $('roomHeadBack').onclick = function () { renderRoomList(); };
    // v1.1.3, Decision 140 — the full category list, on both filing screens.
    $('foCatBrowse').onclick = function () { toggleCatPicker('foCatPicker', 'foCat'); };
    $('pinCancel').onclick = function () {
      $('pinOverlay').classList.remove('show');
      if (pinFor === 'joinMine' || pinFor === 'joinTheirs') join = null;   // nothing has changed
    };
    $('pinGo').onclick = function () { pinEntered($('pinBox').value); };
    $('pinBox').onkeydown = function (e) { if (e.key === 'Enter') pinEntered($('pinBox').value); };
    // v1.1.2, Decision 132 — the ticks live on the writing page itself now.
    // Something ticked, or a category named, is an explicit choice and needs
    // no further prompt. Neither is the one case that gets a chance to refile
    // before it saves — offered once, dismissible for good.
    /* v1.1.4, Decision 146 — F31. "Keep this" no longer saves. Where the filing
       screen is going to be offered, the letter is held as a draft and written
       only when Done is pressed there; where it is not offered (something ticked,
       a category named, or the prompt turned off for good) the choice has already
       been made explicitly and the letter is written here, as before. */
    function writeDraft(d) {
      var e = E.roomAddEntry(state.room, d.text, null, devMark());
      // v1.1.5, Decision 223 — the title typed at the top of the blank letter.
      e.title = String(d.title || '').trim().slice(0, 140);
      e.struggle = !!d.struggle;
      e.testimony = !!d.testimony;
      e.cats = d.cat ? [d.cat] : [];
      if (d.cat) E.roomSealCat(state.room, d.cat, false);
      save();
      // Only now is the writing page cleared — anything earlier and a man who
      // changed his mind would have lost the words he came in with.
      $('roomBox').value = '';
      if ($('roomTitle')) $('roomTitle').value = '';
      return e;
    }
    $('roomKeep').onclick = function () {
      var t = $('roomBox').value;
      if (!t.trim()) { renderRoomList(); return; }
      // v1.1.6, Decisions 253 + 254 — always the filing box, every time.
      fileDraft = { text: t, title: $('roomTitle') ? $('roomTitle').value : '' };
      openFileOverlay({ struggle: false, testimony: false, cats: [] }, 'auto');
    };
    $('roomToList').onclick = renderRoomList;
    $('foDone').onclick = function () {
      var c = $('foCat').value.trim();
      if (fileDraft) {
        // Written for the first time, here, with whatever he has just chosen.
        fileDraft.struggle = $('foStruggle').checked;
        fileDraft.testimony = $('foTestimony').checked;
        fileDraft.cat = c;
        writeDraft(fileDraft);
        fileDraft = null;
      } else if (fileTarget) {
        fileTarget.struggle = $('foStruggle').checked;
        fileTarget.testimony = $('foTestimony').checked;
        fileTarget.cats = c ? [c] : [];
        if (c) E.roomSealCat(state.room, c, false);
        save();
      }
      fileTarget = null;
      $('fileOverlay').classList.remove('show');
      renderRoomList();
    };
    $('foBack').onclick = function () {
      $('fileOverlay').classList.remove('show');
      if (fileDraft) {
        // Nothing was written. The words, the ticks and the category are all
        // exactly as he left them.
        fileDraft = null;
        fillCatList();
        roomShow('roomWrite');
        return;
      }
      // An existing letter's own "Filed as…" — Back changes nothing at all.
      fileTarget = null;
      renderRoomList();
    };
    $('roomNew').onclick = function () {
      $('roomBox').value = '';
      if ($('roomTitle')) $('roomTitle').value = '';
      fillCatList(); roomShow('roomWrite');
    };
    $('roomSettingsBtn').onclick = renderRoomAdmin;
    $('roomSeasonSave').onclick = function () {
      E.seasonSet(state, $('roomSeasonBox').value); save();
      renderRoomSeason(); renderSeasonLine();
    };
    $('remOn').onchange = function (e) {
      state.room.reminder = state.room.reminder || { on: false, text: '', lastShown: null };
      state.room.reminder.on = e.target.checked; save();
    };
    $('remSave').onclick = function () {
      state.room.reminder = state.room.reminder || { on: true, text: '', lastShown: null };
      state.room.reminder.text = $('remText').value;
      state.room.reminder.on = $('remOn').checked;
      save(); renderRemindLine();
    };
    $('roomBadgeChoice').onchange = function (e) {
      state.room.badgeChoice = e.target.value; state.room.badgeChosen = true;
      save(); applyBadgeChoice();
    };
    /* v1.1.5, Decision 236 — capitals in the word. Flipping it asks for the
       word, because the lock is rebuilt around it. */
    if ($('roomWordCase')) $('roomWordCase').onchange = function (e) {
      caseWanted = (e.target.value === 'exact') ? 'exact' : 'any';
      $('roomCaseNote').textContent = '';
      askPin('case');
      $('pinNote').textContent = (caseWanted === 'exact')
        ? 'Type your word exactly as you will type it from now on — capitals and all.'
        : 'Type your word once more.';
    };
    // v1.1.2, F15 (Decision 126) — the last three of the six things §6/§14
    // name as changed from inside only.
    $('roomChangeDoor').onclick = function () { openEdit('door'); };
    $('roomChangeKnock').onclick = function () { openEdit('knock'); };
    $('roomChangeWord').onclick = function () { openEdit('word'); };
    // v1.1.4, Decision 158 — a fourth button. "there should be a place for all
    // reset where you change word, verse and knock at once instead of doing them
    // one after the other like we have now." A man who wants only a new word
    // still gets one screen; a man starting fresh gets one pass. It is also what
    // Decision 157's "set a new door now" hands him.
    $('roomChangeAll').onclick = function () { openEdit('all'); };
    $('roomBadges').onclick = function () { closeRoom(); openBadges(); };
    // v1.1.4, Decision 144 — asked twice, both times by the room.
    $('roomReset').onclick = function () {
      roomAsk('Close this room for good?',
        'This closes the room and everything in it. There is no recovery and nobody can undo it for you.',
        'Close it',
        function () {
          roomAsk('Once more, because there is no way back.',
            'Every letter, every category, the door verse and the knock. Gone, and not recoverable by anyone.',
            'Delete this room',
            function () { roomKey = null; roomSnap = null; state.room = null; save(); closeRoom(); roomStatusLine(); syncNote('room'); });
        });
    };
    // v1.1.4, Decisions 144, 151, 157, 171 — the new screens.
    $('askGo').onclick = function () { var cb = askCb; askClose(); if (cb) cb(); };
    $('askNo').onclick = askClose;
    $('askOverlay').onclick = function (e) { if (e.target === $('askOverlay')) askClose(); };
    $('roomSealedOpen').onclick = function () { askPin('sealed'); };
    wireReveal('pinBox', 'pinShow');
    wireReveal('mkPin', 'mkPinShow', 'mkPin2');
    wireReveal('bkPin', 'bkPinShow');
    /* v1.1.4, Decision 157 — offered, not required. A man who knows his own door
       is not made to change it, and a man who skips it has been told what it
       costs. The one exception is a browser that could not seal a fresh check
       (no crypto at all), where the door cannot be mended silently — there
       "Keep them" is not offered, because keeping them would cost him the room
       the moment he closed it. */
    $('restoredKeep').onclick = function () {
      $('restoredOverlay').classList.remove('show');
      openRoom();
      if (restoredSpare) { restoredSpare = false; afterSpare(); }
    };
    $('restoredSet').onclick = function () {
      $('restoredOverlay').classList.remove('show');
      restoredSpare = false;
      openRoom();
      openEdit('all');
    };
    // v1.1.5, Decision 235 — the spare key is shown once; the tick releases Go in.
    $('spareWrote').onchange = function () { $('spareDone').disabled = !$('spareWrote').checked; };
    $('spareDone').onclick = function () {
      if (!$('spareWrote').checked) return;
      $('spareOverlay').classList.remove('show');
      $('spareWords').textContent = '';
      var go = spareAfter; spareAfter = null;
      if (go) go();
    };
    // v1.1.4, Decision 150 — the backup door's own box.
    $('bkGo').onclick = bkSubmit;
    $('bkPin').onkeydown = function (e) { if (e.key === 'Enter') bkSubmit(); };
    $('bkPlain').onclick = function () {
      var cb = bkCb; bkClose(); if (cb) cb(null);
    };
    $('bkCancel').onclick = bkClose;

    // Making a room: the place, then the knock, then the word — and then it is
    // read back once, and never again.

    /* THE PRACTICE PAD. Dickson's own requirement: "i hope a seconds reading
       shows when creating the room." The old pad showed a gap only AFTER it was
       made, so a man could not aim — he tapped, then learned he had made 4.2.
       This one runs the seconds in front of him, exactly as the prayer clock
       will at the door, so he can rehearse the number he has just set. */
    $('knockPad').onclick = function () {
      var want = knockDigits($('mkKnockNum').value) || [];
      if (!padRunning && padGaps.length >= want.length && want.length) { padReset(); }
      if (padRunning) {
        padGaps.push((Date.now() - padSince) / 1000);
        padStop();
        $('knockPad').classList.remove('armed');
      } else {
        padSince = Date.now(); padRunning = true;
        $('knockPad').classList.add('armed');
        padTick = setInterval(padPaint, 100);
      }
      padPaint();
      var shown = padGaps.map(function (g) { return g.toFixed(1) + 's'; }).join(' · ');
      if (!want.length) {
        $('mkKnockNote').textContent = shown ? 'You tapped: ' + shown + '. Set your number above and try it against that.' : '';
        return;
      }
      var note = 'You tapped: ' + (shown || '—') + '   ·   your knock is ' + want.join('-');
      if (padGaps.length === want.length) {
        var tol = parseInt($('mkKnockTol').value, 10);
        if (E.knockMatches({ gaps: want, tol: tol }, padGaps)) {
          note += '   ·   that would have opened it. Now resume and let it run five seconds.';
        } else {
          // v1.1.2 — names the gap that missed, rather than only the verdict.
          // "That would not have opened it" is true; it does not teach.
          var ORD = ['', '1st', '2nd', '3rd', '4th', '5th', '6th'], bad = '';
          for (var gi = 0; gi < want.length; gi++) {
            if (Math.abs(padGaps[gi] - want[gi]) > tol) {
              bad = 'Your ' + ORD[gi + 1] + ' gap was ' + padGaps[gi].toFixed(1) + 's — outside the ±' + tol + 's you chose.';
              break;
            }
          }
          note += '   ·   that would NOT have opened it. ' + (bad || 'Watch the seconds and try again.');
        }
      }
      $('mkKnockNote').textContent = note;
    };

    $('mkKnockNum').oninput = paintKnockWarn;
    $('mkKnockTol').onchange = paintKnockWarn;
    $('mkKnockStart').onchange = paintKnockWarn;
    $('mkWordShape').onchange = paintWordShape;
    $('mkShowWords').onchange = paintVaultNote;

    $('makeCancel').onclick = function () {
      /* v1.1.4, Decision 164 — at the reminder step the room already exists and
         this button is "No reminder, thank you". Skipping it is the whole point
         of the offer, so it closes cleanly and changes nothing. */
      if (makeStep === 5) {
        $('makeCancel').textContent = 'Cancel';
        $('makeOverlay').classList.remove('show');
        return;
      }
      // v1.1.3 — a half-finished door move is dropped whole. The door was
      // never written, so cancelling leaves the room exactly as it stands.
      editMode = null; pendingRoom = null; editDoorPending = null;
      padReset(); $('makeOverlay').classList.remove('show');
      makeClosedOutside();                                  // v1.1.6
    };
    // v1.1.4, Decision 165 — the tick releases the button. Nothing else.
    $('mkWrote').onchange = function () {
      $('makeNext').disabled = !$('mkWrote').checked;
      if ($('mkWrote').checked) $('mkWroteNote').textContent = '';
    };
    $('makeNext').onclick = function () {
      // v1.1.2, Decision 126 — "Done" pressed after an edit's one-fact reveal.
      // Checked first so it does not fall back into the edit branches below,
      // which would just redo the same save and show the reveal again.
      if (editMode && makeStep === 4) {
        editMode = null; editDoorPending = null;
        $('makeOverlay').classList.remove('show');
        // v1.1.6, Decision 261 — in by the spare key: a new word next (Decision 235).
        if (forgotFlow && forgotSpare) { forgotFlow = false; forgotSpare = false; afterSpare(); return; }
        makeClosedOutside();
        return;
      }
      /* v1.1.4, Decision 158 — all three, in one pass. The making flow's own
         steps, with state.room written only once the word is sealed. */
      if (editMode === 'all') {
        if (makeStep === 1) {
          makeDoor = [parseInt($('mkBook').value, 10), parseInt($('mkChap').value, 10), parseInt($('mkVerse').value, 10)];
          makeStep = 2;
          $('makeStep1').style.display = 'none'; $('makeStep2').style.display = '';
          $('makeBack').style.display = '';
          $('makeNote').textContent = 'Still nothing changed. The knock next, then the word.';
          $('makeNext').textContent = 'Next — the word';
          paintKnockWarn();
          return;
        }
        if (makeStep === 2) {
          var ag = knockDigits($('mkKnockNum').value);
          if (!ag) { $('mkKnockWarn').textContent = 'A knock is whole seconds, each one between 1 and 9 — like 4567.'; return; }
          makeKnock = { gaps: ag, tol: parseInt($('mkKnockTol').value, 10), start: $('mkKnockStart').value };
          var acodes = E.knockCheck(makeKnock);
          if (acodes.indexOf('short') >= 0 || acodes.indexOf('long') >= 0) { paintKnockWarn(); return; }
          makeStep = 3;
          $('makeStep2').style.display = 'none'; $('makeStep3').style.display = '';
          $('makeBack').style.display = '';
          $('makeNote').textContent = 'The last one. When this is saved, all three change together.';
          $('makeNext').textContent = 'Save all three';
          padReset();
          paintWordShape(); paintVaultNote();
          return;
        }
        var aa = $('mkPin').value, ab = $('mkPin2').value;
        if (!aa) { $('makeNote').textContent = 'A word is needed. There is no way in without one.'; return; }
        if (aa !== ab) { $('makeNote').textContent = 'Those two do not match.'; return; }
        if (aa === makeKnock.gaps.join('') && $('makeNote').textContent.indexOf('That word is your knock') < 0) {
          $('makeNote').textContent = 'That word is your knock. Anyone who works out the tapping is then straight in, and anyone holding an old backup code of yours needs only the rhythm. Press again to use it anyway.';
          return;
        }
        $('makeNote').textContent = 'Saving…';
        // v1.1.5 — the word re-seals the letter key; the letters are untouched.
        relockWord(aa)
          .then(function () {
            spareEntry = false;
            state.room.door = makeDoor;
            state.room.knock = makeKnock;
            state.room.wordShape = settleWordShape($('mkWordShape').value, aa, makeDoor);
            state.room.showWords = ($('mkShowWords').value !== 'no');
            state.room.hint = String($('mkHint').value || '').slice(0, 140);
            state.roomTry = null;
            save();
            roomStatusLine();
            showEditReveal('all', { door: makeDoor, knock: makeKnock });
          }, function () {
            $('makeNote').textContent = 'This browser would not seal the room. Nothing was changed — your verse, your knock and your word all stand as they were.';
          });
        return;
      }
      // Changing one existing part of a room the reader already has. Each
      // branch mutates state.room directly (never creates a fresh one) and
      // ends at a one-fact reveal, read back once just as at the making.
      if (editMode === 'door') {
        var newDoor = [parseInt($('mkBook').value, 10), parseInt($('mkChap').value, 10), parseInt($('mkVerse').value, 10)];
        /* v1.1.3, F18 — a word taken from the door verse cannot outlive that
           door moving, so the move carries straight on to the word step and
           nothing is written until both are set. Any other shape of word is
           the owner's own and survives untouched, exactly as Decision 126
           promised, so it saves here as before. */
        if ((state.room.wordShape || 'typed') === 'door') {
          editDoorPending = newDoor;
          editMode = 'door-word';
          makeStep = 3;
          makeDoor = newDoor; makeKnock = state.room.knock;
          $('mkWordShape').value = 'door';
          $('mkShowWords').value = (state.room.showWords === false) ? 'no' : 'yes';
          $('mkHint').value = state.room.hint || '';
          $('mkPin').value = ''; $('mkPin2').value = '';
          paintWordShape(); paintVaultNote();
          $('makeStep1').style.display = 'none'; $('makeStep3').style.display = '';
          $('makeBack').style.display = '';
          $('makeNote').textContent = 'The door has not moved yet. Set the word that will open it, and the two are saved together.';
          $('makeNext').textContent = 'Save the new verse and word';
          return;
        }
        state.room.door = newDoor; save();
        showEditReveal('door', newDoor);
        return;
      }
      /* v1.1.3, F18 — the second half of a door move for a door-shaped word.
         The door and the word are written in the same breath, after the seal
         succeeds, so a browser that cannot seal leaves the room exactly as it
         was rather than standing at a door whose word was never made. */
      if (editMode === 'door-word') {
        var da = $('mkPin').value, db = $('mkPin2').value;
        if (!da) { $('makeNote').textContent = 'A word is needed. There is no way in without one.'; return; }
        if (da !== db) { $('makeNote').textContent = 'Those two do not match.'; return; }
        if (da === state.room.knock.gaps.join('') && $('makeNote').textContent.indexOf('That word is your knock') < 0) {
          $('makeNote').textContent = 'That word is your knock. Anyone who works out the tapping is then straight in, and anyone holding an old backup code of yours needs only the rhythm. Press again to use it anyway.';
          return;
        }
        $('makeNote').textContent = 'Saving…';
        relockWord(da)
          .then(function () {
            state.room.door = editDoorPending;
            // v1.1.4, Decision 152 — quietly filed as typed if it is not in the verse.
            state.room.wordShape = settleWordShape($('mkWordShape').value, da, editDoorPending);
            state.room.showWords = ($('mkShowWords').value !== 'no');
            state.room.hint = String($('mkHint').value || '').slice(0, 140);
            state.roomTry = null;
            editDoorPending = null;
            save();
            showEditReveal('door-word', state.room.door);
          }, function () {
            $('makeNote').textContent = 'This browser would not seal the room. Nothing was changed — your door and your word both stand as they were.';
          });
        return;
      }
      if (editMode === 'knock') {
        var eg = knockDigits($('mkKnockNum').value);
        if (!eg) { $('mkKnockWarn').textContent = 'A knock is whole seconds, each one between 1 and 9 — like 4567.'; return; }
        var newKnock = { gaps: eg, tol: parseInt($('mkKnockTol').value, 10), start: $('mkKnockStart').value };
        var ecodes = E.knockCheck(newKnock);
        if (ecodes.indexOf('short') >= 0 || ecodes.indexOf('long') >= 0) { paintKnockWarn(); return; }
        state.room.knock = newKnock; save();
        if (forgotFlow && roomKey) roomPersist();          // v1.1.6, Decision 261 — sealed into the locks
        showEditReveal('knock', newKnock);
        return;
      }
      if (editMode === 'word') {
        var ea = $('mkPin').value, eb = $('mkPin2').value;
        if (!ea) { $('makeNote').textContent = 'A word is needed. There is no way in without one.'; return; }
        if (ea !== eb) { $('makeNote').textContent = 'Those two do not match.'; return; }
        if (ea === state.room.knock.gaps.join('') && $('makeNote').textContent.indexOf('That word is your knock') < 0) {
          $('makeNote').textContent = 'That word is your knock. Anyone who works out the tapping is then straight in, and anyone holding an old backup code of yours needs only the rhythm. Press again to use it anyway.';
          return;
        }
        $('makeNote').textContent = 'Saving…';
        relockWord(ea)
          .then(function () {
            spareEntry = false;
            // v1.1.4, Decision 152 — quietly filed as typed if it is not in the verse.
            state.room.wordShape = settleWordShape($('mkWordShape').value, ea, state.room.door);
            state.room.showWords = ($('mkShowWords').value !== 'no');
            state.room.hint = String($('mkHint').value || '').slice(0, 140);
            state.roomTry = null;
            save();
            showEditReveal('word', null);
          }, function () {
            $('makeNote').textContent = 'This browser would not seal the room. Nothing was saved.';
          });
        return;
      }

      if (makeStep === 1) {
        makeDoor = [parseInt($('mkBook').value, 10), parseInt($('mkChap').value, 10), parseInt($('mkVerse').value, 10)];
        makeStep = 2;
        $('makeStep1').style.display = 'none'; $('makeStep2').style.display = '';
        $('makeBack').style.display = '';
        paintKnockWarn();
        return;
      }
      if (makeStep === 2) {
        var g = knockDigits($('mkKnockNum').value);
        if (!g) { $('mkKnockWarn').textContent = 'A knock is whole seconds, each one between 1 and 9 — like 4567.'; return; }
        makeKnock = { gaps: g, tol: parseInt($('mkKnockTol').value, 10), start: $('mkKnockStart').value };
        var codes = E.knockCheck(makeKnock);
        // Length is refused because it is arithmetic; the spread is only warned
        // about, because the app has never decided for a man what he can be
        // trusted with. Both are said plainly either way.
        if (codes.indexOf('short') >= 0 || codes.indexOf('long') >= 0) { paintKnockWarn(); return; }
        makeStep = 3;
        $('makeStep2').style.display = 'none'; $('makeStep3').style.display = '';
        $('makeNext').textContent = 'Make the room';
        $('makeBack').style.display = '';
        padReset();
        paintWordShape();
        return;
      }
      if (makeStep === 3) {
        var a = $('mkPin').value, b = $('mkPin2').value;
        if (!a) { $('makeNote').textContent = 'A word is needed. There is no way in without one.'; return; }
        if (a !== b) { $('makeNote').textContent = 'Those two do not match.'; return; }
        // Decision 118 — the word is the only real lock; the knock is the
        // doorbell nobody else can find. If they are the same thing, three locks
        // become one. Warned, not refused.
        if (a === makeKnock.gaps.join('') && !$('makeNote').textContent) {
          $('makeNote').textContent = 'That word is your knock. Anyone who works out the tapping is then straight in, and anyone holding an old backup code of yours needs only the rhythm. Press again to use it anyway.';
          return;
        }
        var room = E.newRoom(makeDoor, makeKnock);
        // v1.1.4, Decision 152 — quietly filed as typed if it is not in the verse.
        room.wordShape = settleWordShape($('mkWordShape').value, a, makeDoor);
        room.showWords = ($('mkShowWords').value !== 'no');
        room.hint = String($('mkHint').value || '').slice(0, 140);
        $('makeNote').textContent = 'Making it…';
        // The word itself is never stored. v1.1.5 (Decisions 234, 235): the
        // room is locked from its first moment — a letter key sealed under the
        // word and under a spare key, which is shown once, on the next screen.
        // v1.1.2, Decision 127 — NOT written to state.room here any more. The
        // room lives in pendingRoom until "I have it" is pressed at the
        // reveal, so the reveal is a confirmation, not a receipt.
        E.vaultCreate(a, 'any').then(function (v) {
          room.keys = v.keys; room.id = randomMark(10); room.gone = {};
          return Promise.all([E.vaultSeal(v.dek, E.roomContents(room)), E.vaultSeal(v.dek, E.roomLocks(room))])
            .then(function (b) {
              room.vault = b[0]; room.lockVault = b[1];
              room.rev = 1; room.at = Date.now(); room.syncedRev = 0;
              pendingRoom = room; pendingSpare = v.spare;
              showReveal(room);
            });
        }).catch(function () {
          $('makeNote').textContent = 'This browser would not seal the room. Nothing was made.';
        });
        return;
      }
      if (makeStep === 4) {
        // v1.1.4, Decision 165 — the tick is the gate, not a decoration. The
        // button is disabled until it is marked; this is the belt to that brace.
        if (!$('mkWrote').checked) {
          $('mkWroteNote').textContent = 'Mark that you have written them down. Your spare key is shown only now, and nobody can recover the word or the spare key for you.';
          return;
        }
        // The reveal has been read. Only now does the room exist.
        if (pendingRoom) {
          state.room = pendingRoom; pendingRoom = null; pendingSpare = null; state.roomTry = null; save();
          roomStatusLine();
          syncNote('room');
        }
        /* v1.1.4, Decision 164 — the reminder becomes a step at the end of the
           making, offered with §12's own reasoning and skippable. It lives in
           the room's Settings and starts off, and Dickson had a room for three
           days without ever seeing the switch. A reader will not go looking for
           a setting he was never shown. */
        makeStep = 5;
        $('makeStep4').style.display = 'none'; $('makeStep5').style.display = '';
        $('makeNext').textContent = 'Keep this reminder';
        $('makeNext').disabled = false;
        $('makeStartAgain').style.display = 'none';
        $('makeBack').style.display = 'none';
        $('makeCancel').style.display = '';
        $('makeCancel').textContent = 'No reminder, thank you';
        $('makeNote').textContent = '';
        return;
      }
      if (makeStep === 5) {
        var rt = String($('mkRemText').value || '').trim();
        if (!rt) {
          $('makeNote').textContent = 'Put a few words in, or press “No reminder, thank you”. It can be set at any time from inside the room.';
          return;
        }
        state.room.reminder = { on: true, text: rt, lastShown: null };
        save();
        renderRemindLine();
        $('makeCancel').textContent = 'Cancel';
        $('makeOverlay').classList.remove('show');
        return;
      }
      $('makeOverlay').classList.remove('show');
    };

    $('makeBack').onclick = function () {
      /* v1.1.3, F18 — Back out of the word half of a door move returns to the
         verse, not to the making flow's knock step, and forgets the door that
         was never written. */
      if (editMode === 'door-word') {
        editMode = 'door'; editDoorPending = null;
        makeStep = 1;
        $('makeStep3').style.display = 'none'; $('makeStep1').style.display = '';
        $('makeBack').style.display = 'none';
        $('makeNext').textContent = 'Next — then your new word';
        $('makeNote').textContent = 'Your word came from this verse. Move the door and that word can never be offered to you again, so you will set a new word on the next screen — the two move together, or neither does. Your letters are unaffected either way.';
        return;
      }
      // v1.1.4, Decision 158 — Back through the all-three pass. Nothing has been
      // written at any point in it, so stepping backwards costs nothing.
      var isAll = (editMode === 'all');
      if (makeStep === 2) {
        makeStep = 1;
        $('makeStep2').style.display = 'none'; $('makeStep1').style.display = '';
        $('makeBack').style.display = 'none';
        $('makeNext').textContent = isAll ? 'Next — the knock' : 'Next';
        $('makeNote').textContent = isAll ? 'Nothing has changed yet.' : '';
        return;
      }
      if (makeStep === 3) {
        makeStep = 2;
        $('makeStep3').style.display = 'none'; $('makeStep2').style.display = '';
        $('makeNext').textContent = isAll ? 'Next — the word' : 'Next';
        $('makeNote').textContent = isAll ? 'Nothing has changed yet.' : '';
        paintKnockWarn();
      }
    };
    // v1.1.2, Decision 124 — discards the room just made and returns to step
    // 1. This is not the knock being shown a second time (Decision 114
    // forbids that) — it is destroying a draft, not disclosing it, at the one
    // screen where the man has already been told everything.
    $('makeStartAgain').onclick = function () {
      pendingRoom = null; pendingSpare = null;
      openMake();
    };

    /* Decision 114 — READ BACK ONCE, AND NEVER AGAIN. If Settings could show
       this a second time, anyone holding the unlocked phone would read the key
       and all three locks would be worth nothing. §6 already requires the knock
       to be changed from inside the room only. */
    function showReveal(room) {
      makeStep = 4;
      $('makeStep3').style.display = 'none'; $('makeStep4').style.display = '';
      $('makeStep5').style.display = 'none';
      $('makeNote').textContent = '';
      $('makeNext').textContent = 'I have it';
      $('makeCancel').style.display = 'none';
      $('makeBack').style.display = 'none';
      $('makeStartAgain').style.display = '';
      /* v1.1.4, Decision 165 — the tick. It gates "I have it" rather than
         sitting beside it as decoration: this is the single moment in the whole
         app where a tick can actually save someone, and Dickson forgot his own
         knock within three days — recovering it only because it happened to be
         in a chat. A reader has no chat to look in. */
      $('mkWroteRow').style.display = '';
      $('mkWrote').checked = false;
      $('mkWroteNote').textContent = 'Nobody can recover these for you. Write them down before you go on — the spare key most of all.';
      $('makeNext').disabled = true;
      var el = $('mkReveal');
      while (el.firstChild) el.removeChild(el.firstChild);
      function row(label, value) {
        var r = document.createElement('div'); r.className = 'reveal-row';
        var a = document.createElement('span'); a.textContent = label;
        var b = document.createElement('b'); b.textContent = value;
        r.appendChild(a); r.appendChild(b); el.appendChild(r);
      }
      row('Your door', E.BOOKS[room.door[0]] + ' ' + (room.door[1] + 1) + ':' + (room.door[2] + 1));
      row('Your knock', room.knock.gaps.join(' – '));
      row('Counting starts', room.knock.start === 'pause' ? 'after your first pause' : 'when the prayer starts');
      row('You may be out by', room.knock.tol + (room.knock.tol === 1 ? ' second' : ' seconds'));
      row('Then let it run', E.KNOCK_SETTLE + ' seconds, without pausing');
      // v1.1.5, Decision 235 — the spare key, shown here once and never again.
      if (pendingSpare) row('Your spare key', pendingSpare.split(' ').join(' · '));
      var n = document.createElement('div'); n.className = 'reveal-note';
      n.textContent = 'Go to your verse, start a prayer, and pause the clock at each of those seconds in turn. '
        + 'When the last one is done, resume and simply pray — after ' + E.KNOCK_SETTLE
        + ' unbroken seconds the word panel appears. Do not tap again while you wait: a man tapping his way in never stops, '
        + 'and that is exactly what keeps him out. Nothing here will ever be shown to you again.'
        + (pendingSpare ? ' If you ever forget your word, type the eight words of the spare key into the word box at your door instead. DrawNigh keeps no copy of them anywhere.' : '');
      el.appendChild(n);
    }
    // v1.1.2, Decision 126 — the smaller reveal for changing one existing
    // part. editMode is cleared on close, whichever way the overlay closes.
    function showEditReveal(which, value) {
      $('makeStep1').style.display = 'none'; $('makeStep2').style.display = 'none';
      $('makeStep3').style.display = 'none'; $('makeStep4').style.display = '';
      $('makeStep5').style.display = 'none';
      $('makeNote').textContent = '';
      $('makeNext').textContent = 'Done';
      $('makeNext').disabled = false;
      $('makeCancel').style.display = 'none';
      $('makeBack').style.display = 'none';
      $('makeStartAgain').style.display = 'none';
      // Decision 165's tick belongs to the making, where the room does not yet
      // exist. Changing one part of a room he already has is not that moment.
      $('mkWroteRow').style.display = 'none';
      $('mkWroteNote').textContent = '';
      var el = $('mkReveal');
      while (el.firstChild) el.removeChild(el.firstChild);
      function row(label, value2) {
        var r = document.createElement('div'); r.className = 'reveal-row';
        var a = document.createElement('span'); a.textContent = label;
        var b = document.createElement('b'); b.textContent = value2;
        r.appendChild(a); r.appendChild(b); el.appendChild(r);
      }
      var note = '';
      if (which === 'door') {
        row('Your new door', E.BOOKS[value[0]] + ' ' + (value[1] + 1) + ':' + (value[2] + 1));
        note = 'This is read back once, exactly as at the making, and will not be shown again. Your letters are unaffected — they open with the current word regardless of where the door now stands.';
      } else if (which === 'door-word') {
        // v1.1.3, F18 — both facts read back once, in the one act that set them.
        row('Your new door', E.BOOKS[value[0]] + ' ' + (value[1] + 1) + ':' + (value[2] + 1));
        note = 'Your door and your word both moved, together. This is read back once, exactly as at the making, and will not be shown again. Your letters are unaffected — they open with the new word from now on.';
      } else if (which === 'knock') {
        row('Your new knock', value.gaps.join(' – '));
        row('Counting starts', value.start === 'pause' ? 'after your first pause' : 'when the prayer starts');
        row('You may be out by', value.tol + (value.tol === 1 ? ' second' : ' seconds'));
        note = 'This is read back once, exactly as at the making, and will not be shown again. Your letters are unaffected.';
      } else if (which === 'all') {
        // v1.1.4, Decision 158 — all three, read back once in the one act that
        // set them. This is also where Decision 157's "set a new door now" ends.
        row('Your new door', E.BOOKS[value.door[0]] + ' ' + (value.door[1] + 1) + ':' + (value.door[2] + 1));
        row('Your new knock', value.knock.gaps.join(' – '));
        row('Counting starts', value.knock.start === 'pause' ? 'after your first pause' : 'when the prayer starts');
        row('You may be out by', value.knock.tol + (value.knock.tol === 1 ? ' second' : ' seconds'));
        row('Then let it run', E.KNOCK_SETTLE + ' seconds, without pausing');
        note = 'All three have changed, together. This is read back once, exactly as at the making, and will not be shown again. Your letters are unaffected — they open with the new word from now on, and your spare key goes on working. Write these down before you leave this screen.';
      } else {
        note = 'Your word has changed. Existing letters are unaffected — they open with the new word from now on, and your spare key goes on working. Nothing here will ever be shown to you again.';
      }
      var n = document.createElement('div'); n.className = 'reveal-note';
      n.textContent = note;
      el.appendChild(n);
      makeStep = 4;
    }

    $('miBadges').onclick = openBadges;
    $('miLadder').onclick = openLadder;
    $('bClose').onclick = function () { $('badgeSheet').classList.remove('show'); };
    $('badgeSheet').onclick = function (e) { if (e.target === $('badgeSheet')) $('badgeSheet').classList.remove('show'); };

    $('ladderAccept').onclick = function () {
      var o = pendingOffer(); if (!o) return;
      E.ladderAccept(state, o); save();
      $('ladderOverlay').classList.remove('show');
      renderBadges(); renderPlans(); updateDots();
      if (mode === 'plan') { view = null; current = null; serveNext(); }
    };
    $('ladderDecline').onclick = function () {
      E.ladderDecline(state); save();
      $('ladderOverlay').classList.remove('show');
      updateDots();
    };

    $('btnPray').onclick = function (e) { e.stopPropagation(); startPray(); };
    $('btnPrayStretch').onclick = function (e) { e.stopPropagation(); stretchPray(); };
    $('prayLeft').onclick = function (e) { e.stopPropagation(); togglePausePray(); };   // v1.0.5
    $('btnPrayCancel').onclick = function (e) { e.stopPropagation(); endPray(); };      // v1.0.5
    $('praySlot').onclick = function (e) { e.stopPropagation(); };   // never serves a verse
    $('setPray').onchange = function (e) {
      state.settings.pray = e.target.checked; save(); prayVisible();
    };
    $('setPrayMins').onchange = function (e) { state.settings.praySecs = parseInt(e.target.value, 10); save(); };
    $('setPrayStretch').onchange = function (e) {
      state.settings.prayStretchSecs = parseInt(e.target.value, 10); save();
      $('btnPrayStretch').textContent = stretchLabel();
    };
    $('setPrayChime').onchange = function (e) { state.settings.prayChime = e.target.value; save(); };
    $('setPrayVol').onchange = function (e) { state.settings.prayVol = parseFloat(e.target.value); save(); };
    $('btnPrayTest').onclick = function () { chime(true); };
    $('setDryMins').onchange = function (e) { state.settings.dryMins = parseInt(e.target.value, 10); save(); };

    /* v1.0.9, item 12 — Android takes the hold back every time the page is
       hidden, so it is asked for again on the way back. Only ever while the
       prayer is actually running. */
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState !== 'visible') return;
      if (E.prayExpired(state)) { finishPray(); return; }
      if (E.prayRunning(state)) { holdScreen(); paintPray(); }
    });

    /* v1.0.9, item 11 (v15.2 §8.6) — the anchor was measured on open only, so
       resizing the window while the menu stood left it where it had been. One
       line, cosmetic, and it was the last thing on the outstanding list. */
    window.addEventListener('resize', function () {
      if ($('menuSheet').classList.contains('show')) positionMenuAnchor();
    });

    /* v1.0.9, item 10 — the hidden ladder test mode. Seven taps on the James
       4:8 line. Hidden because it is a builder's tool, not a reader's. */
    /* v1.1.5, Decision 245 — sync, opened on this one device for testing while
       Google's approval is under review. Seven taps on the version line, the
       same way the ladder's test mode is reached. Seven more close it again. */
    var syncTaps = 0;
    $('aboutVersion').onclick = function () {
      if (++syncTaps < 7) return;
      syncTaps = 0;
      var sy = syncState();
      if (SYNC_OPEN) return;
      sy.preview = !sy.preview;
      if (!sy.preview && sy.on) { sy.on = false; }
      E.saveState(state);
      paintSync();
      toastVerse(sy.preview ? 'Sync is open on this device, for testing.' : 'Sync is closed again on this device.', 'Sync');
      if (sy.preview) $('syncSetting').scrollIntoView({ block: 'nearest' });
      roomStatusLine();          // v1.1.6 — Decision 256's two routes follow sync
    };
    // v1.1.5 — everything sync answers to.
    $('btnSyncOn').onclick = syncTurnOn;
    $('syncAskYes').onclick = syncTurnOn;
    $('syncAskNo').onclick = function () {
      syncState().asked = true; E.saveState(state);
      $('syncAskOverlay').classList.remove('show');
    };
    $('btnSyncNow').onclick = function () { syncState().note = ''; runSync('now'); };
    $('btnSyncOff').onclick = syncTurnOff;
    $('syncOffRemove').onclick = syncRemoveCopy;
    $('syncOffLeave').onclick = syncLeaveCopy;
    $('setSyncRoom').onchange = function (e) {
      var sy = syncState();
      sy.room = !!e.target.checked;
      sy.dirty = true; sy.dirtyN = (sy.dirtyN || 0) + 1;
      E.saveState(state); paintSync();
      if (sy.room) runSync('room');
    };
    if ($('syncInviteGo')) $('syncInviteGo').onclick = function (e) {
      e.preventDefault();
      $('syncSetting').scrollIntoView({ block: 'start', behavior: 'smooth' });
    };
    document.addEventListener('visibilitychange', function () {
      if (!state || !syncOn()) return;
      if (document.hidden) { if (syncState().dirty) runSync('leave'); }
      else syncWake();
    });
    window.addEventListener('online', function () { if (state && syncOn() && syncState().dirty) runSync('online'); });
    // v1.1.5, Decision 224 — the voice is woken by the first touch.
    document.addEventListener('pointerdown', warmVoice, true);
    // v1.1.5, Decision 225 — a picture of a square, where the camera will not open.
    if ($('scanFile')) $('scanFile').onclick = scanPicture;

    var revealTaps = 0;
    $('aboutVerse').onclick = function () {
      if (++revealTaps < 7) return;
      revealTaps = 0;
      $('ladderTestSetting').style.display = '';
      $('ladderTestSetting').scrollIntoView({ block: 'nearest' });
    };
    $('btnLadderTest').onclick = function () {
      var plan = state.activePlanId ? E.getPlan(state, state.activePlanId) : null;
      if (!plan || !plan.target) { $('ltNote').textContent = 'Start a plan with a daily number first — a Well has none, and the ladder has nothing to lighten.'; return; }
      var d = parseInt($('ltDays').value, 10) || 0, per = parseInt($('ltPer').value, 10) || 0;
      var offer = E.testSeedGap(state, d, per, null);
      save();
      if (!offer) { $('ltNote').textContent = 'No rung fits that gap — the first is five consecutive days below ' + plan.target + ' a day.'; return; }
      $('ltNote').textContent = 'Level ' + offer.level + ', the "' + offer.voice + '" voice, suggesting ' + offer.suggested + ' a day.';
      state.ladder.offer = offer; save(); openLadder();
    };
    $('btnLadderClear').onclick = function () {
      E.testSeedGap(state, 400, 0, null);
      state.ladder.offer = null; save();
      $('ltNote').textContent = 'Cleared. The day log holds only real reading again.';
      updateDots();
    };

    $('declareSave').onclick = function () {
      var n = Math.max(0, parseInt($('declareCount').value, 10) || 0);
      state.declared = n; state.declaredAsked = true;
      E.markBadgesSeen(state); save();
      $('declareOverlay').classList.remove('show'); updateDots();
    };
    $('declareLess').onclick = function () { $('declareCount').value = String(Math.max(0, (parseInt($('declareCount').value, 10) || 0) - 1)); };
    $('declareMore').onclick = function () { $('declareCount').value = String(Math.min(500, (parseInt($('declareCount').value, 10) || 0) + 1)); };
    $('declareSkip').onclick = function () {
      state.declared = 0; state.declaredAsked = true;
      E.markBadgesSeen(state); save();
      $('declareOverlay').classList.remove('show'); updateDots();
    };

    $('setSiteEnabled').onchange = function (e) { state.settings.siteEnabled = e.target.checked; save(); };
    // 431 — First card after (seconds) and After closing, next card in (minutes, or No wait).
    $('setFirstCard').onchange = function (e) {
      state.settings.firstCardSecs = Math.max(0, parseInt(e.target.value, 10) || 0); save(); paintCardTiming();
    };
    $('setCardAgain').onchange = function (e) {
      var n = parseInt(e.target.value, 10);
      state.settings.cardAgainMins = (isNaN(n) || n < 0) ? 20 : n; save(); paintCardTiming();
    };
    $('setMomentMins').onchange = function (e) {
      state.settings.momentMins = parseInt(e.target.value, 10) || 0; save(); armMoment();
    };
    $('setMomentSource').onchange = function (e) { state.settings.momentSource = e.target.value; save(); };
    $('setShowNotes').onchange = function (e) {   // v13
      state.settings.showNotes = e.target.checked; save();
      var r = shownRef(); if (r) showVerse(r, $('verseFoot').textContent);
    };
    $('btnResetCard').onclick = function () {     // v13
      state.settings.cardPos = null; save();
      $('backupNote').textContent = 'Verse card position reset — it will appear at the bottom again.';
    };

    /* WEB BUILD — Quick access. The ⋮ menu's two items, wired to the very same
       functions the menu calls, so nothing can drift between the two paths. */
    if ($('setBadges')) $('setBadges').onclick = function () { openBadges(); };
    if ($('setCatchUp')) $('setCatchUp').onclick = function () { openCatchUp(state.activePlanId); };

    // Backup
    $('btnCopyBackup').onclick = function () {
      // v1.1.0 — the room travels with the code, sealed with the word (v0.4 §9).
      backupCode(function (code) {
        var done = function () { $('backupNote').textContent = 'Backup code copied. Keep it somewhere safe — notes, email to yourself, anywhere.'; };
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(code).then(done, function () { $('backupBox').value = code; done(); });
        } else { $('backupBox').value = code; done(); }
      });
    };
    /* v1.0.9, Decision 86 — the second door. COPY serves a transfer you are
       making now; SAVE THE FILE serves loss, where there is no second device to
       paste into and nothing to scan from. Neither covers the other.
       Recorded honestly: a phone backs files up to Google or iCloud on its own.
       That is exactly why it survives a dead phone, and it is the first time
       anything in this line sits on someone else's server — encrypted and
       useless to them, but there. Taken with open eyes, and said on the screen. */
    /* v1.1.1, Decision 120 — reading a saved file back in.
       A file the reader picks himself needs no manifest permission: the picker
       IS the permission, granted per file at the moment he chooses it. So this
       costs nothing in the review and adds nothing to `permissions`.
       It deliberately does NOT restore. It fills the same box a paste would
       fill, and the man still chooses Merge or Replace — the two doors he
       already knows, one of which wipes the device. A button that read a file
       and acted on it in one go would be a Replace with no deliberate act in
       front of it. */
    $('btnLoadFile').onclick = function () {
      var inp = document.createElement('input');
      inp.type = 'file';
      inp.accept = '.txt,text/plain';
      inp.onchange = function () {
        var f = inp.files && inp.files[0];
        if (!f) return;
        var r = new FileReader();
        r.onload = function () {
          var text = String(r.result || '').trim();
          if (!text) { $('backupNote').textContent = 'That file is empty. Nothing was changed.'; return; }
          $('backupBox').value = text;
          /* codeKind() is deliberately TOLERANT — it answers 'bb1' for anything
             it does not recognise, so that a real code whose prefix was lost in
             a paste is still tried rather than refused. That makes it useless
             for telling a shopping list from a backup, so the parser itself is
             the test here, exactly as readCode() does it below. */
          if (E.importCode(text)) {
            $('backupNote').textContent = 'Loaded from ' + f.name + '. Nothing has changed yet — choose Merge or Replace.';
          } else if (E.codeKind(text) === 'newer') {
            // Named, never a generic "invalid" — Decision 85's reasoning. A man
            // told his only copy is rubbish may throw it away.
            $('backupNote').textContent = 'That code came from a newer DrawNigh than this one. It is in the box, but this version cannot read it. Your file is untouched.';
          } else {
            $('backupNote').textContent = 'That file does not hold a DrawNigh code that this version can read. Nothing was changed.';
          }
        };
        r.onerror = function () { $('backupNote').textContent = 'That file could not be read. Nothing was changed.'; };
        r.readAsText(f);
      };
      inp.click();
    };
    $('btnSaveBackup').onclick = function () {
      backupCode(function (code) {
      try {
        var blob = new Blob([code], { type: 'text/plain' });
        var url = URL.createObjectURL(blob);
        var a = document.createElement('a');
        a.href = url;
        a.download = 'drawnigh-' + E.todayStr() + '.txt';
        document.body.appendChild(a); a.click(); document.body.removeChild(a);
        setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
        $('backupNote').textContent = 'Saved as drawnigh-' + E.todayStr() + '.txt, wherever your browser puts downloads.';
      } catch (e) {
        $('backupBox').value = code;
        $('backupNote').textContent = 'This browser would not save a file. The code is in the box instead — copy it from there.';
      }
      });
    };

    // v13 — two clearly-named doors. Merge ADDS (safe in both directions,
    // and a stale code can never destroy good progress). Replace overwrites,
    // which is what you want after losing a phone.
    //
    // v1.0.9, Decision 85 — a code from a newer DrawNigh is refused BY NAME.
    // His code is untouched and unblamed; a generic "invalid" is a lie that
    // could make a man throw away his only copy.
    function readCode() {
      var raw = $('backupBox').value;
      var st = E.importCode(raw);
      if (st) return st;
      var kind = E.codeKind(raw);
      $('backupNote').textContent = (kind === 'newer')
        ? 'That code was made by a newer version of DrawNigh. Update DrawNigh, then paste it again — the code itself is fine, and nothing about it has been changed.'
        : 'That code could not be read. Check that the whole code was pasted, from BB2. or BB1. right to the end.';
      return null;
    }
    $('btnMerge').onclick = function () {
      var st = readCode(); if (!st) return;
      var sBefore = state.streak.days;
      state = E.mergeStates(state, st); lwSnap = null; save();
      $('backupNote').textContent = 'Merged. Nothing was lost — verses read on either device now count as read' +
        (state.streak.days > sBefore ? ', and your streak is now ' + state.streak.days + ' days' : '') + '.';
      renderBadges(); renderSettings();
      /* v1.1.3, F26 — reported by Dickson: after a Replace, "Make a room" did
         nothing until the tab was refreshed. The state was swapped whole, but
         the Secret Place block, the season line, the reminder and the badge
         placement were all still painted from the state that had just been
         thrown away, so the screen described a device that no longer existed.
         Repainted here with exactly the same calls the app makes at startup —
         a restored code should look like a fresh open, because that is what it
         is. Merge gets it too: it can bring a season, and it used to leave the
         old one on the reading screen. */
      closeRoom(); roomStatusLine(); applyBadgeChoice();
      renderSeasonLine(); renderRemindLine(); audioVisible(); scanVisible();
      view = null; current = null; serveNext();
    };
    $('btnRestore').onclick = function () {
      var st = readCode(); if (!st) return;
      if (!confirm('Replace everything on this device with this code? Anything read here and not in the code will be lost.\n\nIf you are moving between two devices you are still using, choose Merge instead.')) return;
      /* v1.0.9, item 3 — the gap is read BEFORE the state is saved, and that
         ordering is load-bearing: rollover() zeroes a streak whose last reading
         day is neither today nor yesterday, and it runs on every load. Ask
         afterwards and there is nothing left to ask about. */
      var info = E.gapInfo(st, null);
      // v1.1.5 — a restore is not a change of mind: nothing is stamped as
      // removed or added by it, so sync cannot carry it to other devices as one.
      state = st; lwSnap = null; save();
      $('backupNote').textContent = 'Progress restored. Welcome back.';
      renderBadges(); renderSettings();
      /* v1.1.3, F26 — reported by Dickson: after a Replace, "Make a room" did
         nothing until the tab was refreshed. The state was swapped whole, but
         the Secret Place block, the season line, the reminder and the badge
         placement were all still painted from the state that had just been
         thrown away, so the screen described a device that no longer existed.
         Repainted here with exactly the same calls the app makes at startup —
         a restored code should look like a fresh open, because that is what it
         is. Merge gets it too: it can bring a season, and it used to leave the
         old one on the reading screen. */
      closeRoom(); roomStatusLine(); applyBadgeChoice();
      renderSeasonLine(); renderRemindLine(); audioVisible(); scanVisible();
      view = null; current = null; serveNext();
      if (info.days > 0) askGap(info);
    };

    /* Decision 76 — the app has no server and nothing to verify against, so it
       says exactly that and lets the man answer for himself.
       Ruling 92 — a code carrying a date gets the real question; only a code
       genuinely without one gets the apology. */
    var gapPending = null;
    function askGap(info) {
      gapPending = info;
      var d = info.days;
      $('gapText').textContent = info.dated
        ? 'This code was last used on ' + longDate(info.anchor) + '. That leaves ' + d.toLocaleString() +
          (d === 1 ? ' day' : ' days') + ' DrawNigh has no record of, and no way to check. Was a verse of Scripture read on every one of them — here, in any other Bible, or in any book at all?'
        : 'This code predates DrawNigh keeping dates, so there is no way to tell when it was made. Your streak comes back as it stood, and the counting begins again today.';
      $('gapYes').style.display = info.dated ? '' : 'none';
      $('gapNo').textContent = info.dated ? 'No, it broke' : 'I understand';
      $('gapOverlay').classList.add('show');
    }
    $('gapYes').onclick = function () {
      E.gapClaim(state, gapPending, true, null); save();
      $('gapOverlay').classList.remove('show');
      $('backupNote').textContent = 'Restored, and the days are counted. Your streak stands at ' + state.streak.days + '.';
      renderBadges(); renderSettings();
    };
    $('gapNo').onclick = function () {
      E.gapClaim(state, gapPending, false, null); save();
      $('gapOverlay').classList.remove('show');
      renderBadges(); renderSettings();
    };
    /* Decision 77 — the door never seals. Decision 78 — and it never costs a
       man a day he really read. */
    $('btnConfess').onclick = function () {
      if (!state.gapClaim) return;
      if (!confirm('Set the streak to the days you have truly read since ' + longDate(state.gapClaim.at) + '?\n\nNothing you really read is taken from you.')) return;
      var n = E.confessGap(state, null); save();
      $('backupNote').textContent = 'Recalibrated. Your streak stands at ' + n + ' — the days you actually read.';
      renderBadges(); renderSettings();
    };

    $('wellAgain').onclick = function () {
      var p = E.getPlan(state, wellPending); if (!p) return;
      E.wellContinue(state, p); save();
      $('wellOverlay').classList.remove('show');
      renderPlans(); renderBadges(); view = null; current = null; serveNext();
    };
    $('wellStop').onclick = function () {
      var p = E.getPlan(state, wellPending); if (!p) return;
      var name = p.name, laps = (p.laps || 0) + 1;
      E.wellEnd(state, p); save();
      $('wellOverlay').classList.remove('show');
      renderPlans(); renderBadges();
      switchScreen('plans');
      toastVerse(name + ' drawn ' + laps + (laps === 1 ? ' time' : ' times') +
        '. The Well is closed; the count stays with the book.', 'Enough for now');
    };

    if ($('tallyAboutBtn')) $('tallyAboutBtn').onclick = function () { if (tallyAllowed()) tallyStop(); else tallyAsk(); };
    $('newsCount').onclick = function () {
      tallyAsk();
      state.newsSeen = NEWS_VER; save();
      $('newsOverlay').classList.remove('show');
    };
    $('newsOk').onclick = function () {
      state.newsSeen = NEWS_VER; save();
      $('newsOverlay').classList.remove('show');
    };
    $('moveGo').onclick = function () { $('moveOverlay').classList.remove('show'); moveGo(); };
    $('moveLater').onclick = function () {
      state.moveLater = E.todayStr(); save();        // asked again the next day
      $('moveOverlay').classList.remove('show');
    };
    $('vodClose').onclick = function () {
      $('vodOverlay').classList.remove('show');
      maybeAskDeclare();          // v1.0.4: never two overlays at once
      newsMaybe();                // 411
    };
  }

  /* Build tests only: on this computer's own address (never on the real
     website, never in the add-on) the test suite can reach a few of the app's
     own functions. Nothing here exists for a reader. */
  try {
    if (!IS_EXT && /^(localhost|127\.0\.0\.1)$/.test(location.hostname)) {
      self.DN_TEST = {
        state: function () { return state; }, askPin: function (w) { askPin(w); },
        openRoom: function () { openRoom(); }, closeRoom: function () { closeRoom(); },
        runSync: function (w) { return runSync(w || 'now'); }, save: function () { save(); },
        roomKeyHeld: function () { return !!roomKey; }, backupCode: backupCode,
        serveNext: function () { view = null; current = null; serveNext(); }
      };
    }
  } catch (e) {}

  // ---------- Start ----------
  /* v1.1.5 — if the website has just come back from Google, the answer is in
     the address; it is read (and cleared from the address) before anything
     else looks at it. The add-on asks Firefox what it has been allowed. */
  if (DRIVE) DRIVE.configure(IS_EXT);
  var authBack = DRIVE ? DRIVE.takeRedirect() : Promise.resolve(null);
  Promise.all([
    fetch('bible.json').then(function (r) { return r.json(); }),
    fetch('notes.json').then(function (r) { return r.json(); }).catch(function () { return {}; }),
    extPermsInit(),
    chapLoad()                  // v1.1.10 — chapters kept on the phone (392)
  ]).then(function (both) {
    BIBLE = both[0];
    NOTES = both[1];
    E.loadState(function (st) {
      state = st; save(); // persist rollover
      wire();
      wireTithe();              // v1.1.8
      paintVersion();
      setPills();
      renderBadges();
      prayVisible();            // v1.0.4
      bootTithe();              // v1.1.8 — before a prayer resolves, so it is counted
      resumePrayOnLoad();       // v1.0.9 — Decision 51: a prayer survives being closed
      E.recordMilestones(state);// v1.0.9 — and dates anything reached while away
      updateDots();             // v1.0.4
      // v1.1.0
      renderSeasonLine();
      renderRemindLine();
      audioVisible();
      scanVisible();
      roomStatusLine();
      applyBadgeChoice();
      applyTextSize();          // v1.1.10 — 408
      E.nltExpire(state);       // v1.1.10 — 355: kept words past 30 days go
      var movedIn = moveIn();   // v1.1.10 — 403: progress carried in the link
      serveNext();
      greetVOD();
      armMoment();
      maybeAskDeclare();        // v1.0.4
      newsMaybe();              // v1.1.10 — 411
      tallyTick();              // v1.1.10 — 389
      paintTallyAbout();        // F1
      if (!movedIn) setTimeout(moveOffer, 4000);   // v1.1.10 — 403
      // 352 — the BSB: inside the add-on; fetched quietly after the first open on the website.
      setTimeout(bsbLoad, IS_EXT ? 0 : 3000);
      document.addEventListener('visibilitychange', function () { if (!document.hidden) tallyTick(); });
      // deep links from popup/content: #plans etc.
      var h = location.hash.replace('#', '');
      if (['books', 'plans', 'favs', 'settings'].indexOf(h) >= 0) switchScreen(h);
      authBack.then(syncBoot, function () { syncBoot(null); });   // v1.1.5
    });
  });
})();
