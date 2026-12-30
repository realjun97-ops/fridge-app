// DayLog — organic mood blob characters & UI icons (hand-crafted SVG)

export const MOOD_ORDER = [5, 4, 3, 2, 1];
export const MOOD_DEFAULT = {
  5: { label: '정말 좋음', color: '#18B884' },
  4: { label: '좋음', color: '#82D135' },
  3: { label: '보통', color: '#4CA7DC' },
  2: { label: '나쁨', color: '#F59626' },
  1: { label: '끔찍함', color: '#ED3E4C' },
};

// Organic pear/bean shape (Daylio-like), slightly tilted, broad bottom.
const BLOB_PATH = 'M51 4 C69 4 84 21 91 46 C98 72 84 95 50 95 C16 95 2 72 9 46 C16 21 33 4 51 4 Z';

function face(score) {
  const eye = '#1B1B1F';
  const eyes = `<circle cx="37.5" cy="49" r="4.4" fill="${eye}"/><circle cx="62.5" cy="49" r="4.4" fill="${eye}"/>`;
  if (score === 5) {
    return `${eyes}<path d="M31 58 Q50 64 69 58 Q67 82 50 82 Q33 82 31 58 Z" fill="${eye}"/><path d="M37 61 Q50 65 63 61 Q61 68 50 68 Q39 68 37 61 Z" fill="#fff"/>`;
  }
  if (score === 4) {
    return `${eyes}<path d="M35 61 Q50 75 65 61" fill="none" stroke="${eye}" stroke-width="4.4" stroke-linecap="round"/>`;
  }
  if (score === 3) {
    return `${eyes}<path d="M37 63 L63 63" fill="none" stroke="${eye}" stroke-width="4.4" stroke-linecap="round"/>`;
  }
  if (score === 2) {
    return `${eyes}<path d="M36 70 Q50 57 64 70" fill="none" stroke="${eye}" stroke-width="4.4" stroke-linecap="round"/>`;
  }
  return `<path d="M26 43 L42 50" stroke="${eye}" stroke-width="4.4" stroke-linecap="round"/><path d="M74 43 L58 50" stroke="${eye}" stroke-width="4.4" stroke-linecap="round"/>${eyes}<path d="M34 73 Q50 58 66 73" fill="none" stroke="${eye}" stroke-width="4.4" stroke-linecap="round"/>`;
}

/**
 * Mood blob SVG.
 * @param {number} score 1..5
 * @param {number} size  px
 * @param {string} [color]
 * @param {boolean} [opt.plain] no face (for tiny gauge badges)
 */
export function blob(score, size = 60, color, opt = {}) {
  const c = color || (MOOD_DEFAULT[score] && MOOD_DEFAULT[score].color) || '#CCCCCC';
  const s = opt.plain ? '' : face(score);
  const id = 'g' + Math.random().toString(36).slice(2, 7);
  return `<svg class="blob-svg" width="${size}" height="${size}" viewBox="0 0 100 100" aria-hidden="true">` +
    `<defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c}"/><stop offset="1" stop-color="${shade(c, -8)}"/></linearGradient></defs>` +
    `<g transform="rotate(-4 50 50)"><path d="${BLOB_PATH}" fill="url(#${id})"/>${s}</g></svg>`;
}

export function normHex(hex) {
  if (typeof hex !== 'string') return '#CCCCCC';
  let h = hex.trim();
  if (/^#[0-9a-fA-F]{3}$/.test(h)) h = '#' + h[1] + h[1] + h[2] + h[2] + h[3] + h[3];
  if (!/^#[0-9a-fA-F]{6}$/.test(h)) return '#CCCCCC';
  return h;
}

export function shade(hex, amt) {
  try {
    const n = parseInt(normHex(hex).slice(1), 16);
    let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    r = Math.max(0, Math.min(255, r + amt));
    g = Math.max(0, Math.min(255, g + amt));
    b = Math.max(0, Math.min(255, b + amt));
    return '#' + ((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1);
  } catch (e) { return hex; }
}

export function withAlpha(hex, a) {
  try {
    const n = parseInt(normHex(hex).slice(1), 16);
    return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
  } catch (e) { return hex; }
}

const st = 'fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"';
const stFill = 'fill="currentColor"';

export const ICON = {
  trophy: `<svg width="26" height="26" viewBox="0 0 24 24"><g ${st} stroke-width="1.8"><path d="M8 4h8v5a4 4 0 0 1-8 0V4z" fill="#FFC83D" stroke="#E2A21B"/><path d="M8 5H5v2a3 3 0 0 0 3 3M16 5h3v2a3 3 0 0 1-3 3"/><path d="M12 13v4M9 20h6M10 17h4v3h-4z" fill="#FFC83D"/></g></svg>`,
  search: `<svg width="24" height="24" viewBox="0 0 24 24"><g ${st}><circle cx="11" cy="11" r="6.2"/><path d="M15.8 15.8 20 20"/></g></svg>`,
  chevL: `<svg width="16" height="16" viewBox="0 0 24 24"><path d="M14.5 6 8.5 12l6 6" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  chevR: `<svg width="16" height="16" viewBox="0 0 24 24"><path d="M9.5 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  plus: `<svg width="28" height="28" viewBox="0 0 24 24"><path d="M12 5v14M5 12h14" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg>`,
  navRecord: `<svg width="26" height="26" viewBox="0 0 24 24"><rect x="5" y="3.5" width="14" height="17" rx="2.5" ${st}/><path d="M8.5 8h7M8.5 12h7M8.5 16h4" ${st}/></svg>`,
  navStats: `<svg width="26" height="26" viewBox="0 0 24 24"><path d="M4 19V5M4 19h16" ${st}/><path d="M7.5 16v-4M11.5 16V8M15.5 16v-6M19 16v-2" ${st} stroke-width="2.6"/><circle cx="7.5" cy="9" r="1.6" fill="currentColor"/><path d="M6 11.5 10 7l4 2 4-4" ${st} stroke-width="1.5"/></svg>`,
  navCalendar: `<svg width="26" height="26" viewBox="0 0 24 24"><rect x="4" y="5.5" width="16" height="14" rx="2.5" ${st}/><path d="M4 10h16M8 3.5v4M16 3.5v4" ${st}/></svg>`,
  navMore: `<svg width="26" height="26" viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5" ${st}/><circle cx="8.3" cy="12" r="1.4" fill="currentColor"/><circle cx="12" cy="12" r="1.4" fill="currentColor"/><circle cx="15.7" cy="12" r="1.4" fill="currentColor"/></svg>`,
  share: `<svg width="22" height="22" viewBox="0 0 24 24"><g ${st} stroke-width="1.8"><path d="M12 14V4M8.5 7 12 3.5 15.5 7"/><path d="M7 11H5.5v8.5h13V11H17"/></g></svg>`,
  back: `<svg width="26" height="26" viewBox="0 0 24 24"><path d="M14.5 5 7.5 12l7 7" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  check: `<svg width="22" height="22" viewBox="0 0 24 24"><path d="M5 12.5 10 17.5 19 7" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  star: `<svg width="22" height="22" viewBox="0 0 24 24"><path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9-5.2-2.8-5.2 2.8 1-5.9-4.3-4.1 5.9-.8z" fill="currentColor"/></svg>`,
  starOut: `<svg width="22" height="22" viewBox="0 0 24 24"><path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9-5.2-2.8-5.2 2.8 1-5.9-4.3-4.1 5.9-.8z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>`,
  close: `<svg width="20" height="20" viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>`,
  trash: `<svg width="20" height="20" viewBox="0 0 24 24"><g ${st} stroke-width="1.8"><path d="M5 7h14M9 7V4.5h6V7M7 7l1 12.5h8L17 7"/></g></svg>`,
  edit: `<svg width="20" height="20" viewBox="0 0 24 24"><g ${st} stroke-width="1.8"><path d="M4 20l1-4.5L16 4.5l3.5 3.5L8.5 19z"/><path d="M13.5 7l3.5 3.5"/></g></svg>`,
  camera: `<svg width="22" height="22" viewBox="0 0 24 24"><g ${st} stroke-width="1.8"><path d="M4 8.5h3l1.5-2.5h7L17 8.5h3v11H4z"/><circle cx="12" cy="13.5" r="3.3"/></g></svg>`,
  lock: `<svg width="22" height="22" viewBox="0 0 24 24"><g ${st} stroke-width="1.8"><rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/><circle cx="12" cy="15.5" r="1.3" fill="currentColor"/></g></svg>`,
  faceid: `<svg width="24" height="24" viewBox="0 0 24 24"><g ${st} stroke-width="1.9"><path d="M4 8.5V6a2 2 0 0 1 2-2h2.5M15.5 4H18a2 2 0 0 1 2 2v2.5M20 15.5V18a2 2 0 0 1-2 2h-2.5M8.5 20H6a2 2 0 0 1-2-2v-2.5"/><path d="M9 9.5v1.5M15 9.5v1.5M12 9.5v4h-1"/><path d="M9 16c1.8 1.3 4.2 1.3 6 0"/></g></svg>`,
  chevDown: `<svg width="22" height="22" viewBox="0 0 24 24"><path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  chevRightSm: `<svg width="18" height="18" viewBox="0 0 24 24"><path d="M9 5.5l6.5 6.5L9 18.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  line: `<svg width="22" height="22" viewBox="0 0 24 24"><path d="M4 17l4.5-6 4 3.5L20 6.5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  bar: `<svg width="22" height="22" viewBox="0 0 24 24"><path d="M5 19V11M10 19V5M15 19v-6M20 19v-9" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>`,
  more: `<svg width="22" height="22" viewBox="0 0 24 24"><circle cx="6" cy="12" r="1.6" fill="currentColor"/><circle cx="12" cy="12" r="1.6" fill="currentColor"/><circle cx="18" cy="12" r="1.6" fill="currentColor"/></svg>`,
  flame: `<span class="flameEmoji">🔥</span>`,
};

// Group / menu colorful rounded-square icons
export function tile(icon, bg) {
  return `<span class="tile" style="background:${bg}">${icon}</span>`;
}

export const TILE = {
  goal: `<svg width="24" height="24" viewBox="0 0 24 24"><g fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4"/><circle cx="12" cy="12" r="1.2" fill="#fff"/></g><path d="M12 12l6-6" stroke="#fff" stroke-width="2" stroke-linecap="round"/></svg>`,
  week: `<svg width="24" height="24" viewBox="0 0 24 24"><g fill="none" stroke="#fff" stroke-width="2"><rect x="4" y="5" width="16" height="15" rx="2.5"/><path d="M8 3v4M16 3v4M4 9.5h16"/></g><text x="12" y="17.6" text-anchor="middle" font-size="8.5" font-weight="800" fill="#fff">7</text></svg>`,
  year: `<svg width="24" height="24" viewBox="0 0 24 24"><g fill="none" stroke="#fff" stroke-width="2"><rect x="4" y="5" width="16" height="15" rx="2.5"/><path d="M8 3v4M16 3v4M4 9.5h16"/></g><text x="12" y="17.4" text-anchor="middle" font-size="6.4" font-weight="800" fill="#fff">12</text></svg>`,
  important: `<svg width="24" height="24" viewBox="0 0 24 24"><g fill="none" stroke="#fff" stroke-width="2"><rect x="4" y="5" width="16" height="15" rx="2.5"/><path d="M8 3v4M16 3v4"/></g><path d="M12 9.3l1.2 2.5 2.7.4-2 1.9.5 2.7-2.4-1.3-2.4 1.3.5-2.7-2-1.9 2.7-.4z" fill="#fff"/></svg>`,
  gallery: `<svg width="24" height="24" viewBox="0 0 24 24"><g fill="#fff"><rect x="4" y="4" width="7" height="7" rx="1.6"/><rect x="13" y="4" width="7" height="7" rx="1.6"/><rect x="4" y="13" width="7" height="7" rx="1.6"/><rect x="13" y="13" width="7" height="7" rx="1.6"/></g></svg>`,
  trophy: `<svg width="24" height="24" viewBox="0 0 24 24"><g fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 4h8v5a4 4 0 0 1-8 0V4z" fill="#fff"/><path d="M8 5H5.5v2a3 3 0 0 0 2.5 2.9M16 5h2.5v2A3 3 0 0 1 16 9.9"/><path d="M12 13v4M9 20h6M10 17h4v3h-4z"/></g></svg>`,
  moods: `<svg width="24" height="24" viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5" fill="none" stroke="#fff" stroke-width="2"/><circle cx="9" cy="10.5" r="1.3" fill="#fff"/><circle cx="15" cy="10.5" r="1.3" fill="#fff"/><path d="M8.5 14.5q3.5 3 7 0" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round"/></svg>`,
  activities: `<svg width="24" height="24" viewBox="0 0 24 24"><g fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="5.5" r="2"/><path d="M12 8v5l-3.5 5M12 13l3.5 5M7 10.5l5 1 5-1"/></g></svg>`,
  backup: `<svg width="24" height="24" viewBox="0 0 24 24"><g fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v10M8 10l4 4 4-4"/><path d="M5 15v3.5h14V15"/></g></svg>`,
  data: `<svg width="24" height="24" viewBox="0 0 24 24"><g fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round"><path d="M4 7h16M4 12h16M4 17h10"/></g><circle cx="18" cy="17" r="2" fill="#fff"/></svg>`,
};
