// DayLog — 100% on-device storage (localStorage + IndexedDB for photos)
import { MOOD_DEFAULT } from './icons.js';

const KEY = 'daylog.v1';

export function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

export function defaultActivities() {
  return [
    { id: 'g1', name: '감정/상태', tags: [
      { id: 't1', name: '불확실', emoji: '🤔' },
      { id: 't2', name: '감사', emoji: '🙏' },
      { id: 't3', name: '피곤', emoji: '😪' },
      { id: 't4', name: '스트레스', emoji: '😣' },
      { id: 't5', name: '설렘', emoji: '💓' },
      { id: 't6', name: '편안', emoji: '😌' },
    ]},
    { id: 'g2', name: '수면', tags: [
      { id: 't7', name: '잘 잠', emoji: '😴' },
      { id: 't8', name: '일찍 잠', emoji: '⏰' },
      { id: 't9', name: '늦게 잠', emoji: '🌙' },
      { id: 't10', name: '낮잠', emoji: '🛏️' },
    ]},
    { id: 'g3', name: '관계', tags: [
      { id: 't11', name: '가족', emoji: '👨‍👩‍👧' },
      { id: 't12', name: '친구', emoji: '👯' },
      { id: 't13', name: '데이트', emoji: '💕' },
      { id: 't14', name: '모임', emoji: '🎉' },
    ]},
    { id: 'g4', name: '업무/성장', tags: [
      { id: 't15', name: '업무', emoji: '💼' },
      { id: 't16', name: '회의', emoji: '🗣️' },
      { id: 't17', name: '독서', emoji: '📖' },
      { id: 't18', name: '공부', emoji: '📝' },
    ]},
    { id: 'g5', name: '취미/건강', tags: [
      { id: 't19', name: '골프', emoji: '⛳' },
      { id: 't20', name: '야구', emoji: '⚾' },
      { id: 't21', name: '운동', emoji: '🏃' },
      { id: 't22', name: '기도', emoji: '🙏' },
      { id: 't23', name: '외식', emoji: '🍽️' },
      { id: 't24', name: '커피', emoji: '☕' },
      { id: 't25', name: '휴식', emoji: '🛋️' },
    ]},
  ];
}

export function defaultState() {
  const moods = {};
  for (const k of Object.keys(MOOD_DEFAULT)) moods[k] = { ...MOOD_DEFAULT[k] };
  return {
    v: 1,
    entries: [],
    moods,
    groups: defaultActivities(),
    goals: [],
    anniversaries: [],
    lock: { enabled: false, credentialId: null, pinHash: null, pinSalt: null },
    name: '리얼준',
    created: Date.now(),
  };
}

export function loadState() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return defaultState();
    const s = JSON.parse(raw);
    const d = defaultState();
    return {
      ...d, ...s,
      moods: { ...d.moods, ...(s.moods || {}) },
      groups: Array.isArray(s.groups) ? s.groups : d.groups,
      entries: Array.isArray(s.entries) ? s.entries : [],
      goals: Array.isArray(s.goals) ? s.goals : [],
      anniversaries: Array.isArray(s.anniversaries) ? s.anniversaries : [],
      lock: { ...d.lock, ...(s.lock || {}) },
    };
  } catch (e) {
    return defaultState();
  }
}

export function saveState(s) {
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) { /* quota — photos live in IDB */ }
}

/* ---------------- IndexedDB photo store ---------------- */
let _dbp = null;
function db() {
  if (_dbp) return _dbp;
  _dbp = new Promise((res, rej) => {
    if (!('indexedDB' in window)) return rej(new Error('no idb'));
    const r = indexedDB.open('daylog-photos', 1);
    r.onupgradeneeded = () => {
      const d = r.result;
      if (!d.objectStoreNames.contains('photos')) d.createObjectStore('photos', { keyPath: 'id' });
    };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
  return _dbp;
}

export async function idbPut(id, dataUrl) {
  const d = await db();
  return new Promise((res, rej) => {
    const tx = d.transaction('photos', 'readwrite');
    tx.objectStore('photos').put({ id, dataUrl, at: Date.now() });
    tx.oncomplete = () => res(true);
    tx.onerror = () => rej(tx.error);
  });
}

export async function idbDelete(id) {
  try {
    const d = await db();
    await new Promise((res, rej) => {
      const tx = d.transaction('photos', 'readwrite');
      tx.objectStore('photos').delete(id);
      tx.oncomplete = () => res(true);
      tx.onerror = () => rej(tx.error);
    });
  } catch (e) { /* ignore */ }
}

export async function idbGetAll() {
  try {
    const d = await db();
    return await new Promise((res, rej) => {
      const out = [];
      const tx = d.transaction('photos', 'readonly');
      const rq = tx.objectStore('photos').getAll();
      rq.onsuccess = () => { out.push(...(rq.result || [])); };
      tx.oncomplete = () => res(out);
      tx.onerror = () => rej(tx.error);
    });
  } catch (e) { return []; }
}

export async function idbClear() {
  try {
    const d = await db();
    await new Promise((res, rej) => {
      const tx = d.transaction('photos', 'readwrite');
      tx.objectStore('photos').clear();
      tx.oncomplete = () => res(true);
      tx.onerror = () => rej(tx.error);
    });
  } catch (e) { /* ignore */ }
}

/* ---------------- Photo resize ---------------- */
export function resizeImage(file, maxSide = 800, quality = 0.72) {
  return new Promise((res, rej) => {
    const fr = new FileReader();
    fr.onload = () => {
      const img = new Image();
      img.onload = () => {
        let { width: w, height: h } = img;
        const scale = Math.min(1, maxSide / Math.max(w, h));
        w = Math.round(w * scale); h = Math.round(h * scale);
        const cv = document.createElement('canvas');
        cv.width = w; cv.height = h;
        const ctx = cv.getContext('2d');
        ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        res(cv.toDataURL('image/jpeg', quality));
      };
      img.onerror = () => rej(new Error('image load failed'));
      img.src = fr.result;
    };
    fr.onerror = () => rej(fr.error);
    fr.readAsDataURL(file);
  });
}

/* ---------------- Backup / export ---------------- */
export function buildCSV(state) {
  const tagName = {};
  state.groups.forEach(g => g.tags.forEach(t => { tagName[t.id] = t.name; }));
  const q = v => '"' + String(v ?? '').replace(/"/g, '""') + '"';
  const rows = [['날짜', '시간', '기분', '점수', '활동', '메모', '중요한날', '사진수'].map(q).join(',')];
  const sorted = [...state.entries].sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
  for (const e of sorted) {
    rows.push([
      e.date, e.time, (state.moods[e.mood] || {}).label || '', e.mood,
      (e.activities || []).map(id => tagName[id] || id).join('; '),
      e.memo || '', e.starred ? 'Y' : 'N', (e.photos || []).length,
    ].map(q).join(','));
  }
  return '\uFEFF' + rows.join('\r\n');
}

export function buildJSON(state, photosMap) {
  const photos = {};
  photosMap.forEach((v, k) => { photos[k] = v; });
  return JSON.stringify({ app: 'DayLog', version: 1, exportedAt: new Date().toISOString(), state, photos }, null, 1);
}

export function download(filename, text, mime) {
  const b = new Blob([text], { type: mime });
  const url = URL.createObjectURL(b);
  const a = document.createElement('a');
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 3000);
}

export async function sha256Hex(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
}

export function randomSalt() {
  const a = new Uint8Array(16);
  crypto.getRandomValues(a);
  return [...a].map(b => b.toString(16).padStart(2, '0')).join('');
}
