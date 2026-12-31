// DayLog — 100% on-device Daylio-style mood diary (PWA)
import { MOOD_ORDER, MOOD_DEFAULT, blob, ICON, TILE, tile, withAlpha, shade } from './icons.js';
import * as St from './store.js';

/* ============================================================
   State & helpers
============================================================ */
let S = St.loadState();
const photos = new Map(); // id -> dataURL (IndexedDB cache)
let unlocked = false;
let prevHash = null;
const ui = {
  tab: 'record',
  month: new Date(new Date().getFullYear(), new Date().getMonth(), 1),
  statsMode: 'line',
  calFilter: { type: 'all' },
  editor: null,
  editorBack: '#/record',
  modal: null,
  confirm: null,
  annualYear: new Date().getFullYear(),
  goalEdit: null,
  goalTab: null,
  toastT: null,
};
let INDEX = null;

const WEEK = ['일', '월', '화', '수', '목', '금', '토'];
const pad = n => String(n).padStart(2, '0');
const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parseYmd = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const todayStr = () => ymd(new Date());
const addDaysStr = (s, n) => { const d = parseYmd(s); d.setDate(d.getDate() + n); return ymd(d); };
const hmNow = () => { const d = new Date(); return pad(d.getHours()) + ':' + pad(d.getMinutes()); };
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const daysInMonth = (y, m) => new Date(y, m + 1, 0).getDate();

function moodDef(score) { return S.moods[score] || MOOD_DEFAULT[score] || { label: '', color: '#999' }; }
function moodColor(score) { return moodDef(score).color; }
function moodLabel(score) { return moodDef(score).label; }
function moodOf(entry) { return Number(entry.mood); }

function invalidate() { INDEX = null; }
function saveS() { invalidate(); St.saveState(S); }

function entryIndex() {
  if (INDEX) return INDEX;
  const m = new Map();
  for (const e of S.entries) {
    if (!m.has(e.date)) m.set(e.date, []);
    m.get(e.date).push(e);
  }
  for (const arr of m.values()) arr.sort((a, b) => (b.time || '').localeCompare(a.time || ''));
  INDEX = m;
  return m;
}
const entriesOn = date => entryIndex().get(date) || [];

function tagMap() {
  const m = {};
  for (const g of S.groups) for (const t of g.tags) m[t.id] = t;
  return m;
}

function fmtTime(hm) {
  if (!hm) return '';
  const [h, mi] = hm.split(':').map(Number);
  const ap = h < 12 ? '오전' : '오후';
  let hh = h % 12; if (hh === 0) hh = 12;
  return `${ap} ${hh}:${pad(mi)}`;
}

function dateSubtitle(dateStr) {
  const t = todayStr();
  const y = addDaysStr(t, -1);
  const d = parseYmd(dateStr);
  const base = `${d.getMonth() + 1}월 ${d.getDate()}일`;
  if (dateStr === t) return `오늘, ${base}`;
  if (dateStr === y) return `어제, ${base}`;
  if (d.getFullYear() === new Date().getFullYear()) return `${base} (${WEEK[d.getDay()]})`;
  return `${d.getFullYear()}년 ${base} (${WEEK[d.getDay()]})`;
}

function avgMood(list) {
  if (!list.length) return null;
  return list.reduce((s, e) => s + moodOf(e), 0) / list.length;
}
function roundMood(v) { return Math.max(1, Math.min(5, Math.round(v))); }

function entriesInMonth(monthDate) {
  const pre = `${monthDate.getFullYear()}-${pad(monthDate.getMonth() + 1)}-`;
  return S.entries.filter(e => e.date.startsWith(pre));
}

function toast(msg) {
  let el = document.getElementById('toast');
  if (!el) { el = document.createElement('div'); el.id = 'toast'; el.className = 'toast'; document.body.appendChild(el); }
  el.textContent = msg; el.classList.remove('hidden');
  clearTimeout(ui.toastT);
  ui.toastT = setTimeout(() => el.classList.add('hidden'), 2200);
}

/* ============================================================
   Routing
============================================================ */
const TABS = ['record', 'stats', 'calendar', 'more'];
const PAGES = ['goals', 'weekly', 'annual', 'important', 'gallery', 'achievements', 'moods', 'activities', 'lock', 'backup', 'data'];

function parseHash() {
  const h = location.hash.replace(/^#\/?/, '');
  const [path, qs] = h.split('?');
  const params = new URLSearchParams(qs || '');
  if (path === 'edit') return { name: 'edit', params };
  if (TABS.includes(path)) return { name: 'tab', tab: path };
  if (PAGES.includes(path)) return { name: 'page', page: path };
  return { name: 'tab', tab: 'record' };
}

function go(hash) {
  if (location.hash === hash) { render(); return; }
  location.hash = hash;
}

function openEditor(dateStr, id) {
  ui.editor = null;
  ui.editorBack = location.hash && parseHash().name !== 'edit' ? location.hash : (ui.tab === 'calendar' ? '#/calendar' : ui.tab === 'stats' ? '#/stats' : '#/record');
  const q = id ? 'id=' + encodeURIComponent(id) : 'date=' + encodeURIComponent(dateStr || todayStr());
  go('#/edit?' + q);
}

/* ============================================================
   Render root
============================================================ */
function render() {
  const app = document.getElementById('app');
  if (S.lock.enabled && !unlocked) { app.innerHTML = renderLockScreen(); app.className = 'app'; renderModal(); return; }
  const r = parseHash();
  if (r.name === 'edit') {
    app.innerHTML = renderEditor(r.params);
    app.className = 'app';
  } else if (r.name === 'page') {
    app.innerHTML = renderPage(r.page);
    app.className = 'app';
  } else {
    ui.tab = r.tab;
    app.innerHTML = renderTab(r.tab);
    app.className = 'app';
  }
  renderModal();
}

/* ============================================================
   Shared chrome
============================================================ */
function topbar() {
  const y = ui.month.getFullYear(), m = ui.month.getMonth() + 1;
  return `<div class="topbar">
    <button class="circle-btn" data-act="nav:page" data-page="achievements" aria-label="업적">${ICON.trophy}<span class="dot"></span></button>
    <div class="month-nav">
      <button class="arrow-btn" data-act="month:prev" aria-label="이전 달">${ICON.chevL}</button>
      <div class="month-title">${y}년 ${m}월</div>
      <button class="arrow-btn" data-act="month:next" aria-label="다음 달">${ICON.chevR}</button>
    </div>
    <button class="circle-btn" data-act="open:search" aria-label="검색">${ICON.search}</button>
  </div>`;
}

function navBar() {
  const tabs = [
    ['record', '기록', ICON.navRecord],
    ['stats', '통계', ICON.navStats],
    ['calendar', '캘린더', ICON.navCalendar],
    ['more', '더 보기', ICON.navMore],
  ];
  return `<div class="nav-wrap">
    <div class="nav-pill">${tabs.map(([k, l, ic]) => `<button class="nav-tab ${ui.tab === k ? 'active' : ''}" data-act="nav:tab" data-tab="${k}">${ic}<span>${l}</span></button>`).join('')}</div>
    <button class="fab" data-act="open:new" aria-label="새 기록">${ICON.plus}</button>
  </div>`;
}

function subHead(title, right = '') {
  return `<div class="sub-head">
    <button class="sub-back" data-act="nav:back">${ICON.back}<span>뒤로</span></button>
    <div class="sub-title">${esc(title)}</div>
    <div class="sub-right">${right}</div>
  </div>`;
}

function renderTab(tab) {
  let body = '';
  if (tab === 'record') body = `${topbar()}<div class="feed">${viewRecord()}</div>`;
  else if (tab === 'stats') body = `${topbar()}${viewStats()}`;
  else if (tab === 'calendar') body = `${topbar()}${viewCalendar()}`;
  else if (tab === 'more') body = viewMore();
  return `<div class="main">${body}</div>${navBar()}`;
}

/* ============================================================
   기록 (Feed)
============================================================ */
function entryCard(e) {
  const score = moodOf(e);
  const m = moodDef(score);
  const tm = tagMap();
  const tags = (e.activities || []).map(id => tm[id]).filter(Boolean);
  const ph = (e.photos || []).filter(id => photos.has(id));
  return `<div class="entry-card" data-act="open:edit" data-id="${e.id}">
    <div class="entry-top">
      <div class="entry-blob">${blob(score, 62, m.color)}</div>
      <div class="entry-headline">
        <div class="entry-date">${dateSubtitle(e.date)}</div>
        <div class="entry-mood">${esc(m.label)}${e.starred ? `<span class="entry-star-badge">${ICON.star}</span>` : ''}</div>
      </div>
      <div class="entry-time">${fmtTime(e.time)}</div>
      <button class="entry-more" data-act="entry:menu" data-id="${e.id}" aria-label="더보기">${ICON.more}</button>
    </div>
    ${tags.length ? `<div class="entry-tags">${tags.map(t => `<span class="tag-pill"><span class="em">${esc(t.emoji || '•')}</span>${esc(t.name)}</span>`).join('')}</div>` : ''}
    ${e.memo ? `<div class="entry-memo"><div class="bar" style="background:${m.color}"></div><div class="txt">${esc(e.memo)}</div></div>` : ''}
    ${ph.length ? `<div class="entry-photos">${ph.map((id, i) => `<button data-act="open:lightbox" data-ids="${ph.join(',')}" data-idx="${i}"><img src="${photos.get(id)}" alt="사진"></button>`).join('')}</div>` : ''}
  </div>`;
}

function viewRecord() {
  const list = entriesInMonth(ui.month).sort((a, b) => (b.date + (b.time || '')).localeCompare(a.date + (a.time || '')));
  if (!list.length) {
    if (!S.entries.length) {
      return `<div class="empty-state">
        <div class="e1">첫 기록이에요.</div>
        <div class="e2">첫 기록을 남겨 나만의 역사를 만들어 보세요!</div>
        <div class="hand">✌️</div>
      </div>`;
    }
    return `<div class="empty-state small"><div class="e1">이 달에는 기록이 없어요.<br>오른쪽 + 버튼으로 남겨 보세요.</div></div>`;
  }
  return list.map(entryCard).join('');
}

/* ============================================================
   통계 (Stats)
============================================================ */
function currentStreak() {
  let d = todayStr(); let n = 0;
  if (!entriesOn(d).length) d = addDaysStr(d, -1);
  while (entriesOn(d).length) { n++; d = addDaysStr(d, -1); }
  return n;
}

function maxStreak() {
  const dates = [...entryIndex().keys()].sort();
  let best = 0, cur = 0, prev = null;
  for (const d of dates) {
    if (prev && addDaysStr(prev, 1) === d) cur++; else cur = 1;
    best = Math.max(best, cur); prev = d;
  }
  return best;
}

function streakCard() {
  const streak = currentStreak();
  const t = new Date();
  let dots = '';
  for (let i = 0; i < 7; i++) {
    const d = new Date(t.getFullYear(), t.getMonth(), t.getDate() + i);
    const ds = ymd(d);
    const on = entriesOn(ds).length > 0;
    dots += `<div class="day-dot-wrap"><div class="day-dot ${on ? 'on' : (i > 0 ? 'future' : '')}">${on ? ICON.check : ''}</div><div class="day-lbl ${i === 0 ? 'today' : ''}">${WEEK[d.getDay()]}</div></div>`;
  }
  return `<div class="card">
    <div class="card-head">
      <h2 class="card-title">기록 연속 일수</h2>
      <div class="actions">
        <button class="ghost-icon-btn" data-act="share:streak" aria-label="공유">${ICON.share}</button>
        <span class="ghost-icon-btn">${ICON.chevRightSm}</span>
      </div>
    </div>
    <div class="streak-arch-wrap"><div class="streak-arch"><div class="streak-num">${ICON.flame}<span>${streak}</span></div></div></div>
    <div class="streak-days">${dots}</div>
  </div>`;
}

function dailyScores(monthDate) {
  const y = monthDate.getFullYear(), m = monthDate.getMonth();
  const dim = daysInMonth(y, m);
  const arr = [];
  for (let d = 1; d <= dim; d++) {
    const ds = `${y}-${pad(m + 1)}-${pad(d)}`;
    const es = entriesOn(ds);
    arr.push(es.length ? avgMood(es) : null);
  }
  return arr;
}

function lineChartSVG(scores, monthDate, ghost) {
  const W = 320, H = 180, left = 14, right = 306, top = 16, bottom = 146;
  const dim = scores.length;
  const x = i => dim <= 1 ? (left + right) / 2 : left + (i * (right - left)) / (dim - 1);
  const y = v => bottom - ((v - 1) / 4) * (bottom - top);
  const grid = [5, 4, 3, 2, 1].map(s => `<line x1="${left - 4}" y1="${y(s)}" x2="${right + 4}" y2="${y(s)}" stroke="#F0F0F3" stroke-width="1"/>`).join('');
  let labels = '';
  for (let d = 1; d <= dim; d++) {
    if (d === 1 || (d - 1) % 3 === 0 || d === dim) labels += `<text x="${x(d - 1)}" y="${H - 8}" text-anchor="middle" font-size="11" fill="#9A9AA0" font-weight="600">${d}</text>`;
  }
  if (ghost) {
    const gs = [3.1, 4.2, 3.5, 2.2, 4.1, 3.0, 2.0, 3.8, 4.4, 3.3, 2.1, 3.6, 4.0, 3.2, 2.4, 3.9];
    let segs = '';
    for (let i = 1; i < gs.length; i++) {
      const c = [moodColor(5), moodColor(4), moodColor(3), moodColor(2), moodColor(1)][Math.floor(Math.abs(Math.sin(i * 2.3)) * 5)];
      segs += `<path d="M ${left + ((i - 1) * (right - left)) / (gs.length - 1)} ${y(gs[i - 1])} L ${left + (i * (right - left)) / (gs.length - 1)} ${y(gs[i])}" stroke="${c}" stroke-width="3.5" fill="none" stroke-linecap="round"/>`;
    }
    return `<svg class="chart-svg chart-ghost" viewBox="0 0 ${W} ${H}">${grid}${segs}${labels}</svg>`;
  }
  const pts = scores.map((v, i) => v == null ? null : { i, v, px: x(i), py: y(v) }).filter(Boolean);
  let segs = '';
  for (let k = 1; k < pts.length; k++) {
    const a = pts[k - 1], b = pts[k];
    if (b.i - a.i > 5) continue;
    const c = moodColor(roundMood((a.v + b.v) / 2));
    segs += `<path d="M ${a.px.toFixed(1)} ${a.py.toFixed(1)} L ${b.px.toFixed(1)} ${b.py.toFixed(1)}" stroke="${c}" stroke-width="3.2" fill="none" stroke-linecap="round"/>`;
  }
  const dots = pts.map(p => `<circle cx="${p.px.toFixed(1)}" cy="${p.py.toFixed(1)}" r="4.2" fill="${moodColor(roundMood(p.v))}" stroke="#fff" stroke-width="1.5"/>`).join('');
  return `<svg class="chart-svg" viewBox="0 0 ${W} ${H}">${grid}${segs}${dots}${labels}</svg>`;
}

function barChartSVG(scores, ghost) {
  const W = 320, H = 180, left = 14, right = 306, top = 16, bottom = 146;
  const dim = scores.length;
  const bw = Math.max(3, Math.min(9, (right - left) / dim - 2));
  const x = i => left + ((i + 0.5) * (right - left)) / dim;
  const grid = [5, 4, 3, 2, 1].map(s => `<line x1="${left - 4}" y1="${bottom - ((s - 1) / 4) * (bottom - top)}" x2="${right + 4}" y2="${bottom - ((s - 1) / 4) * (bottom - top)}" stroke="#F0F0F3" stroke-width="1"/>`).join('');
  let labels = '';
  for (let d = 1; d <= dim; d++) {
    if (d === 1 || (d - 1) % 3 === 0 || d === dim) labels += `<text x="${x(d - 1)}" y="${H - 8}" text-anchor="middle" font-size="11" fill="#9A9AA0" font-weight="600">${d}</text>`;
  }
  const bars = scores.map((v, i) => {
    if (v == null) return '';
    const h = ((v - 1) / 4) * (bottom - top) + 4;
    return `<rect x="${(x(i) - bw / 2).toFixed(1)}" y="${(bottom - h).toFixed(1)}" width="${bw.toFixed(1)}" height="${h.toFixed(1)}" rx="${Math.min(4, bw / 2)}" fill="${moodColor(roundMood(v))}"/>`;
  }).join('');
  return `<svg class="chart-svg" viewBox="0 0 ${W} ${H}">${grid}${bars}${labels}</svg>`;
}

function chartCard(monthEntries) {
  const scores = dailyScores(ui.month);
  const count = scores.filter(v => v != null).length;
  const few = count < 2;
  const ghost = few;
  const svg = ui.statsMode === 'bar' && !ghost ? barChartSVG(scores) : lineChartSVG(scores, ui.month, ghost);
  const axis = MOOD_ORDER.map(s => `<span class="mini-blob">${blob(s, 20, moodColor(s), { plain: true })}</span>`).join('');
  return `<div class="card chart-card">
    <div class="card-head"><div><h2 class="card-title">기분 차트</h2></div></div>
    <div class="chart-box">
      <div class="chart-row">
        <div class="chart-axis">${axis}</div>
        <div class="chart-svg-wrap">${svg}</div>
      </div>
      ${few ? `<div class="chart-empty-msg">차트를 그리려면 데이터가 더 필요해요.<br>곧 다시 확인해 보세요! 👋</div>` : ''}
    </div>
    <div class="chart-controls">
      <div class="seg">
        <button class="${ui.statsMode === 'line' ? 'active' : ''}" data-act="stats:mode" data-mode="line" aria-label="꺾은선">${ICON.line}</button>
        <button class="${ui.statsMode === 'bar' ? 'active' : ''}" data-act="stats:mode" data-mode="bar" aria-label="막대">${ICON.bar}</button>
      </div>
      <span class="chart-range">${ui.month.getMonth() + 1}월 · ${count}일 기록</span>
    </div>
  </div>`;
}

function gaugeSVG(counts, total) {
  const R = 84, CX = 120, CY = 118;
  const d = `M ${CX - R} ${CY} A ${R} ${R} 0 0 1 ${CX + R} ${CY}`;
  const active = MOOD_ORDER.filter(s => counts[s] > 0);
  const gap = active.length > 1 ? 0.7 : 0;
  let segs = `<path d="${d}" pathLength="100" fill="none" stroke="#ECECF0" stroke-width="26" stroke-linecap="round"/>`;
  if (total) {
    let cum = 0;
    for (const s of MOOD_ORDER) {
      if (!counts[s]) continue;
      const frac = (counts[s] / total) * 100;
      const len = Math.max(frac - gap, 0.4);
      segs += `<path d="${d}" pathLength="100" fill="none" stroke="${moodColor(s)}" stroke-width="26" stroke-dasharray="${len.toFixed(2)} ${(100 - len).toFixed(2)}" stroke-dashoffset="${(-cum).toFixed(2)}"/>`;
      cum += frac;
    }
  }
  return `<svg class="gauge" viewBox="0 0 240 132">${segs}<text x="120" y="104" text-anchor="middle" font-size="46" font-weight="800" fill="#3A3A3C">${total}</text></svg>`;
}

function countByMood(list) {
  const c = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
  for (const e of list) c[e.mood] = (c[e.mood] || 0) + 1;
  return c;
}

function gaugeCard(list, title, sub) {
  const counts = countByMood(list);
  const total = list.length;
  const countsRow = MOOD_ORDER.map(s => `<button class="gauge-count" data-act="open:mooddetail" data-score="${s}">
    ${blob(s, 46, moodColor(s))}
    <span class="badge" style="background:${moodColor(s)}">${counts[s] || 0}</span>
    <span class="cnt-lbl">${esc(moodLabel(s))}</span>
  </button>`).join('');
  return `<div class="card">
    <div class="card-head"><div><h2 class="card-title">${esc(title)}</h2><p class="card-sub">${esc(sub)}</p></div>
      <div class="actions"><span class="ghost-icon-btn">${ICON.share}</span></div></div>
    <div class="gauge-wrap">${gaugeSVG(counts, total)}</div>
    <div class="gauge-counts">${countsRow}</div>
  </div>`;
}

function correlationCard(list) {
  let html = '';
  if (list.length >= 1) {
    const overall = avgMood(list);
    const tm = tagMap();
    const agg = new Map();
    for (const e of list) for (const id of (e.activities || [])) {
      const a = agg.get(id) || { sum: 0, n: 0 };
      a.sum += moodOf(e); a.n++; agg.set(id, a);
    }
    const rows = [...agg.entries()].map(([id, a]) => ({ tag: tm[id], avg: a.sum / a.n, n: a.n, delta: a.sum / a.n - overall }))
      .filter(r => r.tag).sort((a, b) => b.delta - a.delta).slice(0, 10);
    if (rows.length) {
      html = rows.map(r => {
        const w = Math.min(50, Math.abs(r.delta) / 2 * 50);
        const cls = r.delta > 0.05 ? 'pos' : r.delta < -0.05 ? 'neg' : 'zero';
        const col = r.delta > 0.05 ? '#1AB984' : r.delta < -0.05 ? '#E2574C' : '#B5B5BA';
        const fillPos = r.delta >= 0 ? `left:50%;width:${w}%` : `right:50%;width:${w}%`;
        return `<div class="corr-row" data-act="open:tagdetail" data-tag="${r.tag.id}">
          <div class="corr-name"><span class="em">${esc(r.tag.emoji || '•')}</span><span>${esc(r.tag.name)}</span></div>
          <div class="corr-track"><div class="mid"></div><div class="fill" style="${fillPos};background:${col}"></div></div>
          <div class="corr-val ${cls}">${r.delta >= 0 ? '+' : ''}${r.delta.toFixed(1)}점 <span style="color:#B0B0B6;font-weight:600">×${r.n}</span></div>
        </div>`;
      }).join('');
    } else {
      html = `<p class="card-sub" style="margin-top:14px">활동 태그를 함께 기록하면 어떤 활동이 기분을 올리는지 보여 드려요.</p>`;
    }
  } else {
    html = `<p class="card-sub" style="margin-top:14px">이 달의 기록이 쌓이면 활동별 평균 기분을 보여 드려요.</p>`;
  }
  return `<div class="card">
    <div class="card-head"><div><h2 class="card-title">기분×활동 상관관계</h2><p class="card-sub">이 달 전체 평균과 비교한 점수</p></div></div>
    <div style="margin-top:8px">${html}</div>
  </div>`;
}

function pixelGrid(year, mini) {
  const today = todayStr();
  const counts = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
  let cells = `<div class="px-h"></div>` + Array.from({ length: 12 }, (_, i) => `<div class="px-h">${i + 1}</div>`).join('');
  for (let d = 1; d <= 31; d++) {
    cells += `<div class="px-l">${d}</div>`;
    for (let m = 1; m <= 12; m++) {
      if (d > daysInMonth(year, m - 1)) { cells += `<span></span>`; continue; }
      const ds = `${year}-${pad(m)}-${pad(d)}`;
      const es = entriesOn(ds);
      if (ds > today) { cells += `<span class="px-dot future" data-act="px:day" data-date="${ds}"></span>`; continue; }
      if (!es.length) { cells += `<span class="px-dot empty" data-act="px:day" data-date="${ds}"></span>`; continue; }
      const sc = roundMood(avgMood(es));
      counts[sc]++;
      cells += `<span class="px-dot ${ds === today ? 'today' : ''}" style="background:${moodColor(sc)}" data-act="px:day" data-date="${ds}"></span>`;
    }
  }
  const sum = MOOD_ORDER.map(s => `<span style="color:${moodColor(s)}">${counts[s]}</span>`).join('');
  return `<div class="pixels-scroll"><div class="pixels" style="${mini ? '' : ''}">${cells}</div></div><div class="px-sum">${sum}</div>`;
}

function pixelsCard() {
  const y = ui.month.getFullYear();
  return `<div class="card">
    <div class="card-head"><div><h2 class="card-title">픽셀로 보는 한 해</h2><p class="card-sub">${y}년 · 점을 눌러 그날의 기록 보기</p></div></div>
    <div class="pixels-wrap">${pixelGrid(y, false)}</div>
  </div>`;
}

function viewStats() {
  const list = entriesInMonth(ui.month);
  return `${streakCard()}${chartCard(list)}${gaugeCard(list, '기분별 횟수', '기분을 탭하여 자세히 보기')}${correlationCard(list)}${pixelsCard()}`;
}

/* ============================================================
   캘린더 (Calendar)
============================================================ */
function calFiltered(list) {
  const f = ui.calFilter;
  if (f.type === 'mood') return list.filter(e => e.mood === f.score);
  if (f.type === 'tag') return list.filter(e => (e.activities || []).includes(f.tag));
  return list;
}

function calFilterLabel() {
  const f = ui.calFilter;
  if (f.type === 'mood') return `기분 · ${moodLabel(f.score)}`;
  if (f.type === 'tag') { const t = tagMap()[f.tag]; return `태그 · ${t ? t.name : ''}`; }
  return '이모티콘 1x';
}

function viewCalendar() {
  const y = ui.month.getFullYear(), m = ui.month.getMonth();
  const first = new Date(y, m, 1);
  const start = new Date(y, m, 1 - first.getDay());
  const today = todayStr();
  let cells = '';
  for (let i = 0; i < 42; i++) {
    const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
    const ds = ymd(d);
    const other = d.getMonth() !== m;
    const all = entriesOn(ds);
    const list = calFiltered(all);
    const numTxt = other && d.getDate() === 1 ? `${d.getMonth() + 1}월` : `${d.getDate()}`;
    let inner;
    if (list.length) {
      const sc = roundMood(avgMood(list));
      inner = `<span class="cal-blob ${other ? 'dim' : ''}">${blob(sc, 42, moodColor(sc))}${all.length > 1 ? `<span class="cnt">${all.length}</span>` : ''}</span>`;
    } else {
      inner = `<span class="cal-blob empty ${other ? 'dim' : ''}">${ICON.plus}</span>`;
    }
    cells += `<button class="cal-cell ${other ? 'other' : ''} ${ds === today ? 'today' : ''}" data-act="cal:cell" data-date="${ds}" data-count="${list.length}" data-all="${all.length}">${inner}<span class="cal-num">${numTxt}</span></button>`;
  }
  const list = entriesInMonth(ui.month);
  return `<div class="cal-top-pill">
      <button class="cal-filter" data-act="cal:filter">
        <span class="face-ico">😊</span>
        <span>${esc(calFilterLabel())}</span>
        <span style="color:#1AB984;display:inline-flex" class="chev-d">${ICON.chevDown}</span>
      </button>
      <button class="cal-add-btn" data-act="open:new">추가 <span class="plus">${ICON.plus}</span></button>
    </div>
    <div class="card cal-card">
      <div class="cal-weekdays">${WEEK.map(w => `<span>${w}</span>`).join('')}</div>
      <div class="cal-grid">${cells}</div>
    </div>
    ${gaugeCard(list, '기분별 횟수', '기분을 탭하여 자세히 보기')}`;
}

/* ============================================================
   더 보기 (More)
============================================================ */
function moreRow(label, page, bg, icon) {
  return `<button class="more-row" data-act="nav:page" data-page="${page}">
    ${tile(icon, bg)}<span class="label">${esc(label)}</span><span class="chev">${ICON.chevRightSm}</span>
  </button>`;
}

function viewMore() {
  const year = new Date().getFullYear();
  return `<div class="more-head"><div class="more-title">더 보기</div><div class="hello-pill">안녕하세요, ${esc(S.name)}님</div></div>
    <div class="more-group">
      ${moreRow('목표', 'goals', '#FF4B4B', TILE.goal)}
      ${moreRow('주간 보고서', 'weekly', '#7BC043', TILE.week)}
      ${moreRow(`연간 보고서 ${year}`, 'annual', '#4A9FE0', TILE.year)}
    </div>
    <div class="more-group">
      ${moreRow('중요한 날', 'important', '#FF4B4B', TILE.important)}
      ${moreRow('사진 갤러리', 'gallery', '#F5A623', TILE.gallery)}
      ${moreRow('업적', 'achievements', '#4A9FE0', TILE.trophy)}
    </div>
    <div class="more-group">
      ${moreRow('기분 편집하기', 'moods', '#F27A8E', TILE.moods)}
      ${moreRow('활동 편집하기', 'activities', '#35B26B', TILE.activities)}
      ${moreRow('Face ID + 4자리 PIN 잠금', 'lock', '#5E5CE6', ICON.lock)}
      ${moreRow('CSV / JSON 로컬 백업·복원', 'backup', '#20A6A0', TILE.backup)}
      ${moreRow('샘플 데이터 체험 / 전체 초기화', 'data', '#8E8E93', TILE.data)}
    </div>
    <div class="more-note">100% 이 기기에만 저장 · 클라우드 백업 없음</div>`;
}

/* ============================================================
   Pages router
============================================================ */
function renderPage(page) {
  let inner = '';
  if (page === 'goals') inner = pageGoals();
  else if (page === 'weekly') inner = pageWeekly();
  else if (page === 'annual') inner = pageAnnual();
  else if (page === 'important') inner = pageImportant();
  else if (page === 'gallery') inner = pageGallery();
  else if (page === 'achievements') inner = pageAchievements();
  else if (page === 'moods') inner = pageMoods();
  else if (page === 'activities') inner = pageActivities();
  else if (page === 'lock') inner = pageLock();
  else if (page === 'backup') inner = pageBackup();
  else if (page === 'data') inner = pageData();
  return `<div class="sub-page"><div class="main noNav">${inner}</div>${pageFooter(page)}</div>`;
}

function pageFooter(page) {
  // keep sub pages clean: no bottom nav, but a simple emerald back-ish spacing handled by main.noNav
  return '';
}

/* ---------------- 목표 ---------------- */
function goalNote(g) {
  return String((g && (g.note != null ? g.note : g.memo)) || '').trim();
}

const GOAL_PERIODS = ['daily', 'weekly', 'month', 'year'];
const GOAL_PERIOD_LABEL = { daily: '일간', weekly: '주간', month: '월간', year: '연간' };
const GOAL_TARGET_DEFAULT = { daily: 1, weekly: 1, month: 12, year: 100 };
const GOAL_PLACEHOLDER = { daily: '예) 기도 매일 1회', weekly: '예) 골프 매주 1회', month: '예) 월간 러닝 12회', year: '예) 연간 독서 24권' };
const GOAL_EMOJIS = ['🏃', '📖', '💪', '🎯', '🙏', '⛳', '🧘', '🥗', '💰', '✍️', '🚭', '☕'];
const GOAL_COLORS = ['#1AB984', '#4CA7DC', '#F59626', '#ED3E4C', '#9B6BD3', '#F06292', '#F5B800', '#8D6E63'];

function normGoalPeriod(g) {
  return g && GOAL_PERIODS.includes(g.period) ? g.period : 'daily';
}

function goalPeriod(g) {
  const now = new Date();
  const y = Number(g && g.year);
  const m = Number(g && g.month);
  return {
    year: y >= 1970 && y <= 2200 ? y : now.getFullYear(),
    month: m >= 1 && m <= 12 ? m : now.getMonth() + 1,
  };
}

function goalActiveTab() {
  if (GOAL_PERIODS.includes(ui.goalTab)) return ui.goalTab;
  const has = p => S.goals.some(g => normGoalPeriod(g) === p);
  if (has('month')) return 'month';
  if (has('year')) return 'year';
  if (S.goals.length) return normGoalPeriod(S.goals[S.goals.length - 1]);
  return 'month';
}

function goalPeriodText(g) {
  const now = new Date();
  const { year, month } = goalPeriod(g);
  if (g.period === 'month') return (year === now.getFullYear() && month === now.getMonth() + 1) ? '이번 달' : `${year}년 ${month}월`;
  if (g.period === 'year') return year === now.getFullYear() ? '올해' : `${year}년`;
  return '';
}

function countGoalEntries(tagId, prefix) {
  let n = 0;
  for (const e of S.entries) {
    if (!e.date.startsWith(prefix)) continue;
    if ((e.activities || []).includes(tagId)) n++;
  }
  return n;
}

function goalStats(g) {
  const today = todayStr();
  const countOn = ds => {
    const es = entriesOn(ds);
    if (!g.tagId) return es.length;
    return es.filter(e => (e.activities || []).includes(g.tagId)).length;
  };
  const target = Math.max(1, Number(g.target) || 1);
  const finish = (cur, extra) => {
    const autoDone = cur >= target;
    const done = g.completed === true || (autoDone && !g.autoDismissed);
    return { cur, target, pct: Math.min(100, (cur / target) * 100), autoDone, done, completedAt: g.completed === true ? (Number(g.completedAt) || null) : null, ...extra };
  };
  if (g.period === 'month' || g.period === 'year') {
    const { year, month } = goalPeriod(g);
    const manual = !g.tagId;
    let cur;
    if (manual) cur = Math.max(0, Number(g.manual) || 0);
    else cur = countGoalEntries(g.tagId, g.period === 'month' ? `${year}-${pad(month)}` : `${year}-`);
    return finish(cur, { streak: 0, manual, unit: goalPeriodText(g) });
  }
  if (g.period === 'weekly') {
    const now = parseYmd(today);
    const dow = (now.getDay() + 6) % 7; // Mon=0
    const ws = addDaysStr(today, -dow);
    let cur = 0;
    for (let i = 0; i < 7; i++) cur += countOn(addDaysStr(ws, i));
    let streak = 0;
    let base = ws;
    if (cur >= target) { streak = 1; base = addDaysStr(ws, -7); }
    else base = addDaysStr(ws, -7);
    for (let k = 0; k < 520; k++) {
      let c = 0;
      for (let i = 0; i < 7; i++) c += countOn(addDaysStr(base, i));
      if (c >= target) { streak++; base = addDaysStr(base, -7); } else break;
    }
    return finish(cur, { streak, unit: '이번 주' });
  }
  const cur = countOn(today);
  let streak = 0;
  let d = cur >= target ? today : addDaysStr(today, -1);
  for (let k = 0; k < 4000; k++) {
    if (countOn(d) >= target) { streak++; d = addDaysStr(d, -1); } else break;
  }
  return finish(cur, { streak, unit: '오늘' });
}

function goalTagOptions(selected, period) {
  const long = period === 'month' || period === 'year';
  const first = `<option value="" ${selected ? '' : 'selected'}>${long ? '직접 체크 (활동 연결 안 함)' : '전체 기록 (모든 기록 자동 집계)'}</option>`;
  return first + S.groups.map(g => `<optgroup label="${esc(g.name)}">${g.tags.map(t => `<option value="${t.id}" ${selected === t.id ? 'selected' : ''}>${esc(t.emoji || '')} ${esc(t.name)}</option>`).join('')}</optgroup>`).join('');
}

function goalItem(g, tm) {
  const st = goalStats(g);
  const t = g.tagId ? tm[g.tagId] : null;
  const title = g.title || (t ? t.name : '기록하기');
  const p = normGoalPeriod(g);
  const long = p === 'month' || p === 'year';
  const emoji = g.emoji || (t && t.emoji) || '⭐';
  const color = g.color || '#1AB984';
  const note = goalNote(g);
  const sub = long
    ? `${GOAL_PERIOD_LABEL[p]} ${st.target}회 · ${t ? `${esc(t.name)} 자동 집계` : '수동 체크'}`
    : `${p === 'weekly' ? '매주' : '매일'} ${st.target}회 · 연속 ${st.streak}${p === 'weekly' ? '주' : '일'}`;
  const cd = st.completedAt ? new Date(st.completedAt) : null;
  const doneDate = cd ? ` ${cd.getMonth() + 1}.${cd.getDate()}` : '';
  const doneBadge = st.done ? `<span class="goal-done">${ICON.check}달성 완료${doneDate}</span>` : '';
  const ctl = long && st.manual ? `<div class="goal-ctl">
      <button class="goal-step" data-act="goal:dec" data-id="${g.id}" aria-label="1회 빼기" ${st.cur <= 0 ? 'disabled' : ''}>−1</button>
      <button class="goal-step add" data-act="goal:inc" data-id="${g.id}" aria-label="1회 추가">+1</button>
    </div>` : '';
  const noteHTML = note
    ? `<button class="goal-note" data-act="goal:note" data-id="${g.id}" aria-label="메모 수정"><span class="ic">${ICON.edit}</span><span class="goal-note-txt">${esc(note)}</span></button>`
    : `<button class="goal-note empty" data-act="goal:note" data-id="${g.id}" aria-label="메모 추가"><span class="ic">${ICON.edit}</span>메모 추가</button>`;
  return `<div class="goal-item ${st.done ? 'done' : ''}" data-goal="${g.id}">
    <div class="goal-top">
      <button class="goal-check ${st.done ? 'on' : ''}" data-act="goal:check" data-id="${g.id}" role="checkbox" aria-checked="${st.done ? 'true' : 'false'}" aria-label="${st.done ? '완료 체크 해제' : '완료 체크'}">${ICON.check}</button>
      <span class="goal-emoji" style="background:${withAlpha(color, 0.16)}">${esc(emoji)}</span>
      <div style="flex:1;min-width:0"><div class="goal-name">${esc(title)}</div>
      <div class="goal-sub">${sub}</div></div>
      <div class="goal-actions">
        <button class="icon-round" data-act="goal:edit" data-id="${g.id}" aria-label="수정">${ICON.edit}</button>
        <button class="icon-round" data-act="goal:del" data-id="${g.id}" aria-label="삭제">${ICON.trash}</button>
      </div>
    </div>
    <div class="goal-bar"><i style="width:${st.pct}%;background:linear-gradient(90deg, ${color}, ${shade(color, 18)})"></i></div>
    <div class="goal-meta"><span>${st.unit} ${st.cur} / ${st.target}${long ? '회' : ''}</span><span class="goal-meta-r">${doneBadge}<span>${Math.round(st.pct)}%</span></span></div>
    ${ctl}
    ${noteHTML}
  </div>`;
}

function goalForm(tab) {
  const ed = ui.goalEdit;
  const period = ed ? normGoalPeriod(ed) : tab;
  const long = period === 'month' || period === 'year';
  const now = new Date();
  const per = goalPeriod(ed || {});
  const yLo = Math.min(now.getFullYear() - 2, per.year);
  const yHi = Math.max(now.getFullYear() + 3, per.year);
  let yearOpts = '';
  for (let y = yHi; y >= yLo; y--) yearOpts += `<option value="${y}" ${y === per.year ? 'selected' : ''}>${y}년</option>`;
  let monthOpts = '';
  for (let m = 1; m <= 12; m++) monthOpts += `<option value="${m}" ${m === per.month ? 'selected' : ''}>${m}월</option>`;
  const selEmoji = (ed && ed.emoji) || '';
  const selColor = ((ed && ed.color) || '#1AB984').toLowerCase();
  return `<div class="card" id="goalForm">
    <h2 class="card-title">${ed ? '목표 수정' : '목표 추가'}</h2>
    <label class="form-label">목표 이름</label>
    <input class="field" id="goalTitle" placeholder="${GOAL_PLACEHOLDER[period]}" value="${ed ? esc(ed.title || '') : ''}">
    <label class="form-label">연결할 활동 (선택)</label>
    <select class="field" id="goalTag">${goalTagOptions(ed ? ed.tagId || '' : '', period)}</select>
    <div style="display:flex;gap:8px;margin-top:12px">
      <div style="flex:1"><label class="form-label" style="margin-top:0">기간</label><select class="field" id="goalPeriod" data-change="goal-period">${GOAL_PERIODS.map(p => `<option value="${p}" ${p === period ? 'selected' : ''}>${GOAL_PERIOD_LABEL[p]}</option>`).join('')}</select></div>
      <div style="flex:1"><label class="form-label" style="margin-top:0">목표 횟수</label><input class="field" id="goalTarget" type="number" inputmode="numeric" min="1" max="9999" value="${ed ? ed.target : GOAL_TARGET_DEFAULT[period]}" data-def="${GOAL_TARGET_DEFAULT[period]}"></div>
    </div>
    <div id="goalWhen" class="${long ? '' : 'hidden'}">
      <div style="display:flex;gap:8px">
        <div style="flex:1"><label class="form-label">대상 연도</label><select class="field" id="goalYear">${yearOpts}</select></div>
        <div style="flex:1" id="goalMonthWrap" class="${period === 'month' ? '' : 'hidden'}"><label class="form-label">대상 월</label><select class="field" id="goalMonth">${monthOpts}</select></div>
      </div>
    </div>
    <label class="form-label">아이콘</label>
    <div class="goal-emoji-pick">
      <label class="gemoji auto"><input type="radio" name="goalEmoji" value="" ${selEmoji ? '' : 'checked'}><span>자동</span></label>
      ${GOAL_EMOJIS.map(e => `<label class="gemoji"><input type="radio" name="goalEmoji" value="${e}" ${selEmoji === e ? 'checked' : ''}><span>${e}</span></label>`).join('')}
    </div>
    <label class="form-label">색상</label>
    <div class="goal-color-pick">
      ${GOAL_COLORS.map(c => `<label class="gcolor"><input type="radio" name="goalColor" value="${c}" ${selColor === c.toLowerCase() ? 'checked' : ''}><span style="background:${c}"></span></label>`).join('')}
    </div>
    <label class="form-label">간단 메모 (선택)</label>
    <textarea class="field" id="goalNote" placeholder="예) 주 3회는 저녁 러닝으로 채우기" style="min-height:70px">${ed ? esc(goalNote(ed)) : ''}</textarea>
    <div class="btn-row" style="margin-top:16px">
      <button class="btn ${ed ? '' : 'block'}" data-act="goal:save" style="${ed ? 'flex:1' : ''}">${ed ? '수정 저장' : '목표 추가'}</button>
      ${ed ? `<button class="btn gray" data-act="goal:cancel">취소</button>` : ''}
    </div>
  </div>`;
}

function pageGoals() {
  const tm = tagMap();
  const tab = goalActiveTab();
  ui.goalTab = tab;
  const tabs = GOAL_PERIODS.map(p => {
    const n = S.goals.filter(g => normGoalPeriod(g) === p).length;
    return `<button class="goal-tab ${tab === p ? 'active' : ''}" role="tab" aria-selected="${tab === p ? 'true' : 'false'}" data-act="goal:tab" data-tab="${p}">${GOAL_PERIOD_LABEL[p]}${n ? `<i>${n}</i>` : ''}</button>`;
  }).join('');
  const items = S.goals.filter(g => normGoalPeriod(g) === tab);
  const emptyMsg = {
    daily: '아직 일간 목표가 없어요. 아래에서 첫 일간 목표를 추가해 보세요.<br>예) "기도 매일 1회"',
    weekly: '아직 주간 목표가 없어요. 아래에서 첫 주간 목표를 추가해 보세요.<br>예) "골프 매주 1회"',
    month: '아직 월간 목표가 없어요. 아래에서 첫 월간 목표를 추가해 보세요.<br>예) "월간 러닝 12회", "월간 독서 2권"',
    year: '아직 연간 목표가 없어요. 아래에서 첫 연간 목표를 추가해 보세요.<br>예) "연간 독서 24권", "연간 골프 30회"',
  }[tab];
  const list = items.length ? items.map(g => goalItem(g, tm)).join('') : `<p class="card-sub" style="margin-top:10px">${emptyMsg}</p>`;
  return `${subHead('목표')}
  <div class="goal-tabs" role="tablist">${tabs}</div>
  <div class="card"><h2 class="card-title">내 목표 <span class="goal-count">${GOAL_PERIOD_LABEL[tab]} ${items.length}</span></h2>${list}</div>
  ${goalForm(tab)}`;
}

function syncGoalPeriod(sel) {
  const p = sel.value;
  const long = p === 'month' || p === 'year';
  const first = document.querySelector('#goalTag option[value=""]');
  if (first) first.textContent = long ? '직접 체크 (활동 연결 안 함)' : '전체 기록 (모든 기록 자동 집계)';
  const when = document.getElementById('goalWhen');
  if (when) when.classList.toggle('hidden', !long);
  const mw = document.getElementById('goalMonthWrap');
  if (mw) mw.classList.toggle('hidden', p !== 'month');
  const titleEl = document.getElementById('goalTitle');
  if (titleEl && !ui.goalEdit) titleEl.placeholder = GOAL_PLACEHOLDER[p] || '';
  const t = document.getElementById('goalTarget');
  if (t) {
    const prevDef = String(t.dataset.def || '1');
    if (!t.value || t.value === prevDef) t.value = GOAL_TARGET_DEFAULT[p];
    t.dataset.def = GOAL_TARGET_DEFAULT[p];
  }
}

/* ---------------- 주간 보고서 ---------------- */
function topActivities(list, max = 6) {
  const tm = tagMap(); const agg = new Map();
  for (const e of list) for (const id of (e.activities || [])) agg.set(id, (agg.get(id) || 0) + 1);
  return [...agg.entries()].filter(([id]) => tm[id]).map(([id, n]) => ({ tag: tm[id], n })).sort((a, b) => b.n - a.n).slice(0, max);
}

function pageWeekly() {
  const today = todayStr();
  const days = [];
  for (let i = 6; i >= 0; i--) {
    const ds = addDaysStr(today, -i);
    const es = entriesOn(ds);
    days.push({ ds, es, avg: avgMood(es) });
  }
  const all = days.flatMap(d => d.es);
  const avg = avgMood(all);
  const loggedDays = days.filter(d => d.es.length).length;
  const d0 = parseYmd(days[0].ds), d1 = parseYmd(days[6].ds);
  const range = `${d0.getMonth() + 1}.${d0.getDate()}. ~ ${d1.getMonth() + 1}.${d1.getDate()}.`;
  const rows = days.map(d => {
    const sc = d.avg != null ? roundMood(d.avg) : 0;
    return `<div class="week-row">
      <div class="wd">${WEEK[parseYmd(d.ds).getDay()]} ${parseYmd(d.ds).getDate()}</div>
      <div class="wbar">${d.avg != null ? `<i style="width:${(d.avg / 5 * 100).toFixed(0)}%;background:${moodColor(sc)}"></i>` : ''}</div>
      <div class="wv">${d.avg != null ? d.avg.toFixed(1) + '점' : '-'}</div>
    </div>`;
  }).join('');
  let best = null, worst = null;
  for (const d of days) {
    if (d.avg == null) continue;
    if (!best || d.avg > best.avg) best = d;
    if (!worst || d.avg < worst.avg) worst = d;
  }
  const tops = topActivities(all, 6);
  const maxN = tops.length ? tops[0].n : 1;
  const mc = countByMood(all);
  const modeMood = all.length ? MOOD_ORDER.reduce((a, b) => (mc[b] > mc[a] ? b : a), MOOD_ORDER[0]) : null;
  return `${subHead('주간 보고서')}
  <div class="subhero"><div class="num">${avg != null ? avg.toFixed(1) : '-'}</div><div class="lbl">최근 7일 평균 기분 · ${range}</div></div>
  <div class="card">
    <h2 class="card-title">이번 주 요약</h2>
    <div class="stat-grid">
      <div class="stat-box"><div class="v">${all.length}</div><div class="k">기록한 횟수</div></div>
      <div class="stat-box"><div class="v">${loggedDays}일</div><div class="k">기록한 날</div></div>
      <div class="stat-box"><div class="v">${currentStreak()}일</div><div class="k">연속 기록</div></div>
      <div class="stat-box"><div class="v">${modeMood ? moodLabel(modeMood) : '-'}</div><div class="k">가장 많은 기분</div></div>
    </div>
  </div>
  <div class="card">
    <h2 class="card-title">요일별 기분</h2>
    <div style="margin-top:10px">${rows}</div>
    ${best ? `<div class="goal-meta" style="margin-top:8px"><span>가장 좋았던 날: ${best.ds.slice(5).replace('-', '/')} (${best.avg.toFixed(1)}점)</span>${worst && worst !== best ? `<span>아쉬웠던 날: ${worst.ds.slice(5).replace('-', '/')} (${worst.avg.toFixed(1)}점)</span>` : ''}</div>` : ''}
  </div>
  <div class="card">
    <h2 class="card-title">많이 한 활동</h2>
    ${tops.length ? tops.map(t => `<div class="top-act-row"><span class="tag-pill" style="padding:4px 10px 4px 8px;font-size:13.5px"><span class="em">${esc(t.tag.emoji || '•')}</span>${esc(t.tag.name)}</span><div class="track"><i style="width:${(t.n / maxN * 100).toFixed(0)}%"></i></div><span class="c">${t.n}회</span></div>`).join('') : `<p class="card-sub" style="margin-top:10px">최근 7일 동안 기록된 활동이 없어요.</p>`}
  </div>`;
}

/* ---------------- 연간 보고서 ---------------- */
function pageAnnual() {
  const y = ui.annualYear;
  const list = S.entries.filter(e => e.date.startsWith(y + '-'));
  const avg = avgMood(list);
  const counts = countByMood(list);
  const days = new Set(list.map(e => e.date)).size;
  const months = [];
  for (let m = 0; m < 12; m++) {
    const ml = list.filter(e => Number(e.date.slice(5, 7)) === m + 1);
    if (ml.length) months.push({ m: m + 1, avg: avgMood(ml), n: ml.length });
  }
  const bestMonth = months.slice().sort((a, b) => b.avg - a.avg)[0];
  const tops = topActivities(list, 6);
  const maxN = tops.length ? tops[0].n : 1;
  const right = `<div class="year-nav"><button class="arrow-btn" data-act="annual:year" data-d="-1">${ICON.chevL}</button><span class="year-title">${y}</span><button class="arrow-btn" data-act="annual:year" data-d="1">${ICON.chevR}</button></div>`;
  return `${subHead('연간 보고서', right)}
  <div class="subhero"><div class="num">${avg != null ? avg.toFixed(1) : '-'}</div><div class="lbl">${y}년 평균 기분 · ${list.length}회 기록 · ${days}일 기록</div></div>
  <div class="card">
    <div class="card-head"><div><h2 class="card-title">픽셀로 보는 한 해</h2><p class="card-sub">${y}년 · 점을 눌러 그날의 기록 보기</p></div></div>
    <div class="pixels-wrap">${pixelGrid(y, false)}</div>
  </div>
  <div class="card">
    <h2 class="card-title">기분별 횟수</h2>
    <div class="gauge-wrap">${gaugeSVG(counts, list.length)}</div>
    <div class="gauge-counts">${MOOD_ORDER.map(s => `<div class="gauge-count">${blob(s, 42, moodColor(s))}<span class="badge" style="background:${moodColor(s)}">${counts[s]}</span><span class="cnt-lbl">${esc(moodLabel(s))}</span></div>`).join('')}</div>
  </div>
  <div class="card">
    <h2 class="card-title">${y}년 하이라이트</h2>
    <div class="stat-grid">
      <div class="stat-box"><div class="v">${bestMonth ? bestMonth.m + '월' : '-'}</div><div class="k">가장 좋았던 달${bestMonth ? ` (${bestMonth.avg.toFixed(1)}점)` : ''}</div></div>
      <div class="stat-box"><div class="v">${maxStreak()}일</div><div class="k">최장 연속 기록</div></div>
    </div>
    <div style="margin-top:14px">
      ${tops.length ? tops.map(t => `<div class="top-act-row"><span class="tag-pill" style="padding:4px 10px 4px 8px;font-size:13.5px"><span class="em">${esc(t.tag.emoji || '•')}</span>${esc(t.tag.name)}</span><div class="track"><i style="width:${(t.n / maxN * 100).toFixed(0)}%"></i></div><span class="c">${t.n}회</span></div>`).join('') : `<p class="card-sub">${y}년에는 아직 기록이 없어요.</p>`}
    </div>
  </div>`;
}

/* ---------------- 중요한 날 ---------------- */
function ddayInfo(dateStr) {
  const t = parseYmd(todayStr());
  const d = parseYmd(dateStr);
  let cand = new Date(t.getFullYear(), d.getMonth(), d.getDate());
  const t0 = new Date(t.getFullYear(), t.getMonth(), t.getDate());
  if (cand < t0) cand = new Date(t.getFullYear() + 1, d.getMonth(), d.getDate());
  const diff = Math.round((cand - t0) / 86400000);
  let yrs = t.getFullYear() - d.getFullYear();
  if (diff > 0 && cand.getFullYear() > t.getFullYear()) yrs += 1;
  return { diff, cand, yrs: yrs > 0 ? yrs : 0 };
}

function pageImportant() {
  const starred = S.entries.filter(e => e.starred).sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time));
  const anniv = S.anniversaries.slice().sort((a, b) => ddayInfo(a.date).diff - ddayInfo(b.date).diff);
  return `${subHead('중요한 날')}
  <div class="card">
    <h2 class="card-title">기념일 · D-day</h2>
    ${anniv.length ? anniv.map(a => {
      const dd = ddayInfo(a.date);
      const cls = dd.diff === 0 ? 'today' : '';
      const label = dd.diff === 0 ? 'D-DAY' : `D-${dd.diff}`;
      return `<div class="anniv-row">
        <span class="dday ${cls}">${label}</span>
        <div style="flex:1;min-width:0"><div class="anniv-title">${esc(a.title)}${dd.yrs ? ` <span style="color:#8E8E93;font-weight:600;font-size:13px">${dd.yrs}주년</span>` : ''}</div><div class="anniv-date">${esc(a.date)}</div></div>
        <button class="icon-round" data-act="imp:del" data-id="${a.id}" aria-label="삭제">${ICON.trash}</button>
      </div>`;
    }).join('') : `<p class="card-sub" style="margin-top:10px">생일, 결혼기념일처럼 기억하고 싶은 날을 추가해 보세요.</p>`}
    <div class="inline-form" style="margin-top:14px">
      <input class="field" id="annivTitle" placeholder="예) 결혼기념일" style="flex:1.3">
      <input class="field" id="annivDate" type="date" style="flex:1">
      <button class="btn sm" data-act="imp:add">추가</button>
    </div>
  </div>
  <div class="card">
    <h2 class="card-title">별표한 기록 (${starred.length})</h2>
    ${starred.length ? starred.map(e => `<button class="day-sheet-entry" data-act="open:edit" data-id="${e.id}" style="width:100%;margin-top:10px">
      ${blob(moodOf(e), 44, moodColor(moodOf(e)))}
      <div style="flex:1;min-width:0"><div style="font-size:13px;color:var(--sub)">${dateSubtitle(e.date)} · ${fmtTime(e.time)}</div>
      <div style="font-weight:800">${esc(moodLabel(e.mood))}</div>${e.memo ? `<div style="font-size:13.5px;color:#6B6B70;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(e.memo)}</div>` : ''}</div>
      <span style="color:#F5B800">${ICON.star}</span>
    </button>`).join('') : `<p class="card-sub" style="margin-top:10px">기록 카드의 ••• 메뉴에서 별표하면 여기에 모여요.</p>`}
  </div>`;
}

/* ---------------- 사진 갤러리 ---------------- */
function allPhotos() {
  const out = [];
  const sorted = [...S.entries].sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time));
  for (const e of sorted) for (const id of (e.photos || [])) if (photos.has(id)) out.push({ id, entry: e });
  return out;
}

function pageGallery() {
  const list = allPhotos();
  return `${subHead('사진 갤러리')}
  <div class="card">
    <h2 class="card-title">기록 사진 (${list.length})</h2>
    ${list.length ? `<div class="gallery-grid" style="margin-top:12px">${list.map((p, i) => `<button data-act="open:lightbox" data-kind="gallery" data-idx="${i}"><img src="${photos.get(p.id)}" alt="사진"></button>`).join('')}</div>`
      : `<p class="card-sub" style="margin-top:10px">기록을 작성할 때 사진을 추가하면 여기에 모여요.</p>`}
  </div>`;
}

/* ---------------- 업적 ---------------- */
function achievements() {
  const tc = new Set();
  for (const e of S.entries) for (const id of (e.activities || [])) tc.add(id);
  const photosCount = allPhotos().length;
  const goalsDone = S.goals.filter(g => goalStats(g).done).length;
  const importantCount = S.entries.filter(e => e.starred).length + S.anniversaries.length;
  return [
    { id: 'first', n: '첫 기록', d: '첫 기록 남기기', ico: '🎉', on: S.entries.length >= 1 },
    { id: 's3', n: '3일 연속', d: '3일 연속 기록', ico: '🔥', on: maxStreak() >= 3 },
    { id: 's7', n: '7일 연속', d: '일주일 내리 기록', ico: '🔥', on: maxStreak() >= 7 },
    { id: 's30', n: '30일 연속', d: '한 달 내리 기록', ico: '🏆', on: maxStreak() >= 30 },
    { id: 's100', n: '100일 연속', d: '100일 내리 기록', ico: '👑', on: maxStreak() >= 100 },
    { id: 'c10', n: '기록 10회', d: '기록 10번 남기기', ico: '📒', on: S.entries.length >= 10 },
    { id: 'c50', n: '기록 50회', d: '기록 50번 남기기', ico: '📚', on: S.entries.length >= 50 },
    { id: 'c100', n: '기록 100회', d: '기록 100번 남기기', ico: '🌟', on: S.entries.length >= 100 },
    { id: 'p10', n: '사진 10장', d: '사진 10장 남기기', ico: '📷', on: photosCount >= 10 },
    { id: 'a10', n: '활동 마스터', d: '활동 10종 기록', ico: '🎯', on: tc.size >= 10 },
    { id: 'goal', n: '목표 달성', d: '목표 하나 달성', ico: '✅', on: goalsDone >= 1 },
    { id: 'imp5', n: '소중한 기억', d: '중요한 날 5개', ico: '⭐', on: importantCount >= 5 },
  ];
}

function pageAchievements() {
  const list = achievements();
  const unlocked = list.filter(a => a.on).length;
  return `${subHead('업적')}
  <div class="subhero"><div class="num">${unlocked} / ${list.length}</div><div class="lbl">잠금 해제한 업적</div></div>
  <div class="card"><div class="badge-grid">${list.map(a => `<div class="badge ${a.on ? '' : 'locked'}"><div class="b-ico">${a.on ? a.ico : '🔒'}</div><div class="b-name">${a.n}</div><div class="b-desc">${a.d}</div></div>`).join('')}</div></div>`;
}

/* ---------------- 기분 편집 ---------------- */
const PALETTE = ['#18B884', '#82D135', '#4CA7DC', '#F59626', '#ED3E4C', '#9B6BD3', '#F06292', '#F5B800', '#00B8D4', '#8D6E63'];

function pageMoods() {
  const rows = MOOD_ORDER.map(s => {
    const m = moodDef(s);
    const sw = PALETTE.map(c => `<button class="swatch ${c.toLowerCase() === m.color.toLowerCase() ? 'sel' : ''}" style="background:${c}" data-act="mood:color" data-score="${s}" data-color="${c}" aria-label="${c}"></button>`).join('');
    return `<div class="mood-edit-row" data-row="${s}" data-color="${m.color}">
      <span class="blob-slot" id="blobSlot${s}">${blob(s, 48, m.color)}</span>
      <div style="flex:1"><input class="field" data-act="mood:label" data-score="${s}" value="${esc(m.label)}" maxlength="12"></div>
      <div class="swatches">${sw}</div>
    </div>`;
  }).join('');
  return `${subHead('기분 편집하기')}
  <div class="card"><h2 class="card-title">5가지 기분</h2><p class="card-sub">이름과 색을 바꾸면 앱 전체에 바로 반영돼요.</p>${rows}
  <button class="btn block" style="margin-top:14px" data-act="mood:save">저장</button></div>`;
}

function pageActivities() {
  const blocks = S.groups.map(g => `<div class="act-group" data-gid="${g.id}">
    <div class="act-group-head">
      <input class="field" style="flex:1;padding:9px 12px;font-weight:700" data-act="act:gname" data-gid="${g.id}" value="${esc(g.name)}" maxlength="20">
      <button class="icon-round" data-act="act:gdel" data-gid="${g.id}" aria-label="그룹 삭제">${ICON.trash}</button>
    </div>
    <div class="act-tags">${g.tags.map(t => `<span class="act-chip">${esc(t.emoji || '•')} ${esc(t.name)}<button class="x" data-act="act:tdel" data-gid="${g.id}" data-tid="${t.id}" aria-label="삭제">${ICON.close}</button></span>`).join('')}</div>
    <div class="inline-form" style="margin-top:10px">
      <input class="field" data-newemoji="${g.id}" placeholder="🙂" maxlength="4" style="width:56px;flex:none;text-align:center;padding:10px 4px">
      <input class="field" data-newtag="${g.id}" placeholder="새 활동 이름" style="flex:1">
      <button class="btn sm" data-act="act:tadd" data-gid="${g.id}">추가</button>
    </div>
  </div>`).join('');
  return `${subHead('활동 편집하기')}
  <div class="card"><h2 class="card-title">활동 그룹 · 태그</h2><p class="card-sub">그룹 이름은 자동 저장돼요. 태그를 추가하면 바로 새 기록에서 고를 수 있어요.</p>${blocks}</div>
  <div class="card"><h2 class="card-title">새 그룹 추가</h2>
    <div class="inline-form" style="margin-top:12px"><input class="field" id="newGroupName" placeholder="예) 운동" maxlength="20"><button class="btn sm" data-act="act:gadd">그룹 추가</button></div>
  </div>`;
}

/* ---------------- 잠금 (Face ID + PIN) ---------------- */
function pageLock() {
  const l = S.lock;
  return `${subHead('Face ID + 4자리 PIN 잠금')}
  <div class="card">
    <div class="set-row">
      <div style="flex:1"><div class="set-label">잠금 사용</div><div class="set-desc">앱을 열 때 Face ID 또는 4자리 PIN으로 잠급니다.</div></div>
      <button class="switch ${l.enabled ? 'on' : ''}" data-act="lock:toggle" aria-label="잠금 사용"></button>
    </div>
  </div>
  <div class="card">
    <h2 class="card-title">Face ID</h2>
    <p class="card-sub" style="margin-top:6px">${l.credentialId ? '이 기기에 Face ID가 등록되어 있어요.' : '아직 등록되지 않았어요. 이 iPhone의 Face ID로 빠르게 잠금을 풀 수 있어요.'}</p>
    <button class="btn soft block" style="margin-top:12px" data-act="lock:faceid">${l.credentialId ? 'Face ID 다시 등록' : 'Face ID 등록'}</button>
  </div>
  <div class="card">
    <h2 class="card-title">4자리 PIN</h2>
    <p class="card-sub" style="margin-top:6px">${l.pinHash ? 'PIN이 설정되어 있어요.' : 'PIN을 설정해 두면 Face ID 대신 바로 풀 수 있어요.'}</p>
    <div class="inline-form" style="margin-top:12px">
      <input class="field" id="pin1" type="password" inputmode="numeric" maxlength="4" placeholder="새 PIN 4자리">
      <input class="field" id="pin2" type="password" inputmode="numeric" maxlength="4" placeholder="한 번 더">
    </div>
    <div class="btn-row" style="margin-top:12px">
      <button class="btn block" data-act="lock:pinsave">PIN 저장</button>
      ${l.pinHash ? `<button class="btn danger" data-act="lock:pinclear">PIN 해제</button>` : ''}
    </div>
  </div>
  <div class="card">
    <p class="card-sub" style="margin:0 0 10px">안내: iOS Safari(홈 화면에 추가한 앱)에서 Face ID가 동작하지 않거나 취소되면, 아래 4자리 PIN으로 바로 잠금을 풉니다. 잠금 정보와 모든 기록은 이 기기에만 저장됩니다.</p>
    ${l.enabled ? `<button class="btn gray block" data-act="lock:preview">잠금 화면 미리보기</button>` : ''}
  </div>`;
}

/* ---------------- 백업 / 복원 ---------------- */
function pageBackup() {
  const csv = St.buildCSV(S);
  const bytes = new Blob([csv]).size;
  return `${subHead('백업 · 복원')}
  <div class="card">
    <h2 class="card-title">내보내기</h2>
    <p class="card-sub" style="margin-top:6px">기록 ${S.entries.length}개 · 사진 ${allPhotos().length}장 · 100% 이 기기에서만 처리됩니다.</p>
    <button class="btn block" style="margin-top:14px" data-act="backup:csv">CSV로 내보내기 (엑셀용 · UTF-8)</button>
    <button class="btn soft block" style="margin-top:10px" data-act="backup:json">JSON 전체 백업 (사진 포함)</button>
  </div>
  <div class="card">
    <h2 class="card-title">가져오기 · 복원</h2>
    <p class="card-sub" style="margin-top:6px">이전에 내보낸 JSON 백업 파일을 불러오면 기록과 사진이 그대로 복원됩니다. 현재 데이터는 백업 내용으로 바뀝니다.</p>
    <input type="file" id="importFile" accept="application/json,.json" data-change="import" class="hidden">
    <button class="btn gray block" style="margin-top:14px" data-act="backup:import">JSON 백업 파일 선택</button>
  </div>`;
}

/* ---------------- 샘플 / 초기화 ---------------- */
function pageData() {
  return `${subHead('샘플 · 초기화')}
  <div class="card">
    <h2 class="card-title">샘플 데이터 체험</h2>
    <p class="card-sub" style="margin-top:6px">최근 20일치 가상 기록(기분·활동·메모)을 넣어 통계와 차트를 미리 볼 수 있어요. 언제든 전체 초기화로 지울 수 있습니다.</p>
    <button class="btn soft block" style="margin-top:14px" data-act="data:sample">샘플 데이터 넣어 보기</button>
  </div>
  <div class="card">
    <h2 class="card-title">전체 초기화</h2>
    <p class="card-sub" style="margin-top:6px">모든 기록·사진·목표·기념일·잠금 설정을 이 기기에서 지웁니다. 되돌릴 수 없습니다.</p>
    <button class="btn danger block" style="margin-top:14px" data-act="data:reset">모든 데이터 초기화</button>
  </div>`;
}

/* ============================================================
   Editor (새 기록 / 수정)
============================================================ */
function renderEditor(params) {
  const key = location.hash;
  if (!ui.editor || ui.editor._src !== key) {
    const id = params.get('id');
    const date = params.get('date') || todayStr();
    const e = id ? S.entries.find(x => x.id === id) : null;
    if (e) {
      ui.editor = { _src: key, id: e.id, date: e.date, time: e.time, mood: e.mood, activities: [...(e.activities || [])], memo: e.memo || '', photos: [...(e.photos || [])], starred: !!e.starred };
    } else {
      ui.editor = { _src: key, id: null, date, time: hmNow(), mood: null, activities: [], memo: '', photos: [], starred: false };
    }
  }
  const ed = ui.editor;
  const tm = tagMap();
  const moodOpts = MOOD_ORDER.map(s => `<button class="mood-opt ${ed.mood === s ? 'sel' : ''}" data-act="ed:mood" data-score="${s}">${blob(s, 52, moodColor(s))}<span class="m-lbl">${esc(moodLabel(s))}</span></button>`).join('');
  const groups = S.groups.map(g => `<div class="act-card">
      <div class="act-card-head"><span class="act-card-name">${esc(g.name)}</span><span class="dot-c"></span>
        <span style="font-size:12px;color:var(--sub);font-weight:600;margin-left:4px">${g.tags.filter(t => ed.activities.includes(t.id)).length || ''}</span></div>
      <div class="act-grid">${g.tags.map(t => `<button class="act-opt ${ed.activities.includes(t.id) ? 'sel' : ''}" data-act="ed:act" data-tag="${t.id}"><span class="circle">${esc(t.emoji || '•')}</span><span class="nm">${esc(t.name)}</span></button>`).join('')}</div>
    </div>`).join('');
  const ph = ed.photos.map((id, i) => `<div class="photo-item"><img src="${photos.get(id) || ''}" alt="사진"><button class="rm" data-act="ed:photoRm" data-idx="${i}">${ICON.close}</button></div>`).join('');
  const srcBlob = ed.mood ? blob(ed.mood, 34, moodColor(ed.mood)) : blob(3, 34, '#C7C7CC', { plain: true });
  return `<div class="editor">
    <div class="editor-head">
      <button class="circle-btn" style="width:40px;height:40px" data-act="ed:back" aria-label="뒤로">${ICON.back}</button>
      <span class="ed-mood">${srcBlob}</span>
      <div class="ed-title">${ed.id ? '기록 수정' : '새 기록'}</div>
      <button class="save-top" data-act="ed:save"><span class="circ">${ICON.check}</span>저장</button>
    </div>
    <div class="editor-body">
      <div class="editor-when">
        <label>📅 <input type="date" value="${ed.date}" data-change="ed-date" aria-label="날짜"></label>
        <label>🕒 <input type="time" value="${ed.time}" data-change="ed-time" aria-label="시간"></label>
      </div>
      <div class="editor-q">오늘 기분은 어땠어요?</div>
      <div class="mood-select">${moodOpts}</div>
      <div class="editor-q" style="margin-top:22px">무엇을 하고 있었어요?</div>
      ${groups}
      <div class="act-card" style="padding:14px">
        <div class="act-card-head"><span class="act-card-name">메모</span></div>
        <textarea class="field" data-input="memo" placeholder="오늘 있었던 일을 적어 보세요" style="min-height:88px">${esc(ed.memo)}</textarea>
        <div class="photo-strip">${ph}${ed.photos.length < 3 ? `<button class="photo-add" data-act="ed:photoAdd">${ICON.camera}<span>사진 ${ed.photos.length}/3</span></button>` : ''}</div>
        <input type="file" id="photoInput" accept="image/*" multiple data-change="photo" class="hidden">
      </div>
      <button class="star-toggle ${ed.starred ? 'on' : ''}" data-act="ed:star"><span class="st">${ed.starred ? ICON.star : ICON.starOut}</span>중요한 날로 표시</button>
    </div>
    <div class="editor-cta"><button class="btn" data-act="ed:save">저장</button></div>
  </div>`;
}

async function handlePhotoFiles(files) {
  if (!ui.editor) return;
  const remain = 3 - ui.editor.photos.length;
  const arr = [...files].slice(0, remain);
  for (const f of arr) {
    try {
      const dataUrl = await St.resizeImage(f, 800, 0.72);
      const id = St.uid();
      await St.idbPut(id, dataUrl);
      photos.set(id, dataUrl);
      ui.editor.photos.push(id);
    } catch (e) { toast('사진을 불러오지 못했어요'); }
  }
  render();
}

function saveEditor() {
  const ed = ui.editor;
  if (!ed) return;
  if (!ed.mood) { toast('기분을 먼저 선택해 주세요'); return; }
  if (!ed.date) { toast('날짜를 입력해 주세요'); return; }
  const payload = { date: ed.date, time: ed.time || '12:00', mood: Number(ed.mood), activities: [...ed.activities], memo: (ed.memo || '').trim(), photos: [...ed.photos], starred: !!ed.starred };
  if (ed.id) {
    const e = S.entries.find(x => x.id === ed.id);
    if (e) {
      const removed = (e.photos || []).filter(p => !payload.photos.includes(p));
      removed.forEach(p => { St.idbDelete(p); photos.delete(p); });
      Object.assign(e, payload);
    }
  } else {
    S.entries.push({ id: St.uid(), createdAt: Date.now(), ...payload });
  }
  saveS();
  ui.month = new Date(Number(ed.date.slice(0, 4)), Number(ed.date.slice(5, 7)) - 1, 1);
  const back = ui.editorBack || '#/record';
  ui.editor = null;
  toast(ed.id ? '수정했어요' : '기록을 저장했어요');
  go(back);
}

/* ============================================================
   Lock screen
============================================================ */
let pinBuf = '';
let lockError = false;

function renderLockScreen() {
  const l = S.lock;
  const dots = [0, 1, 2, 3].map(i => `<span class="pin-dot ${i < pinBuf.length ? 'on' : ''}"></span>`).join('');
  const keys = [1, 2, 3, 4, 5, 6, 7, 8, 9, 'fn-empty', 0, 'del'].map(k => {
    if (k === 'fn-empty') return `<span></span>`;
    if (k === 'del') return `<button class="pin-key fn" data-act="lock:del">⌫</button>`;
    return `<button class="pin-key" data-act="lock:digit" data-d="${k}">${k}</button>`;
  }).join('');
  return `<div class="lock-screen ${lockError ? 'shake' : ''}">
    ${blob(4, 84, moodColor(4))}
    <div class="lock-title">DayLog 잠금</div>
    <div class="lock-sub">${l.credentialId ? 'Face ID 또는 4자리 PIN으로 잠금을 풉니다' : '4자리 PIN을 입력해 주세요'}</div>
    ${l.credentialId ? `<button class="faceid-btn" data-act="lock:unlockface">${ICON.faceid} Face ID로 잠금 해제</button>` : ''}
    <div class="pin-dots" id="pinDots">${dots}</div>
    <div class="pin-pad">${keys}</div>
  </div>`;
}

async function lockDigit(d) {
  if (pinBuf.length >= 4) return;
  pinBuf += d;
  render();
  if (pinBuf.length === 4) {
    const l = S.lock;
    const hash = await St.sha256Hex(l.pinSalt + ':' + pinBuf);
    if (l.pinHash && hash === l.pinHash) {
      pinBuf = ''; lockError = false; unlocked = true; render(); toast('잠금을 풀었어요');
    } else {
      lockError = true; pinBuf = ''; render();
      toast('PIN이 맞지 않아요');
    }
  }
}

function randBytes(n) { const a = new Uint8Array(n); crypto.getRandomValues(a); return a; }
function bufToB64(buf) { let s = ''; const b = new Uint8Array(buf); for (const x of b) s += String.fromCharCode(x); return btoa(s); }
function b64ToBuf(s) { const bin = atob(s); const a = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i); return a; }

async function registerFaceId() {
  try {
    if (!window.PublicKeyCredential || !navigator.credentials) { toast('이 브라우저는 Face ID(WebAuthn)를 지원하지 않아요. PIN을 사용해 주세요.'); return; }
    let plat = false;
    try { plat = await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable(); } catch (e) { plat = false; }
    const cred = await navigator.credentials.create({
      publicKey: {
        challenge: randBytes(32),
        rp: { name: 'DayLog' },
        user: { id: randBytes(16), name: 'daylog-' + St.uid(), displayName: S.name || 'DayLog' },
        pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
        authenticatorSelection: { authenticatorAttachment: plat ? 'platform' : undefined, userVerification: 'preferred', residentKey: 'discouraged' },
        timeout: 60000,
        attestation: 'none',
      },
    });
    if (!cred) { toast('Face ID 등록이 취소되었어요'); return; }
    S.lock.credentialId = bufToB64(cred.rawId);
    S.lock.enabled = true; unlocked = true;
    saveS(); render();
    toast('Face ID를 등록했어요');
  } catch (e) {
    toast('Face ID 등록에 실패했어요. 4자리 PIN을 사용해 주세요.');
  }
}

async function unlockWithFaceId() {
  try {
    const l = S.lock;
    if (!l.credentialId) return;
    const cred = await navigator.credentials.get({
      publicKey: {
        challenge: randBytes(32),
        allowCredentials: [{ type: 'public-key', id: b64ToBuf(l.credentialId) }],
        userVerification: 'preferred',
        timeout: 60000,
      },
    });
    if (cred) { unlocked = true; lockError = false; render(); toast('잠금을 풀었어요'); }
  } catch (e) {
    toast('Face ID를 사용할 수 없어요. PIN을 입력해 주세요.');
  }
}

/* ============================================================
   Modals
============================================================ */
function modalHTML() {
  const m = ui.modal;
  if (!m) return '';
  if (m.type === 'search') return modalSearch(m);
  if (m.type === 'entrymenu') {
    const e = S.entries.find(x => x.id === m.id);
    if (!e) return '';
    return `<div class="modal-back" data-act="modal:backdrop"><div class="sheet">
      <div class="sheet-grip"></div>
      <div class="menu-wrap">
        <button class="menu-item" data-act="open:edit" data-id="${e.id}"><span class="ic">${ICON.edit}</span>수정하기</button>
        <button class="menu-item" data-act="entry:star" data-id="${e.id}"><span class="ic" style="color:${e.starred ? '#F5B800' : '#8E8E93'}">${e.starred ? ICON.star : ICON.starOut}</span>${e.starred ? '중요한 날 해제' : '중요한 날로 표시'}</button>
        <button class="menu-item danger" data-act="entry:delete" data-id="${e.id}"><span class="ic" style="color:#E2574C">${ICON.trash}</span>삭제하기</button>
      </div>
      <button class="menu-cancel" data-act="modal:close">취소</button>
    </div></div>`;
  }
  if (m.type === 'day') {
    const list = entriesOn(m.date);
    const d = parseYmd(m.date);
    return `<div class="modal-back" data-act="modal:backdrop"><div class="sheet">
      <div class="sheet-grip"></div>
      <div class="sheet-head"><div class="sheet-title">${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일 (${WEEK[d.getDay()]})</div><button class="ghost-icon-btn" data-act="modal:close">${ICON.close}</button></div>
      <div class="sheet-body">
        ${list.map(e => `<button class="day-sheet-entry" data-act="open:edit" data-id="${e.id}">${blob(moodOf(e), 44, moodColor(moodOf(e)))}<div style="flex:1;min-width:0"><div style="font-weight:800">${esc(moodLabel(e.mood))} · ${fmtTime(e.time)}</div>${e.memo ? `<div style="font-size:13.5px;color:#6B6B70;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(e.memo)}</div>` : ''}</div></button>`).join('')}
        <button class="btn block" style="margin-top:8px" data-act="day:add" data-date="${m.date}">+ 이 날 기록 추가</button>
      </div>
    </div></div>`;
  }
  if (m.type === 'mooddetail') {
    const list = entriesInMonth(ui.month).filter(e => e.mood === m.score);
    return `<div class="modal-back" data-act="modal:backdrop"><div class="sheet">
      <div class="sheet-grip"></div>
      <div class="sheet-head"><div class="sheet-title" style="display:flex;align-items:center;gap:8px">${blob(m.score, 30, moodColor(m.score))}${esc(moodLabel(m.score))} · ${list.length}회</div><button class="ghost-icon-btn" data-act="modal:close">${ICON.close}</button></div>
      <div class="sheet-body"><p class="card-sub" style="margin:0 0 8px">${ui.month.getFullYear()}년 ${ui.month.getMonth() + 1}월</p>
      ${list.length ? list.map(e => `<button class="day-sheet-entry" data-act="open:edit" data-id="${e.id}">${blob(moodOf(e), 40, moodColor(moodOf(e)))}<div style="flex:1;min-width:0"><div style="font-weight:800;font-size:14.5px">${dateSubtitle(e.date)} · ${fmtTime(e.time)}</div>${e.memo ? `<div style="font-size:13px;color:#6B6B70;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(e.memo)}</div>` : ''}</div></button>`).join('') : `<div class="empty-state small"><div class="e1">이 달에는 이 기분의 기록이 없어요.</div></div>`}
      </div>
    </div></div>`;
  }
  if (m.type === 'tagdetail') {
    const t = tagMap()[m.tag];
    if (!t) return '';
    const list = entriesInMonth(ui.month).filter(e => (e.activities || []).includes(m.tag));
    return `<div class="modal-back" data-act="modal:backdrop"><div class="sheet">
      <div class="sheet-grip"></div>
      <div class="sheet-head"><div class="sheet-title">${esc(t.emoji || '•')} ${esc(t.name)} · ${list.length}회</div><button class="ghost-icon-btn" data-act="modal:close">${ICON.close}</button></div>
      <div class="sheet-body">
        ${list.length ? list.map(e => `<button class="day-sheet-entry" data-act="open:edit" data-id="${e.id}">${blob(moodOf(e), 40, moodColor(moodOf(e)))}<div style="flex:1;min-width:0"><div style="font-weight:800;font-size:14.5px">${dateSubtitle(e.date)} · ${fmtTime(e.time)}</div>${e.memo ? `<div style="font-size:13px;color:#6B6B70;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(e.memo)}</div>` : ''}</div></button>`).join('') : `<div class="empty-state small"><div class="e1">이 달에는 이 활동의 기록이 없어요.</div></div>`}
      </div>
    </div></div>`;
  }
  if (m.type === 'filter') {
    const chips = MOOD_ORDER.map(s => `<button class="chip ${ui.calFilter.type === 'mood' && ui.calFilter.score === s ? 'sel' : ''}" data-act="cal:setfilter" data-kind="mood" data-score="${s}"><span class="dotc" style="background:${moodColor(s)}"></span>${esc(moodLabel(s))}</button>`).join('');
    const tm = tagMap();
    const tchips = S.groups.map(g => `<div style="margin-top:8px"><div style="font-size:12px;color:var(--sub);font-weight:700;margin-bottom:4px">${esc(g.name)}</div><div class="filter-chips" style="margin:0">${g.tags.map(t => `<button class="chip ${ui.calFilter.type === 'tag' && ui.calFilter.tag === t.id ? 'sel' : ''}" data-act="cal:setfilter" data-kind="tag" data-tag="${t.id}">${esc(t.emoji || '')} ${esc(t.name)}</button>`).join('')}</div></div>`).join('');
    return `<div class="modal-back" data-act="modal:backdrop"><div class="sheet">
      <div class="sheet-grip"></div>
      <div class="sheet-head"><div class="sheet-title">캘린더 필터</div><button class="ghost-icon-btn" data-act="modal:close">${ICON.close}</button></div>
      <div class="sheet-body">
        <button class="btn block soft" data-act="cal:setfilter" data-kind="all">전체 보기 (이모티콘 1x)</button>
        <div class="section-h" style="margin-left:2px">기분별</div>
        <div class="filter-chips" style="margin-top:0">${chips}</div>
        <div class="section-h" style="margin-left:2px">태그별</div>
        ${tchips}
      </div>
    </div></div>`;
  }
  if (m.type === 'goalnote') {
    const g = S.goals.find(x => x.id === m.id);
    if (!g) return '';
    const p = normGoalPeriod(g);
    const t = g.tagId ? tagMap()[g.tagId] : null;
    const title = g.title || (t ? t.name : '목표');
    return `<div class="modal-back" data-act="modal:backdrop"><div class="sheet">
      <div class="sheet-grip"></div>
      <div class="sheet-head"><div class="sheet-title">목표 메모</div><button class="ghost-icon-btn" data-act="modal:close">${ICON.close}</button></div>
      <div class="sheet-body">
        <p class="card-sub" style="margin:0 0 8px">${esc(title)} · ${GOAL_PERIOD_LABEL[p]}</p>
        <textarea class="field" id="goalNoteQuick" placeholder="이 목표에 대한 짧은 메모를 남겨 보세요" style="min-height:110px">${esc(goalNote(g))}</textarea>
        <div class="btn-row" style="margin-top:12px">
          <button class="btn gray" style="flex:1" data-act="goal:note-cancel">취소</button>
          <button class="btn" style="flex:1" data-act="goal:note-save" data-id="${g.id}">메모 저장</button>
        </div>
      </div>
    </div></div>`;
  }
  if (m.type === 'lightbox') {
    let ids = [], idx = m.idx || 0, cap = '';
    if (m.kind === 'gallery') {
      const allp = allPhotos();
      const cur = allp[m.idx];
      if (!cur) return '';
      cap = `${dateSubtitle(cur.entry.date)} · ${esc(moodLabel(cur.entry.mood))}`;
      return `<div class="lightbox"><button class="lb-close" data-act="modal:close">${ICON.close}</button><img src="${photos.get(cur.id)}" alt="사진"><div class="lb-cap">${cap}${cur.entry.memo ? `<br>${esc(cur.entry.memo)}` : ''}</div></div>`;
    }
    ids = (m.ids || '').split(',').filter(x => photos.has(x));
    idx = Math.min(Math.max(0, Number(m.idx) || 0), Math.max(0, ids.length - 1));
    const e = m.entryId ? S.entries.find(x => x.id === m.entryId) : null;
    const list = ids.length ? ids : [m.src];
    const src = photos.get(ids[idx]) || m.src;
    return `<div class="lightbox"><button class="lb-close" data-act="modal:close">${ICON.close}</button><img src="${src}" alt="사진">
      <div class="lb-cap">${ids.length > 1 ? `${idx + 1} / ${ids.length} · ` : ''}사진을 누르지 말고 닫기 버튼으로 돌아가기</div></div>`;
  }
  return '';
}

function modalSearch(m) {
  const chips = MOOD_ORDER.map(s => `<button class="chip ${m.mood === s ? 'sel' : ''}" data-act="search:mood" data-score="${s}"><span class="dotc" style="background:${moodColor(s)}"></span>${esc(moodLabel(s))}</button>`).join('');
  const tm = tagMap();
  const tchips = Object.values(tm).map(t => `<button class="chip ${m.tag === t.id ? 'sel' : ''}" data-act="search:tag" data-tag="${t.id}">${esc(t.emoji || '')} ${esc(t.name)}</button>`).join('');
  return `<div class="modal-back" data-act="modal:backdrop"><div class="sheet" style="max-height:92dvh">
    <div class="sheet-grip"></div>
    <div class="sheet-head"><div class="sheet-title">검색 · 필터</div><button class="ghost-icon-btn" data-act="modal:close">${ICON.close}</button></div>
    <div class="sheet-body">
      <div class="search-box">${ICON.search}<input id="searchInput" data-input="search" placeholder="메모, 활동, 날짜 검색" value="${esc(m.q || '')}" autocomplete="off"></div>
      <div class="filter-chips">${chips}</div>
      <div class="filter-chips" style="margin-top:6px">${tchips}</div>
      <div id="searchResults">${searchResultsHTML(m)}</div>
    </div>
  </div></div>`;
}

function searchResultsHTML(m) {
  const q = (m.q || '').trim().toLowerCase();
  const tm = tagMap();
  let list = [...S.entries];
  if (m.mood) list = list.filter(e => e.mood === m.mood);
  if (m.tag) list = list.filter(e => (e.activities || []).includes(m.tag));
  if (q) {
    list = list.filter(e => {
      const tagNames = (e.activities || []).map(id => tm[id] && tm[id].name).join(' ');
      return (e.memo || '').toLowerCase().includes(q) || tagNames.toLowerCase().includes(q) || e.date.includes(q) || dateSubtitle(e.date).includes(q) || moodLabel(e.mood).toLowerCase().includes(q);
    });
  }
  list.sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time));
  if (!list.length) return `<div class="empty-state small"><div class="e1">조건에 맞는 기록이 없어요.</div></div>`;
  return `<div class="result-count">결과 ${list.length}건</div>` + list.slice(0, 80).map(e => {
    const sub = [dateSubtitle(e.date), fmtTime(e.time), e.memo || ''].filter(Boolean).join(' · ');
    return `<button class="search-result" data-act="open:edit" data-id="${e.id}">${blob(moodOf(e), 40, moodColor(moodOf(e)))}<div class="sr-main"><div class="sr-t">${esc(moodLabel(e.mood))}${e.starred ? ' ⭐' : ''}</div><div class="sr-s">${esc(sub)}</div></div></button>`;
  }).join('');
}

function renderModal() {
  const mr = document.getElementById('modalRoot');
  let html = '';
  if (ui.confirm) {
    const c = ui.confirm;
    html += `<div class="modal-back center" style="z-index:96"><div class="sheet" style="padding:20px"><div style="font-size:18px;font-weight:800;margin-bottom:8px">${esc(c.title || '확인')}</div><div style="font-size:14.5px;color:#53535A;line-height:1.5;white-space:pre-wrap">${esc(c.msg || '')}</div><div class="btn-row" style="margin-top:16px"><button class="btn gray" style="flex:1" data-act="confirm:cancel">취소</button><button class="btn ${c.danger ? 'danger' : ''}" style="flex:1" data-act="confirm:ok">${esc(c.okText || '확인')}</button></div></div></div>`;
  }
  html += modalHTML();
  mr.innerHTML = html;
}

/* ============================================================
   Actions
============================================================ */
function sampleData() {
  const templates = [
    { mood: 4, acts: ['t19'], memo: '라운딩 전날. 연습장에서 퍼터 감각 좋았음' },
    { mood: 3, acts: ['t1'], memo: '회사 자리이동' },
    { mood: 5, acts: ['t22', 't11'], memo: '아침 기도로 하루 시작. 가족과 저녁 식사' },
    { mood: 4, acts: ['t20'], memo: '두산 경기 승리!' },
    { mood: 2, acts: ['t4', 't15'], memo: '회의가 길어짐' },
    { mood: 4, acts: ['t24', 't15'], memo: '커피 한 잔과 집중 업무' },
    { mood: 3, acts: ['t10'], memo: '점심 후 낮잠' },
    { mood: 5, acts: ['t19', 't23'], memo: '골프 라운딩. 저녁 외식까지' },
    { mood: 4, acts: ['t17'], memo: '《군주론》 독서' },
    { mood: 2, acts: ['t3'], memo: '늦게 잠' },
    { mood: 3, acts: ['t9'], memo: '평범한 하루' },
    { mood: 4, acts: ['t21'], memo: '저녁 운동' },
  ];
  const today = new Date();
  let n = 0;
  for (let i = 20; i >= 0; i--) {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - i);
    const ds = ymd(d);
    if (i % 4 === 3) continue; // skip some days
    const cnt = i % 5 === 0 ? 2 : 1;
    for (let k = 0; k < cnt; k++) {
      const tpl = templates[Math.floor(Math.abs(Math.sin(i * 7 + k * 3)) * templates.length) % templates.length];
      S.entries.push({ id: St.uid(), createdAt: Date.now(), date: ds, time: pad(8 + ((i + k * 5) % 12)) + ':' + pad((i * 7 + k * 11) % 60), mood: tpl.mood, activities: tpl.acts, memo: tpl.memo, photos: [], starred: i === 4 || i === 10 });
      n++;
    }
  }
  saveS();
}

function resetAll() {
  S = St.defaultState();
  photos.clear();
  St.idbClear();
  saveS();
  unlocked = false;
  ui.modal = null; ui.confirm = null; ui.editor = null;
}

async function handleImport(file) {
  if (!file) return;
  try {
    const text = await file.text();
    const data = JSON.parse(text);
    if (!data || !data.state || !Array.isArray(data.state.entries)) { toast('DayLog JSON 백업 파일이 아니에요'); return; }
    ui.confirm = {
      title: 'JSON 백업 복원', msg: `현재 데이터를 백업 내용(기록 ${data.state.entries.length}개)으로 바꿉니다. 계속할까요?`, okText: '복원', danger: true, onOk: async () => {
        const d = St.defaultState();
        S = { ...d, ...data.state, moods: { ...d.moods, ...(data.state.moods || {}) }, groups: Array.isArray(data.state.groups) ? data.state.groups : d.groups, lock: { ...d.lock, ...(data.state.lock || {}) } };
        photos.clear(); await St.idbClear();
        const ph = data.photos || {};
        for (const [id, url] of Object.entries(ph)) { photos.set(id, url); await St.idbPut(id, url); }
        saveS(); ui.confirm = null; ui.editor = null; render(); toast('백업을 복원했어요');
      },
    };
    renderModal();
  } catch (e) { toast('파일을 읽지 못했어요'); }
}

/* ============================================================
   Event delegation
============================================================ */
document.addEventListener('click', async (e) => {
  const el = e.target.closest('[data-act]');
  if (!el) return;
  const act = el.dataset.act;
  const d = el.dataset;
  if (act !== 'modal:backdrop' && el.classList.contains('modal-back')) return;

  switch (act) {
    case 'nav:tab': {
      ui.modal = null;
      go('#/' + d.tab);
      break;
    }
    case 'nav:page': {
      ui.modal = null;
      if (d.page === 'annual') ui.annualYear = ui.month.getFullYear();
      go('#/' + d.page);
      break;
    }
    case 'nav:back': {
      if (navStack.length > 1) { history.back(); break; }
      go('#/more');
      break;
    }
    case 'month:prev': {
      ui.month = new Date(ui.month.getFullYear(), ui.month.getMonth() - 1, 1);
      render();
      break;
    }
    case 'month:next': {
      ui.month = new Date(ui.month.getFullYear(), ui.month.getMonth() + 1, 1);
      render();
      break;
    }
    case 'open:new': openEditor(todayStr()); break;
    case 'open:edit': {
      const id = d.id;
      ui.modal = null;
      openEditor(null, id);
      break;
    }
    case 'open:search': ui.modal = { type: 'search', q: '', mood: null, tag: null }; renderModal(); setTimeout(() => { const i = document.getElementById('searchInput'); if (i) i.focus(); }, 30); break;
    case 'open:mooddetail': ui.modal = { type: 'mooddetail', score: Number(d.score) }; renderModal(); break;
    case 'open:tagdetail': ui.modal = { type: 'tagdetail', tag: d.tag }; renderModal(); break;
    case 'open:lightbox': ui.modal = { type: 'lightbox', ids: d.ids || '', idx: Number(d.idx) || 0, kind: d.kind || 'entry' }; renderModal(); break;
    case 'entry:menu': e.stopPropagation(); ui.modal = { type: 'entrymenu', id: d.id }; renderModal(); break;
    case 'entry:star': {
      const en = S.entries.find(x => x.id === d.id);
      if (en) { en.starred = !en.starred; saveS(); ui.modal = null; render(); toast(en.starred ? '중요한 날로 표시했어요' : '중요한 날 해제'); }
      break;
    }
    case 'entry:delete': {
      const en = S.entries.find(x => x.id === d.id);
      if (!en) break;
      ui.modal = null;
      ui.confirm = { title: '기록 삭제', msg: `${dateSubtitle(en.date)} ${fmtTime(en.time)} 기록을 삭제할까요?`, okText: '삭제', danger: true, onOk: () => { (en.photos || []).forEach(p => { St.idbDelete(p); photos.delete(p); }); S.entries = S.entries.filter(x => x.id !== d.id); saveS(); ui.confirm = null; render(); toast('삭제했어요'); } };
      renderModal();
      break;
    }
    case 'modal:close': ui.modal = null; renderModal(); break;
    case 'modal:backdrop': if (e.target === el) { ui.modal = null; renderModal(); } break;
    case 'confirm:ok': { const c = ui.confirm; if (c && c.onOk) { try { await c.onOk(); } catch (err) { ui.confirm = null; renderModal(); toast('처리하지 못했어요'); } } else { ui.confirm = null; renderModal(); } break; }
    case 'confirm:cancel': ui.confirm = null; renderModal(); break;
    case 'stats:mode': ui.statsMode = d.mode; render(); break;
    case 'share:streak': {
      const txt = `DayLog 기록 연속 ${currentStreak()}일 🔥`;
      if (navigator.share) { try { await navigator.share({ text: txt }); } catch (err) { /* cancelled */ } }
      else { try { await navigator.clipboard.writeText(txt); toast('복사했어요'); } catch (err) { toast(txt); } }
      break;
    }
    case 'cal:filter': ui.modal = { type: 'filter' }; renderModal(); break;
    case 'cal:setfilter': {
      if (d.kind === 'all') ui.calFilter = { type: 'all' };
      else if (d.kind === 'mood') ui.calFilter = { type: 'mood', score: Number(d.score) };
      else ui.calFilter = { type: 'tag', tag: d.tag };
      ui.modal = null; render();
      break;
    }
    case 'cal:cell': {
      const cds = d.date;
      const cd = parseYmd(cds);
      if (Number(d.all) > 0) { ui.modal = { type: 'day', date: cds }; renderModal(); break; }
      if (cd.getMonth() !== ui.month.getMonth() || cd.getFullYear() !== ui.month.getFullYear()) {
        ui.month = new Date(cd.getFullYear(), cd.getMonth(), 1);
      }
      openEditor(cds);
      break;
    }
    case 'day:add': ui.modal = null; openEditor(d.date); break;
    case 'px:day': {
      const cds = d.date;
      ui.modal = { type: 'day', date: cds };
      renderModal();
      break;
    }
    case 'search:mood': { const m = ui.modal; m.mood = m.mood === Number(d.score) ? null : Number(d.score); renderModal(); break; }
    case 'search:tag': { const m = ui.modal; m.tag = m.tag === d.tag ? null : d.tag; renderModal(); break; }

    /* editor */
    case 'ed:mood': ui.editor.mood = Number(d.score); render(); break;
    case 'ed:act': {
      const t = d.tag; const i = ui.editor.activities.indexOf(t);
      if (i >= 0) ui.editor.activities.splice(i, 1); else ui.editor.activities.push(t);
      render();
      break;
    }
    case 'ed:star': ui.editor.starred = !ui.editor.starred; render(); break;
    case 'ed:photoAdd': { const inp = document.getElementById('photoInput'); if (inp) inp.click(); break; }
    case 'ed:photoRm': ui.editor.photos.splice(Number(d.idx), 1); render(); break;
    case 'ed:back': {
      const back = ui.editorBack || '#/record';
      if (ui.editor && !ui.editor.id) ui.editor.photos.forEach(id => { St.idbDelete(id); photos.delete(id); });
      ui.editor = null; go(back); break;
    }
    case 'ed:save': saveEditor(); break;

    /* goals */
    case 'goal:tab': {
      ui.goalEdit = null;
      ui.goalTab = d.tab;
      render();
      window.scrollTo(0, 0);
      break;
    }
    case 'goal:save': {
      const title = (document.getElementById('goalTitle') || {}).value || '';
      const tagId = (document.getElementById('goalTag') || {}).value || '';
      const period = (document.getElementById('goalPeriod') || {}).value || 'daily';
      const target = Math.max(1, Math.min(9999, parseInt((document.getElementById('goalTarget') || {}).value || '1', 10) || 1));
      if (!title.trim() && !tagId) { toast('목표 이름을 입력하거나 활동을 선택해 주세요'); break; }
      const nowD = new Date();
      const patch = { title: title.trim(), tagId, period, target };
      if (period === 'month' || period === 'year') {
        patch.year = Math.max(1970, Math.min(2200, parseInt((document.getElementById('goalYear') || {}).value || '', 10) || nowD.getFullYear()));
        if (period === 'month') patch.month = Math.max(1, Math.min(12, parseInt((document.getElementById('goalMonth') || {}).value || '', 10) || (nowD.getMonth() + 1)));
      }
      const emojiEl = document.querySelector('input[name="goalEmoji"]:checked');
      const colorEl = document.querySelector('input[name="goalColor"]:checked');
      patch.emoji = emojiEl ? emojiEl.value : '';
      patch.color = colorEl ? colorEl.value : '#1AB984';
      patch.note = ((document.getElementById('goalNote') || {}).value || '').trim();
      if (ui.goalEdit) {
        Object.assign(ui.goalEdit, patch);
        if (ui.goalEdit.completed == null) ui.goalEdit.completed = false;
        if (ui.goalEdit.completedAt == null) ui.goalEdit.completedAt = null;
        if (ui.goalEdit.autoDismissed == null) ui.goalEdit.autoDismissed = false;
        if (ui.goalEdit.manual == null) ui.goalEdit.manual = 0;
        ui.goalEdit = null;
      } else {
        S.goals.push({ id: St.uid(), ...patch, manual: 0, completed: false, completedAt: null, autoDismissed: false, createdAt: Date.now() });
      }
      ui.goalTab = period;
      saveS(); render(); toast('목표를 저장했어요');
      break;
    }
    case 'goal:edit': {
      const g = S.goals.find(x => x.id === d.id);
      if (g) { ui.goalEdit = g; ui.goalTab = normGoalPeriod(g); render(); window.scrollTo(0, document.body.scrollHeight); }
      break;
    }
    case 'goal:cancel': ui.goalEdit = null; render(); break;
    case 'goal:del': ui.confirm = { title: '목표 삭제', msg: '이 목표를 삭제할까요?', okText: '삭제', danger: true, onOk: () => { S.goals = S.goals.filter(x => x.id !== d.id); saveS(); ui.confirm = null; render(); } }; renderModal(); break;
    case 'goal:check': {
      const g = S.goals.find(x => x.id === d.id);
      if (!g) break;
      const st = goalStats(g);
      if (st.done) {
        g.completed = false; g.completedAt = null;
        if (st.autoDone) g.autoDismissed = true;
        toast('완료 체크를 풀었어요');
      } else {
        g.completed = true; g.completedAt = Date.now(); g.autoDismissed = false;
        toast('목표 달성! 🎉');
      }
      saveS(); render();
      break;
    }
    case 'goal:inc':
    case 'goal:dec': {
      const g = S.goals.find(x => x.id === d.id);
      if (!g) break;
      const gp = normGoalPeriod(g);
      if (gp !== 'month' && gp !== 'year') break;
      if (g.tagId) break;
      const before = Math.max(0, Number(g.manual) || 0);
      const after = act === 'goal:inc' ? before + 1 : Math.max(0, before - 1);
      if (after === before) break;
      const wasDone = goalStats(g).done;
      g.manual = after;
      g.autoDismissed = false;
      saveS(); render();
      const st = goalStats(g);
      if (act === 'goal:inc') toast(!wasDone && st.done ? '목표 달성! 🎉' : `+1 · ${after} / ${st.target}`);
      else toast(`되돌렸어요 · ${after} / ${st.target}`);
      break;
    }
    case 'goal:note': {
      const g = S.goals.find(x => x.id === d.id);
      if (!g) break;
      ui.modal = { type: 'goalnote', id: g.id };
      renderModal();
      setTimeout(() => { const ta = document.getElementById('goalNoteQuick'); if (ta) { ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); } }, 60);
      break;
    }
    case 'goal:note-save': {
      const g = S.goals.find(x => x.id === d.id);
      if (!g) break;
      const ta = document.getElementById('goalNoteQuick');
      g.note = ta ? ta.value.trim() : '';
      saveS();
      ui.modal = null;
      render();
      toast(g.note ? '메모를 저장했어요' : '메모를 지웠어요');
      break;
    }
    case 'goal:note-cancel': ui.modal = null; renderModal(); break;

    /* annual */
    case 'annual:year': ui.annualYear += Number(d.d); render(); break;

    /* important */
    case 'imp:add': {
      const title = ((document.getElementById('annivTitle') || {}).value || '').trim();
      const date = (document.getElementById('annivDate') || {}).value || '';
      if (!title) { toast('기념일 이름을 입력해 주세요'); break; }
      if (!date) { toast('날짜를 선택해 주세요'); break; }
      S.anniversaries.push({ id: St.uid(), title, date }); saveS(); render(); toast('기념일을 추가했어요');
      break;
    }
    case 'imp:del': S.anniversaries = S.anniversaries.filter(x => x.id !== d.id); saveS(); render(); break;

    /* moods */
    case 'mood:color': {
      const row = document.querySelector(`.mood-edit-row[data-row="${d.score}"]`);
      if (row) row.dataset.color = d.color;
      const slot = document.getElementById('blobSlot' + d.score);
      if (slot) slot.innerHTML = blob(Number(d.score), 48, d.color);
      el.parentElement.querySelectorAll('.swatch').forEach(x => x.classList.remove('sel'));
      el.classList.add('sel');
      break;
    }
    case 'mood:save': {
      document.querySelectorAll('.mood-edit-row').forEach(row => {
        const s = row.dataset.row;
        const inp = row.querySelector('input');
        S.moods[s] = { label: (inp.value || '').trim() || MOOD_DEFAULT[s].label, color: row.dataset.color || MOOD_DEFAULT[s].color };
      });
      saveS(); render(); toast('기분을 저장했어요');
      break;
    }

    /* activities */
    case 'act:gadd': {
      const inp = document.getElementById('newGroupName');
      const name = (inp.value || '').trim();
      if (!name) { toast('그룹 이름을 입력해 주세요'); break; }
      S.groups.push({ id: St.uid(), name, tags: [] }); saveS(); render();
      break;
    }
    case 'act:gdel': {
      const g = S.groups.find(x => x.id === d.gid);
      if (!g) break;
      ui.confirm = { title: '그룹 삭제', msg: `"${g.name}" 그룹과 태그 ${g.tags.length}개를 삭제할까요?\n기존 기록의 태그 표시는 남지만 새 기록에서는 고를 수 없어요.`, okText: '삭제', danger: true, onOk: () => { S.groups = S.groups.filter(x => x.id !== d.gid); saveS(); ui.confirm = null; render(); } };
      renderModal();
      break;
    }
    case 'act:tadd': {
      const g = S.groups.find(x => x.id === d.gid);
      if (!g) break;
      const emoji = (document.querySelector(`[data-newemoji="${d.gid}"]`) || {}).value || '';
      const name = ((document.querySelector(`[data-newtag="${d.gid}"]`) || {}).value || '').trim();
      if (!name) { toast('활동 이름을 입력해 주세요'); break; }
      g.tags.push({ id: St.uid(), name, emoji: emoji.trim() || '•' }); saveS(); render();
      break;
    }
    case 'act:tdel': {
      const g = S.groups.find(x => x.id === d.gid);
      if (g) { g.tags = g.tags.filter(t => t.id !== d.tid); saveS(); render(); }
      break;
    }

    /* lock */
    case 'lock:toggle': {
      const l = S.lock;
      if (!l.enabled) {
        if (!l.pinHash && !l.credentialId) { toast('먼저 Face ID 또는 4자리 PIN을 등록해 주세요'); break; }
        l.enabled = true; unlocked = true; saveS(); render();
      } else { l.enabled = false; saveS(); render(); }
      break;
    }
    case 'lock:faceid': registerFaceId(); break;
    case 'lock:pinsave': {
      const a = ((document.getElementById('pin1') || {}).value || '').trim();
      const b = ((document.getElementById('pin2') || {}).value || '').trim();
      if (!/^\d{4}$/.test(a)) { toast('숫자 4자리 PIN을 입력해 주세요'); break; }
      if (a !== b) { toast('두 PIN이 달라요'); break; }
      const salt = St.randomSalt();
      S.lock.pinSalt = salt; S.lock.pinHash = await St.sha256Hex(salt + ':' + a);
      if (!S.lock.enabled) S.lock.enabled = true;
      unlocked = true;
      saveS(); render(); toast('PIN을 저장했어요');
      break;
    }
    case 'lock:pinclear': { S.lock.pinHash = null; S.lock.pinSalt = null; if (!S.lock.credentialId) S.lock.enabled = false; unlocked = true; saveS(); render(); toast('PIN을 해제했어요'); break; }
    case 'lock:preview': { unlocked = false; pinBuf = ''; lockError = false; render(); break; }
    case 'lock:unlockface': unlockWithFaceId(); break;
    case 'lock:digit': lockDigit(d.d); break;
    case 'lock:del': pinBuf = pinBuf.slice(0, -1); render(); break;

    /* backup */
    case 'backup:csv': {
      const csv = St.buildCSV(S);
      St.download(`daylog-${todayStr()}.csv`, csv, 'text/csv;charset=utf-8');
      toast('CSV 파일을 내려받았어요');
      break;
    }
    case 'backup:json': {
      St.download(`daylog-backup-${todayStr()}.json`, St.buildJSON(S, photos), 'application/json');
      toast('JSON 백업을 내려받았어요');
      break;
    }
    case 'backup:import': { const inp = document.getElementById('importFile'); if (inp) inp.click(); break; }

    /* data */
    case 'data:sample': {
      ui.confirm = { title: '샘플 데이터 넣기', msg: '최근 20일치 가상 기록을 추가합니다. 기존 기록은 그대로 남고, 언제든 전체 초기화로 지울 수 있어요.', okText: '넣기', onOk: () => { sampleData(); ui.confirm = null; ui.month = new Date(); render(); toast('샘플 데이터를 넣었어요'); } };
      renderModal();
      break;
    }
    case 'data:reset': {
      ui.confirm = { title: '전체 초기화', msg: '모든 기록·사진·목표·기념일·잠금 설정을 이 기기에서 지웁니다.\n되돌릴 수 없어요. 계속할까요?', okText: '전부 지우기', danger: true, onOk: () => { resetAll(); render(); toast('모든 데이터를 지웠어요'); } };
      renderModal();
      break;
    }
  }
});

document.addEventListener('input', (e) => {
  const el = e.target.closest('[data-input]');
  if (!el) return;
  const k = el.dataset.input;
  if (k === 'memo' && ui.editor) ui.editor.memo = el.value;
  if (k === 'search' && ui.modal && ui.modal.type === 'search') {
    ui.modal.q = el.value;
    const box = document.getElementById('searchResults');
    if (box) box.innerHTML = searchResultsHTML(ui.modal);
  }
});

document.addEventListener('change', async (e) => {
  const el = e.target.closest('[data-change], [data-act="act:gname"]');
  if (!el) return;
  const k = el.dataset.change;
  if (k === 'ed-date' && ui.editor) ui.editor.date = el.value;
  else if (k === 'ed-time' && ui.editor) ui.editor.time = el.value;
  else if (k === 'photo') { await handlePhotoFiles(el.files); el.value = ''; }
  else if (k === 'import') { await handleImport(el.files[0]); el.value = ''; }
  else if (k === 'goal-period') { syncGoalPeriod(el); }
  if (el.dataset.act === 'act:gname') {
    const g = S.groups.find(x => x.id === el.dataset.gid);
    if (g) { g.name = el.value.trim() || g.name; saveS(); }
  }
});

const navStack = [location.hash || '#/record'];
window.addEventListener('hashchange', () => {
  ui.modal = null; ui.confirm = null;
  if (parseHash().name !== 'edit') ui.editor = null;
  navStack.push(location.hash || '#/record');
  render();
  window.scrollTo(0, 0);
});

/* ============================================================
   Boot
============================================================ */
render();
St.idbGetAll().then(list => {
  list.forEach(p => photos.set(p.id, p.dataUrl));
  render();
});

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}
