/* ============================================================
   DrawNigh — engine.js
   "Nearer to God, bit by bit."
   The single source of truth for state, counting rules, plans,
   streaks, favorites, catch-up, and BB1. backup codes.
   Runs in the app page, the launcher popup, the content script,
   and Node (for tests). No UI code lives here.
   ============================================================ */
(function (root) {
  'use strict';

  // ---------- Bible structure (names + verses per chapter) ----------
  // Full text is NOT embedded here; only the shape, so the engine can
  // map references <-> global verse numbers without the 4.4 MB text.
  var COUNTS = [["Genesis",[31,25,24,26,32,22,24,22,29,32,32,20,18,24,21,16,27,33,38,18,34,24,20,67,34,35,46,22,35,43,55,32,20,31,29,43,36,30,23,23,57,38,34,34,28,34,31,22,33,26]],["Exodus",[22,25,22,31,23,30,25,32,35,29,10,51,22,31,27,36,16,27,25,26,36,31,33,18,40,37,21,43,46,38,18,35,23,35,35,38,29,31,43,38]],["Leviticus",[17,16,17,35,19,30,38,36,24,20,47,8,59,57,33,34,16,30,37,27,24,33,44,23,55,46,34]],["Numbers",[54,34,51,49,31,27,89,26,23,36,35,16,33,45,41,50,13,32,22,29,35,41,30,25,18,65,23,31,40,16,54,42,56,29,34,13]],["Deuteronomy",[46,37,29,49,33,25,26,20,29,22,32,32,18,29,23,22,20,22,21,20,23,30,25,22,19,19,26,68,29,20,30,52,29,12]],["Joshua",[18,24,17,24,15,27,26,35,27,43,23,24,33,15,63,10,18,28,51,9,45,34,16,33]],["Judges",[36,23,31,24,31,40,25,35,57,18,40,15,25,20,20,31,13,31,30,48,25]],["Ruth",[22,23,18,22]],["1 Samuel",[28,36,21,22,12,21,17,22,27,27,15,25,23,52,35,23,58,30,24,43,15,23,29,22,44,25,12,25,11,31,13]],["2 Samuel",[27,32,39,12,25,23,29,18,13,19,27,31,39,33,37,23,29,33,43,26,22,51,39,25]],["1 Kings",[53,46,28,34,18,38,51,66,28,29,43,33,34,31,34,34,24,46,21,43,29,54]],["2 Kings",[18,25,27,44,27,33,20,29,37,36,21,21,25,29,38,20,41,37,37,21,26,20,37,20,30]],["1 Chronicles",[54,55,24,43,26,81,40,40,44,14,47,40,14,17,29,43,27,17,19,8,30,19,32,31,31,32,34,21,30]],["2 Chronicles",[17,18,17,22,14,42,22,18,31,19,23,16,22,15,19,14,19,34,11,37,20,12,21,27,28,23,9,27,36,27,21,33,25,33,27,23]],["Ezra",[11,70,13,24,17,22,28,36,15,44]],["Nehemiah",[11,20,32,23,19,19,73,18,38,39,36,47,31]],["Esther",[22,23,15,17,14,14,10,17,32,3]],["Job",[22,13,26,21,27,30,21,22,35,22,20,25,28,22,35,22,16,21,29,29,34,30,17,25,6,14,23,28,25,31,40,22,33,37,16,33,24,41,30,24,34,17]],["Psalms",[6,12,8,8,12,10,17,9,20,18,7,8,6,7,5,11,15,50,14,9,13,31,6,10,22,12,14,9,11,12,24,11,22,22,28,12,40,22,13,17,13,11,5,26,17,11,9,14,20,23,19,9,6,7,23,13,11,11,17,12,8,12,11,10,13,20,7,35,36,5,24,20,28,23,10,12,20,72,13,19,16,8,18,12,13,17,7,18,52,17,16,15,5,23,11,13,12,9,9,5,8,28,22,35,45,48,43,13,31,7,10,10,9,8,18,19,2,29,176,7,8,9,4,8,5,6,5,6,8,8,3,18,3,3,21,26,9,8,24,13,10,7,12,15,21,10,20,14,9,6]],["Proverbs",[33,22,35,27,23,35,27,36,18,32,31,28,25,35,33,33,28,24,29,30,31,29,35,34,28,28,27,28,27,33,31]],["Ecclesiastes",[18,26,22,16,20,12,29,17,18,20,10,14]],["Song of Solomon",[17,17,11,16,16,13,13,14]],["Isaiah",[31,22,26,6,30,13,25,22,21,34,16,6,22,32,9,14,14,7,25,6,17,25,18,23,12,21,13,29,24,33,9,20,24,17,10,22,38,22,8,31,29,25,28,28,25,13,15,22,26,11,23,15,12,17,13,12,21,14,21,22,11,12,19,12,25,24]],["Jeremiah",[19,37,25,31,31,30,34,22,26,25,23,17,27,22,21,21,27,23,15,18,14,30,40,10,38,24,22,17,32,24,40,44,26,22,19,32,21,28,18,16,18,22,13,30,5,28,7,47,39,46,64,34]],["Lamentations",[22,22,66,22,22]],["Ezekiel",[28,10,27,17,17,14,27,18,11,22,25,28,23,23,8,63,24,32,14,49,32,31,49,27,17,21,36,26,21,26,18,32,33,31,15,38,28,23,29,49,26,20,27,31,25,24,23,35]],["Daniel",[21,49,30,37,31,28,28,27,27,21,45,13]],["Hosea",[11,23,5,19,15,11,16,14,17,15,12,14,16,9]],["Joel",[20,32,21]],["Amos",[15,16,15,13,27,14,17,14,15]],["Obadiah",[21]],["Jonah",[17,10,10,11]],["Micah",[16,13,12,13,15,16,20]],["Nahum",[15,13,19]],["Habakkuk",[17,20,19]],["Zephaniah",[18,15,20]],["Haggai",[15,23]],["Zechariah",[21,13,10,14,11,15,14,23,17,12,17,14,9,21]],["Malachi",[14,17,18,6]],["Matthew",[25,22,17,25,48,34,29,34,38,42,30,50,58,36,39,28,27,35,30,34,46,45,39,51,46,74,66,20]],["Mark",[45,28,35,40,43,56,36,37,50,52,33,44,37,72,47,20]],["Luke",[80,52,38,44,39,49,50,56,62,42,54,59,35,35,32,31,37,43,48,47,38,71,56,53]],["John",[51,25,36,54,47,71,53,59,41,42,57,50,38,31,27,33,26,40,42,31,25]],["Acts",[26,47,26,37,42,15,60,40,43,48,30,25,52,28,41,40,34,28,41,38,40,30,35,27,27,32,44,31]],["Romans",[32,29,31,25,21,23,25,39,33,21,36,21,14,23,33,27]],["1 Corinthians",[31,16,23,21,13,20,40,13,27,33,34,31,13,40,58,24]],["2 Corinthians",[24,17,18,18,21,18,16,24,15,18,33,21,14]],["Galatians",[24,21,29,31,26,18]],["Ephesians",[23,22,21,32,33,24]],["Philippians",[30,30,21,23]],["Colossians",[29,23,25,18]],["1 Thessalonians",[10,20,13,18,28]],["2 Thessalonians",[12,17,18]],["1 Timothy",[20,15,16,16,25,21]],["2 Timothy",[18,26,17,22]],["Titus",[16,15,15]],["Philemon",[25]],["Hebrews",[14,18,19,16,14,20,28,13,28,39,40,29,25]],["James",[27,26,18,17,20]],["1 Peter",[25,25,22,19,14]],["2 Peter",[21,22,18]],["1 John",[10,29,24,21,21]],["2 John",[13]],["3 John",[15]],["Jude",[25]],["Revelation",[20,29,22,11,14,17,17,13,21,11,19,18,18,20,8,21,18,24,21,15,27,21]]];

  var BOOKS = COUNTS.map(function (b) { return b[0]; });
  var TOTAL_VERSES = 0;
  var BOOK_OFFSET = [];   // global index of each book's first verse
  var CHAP_OFFSET = [];   // per book: global index of each chapter's first verse
  (function () {
    for (var b = 0; b < COUNTS.length; b++) {
      BOOK_OFFSET.push(TOTAL_VERSES);
      var chs = COUNTS[b][1], co = [];
      for (var c = 0; c < chs.length; c++) { co.push(TOTAL_VERSES); TOTAL_VERSES += chs[c]; }
      CHAP_OFFSET.push(co);
    }
  })();
  var OT_END = BOOK_OFFSET[39]; // Matthew's first verse = end of OT

  // ---------- Reference <-> global index ----------
  function refToIndex(b, c, v) { return CHAP_OFFSET[b][c] + v; }
  function indexToRef(i) {
    var b = 0;
    while (b + 1 < BOOK_OFFSET.length && BOOK_OFFSET[b + 1] <= i) b++;
    var co = CHAP_OFFSET[b], c = 0;
    while (c + 1 < co.length && co[c + 1] <= i) c++;
    return [b, c, i - co[c]];
  }
  function refLabel(b, c, v) { return BOOKS[b] + ' ' + (c + 1) + ':' + (v + 1); }
  function bookOf(i) {                                          // v1.0.4
    var b = 0;
    while (b + 1 < BOOK_OFFSET.length && BOOK_OFFSET[b + 1] <= i) b++;
    return b;
  }

  // ---------- Bitsets (stored as base64) ----------
  function bitsNew(n) { return new Uint8Array(Math.ceil(n / 8)); }
  function bitGet(u8, i) { return (u8[i >> 3] >> (i & 7)) & 1; }
  function bitSet(u8, i) { u8[i >> 3] |= (1 << (i & 7)); }
  function bitClear(u8, i) { u8[i >> 3] &= ~(1 << (i & 7)); }   // v1.0.4 (laps)
  function bitCount(u8) {
    var n = 0;
    for (var i = 0; i < u8.length; i++) { var x = u8[i]; while (x) { n += x & 1; x >>= 1; } }
    return n;
  }
  function b64FromBits(u8) {
    var s = '';
    for (var i = 0; i < u8.length; i++) s += String.fromCharCode(u8[i]);
    return _btoa(s);
  }
  function bitsFromB64(str, n) {
    var u8 = bitsNew(n);
    if (!str) return u8;
    var s = _atob(str);
    for (var i = 0; i < s.length && i < u8.length; i++) u8[i] = s.charCodeAt(i);
    return u8;
  }
  // btoa/atob that also work in Node
  function _btoa(s) {
    if (typeof btoa === 'function') return btoa(s);
    return Buffer.from(s, 'binary').toString('base64');
  }
  function _atob(s) {
    if (typeof atob === 'function') return atob(s);
    return Buffer.from(s, 'base64').toString('binary');
  }

  // ---------- Dates (phone's local time) ----------
  function todayStr(now) {
    var d = now ? new Date(now) : new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function yesterdayStr(now) {
    var d = now ? new Date(now) : new Date();
    d.setDate(d.getDate() - 1);
    return todayStr(d.getTime());
  }

  // ---------- Fresh state ----------
  function newState() {
    return {
      v: 1,
      today: { date: todayStr(), count: 0, seen: [] },   // v13: seen = verses already credited today
      streak: { days: 0, last: null },
      positions: {},            // bookIndex -> [chapter, verse] (next to read)
      favorites: [],            // [ [b,c,v], ... ] in the order saved
      globalRead: '',           // base64 bitset over all 31,100 verses
      plans: [],                // see makePlan()
      activePlanId: null,
      settings: {
        momentSource: 'plan',   // 'plan' = active reading plan, 'pp' = Psalms & Proverbs, 'fav' = Favorites
        momentMins: 60,         // Verse of the Moment (inside the app)
        siteEnabled: true,      // comic-time pop-ups on websites
        siteMins: 20,           // minutes on a page before a card appears
        showNotes: false,       // v13: translators' margin notes under the verse
        cardPos: null           // v13: dragged card position on desktop {x,y}
      },
      vod: null,                // { date, ref:[b,c,v] } Verse of the Day
      planSeq: 0                // id counter for plans
    };
  }
  // Everything added in v1.0.4 is filled in by migrate(), so a fresh state and
  // an updated one end up identical — one definition, no drift.
  function newStateFull() { return migrate(newState()); }

  // ---------- Day rollover (call on every load / before counting) ----------
  function rollover(state, now) {
    migrate(state);                                     // v1.0.4
    var t = todayStr(now);
    if (state.today.date !== t) {
      // v1.0.4: before the day is cleared, write it into the day log the plan
      // ladder reads. Nothing here counts anything; it only records what was.
      logDay(state, state.today.date, state.today.count);
      state.today.date = t; state.today.count = 0; state.today.seen = [];
    }
    if (!state.today.seen) state.today.seen = [];
    // A streak survives only if the last reading day is today or yesterday.
    if (state.streak.last && state.streak.last !== t && state.streak.last !== yesterdayStr(now)) {
      try { repairOpen(state, state.streak.days, state.streak.last, now); } catch (e) {}   // v1.1.10 — 400
      state.streak.days = 0; state.streak.last = null;
    }
    try { titheRoll(state, now); } catch (e) {}          // v1.1.8 — settles days and Saturdays
  }

  // v1.0.4: fills in anything a older saved state does not have yet. Additive
  // only — it never overwrites a value the reader already has, so an update
  // cannot disturb existing reading, plans, streaks or settings.
  function migrate(state) {
    var s = state.settings || (state.settings = {});
    if (s.pray === undefined)        s.pray = false;      // timer off unless switched on
    // v1.0.5: prayer lengths are held in SECONDS, because a breath prayer is
    // seconds long — the practice this was built for. Anyone who set a length
    // when these were whole minutes keeps exactly what they chose.
    if (s.praySecs === undefined) {
      s.praySecs = (s.prayMins !== undefined) ? s.prayMins * 60 : 300;
    }
    if (s.prayStretchSecs === undefined) {
      s.prayStretchSecs = (s.prayStretch !== undefined) ? s.prayStretch * 60 : 300;
    }
    delete s.prayMins; delete s.prayStretch;              // superseded
    if (s.prayChime === undefined)   s.prayChime = 'single';
    if (s.prayVol === undefined)     s.prayVol = 0.5;
    if (s.dryMins === undefined)     s.dryMins = 5;       // dry-out card interval
    if (state.lap === undefined)         state.lap = '';
    if (state.completions === undefined) state.completions = {};   // bookIndex -> times finished
    if (state.declared === undefined)    state.declared = 0;       // Bibles finished before DrawNigh
    if (state.declaredAsked === undefined) state.declaredAsked = false;
    if (state.dayLog === undefined)      state.dayLog = {};        // 'YYYY-MM-DD' -> verses that day
    if (state.badgeSeen === undefined)   state.badgeSeen = [];     // badge ids already looked at
    if (state.ladder === undefined)      state.ladder = { lastCheck: null, offer: null };
    // v1.0.9
    if (state.prayRun === undefined)     state.prayRun = null;     // a prayer outlives the screen
    if (state.gems === undefined)        state.gems = [];          // ⚡ Gems of Light
    if (state.gapClaim === undefined)    state.gapClaim = null;    // an honest claim, still confessable
    if (state.milestones === undefined)  state.milestones = [];    // dated record of tiers reached
    // v1.1.0
    if (state.markAt === undefined)      state.markAt = {};        // the day a ⚡ or ♥ was made
    if (state.seasons === undefined)     state.seasons = { now: null, past: [] };
    if (state.room === undefined)        state.room = null;        // The Secret Place, sealed
    if (state.audioRun === undefined)    state.audioRun = null;    // where a reading aloud had reached
    /* v1.1.4 (NLT), Decisions 195 and 199 — the translation the app OPENS in
       (the flip on the reading screen is a sitting, and is never written down),
       and the NLT words kept with a marked verse. `out` is the day the daily
       allowance was found exhausted; it is a fact about today on this phone,
       so it never travels in a backup code. */
    if (s.translation === undefined)     s.translation = 'kjv';
    if (state.nlt === undefined)         state.nlt = { kept: {}, out: null };
    if (!state.nlt.kept)                 state.nlt.kept = {};
    /* v1.1.10 — five Bibles (350, 419). The reference Bible for compare starts
       as the KJV; "All" compares every Bible, until he unticks some. `api` holds
       the day the month's allowance was found used up — a fact about this phone,
       never carried in a backup. Kept words get their 30-day date (355). */
    if (s.refBible === undefined)        s.refBible = 'kjv';
    if (s.allBibles === undefined)       s.allBibles = ['kjv', 'bsb', 'nlt', 'nkjv', 'amp'];
    if (s.textSize === undefined)        s.textSize = 0;            // 408 — the middle step
    if (state.api === undefined)         state.api = { outUntil: null };
    repairMigrate(state);                                          // v1.1.10 — 400
    nltExpire(state);
    titheMigrate(state);                                           // v1.1.8 — Tithe of the Day
    seedLapFromHistory(state);                                     // v1.0.6
    repairCatchUpLaps(state);                                      // v1.1.0, finding 6
    // v1.0.9: history starts when dates start. Everything already earned on the
    // day this lands is the baseline and never gets a date — no backfill, no
    // undated entries, no fill-in screen. Only what is reached from now is dated.
    if (state.msBase === undefined)      state.msBase = earnedBadges(state);
    return state;
  }

  /* v1.1.0 — repairing what finding 6 already cost.
     Fixing catchUpApply stops the loss from here on; it cannot give back a
     completion that was never banked. This does, and only where it is provably
     safe: a book whose every verse is in globalRead but which has never been
     banked at all. seedLapFromHistory already banked every complete book once
     (and set lapSeeded), so after that a fully-read book carries a completion —
     unless a Catch me up finished it and the lap never heard about it.
     A book already banked is left alone: its lap was cleared on purpose, and a
     partial lap there is a second reading in progress, not damage.
     Once only, and the flag is what guarantees it. */
  function repairCatchUpLaps(state) {
    if (state.lapRepaired) return 0;
    state.lapRepaired = true;
    if (!state.lapSeeded) return 0;          // seeding has not run yet; it will bank them
    var g = bitsFromB64(state.globalRead, TOTAL_VERSES), fixed = 0;
    for (var b = 0; b < 66; b++) {
      if ((state.completions && state.completions[b]) > 0) continue;
      var r = bookRange(b), whole = true, i;
      for (i = r[0]; i < r[1]; i++) { if (!bitGet(g, i)) { whole = false; break; } }
      if (!whole) continue;
      /* Banked directly, not by walking lapMark over the book: lapMark clears
         the lap the moment the book fills, so the remaining calls would write
         the cleared verses straight back in and leave a part-read book behind.
         (It did exactly that on the first attempt — 816 of Genesis left in a
         lap that should have been empty.) One bank, one clear. */
      var lap = bitsFromB64(state.lap, TOTAL_VERSES);
      for (i = r[0]; i < r[1]; i++) bitClear(lap, i);
      state.lap = b64FromBits(lap);
      state.completions[b] = (state.completions[b] || 0) + 1;
      fixed++;
    }
    return fixed;
  }

  /* ---------- v1.1.4 (NLT), Decision 199 — what may be kept ----------
     A marked verse keeps its NLT words, under Tyndale's own two conditions:
     never more than 500 verses, and never a complete book. The cap is THEIR
     published free-quotation number, not one we chose, and it is checked
     BEFORE each save so it cannot tip over. Jude is 25 verses and 3 John 14,
     so a keen reader could complete one without trying. */
  /* v1.1.10, Decision 420 — the old 500-verse cap was Tyndale's own number
     for their own API. The licensed Bibles now come through API.Bible, whose
     rule is different: kept words are refreshed at least every 30 days (355).
     So the cap goes, and a date comes: each kept verse carries the moment its
     words were fetched, and past 30 days only the reference is kept. */
  var NLT_CAP = Infinity;
  var KEEP_MS = 30 * 86400000;
  function nltSlot(b, c, v) { return b + '.' + c + '.' + v; }
  function nltStore(state) {
    if (!state.nlt) state.nlt = { kept: {}, out: null };
    if (!state.nlt.kept) state.nlt.kept = {};
    return state.nlt.kept;
  }
  function nltKeptCount(state) { var k = nltStore(state), n = 0, q; for (q in k) n++; return n; }
  function nltWords(state, b, c, v, now) {
    var e = nltStore(state)[nltSlot(b, c, v)];
    if (!e || !e.t) return '';
    if (e.at && (now || Date.now()) - e.at > KEEP_MS) return '';
    return e.t;
  }
  function nltWordsVersion(state, b, c, v) {
    var e = nltStore(state)[nltSlot(b, c, v)];
    return (e && e.v) || 'NLT';
  }
  // 355 — past 30 days the words go and the reference stays.
  function nltExpire(state, now) {
    var k = nltStore(state), n = 0;
    now = now || Date.now();
    for (var q in k) {
      var e = k[q];
      if (e && e.t && (!e.at || now - e.at > KEEP_MS)) {
        if (!e.at) { e.at = now; continue; }      // kept before 1.1.10: the 30 days start today
        k[q] = { v: e.v || 'NLT' }; n++;
      }
    }
    return n;
  }
  function nltBookCount(state, b) {
    var k = nltStore(state), n = 0, q;
    for (q in k) if (parseInt(q, 10) === b) n++;
    return n;
  }
  function bookVerseCount(b) { var r = bookRange(b); return r[1] - r[0]; }
  function nltCanKeep(state, b, c, v) {
    if (nltWords(state, b, c, v)) return { ok: true };
    if (nltKeptCount(state) >= NLT_CAP) return { ok: false, why: 'cap' };
    if (nltBookCount(state, b) + 1 >= bookVerseCount(b)) return { ok: false, why: 'book' };
    return { ok: true };
  }
  function nltKeep(state, b, c, v, text, ver, now) {
    var can = nltCanKeep(state, b, c, v);
    if (!can.ok) return can;
    if (!text) return { ok: false, why: 'none' };
    nltStore(state)[nltSlot(b, c, v)] = { t: String(text), v: ver || 'NLT', at: now || Date.now() };
    return { ok: true };
  }
  function nltDrop(state, b, c, v) { delete nltStore(state)[nltSlot(b, c, v)]; }
  /* A merge can carry two devices past either condition, so both are enforced
     again on whatever the merge produced. Nothing is lost that matters: the
     mark and the reference stay, and the words come back when the verse is
     opened with a connection. */
  function nltTrim(state) {
    var k = nltStore(state), keys = Object.keys(k), i, dropped = 0;
    var byBook = {};
    for (i = 0; i < keys.length; i++) {
      var b = parseInt(keys[i], 10);
      (byBook[b] = byBook[b] || []).push(keys[i]);
    }
    for (var bb in byBook) {
      var whole = bookVerseCount(parseInt(bb, 10));
      while (byBook[bb].length >= whole) { delete k[byBook[bb].pop()]; dropped++; }
    }
    keys = Object.keys(k).sort();
    while (keys.length > NLT_CAP) { delete k[keys.pop()]; dropped++; }
    return dropped;
  }

  // ---------- v1.0.6: crediting reading done before badges existed ----------
  // globalRead has always held a tick against every verse the reader has ever
  // read, and it has always travelled inside the backup code. The badges read
  // the lap instead, which is new — so restoring an older code left every book
  // dark despite the reading being right there. This fills the lap in from that
  // record ONCE and banks every book already complete.
  //
  // Once only, and the flag is what guarantees it: banking a book clears it
  // from the lap, so a second run would see those books whole again and credit
  // them twice. A reader's Well would climb on its own every time they opened
  // the app. It must happen exactly one time and never again.
  //
  // What it can and cannot know: globalRead records THAT a verse was read, never
  // how often. So a book read nine times comes back as one. That is the honest
  // floor, not a guess — whole-Bible history is declared at setup instead.
  function seedLapFromHistory(state) {
    if (state.lapSeeded) return;
    state.lapSeeded = true;
    if (!state.globalRead) return;                 // nothing to credit
    if (state.lap) return;                         // already keeping a lap
    var lap = bitsFromB64(state.globalRead, TOTAL_VERSES);
    for (var b = 0; b < 66; b++) {
      var r = bookRange(b), done = true;
      for (var i = r[0]; i < r[1]; i++) { if (!bitGet(lap, i)) { done = false; break; } }
      if (!done) continue;                         // partly read: leave it in the lap
      for (var j = r[0]; j < r[1]; j++) bitClear(lap, j);
      if (!state.completions[b]) state.completions[b] = 1;
    }
    state.lap = b64FromBits(lap);
  }

  // ---------- v1.0.4: the day log (the ladder's only memory) ----------
  // It records what WAS read, never what was missed. There is no debt here and
  // no missed-day tally — an absent day is simply a day with no entry.
  function logDay(state, date, count) {
    if (!date || !count) return;
    if (!state.dayLog) state.dayLog = {};
    state.dayLog[date] = (state.dayLog[date] || 0) + count;
    // keep roughly two years; the deepest ladder rung only looks back one
    var keys = Object.keys(state.dayLog).sort();
    while (keys.length > 800) { delete state.dayLog[keys.shift()]; }
  }
  function versesOn(state, date, now) {
    if (date === todayStr(now)) return state.today.count || 0;
    return (state.dayLog && state.dayLog[date]) || 0;
  }

  // ---------- v1.0.4: laps and completions ----------
  function bookRange(b) {
    return [BOOK_OFFSET[b], (b + 1 < 66) ? BOOK_OFFSET[b + 1] : TOTAL_VERSES];
  }
  function lapMark(state, gi) {
    var lap = bitsFromB64(state.lap, TOTAL_VERSES);
    if (bitGet(lap, gi)) return;
    bitSet(lap, gi);
    // did that finish the book?
    var b = bookOf(gi), r = bookRange(b), done = true;
    for (var i = r[0]; i < r[1]; i++) { if (!bitGet(lap, i)) { done = false; break; } }
    if (done) {
      for (var j = r[0]; j < r[1]; j++) bitClear(lap, j);   // the lap starts again
      state.completions[b] = (state.completions[b] || 0) + 1;
    }
    state.lap = b64FromBits(lap);
  }
  function bookCompletions(state, b) { return (state.completions && state.completions[b]) || 0; }
  // A Bible is finished when every book has been finished — so the number of
  // whole Bibles is the number of times the LEAST-read book has come round.
  function bibleCompletions(state) {
    var least = Infinity;
    for (var b = 0; b < 66; b++) least = Math.min(least, bookCompletions(state, b));
    return (least === Infinity ? 0 : least) + (state.declared || 0);
  }

  function creditDay(state, n, now) {
    rollover(state, now);
    var t = todayStr(now);
    if (state.streak.last !== t) {
      state.streak.days = (state.streak.last === yesterdayStr(now)) ? state.streak.days + 1 : 1;
      state.streak.last = t;
    }
    state.today.count += n;
  }

  // v9: per-plan today counter (🎯). Rolls over lazily by date.
  function planCreditToday(plan, n, now) {
    var t = todayStr(now);
    if (plan.todayDate !== t) { plan.todayDate = t; plan.todayCount = 0; }
    plan.todayCount += n;
  }
  function planTodayCount(plan, now) {
    return plan.todayDate === todayStr(now) ? (plan.todayCount || 0) : 0;
  }

  // ---------- Plan scope ----------
  // scopeType: 'full' | 'nt' | 'ot' | 'books' | 'favorites'
  // 'books' uses plan.scopeBooks = [bookIndex,...] in canonical order.
  // 'favorites' uses plan.scopeRefs = snapshot of favorites at creation.
  function scopeIndices(plan) {
    var out = [], i;
    if (plan.scopeType === 'days') return daysMap(plan.daysKey).order.slice();
    if (plan.scopeType === 'full') { for (i = 0; i < TOTAL_VERSES; i++) out.push(i); }
    else if (plan.scopeType === 'ot') { for (i = 0; i < OT_END; i++) out.push(i); }
    else if (plan.scopeType === 'nt') { for (i = OT_END; i < TOTAL_VERSES; i++) out.push(i); }
    else if (plan.scopeType === 'books' || plan.scopeType === 'well') {   // v1.0.9: a Well is one book
      var bs = plan.scopeBooks.slice().sort(function (a, b) { return a - b; });
      for (var k = 0; k < bs.length; k++) {
        var b = bs[k], start = BOOK_OFFSET[b];
        var end = (b + 1 < 66) ? BOOK_OFFSET[b + 1] : TOTAL_VERSES;
        for (i = start; i < end; i++) out.push(i);
      }
    } else if (plan.scopeType === 'favorites') {
      for (i = 0; i < plan.scopeRefs.length; i++) {
        var r = plan.scopeRefs[i];
        out.push(refToIndex(r[0], r[1], r[2]));
      }
    }
    return out;
  }
  function scopeSize(plan) {
    if (plan.scopeType === 'days') return daysMap(plan.daysKey).order.length;
    if (plan.scopeType === 'full') return TOTAL_VERSES;
    if (plan.scopeType === 'ot') return OT_END;
    if (plan.scopeType === 'nt') return TOTAL_VERSES - OT_END;
    if (plan.scopeType === 'favorites') return plan.scopeRefs.length;
    var n = 0;
    for (var k = 0; k < plan.scopeBooks.length; k++) {
      var b = plan.scopeBooks[k];
      n += ((b + 1 < 66) ? BOOK_OFFSET[b + 1] : TOTAL_VERSES) - BOOK_OFFSET[b];
    }
    return n;
  }
  // Position of a global verse index inside a plan's scope, or -1.
  function scopePos(plan, gi) {
    if (plan.scopeType === 'days') return daysMap(plan.daysKey).pos[gi];
    if (plan.scopeType === 'full') return gi;
    if (plan.scopeType === 'ot') return gi < OT_END ? gi : -1;
    if (plan.scopeType === 'nt') return gi >= OT_END ? gi - OT_END : -1;
    if (plan.scopeType === 'favorites') {
      for (var i = 0; i < plan.scopeRefs.length; i++) {
        var r = plan.scopeRefs[i];
        if (refToIndex(r[0], r[1], r[2]) === gi) return i;
      }
      return -1;
    }
    var bs = plan.scopeBooks.slice().sort(function (a, b) { return a - b; });
    var off = 0;
    for (var k = 0; k < bs.length; k++) {
      var b = bs[k], start = BOOK_OFFSET[b];
      var end = (b + 1 < 66) ? BOOK_OFFSET[b + 1] : TOTAL_VERSES;
      if (gi >= start && gi < end) return off + (gi - start);
      off += end - start;
    }
    return -1;
  }
  // Global index of the verse at a given scope position.
  function scopeIndexAt(plan, pos) {
    if (plan.scopeType === 'days') { var dm = daysMap(plan.daysKey); return (pos >= 0 && pos < dm.order.length) ? dm.order[pos] : -1; }
    if (plan.scopeType === 'full') return pos;
    if (plan.scopeType === 'ot') return pos;
    if (plan.scopeType === 'nt') return OT_END + pos;
    if (plan.scopeType === 'favorites') {
      var r = plan.scopeRefs[pos];
      return refToIndex(r[0], r[1], r[2]);
    }
    var bs = plan.scopeBooks.slice().sort(function (a, b) { return a - b; });
    for (var k = 0; k < bs.length; k++) {
      var b = bs[k], start = BOOK_OFFSET[b];
      var len = ((b + 1 < 66) ? BOOK_OFFSET[b + 1] : TOTAL_VERSES) - start;
      if (pos < len) return start + pos;
      pos -= len;
    }
    return -1;
  }


  /* ============================================================
     v1.1.10 — 90 / 180 Days Through the Bible (P1–P10, 405)
     From Strive: The Bible for Men (Zondervan). "They should get the
     credit. It's their plan."

     Each day is the printed day — two Old Testament parts and one New
     Testament part (P1, P2). Days carry no dates: miss days and carry on
     where you stopped; the end date moves, and reading ahead is allowed
     (P3). Jeremiah 24 is printed on Days 57 and 58; no one reads a verse
     twice, so on Day 58 it is already read (P9). The 180 is each printed day
     cut in two at a chapter end, order kept (P7) — with one change, his:
     Psalm 119 is cut at the end of one of its 22 sections, Days 53 and 54
     (405). Each range: [book, chapter, verse, chapter, verse], inclusive.
     ============================================================ */
  var PLAN_DAYS = {"90":[[[[0,0,0,4,31]],[[17,0,0,5,29]],[[39,0,0,2,16]]],[[[0,5,0,9,31]],[[17,6,0,11,24]],[[39,3,0,5,33]]],[[[0,10,0,14,20]],[[17,12,0,17,20]],[[39,6,0,8,37]]],[[[0,15,0,19,17]],[[17,18,0,23,24]],[[39,9,0,11,49]]],[[[0,20,0,24,33]],[[17,24,0,29,30]],[[39,12,0,14,38]]],[[[0,25,0,29,42]],[[17,30,0,35,32]],[[39,15,0,17,34]]],[[[0,30,0,34,28]],[[17,36,0,41,16]],[[39,18,0,20,45]]],[[[0,35,0,39,22]],[[18,0,0,5,9]],[[39,21,0,23,50]]],[[[0,40,0,44,27]],[[18,6,0,11,7]],[[39,24,0,25,73]]],[[[0,45,0,49,25]],[[18,12,0,17,49]],[[39,26,0,27,19]]],[[[1,0,0,4,22]],[[18,18,0,23,9]],[[40,0,0,2,34]]],[[[1,5,0,9,28]],[[18,24,0,29,11]],[[40,3,0,5,55]]],[[[1,10,0,14,26]],[[18,30,0,35,11]],[[40,6,0,8,49]]],[[[1,15,0,19,25]],[[18,36,0,41,10]],[[40,9,0,11,43]]],[[[1,20,0,24,39]],[[18,42,0,47,13]],[[40,12,0,13,71]]],[[[1,25,0,29,37]],[[18,48,0,53,6]],[[40,14,0,15,19]]],[[[1,30,0,34,34]],[[18,54,0,59,11]],[[41,0,0,2,37]]],[[[1,35,0,39,37]],[[18,60,0,65,19]],[[41,3,0,5,48]]],[[[2,0,0,4,18]],[[18,66,0,71,19]],[[41,6,0,8,61]]],[[[2,5,0,9,19]],[[18,72,0,77,71]],[[41,9,0,11,58]]],[[[2,10,0,14,32]],[[18,78,0,83,11]],[[41,12,0,14,31]]],[[[2,15,0,18,36]],[[18,84,0,89,16]],[[41,15,0,17,42]]],[[[2,19,0,22,43]],[[18,90,0,95,12]],[[41,18,0,20,37]]],[[[2,23,0,26,33]],[[18,96,0,101,27]],[[41,21,0,23,52]]],[[[3,0,0,4,30]],[[18,102,0,107,12]],[[42,0,0,2,35]]],[[[3,5,0,9,35]],[[18,108,0,113,7]],[[42,3,0,5,70]]],[[[3,10,0,14,40]],[[18,114,0,119,6]],[[42,6,0,8,40]]],[[[3,15,0,18,21]],[[18,120,0,125,5]],[[42,9,0,11,49]]],[[[3,19,0,22,29]],[[18,126,0,131,17]],[[42,12,0,14,26]]],[[[3,23,0,26,22]],[[18,132,0,137,7]],[[42,15,0,17,39]]],[[[3,27,0,31,41]],[[18,138,0,143,14]],[[42,18,0,20,24]]],[[[3,32,0,35,12]],[[18,144,0,149,5]],[[43,0,0,2,25]]],[[[4,0,0,4,32]],[[19,0,0,5,34]],[[43,3,0,5,14]]],[[[4,5,0,9,21]],[[19,6,0,10,30]],[[43,6,0,8,42]]],[[[4,10,0,14,22]],[[19,11,0,15,32]],[[43,9,0,11,24]]],[[[4,15,0,19,19]],[[19,16,0,20,30]],[[43,12,0,14,40]]],[[[4,20,0,24,18]],[[19,21,0,25,27]],[[43,15,0,17,27]]],[[[4,25,0,29,19]],[[19,26,0,30,30]],[[43,18,0,20,39]]],[[[4,30,0,33,11]],[[20,0,0,5,11]],[[43,21,0,23,26]]],[[[5,0,0,4,14]],[[20,6,0,11,13]],[[43,24,0,27,30]]],[[[5,5,0,9,42]],[[21,0,0,3,15]],[[44,0,0,2,30]]],[[[5,10,0,14,62]],[[21,4,0,7,13]],[[44,3,0,5,22]]],[[[5,15,0,19,8]],[[22,0,0,5,12]],[[44,6,0,8,32]]],[[[5,20,0,23,32]],[[22,6,0,11,5]],[[44,9,0,11,20]]],[[[6,0,0,4,30]],[[22,12,0,17,6]],[[44,12,0,15,26]]],[[[6,5,0,8,56]],[[22,18,0,23,22]],[[45,0,0,2,22]]],[[[6,9,0,12,24]],[[22,24,0,29,32]],[[45,3,0,5,19]]],[[[6,13,0,16,12]],[[22,30,0,35,21]],[[45,6,0,8,26]]],[[[6,17,0,20,24]],[[22,36,0,41,24]],[[45,9,0,11,30]]],[[[7,0,0,3,21]],[[22,42,0,47,21]],[[45,12,0,13,39]]],[[[8,0,0,4,11]],[[22,48,0,53,16]],[[45,14,0,15,23]]],[[[8,5,0,9,26]],[[22,54,0,59,21]],[[46,0,0,2,17]]],[[[8,10,0,14,34]],[[22,60,0,65,23]],[[46,3,0,5,17]]],[[[8,15,0,18,23]],[[23,0,0,5,29]],[[46,6,0,8,14]]],[[[8,19,0,22,28]],[[23,6,0,11,16]],[[46,9,0,10,32]]],[[[8,23,0,26,11]],[[23,12,0,17,22]],[[46,11,0,12,13]]],[[[8,27,0,30,12]],[[23,18,0,23,9]],[[47,0,0,2,28]]],[[[9,0,0,4,24]],[[23,23,0,29,23]],[[47,3,0,5,17]]],[[[9,5,0,9,18]],[[23,30,0,35,31]],[[48,0,0,2,20]]],[[[9,10,0,14,36]],[[23,36,0,41,21]],[[48,3,0,5,23]]],[[[9,15,0,19,25]],[[23,42,0,46,6]],[[49,0,0,1,29]]],[[[9,20,0,23,24]],[[23,47,0,51,33]],[[49,2,0,3,22]]],[[[10,0,0,4,17]],[[24,0,0,4,21]],[[50,0,0,1,22]]],[[[10,5,0,9,28]],[[25,0,0,5,13]],[[50,2,0,3,17]]],[[[10,10,0,13,30]],[[25,6,0,11,27]],[[51,0,0,2,12]]],[[[10,14,0,17,45]],[[25,12,0,17,31]],[[51,3,0,4,27]]],[[[10,18,0,21,53]],[[25,18,0,23,26]],[[52,0,0,2,17]]],[[[11,0,0,4,26]],[[25,24,0,29,25]],[[53,0,0,2,15]]],[[[11,5,0,9,35]],[[25,30,0,35,37]],[[53,3,0,5,20]]],[[[11,10,0,14,37]],[[25,36,0,41,19]],[[54,0,0,1,25]]],[[[11,15,0,19,20]],[[25,42,0,47,34]],[[54,2,0,3,21]]],[[[11,20,0,24,29]],[[26,0,0,5,27]],[[55,0,0,2,14]]],[[[12,0,0,4,25]],[[26,6,0,11,12]],[[56,0,0,0,24]]],[[[12,5,0,9,13]],[[27,0,0,3,18]],[[57,0,0,3,15]]],[[[12,10,0,14,28]],[[27,4,0,7,13]],[[57,4,0,6,27]]],[[[12,15,0,19,7]],[[27,8,0,10,11]],[[57,7,0,9,38]]],[[[12,20,0,24,30]],[[27,11,0,13,8]],[[57,10,0,12,24]]],[[[12,25,0,28,29]],[[28,0,0,2,20]],[[58,0,0,2,17]]],[[[13,0,0,5,41]],[[29,0,0,2,14]],[[58,3,0,4,19]]],[[[13,6,0,11,15]],[[29,3,0,5,13]],[[59,0,0,2,21]]],[[[13,12,0,17,33]],[[29,6,0,8,14]],[[59,3,0,4,13]]],[[[13,18,0,23,26]],[[30,0,0,0,20],[31,0,0,3,10]],[[60,0,0,2,17]]],[[[13,24,0,29,26]],[[32,0,0,3,12]],[[61,0,0,2,23]]],[[[13,30,0,35,22]],[[32,4,0,6,19]],[[61,3,0,4,20]]],[[[14,0,0,4,16]],[[33,0,0,2,18],[34,0,0,2,18]],[[62,0,0,0,12],[63,0,0,0,14],[64,0,0,0,24]]],[[[14,5,0,9,43]],[[35,0,0,2,19],[36,0,0,1,22]],[[65,0,0,4,13]]],[[[15,0,0,6,72]],[[37,0,0,3,13]],[[65,5,0,9,10]]],[[[15,7,0,12,30]],[[37,4,0,8,16]],[[65,10,0,13,19]]],[[[16,0,0,4,13]],[[37,9,0,13,20]],[[65,14,0,17,23]]],[[[16,5,0,9,2]],[[38,0,0,3,5]],[[65,18,0,21,20]]]],"180":[[[[0,0,0,4,31]],[[17,0,0,1,12]]],[[[17,2,0,5,29]],[[39,0,0,2,16]]],[[[0,5,0,9,31]],[[17,6,0,8,34]]],[[[17,9,0,11,24]],[[39,3,0,5,33]]],[[[0,10,0,14,20]],[[17,12,0,13,21]]],[[[17,14,0,17,20]],[[39,6,0,8,37]]],[[[0,15,0,19,17]],[[17,18,0,20,33]]],[[[17,21,0,23,24]],[[39,9,0,11,49]]],[[[0,20,0,24,33]],[[17,24,0,26,22]]],[[[17,27,0,29,30]],[[39,12,0,14,38]]],[[[0,25,0,29,42]],[[17,30,0,30,39]]],[[[17,31,0,35,32]],[[39,15,0,17,34]]],[[[0,30,0,34,28]],[[17,36,0,37,40]]],[[[17,38,0,41,16]],[[39,18,0,20,45]]],[[[0,35,0,39,22]],[[18,0,0,1,11]]],[[[18,2,0,5,9]],[[39,21,0,23,50]]],[[[0,40,0,44,27]]],[[[18,6,0,11,7]],[[39,24,0,25,73]]],[[[0,45,0,49,25]],[[18,12,0,14,4]]],[[[18,15,0,17,49]],[[39,26,0,27,19]]],[[[1,0,0,4,22]],[[18,18,0,20,12]]],[[[18,21,0,23,9]],[[40,0,0,2,34]]],[[[1,5,0,9,28]],[[18,24,0,25,11]]],[[[18,26,0,29,11]],[[40,3,0,5,55]]],[[[1,10,0,14,26]],[[18,30,0,32,21]]],[[[18,33,0,35,11]],[[40,6,0,8,49]]],[[[1,15,0,19,25]],[[18,36,0,37,21]]],[[[18,38,0,41,10]],[[40,9,0,11,43]]],[[[1,20,0,24,39]],[[18,42,0,42,4]]],[[[18,43,0,47,13]],[[40,12,0,13,71]]],[[[1,25,0,29,37]]],[[[18,48,0,53,6]],[[40,14,0,15,19]]],[[[1,30,0,34,34]],[[18,54,0,57,10]]],[[[18,58,0,59,11]],[[41,0,0,2,37]]],[[[1,35,0,39,37]],[[18,60,0,60,7]]],[[[18,61,0,65,19]],[[41,3,0,5,48]]],[[[2,0,0,4,18]],[[18,66,0,70,23]]],[[[18,71,0,71,19]],[[41,6,0,8,61]]],[[[2,5,0,9,19]],[[18,72,0,76,19]]],[[[18,77,0,77,71]],[[41,9,0,11,58]]],[[[2,10,0,14,32]]],[[[18,78,0,83,11]],[[41,12,0,14,31]]],[[[2,15,0,18,36]],[[18,84,0,87,17]]],[[[18,88,0,89,16]],[[41,15,0,17,42]]],[[[2,19,0,22,43]],[[18,90,0,92,4]]],[[[18,93,0,95,12]],[[41,18,0,20,37]]],[[[2,23,0,26,33]],[[18,96,0,100,7]]],[[[18,101,0,101,27]],[[41,21,0,23,52]]],[[[3,0,0,4,30]],[[18,102,0,103,34]]],[[[18,104,0,107,12]],[[42,0,0,2,35]]],[[[3,5,0,9,35]],[[18,108,0,108,30]]],[[[18,109,0,113,7]],[[42,3,0,5,70]]],[[[3,10,0,14,40]],[[18,114,0,117,28],[18,118,0,118,47]]],[[[18,118,48,118,175],[18,119,0,119,6]],[[42,6,0,8,40]]],[[[3,15,0,18,21]],[[18,120,0,124,4]]],[[[18,125,0,125,5]],[[42,9,0,11,49]]],[[[3,19,0,22,29]],[[18,126,0,126,4]]],[[[18,127,0,131,17]],[[42,12,0,14,26]]],[[[3,23,0,26,22]],[[18,132,0,134,20]]],[[[18,135,0,137,7]],[[42,15,0,17,39]]],[[[3,27,0,31,41]]],[[[18,138,0,143,14]],[[42,18,0,20,24]]],[[[3,32,0,35,12]],[[18,144,0,144,20]]],[[[18,145,0,149,5]],[[43,0,0,2,25]]],[[[4,0,0,4,32]],[[19,0,0,0,32]]],[[[19,1,0,5,34]],[[43,3,0,5,14]]],[[[4,5,0,9,21]],[[19,6,0,8,17]]],[[[19,9,0,10,30]],[[43,6,0,8,42]]],[[[4,10,0,14,22]],[[19,11,0,12,24]]],[[[19,13,0,15,32]],[[43,9,0,11,24]]],[[[4,15,0,19,19]],[[19,16,0,18,28]]],[[[19,19,0,20,30]],[[43,12,0,14,40]]],[[[4,20,0,24,18]],[[19,21,0,22,34]]],[[[19,23,0,25,27]],[[43,15,0,17,27]]],[[[4,25,0,29,19]],[[19,26,0,27,27]]],[[[19,28,0,30,30]],[[43,18,0,20,39]]],[[[4,30,0,33,11]],[[20,0,0,1,25]]],[[[20,2,0,5,11]],[[43,21,0,23,26]]],[[[5,0,0,4,14]],[[20,6,0,8,17]]],[[[20,9,0,11,13]],[[43,24,0,27,30]]],[[[5,5,0,9,42]]],[[[21,0,0,3,15]],[[44,0,0,2,30]]],[[[5,10,0,14,62]]],[[[21,4,0,7,13]],[[44,3,0,5,22]]],[[[5,15,0,19,8]],[[22,0,0,1,21]]],[[[22,2,0,5,12]],[[44,6,0,8,32]]],[[[5,20,0,23,32]],[[22,6,0,7,21]]],[[[22,8,0,11,5]],[[44,9,0,11,20]]],[[[6,0,0,4,30]],[[22,12,0,12,21]]],[[[22,13,0,17,6]],[[44,12,0,15,26]]],[[[6,5,0,8,56]],[[22,18,0,18,24]]],[[[22,19,0,23,22]],[[45,0,0,2,22]]],[[[6,9,0,12,24]],[[22,24,0,26,12]]],[[[22,27,0,29,32]],[[45,3,0,5,19]]],[[[6,13,0,16,12]],[[22,30,0,32,23]]],[[[22,33,0,35,21]],[[45,6,0,8,26]]],[[[6,17,0,20,24]],[[22,36,0,37,21]]],[[[22,38,0,41,24]],[[45,9,0,11,30]]],[[[7,0,0,3,21]],[[22,42,0,43,27]]],[[[22,44,0,47,21]],[[45,12,0,13,39]]],[[[8,0,0,4,11]],[[22,48,0,49,10]]],[[[22,50,0,53,16]],[[45,14,0,15,23]]],[[[8,5,0,9,26]],[[22,54,0,55,11]]],[[[22,56,0,59,21]],[[46,0,0,2,17]]],[[[8,10,0,14,34]]],[[[22,60,0,65,23]],[[46,3,0,5,17]]],[[[8,15,0,18,23]],[[23,0,0,1,36]]],[[[23,2,0,5,29]],[[46,6,0,8,14]]],[[[8,19,0,22,28]],[[23,6,0,6,33]]],[[[23,7,0,11,16]],[[46,9,0,10,32]]],[[[8,23,0,26,11]],[[23,12,0,12,26]]],[[[23,13,0,17,22]],[[46,11,0,12,13]]],[[[8,27,0,30,12]],[[23,18,0,20,13]]],[[[23,21,0,23,9]],[[47,0,0,2,28]]],[[[9,0,0,4,24]],[[23,23,0,24,37]]],[[[23,25,0,29,23]],[[47,3,0,5,17]]],[[[9,5,0,9,18]],[[23,30,0,31,43]]],[[[23,32,0,35,31]],[[48,0,0,2,20]]],[[[9,10,0,14,36]],[[23,36,0,36,20]]],[[[23,37,0,41,21]],[[48,3,0,5,23]]],[[[9,15,0,19,25]]],[[[23,42,0,46,6]],[[49,0,0,1,29]]],[[[9,20,0,23,24]],[[23,47,0,48,38]]],[[[23,49,0,51,33]],[[49,2,0,3,22]]],[[[10,0,0,4,17]],[[24,0,0,0,21]]],[[[24,1,0,4,21]],[[50,0,0,1,22]]],[[[10,5,0,8,27]]],[[[10,9,0,9,28]],[[25,0,0,5,13]],[[50,2,0,3,17]]],[[[10,10,0,13,30]],[[25,6,0,6,26]]],[[[25,7,0,11,27]],[[51,0,0,2,12]]],[[[10,14,0,17,45]],[[25,12,0,13,22]]],[[[25,14,0,17,31]],[[51,3,0,4,27]]],[[[10,18,0,21,53]],[[25,18,0,19,48]]],[[[25,20,0,23,26]],[[52,0,0,2,17]]],[[[11,0,0,4,26]],[[25,24,0,25,20]]],[[[25,26,0,29,25]],[[53,0,0,2,15]]],[[[11,5,0,9,35]],[[25,30,0,31,31]]],[[[25,32,0,35,37]],[[53,3,0,5,20]]],[[[11,10,0,14,37]],[[25,36,0,37,22]]],[[[25,38,0,41,19]],[[54,0,0,1,25]]],[[[11,15,0,19,20]],[[25,42,0,42,26]]],[[[25,43,0,47,34]],[[54,2,0,3,21]]],[[[11,20,0,24,29]],[[26,0,0,1,48]]],[[[26,2,0,5,27]],[[55,0,0,2,14]]],[[[12,0,0,4,25]]],[[[26,6,0,11,12]],[[56,0,0,0,24]]],[[[12,5,0,7,39]]],[[[12,8,0,9,13]],[[27,0,0,3,18]],[[57,0,0,3,15]]],[[[12,10,0,13,16]]],[[[12,14,0,14,28]],[[27,4,0,7,13]],[[57,4,0,6,27]]],[[[12,15,0,19,7]]],[[[27,8,0,10,11]],[[57,7,0,9,38]]],[[[12,20,0,24,30]]],[[[27,11,0,13,8]],[[57,10,0,12,24]]],[[[12,25,0,28,29]],[[28,0,0,0,19]]],[[[28,1,0,2,20]],[[58,0,0,2,17]]],[[[13,0,0,4,13]]],[[[13,5,0,5,41]],[[29,0,0,2,14]],[[58,3,0,4,19]]],[[[13,6,0,11,15]]],[[[29,3,0,5,13]],[[59,0,0,2,21]]],[[[13,12,0,16,18]]],[[[13,17,0,17,33]],[[29,6,0,8,14]],[[59,3,0,4,13]]],[[[13,18,0,23,26]]],[[[30,0,0,0,20]],[[31,0,0,3,10]],[[60,0,0,2,17]]],[[[13,24,0,28,35]]],[[[13,29,0,29,26]],[[32,0,0,3,12]],[[61,0,0,2,23]]],[[[13,30,0,34,26]]],[[[13,35,0,35,22]],[[32,4,0,6,19]],[[61,3,0,4,20]]],[[[14,0,0,4,16]],[[33,0,0,0,14]]],[[[33,1,0,2,18]],[[34,0,0,2,18]],[[62,0,0,0,12]],[[63,0,0,0,14]],[[64,0,0,0,24]]],[[[14,5,0,9,43]],[[35,0,0,0,17]]],[[[35,1,0,2,19]],[[36,0,0,1,22]],[[65,0,0,4,13]]],[[[15,0,0,6,72]]],[[[37,0,0,3,13]],[[65,5,0,9,10]]],[[[15,7,0,11,46]]],[[[15,12,0,12,30]],[[37,4,0,8,16]],[[65,10,0,13,19]]],[[[16,0,0,4,13]],[[37,9,0,10,16]]],[[[37,11,0,13,20]],[[65,14,0,17,23]]],[[[16,5,0,9,2]],[[38,0,0,1,16]]],[[[38,2,0,3,5]],[[65,18,0,21,20]]]]};
  var DAYS_NAME = { '90': '90 Days Through the Bible', '180': '180 Days Through the Bible' };
  var _days = {};
  function daysMap(key) {
    if (_days[key]) return _days[key];
    var list = PLAN_DAYS[key];
    if (!list) return null;
    var order = [], pos = new Int32Array(TOTAL_VERSES), dayStart = [], partStart = [];
    for (var i = 0; i < TOTAL_VERSES; i++) pos[i] = -1;
    list.forEach(function (day) {
      dayStart.push(order.length);
      var ps = [];
      day.forEach(function (part) {
        ps.push(order.length);
        part.forEach(function (r) {
          for (var c = r[1]; c <= r[3]; c++) {
            var v0 = (c === r[1]) ? r[2] : 0, v1 = (c === r[3]) ? r[4] : COUNTS[r[0]][1][c] - 1;
            for (var v = v0; v <= v1; v++) {
              var gi = refToIndex(r[0], c, v);
              if (pos[gi] >= 0) continue;                 // P9 — never a verse twice
              pos[gi] = order.length; order.push(gi);
            }
          }
        });
      });
      partStart.push(ps);
    });
    dayStart.push(order.length);
    _days[key] = { order: order, pos: pos, dayStart: dayStart, partStart: partStart, days: list.length };
    return _days[key];
  }
  function isDaysPlan(plan) { return !!plan && plan.scopeType === 'days'; }
  // Which day a scope position falls in, and which part of that day.
  function daysAt(plan, p) {
    var m = daysMap(plan.daysKey);
    if (!m) return null;
    if (p >= m.order.length) p = m.order.length - 1;
    var d = 0;
    while (d + 1 < m.days && m.dayStart[d + 1] <= p) d++;
    var parts = m.partStart[d], k = 0;
    for (var j = 0; j < parts.length; j++) if (parts[j] <= p) k = j;
    // Parts whose verses were all read before (P9) take no place of their own.
    var shown = parts.filter(function (st, j) { var en = (j + 1 < parts.length) ? parts[j + 1] : m.dayStart[d + 1]; return en > st; });
    var at = shown.indexOf(parts[k]);
    return { day: d + 1, days: m.days, part: (at < 0 ? 0 : at) + 1, parts: shown.length,
             start: m.dayStart[d], end: m.dayStart[d + 1] };
  }
  // P3 — the day of the next unread verse; how much of it is read.
  function daysNow(plan) {
    var bits = bitsFromB64(plan.read, plan.size), p = plan.pointer;
    while (p < plan.size && bitGet(bits, p)) p++;
    if (p >= plan.size) return null;
    var at = daysAt(plan, p);
    var read = 0;
    for (var q = at.start; q < at.end; q++) if (bitGet(bits, q)) read++;
    at.read = read; at.size = at.end - at.start; at.pos = p;
    return at;
  }
  // Days still holding an unread verse, from the current one on.
  function daysLeft(plan) {
    var m = daysMap(plan.daysKey), bits = bitsFromB64(plan.read, plan.size), n = 0;
    for (var d = 0; d < m.days; d++) {
      for (var q = m.dayStart[d]; q < m.dayStart[d + 1]; q++) if (!bitGet(bits, q)) { n++; break; }
    }
    return n;
  }
  /* P5 — Fresh or Merge. Merge: every verse already read in the chosen plan
     is ticked here, and the old plan closes into this one. Finishing this
     plan is finishing that read: the badges count books by the lap, once. */
  function makeDaysPlan(state, key, mergeId) {
    var m = daysMap(key);
    if (!m) return null;
    var plan = {
      id: 'p' + (++state.planSeq), name: DAYS_NAME[key], scopeType: 'days', daysKey: key,
      scopeBooks: null, scopeRefs: null, days: m.days, created: todayStr(), countEverything: false,
      read: '', pointer: 0, todayDate: null, todayCount: 0, featured: false, target: null,
      credit: 'From Strive: The Bible for Men (Zondervan).'
    };
    plan.size = m.order.length;
    var bits = bitsNew(plan.size);
    var old = mergeId ? getPlan(state, mergeId) : null;
    if (old) {
      var ob = bitsFromB64(old.read, old.size);
      for (var i = 0; i < old.size; i++) {
        if (!bitGet(ob, i)) continue;
        var gi = scopeIndexAt(old, i), p = gi >= 0 ? m.pos[gi] : -1;
        if (p >= 0) bitSet(bits, p);
      }
      plan.read = b64FromBits(bits);
      var pp = 0; while (pp < plan.size && bitGet(bits, pp)) pp++;
      plan.pointer = pp;
      plan.mergedFrom = old.name;
      state.plans = state.plans.filter(function (x) { return x.id !== old.id; });
      if (state.activePlanId === old.id) state.activePlanId = null;
    }
    state.plans.push(plan);
    if (!state.activePlanId) state.activePlanId = plan.id;
    return plan;
  }
  /* P6 — the same plan at half pace: every verse read stays read. */
  function daysToHalf(state, plan) {
    if (!isDaysPlan(plan) || plan.daysKey !== '90') return null;
    var to = daysMap('180'), from = daysMap('90');
    var ob = bitsFromB64(plan.read, plan.size), nb = bitsNew(to.order.length);
    for (var i = 0; i < plan.size; i++) if (bitGet(ob, i)) bitSet(nb, to.pos[from.order[i]]);
    plan.daysKey = '180'; plan.name = DAYS_NAME['180']; plan.days = to.days;
    plan.size = to.order.length; plan.read = b64FromBits(nb);
    var p = 0; while (p < plan.size && bitGet(nb, p)) p++;
    plan.pointer = p;
    return plan;
  }

  // ---------- Plans ----------
  function makePlan(state, opts) {
    var size = 0;
    var plan = {
      id: 'p' + (++state.planSeq),
      name: opts.name,
      scopeType: opts.scopeType,
      scopeBooks: opts.scopeBooks || null,
      scopeRefs: opts.scopeType === 'favorites' ? state.favorites.slice() : null,
      days: opts.days,
      created: todayStr(),
      countEverything: false,
      read: '',                 // base64 bitset over scope positions
      pointer: 0,               // scope position of the next in-order verse
      todayDate: null,          // v9: which day todayCount belongs to
      todayCount: 0,            // v9: verses credited to THIS plan today (🎯)
      featured: !!opts.featured
    };
    size = scopeSize(plan);
    plan.target = Math.ceil(size / opts.days);
    plan.size = size;
    state.plans.push(plan);
    if (!state.activePlanId) state.activePlanId = plan.id;
    return plan;
  }
  function previewPlan(scopeType, scopeBooks, favCount, days) {
    var p = { scopeType: scopeType, scopeBooks: scopeBooks, scopeRefs: new Array(favCount || 0) };
    var size = scopeSize(p);
    return { size: size, perDay: Math.ceil(size / days) };
  }
  function getPlan(state, id) {
    for (var i = 0; i < state.plans.length; i++) if (state.plans[i].id === id) return state.plans[i];
    return null;
  }
  function planReadCount(plan) { return bitCount(bitsFromB64(plan.read, plan.size)); }
  function planRemaining(plan) { return plan.size - planReadCount(plan); }

  // ---------- v1.0.9: self-service plan controls (v15.1 §3.8) ----------
  // The daily number and the end date are two views of one fact: how much is
  // left, and how fast it is being taken. Move either and the other moves with
  // it, in BOTH directions — unlike the ladder, which can only ever lighten.
  //
  // NOTHING here touches a verse already read, the daily total, or the streak.
  // Adjusting a plan changes only what the plan asks of tomorrow.
  //
  // A note on plan.days, because it carries two meanings and the display must
  // not inherit the confusion: at creation it is the duration the reader chose;
  // ladderAccept rewrites it to mean days remaining at the current pace. The
  // end date is therefore never computed from plan.days — always from what is
  // actually left, divided by the number in force today.
  function planDaysLeft(plan) {
    if (isDaysPlan(plan)) return planRemaining(plan) > 0 ? daysLeft(plan) : 0;   // P3
    if (!plan || !plan.target) return 0;
    var left = planRemaining(plan);
    if (left <= 0) return 0;
    return Math.ceil(left / plan.target);
  }
  function addDays(dateStr, n) {
    var d = new Date(dateStr + 'T12:00:00');
    d.setDate(d.getDate() + n);
    return todayStr(d.getTime());
  }
  function daysBetween(a, b) {
    var A = new Date(a + 'T12:00:00'), B = new Date(b + 'T12:00:00');
    return Math.round((B - A) / 86400000);
  }
  // The last day of reading if the plan is kept at today's number, counting
  // today as the first of them.
  function planEndDate(plan, now) {
    var n = planDaysLeft(plan);
    if (!n) return null;
    return addDays(todayStr(now), n - 1);
  }
  // Set the daily number; the end date follows. Floor of 1 — the same floor the
  // ladder holds to, so no route through the app can ever reach zero.
  function planSetTarget(state, plan, n) {
    if (!plan) return null;
    var left = planRemaining(plan);
    n = Math.floor(n);
    if (!(n >= 1)) n = 1;
    if (left > 0 && n > left) n = left;      // asking for more than is left is just "finish it"
    plan.target = n;
    plan.days = planDaysLeft(plan);
    return plan;
  }
  // Set the end date; the daily number follows. Today is a valid answer and
  // means "finish it today".
  function planSetEndDate(state, plan, dateStr, now) {
    if (!plan || !dateStr) return null;
    var left = planRemaining(plan);
    if (left <= 0) return plan;
    var span = daysBetween(todayStr(now), dateStr) + 1;   // inclusive of today
    if (!(span >= 1)) span = 1;
    return planSetTarget(state, plan, Math.ceil(left / span));
  }

  // ---------- v1.0.9: Digging the Well (v16.1 §4) ----------
  // "A Well is simply a stationary book plan." A normal plan moves on when a
  // book is finished; a Well returns to the beginning of the same book.
  //
  // It carries NO daily number, and therefore no end date, no percentage and no
  // ladder — the ladder exists to lighten a daily number and there is none to
  // lighten. A man throwing a bucket watches it come closer; he does not count
  // the pulls. Depth, not pace.
  function isWell(plan) { return !!plan && plan.scopeType === 'well'; }
  function activeWell(state) {
    for (var i = 0; i < state.plans.length; i++) if (isWell(state.plans[i])) return state.plans[i];
    return null;
  }
  function makeWell(state, bookIndex) {
    if (activeWell(state)) return null;          // one Well at a time: digging two books is not digging
    var plan = {
      id: 'p' + (++state.planSeq),
      name: BOOKS[bookIndex],
      scopeType: 'well',
      scopeBooks: [bookIndex],
      scopeRefs: null,
      days: null,
      created: todayStr(),
      countEverything: false,
      read: '',
      pointer: 0,
      todayDate: null,
      todayCount: 0,
      featured: false,
      target: null,                              // deliberately none
      laps: 0                                    // completed returns, counted
    };
    plan.size = ((bookIndex + 1 < 66) ? BOOK_OFFSET[bookIndex + 1] : TOTAL_VERSES) - BOOK_OFFSET[bookIndex];
    state.plans.push(plan);
    return plan;
  }
  function wellLapDone(plan) { return isWell(plan) && planRemaining(plan) === 0; }
  // The lap ends, it names the count, and he chooses. Nothing rolls over
  // silently — the whole point of the Well is that the returns are counted.
  function wellContinue(state, plan) {
    if (!isWell(plan)) return null;
    plan.laps = (plan.laps || 0) + 1;
    plan.read = '';
    plan.pointer = 0;
    return plan;
  }
  // Ending is not abandoning. He finished a lap and chose to stop; the count
  // stays in that book's Well tier, permanently.
  function wellEnd(state, plan) {
    if (!isWell(plan)) return null;
    plan.laps = (plan.laps || 0) + 1;
    state.plans = state.plans.filter(function (p) { return p.id !== plan.id; });
    if (state.activePlanId === plan.id) {
      state.activePlanId = state.plans.length ? state.plans[0].id : null;
    }
    return plan;
  }

  // ---------- v1.0.4: Badges ----------
  // Everything badged is TIME, never throughput. A streak cannot be hurried, a
  // book takes as long as the book takes. None of it can be faked by tapping.
  // And nothing here is ever measured against another person: in this journey,
  // you are outranking yourself.
  var STREAK_BADGES = [
    [1, 'A Flicker'], [5, 'A Flicker Held'], [10, 'A Flame'], [25, 'A Steady Flame'],
    [50, 'A Rising Fire'], [100, 'A Fire Kept'], [250, 'A Firestorm'], [500, 'A Firenado'],
    [1000, 'An Inferno'], [5000, 'A Living Flame'], [10000, 'An Eternal Flame']
  ];
  // The Well: tiered off the RAW number of times one book has been finished.
  // The same thresholds apply to every book whatever its length — for Genesis
  // the top rungs are beyond a lifetime, for Jude they are reachable. Both are
  // honest: the Bible is God's, and God is endless.
  var WELL_TIERS = [
    [1, 'A First Draw'], [5, 'A Second Thirst'], [10, 'A Deepening Thirst'],
    [25, 'Waters Rising'], [50, 'A Flowing Well'], [100, 'Fountains'],
    [250, 'Tehom Ephphatha'], [500, 'A Wall of Water'], [1000, "Heaven's Torrent"],
    [5000, 'Tehom El-Tehom'], [10000, 'El-Ruach']
  ];
  // Rank: whole Bibles finished. Phase 1 is the soldier; phase 2 leaves the
  // army for the house — Revelation 3:12, a pillar in the temple of my God.
  var RANKS = [
    [0, 'Recruit'], [1, 'Cadet'], [2, 'Lieutenant'], [3, 'Captain'], [5, 'Major'],
    [7, 'Colonel'], [10, 'General'], [15, 'Watchman'], [20, 'Steward'], [30, 'Pillar'],
    [45, 'Servant of the House'], [60, 'Keeper of the Flame'], [75, 'Bearer of Light'],
    [90, 'At His Feet'], [100, 'El-Ruach-Chai']
  ];
  function tierFor(table, n) {
    var got = null;
    for (var i = 0; i < table.length; i++) if (n >= table[i][0]) got = table[i];
    return got;                                     // [threshold, name] or null
  }
  function nextTier(table, n) {
    for (var i = 0; i < table.length; i++) if (n < table[i][0]) return table[i];
    return null;
  }
  function streakBadge(state) { return tierFor(STREAK_BADGES, state.streak.days || 0); }
  function rankFor(state) { return tierFor(RANKS, bibleCompletions(state)) || RANKS[0]; }
  function wellTier(state, b) { return tierFor(WELL_TIERS, bookCompletions(state, b)); }
  // The Road: the book's own name, earned once, the first time it is finished.
  function hasRoad(state, b) { return bookCompletions(state, b) > 0; }
  // Which books have been touched at all (for the 66-tile overview).
  function bookTouched(state, b) {
    if (bookCompletions(state, b) > 0) return true;
    var lap = bitsFromB64(state.lap, TOTAL_VERSES), r = bookRange(b);
    for (var i = r[0]; i < r[1]; i++) if (bitGet(lap, i)) return true;
    return false;
  }
  function bookProgress(state, b) {          // verses of this book read this lap
    var lap = bitsFromB64(state.lap, TOTAL_VERSES), r = bookRange(b), n = 0;
    for (var i = r[0]; i < r[1]; i++) if (bitGet(lap, i)) n++;
    return { read: n, size: r[1] - r[0] };
  }
  // Every badge currently earned, as stable ids, so a new one can be noticed.
  function earnedBadges(state) {
    var out = [];
    var s = streakBadge(state); if (s) out.push('streak:' + s[0]);
    var r = rankFor(state); if (r && r[0] > 0) out.push('rank:' + r[0]);
    for (var b = 0; b < 66; b++) {
      if (hasRoad(state, b)) out.push('road:' + b);
      var w = wellTier(state, b); if (w) out.push('well:' + b + ':' + w[0]);
    }
    return out;
  }
  function unseenBadges(state) {
    var seen = state.badgeSeen || [];
    return earnedBadges(state).filter(function (id) { return seen.indexOf(id) < 0; });
  }
  function markBadgesSeen(state) { state.badgeSeen = earnedBadges(state); }

  // ---------- v1.0.4: the plan ladder ----------
  // DrawNigh nudges, never pushes. The ladder can only ever offer to LIGHTEN a
  // plan, never to increase it, and it never counts what was not read: there is
  // no debt here, no missed-day tally, and the word "behind" appears nowhere.
  var LADDER = [
    { level: 1, days: 5,   showing: 'You showed up. That’s what matters. Want the plan to match your pace right now?',
                           absent:  'It’s been a few days — and the door’s still open. Want to read just one verse today?' },
    { level: 2, days: 14,  showing: 'You showed up when you could. That’s what matters. Want this plan to ease down and fit your pace?',
                           absent:  'It’s been a couple weeks — and the door’s still open. Want to read just one verse right now?' },
    { level: 3, days: 30,  showing: 'You showed up when you could. That’s what matters. Want a smaller number that actually fits?',
                           absent:  'It’s been a month — and the door’s still open. Want to read just one verse right now?' },
    { level: 4, days: 90,  showing: 'You showed up when you could. That’s what matters. Want to simplify it down to a number that actually fits?',
                           absent:  'It’s been a while — and the door’s still open. Want to read just one verse right now?' },
    { level: 5, days: 180, showing: 'You showed up when you could, all this time. That’s what matters. Want a smaller number that fits your pace?',
                           absent:  'It’s been a while — and the door’s still open. One verse, whenever you’re ready for it.' },
    { level: 6, days: 365, showing: 'You showed up when you could, across a whole year. That’s what matters more than any number. One verse a day — no plan, just presence.',
                           absent:  'It’s been a while — and the door’s still open. One verse a day. Come back however small.' }
  ];
  function dayBefore(date, n) {
    var d = new Date(date + 'T12:00:00');
    d.setDate(d.getDate() - n);
    return todayStr(d.getTime());
  }
  // The gap is CONSECUTIVE low days, not a rolling average. Meeting the daily
  // number — even landing exactly on it — resets the run to zero. A heavy day
  // never cancels earlier low days; it only starts the count again from itself.
  // Today is not judged: the day is not over yet.
  function planGap(state, plan, now) {
    if (!plan || !plan.target) return { days: 0, anyLight: false };
    var t = todayStr(now), run = 0, light = false;
    for (var i = 1; i <= 400; i++) {
      var d = dayBefore(t, i);
      if (plan.created && d < plan.created) break;      // before the plan existed
      var n = versesOn(state, d, now);
      if (n >= plan.target) break;                      // met it: the run ends here
      run++;
      if (n > 0) light = true;                          // present, just under
    }
    return { days: run, anyLight: light };
  }
  // Which rung fits the gap as it stands NOW — re-evaluated weekly, so an offer
  // that was declined is not silenced forever, and the rung offered next may be
  // a different one if life has moved. If the gap has closed, nothing is said.
  function ladderOffer(state, now) {
    var plan = state.activePlanId ? getPlan(state, state.activePlanId) : null;
    /* v1.1.10, P6 — 90 Days, when days keep going unfinished: the weekly
       check offers the same plan at half pace. Nothing is ever offered to a
       180, and no number is changed: the readings are the book's. */
    if (isDaysPlan(plan)) {
      if (plan.daysKey !== '90' || planRemaining(plan) <= 0) return null;
      var hg = planGap(state, { target: Math.ceil(plan.size / 90), created: plan.created }, now);
      if (hg.days < LADDER[0].days) return null;
      return {
        level: 1, days: hg.days, voice: 'half', half: true, planId: plan.id, suggested: null,
        text: 'You showed up when you could. That\u2019s what matters. Want the same readings at half the pace \u2014 180 Days Through the Bible?'
      };
    }
    if (!plan || !plan.target) return null;
    var gap = planGap(state, plan, now);
    if (!gap.days) return null;
    var rung = null;
    for (var i = 0; i < LADDER.length; i++) if (gap.days >= LADDER[i].days) rung = LADDER[i];
    if (!rung) return null;
    // One light day anywhere in the run is enough for the showing-up voice. A
    // single day of presence is never outweighed by the absent days around it.
    var voice = gap.anyLight ? 'showing' : 'absent';
    var suggested;
    if (voice === 'absent' || rung.level >= 6) {
      suggested = 1;                                    // no reading to fit a pace to
    } else {
      var sum = 0, n = 0;
      for (var k = 1; k <= Math.min(gap.days, 30); k++) {
        sum += versesOn(state, dayBefore(todayStr(now), k), now); n++;
      }
      suggested = Math.max(1, Math.round(sum / Math.max(1, n)));
      if (suggested >= plan.target) suggested = Math.max(1, plan.target - 1);
    }
    return {
      level: rung.level, days: gap.days, voice: voice,
      text: voice === 'showing' ? rung.showing : rung.absent,
      suggested: suggested,                             // the floor is 1, never 0
      planId: plan.id
    };
  }
  // Accepting only ever lowers the daily number. It never touches the daily
  // total, the streak, or a single verse already read.
  function ladderAccept(state, offer) {
    var plan = getPlan(state, offer.planId);
    if (!plan) return null;
    if (offer.half) {                                  // P6
      daysToHalf(state, plan);
      state.ladder = state.ladder || {};
      state.ladder.offer = null;
      state.ladder.lastCheck = todayStr();
      return plan;
    }
    plan.target = Math.max(1, Math.min(offer.suggested, plan.target));
    plan.days = Math.ceil(planRemaining(plan) / plan.target);
    state.ladder = state.ladder || {};
    state.ladder.offer = null;
    state.ladder.lastCheck = todayStr();
    return plan;
  }
  function ladderDecline(state) {
    state.ladder = state.ladder || {};
    state.ladder.offer = null;
    state.ladder.lastCheck = todayStr();               // asked again in a week, not sooner
  }
  function ladderDue(state, now) {
    var last = state.ladder && state.ladder.lastCheck;
    if (!last) return true;
    return dayBefore(todayStr(now), 7) >= last;
  }
  // Growth back up — offered ONLY in the Plans screen, never pushed at the
  // reader, and one step at a time. This is the reader reaching, not the app.
  function growthStep(state, plan, now) {
    if (!plan || !plan.target || plan.target >= 5) return null;
    var t = todayStr(now);
    for (var i = 1; i <= 5; i++) {
      if (versesOn(state, dayBefore(t, i), now) < plan.target) return null;
    }
    return plan.target + 1;
  }
  // A fully-absent run shortens the browsing card's timer so a single verse can
  // reach the reader sooner. It changes only the TIMING — never which verses,
  // never the reader's chosen mode. Any verse read, in any mode, ends it at once.
  function isDriedOut(state, now) {
    var t = todayStr(now);
    if ((state.today.count || 0) > 0) return false;
    for (var i = 1; i <= 3; i++) if (versesOn(state, dayBefore(t, i), now) > 0) return false;
    return true;
  }

  // ---------- v1.0.9: the prayer that outlives the screen (OMS §10.5) ----------
  // Decision 50 — the prayer knows the MOMENT it ends and reads the clock
  // against it. Never a count of ticks. A sleeping phone stops handing out
  // ticks; it does not stop time, so however long the screen was dark every
  // reading here is the truth.
  //
  // Decision 51 — it is written down with the rest of the state, on the device.
  // Nothing leaves the phone. Reopening inside the window returns you to the
  // prayer with the count still running; a prayer that ran out while nobody was
  // looking resolves the moment the app is opened again.
  //
  // Decision 52 is Order My Steps' and does not apply here: DrawNigh has no
  // mark, and a prayer in DrawNigh still counts nothing at all.
  function prayRunning(state) { return !!(state.prayRun && state.prayRun.endsAt); }
  function prayIsPaused(state) { return !!(state.prayRun && state.prayRun.left != null); }
  function prayActive(state) { return prayRunning(state) || prayIsPaused(state); }
  function prayLeftMs(state, now) {
    if (!state.prayRun) return 0;
    if (state.prayRun.left != null) return Math.max(0, state.prayRun.left);
    return Math.max(0, state.prayRun.endsAt - (now || Date.now()));
  }
  function prayStart(state, secs, now) {
    var t = now || Date.now();
    state.prayRun = { endsAt: t + Math.max(1, secs) * 1000, left: null, total: secs };
    return state.prayRun;
  }
  // Stretch works while paused and does NOT un-pause. Adding time is not a
  // decision to carry on. (v15.2 §3.1, unchanged.)
  function prayStretch(state, secs, now) {
    if (!state.prayRun) return null;
    if (state.prayRun.left != null) state.prayRun.left += secs * 1000;
    else state.prayRun.endsAt += secs * 1000;
    state.prayRun.total = (state.prayRun.total || 0) + secs;
    return state.prayRun;
  }
  function prayPause(state, now) {
    if (!prayRunning(state)) return null;
    state.prayRun.left = prayLeftMs(state, now);
    state.prayRun.endsAt = null;
    state.prayRun.pd = todayStr(now);      // v1.1.10, 394 — offered until midnight
    return state.prayRun;
  }
  function prayResume(state, now) {
    if (!prayIsPaused(state)) return null;
    state.prayRun.endsAt = (now || Date.now()) + state.prayRun.left;
    state.prayRun.left = null;
    return state.prayRun;
  }
  // ✕ ends it instantly and in silence. Nothing is lost, so nothing is asked.
  function prayCancel(state) { state.prayRun = null; }
  // v1.1.10, 394 — a paused prayer stays on offer until midnight; the next
  // morning it is gone, and the time already prayed still counts.
  function prayStale(state, now) {
    return !!(prayIsPaused(state) && state.prayRun.pd && state.prayRun.pd !== todayStr(now));
  }
  function prayExpired(state, now) {
    return prayRunning(state) && prayLeftMs(state, now) <= 0;
  }

  // ---------- v1.0.9: milestone history (v16.1 §2.1) ----------
  // A date says something happened. A rank says where you stand. This is the
  // first kind — a record, never a standing, and nothing here is a count.
  function recordMilestones(state, now) {
    if (!state.milestones) state.milestones = [];
    var base = state.msBase || [], have = {}, i;
    for (i = 0; i < state.milestones.length; i++) have[state.milestones[i].id] = 1;
    for (i = 0; i < base.length; i++) have[base[i]] = 1;
    var earned = earnedBadges(state), added = [];
    for (i = 0; i < earned.length; i++) {
      if (have[earned[i]]) continue;
      var m = { id: earned[i], date: todayStr(now) };
      state.milestones.push(m); added.push(m); have[earned[i]] = 1;
    }
    if (state.milestones.length > 400) state.milestones = state.milestones.slice(-400);
    return added;
  }

  // ---------- v1.0.9: ⚡ Gems of Light (v16.1 §1) ----------
  // A favourite is a verse he liked. A gem is a verse that ARRESTED him — and
  // the arrow only points one way, so prayer can never identify one. It has to
  // be a deliberate mark. A verse may be both, independently: starred in March
  // and struck in July loses neither event.
  function isGem(state, b, c, v) {
    var g = state.gems || [];
    for (var i = 0; i < g.length; i++) if (g[i][0] === b && g[i][1] === c && g[i][2] === v) return true;
    return false;
  }
  /* v1.1.0, finding 2 — the day a mark was made.
     v1.0.9 kept marks as bare [b,c,v] in two arrays, so the ONE list it
     promised could only ever be two blocks: order was known inside each array
     and unknown between them. A verse marked minutes ago could sit ninth,
     below eight older hearts — the exact retrieval problem Gems exists to
     solve (v16.1 §1).
     The mark now records its own day. Kept in a separate map rather than a
     fourth element, because the triples are joined as keys in three places and
     a fourth element would quietly change every one of them. */
  function markKey(kind, b, c, v) { return kind + '|' + b + ':' + c + ':' + v; }
  /* The MOMENT, not the day.
     A first cut stored the day only, and every mark made on one day tied — so
     the sort fell back to which array happened to be walked first, and the two
     stacked drawers came straight back for anything marked today. A man marks a
     dozen verses in one sitting; the day cannot tell them apart. Found in a
     screenshot of the real list, not by a check. */
  function markStamp(state, kind, b, c, v, now) {
    if (!state.markAt) state.markAt = {};
    state.markAt[markKey(kind, b, c, v)] = (now ? new Date(now) : new Date()).getTime();
  }
  function markUnstamp(state, kind, b, c, v) {
    if (state.markAt) delete state.markAt[markKey(kind, b, c, v)];
  }
  function markDate(state, kind, b, c, v) {
    return (state.markAt && state.markAt[markKey(kind, b, c, v)]) || null;
  }

  function toggleGem(state, b, c, v, now) {
    if (!state.gems) state.gems = [];
    for (var i = 0; i < state.gems.length; i++) {
      var f = state.gems[i];
      if (f[0] === b && f[1] === c && f[2] === v) {
        state.gems.splice(i, 1); markUnstamp(state, 'g', b, c, v); return false;
      }
    }
    state.gems.push([b, c, v]);
    markStamp(state, 'g', b, c, v, now);
    return true;
  }

  // ---------- v1.0.9: where you are in the chapter (item 13) ----------
  // Counted the same inclusive way as the two lines above it: the verse on
  // screen is one of the verses that remain.
  function chapterInfo(b, c, v) {
    var chs = COUNTS[b][1];
    return { chapter: c + 1, chapters: chs.length, remain: chs[c] - v, size: chs[c] };
  }

  // v1.0.3: how many verses of ONE book are still unread inside a plan's scope.
  // Counting only — it reads the plan and changes nothing, exactly like
  // planRemaining above. Verses of the book that fall outside the plan's scope
  // are not counted, so a plan covering half a book reports only its own half.
  function planBookRemaining(plan, bookIndex) {
    if (!plan || bookIndex == null) return 0;
    var start = BOOK_OFFSET[bookIndex];
    var end = (bookIndex + 1 < 66) ? BOOK_OFFSET[bookIndex + 1] : TOTAL_VERSES;
    var bits = bitsFromB64(plan.read, plan.size);
    var n = 0;
    for (var gi = start; gi < end; gi++) {
      var pos = scopePos(plan, gi);
      if (pos >= 0 && !bitGet(bits, pos)) n++;
    }
    return n;
  }

  // Next unread in-order verse for a plan (advances past already-read).
  function planNextIndex(plan) {
    var bits = bitsFromB64(plan.read, plan.size);
    var p = plan.pointer;
    while (p < plan.size && bitGet(bits, p)) p++;
    if (p >= plan.size) return -1; // plan finished
    return scopeIndexAt(plan, p);
  }

  // ---------- v13: backward navigation (position, not memory) ----------
  // Prev is worked out from where the reader IS, so it survives a restore,
  // a restart, or a Catch me up jump. Nothing about it ever un-counts.

  // The next/previous verse inside a plan's own order, ignoring read marks —
  // a review trip walks past verses already read, including skipped ones.
  function planStepIndex(plan, gi, dir) {
    var pos = scopePos(plan, gi);
    if (pos < 0) {                       // reader is outside the scope: fall back
      return dir < 0 ? -1 : planNextIndex(plan);
    }
    var next = pos + dir;
    if (next < 0 || next >= plan.size) return -1;
    return scopeIndexAt(plan, next);
  }
  function planPrevIndex(plan, gi) { return planStepIndex(plan, gi, -1); }
  function planNextInOrder(plan, gi) { return planStepIndex(plan, gi, 1); }

  // Book mode steps across book boundaries (v13 decision B); it stops for
  // good at Genesis 1:1, since nothing stands before it.
  function bookPrevRef(b, c, v) {
    if (v > 0) return [b, c, v - 1];
    if (c > 0) return [b, c - 1, COUNTS[b][1][c - 1] - 1];
    if (b > 0) {
      var pb = b - 1, pc = COUNTS[pb][1].length - 1;
      return [pb, pc, COUNTS[pb][1][pc] - 1];
    }
    return null;                          // Genesis 1:1
  }
  function bookNextRef(b, c, v) {
    if (v + 1 < COUNTS[b][1][c]) return [b, c, v + 1];
    if (c + 1 < COUNTS[b][1].length) return [b, c + 1, 0];
    if (b + 1 < COUNTS.length) return [b + 1, 0, 0];
    return null;                          // Revelation 22:21
  }

  // ---------- v13: merging two states ----------
  // Restore can ADD instead of REPLACE. The rule is per verse, not per code:
  // a verse read on either side is read; the longer streak wins; the further
  // position wins. Nothing true is ever thrown away, so pasting a stale code
  // into an up-to-date device is harmless.
  function orBits(aStr, bStr, n) {
    var A = bitsFromB64(aStr, n), B = bitsFromB64(bStr, n);
    for (var i = 0; i < A.length; i++) A[i] |= B[i];
    return b64FromBits(A);
  }
  function samePlan(x, y) {
    return x.name === y.name && x.scopeType === y.scopeType && x.size === y.size;
  }
  function mergeStates(mine, theirs) {
    var out = JSON.parse(JSON.stringify(mine));

    // Verses read anywhere — union.
    out.globalRead = orBits(mine.globalRead, theirs.globalRead, TOTAL_VERSES);

    // v1.0.4 — the lap and the completions. Nothing is ever lost here either:
    // the lap is a union like globalRead, and a book's completion count takes
    // whichever device saw more. Merge stays safe in both directions.
    migrate(out); migrate(mine); migrate(theirs);
    /* v1.1.5 — the lap is joined book by book. Where one side has finished a
       book more times than the other, its lap for that book is the current
       one and the other's is from an earlier pass: joining them would put an
       old pass's verses into a new one. Equal counts are joined as before. */
    var LA = bitsFromB64(mine.lap, TOTAL_VERSES), LB = bitsFromB64(theirs.lap, TOTAL_VERSES);
    var LO = bitsNew(TOTAL_VERSES);
    for (var cb = 0; cb < 66; cb++) {
      var mc = (mine.completions && mine.completions[cb]) || 0;
      var tc = (theirs.completions && theirs.completions[cb]) || 0;
      if (mc || tc) out.completions[cb] = Math.max(mc, tc);
      var lr = bookRange(cb);
      for (var li = lr[0]; li < lr[1]; li++) {
        var on = (mc > tc) ? bitGet(LA, li) : (tc > mc) ? bitGet(LB, li) : (bitGet(LA, li) || bitGet(LB, li));
        if (on) bitSet(LO, li);
      }
    }
    out.lap = b64FromBits(LO);
    out.declared = Math.max(mine.declared || 0, theirs.declared || 0);
    out.declaredAsked = !!(mine.declaredAsked || theirs.declaredAsked);
    // The day log is a record of what WAS read; the fuller day wins.
    out.dayLog = {};
    [mine.dayLog || {}, theirs.dayLog || {}].forEach(function (log) {
      for (var d in log) out.dayLog[d] = Math.max(out.dayLog[d] || 0, log[d]);
    });
    // A badge already looked at on either device stays looked at.
    var bs = {};
    (mine.badgeSeen || []).concat(theirs.badgeSeen || []).forEach(function (id) { bs[id] = 1; });
    out.badgeSeen = Object.keys(bs);

    // Streak — the longer one, and the later reading day.
    out.streak = {
      days: Math.max(mine.streak.days || 0, theirs.streak.days || 0),
      last: (theirs.streak.last || '') > (mine.streak.last || '') ? theirs.streak.last : mine.streak.last
    };

    // Today's counter — only comparable on the same day.
    if (theirs.today && theirs.today.date === mine.today.date) {
      var seen = (mine.today.seen || []).slice();
      (theirs.today.seen || []).forEach(function (g) { if (seen.indexOf(g) < 0) seen.push(g); });
      out.today = { date: mine.today.date, count: Math.max(mine.today.count, theirs.today.count), seen: seen };
    } else if (theirs.today && theirs.today.date > mine.today.date) {
      // Carry the seen list too, or a verse already counted on that day could
      // be counted a second time here — §2d says re-reading never re-counts.
      out.today = { date: theirs.today.date, count: theirs.today.count, seen: (theirs.today.seen || []).slice() };
    }

    // Book bookmarks — whichever is further through the book.
    for (var k in theirs.positions) {
      var t = theirs.positions[k], m = out.positions[k];
      if (!m || refToIndex(+k, t[0], t[1]) > refToIndex(+k, m[0], m[1])) out.positions[k] = t.slice();
    }

    // Favorites — both lists, joined, mine first, no duplicates.
    var seen = {};
    out.favorites.forEach(function (r) { seen[r.join(',')] = 1; });
    (theirs.favorites || []).forEach(function (r) {
      if (!seen[r.join(',')]) { out.favorites.push(r.slice()); seen[r.join(',')] = 1; }
    });

    /* v1.1.0, finding 5 — found by a test written for finding 3.
       v1.0.9 shipped Gems of Light and taught mergeStates nothing about them,
       so ⚡ marks made on the other phone were silently dropped by a Merge —
       the one path the app describes as "nothing was lost". A ♥ survived and a
       ⚡ did not, which is the same drawer fault as finding 2 wearing a
       different coat. Unioned exactly like favourites. */
    var gseen = {};
    out.gems = (out.gems || []).slice();
    out.gems.forEach(function (r) { gseen[r.join(',')] = 1; });
    (theirs.gems || []).forEach(function (r) {
      if (!gseen[r.join(',')]) { out.gems.push(r.slice()); gseen[r.join(',')] = 1; }
    });

    // Plans — matched by name + scope + size, never by id alone, since two
    // devices number their plans independently.
    (theirs.plans || []).forEach(function (tp) {
      var mine_ = null;
      for (var i = 0; i < out.plans.length; i++) if (samePlan(out.plans[i], tp)) { mine_ = out.plans[i]; break; }
      if (!mine_) {
        var copy = JSON.parse(JSON.stringify(tp));
        copy.id = 'p' + (++out.planSeq);
        out.plans.push(copy);
        return;
      }
      /* v1.1.5 — a Well begins again at its first verse each time it is
         drawn. The side that has drawn it more times holds the current draw;
         the other's reading belongs to a finished one. */
      var ml = mine_.laps || 0, tl = tp.laps || 0;
      if (tl > ml) { mine_.read = tp.read; mine_.pointer = tp.pointer; mine_.laps = tl; }
      else if (tl === ml) {
        mine_.read = orBits(mine_.read, tp.read, mine_.size);
        // The lower pointer is the safe one: planNextIndex skips read verses
        // anyway, so nothing unread can be stranded behind it.
        mine_.pointer = Math.min(mine_.pointer, tp.pointer);
      }
      if (tp.todayDate === mine_.todayDate) mine_.todayCount = Math.max(mine_.todayCount, tp.todayCount);
      else if ((tp.todayDate || '') > (mine_.todayDate || '')) { mine_.todayDate = tp.todayDate; mine_.todayCount = tp.todayCount; }
    });

    out.planSeq = Math.max(out.planSeq || 0, theirs.planSeq || 0, out.plans.length);
    if (!out.activePlanId && theirs.activePlanId) {
      for (var j = 0; j < out.plans.length; j++) {
        var tap = getPlan(theirs, theirs.activePlanId);
        if (tap && samePlan(out.plans[j], tap)) { out.activePlanId = out.plans[j].id; break; }
      }
    }
    /* v1.1.0, finding 3 — milestones must not be backfilled by a merge.
       v1.0.9 unioned the reading but left msBase as THIS device's baseline.
       The merge then earned badges this device had never earned, none of them
       in the baseline, and recordMilestones stamped every one of them with
       today's date — dating Acts and Romans to the day of the merge when they
       were finished weeks earlier on the other phone.
       A merge cannot know when the other device reached something. So it never
       guesses: dated records from either side are kept as they stand, and
       anything the merge newly earns joins the BASELINE undated. That is
       v16.1 §2.1's own rule — no backfill — applied to the path that missed it.
       Replace was always clean, because migrate() seeds msBase from scratch. */
    var ms = {}, k2;
    (mine.milestones || []).concat(theirs.milestones || []).forEach(function (m) {
      if (!m || !m.id) return;
      if (!ms[m.id] || (m.date && m.date < ms[m.id].date)) ms[m.id] = { id: m.id, date: m.date };
    });
    out.milestones = [];
    for (k2 in ms) out.milestones.push(ms[k2]);
    out.milestones.sort(function (a, b) { return a.date < b.date ? -1 : (a.date > b.date ? 1 : 0); });

    var base = {};
    (mine.msBase || []).concat(theirs.msBase || []).forEach(function (id) { base[id] = 1; });
    earnedBadges(out).forEach(function (id) { if (!ms[id]) base[id] = 1; });
    out.msBase = Object.keys(base);

    // The day a mark was made travels with it, and the earliest known day wins
    // — a verse is not newly marked because a second device met it later.
    out.markAt = {};
    [mine.markAt || {}, theirs.markAt || {}].forEach(function (src) {
      for (var mk in src) {
        if (!out.markAt[mk] || src[mk] < out.markAt[mk]) out.markAt[mk] = src[mk];
      }
    });

    // Seasons: one man, one season. The season standing on this device is kept,
    // and every former season from either device is preserved, dated, unduplicated.
    out.seasons = mergeSeasons(mine.seasons, theirs.seasons);

    /* The Secret Place never merges. A room is opened by its own three locks or
       not at all, and two rooms cannot be reconciled by a machine that can read
       neither. This device's room stands.

       v1.1.4, Decision 153 — but where there is NO room on this device there is
       nothing to reconcile, and dropping the one in the code threw away the
       whole room for no reason. A man merging his reading onto a new phone lost
       his letters silently. So: this device's room wins if it has one; if it has
       none, the room in the code comes across, still sealed, and Settings offers
       it exactly as a restore does. */
    out.room = mine.room || theirs.room || null;

    /* v1.1.4 (NLT) — kept NLT words are unioned like every other mark, then
       Tyndale's two conditions are applied to the result. `out.nlt.out` stays
       this device's own: the allowance is shared between readers, but the
       decision to stop asking for the rest of the day belongs to the phone
       that met the refusal. */
    out.nlt = { kept: {}, out: (mine.nlt && mine.nlt.out) || null };
    [(theirs.nlt && theirs.nlt.kept) || {}, (mine.nlt && mine.nlt.kept) || {}].forEach(function (src) {
      for (var nk in src) {
        // v1.1.5, Decision 227 — a square carries the mark without the words.
        // A copy that still has the words is never replaced by one without.
        if (out.nlt.kept[nk] && out.nlt.kept[nk].t && !(src[nk] && src[nk].t)) continue;
        // 1.1.10 — of two copies with words, the more recently fetched stands.
        if (out.nlt.kept[nk] && out.nlt.kept[nk].t && src[nk] && src[nk].t &&
            (out.nlt.kept[nk].at || 0) > (src[nk].at || 0)) continue;
        out.nlt.kept[nk] = src[nk];
      }
    });
    nltTrim(out);

    // v1.1.8 (331) — Tithe of the Day: each device's seconds, joined.
    out.tithe = titheMerge(mine, theirs);
    out.repair = repairMerge(mine, theirs);                        // v1.1.10 — 400

    // Settings stay this device's own — card position and pop-up timing
    // belong to the device, not to the reading.
    return out;
  }

  // ---------- The one counting function ----------
  // Every "this verse was read" event goes through here.
  // opts: { planInOrder: planId|null, creditToday: true|false, now: ms|null }
  // Rules (v4/v5, unchanged in v6):
  //  - plan-mode in-order reading ALWAYS counts toward that plan
  //  - other reading counts toward a plan only if its countEverything is ON
  //  - unique verses only — a verse counts once per plan, ever
  //  - the daily counter counts every reading action (creditToday)
  function countRead(state, b, c, v, opts) {
    opts = opts || {};
    var gi = refToIndex(b, c, v);
    // v13 decision C — the counter means verses read today, not taps. Walking
    // back with ‹ Prev and forward again over the same verse cannot inflate it.
    if (opts.creditToday !== false) {
      if (!state.today.seen) state.today.seen = [];
      if (state.today.seen.indexOf(gi) < 0) {
        state.today.seen.push(gi);
        if (state.today.seen.length > 5000) state.today.seen.shift();
        creditDay(state, 1, opts.now);
      }
    }

    // Global read record
    var g = bitsFromB64(state.globalRead, TOTAL_VERSES);
    bitSet(g, gi);
    state.globalRead = b64FromBits(g);

    // v1.0.4: the lap — a SEPARATE record from globalRead, used only to count
    // completions. globalRead stays a lifetime record so "re-reading never
    // re-counts" still holds; the lap clears per book so a second reading of a
    // book can be counted as a second completion.
    lapMark(state, gi);

    // Plans
    for (var i = 0; i < state.plans.length; i++) {
      var plan = state.plans[i];
      var inOrder = opts.planInOrder === plan.id;
      if (!inOrder && !plan.countEverything) continue;
      var pos = scopePos(plan, gi);
      if (pos < 0) continue;
      var bits = bitsFromB64(plan.read, plan.size);
      if (!bitGet(bits, pos)) {
        bitSet(bits, pos);
        plan.read = b64FromBits(bits);
        planCreditToday(plan, 1, opts.now);   // v9: 🎯 moves only when the plan truly gains a verse
      }
      if (inOrder) {
        // move the pointer past everything already read
        var p = Math.max(plan.pointer, pos + 1);
        while (p < plan.size && bitGet(bits, p)) p++;
        plan.pointer = p;
      }
    }
  }

  // ---------- Catch Up (paper-Bible bridge, v5 §5b) ----------
  // Marks every unread verse in the plan from its start through the chosen
  // verse. Preview first; then apply.
  // v13.1: verseIndex added. Omitted (undefined/null) means the chapter's
  // last verse, which is exactly the old behaviour — so nothing that called
  // this with three arguments changes meaning.
  function catchUpEndIndex(bookIndex, chapterIndex, verseIndex) {
    var vCount = COUNTS[bookIndex][1][chapterIndex];
    var vi = (verseIndex === undefined || verseIndex === null) ? vCount - 1 : verseIndex;
    if (!(vi >= 0)) vi = 0;
    if (vi > vCount - 1) vi = vCount - 1;
    return CHAP_OFFSET[bookIndex][chapterIndex] + vi;
  }
  function catchUpPreview(plan, bookIndex, chapterIndex, verseIndex) {
    var lastGi = catchUpEndIndex(bookIndex, chapterIndex, verseIndex);
    var endPos = scopePos(plan, lastGi);
    if (endPos < 0) return { ok: false, count: 0 };
    var bits = bitsFromB64(plan.read, plan.size);
    var n = 0;
    for (var p = 0; p <= endPos; p++) if (!bitGet(bits, p)) n++;
    return { ok: true, count: n, endPos: endPos };
  }
  function catchUpApply(state, planId, bookIndex, chapterIndex, verseIndex, readToday, now) {
    var plan = getPlan(state, planId);
    if (!plan) return 0;
    var pv = catchUpPreview(plan, bookIndex, chapterIndex, verseIndex);
    if (!pv.ok || pv.count === 0) return 0;
    var bits = bitsFromB64(plan.read, plan.size);
    var marked = []; // global indices newly marked
    for (var p = 0; p <= pv.endPos; p++) {
      if (!bitGet(bits, p)) { bitSet(bits, p); marked.push(scopeIndexAt(plan, p)); }
    }
    plan.read = b64FromBits(bits);
    // pointer continues from the verse after
    var np = Math.max(plan.pointer, pv.endPos + 1);
    while (np < plan.size && bitGet(bits, np)) np++;
    plan.pointer = np;

    // Global record + cross-plan flow (countEverything plans only)
    var g = bitsFromB64(state.globalRead, TOTAL_VERSES);
    for (var m = 0; m < marked.length; m++) bitSet(g, marked[m]);
    state.globalRead = b64FromBits(g);

    /* v1.1.0, finding 6 — reported by Dickson, 5 September.
       THE LAP WAS NEVER MARKED HERE. countRead() calls lapMark() for every
       verse; catchUpApply() wrote globalRead and the plan and stopped. The lap
       is the record that banks a completion (lapMark clears the book and adds
       to completions when it fills), so a book finished with Catch me up was
       complete in globalRead, complete in the plan, and STILL SHOWED "not yet
       drawn" — no First Draw, no Well tier, no rank movement.
       In Dickson's own data: Genesis 1533/1533 in globalRead, 1446/1533 in the
       lap. The 87 verses he caught up on were the ones missing.
       Present since v1.0.4, when the lap was introduced. */
    for (var lm = 0; lm < marked.length; lm++) lapMark(state, marked[lm]);
    for (var i = 0; i < state.plans.length; i++) {
      var other = state.plans[i];
      if (other.id === planId || !other.countEverything) continue;
      var ob = bitsFromB64(other.read, other.size), touched = 0;
      for (var k = 0; k < marked.length; k++) {
        var pos = scopePos(other, marked[k]);
        if (pos >= 0 && !bitGet(ob, pos)) { bitSet(ob, pos); touched++; }
      }
      if (touched) {
        other.read = b64FromBits(ob);
        if (readToday) planCreditToday(other, touched, now);   // v9
      }
    }

    // Today's counter + streak, only if the reading truly happened today
    if (readToday) {
      creditDay(state, pv.count, now);
      planCreditToday(plan, pv.count, now);                    // v9
    }
    /* v1.1.3, F30 — reported by Dickson, 7 September, reproduced twice.
       The same shape of fault as v1.1.0's finding 6 directly above, one step
       further along. That one fixed the LAP, so a book caught up on stopped
       saying "not yet drawn". But the dated record is written by
       recordMilestones(), which the reading path calls after every counted
       verse and this path never called at all — so Exodus took its First Draw
       on the book card and never appeared in "the last five you banked".
       Banked here rather than at the caller, so every way into catch-up gets
       it, exactly as lapMark is handled above. */
    recordMilestones(state, now);
    return pv.count;
  }

  // ---------- Favorites ----------
  function favKey(r) { return r[0] + ':' + r[1] + ':' + r[2]; }
  function isFavorite(state, b, c, v) {
    for (var i = 0; i < state.favorites.length; i++) {
      var f = state.favorites[i];
      if (f[0] === b && f[1] === c && f[2] === v) return true;
    }
    return false;
  }
  function toggleFavorite(state, b, c, v, now) {
    for (var i = 0; i < state.favorites.length; i++) {
      var f = state.favorites[i];
      if (f[0] === b && f[1] === c && f[2] === v) {
        state.favorites.splice(i, 1); markUnstamp(state, 'f', b, c, v); return false;
      }
    }
    state.favorites.push([b, c, v]);
    markStamp(state, 'f', b, c, v, now);
    return true;
  }

  /* One row per verse, newest first — the single list v16.1 §1 asked for.
     A row carrying both marks takes the newer of the two.
     Marks made before v1.1.0 carry no date and cannot be given one; the app
     does not invent what it does not know. They sort below every dated mark,
     and among themselves a ⚡ outranks a bare ♥ — not a guess, a fact about
     the app's own history: the ⚡ mark did not exist before v1.0.9, so every
     undated gem is newer than every undated favourite. */
  function markDay(ms) {
    if (!ms) return null;
    var d = new Date(ms);
    return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
  }
  function gemRows(state) {
    var seen = {}, rows = [], i;
    function add(r, isGem, isFav) {
      var k = r[0] + ',' + r[1] + ',' + r[2], row = seen[k];
      var d = markDate(state, isGem ? 'g' : 'f', r[0], r[1], r[2]);
      if (row) {
        row.gem = row.gem || isGem; row.fav = row.fav || isFav;
        if (d && (!row.date || d > row.date)) row.date = d;
        return;
      }
      seen[k] = { ref: r, gem: isGem, fav: isFav, date: d, seq: rows.length };
      rows.push(seen[k]);
    }
    var g = state.gems || [], f = state.favorites || [];
    for (i = 0; i < g.length; i++) add(g[i], true, false);
    for (i = 0; i < f.length; i++) add(f[i], false, true);
    rows.sort(function (a, b) {
      if (a.date && b.date) return b.date - a.date || b.seq - a.seq;
      if (a.date) return -1;
      if (b.date) return 1;
      if (a.gem !== b.gem) return a.gem ? -1 : 1;
      return b.seq - a.seq;
    });
    return rows;
  }

  // ---------- Verse of the Day / Moment sources ----------
  // Drawn from Psalms (18) & Proverbs (19), or from Favorites.
  function ppRandomIndex(seed) {
    var psStart = BOOK_OFFSET[18], prEnd = BOOK_OFFSET[20];
    var span = prEnd - psStart;
    var x = seed % span;
    return psStart + x;
  }
  function hashDate(dstr) {
    var h = 0;
    for (var i = 0; i < dstr.length; i++) { h = (h * 31 + dstr.charCodeAt(i)) >>> 0; }
    return h;
  }
  function verseOfTheDay(state, now) {
    var t = todayStr(now);
    if (state.vod && state.vod.date === t) return state.vod.ref;
    var ref = indexToRef(ppRandomIndex(hashDate(t)));
    state.vod = { date: t, ref: ref };
    return ref;
  }
  function momentVerse(state) {
    var src = state.settings.momentSource || 'plan';
    if (src === 'plan') {
      // Serve the active plan's next verse; fall back to Psalms & Proverbs
      // when no plan is active or the plan is finished.
      var plan = state.activePlanId ? getPlan(state, state.activePlanId) : null;
      if (plan) {
        var gi = planNextIndex(plan);
        if (gi >= 0) return indexToRef(gi);
      }
    }
    if (src === 'fav' && state.favorites.length) {
      return state.favorites[Math.floor(Math.random() * state.favorites.length)];
    }
    return indexToRef(ppRandomIndex(Math.floor(Math.random() * 1e9)));
  }
  function randomVerse() { return indexToRef(Math.floor(Math.random() * TOTAL_VERSES)); }

  // ---------- Book mode positions ----------
  function bookPosition(state, b) { return state.positions[b] || [0, 0]; }
  function bookAdvance(state, b) {
    var p = bookPosition(state, b), c = p[0], v = p[1];
    v++;
    if (v >= COUNTS[b][1][c]) { v = 0; c++; }
    if (c >= COUNTS[b][1].length) { c = 0; v = 0; } // wrap to the beginning
    state.positions[b] = [c, v];
    return [c, v];
  }

  // ============================================================
  //  Backup codes — reads BB1., writes BB2.
  // ============================================================
  //
  // Decision 84 — reads BB1., writes BB2.
  // Decision 85 — backward is a duty; forward is refused BY NAME, never called
  //   invalid. A generic "invalid code" is a lie that could make a man throw
  //   away his only copy.
  // Decision 82 — the code is exactly the code. No padding, no ceiling, no
  //   dead weight. Shorter when there is less to say.
  // Decision 83 (+ Ruling 94) — a book is described in whichever of three
  //   shapes is SMALLEST, and all three are exact:
  //     · a clean run from the book's start  -> one number
  //     · a handful of scattered verses      -> a list of them
  //     · anything else                      -> its full detail
  //   Small by default, exact always. No promise is broken; "re-reading never
  //   re-counts" still holds to the verse.
  // Ruling 93 — the same treatment reaches all FOUR bulky fields, not one:
  //   globalRead, the lap, today's verses, and each plan's own record.

  function _b64Len(nBytes) { return Math.ceil(nBytes / 3) * 4; }

  function packRanges(b64, n, ranges) {
    var bits = bitsFromB64(b64, n), out = [], any = false;
    for (var k = 0; k < ranges.length; k++) {
      var s = ranges[k][0], len = ranges[k][1];
      var cnt = 0, last = -1, list = [], i;
      for (i = 0; i < len; i++) {
        if (bitGet(bits, s + i)) { cnt++; last = i; list.push(i); }
      }
      if (cnt === 0) { out.push(0); continue; }
      any = true;
      if (last === cnt - 1) { out.push(cnt); continue; }        // a clean run from the start
      var sparseCost = JSON.stringify(list).length + 5;
      var fullCost = _b64Len(Math.ceil(len / 8)) + 7;
      if (sparseCost <= fullCost) { out.push(['s', list]); continue; }
      var sub = bitsNew(len);
      for (i = 0; i < len; i++) if (bitGet(bits, s + i)) bitSet(sub, i);
      out.push(['f', b64FromBits(sub)]);
    }
    return any ? out : null;         // nothing set at all travels as nothing
  }
  function unpackRanges(packed, n, ranges) {
    if (!packed) return '';          // matches a state that never wrote one
    var bits = bitsNew(n);
    for (var k = 0; k < ranges.length && k < packed.length; k++) {
      var s = ranges[k][0], len = ranges[k][1], e = packed[k], i;
      if (!e) continue;
      if (typeof e === 'number') { for (i = 0; i < e && i < len; i++) bitSet(bits, s + i); continue; }
      if (e[0] === 's') { for (i = 0; i < e[1].length; i++) if (e[1][i] < len) bitSet(bits, s + e[1][i]); continue; }
      if (e[0] === 'f') {
        var sub = bitsFromB64(e[1], len);
        for (i = 0; i < len; i++) if (bitGet(sub, i)) bitSet(bits, s + i);
      }
    }
    return b64FromBits(bits);
  }
  function bookRanges() {
    var r = [];
    for (var b = 0; b < 66; b++) { var x = bookRange(b); r.push([x[0], x[1] - x[0]]); }
    return r;
  }

  // Today's verses are read in order far more often than not, so a run of 274
  // of them is two numbers rather than 274.
  function packSeen(seen) {
    if (!seen || !seen.length) return null;
    var a = seen.slice().sort(function (x, y) { return x - y; });
    if (a[a.length - 1] - a[0] + 1 === a.length) return ['r', a[0], a[a.length - 1]];
    return ['l', seen];
  }
  function unpackSeen(p) {
    if (!p) return [];
    if (p[0] === 'r') { var out = []; for (var i = p[1]; i <= p[2]; i++) out.push(i); return out; }
    return p[1].slice();
  }

  // The day log is dates against counts, and the dates are nearly all
  // consecutive — so one date and a run of offsets replaces 800 of them.
  function packLog(log) {
    var keys = Object.keys(log || {}).sort();
    if (!keys.length) return null;
    var base = keys[0], out = [];
    for (var i = 0; i < keys.length; i++) out.push([daysBetween(base, keys[i]), log[keys[i]]]);
    return [base, out];
  }
  function unpackLog(p) {
    var out = {};
    if (!p) return out;
    for (var i = 0; i < p[1].length; i++) out[addDays(p[0], p[1][i][0])] = p[1][i][1];
    return out;
  }

  var BADGE_SHORT = { 'streak': 's', 'rank': 'k', 'road': 'r', 'well': 'w' };
  var BADGE_LONG = { s: 'streak', k: 'rank', r: 'road', w: 'well' };
  function packBadges(ids) {
    return (ids || []).map(function (id) {
      var i = id.indexOf(':');
      var head = id.slice(0, i), tail = id.slice(i + 1);
      return BADGE_SHORT[head] ? BADGE_SHORT[head] + tail : id;
    });
  }
  function unpackBadges(ids) {
    return (ids || []).map(function (id) {
      var head = BADGE_LONG[id.charAt(0)];
      return head ? head + ':' + id.slice(1) : id;
    });
  }

  /* v1.1.0 — the mark dates, packed.
     Written plainly they were the LARGEST field in the code, bigger than a
     year of reading, to record which of a dozen verses was marked first.
     Each becomes one character of kind, the verse's global index in base 36,
     and the day in base 36 counted from 2020. */
  var MARK_EPOCH = Date.UTC(2020, 0, 1);   // minutes from here, in base 36
  function packMarks(map) {
    var out = [];
    for (var k in (map || {})) {
      var bits = k.split('|'); if (bits.length !== 2) continue;
      var r = bits[1].split(':');
      var gi = refToIndex(+r[0], +r[1], +r[2]);
      out.push(bits[0] + gi.toString(36) + '.' +
        Math.round((map[k] - MARK_EPOCH) / 60000).toString(36));
    }
    return out.join(';');
  }
  function unpackMarks(packed) {
    var out = {};
    if (!packed) return out;
    String(packed).split(';').forEach(function (item) {
      if (!item) return;
      var kind = item.charAt(0), rest = item.slice(1).split('.');
      var ref = indexToRef(parseInt(rest[0], 36));
      out[markKey(kind, ref[0], ref[1], ref[2])] = MARK_EPOCH + parseInt(rest[1], 36) * 60000;
    });
    return out;
  }

  function packPlan(plan) {
    var p = JSON.parse(JSON.stringify(plan));
    p.read = packRanges(plan.read, plan.size, [[0, plan.size]]);
    return p;
  }
  function unpackPlan(p) {
    var plan = JSON.parse(JSON.stringify(p));
    plan.read = unpackRanges(p.read, p.size, [[0, p.size]]);
    return plan;
  }

  function toPacked(state) {
    var R = bookRanges();
    return {
      v: 2,
      t: [state.today.date, state.today.count, packSeen(state.today.seen)],
      s: [state.streak.days, state.streak.last],
      po: state.positions,
      f: state.favorites,
      gm: state.gems || [],
      G: packRanges(state.globalRead, TOTAL_VERSES, R),
      L: packRanges(state.lap, TOTAL_VERSES, R),
      P: (state.plans || []).map(packPlan),
      A: state.activePlanId,
      S: state.settings,
      vo: state.vod,
      q: state.planSeq,
      C: state.completions,
      d: state.declared,
      da: state.declaredAsked,
      DL: packLog(state.dayLog),
      B: packBadges(state.badgeSeen),
      ld: state.ladder,
      ls: state.lapSeeded,
      M: state.milestones || [],
      MB: packBadges(state.msBase || []),
      gc: state.gapClaim || null,
      // v1.1.0 — the day a mark was made, and the season a man is in.
      // The room is NOT here: it travels sealed, after a ~ (v0.4 §9).
      ma: packMarks(state.markAt),
      se: state.seasons || null,
      /* v1.1.4 (NLT) — the words kept with a marked verse travel with it, so a
         Gem still reads as it was read on a new phone. The day-flag does not:
         it is a fact about today on one phone. */
      nl: (state.nlt && state.nlt.kept) || {},
      /* v1.1.5 — when each changeable thing last changed (sync, Decision 240).
         An older DrawNigh reading this code ignores it, and loses nothing. */
      w: state.lw || {},
      /* v1.1.8 — Tithe of the Day. The device's own column name and its
         running timer stay behind: a new phone is a new column. */
      ti: titheForCode(state)
    };
  }
  function fromPacked(p) {
    var R = bookRanges();
    return {
      v: 1,
      today: { date: p.t[0], count: p.t[1], seen: unpackSeen(p.t[2]) },
      streak: { days: p.s[0], last: p.s[1] },
      positions: p.po || {},
      favorites: p.f || [],
      gems: p.gm || [],
      globalRead: unpackRanges(p.G, TOTAL_VERSES, R),
      lap: unpackRanges(p.L, TOTAL_VERSES, R),
      plans: (p.P || []).map(unpackPlan),
      activePlanId: p.A || null,
      settings: p.S || {},
      vod: p.vo || null,
      planSeq: p.q || 0,
      completions: p.C || {},
      declared: p.d || 0,
      declaredAsked: !!p.da,
      dayLog: unpackLog(p.DL),
      badgeSeen: unpackBadges(p.B),
      ladder: p.ld || { lastCheck: null, offer: null },
      lapSeeded: !!p.ls,
      milestones: p.M || [],
      msBase: unpackBadges(p.MB),
      gapClaim: p.gc || null,
      markAt: unpackMarks(p.ma),
      seasons: p.se || { now: null, past: [] },
      nlt: { kept: p.nl || {}, out: null },
      lw: p.w || {},                // v1.1.5
      tithe: titheFromCode(p.ti),   // v1.1.8
      prayRun: null,                // a prayer belongs to the phone it was prayed on
      audioRun: null                // and so does a reading aloud
    };
  }

  function _encode(obj, prefix) {
    var json = JSON.stringify(obj);
    var bytes = typeof TextEncoder !== 'undefined'
      ? new TextEncoder().encode(json)
      : Buffer.from(json, 'utf8');
    var bin = '';
    for (var i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return prefix + _btoa(bin);
  }
  function _decode(s) {
    var bin = _atob(s);
    var bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    var json = typeof TextDecoder !== 'undefined'
      ? new TextDecoder().decode(bytes)
      : Buffer.from(bytes).toString('utf8');
    return JSON.parse(json);
  }

  function exportCode(state, opts) {
    var p = toPacked(state);
    // v1.1.5, Decision 227 — for the square: the mark on each kept NLT verse,
    // without its words. The text code is untouched and still carries them.
    if (opts && opts.marksOnly && p.nl) {
      var m = {};
      for (var k in p.nl) m[k] = { v: (p.nl[k] && p.nl[k].v) || 'NLT' };
      p.nl = m;
    }
    return _encode(p, 'BB2.');
  }
  // Kept so a v1.0.8 device can still be handed something it understands, and
  // so the tests can prove BB1. reading is untouched.
  function exportCodeV1(state) {
    var s = JSON.parse(JSON.stringify(state));
    delete s.prayRun; delete s.gems; delete s.milestones; delete s.msBase; delete s.gapClaim;
    delete s.markAt; delete s.seasons; delete s.room; delete s.audioRun;      // v1.1.0
    delete s.nlt;                                                             // v1.1.4 (NLT)
    return _encode(s, 'BB1.');
  }

  // What kind of code is this? Returns 'bb1' | 'bb2' | 'newer' | 'unreadable'.
  // 'newer' is the whole point of Decision 85: his code is untouched and
  // unblamed, and the app says plainly that it was made by a newer DrawNigh.
  function codeKind(code) {
    if (!code) return 'unreadable';
    var s = splitCode(code).body;                      // v1.1.0: a sealed room may follow a ~
    var m = /^BB(\d+)\./.exec(s);
    if (m) {
      var n = parseInt(m[1], 10);
      if (n === 1) return 'bb1';
      if (n === 2) return 'bb2';
      return 'newer';
    }
    return 'bb1';                    // tolerant: a bare BB1.-era body, prefix lost in a paste
  }

  function fillDefaults(st) {
    var fresh = newState();
    for (var k in fresh) if (!(k in st)) st[k] = fresh[k];
    if (!st.settings) st.settings = {};
    if (!st.settings.siteMins) st.settings.siteMins = 20;
    if (st.settings.siteEnabled === undefined) st.settings.siteEnabled = true;
    if (st.settings.showNotes === undefined) st.settings.showNotes = false;   // v13
    if (!st.today.seen) st.today.seen = [];                                   // v13
    if (st.settings.cardPos === undefined) st.settings.cardPos = null;        // v13
    // v7: three-way verse source. Legacy 'pp'/'fav' values remain valid;
    // only a missing value gets the new default.
    if (!st.settings.momentSource) st.settings.momentSource = 'plan';
    for (var p = 0; p < st.plans.length; p++) {
      var pl = st.plans[p];
      if (!pl.size) pl.size = scopeSize(pl);
      // A Well has no daily number by design and must never be given one.
      if (!pl.target && pl.scopeType !== 'well') pl.target = Math.ceil(pl.size / (pl.days || 365));
      if (pl.todayCount === undefined) { pl.todayCount = 0; pl.todayDate = null; }  // v9
    }
    return st;
  }

  function importCode(code) {
    if (!code) return null;
    var kind = codeKind(code);
    if (kind === 'newer' || kind === 'unreadable') return null;
    var parts = splitCode(code);
    var s = parts.body.replace(/^BB\d+\./, '');
    try {
      var raw = _decode(s);
      if (!raw || typeof raw !== 'object') return null;
      var st;
      if (kind === 'bb2' || raw.v === 2) {
        if (!raw.t || !raw.s) return null;
        st = fromPacked(raw);
      } else {
        if (raw.v !== 1) return null;
        st = raw;
      }
      st = fillDefaults(st);
      // The room arrives sealed and stays sealed. Nothing is announced —
      // restore is silent (v0.4 §9). It is opened from Settings, with the PIN.
      if (parts.room) st.room = { door: null, knock: null, sealed: parts.room };
      return st;
    } catch (e) { return null; }
  }

  // ---------- v1.0.9: date-aware codes (v16 §1, Ruling 92) ----------
  // The app has no server and nothing to verify against. When a restored code
  // shows days it has no record of, the only honest move is to say so and let
  // the man answer for himself. "Let the honest claim be on them."
  //
  // Ruling 92 — Decision 81 assumed an old code carries no date at all. It
  // does: streak.last is the day it last saw reading, which is exactly the
  // anchor the gap needs. So a BB1. code carrying a date takes the full prompt,
  // and only a code genuinely without one takes the apology.
  function codeAnchorDate(st) {
    var best = null;
    function take(d) { if (d && (!best || d > best)) best = d; }
    if (st.streak) take(st.streak.last);
    if (st.today) take(st.today.date);
    if (st.vod) take(st.vod.date);
    if (st.ladder) take(st.ladder.lastCheck);
    var keys = Object.keys(st.dayLog || {});
    for (var i = 0; i < keys.length; i++) take(keys[i]);
    for (var p = 0; p < (st.plans || []).length; p++) take(st.plans[p].todayDate);
    return best;
  }
  // The gap is the days AFTER the code's last known day and BEFORE today —
  // the days the app has no record of and no way to check.
  function gapInfo(st, now) {
    var anchor = codeAnchorDate(st);
    if (!anchor) return { anchor: null, days: 0, dated: false };
    var span = daysBetween(anchor, todayStr(now));
    return { anchor: anchor, days: Math.max(0, span - 1), dated: true };
  }
  // Yes: the days are counted and added, and the streak is left alive so
  // today's reading carries it on. No: it breaks, and today starts again at one.
  function gapClaim(state, info, claimed, now) {
    if (!info || !info.days) return state;
    if (claimed) {
      state.streak.days = (state.streak.days || 0) + info.days;
      state.streak.last = yesterdayStr(now);        // alive, and today extends it
      state.gapClaim = { at: todayStr(now), days: info.days, anchor: info.anchor };
    } else {
      state.streak.days = 0;
      state.streak.last = null;
      state.gapClaim = null;
    }
    return state;
  }
  // Decision 77 — the door never seals. Decision 78 — a confession costs a man
  // nothing he really read. Honesty never costs a day that was truly kept.
  // Counted from the day of the restore INCLUSIVE — a man who restored this
  // morning and read this morning read today, and the rule is that honesty
  // never costs him a day he really read.
  function daysReadSince(state, dateStr, now) {
    var n = 0, t = todayStr(now);
    var log = state.dayLog || {};
    for (var d in log) if (d >= dateStr && d <= t && log[d] > 0) n++;
    if ((state.today.count || 0) > 0 && t >= dateStr && !(log[t] > 0)) n++;
    return n;
  }
  function confessGap(state, now) {
    if (!state.gapClaim) return null;
    var n = daysReadSince(state, state.gapClaim.at, now);
    // The floor: never below 1 on a day the reader has read. The man who
    // restores an old code and confesses the same hour still read today.
    if ((state.today.count || 0) > 0) n = Math.max(1, n);
    state.streak.days = n;
    state.streak.last = n > 0 ? todayStr(now) : null;
    state.gapClaim = null;
    return n;
  }

  // ---------- v1.0.9: the hidden ladder test mode (v15.2 §3.4) ----------
  // The ladder's rungs run from five days to a year, so real use cannot reach
  // them. This writes a run of low days into the log so a rung can be seen.
  // Hidden on purpose, and it only ever writes days that WERE read — it cannot
  // invent a debt, because the app has no concept of one.
  function testSeedGap(state, days, perDay, now) {
    var t = todayStr(now);
    for (var i = 1; i <= days; i++) {
      var d = dayBefore(t, i);
      if (perDay > 0) state.dayLog[d] = perDay; else delete state.dayLog[d];
    }
    state.ladder.lastCheck = null;
    return ladderOffer(state, now);
  }

  // ---------- Storage (extension storage, localStorage fallback) ----------
  var KEY = 'drawnigh-state-v1';
  function _ext() {
    if (typeof browser !== 'undefined' && browser.storage) return browser.storage.local;
    if (typeof chrome !== 'undefined' && chrome.storage) return chrome.storage.local;
    return null;
  }
  function loadState(cb) {
    var ext = _ext();
    if (ext) {
      var res = ext.get(KEY, function (obj) {
        var st = (obj && obj[KEY]) ? obj[KEY] : newStateFull();
        rollover(st); cb(st);
      });
      // Firefox returns a promise when no callback API is used
      if (res && typeof res.then === 'function') {
        res.then(function (obj) {
          var st = (obj && obj[KEY]) ? obj[KEY] : newStateFull();
          rollover(st); cb(st);
        });
      }
      return;
    }
    var st;
    try { st = JSON.parse(localStorage.getItem(KEY)); } catch (e) { st = null; }
    if (!st) st = newStateFull();
    rollover(st); cb(st);
  }
  /* v1.1.5, Decision 234 — the one place every write passes through, in the
     app, the browsing card and the toolbar popup alike. While the room is open
     its letters are in memory; they are NEVER written out as readable text.
     What is written is the sealed copy (room.vault), kept current by the app.
     A room made before v1.1.5 and not yet locked is left exactly as it was,
     because its letters have no sealed copy yet and must not be lost. */
  function storable(state) {
    var r = state && state.room;
    if (!r || !r.keys || !r.vault) return state;
    if (r.entries === undefined && r.cats === undefined && r.seq === undefined && r.gone === undefined) return state;
    var out = {}, k;
    for (k in state) out[k] = state[k];
    var rr = {};
    for (k in r) if (k !== 'entries' && k !== 'cats' && k !== 'seq' && k !== 'gone') rr[k] = r[k];
    out.room = rr;
    return out;
  }
  /* v1.1.8 test sitting, F8 and F13 — every write carries a fresh mark, so
     the app open in a tab can tell its own writes from the browsing card's,
     the toolbar popup's, or another tab's, and take theirs up instead of
     writing its older copy over them. */
  var _wSeq = 0;
  function saveState(state, cb) {
    var ext = _ext();
    if (state) state._w = Date.now().toString(36) + '.' + (++_wSeq) + '.' + Math.floor(Math.random() * 1e6).toString(36);
    state = storable(state);
    if (ext) {
      var obj = {}; obj[KEY] = state;
      var res = ext.set(obj, cb || function () {});
      if (res && typeof res.then === 'function' && cb) res.then(cb);
      return;
    }
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {}
    if (cb) cb();
  }

  // ================= v1.1.0 =================

  // ---------- Seasons (v16.1 §3) ----------
  // What a man is reaching toward, across months. One at a time. Setting a new
  // one never destroys the old — it is archived in dated succession, and the
  // archive lives wherever the season is set, so a man with no room has one too.
  //
  // It is a GENERAL feature on purpose. A season drawn from The Secret Place
  // would have been a tell: a line on the main screen that could only have come
  // from one place. Any reader can set one, so a season on screen says nothing
  // about whether a room exists.
  function seasonSet(state, text, now) {
    if (!state.seasons) state.seasons = { now: null, past: [] };
    var t = String(text == null ? '' : text).trim();
    var cur = state.seasons.now;
    if (cur && cur.text) {
      state.seasons.past.push({ text: cur.text, from: cur.from, to: todayStr(now) });
      if (state.seasons.past.length > 200) state.seasons.past = state.seasons.past.slice(-200);
    }
    state.seasons.now = t ? { text: t, from: todayStr(now) } : null;
    return state.seasons.now;
  }
  function seasonCurrent(state) {
    return (state.seasons && state.seasons.now) || null;
  }
  // One man, one season. Two devices are reconciled by keeping the season that
  // was set most recently, and every former season from either side is kept.
  function mergeSeasons(mine, theirs) {
    mine = mine || { now: null, past: [] };
    theirs = theirs || { now: null, past: [] };
    var out = { now: null, past: [] }, seen = {};
    function take(list) {
      (list || []).forEach(function (s) {
        if (!s || !s.text) return;
        var k = s.text + '|' + (s.from || '');
        if (seen[k]) return;
        seen[k] = 1; out.past.push({ text: s.text, from: s.from, to: s.to });
      });
    }
    take(mine.past); take(theirs.past);
    var a = mine.now, b = theirs.now;
    if (a && b) {
      var newer = (b.from || '') > (a.from || '') ? b : a;
      var older = newer === b ? a : b;
      var ok = older.text + '|' + (older.from || '');
      if (older.text !== newer.text && !seen[ok]) {
        seen[ok] = 1; out.past.push({ text: older.text, from: older.from, to: newer.from });
      }
      out.now = { text: newer.text, from: newer.from };
    } else {
      out.now = a || b || null;
      if (out.now) out.now = { text: out.now.text, from: out.now.from };
    }
    out.past.sort(function (x, y) { return (x.from || '') < (y.from || '') ? -1 : 1; });
    if (out.past.length > 200) out.past = out.past.slice(-200);
    return out;
  }

  // ---------- Base32 for the square (v17, Decision 101) ----------
  // QR's alphanumeric table holds uppercase letters, digits and nine symbols and
  // nothing else, so a base64 code falls to byte mode and the smaller column of
  // the capacity table. Base32 is about 20% more characters and buys the
  // alphanumeric table — which means a smaller square at STRONGER error
  // correction. A longer code that makes a tougher picture.
  //
  // The square only. Copy and file keep the format they have.
  var B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  function b32Encode(str) {
    var out = '', bits = 0, val = 0, i;
    for (i = 0; i < str.length; i++) {
      val = (val << 8) | (str.charCodeAt(i) & 255); bits += 8;
      while (bits >= 5) { out += B32.charAt((val >>> (bits - 5)) & 31); bits -= 5; }
    }
    if (bits > 0) out += B32.charAt((val << (5 - bits)) & 31);
    return out;
  }
  function b32Decode(s) {
    var out = '', bits = 0, val = 0, i, idx;
    s = String(s).toUpperCase().replace(/[^A-Z2-7]/g, '');
    for (i = 0; i < s.length; i++) {
      idx = B32.indexOf(s.charAt(i));
      if (idx < 0) continue;
      val = (val << 5) | idx; bits += 5;
      if (bits >= 8) { out += String.fromCharCode((val >>> (bits - 8)) & 255); bits -= 8; }
    }
    return out;
  }

  // ---------- The squares (v17, Decisions 102 and 103) ----------
  /* v1.1.3, DECISION 142 — THE BUDGET GOES BACK TO VERSION 40.
     This reverses v1.1.1's Decision 112, and it is reversed on evidence rather
     than on second thoughts, so both halves are kept here.

     Decision 112 set the budget at version 20 (702 characters) because
     v1.1.0's version-40 square could not be scanned at all — measured on a
     real phone against a ladder of six squares, where version 26 was the last
     that read and only with a dedicated scanner app.

     On 7 September 2026 that ladder was run again, on the phone the feature
     exists to serve. The real backup square read with the phone's ORDINARY
     camera app, and so did generated squares at versions 5, 6, 26 and 40 —
     version 40 twice over, on two separately generated squares, with the
     plain camera, with Google Lens and with CamScanner. The premise Decision
     112 rested on no longer holds on this hardware.

     What that premise was costing: a code carrying a room ran to 22 squares,
     and 22 squares is 22 scans. At version 40 the same code is a handful.
     Dickson's ruling: "the QR build for the app should be version 40 and not
     22 anymore" — and, on being asked whether one square should therefore be
     the ceiling: "a plain back-up can be more than one — the QR code is just a
     channel to move data. We can't for only one QR code — the user is already
     aware of how many QR code the transfer will take."

     So the square count is whatever the data needs, at version 40 apiece, with
     the count stated. 2420 alphanumeric characters fit a version-40 square at
     error correction Q (measured against the shipped qrcode.js, not read off a
     table); the header "DN2*TAG*12*12*" costs seventeen of them, and the
     budget is set at 2400 to leave room for a three-figure count.

     Decision 103 is untouched: above three squares the app states the scan
     count and offers the file as the easier road. It does not refuse.

     Not changed, and deliberately: the squares are stepped through BY HAND.
     Dickson considered advancing them automatically and rejected it himself —
     "the phone may not capture it on time before it changes." */
  var QR_PAYLOAD = 2400;

  /* v1.1.4, Decision 155 — F34. Version 40 read on the phone, but only just:
     4x zoom and ten to fifteen seconds, and two of the three squares refused
     until they were tried twice. The one that read first time was the short
     remainder, drawn at a far lower version. So version 40 is at the EDGE, not
     comfortably inside it — which is what v1.1.0's controlled test measured
     when it put the threshold at version 26.

     The answer is not to overturn Decision 142 and make everyone scan more
     squares. It is to let a reader fighting his camera choose. Three budgets,
     each measured against the shipped qrcode.js rather than read off a table,
     each leaving nineteen characters for the worst-case header
     "DN2*TAGTAG*123*123*":

       fewest    2400 of 2420  →  version 40, 177 modules  (today's behaviour)
       balanced  1410 of 1429  →  version 30, 137 modules
       easiest   1075 of 1094  →  version 26, 121 modules

     Nobody is made to scan more squares than he needs, and a man in trouble
     has a way out. Decision 103's warning above three squares simply fires. */
  var QR_MODES = { fewest: 2400, balanced: 1410, easiest: 1075 };
  function qrBudget(mode) {
    var n = QR_MODES[String(mode || 'fewest')];
    return n || QR_PAYLOAD;
  }

  /* The square carries the code's BYTES, not its text.
     A first cut base32-encoded the base64 string itself, which is encoding an
     encoding: base64 text is 8 bits a character, so re-encoding it at 5 bits a
     character costs 60% instead of 20% and pushed an ordinary code to two
     squares. Decoding the base64 back to bytes first restores the arithmetic
     the design was built on — base32 is 6/5 of base64, and a real code is one
     square. Caught by a test, not by reading. */
  function _binToBytes(bin) {
    var u = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i) & 255;
    return u;
  }
  function _bytesToBin(u) {
    var out = '';
    for (var i = 0; i < u.length; i++) out += String.fromCharCode(u[i]);
    return out;
  }
  function _u32(n) {
    return String.fromCharCode((n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255);
  }
  function _readU32(s, at) {
    return ((s.charCodeAt(at) << 24) | (s.charCodeAt(at + 1) << 16) |
            (s.charCodeAt(at + 2) << 8) | s.charCodeAt(at + 3)) >>> 0;
  }
  function codeToBinary(code) {
    var parts = splitCode(code);
    var m = /^BB(\d+)\./.exec(parts.body);
    var ver = m ? parseInt(m[1], 10) : 1;
    var b64 = m ? parts.body.slice(m[0].length) : parts.body;
    var body;
    try {
      body = _atob(b64);
    } catch (e) {
      // Not base64 after all. Carry the code as plain text rather than
      // refusing to draw a square at all — a square that works is worth more
      // than a rule about how it was packed.
      var raw = String(code), t = '';
      for (var z = 0; z < raw.length; z++) t += String.fromCharCode(raw.charCodeAt(z) & 255);
      return String.fromCharCode(2, 0) + _u32(t.length) + t + String.fromCharCode(0);
    }
    var out = String.fromCharCode(1, ver) + _u32(body.length) + body;
    var r2 = (parts.room && String(parts.room).indexOf('R2.') === 0) ? _r2ToBinary(parts.room) : null;
    if (r2 !== null) {
      out += r2;
    } else if (parts.room) {
      var seg = String(parts.room).split('.');       // R1.salt.iv.data
      out += String.fromCharCode(1);
      for (var k = 1; k < 4; k++) {
        var raw = _atob(seg[k] || '');
        out += _u32(raw.length) + raw;
      }
    } else {
      out += String.fromCharCode(0);
    }
    return out;
  }
  /* v1.1.6 — found while measuring F6. A locked room (R2) was put into the
     square as if it were an R1 room: split at its dots, which R2 does not
     have, so it went in as base64 text inside JSON — about 40% bigger than it
     needs to be — and came back out of the squares labelled R1, which no word
     can open. A room carried by squares from v1.1.5 could not be opened on
     the other phone. Now R2 has its own mark (2): its few plain fields as
     text, and every locked part as raw bytes, the way R1's always were.
     Mark 3 carries an R2 of some unexpected shape as plain text, whole. */
  var R2_PARTS = [['w', 's'], ['w', 'i'], ['w', 'd'], ['s', 's'], ['s', 'i'], ['s', 'd']];
  function _r2ToBinary(blob) {
    var o;
    try { o = JSON.parse(_atob(String(blob).slice(3))); } catch (e) { o = null; }
    var asText = String.fromCharCode(3) + _u32(String(blob).length) + String(blob);
    if (!o || !o.k || !o.k.w || !o.k.s || typeof o.V !== 'string') return asText;
    var head = { id: o.id || '', rev: o.rev || 0, at: o.at || 0, v: o.k.v, m: o.k.m, L: o.L ? 1 : 0 };
    var extra = false;
    for (var kk in o.k) if (['v', 'm', 'w', 's'].indexOf(kk) < 0) extra = true;
    if (extra) return asText;
    try {
      var out = String.fromCharCode(2), hj = JSON.stringify(head);
      out += _u32(hj.length) + hj;
      var parts = [];
      R2_PARTS.forEach(function (p) { parts.push(o.k[p[0]][p[1]]); });
      var sv = function (str) { var q = String(str).split('.'); if (q.length !== 2) throw new Error('shape'); parts.push(q[0]); parts.push(q[1]); };
      if (o.L) sv(o.L);
      sv(o.V);
      for (var i = 0; i < parts.length; i++) {
        var raw = _atob(parts[i] || '');
        if (_btoa(raw) !== parts[i]) return asText;     // only exact round trips go as bytes
        out += _u32(raw.length) + raw;
      }
      return out;
    } catch (e) { return asText; }
  }
  function _r2FromBinary(bin, at) {
    try {
      if (bin.charCodeAt(at) === 3) {
        var n3 = _readU32(bin, at + 1);
        return bin.slice(at + 5, at + 5 + n3);
      }
      at++;
      var hl = _readU32(bin, at); at += 4;
      var head = JSON.parse(bin.slice(at, at + hl)); at += hl;
      var count = R2_PARTS.length + (head.L ? 4 : 2), parts = [];
      for (var i = 0; i < count; i++) {
        var n = _readU32(bin, at); at += 4;
        parts.push(_btoa(bin.slice(at, at + n))); at += n;
      }
      var k = { v: head.v, m: head.m, w: { s: parts[0], i: parts[1], d: parts[2] }, s: { s: parts[3], i: parts[4], d: parts[5] } };
      var j = 6, L = null;
      if (head.L) { L = parts[j] + '.' + parts[j + 1]; j += 2; }
      var V = parts[j] + '.' + parts[j + 1];
      return 'R2.' + _btoa(JSON.stringify({ id: head.id, rev: head.rev, at: head.at, k: k, L: L, V: V }));
    } catch (e) { return null; }
  }
  function binaryToCode(bin) {
    if (!bin) return null;
    if (bin.charCodeAt(0) === 2) {                  // carried as plain text
      var n0 = _readU32(bin, 2);
      return bin.slice(6, 6 + n0);
    }
    if (bin.charCodeAt(0) !== 1) return null;
    var ver = bin.charCodeAt(1);
    var len = _readU32(bin, 2), at = 6;
    var body = bin.slice(at, at + len); at += len;
    var code = 'BB' + ver + '.' + _btoa(body);
    if (bin.charCodeAt(at) === 2 || bin.charCodeAt(at) === 3) {
      var r2 = _r2FromBinary(bin, at);
      if (r2) code += '~' + r2;
      return code;
    }
    if (bin.charCodeAt(at) === 1) {
      at++;
      var seg = ['R1'];
      for (var k = 0; k < 3; k++) {
        var n = _readU32(bin, at); at += 4;
        seg.push(_btoa(bin.slice(at, at + n))); at += n;
      }
      code += '~' + seg.join('.');
    }
    return code;
  }

  function qrChunks(code, mode) {
    var body = b32Encode(codeToBinary(code));
    // A short check value over the whole code, so a square from one code can
    // never be mistaken for a square from another.
    var sum = 0, i;
    for (i = 0; i < body.length; i++) sum = (sum * 31 + body.charCodeAt(i)) >>> 0;
    var tag = sum.toString(36).toUpperCase().slice(0, 6);
    var budget = qrBudget(mode);
    var total = Math.max(1, Math.ceil(body.length / budget));
    /* v1.1.4, Decision 154 — a square stays only as dense as its content needs.
       The old cut filled each square to the budget and left whatever remained
       in the last one, so a three-square code was two squares at version 40 and
       one small one. Spreading the body evenly across the same number of squares
       costs nothing — the count is identical — and every square comes out at the
       lower version the short remainder already enjoyed. F34's own evidence is
       that the short square was the one that read first time.

       A code that fits one square is untouched by this and always was: it is
       drawn at whatever version its own length needs, never padded out. */
    var each = Math.ceil(body.length / total);
    var out = [];
    for (i = 0; i < total; i++) {
      out.push('DN2*' + tag + '*' + (i + 1) + '*' + total + '*' +
               body.slice(i * each, (i + 1) * each));
    }
    return { tag: tag, total: total, squares: out, mode: String(mode || 'fewest') };
  }
  function qrParse(text) {
    var m = /^DN2\*([A-Z0-9]+)\*(\d+)\*(\d+)\*([\s\S]*)$/.exec(String(text).trim());
    if (!m) return null;
    return { tag: m[1], index: parseInt(m[2], 10), total: parseInt(m[3], 10), body: m[4] };
  }
  // Any order, nothing written until every square is in. A half-restored
  // reading history is worse than none — Decision 85's own reasoning.
  function qrCollect(bag, part) {
    if (!part) return bag;
    if (!bag || bag.tag !== part.tag || bag.total !== part.total) {
      bag = { tag: part.tag, total: part.total, parts: {} };
    }
    bag.parts[part.index] = part.body;
    return bag;
  }
  function qrMissing(bag) {
    var out = [];
    if (!bag) return out;
    for (var i = 1; i <= bag.total; i++) if (bag.parts[i] === undefined) out.push(i);
    return out;
  }
  function qrAssemble(bag) {
    if (!bag || qrMissing(bag).length) return null;
    var body = '';
    for (var i = 1; i <= bag.total; i++) body += bag.parts[i];
    try { return binaryToCode(b32Decode(body)); } catch (e) { return null; }
  }

  // ---------- The Secret Place (v0.4) ----------
  // Three locks in sequence, each invisible until the one before it is passed:
  // the place (a verse), the knock (a count AND a rhythm, made on the prayer
  // timer's pause), and the word (a PIN, on a panel that does not exist until
  // the first two are right).
  //
  // The clock pauses every time, on every verse, including the door verse. The
  // count runs silently underneath and nothing marks a tap. A door that
  // behaved differently would announce itself with one tap.

  // A rhythm cannot be stumbled through: a guesser tapping steadily sails
  // through any bare count, because he never waits where the waiting belongs.
  /* ============ v1.1.1 — THE KNOCK IS A NUMBER (Decisions 114, 116, 117) ======
     WHY THIS REPLACES THE FELT RHYTHM OF v0.4 §2.3.
     Dickson was locked out of a room he had made minutes earlier, using the
     option the design offered as the forgiving one. Three faults were stacked
     in one door and the redesign removes all three:

       1. THE BANDS. "By feel" never compared seconds — gapClass() sorted every
          gap into quick (<3s), hold (3–8s) or wait (>8s) and matched band for
          band. His 3.3s sat three tenths of a second inside "hold"; tapped
          again at 2.9 it fell into "quick" and the door stayed shut. Generous
          in the middle of a band, merciless at its edges, and the pad showed
          him the number without ever showing him the band.
       2. THE MEASUREMENT. Gaps were pause-to-pause wall clock, so a gap was
          hesitation-before-resume PLUS running time, delivered as one number
          with no way to see how it split. Fixed at the caller: a gap is now
          RUNNING time only, resume to pause, in both places (finding F9).
       3. THE INSTRUMENT. The number appeared only after the tap, so a man
          could not aim. Fixed at the caller with a live counter.

     WHAT A KNOCK IS NOW: whole seconds, 3 to 6 of them, each 1 to 9 — "4567"
     means let the clock run 4, pause; run 5, pause; run 6, pause; run 7, pause.
     One rule the whole way along, with no hidden cliff a third of a second wide.

     AND IT ENDS ON A RESUME, not a pause. After the last pause the man resumes
     and simply prays; five unbroken seconds of running clock open the word
     panel. A stranger working through rhythms is pausing constantly — leaving
     the clock to run five seconds is the one thing he never does, so he passes
     straight through the moment he was right and never learns he was. The owner
     does it without thinking, because he has finished knocking. */
  var KNOCK_MIN = 3, KNOCK_MAX = 6;      // gaps: fewer stumbles in, more is forgotten
  var KNOCK_LOW = 1, KNOCK_HIGH = 9;     // seconds per gap — so a knock is a number
  var KNOCK_TOLS = [1, 2, 3];            // not 4: see knockCheck's 'spread' below
  var KNOCK_SETTLE = 5;                  // unbroken running seconds that open the panel

  function knockGapsOf(knock) { return (knock && knock.gaps) || []; }
  function knockTol(knock) {
    var t = knock && knock.tol;
    return (t === 1 || t === 2 || t === 3) ? t : 1;
  }
  function knockSpread(gaps) {
    if (!gaps.length) return 0;
    var lo = gaps[0], hi = gaps[0];
    for (var i = 1; i < gaps.length; i++) { if (gaps[i] < lo) lo = gaps[i]; if (gaps[i] > hi) hi = gaps[i]; }
    return hi - lo;
  }
  /* THE SPREAD RULE, AND IT IS ARITHMETIC RATHER THAN JUDGEMENT.
     A guesser tapping at one constant interval t passes when every target sits
     within tolerance of t, which is possible exactly when
         max(gap) - min(gap) <= 2 x tolerance.
     4-5-6-7 at +/-1 is safe: no steady interval fits. The same knock at +/-2 is
     open to any man tapping steadily every five seconds — he is within 2 of 4,
     of 5, of 6 and of 7, and walks in knowing nothing. 2-6-3-9 at +/-2 is safe,
     because its spread is 7.
     This is v0.4 §2.3's own central fear — "a guesser tapping steadily sails
     straight through" — stated as a number instead of a feeling. It is why the
     tolerance list stops at 3: inside a 1–9 range a +/-4 tolerance needs a
     spread above 8 to stay safe, which forces every knock to the extremes. A
     tolerance that can only be used one way is not a choice.
     The app WARNS and does not refuse. It already told the truth about the
     all-quick-taps knock rather than forbidding it; this is the same rule
     generalised, and the app has never decided for a man what he can be
     trusted with. */
  function knockCheck(knock) {
    var g = knockGapsOf(knock), tol = knockTol(knock), out = [], i;
    if (!g.length) return ['none'];
    for (i = 0; i < g.length; i++) {
      if (!(g[i] >= KNOCK_LOW && g[i] <= KNOCK_HIGH && g[i] === Math.round(g[i]))) { out.push('digits'); break; }
    }
    if (g.length < KNOCK_MIN) out.push('short');
    if (g.length > KNOCK_MAX) out.push('long');
    if (knockSpread(g) <= 2 * tol) out.push('spread');
    return out;
  }
  // Kept under its old name so callers read the same. 'weak' now means the
  // spread rule is broken rather than that every tap was a quick one.
  function knockStrength(knock) {
    var c = knockCheck(knock);
    if (c.indexOf('none') >= 0) return 'none';
    return c.length ? 'weak' : 'ok';
  }
  // How long the whole thing takes on a running clock, settle included. The
  // knock is made by pausing a RUNNING prayer, so all of it has to fit inside
  // the prayer — 4567 needs 27 seconds. A door that makes a man stretch the
  // timer before he can reach it is friction at best; the room states this at
  // the making rather than letting him find out at the door.
  function knockSeconds(knock) {
    var g = knockGapsOf(knock), t = 0;
    for (var i = 0; i < g.length; i++) t += g[i];
    return t + KNOCK_SETTLE;
  }
  function knockMatches(knock, gaps) {
    if (!knock) return false;
    var want = knockGapsOf(knock), tol = knockTol(knock);
    if (!gaps || gaps.length !== want.length) return false;
    for (var i = 0; i < want.length; i++) {
      if (Math.abs(gaps[i] - want[i]) > tol) return false;
    }
    return true;
  }
  /* Decision 119a — a wrong word costs a wait that grows.
     The word can be one tapped out of the door verse, and by the time the panel
     is open that verse is on the screen: about twenty-five candidates, in plain
     sight. Hiding which shape the owner used does not stop a guesser trying
     them — they are cheap and obvious — it only stops him concluding anything
     when they fail. The wait is what does the work, and it turns twenty-five
     guesses from a minute of tapping into hours of holding a phone.
     This app has always been willing to make a man wait: the Gate's five
     seconds in Order My Steps, three months in the seal, five seconds of
     stillness at the door. */
  var TRY_WAITS = [0, 0, 5, 15, 60, 300];
  function tryWaitMs(wrongCount) {
    var n = wrongCount | 0;
    if (n <= 0) return 0;
    var s = n < TRY_WAITS.length ? TRY_WAITS[n] : TRY_WAITS[TRY_WAITS.length - 1];
    return s * 1000;
  }
  function roomExists(state) { return !!(state.room && (state.room.door || state.room.sealed)); }
  // Locks one and two, on the device. They never touch the PIN, and they say
  // nothing either way — a wrong knock does nothing at all.
  function roomKnockOk(state, ref, gaps) {
    var r = state.room;
    if (!r || !r.door || !ref) return false;
    if (r.door[0] !== ref[0] || r.door[1] !== ref[1] || r.door[2] !== ref[2]) return false;
    return knockMatches(r.knock, gaps);
  }
  /* v1.1.1 — `hint` is the owner's own cue for his word (Decision 118a), shown
     only after two wrong words, on a panel nobody reaches without passing the
     verse and the knock first. It is not recovery and does not breach §7:
     nothing is unlocked by it and nothing stored in it opens the room.
     `wordShape` records where he took his word from — the door verse, any
     verse, or his own head. It steers the making and nothing else: the panel
     at the door looks identical whichever it is, because a panel that asked
     differently would announce which of the three a stranger was facing. */
  function newRoom(door, knock, now) {
    return {
      door: door.slice(), knock: knock, made: todayStr(now),
      entries: [], cats: [], seq: 0,
      /* v1.1.5, Decision 222 — badges default to the ⋮ menu, so nobody has to
         make a room to see them. The three-way choice inside the room is
         unchanged; badgeChosen records that a man chose, from now on. */
      badgeChoice: 'menu', badgeChosen: false,
      reminder: null,
      // v1.1.2, Decision 128 (the vault) — whether the word panel offers the
      // door verse's words as chips at all. On by default, matching every
      // room made before this existed. Independent of wordShape: a bare box
      // never proves the word was typed, because it might belong to any of
      // the three shapes with chips simply turned off.
      wordShape: 'typed', hint: '', showWords: true,
      pinCheck: null, sealed: null
    };
  }
  function roomAddEntry(room, text, now, dev) {
    room.seq = (room.seq || 0) + 1;
    var e = {
      /* v1.1.5 — with sync, two devices can each write a letter while apart.
         The device's own short mark keeps their ids from ever colliding; a
         letter written before this keeps the id it has. `at` is when the
         letter last changed, so the later of two edits stands. */
      id: 'e' + room.seq + (dev ? '.' + dev : ''), at: now ? new Date(now).getTime() : Date.now(),
      date: todayStr(now), title: '',
      body: String(text == null ? '' : text),
      letter: false, struggle: false, testimony: false, other: false,
      cats: [], open: false, endNote: '', endAt: null, endIsTestimony: false,
      // v1.1.4, Decisions 166–173 — a letter's own seal, with its own clock.
      // A letter written on an older build has neither field; both read back
      // as unsealed, which is what it was.
      sealed: false, sealedAt: null
    };
    room.entries.push(e);
    return e;
  }
  function roomEntry(room, id) {
    for (var i = 0; i < (room.entries || []).length; i++) if (room.entries[i].id === id) return room.entries[i];
    return null;
  }
  // Nothing inside counts toward anything — no streak, no badge, no tally, and
  // no category counts. Categories are for finding, never for tallying.
  function roomCats(room) {
    var names = {}, out = [];
    (room.cats || []).forEach(function (c) { names[c.name] = c; });
    (room.entries || []).forEach(function (e) {
      (e.cats || []).forEach(function (n) { if (!names[n]) { names[n] = { name: n, sealed: false, sealedAt: null }; } });
    });
    for (var k in names) out.push(names[k]);
    out.sort(function (a, b) { return a.name < b.name ? -1 : 1; });
    return out;
  }
  function roomSealCat(room, name, sealed, now) {
    var list = room.cats || (room.cats = []), found = null;
    for (var i = 0; i < list.length; i++) if (list[i].name === name) found = list[i];
    if (!found) { found = { name: name, sealed: false, sealedAt: null }; list.push(found); }
    found.sealed = !!sealed;
    /* v1.1.2, finding F16 — CORRECTED. The design (§23) and this function's own
       neighbour promised the exact moment, to the second; this stored only the
       day, so the seal lifted up to a day early (about two hours short, in
       Dickson's own case). Fixed the same way v1.1.0 fixed the identical slip
       in Gems: the moment, not the day. */
    found.sealedAt = sealed ? (now ? new Date(now).getTime() : Date.now()) : null;
    return found;
  }
  // Three months in the seal first. A man in the state that makes him want to
  // burn his own words is exactly the man who should not be able to. The room
  // states the exact moment, to the second — a man can argue with a fuzzy
  // delay; there is nothing to argue with in a timestamp.
  function catDeletableAt(cat) {
    if (!cat || !cat.sealed || !cat.sealedAt) return null;
    // A category sealed under v1.1.1 stored a day string ("YYYY-MM-DD"); one
    // sealed from v1.1.2 on stores a timestamp. Both are read back correctly.
    var base = (typeof cat.sealedAt === 'number') ? new Date(cat.sealedAt) : new Date(cat.sealedAt + 'T00:00:00');
    var d = new Date(base.getTime());
    d.setMonth(d.getMonth() + 3);
    return d;
  }
  function catCanDelete(cat, now) {
    var when = catDeletableAt(cat);
    if (!when) return false;
    return (now ? new Date(now) : new Date()).getTime() >= when.getTime();
  }

  /* ---------- v1.1.4: sealing ONE letter (Decisions 166–173) ----------
     Decision 138 gave the room sealing at the level of a category a man named
     himself, and that shipped. Sealing a single letter had never been designed,
     and Decision 148 made its absence the reason there is a v1.1.4 at all.

     A letter's seal is the same shape as a category's — a flag and the moment,
     to the second — and it runs its own three-month clock. Decision 169: each
     seal stands on its own. Unsealing a category returns only the letters the
     owner never sealed himself; one he sealed by hand stays sealed, with its
     clock untouched. Nothing a man chose is undone by something else he chose,
     and a category unsealed after a month must not hand back a letter whose
     cooling had two months to run. */
  function roomSealEntry(room, id, sealed, now) {
    var e = roomEntry(room, id);
    if (!e) return null;
    e.sealed = !!sealed;
    e.sealedAt = sealed ? (now ? new Date(now).getTime() : Date.now()) : null;
    return e;
  }
  // The same clock as a category's, read off whichever object carries the seal,
  // so the two can never drift apart. §11 and F16's fix: the moment, not the day.
  function entryDeletableAt(e) { return catDeletableAt(e); }
  function entryCanDelete(e, now) { return catCanDelete(e, now); }
  function roomSealedEntries(room) {
    return ((room && room.entries) || []).filter(function (e) { return !!e.sealed; });
  }
  // Deleting one letter, after its three months. Decision 173 asks for the word
  // from inside the opened letter; this only does the removing.
  function roomDeleteEntry(room, id) {
    var before = ((room && room.entries) || []).length;
    room.entries = ((room && room.entries) || []).filter(function (e) { return e.id !== id; });
    return room.entries.length < before;
  }

  /* ---------- v1.1.4: renaming a category (Decisions 174–177) ----------
     Raised in v1.1.2, carried undesigned, ruled in by Decision 160.

     174 — it is the same folder with a new name on it. Every letter follows;
           nothing moves and nothing is left behind.
     176 — the old name vanishes. Not kept on the category, not kept in a
           history. A man may rename a category precisely to stop reading a
           word, and keeping that word in small grey text underneath would
           defeat the whole act.
     177 — a name already taken is refused plainly. Capitals do not make a
           different name (the same reasoning normPin already applies to the
           word), and a SEALED category counts — the room says the name is
           taken without naming, opening or revealing anything in the seal.

     A merge was offered and refused: moving every letter out of one category
     into another is a different feature, and a destructive one. */
  function catKey(name) { return String(name == null ? '' : name).replace(/\s+/g, ' ').trim().toLowerCase(); }
  function roomRenameCat(room, oldName, newName) {
    var from = String(oldName == null ? '' : oldName);
    var to = String(newName == null ? '' : newName).replace(/\s+/g, ' ').trim();
    if (!to) return { ok: false, why: 'empty' };
    /* Decision 175 — a sealed category is unsealed before it can be renamed.
       The screen does not offer Rename on one, and this refuses it as well, so
       that if some future screen ever reaches for it the seal still holds. The
       same two-guard shape as Decision 161. */
    var cats = roomCats(room), fromCat = null;
    cats.forEach(function (c) { if (c.name === from) fromCat = c; });
    if (fromCat && fromCat.sealed) return { ok: false, why: 'sealed' };
    if (catKey(to) === catKey(from)) {
      // The same name in different capitals is not a collision with itself —
      // it is a man tidying his own capitals, and it is allowed through.
      if (to === from) return { ok: false, why: 'same' };
    } else {
      var taken = null;
      roomCats(room).forEach(function (c) { if (catKey(c.name) === catKey(to)) taken = c.name; });
      if (taken !== null) return { ok: false, why: 'taken', taken: taken };
    }
    ((room && room.entries) || []).forEach(function (e) {
      e.cats = (e.cats || []).map(function (n) { return n === from ? to : n; });
    });
    var list = room.cats || (room.cats = []), seen = null;
    for (var i = 0; i < list.length; i++) if (list[i].name === from) { list[i].name = to; seen = list[i]; }
    return { ok: true, cat: seen, name: to };
  }

  /* ---------- v1.1.4, Decision 159 — F40's one call, at one place ----------
     unsealRoom hands back a room with pinCheck null, and nothing ever wrote a
     new one. So a restored room opened once could never be opened again: the
     door had nothing left to test a word against, and the panel closed in
     silence. The worst of the twelve findings, because it fell on the reader
     who did the careful thing.

     At the moment a restore succeeds the app is holding the correct word — it
     has just decrypted the room with it. This seals a fresh check-scrap from
     that same word, so nothing is asked of the reader. A scrap is a sealed
     EMPTY room: it proves the word and carries nothing. */
  function sealCheck(room, pin) {
    return sealRoom({
      door: room.door, knock: room.knock, made: room.made,
      entries: [], cats: [], seq: 0
    }, pin);
  }
  // Every three days, fixed. Not a notification to be tuned so it does not
  // become noise — a rhythm that makes the memory permanent. The phones that
  // let you choose are the ones where you forget.
  function reminderDue(state, now) {
    var r = state.room;
    if (!r || !r.reminder || !r.reminder.on) return false;
    var last = r.reminder.lastShown;
    if (!last) return true;
    return dayBefore(todayStr(now), 3) >= last;
  }
  function reminderShown(state, now) {
    if (state.room && state.room.reminder) state.room.reminder.lastShown = todayStr(now);
  }

  // ---------- Sealing the room for the code (v0.4 §9) ----------
  // The room travels with the backup code, sealed with the PIN. The code can
  // reveal that something is sealed; it cannot reveal the door, the knock, the
  // rhythm, the PIN, or one word of what is inside.
  //
  // So the DOOR AND KNOCK GO INSIDE THE SEAL TOO, not only the writing. That
  // has one consequence, recorded rather than hidden: a restored code cannot
  // work locks one and two until it has been opened once with the PIN, because
  // the device genuinely does not know where the door is. Settings already
  // offers the room in plain sight, and that is where the one deliberate act
  // happens. Afterwards the three locks work silently, exactly as designed.
  function _crypto() {
    var c = (typeof self !== 'undefined' && self.crypto) || (typeof global !== 'undefined' && global.crypto) || null;
    return (c && c.subtle) ? c : null;
  }
  function _bytesToB64(u8) {
    var bin = '';
    for (var i = 0; i < u8.length; i++) bin += String.fromCharCode(u8[i]);
    return _btoa(bin);
  }
  function _b64ToBytes(s) {
    var bin = _atob(s), u8 = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    return u8;
  }
  /* v1.1.3 — F18/F25. The word is no longer case-sensitive, and stray spaces
     at either end no longer count.

     This was found the hard way. A word tapped from the door verse's chips
     goes into a MASKED box: the owner never reads it, he only points at it.
     While the door verse stands the same chip is there to tap again, so the
     room opens. Move the door and the chip is gone — and the only way left is
     to type, exactly, a word he never actually saw. Under §7 there is no
     recovery, so a capital letter was enough to cost a man his letters.

     Nothing is weakened that matters. The lock's strength is the word nobody
     else knows plus a knock nobody else can find plus the growing wait; a
     stranger who has the word is not stopped by its capitals. What case
     sensitivity was actually protecting was a trap for the owner. */
  function normPin(pin) {
    return String(pin == null ? '' : pin).replace(/\s+/g, ' ').trim().toLowerCase();
  }
  function _pinKey(c, pin, salt) {
    var enc = new TextEncoder();
    return c.subtle.importKey('raw', enc.encode(String(pin)), 'PBKDF2', false, ['deriveKey'])
      .then(function (base) {
        // A four-figure PIN is a small space. The work factor is what makes
        // guessing it expensive, so it is set high on purpose.
        return c.subtle.deriveKey(
          { name: 'PBKDF2', salt: salt, iterations: 310000, hash: 'SHA-256' },
          base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
      });
  }
  function sealRoom(room, pin) {
    var c = _crypto();
    if (!c) return Promise.reject(new Error('no-crypto'));
    var salt = c.getRandomValues(new Uint8Array(16));
    var iv = c.getRandomValues(new Uint8Array(12));
    var payload = JSON.stringify({
      door: room.door, knock: room.knock, made: room.made,
      entries: room.entries || [], cats: room.cats || [], seq: room.seq || 0,
      badgeChoice: room.badgeChoice || 'room', reminder: room.reminder || null,
      // v1.1.2 — found while building the room's inside-editing: these three
      // were never carried by the sealed payload, so a room restored from a
      // backup code silently lost its word shape, its hint, and (once it
      // existed) whether the word panel showed chips. Added rather than left
      // freshly broken now that showWords exists too.
      wordShape: room.wordShape || 'typed', hint: room.hint || '',
      showWords: room.showWords !== false
    });
    return _pinKey(c, normPin(pin), salt).then(function (key) {
      return c.subtle.encrypt({ name: 'AES-GCM', iv: iv }, key, new TextEncoder().encode(payload));
    }).then(function (buf) {
      return 'R1.' + _bytesToB64(salt) + '.' + _bytesToB64(iv) + '.' + _bytesToB64(new Uint8Array(buf));
    });
  }
  function unsealRoom(blob, pin) {
    var c = _crypto();
    if (!c) return Promise.reject(new Error('no-crypto'));
    var p = String(blob || '').split('.');
    if (p.length !== 4 || p[0] !== 'R1') return Promise.reject(new Error('bad-blob'));
    var salt = _b64ToBytes(p[1]), iv = _b64ToBytes(p[2]), data = _b64ToBytes(p[3]);
    /* v1.1.3 — the tidied word is tried first, then the word exactly as typed.
       The second attempt is for anything sealed before F18's fix, so a room
       made on an older build still opens on this one. Nothing is announced
       either way: to the owner it is simply his word, and to anyone else it is
       still two failures, not one clue. */
    function attempt(p2) {
      return _pinKey(c, p2, salt).then(function (key) {
        return c.subtle.decrypt({ name: 'AES-GCM', iv: iv }, key, data);
      });
    }
    var tidy = normPin(pin), raw = String(pin == null ? '' : pin);
    return attempt(tidy).catch(function (err) {
      return (raw === tidy) ? Promise.reject(err) : attempt(raw);
    }).then(function (buf) {
      var obj = JSON.parse(new TextDecoder().decode(buf));
      return {
        door: obj.door, knock: obj.knock, made: obj.made,
        entries: obj.entries || [], cats: obj.cats || [], seq: obj.seq || 0,
        badgeChoice: obj.badgeChoice || 'room', reminder: obj.reminder || null,
        // v1.1.2 — restored alongside everything else now that sealRoom
        // carries them. A blob sealed before this existed has none of the
        // three, so they fall back the same way a brand-new room does.
        wordShape: obj.wordShape || 'typed', hint: obj.hint || '',
        showWords: (obj.showWords === undefined) ? true : !!obj.showWords,
        pinCheck: null, sealed: null
      };
    });
  }
  // A code carries its sealed room after a ~. Decision 82: the code is exactly
  // the code — no padding, no ceiling. If it has a sealed room so be it; if it
  // does not, so be it.
  function splitCode(code) {
    var s = String(code || '').trim().replace(/\s+/g, '');
    var i = s.indexOf('~');
    return i < 0 ? { body: s, room: null } : { body: s.slice(0, i), room: s.slice(i + 1) };
  }

  // ---------- Reading aloud (v18) ----------
  // A verse heard is a verse read. The counting is the app's ordinary counting;
  // this only remembers where a reading had reached, so a chapter stop can be
  // resumed without hunting.
  function audioMark(state, ref) {
    state.audioRun = ref ? { ref: ref.slice(), at: Date.now() } : null;
  }

  /* ================= v1.1.5 — THE ROOM LOCKED ON THE DEVICE =================
     Decisions 234–237. Until now the word locked the room's DOOR, and the
     letters sat behind it as ordinary readable text in this device's storage.
     Only the travelling backup code was sealed. His ruling, 25 September:
     "People will be writing secret things to God and some will be very
     scandalous. The safety is a must."

     THE SHAPE, AND WHY IT IS THIS SHAPE.
     The letters are sealed with a random key of their own (the "letter key").
     That key is itself sealed twice: once with the room's word, and once with
     the spare key — eight plain words shown once, at the making, and never kept
     by the app (Decision 235). Either opens the room. Changing the word reseals
     only the small letter key, never the letters; the spare key keeps working
     across a change of word, which is the whole point of a spare.

     WHAT STAYS READABLE ON THE DEVICE. The door verse, the knock and the
     room's own settings stay as they were, because the knock must be checked
     silently BEFORE any word is asked for — a door that asked first would tell
     a stranger what he had reached. The letters, the categories and their
     seals are what is locked. In a backup code and in sync, the door and the
     knock are locked too, exactly as v0.4 §9 always required.

     Word handling (Decision 236): capitals do not count by default — the same
     rule the room has used since v1.1.3 — and a switch in the room's settings
     makes them count. Stray spaces at either end never count. */

  var VAULT_ITER = 310000;
  var SPARE_WORDS = ('ark ash axe bag barn bead beam bean bear bed bee bell belt bench berry bird ' +
    'blade bloom boat bone book bow bowl box branch bread brick bridge brook broom bud bush cake ' +
    'calf camel candle cart cave cedar chain chair chalk cheese chest cliff cloak clock cloud coal ' +
    'coat coin colt cord corn couch cow crab crown cup dawn deer desk dew dish dog door dove drum ' +
    'duck dust eagle ear earth egg elm ember eye falcon farm feast feather fence fern field fig fire ' +
    'fish flag flame flask flax flint flock flour flute foal fog forest fork fox frog fruit garden ' +
    'gate gem glass glove goat gold gourd grape grass grove gull hall hammer harp hat hawk hay hen ' +
    'hill hive honey hook horn horse house ink iron ivy jar jewel kettle key king kite knot ladder ' +
    'lake lamb lamp lark leaf lemon lily lion loaf lock loom maple map mast meadow melon mill mint ' +
    'moon moss mule nail nest net oak oar oat olive onion orchard otter owl ox palm path pear pearl ' +
    'pebble pen pepper pine pipe plow plum pond pot quail quill rain ram raven reed ring river road ' +
    'robe rock roof root rope rose sail salt sand scroll sea seed sheep shell shield ship shoe silk ' +
    'silver sky sling snow sparrow spear spice spoon spring star staff stone stool straw stream sun ' +
    'swan sword table tent thorn thread tower tree trumpet valley vine wagon wall water well whale ' +
    'wheat wheel willow wind window wine wing wolf wood wool yarn yoke').split(' ');

  // The word, tidied the way the lock reads it. 'any' ignores capitals (the
  // default, and every room made before this switch existed); 'exact' keeps
  // them. Spaces at the ends never count, in either mode.
  function wordForLock(word, mode) {
    if (mode === 'exact') return String(word == null ? '' : word).replace(/\s+/g, ' ').trim();
    return normPin(word);
  }
  // The spare key is read forgivingly: capitals, dots, commas, dashes and
  // extra spaces between the words are all ignored, because it will be copied
  // by hand off a scrap of paper.
  function spareTidy(s) {
    return String(s == null ? '' : s).toLowerCase().replace(/[^a-z]+/g, ' ').trim();
  }
  function spareLooksLike(s) {
    var w = spareTidy(s).split(' ');
    if (w.length !== 8) return false;
    for (var i = 0; i < w.length; i++) if (SPARE_WORDS.indexOf(w[i]) < 0) return false;
    return true;
  }
  function spareMake() {
    var c = _crypto();
    if (!c) return null;
    var pick = c.getRandomValues(new Uint8Array(8)), out = [];
    for (var i = 0; i < 8; i++) out.push(SPARE_WORDS[pick[i] % SPARE_WORDS.length]);
    return out.join(' ');
  }
  function _kek(c, secret, salt) {
    return c.subtle.importKey('raw', new TextEncoder().encode(String(secret)), 'PBKDF2', false, ['deriveKey'])
      .then(function (base) {
        return c.subtle.deriveKey({ name: 'PBKDF2', salt: salt, iterations: VAULT_ITER, hash: 'SHA-256' },
          base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
      });
  }
  function _aes(c, raw) {
    return c.subtle.importKey('raw', raw, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);
  }
  // Seal the letter key under one secret. {s: salt, i: iv, d: sealed key}.
  function _wrapUnder(c, dek, secret) {
    var salt = c.getRandomValues(new Uint8Array(16)), iv = c.getRandomValues(new Uint8Array(12));
    return _kek(c, secret, salt).then(function (k) {
      return c.subtle.encrypt({ name: 'AES-GCM', iv: iv }, k, dek);
    }).then(function (buf) {
      return { s: _bytesToB64(salt), i: _bytesToB64(iv), d: _bytesToB64(new Uint8Array(buf)) };
    });
  }
  function _unwrapUnder(c, w, secret) {
    if (!w || !w.s) return Promise.reject(new Error('no-wrap'));
    return _kek(c, secret, _b64ToBytes(w.s)).then(function (k) {
      return c.subtle.decrypt({ name: 'AES-GCM', iv: _b64ToBytes(w.i) }, k, _b64ToBytes(w.d));
    }).then(function (buf) { return new Uint8Array(buf); });
  }
  function _sealWith(c, dek, obj) {
    var iv = c.getRandomValues(new Uint8Array(12));
    return _aes(c, dek).then(function (k) {
      return c.subtle.encrypt({ name: 'AES-GCM', iv: iv }, k, new TextEncoder().encode(JSON.stringify(obj)));
    }).then(function (buf) { return _bytesToB64(iv) + '.' + _bytesToB64(new Uint8Array(buf)); });
  }
  function _openWith(c, dek, str) {
    var p = String(str || '').split('.');
    if (p.length !== 2) return Promise.reject(new Error('bad-seal'));
    return _aes(c, dek).then(function (k) {
      return c.subtle.decrypt({ name: 'AES-GCM', iv: _b64ToBytes(p[0]) }, k, _b64ToBytes(p[1]));
    }).then(function (buf) { return JSON.parse(new TextDecoder().decode(buf)); });
  }

  // A new letter key, sealed under the word and under a fresh spare key.
  // Resolves {dek, keys, spare}. The spare is handed back ONCE, to be shown,
  // and is never written anywhere by the app.
  function vaultCreate(word, mode) {
    var c = _crypto();
    if (!c) return Promise.reject(new Error('no-crypto'));
    var dek = c.getRandomValues(new Uint8Array(32));
    var spare = spareMake();
    var m = (mode === 'exact') ? 'exact' : 'any';
    return Promise.all([_wrapUnder(c, dek, wordForLock(word, m)), _wrapUnder(c, dek, spareTidy(spare))])
      .then(function (w) { return { dek: dek, spare: spare, keys: { v: 2, m: m, w: w[0], s: w[1] } }; });
  }
  /* Opens the letter key with whatever was typed into the word box.
     The spare key is typed into the SAME box, deliberately: a separate "use
     your spare key" button at the door would tell a stranger which panel he
     had reached. Eight words from the spare list are tried as a spare first;
     anything else is tried as the word. Resolves {dek, via:'word'|'spare'}. */
  function vaultOpen(keys, typed) {
    var c = _crypto();
    if (!c) return Promise.reject(new Error('no-crypto'));
    if (!keys || !keys.w) return Promise.reject(new Error('no-keys'));
    var asWord = function () {
      return _unwrapUnder(c, keys.w, wordForLock(typed, keys.m)).then(function (dek) { return { dek: dek, via: 'word' }; });
    };
    var asSpare = function () {
      return _unwrapUnder(c, keys.s, spareTidy(typed)).then(function (dek) { return { dek: dek, via: 'spare' }; });
    };
    if (spareLooksLike(typed)) return asSpare().catch(asWord);
    return asWord();
  }
  // A new word (or the same word under the other capitals rule). The spare
  // key's half is untouched, so the spare written down at the making still
  // works afterwards.
  function vaultRewrap(keys, dek, word, mode) {
    var c = _crypto();
    if (!c) return Promise.reject(new Error('no-crypto'));
    var m = (mode === 'exact') ? 'exact' : 'any';
    return _wrapUnder(c, dek, wordForLock(word, m)).then(function (w) {
      return { v: 2, m: m, w: w, s: keys.s };
    });
  }
  function vaultSeal(dek, obj) {
    var c = _crypto();
    if (!c) return Promise.reject(new Error('no-crypto'));
    return _sealWith(c, dek, obj);
  }
  function vaultUnseal(dek, str) {
    var c = _crypto();
    if (!c) return Promise.reject(new Error('no-crypto'));
    return _openWith(c, dek, str);
  }
  // What is locked: the letters, the categories (their names are part of what
  // a man wrote) and the seals on both. Deleted letters leave a tombstone so a
  // second device cannot hand them back (sync, Decision 240).
  function roomContents(room) {
    return { entries: room.entries || [], cats: room.cats || [], seq: room.seq || 0, gone: room.gone || {} };
  }
  // What stays readable on this device, and is locked in a code or in sync.
  function roomLocks(room) {
    return {
      door: room.door, knock: room.knock, made: room.made,
      badgeChoice: room.badgeChoice || 'menu', badgeChosen: !!room.badgeChosen,
      reminder: room.reminder || null,
      wordShape: room.wordShape || 'typed', hint: room.hint || '',
      showWords: room.showWords !== false
    };
  }
  function roomIsLocked(room) { return !!(room && room.keys && room.vault); }

  /* A room as it travels — in a backup code after the ~, and in sync. R2 has
     the letter key sealed twice, and the locks and the letters sealed under
     it, with only what a merge needs left plain: the room's identity, how many
     times it has changed, and when. R1 (every code made before v1.1.5) still
     opens, with the word, exactly as it always did. */
  function roomBlob(room) {
    if (!roomIsLocked(room) || !room.lockVault) return null;
    return 'R2.' + _btoa(JSON.stringify({
      id: room.id || '', rev: room.rev || 0, at: room.at || 0,
      k: room.keys, L: room.lockVault, V: room.vault
    }));
  }
  function roomBlobRead(str) {
    var s = String(str || '');
    if (s.indexOf('R1.') === 0) return { kind: 'R1', blob: s };
    if (s.indexOf('R2.') === 0) {
      try {
        var o = JSON.parse(_atob(s.slice(3)));
        if (!o || !o.k || !o.V) return null;
        return { kind: 'R2', id: o.id || '', rev: o.rev || 0, at: o.at || 0, keys: o.k, lockVault: o.L || null, vault: o.V };
      } catch (e) { return null; }
    }
    return null;
  }
  /* Opens a travelling R2 room with the word or the spare key. Resolves
     {room, dek, via}: a room in the on-device shape, its letters in hand. */
  function roomFromBlob(info, typed) {
    return vaultOpen(info.keys, typed).then(function (got) {
      return Promise.all([
        info.lockVault ? vaultUnseal(got.dek, info.lockVault) : Promise.resolve({}),
        vaultUnseal(got.dek, info.vault)
      ]).then(function (both) {
        var L = both[0] || {}, V = both[1] || {};
        var room = {
          door: L.door || null, knock: L.knock || null, made: L.made || null,
          badgeChoice: L.badgeChoice || 'menu', badgeChosen: !!L.badgeChosen,
          reminder: L.reminder || null, wordShape: L.wordShape || 'typed',
          hint: L.hint || '', showWords: L.showWords !== false,
          id: info.id || '', rev: info.rev || 0, at: info.at || 0,
          keys: info.keys, lockVault: info.lockVault, vault: info.vault,
          entries: V.entries || [], cats: V.cats || [], seq: V.seq || 0, gone: V.gone || {},
          pinCheck: null, sealed: null
        };
        return { room: room, dek: got.dek, via: got.via };
      });
    });
  }
  /* Two copies of the same room, both opened (sync, Decision 238). Letters
     are matched by their id; where both copies hold the same letter, the one
     changed later stands. A letter deleted on either side stays deleted.
     Categories are matched by name and the later seal stands. */
  function roomMergeContents(a, b) {
    var out = { entries: [], cats: [], seq: Math.max(a.seq || 0, b.seq || 0), gone: {} };
    [a.gone || {}, b.gone || {}].forEach(function (g) {
      for (var id in g) out.gone[id] = Math.max(out.gone[id] || 0, g[id] || 0);
    });
    var byId = {}, order = [];
    (a.entries || []).concat(b.entries || []).forEach(function (e) {
      if (!e || !e.id) return;
      var had = byId[e.id];
      if (!had) { byId[e.id] = e; order.push(e.id); return; }
      if ((e.at || 0) > (had.at || 0)) byId[e.id] = e;
    });
    order.forEach(function (id) {
      var e = byId[id];
      if (out.gone[id] && out.gone[id] >= (e.at || 0)) return;
      out.entries.push(e);
    });
    var cats = {}, cOrder = [];
    (a.cats || []).concat(b.cats || []).forEach(function (cat) {
      if (!cat || !cat.name) return;
      var had = cats[cat.name];
      if (!had) { cats[cat.name] = cat; cOrder.push(cat.name); return; }
      var ta = (typeof had.sealedAt === 'number') ? had.sealedAt : 0;
      var tb = (typeof cat.sealedAt === 'number') ? cat.sealedAt : 0;
      if (tb > ta) cats[cat.name] = cat;
    });
    cOrder.forEach(function (n) { out.cats.push(cats[n]); });
    return out;
  }

  /* ================= v1.1.5 — SYNC: COPIES COMBINE (Decisions 238–242) =================
     A union is enough for everything that only ever grows — a verse read is
     read, on either device, for ever. It is NOT enough for the things a man
     changes his mind about: a ♥ taken off, a plan deleted, a bookmark moved
     back, a daily number lowered. A union quietly hands those back the next
     time the other device syncs, and "I removed it and it came back" is the
     first thing a reader would notice.

     So each of those carries a stamp: the moment it last changed, and whether
     it was there or taken away. Two copies combine by union first (mergeStates,
     the same Merge a backup code has always used), and then, thing by thing,
     the later change stands. The stamps are written by comparing the state
     before and after every save, so no screen has to remember to write one. */

  function planKey(p) { return (p.name || '') + '|' + (p.scopeType || '') + '|' + (p.size || 0); }
  function planEdits(p) {
    return JSON.stringify([p.target || null, p.days || null, !!p.countEverything, !!p.featured]);
  }
  // What can change its mind, as it stands now.
  function lwwSnap(state) {
    var s = { f: {}, g: {}, p: {}, e: {}, o: {}, a: '', z: '' };
    (state.favorites || []).forEach(function (r) { s.f[r.join(':')] = 1; });
    (state.gems || []).forEach(function (r) { s.g[r.join(':')] = 1; });
    (state.plans || []).forEach(function (p) { var k = planKey(p); s.p[k] = 1; s.e[k] = planEdits(p); });
    var pos = state.positions || {};
    for (var b in pos) s.o[b] = String(pos[b]);
    var ap = state.activePlanId ? getPlan(state, state.activePlanId) : null;
    s.a = ap ? planKey(ap) : '';
    var sn = state.seasons && state.seasons.now;
    s.z = sn ? JSON.stringify(sn) : '';
    return s;
  }
  // Stamps what changed between `prev` and the state as it stands, and returns
  // the new snapshot. With no `prev` it only takes the snapshot.
  function lwwTrack(prev, state, now) {
    var cur = lwwSnap(state);
    if (!prev) return cur;
    var t = now ? new Date(now).getTime() : Date.now();
    var lw = state.lw || (state.lw = {});
    function setStamp(key, alive) { lw[key] = [t, alive ? 1 : 0]; }
    function diffSet(letter, a, b) {
      var k;
      for (k in b) if (!a[k]) setStamp(letter + '|' + k, true);
      for (k in a) if (!b[k]) setStamp(letter + '|' + k, false);
    }
    diffSet('f', prev.f, cur.f);
    diffSet('g', prev.g, cur.g);
    diffSet('p', prev.p, cur.p);
    var k;
    for (k in cur.e) if (prev.e[k] !== undefined && prev.e[k] !== cur.e[k]) lw['s|' + k] = [t, 1];
    for (k in cur.o) if (prev.o[k] !== cur.o[k]) lw['o|' + k] = [t, 1];
    if (prev.a !== cur.a) lw['a'] = [t, 1, cur.a];
    if (prev.z !== cur.z) lw['z'] = [t, 1];
    return cur;
  }
  function lwwWhen(lw, key) { var v = lw && lw[key]; return v ? v[0] : 0; }

  /* Two copies of the reading, combined. `mine` is this device and keeps
     everything that belongs to the device (settings, a prayer under way, the
     room); `theirs` came down from the reader's own Google Drive. */
  function syncMerge(mine, theirs) {
    migrate(mine); migrate(theirs);
    var out = mergeStates(mine, theirs);
    var A = mine.lw || {}, B = theirs.lw || {};
    var lw = {}, key;
    for (key in A) lw[key] = A[key];
    for (key in B) if (!lw[key] || B[key][0] > lw[key][0]) lw[key] = B[key];
    out.lw = lw;
    function alive(letter, k) { var v = lw[letter + '|' + k]; return !v || v[1] === 1; }

    // Marks taken away stay taken away; marks made again after that stand.
    out.favorites = out.favorites.filter(function (r) { return alive('f', r.join(':')); });
    out.gems = (out.gems || []).filter(function (r) { return alive('g', r.join(':')); });

    // Plans deleted on either device stay deleted.
    var gone = {};
    out.plans = out.plans.filter(function (p) {
      var ok = alive('p', planKey(p));
      if (!ok) gone[p.id] = 1;
      return ok;
    });
    // As the Remove button does: a removed plan that was being read hands the
    // reading to the first plan left.
    if (out.activePlanId && gone[out.activePlanId]) out.activePlanId = out.plans.length ? out.plans[0].id : null;

    // A plan's daily number, end date and switches: the later change stands.
    out.plans.forEach(function (p) {
      var k = planKey(p);
      if (lwwWhen(B, 's|' + k) > lwwWhen(A, 's|' + k)) {
        (theirs.plans || []).forEach(function (tp) {
          if (planKey(tp) === k) {
            p.target = tp.target; p.days = tp.days;
            p.countEverything = !!tp.countEverything; p.featured = !!tp.featured;
          }
        });
      }
    });

    // Bookmarks in each book: the later move stands, forward or back. With no
    // stamp on either side (anything from before v1.1.5) the further one
    // stands, as Merge has always done.
    var books = {};
    for (key in (mine.positions || {})) books[key] = 1;
    for (key in (theirs.positions || {})) books[key] = 1;
    for (key in books) {
      var ta = lwwWhen(A, 'o|' + key), tb = lwwWhen(B, 'o|' + key);
      if (tb > ta && theirs.positions && theirs.positions[key]) out.positions[key] = theirs.positions[key].slice();
      else if (ta > tb && mine.positions && mine.positions[key]) out.positions[key] = mine.positions[key].slice();
    }

    // The plan being read: the later choice stands.
    if (lwwWhen(B, 'a') > lwwWhen(A, 'a')) {
      var want = B['a'][2] || '';
      out.activePlanId = null;
      out.plans.forEach(function (p) { if (want && planKey(p) === want) out.activePlanId = p.id; });
    }

    // The season a man is in: the later one stands; every former season is
    // kept either way (mergeSeasons).
    if (lwwWhen(B, 'z') > lwwWhen(A, 'z') && theirs.seasons) {
      out.seasons = mergeSeasons(theirs.seasons, mine.seasons);
    }

    // Today, when both devices read today: the verses are joined, so two
    // phones reading different verses add up rather than the larger hiding the
    // smaller. Verses credited without a verse list (Catch me up) are taken
    // from whichever side holds more of them, never added twice.
    if (theirs.today && mine.today && theirs.today.date === mine.today.date) {
      var su = {}, n = 0;
      (mine.today.seen || []).concat(theirs.today.seen || []).forEach(function (g) { if (!su[g]) { su[g] = 1; n++; } });
      var xa = (mine.today.count || 0) - (mine.today.seen || []).length;
      var xb = (theirs.today.count || 0) - (theirs.today.seen || []).length;
      out.today.count = n + Math.max(0, xa, xb);
      out.today.seen = Object.keys(su).map(function (x) { return +x; });
    } else if (theirs.today && mine.today && theirs.today.date < mine.today.date) {
      // The other device's last day of reading, written into the day log it
      // would have reached at its own next rollover.
      var d0 = theirs.today.date;
      out.dayLog[d0] = Math.max(out.dayLog[d0] || 0, theirs.today.count || 0);
    } else if (theirs.today && mine.today && theirs.today.date > mine.today.date) {
      var d1 = mine.today.date;
      out.dayLog[d1] = Math.max(out.dayLog[d1] || 0, mine.today.count || 0);
    }

    // Kept NLT words belong to a mark; with both marks gone, the words go too.
    var marked = {};
    out.favorites.forEach(function (r) { marked[r[0] + '.' + r[1] + '.' + r[2]] = 1; });
    out.gems.forEach(function (r) { marked[r[0] + '.' + r[1] + '.' + r[2]] = 1; });
    if (out.nlt && out.nlt.kept) {
      for (key in out.nlt.kept) if (!marked[key]) delete out.nlt.kept[key];
    }
    return out;
  }

  // ================= v1.1.8 — Tithe of the Day =================
  // Design: claude/DrawNigh_Tithe_of_a_Day_Design_Document_v1_BUILD_BRIEF.md
  // (provisional T1–T58, numbered 274–331 in the 1.1.8 build record).
  //
  // A tenth of the day — 8,640 seconds — given to God in private, counted to
  // the second, grown toward a few seconds at a time. Every 5 seconds is one
  // smooth stone. Nothing here is typed in by hand (Decision 282): every
  // second arrives from a clock that was actually running.
  //
  // Seconds are kept per day AND per device, so two phones reading on the
  // same day add together through sync (285) and a sync run twice never
  // counts anything twice: each device only ever raises its own numbers.
  // A day's record per device: [reading, prayer, away, after6pm, popupRead, popupShown]
  var TITHE_FULL = 8640;            // 274/286 — a tenth of 86,400
  var TITHE_FLOOR = 5;              // one stone
  var TITHE_STONE = 5;              // 296 — 5 seconds = 1 stone
  var TITHE_KEEP_DAYS = 120;        // older days fold into their year's record
  // 302 — David's journey. Each Saturday 6pm, the week's daily average earns
  // the highest title it has fully reached. Zero earns "God is waiting".
  var TITHE_TITLES = [
    { s: 5,    id: 'shepherd', name: 'Shepherd Boy' },
    { s: 60,   id: 'harp',     name: 'Harp Player' },
    { s: 300,  id: 'armour',   name: 'Armour-bearer' },
    { s: 900,  id: 'giant',    name: 'Giant-slayer' },
    { s: 1800, id: 'captain',  name: 'Captain of Thousands' },
    { s: 3600, id: 'mighty',   name: 'Mighty Man' },
    { s: 5400, id: 'anointed', name: 'The Anointed' },
    { s: 7200, id: 'heart',    name: 'After God’s Own Heart' },
    { s: 8640, id: 'king',     name: 'King' }
  ];
  var TITHE_WAITING = 'God is waiting';   // 305 — no count is kept for it

  function tRand(n) {
    var a = 'abcdefghjkmnpqrstuvwxyz23456789', s = '';
    for (var i = 0; i < n; i++) s += a.charAt(Math.floor(Math.random() * a.length));
    return s;
  }
  function titheMigrate(state) {
    var t = state.tithe;
    if (!t || typeof t !== 'object') t = state.tithe = {};
    if (t.on === undefined) t.on = false;            // 327 — off until the reader says yes
    if (t.asked === undefined) t.asked = false;      // the ⋮ menu's quiet suggestion
    if (!t.dev) t.dev = tRand(5);                    // this device's own column
    if (!t.target) t.target = TITHE_FLOOR;           // 287 — starts at one stone
    if (t.tA === undefined) t.tA = 0;                // when the target last changed
    if (!t.days) t.days = {};
    if (!t.years) t.years = {};                      // year -> device -> [r,p,a,free]
    if (!t.weeks) t.weeks = {};                      // Saturday date -> [average, target then]
    if (t.dd === undefined) t.dd = null;             // last day whose growth was settled
    if (t.wk === undefined) t.wk = null;             // last Saturday whose title was settled
    if (t.auto === undefined) t.auto = false;        // 291 — weekly jump offered, unless switched
    if (t.awayOn === undefined) t.awayOn = true;     // 281 — on by default
    if (t.offer === undefined) t.offer = null;       // { k:'up'|'down', s:secs, wk }
    if (t.downFrom === undefined) t.downFrom = null; // the 7-week count restarts after an answer
    if (t.season === undefined) t.season = null;     // { until, why, sA }
    if (t.resume === undefined) t.resume = false;    // season over: ask once
    if (t.ck === undefined) t.ck = { due: false, wk: null, low: 0, said: '' };
    if (t.seen === undefined) t.seen = null;         // the newest week the reader has looked at
    if (t.awayRun === undefined) t.awayRun = null;   // { start, dur } — belongs to this phone
    if (t.rem === undefined) t.rem = { on: false, m: '06:30', n: '21:30' };
    return t;
  }

  function tDate(ms) { return todayStr(ms); }
  function tDayStart(dateStr) {
    var p = dateStr.split('-');
    return new Date(+p[0], +p[1] - 1, +p[2]).getTime();
  }
  function tAddDays(dateStr, n) {
    var p = dateStr.split('-');
    var d = new Date(+p[0], +p[1] - 1, +p[2] + n);
    return todayStr(d.getTime());
  }
  function tSixPm(dateStr) { return tDayStart(dateStr) + 18 * 3600 * 1000; }
  function tRow(t, date, dev) {
    var d = t.days[date] || (t.days[date] = {});
    return d[dev] || (d[dev] = [0, 0, 0, 0, 0, 0]);
  }
  var T_KIND = { r: 0, p: 1, a: 2 };

  // Seconds given between two moments, split at midnight and at 6pm so a
  // prayer that ran across either lands on the right side of it.
  function titheAddSpan(state, kind, startMs, endMs) {
    var t = titheMigrate(state);
    var k = T_KIND[kind];
    if (k === undefined || !(endMs > startMs)) return 0;
    var total = 0, a = startMs;
    while (a < endMs) {
      var date = tDate(a);
      var six = tSixPm(date), next = tDayStart(tAddDays(date, 1));
      var cut = a < six ? Math.min(six, endMs) : Math.min(next, endMs);
      var secs = (cut - a) / 1000;
      var row = tRow(t, date, t.dev);
      row[k] = Math.round((row[k] + secs) * 10) / 10;
      if (a >= six) row[3] = Math.round((row[3] + secs) * 10) / 10;
      total += secs;
      a = cut;
    }
    return total;
  }
  function titheAdd(state, kind, secs, now) {
    var end = now || Date.now();
    return titheAddSpan(state, kind, end - secs * 1000, end);
  }
  // 322 / 325 — the browsing card's own record: a verse read by Next, a card shown.
  function titheCountCard(state, what, now) {
    var t = titheMigrate(state);
    var row = tRow(t, tDate(now || Date.now()), t.dev);
    if (what === 'read') row[4]++;
    if (what === 'shown') row[5]++;
  }

  // One day, all devices together.
  function titheDay(state, date) {
    var t = titheMigrate(state), d = t.days[date] || {}, o = { r: 0, p: 0, a: 0, e: 0, pv: 0, ps: 0 };
    for (var dev in d) {
      var x = d[dev];
      o.r += x[0]; o.p += x[1]; o.a += x[2]; o.e += x[3]; o.pv += x[4] || 0; o.ps += x[5] || 0;
    }
    o.t = Math.floor(o.r + o.p + o.a);
    o.r = Math.floor(o.r); o.p = Math.floor(o.p); o.a = Math.floor(o.a); o.e = Math.floor(o.e);
    return o;
  }
  function titheToday(state, now) { return titheDay(state, tDate(now || Date.now())); }

  function tInSeason(t, date) { return !!(t.season && t.season.until && date <= t.season.until); }
  // 293/295 — in a busy season the day asks only one stone, and growth rests.
  function titheTarget(state, now) {
    var t = titheMigrate(state);
    return tInSeason(t, tDate(now || Date.now())) ? TITHE_FLOOR : t.target;
  }
  function tSetTarget(t, secs, now) {
    t.target = Math.max(TITHE_FLOOR, Math.min(TITHE_FULL, Math.round(secs)));
    t.tA = now || Date.now();
  }

  // ---------- Stones (296–301) ----------
  // 12 stones = a rock (a minute), 60 rocks = a boulder (an hour),
  // 24 boulders = a hill (a whole day), 10 hills = a mountain. Merged by
  // themselves (297): there is nothing to tap.
  function titheStones(secs) {
    var st = Math.floor(Math.max(0, secs) / TITHE_STONE);
    var m = Math.floor(st / 172800); st -= m * 172800;
    var h = Math.floor(st / 17280); st -= h * 17280;
    var b = Math.floor(st / 720); st -= b * 720;
    var r = Math.floor(st / 12); st -= r * 12;
    return { mountain: m, hill: h, boulder: b, rock: r, stone: st };
  }
  function titheStoneText(secs) {
    var s = titheStones(secs), out = [];
    function add(n, one, many) { if (n) out.push(n + ' ' + (n === 1 ? one : many)); }
    add(s.mountain, 'Mountain', 'Mountains'); add(s.hill, 'Hill', 'Hills');
    add(s.boulder, 'Boulder', 'Boulders'); add(s.rock, 'Rock', 'Rocks'); add(s.stone, 'Stone', 'Stones');
    return out.length ? out.join(' · ') : '0 Stones';
  }
  // `round`: averages and offers read better without the seconds once past a minute.
  function titheTimeText(secs, round) {
    secs = Math.floor(Math.max(0, secs));
    if (round && secs >= 60) secs = Math.round(secs / 60) * 60;
    var h = Math.floor(secs / 3600), m = Math.floor(secs % 3600 / 60), x = secs % 60, o = [];
    if (h) o.push(h + ' hr');
    if (m) o.push(m + ' min');
    if (x || !o.length) o.push(x + ' sec');
    return o.join(' ');
  }

  // ---------- Titles (302–305) ----------
  function titheTitleFor(avg) {
    var hit = null;
    for (var i = 0; i < TITHE_TITLES.length; i++) if (avg >= TITHE_TITLES[i].s) hit = TITHE_TITLES[i];
    return hit;   // null = God is waiting
  }
  function titheNextTitle(avg) {
    for (var i = 0; i < TITHE_TITLES.length; i++) if (avg < TITHE_TITLES[i].s) return TITHE_TITLES[i];
    return null;
  }
  // The week that ends on Saturday `sat` at 6pm: last Saturday after 6pm,
  // Sunday to Friday whole, this Saturday before 6pm (287/289).
  function titheWeekSum(state, sat) {
    var prev = titheDay(state, tAddDays(sat, -7));
    var sum = prev.e;
    for (var i = 6; i >= 1; i--) sum += titheDay(state, tAddDays(sat, -i)).t;
    var cur = titheDay(state, sat);
    sum += Math.max(0, cur.t - cur.e);
    return sum;
  }
  // The Saturday whose 6pm is the latest one at or before `now`.
  function tLastSat(now) {
    var d = new Date(now), back = (d.getDay() + 1) % 7;   // Saturday = 6
    var sat = todayStr(new Date(d.getFullYear(), d.getMonth(), d.getDate() - back).getTime());
    if (now < tSixPm(sat)) sat = tAddDays(sat, -7);
    return sat;
  }
  function tNextSat(now) { return tAddDays(tLastSat(now), 7); }
  function titheTitles(state) {
    var t = titheMigrate(state), counts = {}, keys = Object.keys(t.weeks).sort();
    var best = null, cur = null, last = null;
    keys.forEach(function (k) {
      var avg = t.weeks[k][0], ti = titheTitleFor(avg);
      last = k; cur = ti;
      if (ti) {
        counts[ti.id] = (counts[ti.id] || 0) + 1;
        if (!best || ti.s > best.s) best = ti;
      }
    });
    return { counts: counts, current: cur, highest: best, lastWeek: last,
             lastAvg: last ? t.weeks[last][0] : null, weeks: keys.length };
  }

  // ---------- The daily and weekly settling (287–295) ----------
  // Called on every load, from rollover. Days are settled up to yesterday:
  // a day that met its target grows tomorrow's by one stone (287); three
  // short days in a row bring the quiet check-in (294). Saturdays are settled
  // at 6pm: the week's title (302), the offer to rise (290) or, after seven
  // short weeks, to come down (292).
  function titheRoll(state, now) {
    var t = titheMigrate(state);
    if (!t.on) return;
    now = now || Date.now();
    var today = tDate(now), yest = tAddDays(today, -1);
    if (!t.dd) t.dd = yest;
    var guard = 0;
    while (t.dd < yest && guard++ < 400) {
      var day = tAddDays(t.dd, 1), tot = titheDay(state, day).t;
      if (tInSeason(t, day)) { t.ck.low = 0; }
      else {
        if (tot >= t.target) { tSetTarget(t, t.target + TITHE_FLOOR, now); t.ck.low = 0; }
        else t.ck.low = (t.ck.low || 0) + 1;
        if (t.ck.low >= 3 && t.ck.wk !== tNextSat(now)) t.ck.due = true;
      }
      t.dd = day;
    }
    // A season that has run its course asks, once, if the reader is ready.
    if (t.season && t.season.until && today > t.season.until && !t.resume) t.resume = true;

    var lastSat = tLastSat(now);
    if (!t.wk) t.wk = lastSat;
    guard = 0;
    while (t.wk < lastSat && guard++ < 60) {
      var sat = tAddDays(t.wk, 7);
      var avg = Math.floor(titheWeekSum(state, sat) / 7);
      var tgt = tInSeason(t, sat) ? TITHE_FLOOR : t.target;
      var w = t.weeks[sat];
      t.weeks[sat] = [w ? Math.max(w[0], avg) : avg, tgt, tInSeason(t, sat) ? 1 : 0];
      t.wk = sat;
      if (avg === 0 && t.ck.wk !== tNextSat(now)) t.ck.due = true;   // a zero week asks too
    }
    tWeeklyOffer(t, now);
    titheCompact(state, now);
  }
  function tWeeklyOffer(t, now) {
    var keys = Object.keys(t.weeks).sort();
    if (!keys.length) return;
    var last = keys[keys.length - 1], w = t.weeks[last];
    if (t.offer && t.offer.wk === last) return;      // already said this week
    if (w[2]) return;                                // a season week offers nothing
    // 290/291 — rise to the week's average when it is above the target.
    // His rule: up to one stone a day grows by itself; anything bigger is offered.
    if (w[0] > t.target + TITHE_FLOOR && t.target < TITHE_FULL) {
      var up = Math.min(TITHE_FULL, w[0]);
      if (t.auto) { tSetTarget(t, up, now); t.offer = null; }
      else t.offer = { k: 'up', s: up, wk: last };
      return;
    }
    // 292 — seven weeks in a row below: offer to set the tithe where the reader is.
    var run = 0, sum = 0;
    for (var i = keys.length - 1; i >= 0; i--) {
      var x = t.weeks[keys[i]];
      if (x[2] || (t.downFrom && keys[i] <= t.downFrom) || x[0] >= x[1]) break;
      run++; sum += x[0];
      if (run === 7) break;
    }
    if (run >= 7) {
      var down = Math.max(TITHE_FLOOR, Math.floor(sum / 7));
      if (down < t.target) t.offer = { k: 'down', s: down, wk: last };
    }
  }
  function titheOfferAnswer(state, yes, now) {
    var t = titheMigrate(state), o = t.offer;
    if (!o) return;
    if (yes) tSetTarget(t, o.s, now);
    if (o.k === 'down') t.downFrom = o.wk;           // either answer restarts the count
    t.offer = null;
  }
  // 294–296 — the check-in. Asked once a week at most.
  function titheCheckin(state, answer, weeks, now) {
    var t = titheMigrate(state);
    now = now || Date.now();
    t.ck.due = false; t.ck.wk = tNextSat(now);
    t.ck.low = 0; t.ck.said = answer;
    if (answer === 'busy' || answer === 'unwell') {
      t.season = { until: tAddDays(tDate(now), 7 * (weeks || 1) - 1), why: answer, sA: now };
      t.resume = false;
    }
  }
  function titheResume(state, ready, now) {
    var t = titheMigrate(state);
    now = now || Date.now();
    if (ready) { t.season = null; t.resume = false; t.dd = tAddDays(tDate(now), -1); return; }
    if (t.season) { t.season.until = tAddDays(tDate(now), 6); t.season.sA = now; }
    t.resume = false;
  }
  function titheTurnOn(state, now) {
    var t = titheMigrate(state);
    now = now || Date.now();
    t.on = true; t.asked = true;
    if (!t.dd) t.dd = tAddDays(tDate(now), -1);
    if (!t.wk) t.wk = tLastSat(now);
  }

  // ---------- Years (301) ----------
  // The bag resets at midnight on 31 December; the year's final state is
  // kept as that year's record. Old days fold into it, so the record stays small.
  function titheCompact(state, now) {
    var t = titheMigrate(state);
    var cut = tAddDays(tDate(now || Date.now()), -TITHE_KEEP_DAYS);
    Object.keys(t.days).forEach(function (date) {
      if (date >= cut) return;
      var y = date.slice(0, 4), yr = t.years[y] || (t.years[y] = {});
      var free = Math.max(0, titheDay(state, date).t - TITHE_FULL);
      var d = t.days[date], first = true;
      for (var dev in d) {
        var a = yr[dev] || (yr[dev] = [0, 0, 0, 0]);
        a[0] += d[dev][0]; a[1] += d[dev][1]; a[2] += d[dev][2];
        if (first) { a[3] += free; first = false; }
      }
      delete t.days[date];
    });
  }
  function titheYear(state, year) {
    var t = titheMigrate(state), o = { r: 0, p: 0, a: 0, free: 0 };
    var yr = t.years[year] || {};
    for (var dev in yr) { o.r += yr[dev][0]; o.p += yr[dev][1]; o.a += yr[dev][2]; o.free += yr[dev][3]; }
    Object.keys(t.days).forEach(function (date) {
      if (date.slice(0, 4) !== String(year)) return;
      var d = titheDay(state, date);
      o.r += d.r; o.p += d.p; o.a += d.a; o.free += Math.max(0, d.t - TITHE_FULL);
    });
    o.t = Math.floor(o.r + o.p + o.a);
    return o;
  }
  function titheYearList(state) {
    var t = titheMigrate(state), ys = {};
    Object.keys(t.years).forEach(function (y) { ys[y] = 1; });
    Object.keys(t.days).forEach(function (d) { ys[d.slice(0, 4)] = 1; });
    return Object.keys(ys).sort().reverse();
  }

  // ---------- The away timer (280) ----------
  // A countdown, an hour at most. It stops itself, and only the time to the
  // chime counts: a forgotten timer can never add more than was chosen.
  function titheAwayStart(state, secs, now) {
    var t = titheMigrate(state);
    t.awayRun = { start: now || Date.now(), dur: Math.max(60, Math.min(3600, Math.round(secs))) };
    return t.awayRun;
  }
  function titheAwayLeft(state, now) {
    var r = titheMigrate(state).awayRun;
    if (!r) return 0;
    return Math.max(0, r.start + r.dur * 1000 - (now || Date.now()));
  }
  // Ends the timer and credits what was given: the whole length if it ran
  // out, the seconds so far if stopped early.
  function titheAwayEnd(state, now) {
    var t = titheMigrate(state), r = t.awayRun;
    if (!r) return 0;
    now = now || Date.now();
    var end = Math.min(now, r.start + r.dur * 1000);
    t.awayRun = null;
    return titheAddSpan(state, 'a', r.start, end);
  }

  // ---------- The browsing card's inbox ----------
  // The card on a website writes here, not into the reading itself, so the
  // app open in another tab can never overwrite what the card added. The
  // app folds the inbox in whenever it looks.
  function titheFold(state, items) {
    var t = titheMigrate(state), n = 0;
    (items || []).forEach(function (it) {
      if (!it) return;
      if (it.k === 'read' || it.k === 'shown') { titheCountCard(state, it.k, it.at); n++; return; }
      if (T_KIND[it.k] !== undefined && it.end > it.start) { titheAddSpan(state, it.k, it.start, it.end); n++; }
    });
    return n;
  }

  // ---------- Sync (331) ----------
  function titheMerge(mine, theirs) {
    var A = titheMigrate(mine), B = (theirs && theirs.tithe) ? titheMigrate(theirs) : null;
    var out = JSON.parse(JSON.stringify(A));
    if (!B) return out;
    // Each device's own column: the higher number is the later one.
    [A.days, B.days].forEach(function (src) {
      for (var date in src) for (var dev in src[date]) {
        var o = out.days[date] || (out.days[date] = {});
        var x = o[dev], y = src[date][dev];
        if (!x) { o[dev] = y.slice(); continue; }
        for (var i = 0; i < 6; i++) x[i] = Math.max(x[i] || 0, y[i] || 0);
      }
    });
    [A.years, B.years].forEach(function (src) {
      for (var yy in src) for (var dv in src[yy]) {
        var o2 = out.years[yy] || (out.years[yy] = {});
        var a = o2[dv], b = src[yy][dv];
        if (!a) { o2[dv] = b.slice(); continue; }
        for (var j = 0; j < 4; j++) a[j] = Math.max(a[j], b[j]);
      }
    });
    // A day folded into a year on one side and still loose on the other is
    // counted once: the loose copy goes.
    var oldCut = tAddDays(todayStr(), -TITHE_KEEP_DAYS);
    Object.keys(out.days).forEach(function (date) {
      if (date < oldCut && out.years[date.slice(0, 4)] &&
          (A.days[date] === undefined || B.days[date] === undefined)) delete out.days[date];
    });
    for (var wk in B.weeks) {
      var w = out.weeks[wk];
      if (!w || B.weeks[wk][0] > w[0]) out.weeks[wk] = B.weeks[wk].slice();
    }
    if ((B.tA || 0) > (A.tA || 0)) { out.target = B.target; out.tA = B.tA; }
    var sa = (A.season && A.season.sA) || 0, sb = (B.season && B.season.sA) || 0;
    if (sb > sa) out.season = B.season ? JSON.parse(JSON.stringify(B.season)) : null;
    if (B.on && !A.asked) { out.on = true; out.asked = true; }
    if (B.downFrom && (!out.downFrom || B.downFrom > out.downFrom)) out.downFrom = B.downFrom;
    return out;
  }

  function titheForCode(state) {
    if (!state.tithe) return null;
    var c = JSON.parse(JSON.stringify(state.tithe));
    delete c.awayRun; delete c.dev;
    return c;
  }
  function titheFromCode(c) {
    if (!c) return undefined;
    var t = JSON.parse(JSON.stringify(c));
    t.awayRun = null; t.dev = null;
    return t;
  }

  // ---------- Exports ----------

  /* ============================================================
     v1.1.10 — Repair the Breach (358, 400, 401)
     "Losing a streak is like a broken bridge that needs to be mended."
     Isaiah 58:12 — "the repairer of the breach".

     The streak is a bridge; each missed day is a broken section. One
     breach = one missed day. When a streak breaks, the old bridge is kept
     waiting here with its sections. A section is mended with stones EARNED
     IN ONE DAY — 1,000 on the day the reader comes back, then +50 a day
     (demurrage, like a road-offence ticket), up to 1,350 on the 7th day after.
     Of those, no more than 720 (one hour) may come from the away timer; the
     rest comes from the Word and prayer in the app. After that, stones can
     no longer mend it — only a free King Repair can, at any time: one for
     every week finished as King. One day's stones mend one section.
     Mending every section joins the bridges: 137 + the mended day + 3 = 141.
     ============================================================ */
  var REPAIR_BASE = 1000, REPAIR_STEP = 50, REPAIR_DAYS = 7, REPAIR_AWAY = 720, REPAIR_MAX_GAP = 30;
  function repairMigrate(state) {
    if (!state.repair || typeof state.repair !== 'object') state.repair = { breach: null, kingUsed: 0, paid: [] };
    if (!state.repair.paid) state.repair.paid = [];
    if (state.repair.kingUsed === undefined) state.repair.kingUsed = 0;
    return state.repair;
  }
  // Called from rollover, at the moment a streak is found broken.
  function repairOpen(state, oldDays, oldLast, now) {
    var rp = repairMigrate(state);
    if (!oldDays || !oldLast) return;
    var today = todayStr(now), missed = [];
    var d = addDays(oldLast, 1);
    while (d < today && missed.length <= REPAIR_MAX_GAP) { missed.push(d); d = addDays(d, 1); }
    if (!missed.length || missed.length > REPAIR_MAX_GAP) { rp.breach = null; return; }
    // A new break replaces any older bridge still waiting: the reader is on a
    // new bridge now, and only the one just broken can be joined to it.
    rp.breach = { old: oldDays, oldLast: oldLast, back: today, gaps: missed, mended: [] };
  }
  function repairOpenNow(state) {
    var rp = repairMigrate(state), b = rp.breach;
    return !!(b && b.gaps && b.mended.length < b.gaps.length);
  }
  function repairDaysSince(state, now) {
    var b = repairMigrate(state).breach;
    return b ? daysBetween(b.back, todayStr(now)) : 0;
  }
  function repairPrice(state, now) {
    var n = repairDaysSince(state, now);
    if (n > REPAIR_DAYS) return null;                       // stones can no longer mend it
    return REPAIR_BASE + REPAIR_STEP * Math.max(0, n);
  }
  // Today's stones as Repair counts them: away time is capped at one hour.
  function repairStonesToday(state, now) {
    var d = titheDay(state, todayStr(now));
    var away = Math.min(Math.floor(d.a / 5), REPAIR_AWAY);
    return Math.floor((d.r + d.p) / 5) + away;
  }
  function repairKingFree(state) {
    var counts = titheTitles(state).counts || {};
    return Math.max(0, (counts.king || 0) - (repairMigrate(state).kingUsed || 0));
  }
  function repairInfo(state, now) {
    var rp = repairMigrate(state), b = rp.breach;
    if (!repairOpenNow(state)) return null;
    var price = repairPrice(state, now), have = repairStonesToday(state, now);
    var paidToday = rp.paid.indexOf(todayStr(now)) >= 0;
    return {
      old: b.old, gaps: b.gaps.slice(), mended: b.mended.slice(), back: b.back,
      price: price, have: have, paidToday: paidToday,
      canStones: price !== null && !paidToday && have >= price,
      kingFree: repairKingFree(state),
      next: b.gaps.filter(function (g) { return b.mended.indexOf(g) < 0; })[0]
    };
  }
  // how: 'stones' | 'king'. Mends the earliest broken section.
  function repairMend(state, how, now) {
    var info = repairInfo(state, now);
    if (!info) return { ok: false, why: 'none' };
    var rp = repairMigrate(state), b = rp.breach;
    if (how === 'king') {
      if (info.kingFree < 1) return { ok: false, why: 'king' };
      rp.kingUsed = (rp.kingUsed || 0) + 1;
    } else {
      if (!info.canStones) return { ok: false, why: info.price === null ? 'late' : (info.paidToday ? 'today' : 'short') };
      rp.paid.push(todayStr(now));
      if (rp.paid.length > 60) rp.paid.shift();
    }
    b.mended.push(info.next);
    if (b.mended.length >= b.gaps.length) {
      // The bridges join: the old streak, every mended day, and today's.
      var t = todayStr(now), y = yesterdayStr(now);
      var cur = (state.streak.last === t || state.streak.last === y) ? state.streak.days : 0;
      state.streak.days = b.old + b.gaps.length + cur;
      if (!cur) state.streak.last = b.gaps[b.gaps.length - 1];
      rp.breach = null;
      return { ok: true, joined: true, days: state.streak.days };
    }
    return { ok: true, joined: false };
  }
  // Two devices: the newer breach stands; mended sections and King repairs used are joined.
  function repairMerge(mine, theirs) {
    var a = repairMigrate(mine), b = repairMigrate(theirs);
    var out = { breach: null, kingUsed: Math.max(a.kingUsed || 0, b.kingUsed || 0), paid: [] };
    a.paid.concat(b.paid).forEach(function (d) { if (out.paid.indexOf(d) < 0) out.paid.push(d); });
    out.paid.sort();
    var ba = a.breach, bb = b.breach;
    if (ba && bb && ba.oldLast === bb.oldLast) {
      var m = JSON.parse(JSON.stringify(ba));
      bb.mended.forEach(function (g) { if (m.mended.indexOf(g) < 0) m.mended.push(g); });
      out.breach = m;
    } else out.breach = JSON.parse(JSON.stringify((ba && (!bb || ba.oldLast > bb.oldLast)) ? ba : (bb || null)));
    return out;
  }

  /* ---------- v1.1.10, Decision 402 — the week so far ----------
     The week runs 6pm Saturday to 6pm Saturday, exactly as the King title is
     judged (titheWeekSum above uses the same boundary). Late on Saturday the
     week starts afresh while the daily total still shows the whole day. */
  function titheWeekSoFar(state, now) {
    var t = titheMigrate(state);
    now = now || Date.now();
    var sat = tLastSat(now), today = todayStr(now);
    var secs = titheDay(state, sat).e, days = 0, kept = 0, d = tAddDays(sat, 1);
    while (d <= today) {
      var dd = titheDay(state, d);
      var part = (d === tAddDays(sat, 7)) ? Math.max(0, dd.t - dd.e) : dd.t;
      secs += part; days++;
      if (dd.t >= t.target) kept++;
      d = tAddDays(d, 1);
    }
    return { days: days, kept: kept, secs: secs, from: sat };
  }
  /* ---------- v1.1.10 (393 item 4) — how stones are shown ----------
     "Rocks & stones" (the default) or "Stones only", for the chip and the
     card's line. The Tithe screen always shows both. */
  function titheStoneCount(secs) { return Math.floor(Math.max(0, secs) / TITHE_STONE); }
  function titheShowText(state, secs) {
    var only = state && state.settings && state.settings.stoneShow === 'stones';
    if (!only) return titheStoneText(secs);
    var n = titheStoneCount(secs);
    return n.toLocaleString() + (n === 1 ? ' stone' : ' stones');
  }

  var Engine = {
    COUNTS: COUNTS, BOOKS: BOOKS, TOTAL_VERSES: TOTAL_VERSES, OT_END: OT_END,
    refToIndex: refToIndex, indexToRef: indexToRef, refLabel: refLabel,
    bitsFromB64: bitsFromB64, bitGet: bitGet,
    isDaysPlan: isDaysPlan, daysNow: daysNow, daysLeft: daysLeft, makeDaysPlan: makeDaysPlan, daysToHalf: daysToHalf, DAYS_NAME: DAYS_NAME,
    repairInfo: repairInfo, repairMend: repairMend, repairOpenNow: repairOpenNow, repairMerge: repairMerge,
    repairPrice: repairPrice, repairStonesToday: repairStonesToday, repairMigrate: repairMigrate,
    titheWeekSoFar: titheWeekSoFar, titheShowText: titheShowText, titheStoneCount: titheStoneCount,
    prayStale: prayStale,       // v1.1.10 — the chapter view reads the ✓ marks
    newState: newStateFull, rollover: rollover, todayStr: todayStr,
    countRead: countRead,
    makePlan: makePlan, previewPlan: previewPlan, getPlan: getPlan,
    scopeSize: scopeSize, planNextIndex: planNextIndex,
    planReadCount: planReadCount, planRemaining: planRemaining, planTodayCount: planTodayCount,
    planBookRemaining: planBookRemaining,
    // v1.0.4
    migrate: migrate, versesOn: versesOn, logDay: logDay,
    STREAK_BADGES: STREAK_BADGES, WELL_TIERS: WELL_TIERS, RANKS: RANKS,
    streakBadge: streakBadge, rankFor: rankFor, wellTier: wellTier, nextTier: nextTier,
    hasRoad: hasRoad, bookTouched: bookTouched, bookProgress: bookProgress,
    bookCompletions: bookCompletions, bibleCompletions: bibleCompletions,
    earnedBadges: earnedBadges, unseenBadges: unseenBadges, markBadgesSeen: markBadgesSeen,
    ladderOffer: ladderOffer, ladderAccept: ladderAccept, ladderDecline: ladderDecline,
    ladderDue: ladderDue, planGap: planGap, growthStep: growthStep, isDriedOut: isDriedOut,
    catchUpPreview: catchUpPreview, catchUpApply: catchUpApply,
    isFavorite: isFavorite, toggleFavorite: toggleFavorite,
    verseOfTheDay: verseOfTheDay, momentVerse: momentVerse, randomVerse: randomVerse,
    bookPosition: bookPosition, bookAdvance: bookAdvance,
    planPrevIndex: planPrevIndex, planNextInOrder: planNextInOrder,
    bookPrevRef: bookPrevRef, bookNextRef: bookNextRef,
    mergeStates: mergeStates,
    exportCode: exportCode, importCode: importCode,
    // v1.0.9
    exportCodeV1: exportCodeV1, codeKind: codeKind,
    codeAnchorDate: codeAnchorDate, gapInfo: gapInfo, gapClaim: gapClaim,
    confessGap: confessGap, daysReadSince: daysReadSince,
    planDaysLeft: planDaysLeft, planEndDate: planEndDate,
    planSetTarget: planSetTarget, planSetEndDate: planSetEndDate,
    addDays: addDays, daysBetween: daysBetween,
    isWell: isWell, activeWell: activeWell, makeWell: makeWell,
    wellLapDone: wellLapDone, wellContinue: wellContinue, wellEnd: wellEnd,
    prayStart: prayStart, prayStretch: prayStretch, prayPause: prayPause,
    prayResume: prayResume, prayCancel: prayCancel, prayLeftMs: prayLeftMs,
    prayRunning: prayRunning, prayIsPaused: prayIsPaused, prayActive: prayActive,
    prayExpired: prayExpired,
    recordMilestones: recordMilestones,
    isGem: isGem, toggleGem: toggleGem,
    chapterInfo: chapterInfo, testSeedGap: testSeedGap,
    // v1.1.0
    gemRows: gemRows, markDate: markDate, markDay: markDay,
    seasonSet: seasonSet, seasonCurrent: seasonCurrent, mergeSeasons: mergeSeasons,
    b32Encode: b32Encode, b32Decode: b32Decode,
    qrChunks: qrChunks, qrParse: qrParse, qrCollect: qrCollect,
    codeToBinary: codeToBinary, binaryToCode: binaryToCode,
    qrMissing: qrMissing, qrAssemble: qrAssemble, QR_PAYLOAD: QR_PAYLOAD,
    QR_MODES: QR_MODES, qrBudget: qrBudget,
    knockMatches: knockMatches, knockStrength: knockStrength, knockCheck: knockCheck,
    knockSeconds: knockSeconds, knockSpread: knockSpread, tryWaitMs: tryWaitMs,
    KNOCK_MIN: KNOCK_MIN, KNOCK_MAX: KNOCK_MAX, KNOCK_LOW: KNOCK_LOW,
    KNOCK_HIGH: KNOCK_HIGH, KNOCK_TOLS: KNOCK_TOLS, KNOCK_SETTLE: KNOCK_SETTLE,
    roomExists: roomExists, roomKnockOk: roomKnockOk, newRoom: newRoom,
    roomAddEntry: roomAddEntry, roomEntry: roomEntry, roomCats: roomCats,
    roomSealCat: roomSealCat, catDeletableAt: catDeletableAt, catCanDelete: catCanDelete,
    // v1.1.4 — per-letter sealing (166–173), renaming (174–177), F40's fix (159)
    roomSealEntry: roomSealEntry, entryDeletableAt: entryDeletableAt,
    entryCanDelete: entryCanDelete, roomSealedEntries: roomSealedEntries,
    roomDeleteEntry: roomDeleteEntry, roomRenameCat: roomRenameCat,
    catKey: catKey, sealCheck: sealCheck,
    reminderDue: reminderDue, reminderShown: reminderShown,
    sealRoom: sealRoom, unsealRoom: unsealRoom, splitCode: splitCode,
    // v1.1.4, Decision 152 — the app compares a typed word against the door
    // verse's own words, and it must tidy them exactly as the lock does.
    normPin: normPin,
    audioMark: audioMark, repairCatchUpLaps: repairCatchUpLaps,
    // v1.1.4 (NLT), Decision 199
    NLT_CAP: NLT_CAP, nltKeptCount: nltKeptCount, nltWords: nltWords,
    nltWordsVersion: nltWordsVersion, nltExpire: nltExpire,
    nltCanKeep: nltCanKeep, nltKeep: nltKeep, nltDrop: nltDrop, nltTrim: nltTrim,
    loadState: loadState, saveState: saveState, KEY: KEY,
    // v1.1.5 — the room locked on the device (234–237) and sync (238–242)
    SPARE_WORDS: SPARE_WORDS, spareTidy: spareTidy, spareLooksLike: spareLooksLike,
    wordForLock: wordForLock, vaultCreate: vaultCreate, vaultOpen: vaultOpen,
    vaultRewrap: vaultRewrap, vaultSeal: vaultSeal, vaultUnseal: vaultUnseal,
    roomContents: roomContents, roomLocks: roomLocks, roomIsLocked: roomIsLocked,
    roomBlob: roomBlob, roomBlobRead: roomBlobRead, roomFromBlob: roomFromBlob,
    roomMergeContents: roomMergeContents, storable: storable,
    lwwSnap: lwwSnap, lwwTrack: lwwTrack, syncMerge: syncMerge, planKey: planKey,
    toPacked: toPacked, fromPacked: fromPacked,
    // v1.1.8 — Tithe of the Day
    TITHE_FULL: TITHE_FULL, TITHE_FLOOR: TITHE_FLOOR, TITHE_TITLES: TITHE_TITLES, TITHE_WAITING: TITHE_WAITING,
    titheMigrate: titheMigrate, titheAdd: titheAdd, titheAddSpan: titheAddSpan, titheCountCard: titheCountCard,
    titheDay: titheDay, titheToday: titheToday, titheTarget: titheTarget,
    titheStones: titheStones, titheStoneText: titheStoneText, titheTimeText: titheTimeText,
    titheTitleFor: titheTitleFor, titheNextTitle: titheNextTitle, titheTitles: titheTitles,
    titheWeekSum: titheWeekSum, titheRoll: titheRoll, titheOfferAnswer: titheOfferAnswer,
    titheCheckin: titheCheckin, titheResume: titheResume, titheTurnOn: titheTurnOn,
    titheYear: titheYear, titheYearList: titheYearList, titheCompact: titheCompact,
    titheAwayStart: titheAwayStart, titheAwayLeft: titheAwayLeft, titheAwayEnd: titheAwayEnd,
    titheFold: titheFold, titheMerge: titheMerge, tLastSat: tLastSat
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = Engine;
  else root.DrawNighEngine = Engine;

})(typeof self !== 'undefined' ? self : this);
