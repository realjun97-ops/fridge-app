/* Three Lines — 3줄 영어일기
   Vanilla JS, no build step. Served as a static page at /three-lines/. */
(function () {
  'use strict';

  /* ------------------------------------------------------------------ *
   * constants
   * ------------------------------------------------------------------ */
  var SB_URL = 'https://kjrmaxxzuwozfosniyrx.supabase.co';
  var SB_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imtqcm1heHh6dXdvemZvc25peXJ4Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzgyNTA4MjcsImV4cCI6MjA5MzgyNjgyN30.PMm3pCX1ygvQOYGLbfXxG5VuA8ELFpHnAi6pjetVQD4';
  var ROW_ID_BASE = 'three-lines-diary';
  var LS_DOC_BASE = 'tl.doc.v1';
  var LS_USER = 'tl.user.v1';
  var LS_SPACES = 'tl.spaces.v1';
  var SS_AUTH = 'tl.auth.v1';
  var DEFAULT_USER = 'default';
  var DEFAULT_NAME = '내 일기';
  var LS_KEY = 'tl.apiKey.v1';
  var LS_RATE = 'tl.rate.v1';
  var LS_TAB = 'tl.tab.v1';
  var WD = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
  var WD_FULL = ['월', '화', '수', '목', '금', '토', '일'];
  var MODE_LABEL = { write: 'Write', phrase: 'Phrase', koe: 'Ko→En' };
  var MODE_ORDER = ['write', 'phrase', 'koe'];

  var EXPR = [
    { p: 'come up with', ko: '~을 떠올리다, 생각해 내다' },
    { p: 'get around to', ko: '(미뤄 둔 일을) 마침내 하다' },
    { p: 'be tied up with', ko: '~로 꼼짝없이 바쁘다' },
    { p: 'put off', ko: '미루다, 연기하다' },
    { p: 'look forward to', ko: '~을 기대하다' },
    { p: 'run into', ko: '우연히 마주치다' },
    { p: 'keep track of', ko: '기록하며 파악하다' },
    { p: 'cut back on', ko: '~을 줄이다' },
    { p: 'be on the same page', ko: '같은 생각을 하고 있다' },
    { p: 'take it easy', ko: '무리하지 않고 느긋하게 하다' },
    { p: 'figure out', ko: '알아내다, 해결하다' },
    { p: 'end up -ing', ko: '결국 ~하게 되다' },
    { p: 'catch up on', ko: '밀린 것을 따라잡다' },
    { p: 'drop by', ko: '잠깐 들르다' },
    { p: 'go over', ko: '검토하다, 훑어보다' },
    { p: 'come across', ko: '우연히 발견하다' },
    { p: 'deal with', ko: '처리하다, 대응하다' },
    { p: 'get used to', ko: '~에 익숙해지다' },
    { p: 'in charge of', ko: '~을 담당하는' },
    { p: 'be worth -ing', ko: '~할 가치가 있다' },
    { p: 'give up on', ko: '~을 포기하다' },
    { p: 'stick to', ko: '고수하다, 지키다' },
    { p: 'hold off on', ko: '보류하다, 미루다' },
    { p: 'pull through', ko: '(어려움·병을) 이겨 내다' },
    { p: 'make up for', ko: '만회하다, 보충하다' },
    { p: 'show up', ko: '나타나다, 등장하다' },
    { p: 'back up', ko: '뒷받침하다, 백업하다' },
    { p: 'wind down', ko: '(하루를) 마무리하다' },
    { p: 'branch out', ko: '새 분야로 넓히다' },
    { p: 'be swamped with', ko: '~에 파묻혀 있다' },
    { p: 'weigh in on', ko: '~에 의견을 보태다' },
    { p: 'touch base with', ko: '~와 연락해 상황을 확인하다' },
    { p: 'sort out', ko: '정리하다, 해결하다' },
    { p: 'look back on', ko: '되돌아보다' },
    { p: 'cheer someone up', ko: '~을 기운 나게 하다' },
    { p: 'wrap up', ko: '마무리 짓다' }
  ];

  var WRITE_PROMPTS = [
    { en: 'What was the best moment of your day?', ko: '오늘 가장 좋았던 순간은?' },
    { en: 'What did you notice today that others missed?', ko: '남들이 놓친, 오늘 당신이 알아챈 것은?' },
    { en: 'What did you do today that felt worth it?', ko: '오늘 해 볼 만했다고 느낀 일은?' },
    { en: 'Who made your day a little easier?', ko: '오늘 당신을 조금 편하게 해 준 사람은?' },
    { en: 'What small thing are you grateful for?', ko: '오늘 고마웠던 작은 일은?' },
    { en: 'What is one thing you want to do better tomorrow?', ko: '내일 조금 더 잘하고 싶은 한 가지는?' },
    { en: 'How did you feel in the middle of the day?', ko: '오늘 한낮의 기분은 어땠나요?' },
    { en: 'What did you put off today, and why?', ko: '오늘 미룬 일과 그 이유는?' },
    { en: 'What made you laugh today?', ko: '오늘 웃게 만든 것은?' },
    { en: 'What did you learn about yourself today?', ko: '오늘 자신에 대해 새로 알게 된 것은?' }
  ];

  /* ------------------------------------------------------------------ *
   * small helpers
   * ------------------------------------------------------------------ */
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function pad(n) { return String(n).padStart(2, '0'); }
  function ymd(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function parseYmd(s) {
    var a = String(s).split('-');
    return new Date(Number(a[0]), Number(a[1]) - 1, Number(a[2]));
  }
  function todayStr() { return ymd(new Date()); }
  function addDays(d, n) { var x = new Date(d.getTime()); x.setDate(x.getDate() + n); return x; }
  function startOfWeek(d) {
    var x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    var wd = (x.getDay() + 6) % 7; // Monday = 0
    return addDays(x, -wd);
  }
  function dayIndex(dateStr) {
    return Math.floor(parseYmd(dateStr).getTime() / 86400000);
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function prettyDate(dateStr) {
    var d = parseYmd(dateStr);
    var wd = WD_FULL[(d.getDay() + 6) % 7];
    return (d.getMonth() + 1) + '월 ' + d.getDate() + '일 (' + wd + ')';
  }
  function shortDate(dateStr) {
    var d = parseYmd(dateStr);
    return pad(d.getMonth() + 1) + '.' + pad(d.getDate());
  }
  function debounce(fn, ms) {
    var t = null;
    return function () {
      var args = arguments, self = this;
      clearTimeout(t);
      t = setTimeout(function () { fn.apply(self, args); }, ms);
    };
  }
  var toastTimer = null;
  function toast(msg) {
    var el = $('#toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('show'); }, 2400);
  }
  function safeGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function safeSet(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  function safeSGet(k) { try { return sessionStorage.getItem(k); } catch (e) { return null; } }
  function safeSSet(k, v) { try { sessionStorage.setItem(k, v); } catch (e) {} }
  function safeSDel(k) { try { sessionStorage.removeItem(k); } catch (e) {} }

  /* ------------------------------------------------------------------ *
   * spaces (multi-user) — one space per person, separated by id
   *   default        → row "three-lines-diary"       · localStorage tl.doc.v1
   *   <id>           → row "three-lines-diary--<id>"  · localStorage tl.doc.v1--<id>
   * ------------------------------------------------------------------ */
  function normUser(raw) {
    var s = String(raw == null ? '' : raw).toLowerCase().replace(/\s+/g, '');
    s = s.replace(/[^0-9a-z\uac00-\ud7a3._-]/g, '');
    s = s.replace(/^[._-]+/, '').replace(/[._-]+$/, '');
    while (s.indexOf('--') >= 0) s = s.replace(/--/g, '-');
    return s.slice(0, 24);
  }
  function appBase() {
    var p = String(location.pathname || '/').replace(/index\.html?$/i, '');
    if (!/\/$/.test(p)) p += '/';
    return location.origin + p;
  }
  function linkFor(userId) {
    return userId === DEFAULT_USER ? appBase() : appBase() + '?u=' + encodeURIComponent(userId);
  }
  function rowIdFor(userId) { return userId === DEFAULT_USER ? ROW_ID_BASE : ROW_ID_BASE + '--' + userId; }
  function docKeyFor(userId) { return userId === DEFAULT_USER ? LS_DOC_BASE : LS_DOC_BASE + '--' + userId; }
  function authKeyFor(userId) { return SS_AUTH + '--' + userId; }

  function getSpaces() {
    try {
      var a = JSON.parse(safeGet(LS_SPACES) || '[]');
      if (!Array.isArray(a)) return [];
      return a.filter(function (x) { return x && x.id && normUser(x.id) === x.id; });
    } catch (e) { return []; }
  }
  function saveSpaces(list) { try { safeSet(LS_SPACES, JSON.stringify(list)); } catch (e) {} }
  function registerSpace(id, name, pin) {
    if (!id) return;
    var list = getSpaces();
    var found = null;
    for (var i = 0; i < list.length; i += 1) { if (list[i].id === id) { found = list[i]; break; } }
    if (found) {
      if (name) found.name = name;
      if (typeof pin === 'boolean') found.pin = pin;
    } else {
      list.push({ id: id, name: name || (id === DEFAULT_USER ? DEFAULT_NAME : id), pin: !!pin, createdAt: Date.now() });
    }
    saveSpaces(list);
  }
  function spaceLabel(id) {
    if (currentUser === id && doc && doc._meta && doc._meta.name) return doc._meta.name;
    if (id === DEFAULT_USER) return DEFAULT_NAME;
    var list = getSpaces();
    for (var i = 0; i < list.length; i += 1) { if (list[i].id === id && list[i].name) return list[i].name; }
    return id;
  }

  /* ------------------------------------------------------------------ *
   * data document
   * ------------------------------------------------------------------ */
  function emptyMeta() { return { name: '', pinHash: '', salt: '', pinSetAt: 0, updatedAt: 0 }; }
  function emptyDoc() { return { entries: {}, phrases: [], updatedAt: 0, _meta: emptyMeta() }; }

  function normalizeDoc(raw) {
    var d = emptyDoc();
    if (!raw || typeof raw !== 'object') return d;
    var entries = raw.entries && typeof raw.entries === 'object' ? raw.entries : {};
    Object.keys(entries).forEach(function (k) {
      var e = entries[k];
      if (!e || typeof e !== 'object') return;
      var modes = e.modes && typeof e.modes === 'object' ? e.modes : {};
      d.entries[k] = {
        date: k,
        updatedAt: Number(e.updatedAt) || 0,
        modes: {
          write: normalizeMode(modes.write, 'write'),
          phrase: normalizeMode(modes.phrase, 'phrase'),
          koe: normalizeMode(modes.koe, 'koe')
        }
      };
    });
    if (Array.isArray(raw.phrases)) {
      var seen = {};
      raw.phrases.forEach(function (p) {
        if (!p || !p.p) return;
        var key = String(p.p).toLowerCase();
        if (seen[key]) return;
        seen[key] = 1;
        d.phrases.push({ p: String(p.p), ko: String(p.ko || ''), addedAt: Number(p.addedAt) || 0, count: Number(p.count) || 1 });
      });
    }
    d.updatedAt = Number(raw.updatedAt) || 0;
    var meta = raw._meta && typeof raw._meta === 'object' ? raw._meta : {};
    d._meta = {
      name: typeof meta.name === 'string' ? meta.name : '',
      pinHash: typeof meta.pinHash === 'string' ? meta.pinHash : '',
      salt: typeof meta.salt === 'string' ? meta.salt : '',
      pinSetAt: Number(meta.pinSetAt) || 0,
      updatedAt: Number(meta.updatedAt) || 0
    };
    return d;
  }

  function normalizeMode(m, kind) {
    var o = { lines: ['', '', ''], feedback: null, ts: 0 };
    if (!m || typeof m !== 'object') return o;
    if (Array.isArray(m.lines)) {
      o.lines = [0, 1, 2].map(function (i) { return typeof m.lines[i] === 'string' ? m.lines[i] : ''; });
    }
    o.feedback = normalizeFeedback(m.feedback);
    o.ts = Number(m.ts) || 0;
    if (kind === 'phrase') {
      o.phrase = typeof m.phrase === 'string' ? m.phrase : '';
      o.phraseKo = typeof m.phraseKo === 'string' ? m.phraseKo : '';
      o.offset = Number(m.offset) || 0;
    }
    if (kind === 'koe') {
      if (Array.isArray(m.koLines)) {
        o.koLines = [0, 1, 2].map(function (i) { return typeof m.koLines[i] === 'string' ? m.koLines[i] : ''; });
      } else {
        o.koLines = ['', '', ''];
      }
      o.enLines = Array.isArray(m.enLines) ? [0, 1, 2].map(function (i) { return typeof m.enLines[i] === 'string' ? m.enLines[i] : ''; }) : ['', '', ''];
    }
    return o;
  }

  function normalizeFeedback(f) {
    if (!f || typeof f !== 'object') return null;
    var list = Array.isArray(f.corrections) ? f.corrections : [];
    return {
      encouragement: typeof f.encouragement === 'string' ? f.encouragement : '',
      corrections: list.slice(0, 3).map(function (c, idx) {
        var alts = Array.isArray(c && c.alternatives) ? c.alternatives.slice(0, 2).map(function (a) {
          return { style: String((a && a.style) || '표현'), sentence: String((a && a.sentence) || '') };
        }).filter(function (a) { return a.sentence; }) : [];
        return {
          lineNum: Number((c && c.lineNum) || (idx + 1)),
          original: String((c && c.original) || ''),
          corrected: String((c && c.corrected) || ''),
          highlightChunk: String((c && c.highlightChunk) || ''),
          explanationKo: String((c && c.explanationKo) || ''),
          alternatives: alts
        };
      }),
      ts: Number(f.ts) || 0
    };
  }

  function loadLocal() {
    try {
      var raw = safeGet(docKeyFor(currentUser));
      if (!raw) return emptyDoc();
      return normalizeDoc(JSON.parse(raw));
    } catch (e) { return emptyDoc(); }
  }

  function saveLocal() {
    doc.updatedAt = Date.now();
    try { safeSet(docKeyFor(currentUser), JSON.stringify(doc)); } catch (e) {}
  }

  function mergeDocs(a, b) {
    var out = normalizeDoc(JSON.parse(JSON.stringify(a)));
    var other = normalizeDoc(JSON.parse(JSON.stringify(b)));
    Object.keys(other.entries).forEach(function (k) {
      var mine = out.entries[k];
      var theirs = other.entries[k];
      if (!mine) { out.entries[k] = theirs; return; }
      if ((theirs.updatedAt || 0) > (mine.updatedAt || 0)) {
        mine.updatedAt = theirs.updatedAt;
      }
      MODE_ORDER.forEach(function (m) {
        var tm = theirs.modes[m];
        var mm = mine.modes[m];
        if (!tm) return;
        if ((tm.ts || 0) > (mm.ts || 0) || (isEmptyMode(mm) && !isEmptyMode(tm))) {
          mine.modes[m] = tm;
        }
      });
    });
    var byKey = {};
    out.phrases.forEach(function (p) { byKey[p.p.toLowerCase()] = p; });
    other.phrases.forEach(function (p) {
      var k = p.p.toLowerCase();
      if (!byKey[k]) { byKey[k] = p; out.phrases.push(p); }
      else {
        byKey[k].count = Math.max(byKey[k].count || 1, p.count || 1);
        byKey[k].addedAt = Math.max(byKey[k].addedAt || 0, p.addedAt || 0);
      }
    });
    out.updatedAt = Math.max(a.updatedAt || 0, b.updatedAt || 0);
    if ((other._meta.updatedAt || 0) > (out._meta.updatedAt || 0)) out._meta = other._meta;
    else if (!out._meta.name && other._meta.name) out._meta.name = other._meta.name;
    return out;
  }

  /* ------------------------------------------------------------------ *
   * current space (from ?u=, else the last one used on this device)
   * ------------------------------------------------------------------ */
  function paramUser() {
    var m = /[?&]u=([^&#]*)/.exec(location.search || '');
    if (!m) return '';
    var v = m[1].replace(/\+/g, ' ');
    try { v = decodeURIComponent(v); } catch (e) {}
    return normUser(v);
  }
  var currentUser = (function () {
    var fromUrl = paramUser();
    if (fromUrl) { safeSet(LS_USER, fromUrl); return fromUrl; }
    var saved = normUser(safeGet(LS_USER) || '');
    return saved || DEFAULT_USER;
  })();
  registerSpace(DEFAULT_USER, DEFAULT_NAME);
  if (currentUser !== DEFAULT_USER) registerSpace(currentUser, currentUser);

  var doc = loadLocal();

  var view = {
    date: todayStr(),
    weekStart: startOfWeek(new Date()),
    tab: 'write',
    retrieve: false,
    rate: parseFloat(safeGet(LS_RATE) || '1') || 1
  };
  var savedTab = safeGet(LS_TAB);
  if (savedTab && MODE_LABEL[savedTab]) view.tab = savedTab;

  function entryOf(dateStr, create) {
    if (!doc.entries[dateStr] && create) {
      doc.entries[dateStr] = {
        date: dateStr,
        updatedAt: Date.now(),
        modes: { write: normalizeMode(null, 'write'), phrase: normalizeMode(null, 'phrase'), koe: normalizeMode(null, 'koe') }
      };
    }
    return doc.entries[dateStr];
  }

  function isEmptyMode(m) {
    if (!m) return true;
    var lines = (m.lines || []).filter(function (x) { return String(x).trim(); });
    var kos = (m.koLines || []).filter(function (x) { return String(x).trim(); });
    return !lines.length && !kos.length;
  }

  function entryHasContent(e) {
    if (!e) return false;
    return MODE_ORDER.some(function (m) {
      var mm = e.modes && e.modes[m];
      if (!mm) return false;
      if ((mm.lines || []).some(function (x) { return String(x).trim(); })) return true;
      if ((mm.koLines || []).some(function (x) { return String(x).trim(); })) return true;
      return false;
    });
  }

  function computeStreak() {
    var day = new Date();
    if (!entryHasContent(doc.entries[ymd(day)])) day = addDays(day, -1);
    var n = 0;
    while (n < 4000 && entryHasContent(doc.entries[ymd(day)])) { n += 1; day = addDays(day, -1); }
    return n;
  }

  /* ------------------------------------------------------------------ *
   * cloud (Supabase, same row pattern as jisuh-blast)
   * ------------------------------------------------------------------ */
  function sbHeaders(extra) {
    var h = { apikey: SB_KEY, Authorization: 'Bearer ' + SB_KEY, Accept: 'application/json' };
    if (extra) Object.keys(extra).forEach(function (k) { h[k] = extra[k]; });
    return h;
  }
  function sbFetch(url, opts) {
    var ctrl = null;
    opts = opts || {};
    try { if (window.AbortController) { ctrl = new AbortController(); opts.signal = ctrl.signal; } } catch (e) {}
    var p = fetch(url, opts);
    if (!ctrl) return p;
    return new Promise(function (resolve, reject) {
      var t = setTimeout(function () { try { ctrl.abort(); } catch (e) {} reject(new Error('timeout')); }, 9000);
      p.then(function (v) { clearTimeout(t); resolve(v); }, function (e) { clearTimeout(t); reject(e); });
    });
  }
  function cloudRead(uid) {
    var url = SB_URL + '/rest/v1/fridges?id=eq.' + encodeURIComponent(rowIdFor(uid || currentUser)) + '&select=sections';
    return sbFetch(url, { method: 'GET', cache: 'no-store', headers: sbHeaders() }).then(function (res) {
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return res.json();
    }).then(function (rows) {
      if (!Array.isArray(rows) || !rows.length) return null;
      var sec = rows[0] && rows[0].sections;
      return sec && typeof sec === 'object' ? normalizeDoc(sec) : null;
    });
  }
  function cloudWrite(uid, d) {
    uid = uid || currentUser;
    d = d || doc;
    var url = SB_URL + '/rest/v1/fridges?on_conflict=id';
    var payload = {
      id: rowIdFor(uid),
      sections: { entries: d.entries, phrases: d.phrases, updatedAt: d.updatedAt, _meta: d._meta, app: 'three-lines' },
      updated_at: new Date().toISOString()
    };
    return sbFetch(url, {
      method: 'POST',
      cache: 'no-store',
      headers: sbHeaders({ 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' }),
      body: JSON.stringify(payload)
    }).then(function (res) {
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return true;
    });
  }

  function setSync(state, text) {
    var map = { ok: 'ok', busy: 'warn', off: 'off', idle: '' };
    ['#syncDot', '#setSyncDot'].forEach(function (sel) {
      var el = $(sel);
      if (el) el.className = 'dot-status ' + (map[state] || '');
    });
    var t1 = $('#syncText'); if (t1) t1.textContent = text;
    var t2 = $('#setSyncText'); if (t2) t2.textContent = text;
  }

  var cloudFailed = false;
  function pushCloud(silent) {
    if (needsLock()) return Promise.resolve();
    setSync('busy', '동기화 중…');
    return cloudRead().catch(function () { return null; }).then(function (remote) {
      // merge first so a newer entry written on another device is never overwritten
      if (remote) {
        var merged = mergeDocs(doc, remote);
        if (JSON.stringify(merged.entries) !== JSON.stringify(doc.entries) ||
            JSON.stringify(merged.phrases) !== JSON.stringify(doc.phrases)) {
          doc = merged;
          saveLocal();
          if (needsLock()) { applyLock(true); return; }
          refreshAll();
        }
      }
      return cloudWrite();
    }).then(function () {
      cloudFailed = false;
      setSync('ok', '동기화됨 · ' + new Date().toTimeString().slice(0, 5));
      if (!silent) toast('클라우드에 저장했습니다');
    }).catch(function () {
      cloudFailed = true;
      setSync('off', '오프라인 저장 (이 기기에만 보관 중)');
      if (!silent) toast('클라우드 저장 실패 — 이 기기에 저장했습니다');
    });
  }

  function pullCloud() {
    if (needsLock()) return Promise.resolve();
    setSync('busy', '불러오는 중…');
    return cloudRead().then(function (remote) {
      if (remote) {
        if (remote._meta && remote._meta.clearedAt && remote._meta.clearedAt > (doc.updatedAt || 0)) {
          doc = normalizeDoc(remote);
        } else {
          doc = mergeDocs(doc, remote);
        }
        saveLocal();
        if (needsLock()) { applyLock(true); return; }
        if (doc._meta.name) registerSpace(currentUser, doc._meta.name, hasPin(doc));
        renderIdentity();
        renderProfileList();
        refreshAll(true);
      }
      setSync('ok', '동기화됨 · ' + new Date().toTimeString().slice(0, 5));
      // push merged doc back so both sides converge (only when we actually have data)
      if (Object.keys(doc.entries).length) return cloudWrite().catch(function () {});
    }).catch(function () {
      setSync('off', '오프라인 모드 (이 기기에만 보관)');
    });
  }

  /* ------------------------------------------------------------------ *
   * week strip
   * ------------------------------------------------------------------ */
  function renderWeek(direction) {
    var strip = $('#weekStrip');
    if (!strip) return;
    var html = '';
    var today = todayStr();
    var todayMonth = new Date().getMonth();
    for (var i = 0; i < 7; i += 1) {
      var d = addDays(view.weekStart, i);
      var ds = ymd(d);
      var cls = ['day'];
      if (d.getMonth() !== todayMonth) cls.push('other-month');
      if (ds > today) cls.push('future');
      if (ds === today) cls.push('today');
      if (ds === view.date) cls.push('selected');
      if (entryHasContent(doc.entries[ds])) cls.push('has-entry');
      html += '<button class="' + cls.join(' ') + '" data-date="' + ds + '" aria-label="' + esc(prettyDate(ds)) + '">' +
        '<span class="wd">' + WD[i] + '</span>' +
        '<span class="num">' + d.getDate() + '</span>' +
        '<span class="dot"></span>' +
        '</button>';
    }
    strip.innerHTML = html;

    if (direction) {
      strip.classList.remove('slide-next', 'slide-prev');
      void strip.offsetWidth;
      strip.classList.add(direction === 'next' ? 'slide-next' : 'slide-prev');
    }

    var note = $('#viewingNote');
    var btn = $('#todayBtn');
    if (view.date === today) {
      note.classList.remove('show');
      btn.classList.remove('show');
    } else {
      var diff = Math.round((parseYmd(today) - parseYmd(view.date)) / 86400000);
      note.textContent = diff > 0 ? diff + '일 전 기록' : '아직 오지 않은 날';
      note.classList.add('show');
      btn.classList.add('show');
    }
  }

  function gotoDate(ds) {
    view.date = ds;
    view.weekStart = startOfWeek(parseYmd(ds));
    renderWeek();
    syncInputs();
    renderFeedback(view.tab);
    updateStreak();
  }

  function shiftWeek(dir) {
    view.weekStart = addDays(view.weekStart, dir * 7);
    renderWeek(dir > 0 ? 'next' : 'prev');
  }

  /* ------------------------------------------------------------------ *
   * prompts
   * ------------------------------------------------------------------ */
  function dailyPrompt() {
    return WRITE_PROMPTS[Math.abs(dayIndex(view.date)) % WRITE_PROMPTS.length];
  }

  function phraseFor(dateStr, offset) {
    var idx = (Math.abs(dayIndex(dateStr)) + (offset || 0)) % EXPR.length;
    if (idx < 0) idx += EXPR.length;
    return EXPR[idx];
  }

  function currentPhrase() {
    var e = entryOf(view.date, false);
    var m = e && e.modes && e.modes.phrase;
    if (m && m.phrase) {
      for (var i = 0; i < EXPR.length; i += 1) {
        if (EXPR[i].p.toLowerCase() === String(m.phrase).toLowerCase()) return { expr: EXPR[i], offset: m.offset || 0 };
      }
      return { expr: { p: m.phrase, ko: m.phraseKo || '' }, offset: 0 };
    }
    return { expr: phraseFor(view.date, m ? m.offset || 0 : 0), offset: (m && m.offset) || 0 };
  }

  function renderPrompts() {
    var wp = dailyPrompt();
    $('#writePromptMain').textContent = wp.en;
    $('#writePromptSub').textContent = wp.ko + ' · 세 문장이면 충분해요.';

    var cur = currentPhrase();
    var main = $('#phraseMain');
    main.innerHTML = esc(cur.expr.p) + (cur.expr.ko ? ' <span class="ko">(' + esc(cur.expr.ko) + ')</span>' : '');
    var isSaved = doc.phrases.some(function (x) { return x.p.toLowerCase() === cur.expr.p.toLowerCase(); });
    var star = $('#savePhrase');
    star.classList.toggle('on', isSaved);
    star.textContent = isSaved ? '★ 표현장에 있음' : '☆ 표현장에 저장';
    ['#p-l1', '#p-l2', '#p-l3'].forEach(function (sel, i) {
      var el = $(sel);
      if (el) el.placeholder = 'Use “' + cur.expr.p + '” in your own words.';
    });
  }

  /* ------------------------------------------------------------------ *
   * inputs
   * ------------------------------------------------------------------ */
  var INPUT_IDS = {
    write: ['#w-l1', '#w-l2', '#w-l3'],
    phrase: ['#p-l1', '#p-l2', '#p-l3'],
    koe: ['#k-l1', '#k-l2', '#k-l3'],
    koeEn: ['#e-l1', '#e-l2', '#e-l3']
  };

  function readMode(mode) {
    var lines = INPUT_IDS[mode].map(function (sel) { return ($(sel) || {}).value || ''; });
    return lines.map(function (s) { return s.replace(/\s+$/, ''); });
  }

  function syncInputs() {
    var e = entryOf(view.date, false);
    var w = (e && e.modes.write) || { lines: ['', '', ''] };
    var p = (e && e.modes.phrase) || { lines: ['', '', ''] };
    var k = (e && e.modes.koe) || { koLines: ['', '', ''], enLines: ['', '', ''] };

    INPUT_IDS.write.forEach(function (sel, i) { var el = $(sel); if (el) el.value = w.lines[i] || ''; });
    INPUT_IDS.phrase.forEach(function (sel, i) { var el = $(sel); if (el) el.value = p.lines[i] || ''; });
    INPUT_IDS.koe.forEach(function (sel, i) { var el = $(sel); if (el) el.value = (k.koLines && k.koLines[i]) || ''; });
    INPUT_IDS.koeEn.forEach(function (sel, i) { var el = $(sel); if (el) el.value = (k.enLines && k.enLines[i]) || ''; });

    $$('textarea.line-input').forEach(autoGrow);
    renderPrompts();
    if (k.enLines && k.enLines.some(function (x) { return x; })) openDraft(true);
  }

  function autoGrow(el) {
    if (!el || el.tagName !== 'TEXTAREA') return;
    el.style.height = 'auto';
    el.style.height = Math.max(el.scrollHeight, 46) + 'px';
  }

  function openDraft(force) {
    var body = $('#draftBody');
    var tog = $('#draftToggle');
    if (!body || !tog) return;
    if (force) { body.classList.add('open'); tog.classList.add('open'); }
  }

  function refreshAll() {
    renderWeek();
    updateStreak();
    var active = document.activeElement;
    var typing = active && /^(INPUT|TEXTAREA)$/.test(active.tagName);
    if (!typing) syncInputs();
    renderFeedback(view.tab);
    renderReview();
  }

  var commitDraft = debounce(function (mode) {
    commitMode(mode, { keepFeedback: true });
    saveLocal();
    renderWeek();
    updateStreak();
  }, 550);

  function commitMode(mode, opts) {
    opts = opts || {};
    var e = entryOf(view.date, true);
    var m = e.modes[mode];
    if (!m) { m = normalizeMode(null, mode); e.modes[mode] = m; }
    if (mode === 'koe') {
      m.koLines = readMode('koe');
      m.enLines = readMode('koeEn');
    } else {
      m.lines = readMode(mode);
    }
    if (mode === 'phrase' && !m.phrase) {
      var cur = currentPhrase();
      m.phrase = cur.expr.p;
      m.phraseKo = cur.expr.ko;
      m.offset = cur.offset;
    }
    m.ts = Date.now();
    e.updatedAt = Date.now();
    if (!opts.keepFeedback) {
      // nothing
    }
    return e;
  }

  /* ------------------------------------------------------------------ *
   * feedback rendering
   * ------------------------------------------------------------------ */
  function highlightHTML(sentence, chunk, masked) {
    var s = String(sentence || '');
    var c = String(chunk || '');
    if (!c) return esc(s);
    var i = s.toLowerCase().indexOf(c.toLowerCase());
    if (i < 0) return esc(s);
    var before = s.slice(0, i);
    var mid = s.slice(i, i + c.length);
    var after = s.slice(i + c.length);
    return esc(before) + '<mark class="pill' + (masked ? ' masked' : '') + '">' + esc(mid) + '</mark>' + esc(after);
  }

  function speakerSVG() {
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5 6 9H3v6h3l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M18.5 5.5a9 9 0 0 1 0 13"/></svg>';
  }

  function feedbackHTML(fb, mode) {
    if (!fb || !fb.corrections || !fb.corrections.length) return '';
    var masked = view.retrieve;
    var rows = '';
    fb.corrections.forEach(function (c, i) {
      var text = c.corrected || c.original;
      var num = c.lineNum || (i + 1);
      var altsHTML = '';
      if (Array.isArray(c.alternatives) && c.alternatives.length) {
        altsHTML = '<div class="fb-alts">' + c.alternatives.map(function (a) {
          return '<div class="fb-alt">' +
            '<span class="fb-alt-tag">' + esc(a.style || '표현') + '</span>' +
            '<span class="fb-alt-text">' + esc(a.sentence) + '</span>' +
            '<button class="tts-btn" data-speak="' + esc(a.sentence) + '" aria-label="듣기">' + speakerSVG() + '</button>' +
          '</div>';
        }).join('') + '</div>';
      }
      var origHTML = c.original
        ? '<p class="fb-orig"><span class="fb-orig-tag">내 글</span>' + esc(c.original) + '</p>'
        : '';
      rows += '<li class="fb-item">' +
        origHTML +
        '<div class="fb-line">' +
          '<span class="fb-num">' + num + '.</span>' +
          '<p class="fb-sentence">' + highlightHTML(text, c.highlightChunk, masked) + '</p>' +
          '<button class="tts-btn" data-speak="' + esc(text) + '" aria-label="듣기">' + speakerSVG() + '</button>' +
        '</div>' +
        (c.explanationKo ? '<p class="fb-explain ko">' + esc(c.explanationKo) + '</p>' : '') +
        altsHTML +
      '</li>';
    });

    return '<div class="fb">' +
      '<div class="fb-head"><span class="mark">✳</span><span class="t">Claude AI Feedback</span></div>' +
      (fb.encouragement ? '<p class="fb-enc">' + esc(fb.encouragement) + '</p>' : '') +
      '<ol class="fb-list">' + rows + '</ol>' +
      '<div class="playall">' +
        '<button class="playall-btn" data-playall="' + esc(mode) + '">' + speakerSVG() + ' Play all 3 lines</button>' +
        '<button class="rate-btn ' + (view.rate < 1 ? 'on' : '') + '" data-rate-toggle="1">0.85× slow</button>' +
      '</div>' +
      '<div class="fb-foot">' +
        '<button class="retrieve-toggle ' + (view.retrieve ? 'on' : '') + '" data-retrieve="toggle">' +
          '<span class="ico"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' +
          '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="2.6"/></svg></span>' +
          '<span>' + (view.retrieve ? 'Reveal memory' : 'Hide Retrieve memory') +
          '<span class="sub">' + (view.retrieve ? '노란 칸을 눌러 확인' : '가리기 암기') + '</span></span>' +
        '</button>' +
        '<button class="btn btn-primary fb-save" data-cloudsave="1">💾 Save</button>' +
      '</div>' +
      '<p class="fb-note">Claude는 지난 기록을 함께 참고해 피드백합니다. 저장하면 이 기기와 클라우드에 남습니다.</p>' +
    '</div>';
  }

  function renderFeedback(mode) {
    var host = $('#fb-' + mode);
    if (!host) return;
    var e = entryOf(view.date, false);
    var fb = e && e.modes[mode] && e.modes[mode].feedback;
    host.innerHTML = fb ? feedbackHTML(fb, mode) : '';
  }

  /* ------------------------------------------------------------------ *
   * TTS
   * ------------------------------------------------------------------ */
  var voices = [];
  function loadVoices() {
    if (!('speechSynthesis' in window)) return;
    var all = window.speechSynthesis.getVoices() || [];
    if (all.length) voices = all;
  }
  if ('speechSynthesis' in window) {
    loadVoices();
    window.speechSynthesis.onvoiceschanged = loadVoices;
  }
  function pickVoice() {
    if (!voices.length) loadVoices();
    var pref = ['Samantha', 'Google US English', 'Allison', 'Ava', 'Aria', 'Jenny', 'Alex'];
    for (var i = 0; i < pref.length; i += 1) {
      for (var j = 0; j < voices.length; j += 1) {
        if (voices[j].name.indexOf(pref[i]) >= 0 && /^en/i.test(voices[j].lang)) return voices[j];
      }
    }
    for (var k = 0; k < voices.length; k += 1) {
      if (/^en[-_]US/i.test(voices[k].lang)) return voices[k];
    }
    for (var m = 0; m < voices.length; m += 1) {
      if (/^en/i.test(voices[m].lang)) return voices[m];
    }
    return null;
  }
  function pickVoiceFor(text) {
    var isKo = /[\uac00-\ud7a3]/.test(String(text || ''));
    if (!isKo) return pickVoice();
    if (!voices.length) loadVoices();
    for (var i = 0; i < voices.length; i += 1) {
      if (/^ko/i.test(voices[i].lang)) return voices[i];
    }
    return pickVoice();
  }

  function speak(text, btn, rate) {
    if (!('speechSynthesis' in window) || !text) {
      toast('이 브라우저에서는 음성 재생을 지원하지 않습니다');
      return;
    }
    window.speechSynthesis.cancel();
    var u = new SpeechSynthesisUtterance(String(text));
    var v = pickVoiceFor(text);
    if (v) { u.voice = v; u.lang = v.lang; } else { u.lang = /[\uac00-\ud7a3]/.test(String(text)) ? 'ko-KR' : 'en-US'; }
    u.rate = rate || view.rate || 1;
    u.pitch = 1;
    if (btn) {
      $$('.tts-btn.playing, .playall-btn.playing').forEach(function (b) { b.classList.remove('playing'); });
      btn.classList.add('playing');
      u.onend = function () { btn.classList.remove('playing'); };
      u.onerror = function () { btn.classList.remove('playing'); };
    }
    window.speechSynthesis.speak(u);
  }
  function speakAll(mode) {
    var e = entryOf(view.date, false);
    var fb = e && e.modes[mode] && e.modes[mode].feedback;
    var lines = fb && fb.corrections ? fb.corrections.map(function (c) { return c.corrected; }).filter(Boolean) : [];
    if (!lines.length) {
      var src = mode === 'koe' ? readMode('koe') : readMode(mode);
      lines = src.filter(Boolean);
    }
    if (!lines.length) { toast('먼저 세 줄을 써 주세요'); return; }
    if (!('speechSynthesis' in window)) { toast('음성 재생을 지원하지 않는 브라우저입니다'); return; }
    window.speechSynthesis.cancel();
    var i = 0;
    function next() {
      if (i >= lines.length) return;
      var v = pickVoiceFor(lines[i]);
      var u = new SpeechSynthesisUtterance(String(lines[i]));
      if (v) { u.voice = v; u.lang = v.lang; } else { u.lang = /[\uac00-\ud7a3]/.test(String(lines[i])) ? 'ko-KR' : 'en-US'; }
      u.rate = view.rate || 1;
      u.onend = function () { i += 1; setTimeout(next, 260); };
      u.onerror = function () { i += 1; setTimeout(next, 120); };
      window.speechSynthesis.speak(u);
    }
    next();
  }

  /* ------------------------------------------------------------------ *
   * Claude API
   * ------------------------------------------------------------------ */
  function getApiKey() { return (safeGet(LS_KEY) || '').trim(); }

  function historyFor(dateStr) {
    var out = [];
    var d = parseYmd(dateStr);
    for (var i = 0; i < 3; i += 1) {
      d = addDays(d, -1);
      var ds = ymd(d);
      var e = doc.entries[ds];
      if (!e) continue;
      var lines = null;
      MODE_ORDER.some(function (m) {
        var mm = e.modes[m];
        if (mm && mm.feedback && mm.feedback.corrections && mm.feedback.corrections.length) {
          lines = mm.feedback.corrections.map(function (c) { return c.corrected; });
          return true;
        }
        if (mm && (mm.lines || []).some(function (x) { return String(x).trim(); })) {
          lines = mm.lines.filter(Boolean);
          return true;
        }
        return false;
      });
      if (lines && lines.length) out.push({ date: ds, lines: lines });
    }
    return out;
  }

  function setBusy(btn, busy) {
    if (!btn) return;
    if (busy) {
      if (!btn.dataset.html) btn.dataset.html = btn.innerHTML;
      btn.disabled = true;
      btn.innerHTML = '<span class="spinner"></span><span class="label">Claude가 읽고 있어요…</span>';
    } else {
      btn.disabled = false;
      btn.innerHTML = btn.dataset.html || '<span class="label">Save &amp; Feedback</span>';
    }
  }

  function promptText(mode) {
    var lines = mode === 'koe' ? readMode('koe') : readMode(mode);
    var head = 'You are my English diary coach. Give feedback on these three lines.\nReturn ONLY JSON: {"encouragement":"...","corrections":[{"original":"...","corrected":"...","highlightChunk":"...","explanationKo":"..."}]}\n- highlightChunk must be an exact substring of corrected.\n- explanationKo is one short Korean sentence.\n\n';
    if (mode === 'phrase') {
      var cur = currentPhrase();
      head = 'You are my English diary coach. I tried to use the expression "' + cur.expr.p + '" (' + cur.expr.ko + ') in each line.\n' + head.slice(head.indexOf('Return ONLY'));
    }
    var body = lines.map(function (l, i) { return 'Line ' + (i + 1) + ': ' + (l || '(empty)'); }).join('\n');
    if (mode === 'koe') {
      var draft = readMode('koeEn');
      return 'You are my English diary coach. Translate and polish my three Korean lines into natural English.\nReturn ONLY JSON: {"encouragement":"...","corrections":[{"original":"<Korean line>","corrected":"<natural English>","highlightChunk":"...","explanationKo":"..."}]}\n\n' +
        lines.map(function (l, i) {
          return 'Korean ' + (i + 1) + ': ' + (l || '(empty)') + (draft[i] ? '  (my draft: ' + draft[i] + ')' : '');
        }).join('\n');
    }
    return head + body;
  }

  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).catch(function () { return legacyCopy(text); });
    }
    return legacyCopy(text);
  }
  function legacyCopy(text) {
    return new Promise(function (resolve, reject) {
      try {
        var ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        var ok = document.execCommand('copy');
        document.body.removeChild(ta);
        ok ? resolve() : reject(new Error('copy failed'));
      } catch (e) { reject(e); }
    });
  }

  function clearKeyNotice(mode) {
    var host = $('#fb-' + mode);
    var n = host && host.querySelector('.notice');
    if (n) n.remove();
  }

  function keyNoticeHTML() {
    return '<div class="notice">' +
      '<h4>Claude API 키가 필요합니다</h4>' +
      '<p>⚙️ Settings에서 Anthropic API 키를 넣으면 피드백이 바로 옵니다. 키 없이도 아래 <b>Copy Prompt</b>로 문장을 복사해 Claude 앱에 붙여 넣고, 받은 JSON을 그대로 붙여 넣어 채울 수 있습니다.</p>' +
      '<div class="notice-actions">' +
        '<button class="chip-btn" data-open-settings="1">⚙️ Settings 열기</button>' +
        '<button class="chip-btn" data-copy-prompt="1">Copy Prompt for Claude</button>' +
        '<button class="chip-btn" data-paste-toggle="1">Claude 답 붙여넣기</button>' +
      '</div>' +
      '<div class="paste-area" data-paste-area="1">' +
        '<textarea placeholder="Claude가 준 JSON 또는 문장들을 붙여넣으세요"></textarea>' +
        '<div class="row"><button class="chip-btn on" data-paste-apply="1">적용</button></div>' +
      '</div>' +
    '</div>';
  }

  function runFeedback(mode, singleLineIdx, lineBtn) {
    clearKeyNotice(mode);
    var host = $('#fb-' + mode);
    var e0 = host && host.querySelector('.error-box');
    if (e0) e0.remove();

    var isSingle = typeof singleLineIdx === 'number' && singleLineIdx >= 0 && singleLineIdx < 3;
    var btn = isSingle && lineBtn ? lineBtn : (mode === 'write' ? $('#writeSaveBtn') : mode === 'phrase' ? $('#phraseSaveBtn') : $('#koenSaveBtn'));
    var allLines = readMode(mode === 'koe' ? 'koe' : mode);
    var lines = isSingle ? allLines.map(function (s, idx) { return idx === singleLineIdx ? s : ''; }) : allLines;
    var filled = lines.filter(function (s) { return s.trim(); });
    if (!filled.length) { toast(isSingle ? '해당 줄에 문장을 먼저 써 주세요' : '세 줄 중 최소 한 줄은 써 주세요'); return; }

    commitMode(mode);
    saveLocal();
    renderWeek();
    updateStreak();

    var payload = {
      mode: mode,
      lines: mode === 'koe' ? readMode('koeEn') : lines,
      koLines: mode === 'koe' ? lines : undefined,
      history: historyFor(view.date)
    };
    if (mode === 'phrase') {
      var cur = currentPhrase();
      payload.phrase = cur.expr.p;
      payload.phraseKo = cur.expr.ko;
    }
    var key = getApiKey();
    if (key) payload.apiKey = key;

    if (isSingle && lineBtn) {
      lineBtn.disabled = true;
      lineBtn.textContent = '체크 중…';
    } else {
      setBusy(btn, true);
    }
    fetch('/api/claude', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    }).then(function (res) {
      return res.json().then(function (j) { return { ok: res.ok, status: res.status, body: j }; });
    }).then(function (r) {
      if (isSingle && lineBtn) {
        lineBtn.disabled = false;
        lineBtn.textContent = '✨ 이 줄 체크';
      } else {
        setBusy(btn, false, mode === 'koe' ? 'Translate & Polish' : 'Save & Feedback');
      }
      var j = r.body || {};
      if (j.needsApiKey) {
        if (j.invalidKey) showKeyField(true);
        host.insertAdjacentHTML('afterbegin', keyNoticeHTML());
        setSync(cloudFailed ? 'off' : 'ok', cloudFailed ? '오프라인 저장' : '이 기기에 저장됨');
        saveLocal();
        pushCloud(true);
        return;
      }
      if (!r.ok || j.error) {
        host.insertAdjacentHTML('afterbegin', '<div class="error-box">피드백을 받지 못했습니다. ' + esc(j.detail || j.error || ('HTTP ' + r.status)) + ' — 잠시 뒤 다시 시도하거나 Copy Prompt로 Claude 앱에 붙여넣어 보세요.</div>');
        return;
      }
      var newCorrs = Array.isArray(j.corrections) ? j.corrections : [];
      var fb;
      if (isSingle) {
        var existingEntry = entryOf(view.date, false);
        var existingFb = existingEntry && existingEntry.modes[mode] && existingEntry.modes[mode].feedback;
        var merged = existingFb && Array.isArray(existingFb.corrections) ? existingFb.corrections.slice() : [];
        newCorrs.forEach(function (nc) {
          var targetNum = nc.lineNum || (singleLineIdx + 1);
          var pos = -1;
          for (var k = 0; k < merged.length; k++) {
            if ((merged[k].lineNum || (k + 1)) === targetNum) { pos = k; break; }
          }
          if (pos >= 0) merged[pos] = nc;
          else merged.push(nc);
        });
        merged.sort(function (a, b) { return (a.lineNum || 0) - (b.lineNum || 0); });
        fb = {
          encouragement: j.encouragement || (existingFb && existingFb.encouragement) || '',
          corrections: merged,
          ts: Date.now()
        };
      } else {
        fb = {
          encouragement: j.encouragement || '',
          corrections: newCorrs,
          ts: Date.now()
        };
      }
      applyFeedback(mode, fb, true);
      toast(view.retrieve ? '피드백 저장 — 노란 칸을 눌러 확인하세요' : '피드백을 저장했습니다');
    }).catch(function (err) {
      if (isSingle && lineBtn) {
        lineBtn.disabled = false;
        lineBtn.textContent = '✨ 이 줄 체크';
      } else {
        setBusy(btn, false, mode === 'koe' ? 'Translate & Polish' : 'Save & Feedback');
      }
      host.insertAdjacentHTML('afterbegin', '<div class="error-box">네트워크 오류로 피드백을 받지 못했습니다 (' + esc(String(err && err.message || err)) + '). 이 기기에는 저장해 두었습니다.</div>');
      saveLocal();
    });
  }

  function applyFeedback(mode, fb, push) {
    var e = entryOf(view.date, true);
    var m = e.modes[mode] || (e.modes[mode] = normalizeMode(null, mode));
    m.feedback = normalizeFeedback(fb);
    if (!m.feedback) return;
    m.feedback.ts = Date.now();
    m.ts = Date.now();
    e.updatedAt = Date.now();
    if (mode === 'phrase') {
      var cur = currentPhrase();
      m.phrase = cur.expr.p;
      m.phraseKo = cur.expr.ko;
      m.offset = cur.offset;
      addVault(cur.expr.p, cur.expr.ko);
    }
    saveLocal();
    renderFeedback(mode);
    renderWeek();
    updateStreak();
    renderReview();
    if (push) pushCloud(true);
  }

  /* ------------------------------------------------------------------ *
   * expression vault
   * ------------------------------------------------------------------ */
  function addVault(p, ko) {
    if (!p) return;
    var found = null;
    for (var i = 0; i < doc.phrases.length; i += 1) {
      if (doc.phrases[i].p.toLowerCase() === String(p).toLowerCase()) { found = doc.phrases[i]; break; }
    }
    if (found) {
      found.count = (found.count || 1) + 1;
      found.lastUsed = Date.now();
      if (ko && !found.ko) found.ko = ko;
    } else {
      doc.phrases.push({ p: p, ko: ko || '', addedAt: Date.now(), count: 1, lastUsed: Date.now() });
    }
    saveLocal();
  }

  /* ------------------------------------------------------------------ *
   * review
   * ------------------------------------------------------------------ */
  var reviewState = { q: '', filter: 'all' };

  function reviewEntries() {
    var rows = [];
    Object.keys(doc.entries).forEach(function (ds) {
      var e = doc.entries[ds];
      MODE_ORDER.forEach(function (mode) {
        var m = e.modes[mode];
        if (!m) return;
        var hasFeedback = m.feedback && m.feedback.corrections && m.feedback.corrections.length;
        if (isEmptyMode(m) && !hasFeedback) return;
        rows.push({ date: ds, mode: mode, m: m });
      });
    });
    rows.sort(function (a, b) {
      if (a.date !== b.date) return a.date < b.date ? 1 : -1;
      return MODE_ORDER.indexOf(a.mode) - MODE_ORDER.indexOf(b.mode);
    });

    var q = reviewState.q.trim().toLowerCase();
    return rows.filter(function (r) {
      if (reviewState.filter !== 'all' && r.mode !== reviewState.filter) return false;
      if (!q) return true;
      var hay = [r.m.phrase, r.m.phraseKo, (r.m.lines || []).join(' '), (r.m.koLines || []).join(' '), (r.m.enLines || []).join(' '), r.m.feedback ? r.m.feedback.encouragement : '', r.m.feedback && r.m.feedback.corrections ? r.m.feedback.corrections.map(function (c) { return c.corrected + ' ' + c.explanationKo; }).join(' ') : ''].join(' ').toLowerCase();
      return hay.indexOf(q) >= 0;
    });
  }

  function entryCard(row) {
    var m = row.m;
    var fb = m.feedback;
    var pairs = [];
    var src = row.mode === 'koe' ? (m.koLines || []) : (m.lines || []);
    for (var i = 0; i < 3; i += 1) {
      var c = fb && fb.corrections && fb.corrections[i];
      var corrected = c && c.corrected ? c.corrected : '';
      var original = row.mode === 'koe' ? (src[i] || '') : (c && c.original ? c.original : (src[i] || ''));
      var sentence = corrected || src[i] || (m.enLines && m.enLines[i]) || '';
      if (!sentence && !original) continue;
      pairs.push({ sentence: sentence, original: corrected && original && original !== corrected ? original : '', chunk: c ? c.highlightChunk : '' });
    }
    var linesHTML = pairs.map(function (p, idx) {
      return '<li>' +
        '<span class="n">' + (idx + 1) + '</span>' +
        '<span class="s">' + highlightHTML(p.sentence, p.chunk, view.retrieve) +
          (p.original ? '<span class="orig">' + esc(p.original) + '</span>' : '') +
        '</span>' +
        '<span class="tts-btn" data-speak="' + esc(p.sentence) + '" role="button" tabindex="0" aria-label="듣기">' + speakerSVG() + '</span>' +
      '</li>';
    }).join('');

    var phraseLine = row.mode === 'phrase' && m.phrase ? '<div class="entry-phrase">“' + esc(m.phrase) + '”' + (m.phraseKo ? ' · ' + esc(m.phraseKo) : '') + '</div>' : '';

    return '<div class="entry-card" data-date="' + row.date + '" data-mode="' + row.mode + '">' +
      '<div class="entry-top">' +
        '<span class="entry-date">' + esc(prettyDate(row.date)) + '</span>' +
        '<span class="entry-mode">' + MODE_LABEL[row.mode] + '</span>' +
      '</div>' +
      phraseLine +
      '<ul class="entry-lines">' + linesHTML + '</ul>' +
      '<div class="entry-actions">' +
        '<button class="mini-btn" data-speakall="' + row.date + '|' + row.mode + '">🔊 3줄</button>' +
        '<button class="mini-btn" data-open="' + row.date + '|' + row.mode + '">열기</button>' +
        '<button class="mini-btn danger" data-del="' + row.date + '|' + row.mode + '">삭제</button>' +
      '</div>' +
    '</div>';
  }

  function renderReview() {
    var rows = reviewEntries();
    var list = $('#reviewList');
    var count = $('#entryCount');
    if (count) count.textContent = rows.length ? rows.length + '개' : '';
    if (!rows.length) {
      list.innerHTML = '<div class="empty"><strong>아직 기록이 없습니다</strong>Write 탭에서 세 줄을 쓰고 Save를 눌러 보세요.<br>지난 날짜를 눌러 그날의 기록을 채울 수도 있습니다.</div>';
    } else {
      list.innerHTML = rows.map(entryCard).join('');
    }

    var vault = doc.phrases.slice().sort(function (a, b) { return (b.addedAt || 0) - (a.addedAt || 0); });
    var vc = $('#vaultCount');
    if (vc) vc.textContent = vault.length ? vault.length + '개 표현' : '';
    var vl = $('#vaultList');
    if (!vault.length) {
      vl.innerHTML = '<div class="empty" style="padding:18px 14px"><strong>표현장이 비어 있습니다</strong>Phrase 탭에서 표현을 쓰고 저장하면 여기에 쌓입니다.</div>';
    } else {
      vl.innerHTML = vault.map(function (v) {
        return '<div class="vault-item">' +
          '<span class="star">★</span>' +
          '<div class="v-main"><div class="v-p">' + esc(v.p) + '</div><div class="v-ko">' + esc(v.ko || '') + '</div>' +
          '<div class="v-meta">' + (v.count > 1 ? v.count + '회 · ' : '') + (v.addedAt ? shortDate(ymd(new Date(v.addedAt))) : '') + '</div></div>' +
          '<button class="mini-btn" data-speak="' + esc(v.p) + '">🔊</button>' +
        '</div>';
      }).join('');
    }
  }

  /* ------------------------------------------------------------------ *
   * streak / header
   * ------------------------------------------------------------------ */
  function updateStreak() {
    var n = computeStreak();
    var badge = $('#streakBadge');
    badge.classList.toggle('zero', n === 0);
    $('#streakText').textContent = n + '-day streak';
  }

  /* ------------------------------------------------------------------ *
   * space identity · PIN lock · switching
   *   pin is stored only as SHA-256(salt + ':' + pin) in sections._meta
   * ------------------------------------------------------------------ */
  function sha256Hex(text) {
    if (window.crypto && window.crypto.subtle && window.crypto.subtle.digest && window.TextEncoder) {
      return window.crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(text))).then(function (buf) {
        return Array.prototype.map.call(new Uint8Array(buf), function (b) {
          return ('0' + b.toString(16)).slice(-2);
        }).join('');
      });
    }
    return Promise.resolve('w' + weakHash(String(text)));
  }
  function weakHash(s) {
    var h1 = 0x811c9dc5, h2 = 0x1000193;
    for (var i = 0; i < s.length; i += 1) {
      h1 = ((h1 ^ s.charCodeAt(i)) * 16777619) >>> 0;
      h2 = (h2 + s.charCodeAt(i) * (i + 7)) >>> 0;
    }
    return h1.toString(16) + h2.toString(16);
  }
  function newSalt() {
    var s = '';
    for (var i = 0; i < 16; i += 1) s += '0123456789abcdef'.charAt(Math.floor(Math.random() * 16));
    return s;
  }
  function pinHashFor(pin, salt) { return sha256Hex(String(salt) + ':' + String(pin)); }
  function hasPin(d) { d = d || doc; return !!(d && d._meta && d._meta.pinHash); }
  function isAuthed(uid) { return safeSGet(authKeyFor(uid || currentUser)) === '1'; }
  function needsLock() { return hasPin(doc) && !isAuthed(currentUser); }
  function isPinFormat(pin) { return /^\d{4,8}$/.test(String(pin || '')); }

  function applyLock(force) {
    var locked = typeof force === 'boolean' ? force : needsLock();
    document.body.classList.toggle('locked', locked);
    if (!locked) return;
    var nameEl = $('#lockSpace');
    if (nameEl) nameEl.textContent = spaceLabel(currentUser);
    var err = $('#pinErr'); if (err) err.textContent = '';
    var inp = $('#pinInput');
    if (inp) {
      inp.value = '';
      setTimeout(function () {
        try { if (document.body.classList.contains('locked')) inp.focus(); } catch (e) {}
      }, 140);
    }
  }

  function tryUnlock() {
    var inp = $('#pinInput');
    var err = $('#pinErr');
    if (!inp || !err) return;
    var pin = (inp.value || '').trim();
    if (!pin) { err.textContent = '비밀번호를 입력해 주세요.'; return; }
    var btn = $('#pinUnlockBtn');
    btn.disabled = true;
    pinHashFor(pin, doc._meta.salt).then(function (h) {
      btn.disabled = false;
      if (h === doc._meta.pinHash) {
        safeSSet(authKeyFor(currentUser), '1');
        inp.value = '';
        err.textContent = '';
        applyLock(false);
        setTab(view.tab, true);
        refreshAll();
        pullCloud();
        toast('열었습니다');
      } else {
        err.textContent = '비밀번호가 맞지 않습니다.';
        var box = $('#lockBox');
        if (box) {
          box.classList.remove('shake');
          void box.offsetWidth;
          box.classList.add('shake');
        }
        inp.value = '';
        try { inp.focus(); } catch (e) {}
      }
    }).catch(function () {
      btn.disabled = false;
      err.textContent = '확인하지 못했습니다. 다시 시도해 주세요.';
    });
  }

  function renderIdentity() {
    var label = spaceLabel(currentUser);
    var nm = $('#userChipName'); if (nm) nm.textContent = label;
    var av = $('#userChipAvatar'); if (av) av.textContent = String(label || '?').charAt(0);
    var lb = $('#lockBtn'); if (lb) lb.hidden = !hasPin(doc);
    var rid = $('#rowIdLabel'); if (rid) rid.textContent = rowIdFor(currentUser);
    var sn = $('#setSpaceName'); if (sn) sn.textContent = label;
    document.title = currentUser === DEFAULT_USER ? 'Three Lines — 3줄 영어일기' : 'Three Lines — ' + label;
  }

  function renderProfileList() {
    var host = $('#profileList');
    if (!host) return;
    var list = getSpaces().slice();
    var seen = {};
    list.forEach(function (s) { seen[s.id] = 1; });
    if (!seen[DEFAULT_USER]) list.unshift({ id: DEFAULT_USER, name: DEFAULT_NAME });
    if (!seen[currentUser]) list.push({ id: currentUser, name: spaceLabel(currentUser) });
    list.sort(function (a, b) {
      if (a.id === DEFAULT_USER) return -1;
      if (b.id === DEFAULT_USER) return 1;
      return 0;
    });
    host.innerHTML = list.map(function (s) {
      var cur = s.id === currentUser;
      var label = cur ? spaceLabel(currentUser) : (s.name || s.id);
      var initial = String(label || '?').charAt(0);
      var pin = (cur ? hasPin(doc) : !!s.pin) ? ' <span class="p-lock">🔒</span>' : '';
      return '<div class="profile-row' + (cur ? ' current' : '') + '">' +
        '<button class="p-switch" data-switch="' + esc(s.id) + '">' +
          '<span class="avatar">' + esc(initial) + '</span>' +
          '<span class="p-main"><span class="p-name">' + esc(label) + pin + '</span>' +
          '<span class="p-id">' + (s.id === DEFAULT_USER ? '기본 공간' : '@' + esc(s.id)) + (cur ? ' · 지금' : '') + '</span></span>' +
        '</button>' +
        '<button class="p-copy" data-copylink="' + esc(s.id) + '" aria-label="초대 링크 복사">🔗</button>' +
      '</div>';
    }).join('');
  }

  function openProfile() {
    renderProfileList();
    var lp = $('#newSpaceLink'); if (lp) lp.textContent = '';
    $('#profileModal').classList.add('open');
  }
  function closeProfile() { $('#profileModal').classList.remove('open'); }

  function switchUser(userId) {
    userId = userId === DEFAULT_USER ? DEFAULT_USER : normUser(userId);
    if (!userId) return;
    if (userId === currentUser) { applyLock(); renderProfileList(); return; }
    var prevUser = currentUser;
    try { commitMode(view.tab === 'review' ? 'write' : view.tab); } catch (e) {}
    saveLocal();
    var prevDoc = doc;
    cloudWrite(prevUser, prevDoc).catch(function () {});

    currentUser = userId;
    safeSet(LS_USER, userId);
    doc = loadLocal();
    registerSpace(userId, doc._meta.name || (userId === DEFAULT_USER ? DEFAULT_NAME : userId));

    view.date = todayStr();
    view.weekStart = startOfWeek(new Date());
    view.retrieve = false;
    reviewState.q = '';
    reviewState.filter = 'all';
    var rs = $('#reviewSearch'); if (rs) rs.value = '';
    $$('#reviewFilters [data-filter]').forEach(function (b) { b.classList.toggle('on', b.dataset.filter === 'all'); });
    try { history.replaceState(null, '', linkFor(userId)); } catch (e) {}

    renderIdentity();
    renderProfileList();
    applyLock();
    if (needsLock()) { setSync('idle', '잠금 — 비밀번호를 입력하면 동기화합니다'); return; }
    refreshAll();
    pullCloud();
  }

  function previewNewLink() {
    var el = $('#newSpaceLink');
    if (!el) return;
    var id = normUser(($('#newSpaceName').value || '').trim());
    el.textContent = id && id !== DEFAULT_USER ? linkFor(id) : '';
  }

  function createSpace() {
    var rawName = ($('#newSpaceName').value || '').trim();
    var id = normUser(rawName);
    var pin = ($('#newSpacePin').value || '').trim();
    if (!id) { toast('공간 이름을 먼저 넣어 주세요'); return; }
    if (id === DEFAULT_USER) { toast('다른 이름을 써 주세요'); return; }
    if (!isPinFormat(pin)) { toast('비밀번호는 숫자 4자리로 정해 주세요'); return; }
    var name = rawName.replace(/\s+/g, ' ').slice(0, 20);
    var btn = $('#createSpaceBtn');
    btn.disabled = true;
    var salt = newSalt();
    pinHashFor(pin, salt).then(function (h) {
      return cloudRead(id).then(function (remote) { return { remote: remote, hash: h }; });
    }).then(function (r) {
      btn.disabled = false;
      $('#newSpaceName').value = '';
      $('#newSpacePin').value = '';
      var lp = $('#newSpaceLink'); if (lp) lp.textContent = '';
      if (r.remote) {
        var rn = (r.remote._meta && r.remote._meta.name) || name;
        registerSpace(id, rn, !!r.remote._meta.pinHash);
        try { safeSet(docKeyFor(id), JSON.stringify(r.remote)); } catch (e) {}
        closeProfile();
        switchUser(id);
        toast('이미 있는 공간입니다 — 그 공간으로 이동합니다');
        return;
      }
      var d = emptyDoc();
      d._meta = { name: name, pinHash: r.hash, salt: salt, pinSetAt: Date.now(), updatedAt: Date.now() };
      d.updatedAt = Date.now();
      try { safeSet(docKeyFor(id), JSON.stringify(d)); } catch (e) {}
      registerSpace(id, name, true);
      safeSSet(authKeyFor(id), '1');
      cloudWrite(id, d).catch(function () {
        toast('공간은 만들었지만 클라우드에 저장하지 못했습니다 — 연결을 확인해 주세요');
      });
      var msg = 'Three Lines — 3줄 영어일기\n' + name + ' 공간입니다.\n' + linkFor(id) + '\n비밀번호: ' + pin;
      copyText(msg).then(function () {
        toast(name + ' 공간을 만들고 초대 메시지를 복사했습니다');
      }).catch(function () {
        toast(name + ' 공간을 만들었습니다 — 링크는 아래에서 복사할 수 있어요');
      });
      closeProfile();
      switchUser(id);
    }).catch(function () {
      btn.disabled = false;
      toast('공간을 만들지 못했습니다 — 연결을 확인해 주세요');
    });
  }

  function renderPinBlock() {
    var txt = $('#pinStateText');
    if (!txt) return;
    var on = hasPin(doc);
    txt.textContent = on
      ? '이 공간은 비밀번호로 잠겨 있습니다.' + (doc._meta.pinSetAt ? ' (' + shortDate(ymd(new Date(doc._meta.pinSetAt))) + ' 설정)' : '')
      : '잠금 없음 — 이 공간은 비밀번호 없이 열립니다.';
    var cur = $('#pinCurrent'); if (cur) { cur.hidden = !on; cur.value = ''; }
    var np = $('#pinNew'); if (np) np.value = '';
    var nc = $('#pinConfirm'); if (nc) nc.value = '';
    var save = $('#pinSaveBtn'); if (save) save.textContent = on ? 'PIN 변경' : 'PIN 설정';
    var rem = $('#pinRemoveBtn'); if (rem) rem.hidden = !on;
  }

  function savePin() {
    var on = hasPin(doc);
    var curPin = ($('#pinCurrent').value || '').trim();
    var pin = ($('#pinNew').value || '').trim();
    var pin2 = ($('#pinConfirm').value || '').trim();
    if (!isPinFormat(pin)) { toast('새 비밀번호는 숫자 4자리로 정해 주세요'); return; }
    if (pin !== pin2) { toast('두 번 입력한 비밀번호가 서로 다릅니다'); return; }
    var check = on ? pinHashFor(curPin, doc._meta.salt).then(function (h) { return h === doc._meta.pinHash; }) : Promise.resolve(true);
    check.then(function (ok) {
      if (!ok) { toast('현재 비밀번호가 맞지 않습니다'); return; }
      var salt = newSalt();
      return pinHashFor(pin, salt).then(function (h) {
        doc._meta.pinHash = h;
        doc._meta.salt = salt;
        doc._meta.pinSetAt = Date.now();
        doc._meta.updatedAt = Date.now();
        doc.updatedAt = Date.now();
        saveLocal();
        safeSSet(authKeyFor(currentUser), '1');
        registerSpace(currentUser, spaceLabel(currentUser), true);
        renderIdentity();
        renderProfileList();
        renderPinBlock();
        cloudWrite().catch(function () {});
        toast(on ? '비밀번호를 바꿨습니다' : '이 공간에 비밀번호를 설정했습니다');
      });
    });
  }

  function removePin() {
    if (!hasPin(doc)) return;
    var curPin = ($('#pinCurrent').value || '').trim();
    pinHashFor(curPin, doc._meta.salt).then(function (h) {
      if (h !== doc._meta.pinHash) { toast('현재 비밀번호가 맞지 않습니다'); return; }
      doc._meta.pinHash = '';
      doc._meta.salt = '';
      doc._meta.pinSetAt = 0;
      doc._meta.updatedAt = Date.now();
      doc.updatedAt = Date.now();
      saveLocal();
      safeSDelete(currentUser);
      registerSpace(currentUser, spaceLabel(currentUser), false);
      renderIdentity();
      renderProfileList();
      renderPinBlock();
      cloudWrite().catch(function () {});
      toast('잠금을 해제했습니다');
    });
  }
  function safeSDelete(uid) { safeSDel(authKeyFor(uid)); }

  /* ------------------------------------------------------------------ *
   * tabs
   * ------------------------------------------------------------------ */
  function setTab(tab, noScroll) {
    view.tab = tab;
    safeSet(LS_TAB, tab);
    $$('.tab').forEach(function (b) { b.classList.toggle('active', b.dataset.tab === tab); });
    $$('.panel').forEach(function (p) { p.classList.toggle('active', p.id === 'panel-' + tab); });
    if (tab === 'review') renderReview();
    if (tab !== 'review') renderFeedback(tab);
    if (!noScroll) window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  /* ------------------------------------------------------------------ *
   * settings
   * ------------------------------------------------------------------ */
  function openSettings() {
    $('#settingsModal').classList.add('open');
    var k = getApiKey();
    var inp = $('#apiKeyInput');
    inp.value = k;
    $('#keyState').textContent = k ? '키가 저장되어 있습니다 (이 브라우저 한정).' : '저장된 키가 없습니다.';
    $$('#rateSeg button').forEach(function (b) { b.classList.toggle('on', parseFloat(b.dataset.rate) === view.rate); });
    renderPinBlock();
  }
  function closeSettings() { $('#settingsModal').classList.remove('open'); }

  function showKeyField(highlight) {
    openSettings();
    if (highlight) {
      $('#apiKeyInput').focus();
      $('#keyState').textContent = '키가 유효하지 않습니다. 다시 확인해 주세요.';
    }
  }

  /* ------------------------------------------------------------------ *
   * paste JSON from Claude
   * ------------------------------------------------------------------ */
  function parsePastedFeedback(text) {
    var s = String(text || '').trim();
    s = s.replace(/^```(?:json)?/i, '').replace(/```$/, '').trim();
    var start = s.indexOf('{');
    var end = s.lastIndexOf('}');
    if (start >= 0 && end > start) {
      try {
        var j = JSON.parse(s.slice(start, end + 1));
        if (j && j.corrections) return normalizeFeedback(j);
      } catch (e) {}
    }
    // plain sentences fallback: numbered lines
    var lines = s.split(/\n+/).map(function (l) {
      return l.replace(/^\s*(?:\d+[.)]\s*|[-•*]\s*)/, '').trim();
    }).filter(Boolean);
    if (lines.length >= 1) {
      return normalizeFeedback({
        encouragement: 'Claude의 문장을 그대로 채웠습니다. 소리 내어 세 번 읽어 보세요.',
        corrections: lines.slice(0, 3).map(function (l) { return { original: l, corrected: l, highlightChunk: '', explanationKo: '' }; })
      });
    }
    return null;
  }

  /* ------------------------------------------------------------------ *
   * wiring
   * ------------------------------------------------------------------ */
  function bootLocked() {
    cloudRead().then(function (remote) {
      if (remote) {
        doc = mergeDocs(doc, remote);
        saveLocal();
        if (doc._meta.name) registerSpace(currentUser, doc._meta.name, !!doc._meta.pinHash);
      }
      var still = needsLock();
      renderIdentity();
      renderProfileList();
      applyLock(still);
      if (!still) {
        setTab(view.tab, true);
        refreshAll();
        pullCloud();
      } else {
        setSync('idle', '잠금 — 비밀번호를 입력하면 동기화합니다');
      }
    }).catch(function () {
      setSync('off', '오프라인 모드 — 비밀번호를 입력하면 이 기기 기록을 엽니다');
    });
  }

  function init() {
    renderIdentity();
    renderProfileList();
    var locked = needsLock();
    applyLock(locked);
    if (locked) {
      setSync('idle', '잠금 — 비밀번호를 입력하면 동기화합니다');
      bootLocked();
    } else {
      renderWeek();
      syncInputs();
      updateStreak();
      setTab(view.tab, true);
      renderFeedback(view.tab);
      renderReview();
      pullCloud();
    }

    // tabs
    $$('.tab').forEach(function (b) {
      b.addEventListener('click', function () { setTab(b.dataset.tab); });
    });

    // date strip
    $('#weekStrip').addEventListener('click', function (e) {
      var btn = e.target.closest('.day');
      if (btn) gotoDate(btn.dataset.date);
    });
    $('#weekPrev').addEventListener('click', function () { shiftWeek(-1); });
    $('#weekNext').addEventListener('click', function () { shiftWeek(1); });
    $('#todayBtn').addEventListener('click', function () { gotoDate(todayStr()); });

    // swipe on the strip
    var sx = 0, sy = 0, tracking = false;
    var strip = $('#weekStrip');
    strip.addEventListener('touchstart', function (e) {
      if (e.touches.length !== 1) return;
      sx = e.touches[0].clientX; sy = e.touches[0].clientY; tracking = true;
    }, { passive: true });
    strip.addEventListener('touchmove', function (e) {
      if (!tracking) return;
      var dx = e.touches[0].clientX - sx;
      var dy = e.touches[0].clientY - sy;
      if (Math.abs(dx) > 46 && Math.abs(dx) > Math.abs(dy) * 1.4) {
        tracking = false;
        shiftWeek(dx < 0 ? 1 : -1);
      }
    }, { passive: true });
    strip.addEventListener('touchend', function () { tracking = false; }, { passive: true });

    // mouse drag (desktop preview)
    var mdx = null;
    strip.addEventListener('mousedown', function (e) { mdx = e.clientX; });
    strip.addEventListener('mouseup', function (e) {
      if (mdx == null) return;
      var d = e.clientX - mdx;
      mdx = null;
      if (Math.abs(d) > 60) shiftWeek(d < 0 ? 1 : -1);
    });

    document.addEventListener('keydown', function (e) {
      if (e.target.matches('input, textarea')) return;
      if (e.key === 'ArrowLeft') shiftWeek(-1);
      if (e.key === 'ArrowRight') shiftWeek(1);
    });

    // inputs
    INPUT_IDS.write.forEach(function (sel) { bindInput(sel, 'write'); });
    INPUT_IDS.phrase.forEach(function (sel) { bindInput(sel, 'phrase'); });
    INPUT_IDS.koe.forEach(function (sel) { bindInput(sel, 'koe'); });
    INPUT_IDS.koeEn.forEach(function (sel) { bindInput(sel, 'koe'); });

    function bindInput(sel, mode) {
      var el = $(sel);
      if (!el) return;
      el.addEventListener('input', function () {
        autoGrow(el);
        commitDraft(mode);
        var e = entryOf(view.date, false);
        var m = e && e.modes[mode];
        if (m && m.feedback) {
          // text changed after feedback — stale feedback stays visible until next run, but mark it
          var host = $('#fb-' + mode);
          if (host && !host.querySelector('.stale-note')) {
            var note = document.createElement('p');
            note.className = 'hint stale-note';
            note.textContent = '문장을 고쳤습니다. Save & Feedback을 다시 누르면 새 피드백을 받습니다.';
            host.appendChild(note);
          }
        }
      });
    }

    // save & feedback buttons
    ['write', 'phrase', 'koen'].forEach(function (key) {
      var btn = $('#' + key + 'SaveBtn');
      if (!btn) return;
      btn.addEventListener('click', function () {
        var mode = btn.dataset.mode;
        var e = entryOf(view.date, false);
        var host = $('#fb-' + mode);
        var stale = host && host.querySelector('.stale-note');
        if (stale) stale.remove();
        runFeedback(mode);
      });
    });

    $$('[data-check-line]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var parts = btn.dataset.checkLine.split('|');
        runFeedback(parts[0], Number(parts[1]), btn);
      });
    });

    // phrase controls
    $('#changePhrase').addEventListener('click', function () {
      var e = entryOf(view.date, true);
      var m = e.modes.phrase;
      m.offset = ((m.offset || 0) + 1) % EXPR.length;
      var cur = phraseFor(view.date, m.offset);
      m.phrase = cur.p;
      m.phraseKo = cur.ko;
      m.ts = Date.now();
      e.updatedAt = Date.now();
      saveLocal();
      renderPrompts();
      toast('표현을 바꿨습니다');
    });
    $('#savePhrase').addEventListener('click', function () {
      var cur = currentPhrase();
      addVault(cur.expr.p, cur.expr.ko);
      renderPrompts();
      renderReview();
      pushCloud(true);
      toast('표현장에 저장했습니다');
    });
    $('#phraseListen').addEventListener('click', function () {
      speak(currentPhrase().expr.p);
    });

    // draft toggle
    $('#draftToggle').addEventListener('click', function () {
      var open = $('#draftBody').classList.toggle('open');
      $('#draftToggle').classList.toggle('open', open);
    });

    // feedback delegation (all three hosts)
    ['write', 'phrase', 'koe'].forEach(function (mode) {
      var host = $('#fb-' + mode);
      if (!host) return;
      host.addEventListener('click', function (e) {
        var pill = e.target.closest('mark.pill.masked');
        if (pill) { pill.classList.remove('masked'); return; }

        var t = e.target.closest('[data-speak]');
        if (t) { speak(t.dataset.speak, t.classList.contains('tts-btn') ? t : null); return; }

        var all = e.target.closest('[data-playall]');
        if (all) { speakAll(all.dataset.playall); return; }

        var rate = e.target.closest('[data-rate-toggle]');
        if (rate) {
          view.rate = view.rate < 1 ? 1 : 0.85;
          safeSet(LS_RATE, String(view.rate));
          toast(view.rate < 1 ? '느리게 재생 (0.85×)' : '보통 속도 (1.0×)');
          renderFeedback(mode);
          return;
        }

        var rt = e.target.closest('[data-retrieve]');
        if (rt) {
          view.retrieve = !view.retrieve;
          renderFeedback(mode);
          if (view.tab === 'review') renderReview();
          return;
        }

        var cs = e.target.closest('[data-cloudsave]');
        if (cs) {
          commitMode(mode);
          saveLocal();
          pushCloud(false);
          return;
        }

        if (e.target.closest('[data-open-settings]')) { openSettings(); return; }
        if (e.target.closest('[data-copy-prompt]')) {
          copyText(promptText(mode)).then(function () { toast('프롬프트를 복사했습니다 — Claude 앱에 붙여넣으세요'); })
            .catch(function () { toast('복사에 실패했습니다. 길게 눌러 직접 복사해 주세요'); });
          return;
        }
        if (e.target.closest('[data-paste-toggle]')) {
          var area = host.querySelector('[data-paste-area]');
          area.classList.toggle('show');
          return;
        }
        if (e.target.closest('[data-paste-apply]')) {
          var ta = host.querySelector('[data-paste-area] textarea');
          var fb = parsePastedFeedback(ta.value);
          if (!fb) { toast('JSON을 읽지 못했습니다. 다시 확인해 주세요'); return; }
          applyFeedback(mode, fb, true);
          toast('Claude 답을 저장했습니다');
          return;
        }
      });
    });

    // review interactions
    $('#reviewSearch').addEventListener('input', debounce(function (e) {
      reviewState.q = e.target.value;
      renderReview();
    }, 180));
    $('#reviewFilters').addEventListener('click', function (e) {
      var f = e.target.closest('[data-filter]');
      if (f) {
        reviewState.filter = f.dataset.filter;
        $$('#reviewFilters [data-filter]').forEach(function (b) { b.classList.toggle('on', b === f); });
        renderReview();
        return;
      }
      if (e.target.closest('#reviewRetrieve')) {
        view.retrieve = !view.retrieve;
        $('#reviewRetrieve').classList.toggle('on', view.retrieve);
        renderReview();
        if (view.tab !== 'review') renderFeedback(view.tab);
      }
    });
    $('#reviewList').addEventListener('click', function (e) {
      var pill = e.target.closest('mark.pill.masked');
      if (pill) { pill.classList.remove('masked'); return; }
      var sp = e.target.closest('[data-speak]');
      if (sp) { speak(sp.dataset.speak, sp.classList.contains('tts-btn') ? sp : null); return; }
      var sa = e.target.closest('[data-speakall]');
      if (sa) {
        var parts = sa.dataset.speakall.split('|');
        playEntry(parts[0], parts[1]);
        return;
      }
      var op = e.target.closest('[data-open]');
      if (op) {
        var p2 = op.dataset.open.split('|');
        gotoDate(p2[0]);
        setTab(p2[1]);
        return;
      }
      var del = e.target.closest('[data-del]');
      if (del) {
        var p3 = del.dataset.del.split('|');
        if (confirm(prettyDate(p3[0]) + ' ' + MODE_LABEL[p3[1]] + ' 기록을 삭제할까요?')) {
          var e2 = doc.entries[p3[0]];
          if (e2 && e2.modes[p3[1]]) {
            e2.modes[p3[1]] = normalizeMode(null, p3[1]);
            e2.updatedAt = Date.now();
            if (!entryHasContent(e2)) delete doc.entries[p3[0]];
            saveLocal();
            renderReview();
            renderWeek();
            updateStreak();
            if (view.date === p3[0]) { syncInputs(); renderFeedback(view.tab); }
            pushCloud(true);
            toast('삭제했습니다');
          }
        }
      }
    });
    $('#vaultList').addEventListener('click', function (e) {
      var sp = e.target.closest('[data-speak]');
      if (sp) speak(sp.dataset.speak, sp.classList.contains('tts-btn') ? sp : null);
    });

    function playEntry(dateStr, mode) {
      var e = doc.entries[dateStr];
      var m = e && e.modes[mode];
      if (!m) return;
      var lines = m.feedback && m.feedback.corrections.length
        ? m.feedback.corrections.map(function (c) { return c.corrected; })
        : (mode === 'koe' ? m.koLines : m.lines);
      lines = (lines || []).filter(Boolean);
      if (!lines.length) return;
      if (!('speechSynthesis' in window)) { toast('음성 재생을 지원하지 않습니다'); return; }
      window.speechSynthesis.cancel();
      var i = 0;
      (function next() {
        if (i >= lines.length) return;
        var v = pickVoiceFor(lines[i]);
        var u = new SpeechSynthesisUtterance(lines[i]);
        if (v) { u.voice = v; u.lang = v.lang; } else { u.lang = /[\uac00-\ud7a3]/.test(String(lines[i])) ? 'ko-KR' : 'en-US'; }
        u.rate = view.rate || 1;
        u.onend = function () { i += 1; setTimeout(next, 240); };
        u.onerror = function () { i += 1; setTimeout(next, 120); };
        window.speechSynthesis.speak(u);
      })();
    }

    // settings
    $('#settingsBtn').addEventListener('click', openSettings);
    $('#settingsClose').addEventListener('click', closeSettings);
    $('#settingsModal').addEventListener('click', function (e) {
      if (e.target === $('#settingsModal')) closeSettings();
    });
    $('#apiKeySave').addEventListener('click', function () {
      var v = $('#apiKeyInput').value.trim();
      if (v) { safeSet(LS_KEY, v); $('#keyState').textContent = '키를 저장했습니다 (이 브라우저 한정).'; toast('API 키를 저장했습니다'); }
      else { safeSet(LS_KEY, ''); $('#keyState').textContent = '저장된 키가 없습니다.'; }
    });
    $('#apiKeyClear').addEventListener('click', function () {
      safeSet(LS_KEY, '');
      $('#apiKeyInput').value = '';
      $('#keyState').textContent = '키를 삭제했습니다.';
      toast('API 키를 삭제했습니다');
    });
    $('#copyPromptBtn').addEventListener('click', function () {
      var mode = view.tab === 'review' ? 'write' : view.tab;
      copyText(promptText(mode)).then(function () { toast('프롬프트를 복사했습니다'); })
        .catch(function () { toast('복사 실패 — 직접 선택해 복사해 주세요'); });
    });
    $('#rateSeg').addEventListener('click', function (e) {
      var b = e.target.closest('[data-rate]');
      if (!b) return;
      view.rate = parseFloat(b.dataset.rate);
      safeSet(LS_RATE, String(view.rate));
      $$('#rateSeg button').forEach(function (x) { x.classList.toggle('on', x === b); });
      speak('This is how fast I read your lines.', null);
    });
    $('#syncNow').addEventListener('click', function () {
      commitMode(view.tab === 'review' ? 'write' : view.tab);
      saveLocal();
      pullCloud().then(function () { toast('동기화했습니다'); });
    });
    $('#exportBtn').addEventListener('click', function () {
      var data = JSON.stringify({ app: 'three-lines', exportedAt: new Date().toISOString(), doc: doc }, null, 2);
      var blob = new Blob([data], { type: 'application/json' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'three-lines-' + todayStr() + '.json';
      document.body.appendChild(a);
      a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
    });
    $('#wipeBtn').addEventListener('click', function () {
      if (!confirm('이 공간의 모든 기록과 표현장을 삭제합니다. 되돌릴 수 없습니다. 계속할까요?')) return;
      var keepMeta = doc._meta;
      doc = emptyDoc();
      doc._meta = keepMeta;
      saveLocal();
      renderWeek(); syncInputs(); updateStreak(); renderReview(); renderFeedback(view.tab);
      cloudWrite().catch(function () {});
      closeSettings();
      toast('모든 기록을 삭제했습니다');
    });

    // ---- spaces / profile ----
    $('#userChip').addEventListener('click', openProfile);
    $('#profileClose').addEventListener('click', closeProfile);
    $('#profileModal').addEventListener('click', function (e) {
      if (e.target === $('#profileModal')) closeProfile();
    });
    $('#profileList').addEventListener('click', function (e) {
      var sw = e.target.closest('[data-switch]');
      if (sw) { closeProfile(); switchUser(sw.dataset.switch); return; }
      var cp = e.target.closest('[data-copylink]');
      if (cp) {
        var uid = cp.dataset.copylink;
        copyText(linkFor(uid)).then(function () { toast('초대 링크를 복사했습니다'); })
          .catch(function () { toast('복사에 실패했습니다'); });
      }
    });
    $('#newSpaceName').addEventListener('input', previewNewLink);
    $('#quickNames').addEventListener('click', function (e) {
      var q = e.target.closest('[data-quick]');
      if (!q) return;
      $('#newSpaceName').value = q.dataset.quick;
      previewNewLink();
      try { $('#newSpacePin').focus(); } catch (err) {}
    });
    $('#createSpaceBtn').addEventListener('click', createSpace);
    $('#newSpacePin').addEventListener('keydown', function (e) { if (e.key === 'Enter') createSpace(); });

    // ---- lock ----
    $('#lockBtn').addEventListener('click', function () {
      safeSDel(authKeyFor(currentUser));
      applyLock(true);
      toast('잠갔습니다');
    });
    $('#pinUnlockBtn').addEventListener('click', tryUnlock);
    $('#pinInput').addEventListener('keydown', function (e) { if (e.key === 'Enter') tryUnlock(); });
    $('#lockSwitchBtn').addEventListener('click', openProfile);

    // ---- pin settings ----
    $('#pinSaveBtn').addEventListener('click', savePin);
    $('#pinRemoveBtn').addEventListener('click', removePin);
    $('#setSpaceBtn').addEventListener('click', function () { closeSettings(); openProfile(); });
    ['#pinNew', '#pinConfirm'].forEach(function (sel) {
      var el = $(sel);
      if (!el) return;
      el.addEventListener('keydown', function (e) { if (e.key === 'Enter') savePin(); });
    });

    // sync when leaving the page
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'hidden') {
        saveLocal();
        if (!needsLock() && Object.keys(doc.entries).length) cloudWrite().catch(function () {});
      }
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
