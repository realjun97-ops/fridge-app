/* 코리아 대부옹 — UI (캔버스 보드·HUD·모달·게임 진행) */
(function () {
  const KO = window.KO, E = KO.Engine;
  const $ = (id) => document.getElementById(id);
  const fmt = KO.formatWon;
  const shortFmt = KO.formatShort;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const rnd = (n) => Math.floor(Math.random() * n);

  // ---------------- 상태 ----------------
  let G = null;
  let phase = 'title';            // title | idle | busy | prompt | over
  let cam = { x: KO.WORLD / 2, y: KO.WORLD / 2, zoom: 0.75 };
  let camAnim = null;
  let camUserMoved = false;
  let view = { w: 390, h: 500, dpr: 1 };
  let selectedTile = null;
  let diceCount = 1;
  let forcedDice = null;
  let lastDice = null;
  let soundOn = true;
  try { soundOn = localStorage.getItem('korea_daoboo_sound') !== '0'; } catch (e) {}
  let modalOpen = false, modalClosable = true, modalOnClose = null;
  let toastTimer = null, bannerTimer = null;
  let shopState = null;
  let bankState = null;
  let insState = null;
  let titleCfg = { mode: 'solo', humans: 1, winCond: 'last', targetAssets: 50000000, startCash: 10000000 };
  let rafId = null;
  let resultTimer = null;

  const canvas = $('board');
  const ctx = canvas.getContext('2d');
  const mini = $('minimap');
  const mctx = mini.getContext('2d');
  const overlay = $('modalOverlay');
  const modalBox = $('modalBox');

  const FONT = '-apple-system, BlinkMacSystemFont, "Apple SD Gothic Neo", "Malgun Gothic", "Noto Sans CJK KR", "Noto Sans KR", sans-serif';

  // ---------------- 사운드 (Web Audio 레트로) ----------------
  let actx = null;
  function sound(type) {
    if (!soundOn) return;
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      if (actx.state === 'suspended') actx.resume();
      const now = actx.currentTime;
      const beep = (freq, start, dur, wave, vol) => {
        const o = actx.createOscillator(), g = actx.createGain();
        o.type = wave || 'square';
        o.frequency.setValueAtTime(freq, now + start);
        g.gain.setValueAtTime(vol || 0.05, now + start);
        g.gain.exponentialRampToValueAtTime(0.0001, now + start + dur);
        o.connect(g); g.connect(actx.destination);
        o.start(now + start); o.stop(now + start + dur + 0.03);
      };
      switch (type) {
        case 'click': beep(660, 0, 0.05, 'square', 0.04); break;
        case 'dice': for (let i = 0; i < 5; i++) beep(280 + Math.random() * 520, i * 0.05, 0.05, 'square', 0.04); break;
        case 'step': beep(520, 0, 0.035, 'triangle', 0.04); break;
        case 'coin': beep(880, 0, 0.07, 'square', 0.05); beep(1320, 0.07, 0.1, 'square', 0.05); break;
        case 'bad': beep(220, 0, 0.15, 'sawtooth', 0.05); beep(160, 0.13, 0.2, 'sawtooth', 0.05); break;
        case 'card': beep(600, 0, 0.05, 'square', 0.04); beep(900, 0.05, 0.08, 'square', 0.04); break;
        case 'turn': beep(440, 0, 0.07, 'triangle', 0.05); beep(660, 0.08, 0.1, 'triangle', 0.05); break;
        case 'win': [523, 659, 784, 1047].forEach((f, i) => beep(f, i * 0.12, 0.18, 'triangle', 0.06)); break;
        case 'alert': beep(780, 0, 0.1, 'square', 0.05); beep(780, 0.14, 0.1, 'square', 0.05); break;
      }
    } catch (e) { /* audio not available */ }
  }

  // ---------------- 토스트 / 배너 / 플로팅 ----------------
  function showToast(text, ms) {
    const el = $('toast');
    el.innerHTML = text;
    el.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.add('hidden'), ms || 2200);
  }
  function showBanner(text, ms) {
    const el = $('turnBanner');
    el.textContent = text;
    el.classList.remove('hidden');
    clearTimeout(bannerTimer);
    bannerTimer = setTimeout(() => el.classList.add('hidden'), ms || 1500);
  }
  function floatFx(text, kind, tileIdx) {
    if (tileIdx == null) return;
    const c = tileCenter(tileIdx);
    const s = worldToScreen(c.x, c.y);
    const el = document.createElement('div');
    el.className = 'fx-float ' + (kind || '');
    el.textContent = text;
    el.style.left = s.x + 'px';
    el.style.top = (s.y - 8) + 'px';
    $('fxLayer').appendChild(el);
    setTimeout(() => el.remove(), 1450);
  }

  // ---------------- 모달 코어 ----------------
  function showModal(html, opts) {
    opts = opts || {};
    modalBox.className = opts.wide ? 'wide' : '';
    modalBox.innerHTML = html;
    overlay.classList.remove('hidden');
    modalOpen = true;
    modalClosable = opts.closable !== false;
    modalOnClose = opts.onClose || null;
    modalBox.scrollTop = 0;
  }
  function closeModal(skipCb) {
    overlay.classList.add('hidden');
    modalBox.innerHTML = '';
    modalOpen = false;
    modalOnClose = null;
    if (!skipCb && modalOnClose) { const cb = modalOnClose; modalOnClose = null; cb(); }
  }
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay && modalOpen && modalClosable) closeModal();
  });
  function bindClose(id, cb) {
    const b = document.getElementById(id || 'mClose');
    if (b) b.addEventListener('click', () => { sound('click'); if (cb) cb(); else if (modalOpen) closeModal(); });
  }
  function headHTML(title, sub, closable) {
    return `<div class="m-head"><span class="m-title">${title}${sub ? `<span class="m-sub">${sub}</span>` : ''}</span>${closable !== false ? `<button class="m-close" id="mClose" aria-label="닫기">✕</button>` : ''}</div>`;
  }
  function infoRow(k, v) { return `<div class="info-row"><span class="k">${k}</span><span class="v">${v}</span></div>`; }

  // ---------------- 캔버스 / 좌표 ----------------
  function tileCenter(idx) {
    const r = KO.RING[idx];
    return { x: r[0] * KO.CELL + KO.CELL / 2, y: r[1] * KO.CELL + KO.CELL / 2 };
  }
  function worldToScreen(wx, wy) {
    return { x: (wx - cam.x) * cam.zoom + view.w / 2, y: (wy - cam.y) * cam.zoom + view.h / 2 };
  }
  function screenToWorld(sx, sy) {
    return { x: (sx - view.w / 2) / cam.zoom + cam.x, y: (sy - view.h / 2) / cam.zoom + cam.y };
  }
  function fitZoom() { return clamp(view.w / (KO.CELL * 4.9), 0.5, 1.15); }

  function clampCam() {
    const hw = view.w / 2 / cam.zoom, hh = view.h / 2 / cam.zoom;
    cam.x = hw * 2 < KO.WORLD ? clamp(cam.x, hw, KO.WORLD - hw) : KO.WORLD / 2;
    cam.y = hh * 2 < KO.WORLD ? clamp(cam.y, hh, KO.WORLD - hh) : KO.WORLD / 2;
  }

  function resizeCanvas() {
    const rect = $('boardWrap').getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    view.w = Math.max(100, rect.width); view.h = Math.max(100, rect.height); view.dpr = dpr;
    canvas.width = Math.round(view.w * dpr); canvas.height = Math.round(view.h * dpr);
  }

  function requestDraw() {
    if (rafId) return;
    rafId = requestAnimationFrame(tick);
  }
  function tick(now) {
    rafId = null;
    if (camAnim) {
      const t = clamp((now - camAnim.t0) / camAnim.dur, 0, 1);
      const e = 1 - Math.pow(1 - t, 3);
      cam.x = camAnim.x0 + (camAnim.x1 - camAnim.x0) * e;
      cam.y = camAnim.y0 + (camAnim.y1 - camAnim.y0) * e;
      cam.zoom = camAnim.z0 + (camAnim.z1 - camAnim.z0) * e;
      if (t >= 1) camAnim = null;
      clampCam();
      requestDraw();
    }
    drawBoard();
  }
  function setCameraTarget(x, y, zoom, dur) {
    zoom = clamp(zoom, 0.34, 1.9);
    const hw = view.w / 2 / zoom, hh = view.h / 2 / zoom;
    x = hw * 2 < KO.WORLD ? clamp(x, hw, KO.WORLD - hw) : KO.WORLD / 2;
    y = hh * 2 < KO.WORLD ? clamp(y, hh, KO.WORLD - hh) : KO.WORLD / 2;
    camAnim = { x0: cam.x, y0: cam.y, z0: cam.zoom, x1: x, y1: y, z1: zoom, t0: performance.now(), dur: dur == null ? 420 : dur };
    requestDraw();
  }
  function focusTile(idx, dur) {
    const c = tileCenter(idx);
    setCameraTarget(c.x, c.y, cam.zoom, dur == null ? 420 : dur);
  }
  function focusOnPlayer(p) { if (p) focusTile(p.pos, 400); }
  function setZoom(z) {
    z = clamp(z, 0.34, 1.9);
    setCameraTarget(cam.x, cam.y, z, 180);
  }

  // ---------------- 보드 렌더링 ----------------
  const DECOR = (function () {
    const C = KO.CELL, arr = [];
    // 북쪽 스카이라인 (수도권) 1열 타워
    const towers = [[1.6, 2.0, 0.9, 2.5, '#7fa7cf'], [2.7, 2.9, 0.8, 1.6, '#9db8d9'], [3.8, 2.2, 1.0, 2.4, '#6d97c2'], [5.1, 1.8, 1.2, 2.9, '#88aed4'], [6.6, 2.7, 0.8, 2.0, '#a3bddc'], [7.7, 1.6, 1.1, 3.1, '#729cc8'], [9.1, 2.4, 0.9, 2.3, '#8fb3d8'], [10.3, 1.8, 1.3, 2.9, '#6b94bf'], [11.9, 2.7, 0.8, 2.0, '#9db8d9'], [1.8, 4.6, 1.0, 1.0, '#b7c9de'], [3.6, 4.9, 0.8, 0.9, '#9fb8d4'], [5.9, 4.5, 1.2, 1.1, '#c2d1e3'], [8.2, 4.8, 0.9, 0.9, '#a9c0d9'], [10.0, 4.5, 1.1, 1.1, '#b7c9de'], [11.8, 4.9, 0.8, 0.9, '#9fb8d4']];
    towers.forEach((t) => arr.push({ type: 'tower', x: t[0] * C, y: t[1] * C, w: t[2] * C, h: t[3] * C, c: t[4] }));
    // 남쪽 주택가 (3줄)
    let hi = 0;
    [8.9, 10.05, 11.25].forEach((rowY, r) => {
      for (let k = 0; k < 6; k++) {
        const x = (1.5 + k * 1.88 + (r % 2) * 0.5) * C;
        if (x + 0.95 * C > 12.9 * C) continue;
        arr.push({ type: 'house', x, y: rowY * C, w: 0.9 * C, h: 0.82 * C, c: ['#e9d7b0', '#dcc49a', '#f0e0bf'][hi % 3], roof: ['#c65b45', '#5f86b8', '#b8862e', '#7e9a58'][hi % 4] });
        hi++;
      }
    });
    // 나무 · 덤불
    const trees = [[1.5, 5.4], [3.4, 4.0], [5.3, 5.5], [7.3, 4.2], [9.4, 5.4], [11.3, 4.1], [12.4, 5.6], [2.2, 8.3], [4.8, 8.4], [7.6, 8.2], [10.2, 8.4], [12.3, 8.2], [2.4, 12.5], [5.2, 12.4], [8.2, 12.5], [11.4, 12.4], [0.0, 0.0]];
    trees.forEach((t) => { if (t[0] > 0) arr.push({ type: 'tree', x: t[0] * C, y: t[1] * C }); });
    // 산호색 부시
    const bushes = [[1.3, 7.1], [3.2, 6.9], [5.8, 7.9], [8.8, 6.6], [10.8, 7.9], [12.6, 6.9], [2.9, 9.7], [6.9, 9.8], [11.0, 9.7], [4.2, 11.0], [9.5, 11.0]];
    bushes.forEach((b) => arr.push({ type: 'bush', x: b[0] * C, y: b[1] * C }));
    return arr;
  })();

  function rr(c, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    c.beginPath();
    c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
  }
  function fitFont(c, text, maxW, size, weight) {
    let s = size;
    c.font = `${weight || 800} ${s}px ${FONT}`;
    while (c.measureText(text).width > maxW && s > 8) { s -= 0.5; c.font = `${weight || 800} ${s}px ${FONT}`; }
    return s;
  }

  function drawBoard() {
    const c = ctx, dpr = view.dpr;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, view.w, view.h);
    c.fillStyle = '#7cae63';
    c.fillRect(0, 0, view.w, view.h);
    // 월드 변환
    c.save();
    c.translate(view.w / 2, view.h / 2);
    c.scale(cam.zoom, cam.zoom);
    c.translate(-cam.x, -cam.y);
    drawWorld(c);
    c.restore();
  }

  function drawWorld(c) {
    const C = KO.CELL, W = KO.WORLD;
    // 잔디
    c.fillStyle = '#86b96c';
    c.fillRect(-C, -C, W + C * 2, W + C * 2);
    // 안쪽 광장
    const ix = C * 0.95, iy = C * 0.95, iw = W - C * 1.9;
    rr(c, ix, iy, iw, iw, 28); c.fillStyle = '#a3cd82'; c.fill();
    c.lineWidth = 6; c.strokeStyle = '#6f9d59'; c.stroke();

    // 한강 (곡선 밴드)
    c.save();
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(C * 1.0, C * 7.9);
    c.bezierCurveTo(C * 4.2, C * 6.2, C * 6.2, C * 8.4, C * 8.2, C * 7.3);
    c.bezierCurveTo(C * 10.2, C * 6.2, C * 11.6, C * 7.3, C * 13.0, C * 6.7);
    c.strokeStyle = '#5fa9d8'; c.lineWidth = C * 1.15; c.stroke();
    c.strokeStyle = '#8fcdf0'; c.lineWidth = C * 0.62; c.stroke();
    c.strokeStyle = 'rgba(255,255,255,.35)'; c.lineWidth = C * 0.08; c.stroke();
    c.restore();

    // 건물/나무 데코
    for (const d of DECOR) {
      if (d.type === 'tower') {
        rr(c, d.x, d.y, d.w, d.h, 8); c.fillStyle = d.c; c.fill();
        c.strokeStyle = 'rgba(255,255,255,.5)'; c.lineWidth = 2;
        for (let wy = d.y + 14; wy < d.y + d.h - 10; wy += 18) {
          for (let wx = d.x + 9; wx < d.x + d.w - 9; wx += 16) {
            c.fillStyle = 'rgba(255,255,255,.55)'; c.fillRect(wx, wy, 7, 8);
          }
        }
        c.fillStyle = 'rgba(0,0,0,.12)'; c.fillRect(d.x + d.w - 5, d.y + 6, 5, d.h - 6);
      } else if (d.type === 'house') {
        c.fillStyle = d.c; rr(c, d.x, d.y + d.h * 0.42, d.w, d.h * 0.58, 5); c.fill();
        c.beginPath(); c.moveTo(d.x - 5, d.y + d.h * 0.46); c.lineTo(d.x + d.w / 2, d.y - 3); c.lineTo(d.x + d.w + 5, d.y + d.h * 0.46); c.closePath();
        c.fillStyle = d.roof || '#c65b45'; c.fill();
        c.fillStyle = '#7a5a3a'; c.fillRect(d.x + d.w * 0.42, d.y + d.h * 0.66, d.w * 0.18, d.h * 0.34);
        c.fillStyle = 'rgba(255,255,255,.55)'; c.fillRect(d.x + d.w * 0.14, d.y + d.h * 0.58, d.w * 0.16, d.h * 0.16);
      } else if (d.type === 'bush') {
        c.beginPath(); c.arc(d.x, d.y, 16, 0, Math.PI * 2); c.fillStyle = '#6fa85a'; c.fill();
        c.beginPath(); c.arc(d.x + 13, d.y + 4, 12, 0, Math.PI * 2); c.fillStyle = '#7cb866'; c.fill();
      } else {
        c.fillStyle = '#6b4a2a'; c.fillRect(d.x - 4, d.y + 6, 8, 22);
        c.beginPath(); c.arc(d.x, d.y, 24, 0, Math.PI * 2); c.fillStyle = '#4e8f4b'; c.fill();
        c.beginPath(); c.arc(d.x - 5, d.y - 5, 15, 0, Math.PI * 2); c.fillStyle = '#63a85c'; c.fill();
      }
    }

    // 중앙 엠블럼
    const mx = W / 2, my = W / 2;
    c.save();
    c.beginPath(); c.arc(mx, my, C * 1.32, 0, Math.PI * 2);
    c.fillStyle = 'rgba(255,247,222,.9)'; c.fill();
    c.lineWidth = 7; c.strokeStyle = '#c9953b'; c.stroke();
    c.beginPath(); c.arc(mx, my, C * 1.13, 0, Math.PI * 2); c.lineWidth = 3; c.strokeStyle = '#e2b96a'; c.stroke();
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillStyle = '#7a3b12'; c.font = `900 ${Math.round(C * 0.36)}px ${FONT}`;
    c.fillText('코리아', mx, my - C * 0.38);
    c.fillStyle = '#b0271c'; c.font = `900 ${Math.round(C * 0.48)}px ${FONT}`;
    c.fillText('대부옹', mx, my + C * 0.05);
    c.fillStyle = '#8a6a3f'; c.font = `800 ${Math.round(C * 0.145)}px ${FONT}`;
    c.fillText('KOREA RICHMAN', mx, my + C * 0.5);
    c.restore();

    // 타일
    for (let i = 0; i < KO.CELLS; i++) drawTile(c, i);

    // 신 토큰 (맵 위)
    if (G) {
      for (const e of G.gods) {
        if (e.holder != null || e.tile == null) continue;
        const [cx, cy] = KO.RING[e.tile];
        const gx = cx * C + 26, gy = cy * C + 26;
        const gd = KO.godDef(e.gid);
        c.beginPath(); c.arc(gx, gy, 16, 0, Math.PI * 2);
        c.fillStyle = gd.color; c.fill(); c.lineWidth = 3; c.strokeStyle = '#fff3c4'; c.stroke();
        c.fillStyle = '#fff'; c.font = `900 17px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle';
        c.fillText(gd.glyph, gx, gy + 1);
      }
    }

    // 플레이어 말
    if (G) {
      const byTile = {};
      for (const p of G.players) { if (p.bankrupt) continue; (byTile[p.pos] = byTile[p.pos] || []).push(p); }
      for (const k in byTile) {
        const list = byTile[k];
        const n = list.length;
        list.forEach((p, i) => {
          const [cx, cy] = KO.RING[p.pos];
          const off = n === 1 ? 0 : (i - (n - 1) / 2) * 27;
          const px = cx * C + C / 2 + off, py = cy * C + C - 20;
          const rad = n > 2 ? 15 : 17;
          const isCur = G.turnIndex === p.id && !G.over;
          if (isCur) {
            c.beginPath(); c.arc(px, py, rad + 4, 0, Math.PI * 2); c.lineWidth = 3.5; c.strokeStyle = '#ffe66a'; c.stroke();
          }
          c.beginPath(); c.arc(px, py, rad, 0, Math.PI * 2);
          c.fillStyle = p.color; c.fill(); c.lineWidth = 3; c.strokeStyle = '#fff8e0'; c.stroke();
          c.fillStyle = '#fff'; c.font = `900 ${rad > 15 ? 13 : 12}px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle';
          c.fillText(p.name.slice(0, 1), px, py + 1);
        });
      }
    }
  }

  function drawTile(c, i) {
    const C = KO.CELL, [cx, cy] = KO.RING[i];
    const x = cx * C + 5, y = cy * C + 5, s = C - 10;
    const tile = KO.TILES[i];
    c.save();
    // 그림자
    c.fillStyle = 'rgba(40,25,10,.28)';
    rr(c, x + 3, y + 5, s, s, 12); c.fill();

    if (tile.t === 'prop') {
      const def = KO.PROPS[tile.pid], reg = KO.REGIONS[def.region];
      const prop = G ? G.props[tile.pid] : null;
      // 바탕
      rr(c, x, y, s, s, 12); c.fillStyle = '#fff7e2'; c.fill();
      // 상단 권역 띠
      c.save(); rr(c, x, y, s, s, 12); c.clip();
      c.fillStyle = reg.color; c.fillRect(x, y, s, 30);
      c.restore();
      rr(c, x, y, s, s, 12); c.lineWidth = 4; c.strokeStyle = reg.color; c.stroke();

      // 이름
      c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle';
      fitFont(c, def.city, s - 12, 17, 900);
      c.fillText(def.city, x + s / 2, y + 16);

      if (prop && prop.owner != null) {
        const owner = G.players[prop.owner];
        // 소유자 띠
        c.fillStyle = owner.color; c.fillRect(x + 4, y + 30, s - 8, 4);
        if (!def.big) {
          // 건물 그리기 (층수만큼)
          const floors = Math.max(1, prop.floors);
          const bw = 44, bh = 9;
          const bx = x + s / 2 - bw / 2, baseY = y + 80;
          for (let f = 0; f < floors; f++) {
            const fy = baseY - (f + 1) * bh;
            c.fillStyle = owner.color; rr(c, bx, fy, bw, bh - 1.5, 2); c.fill();
            c.fillStyle = 'rgba(255,255,255,.8)';
            c.fillRect(bx + 5, fy + 2.4, 7, 4); c.fillRect(bx + 18, fy + 2.4, 7, 4); c.fillRect(bx + 31, fy + 2.4, 7, 4);
          }
          // 지붕
          c.beginPath(); c.moveTo(bx - 3, baseY - floors * bh + 1); c.lineTo(x + s / 2, baseY - floors * bh - 9); c.lineTo(bx + bw + 3, baseY - floors * bh + 1); c.closePath();
          c.fillStyle = owner.color; c.fill();
          c.fillStyle = '#5a3a1c'; c.textAlign = 'center';
          fitFont(c, `${owner.name} · ${floors}층${prop.chain ? ' 🏪' : ''}`, s - 10, 12, 900);
          c.fillText(`${owner.name} · ${floors}층${prop.chain ? ' 🏪' : ''}`, x + s / 2, y + 96);
          if (prop.chain) {
            rr(c, x + 1, y + 1, s - 2, s - 2, 11); c.lineWidth = 3; c.strokeStyle = '#f0b429'; c.stroke();
          }
        } else {
          const fac = KO.FACILITIES[prop.facility || 'hotel'];
          c.font = `900 30px ${FONT}`; c.textAlign = 'center';
          c.fillText(fac.icon, x + s / 2, y + 62);
          c.fillStyle = '#5a3a1c'; c.font = `900 11.5px ${FONT}`;
          c.fillText(`${owner.name} · ${fac.name} ${prop.level}`, x + s / 2, y + 94);
        }
      } else {
        // 미소유
        c.font = `900 30px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle';
        c.fillText(def.icon, x + s / 2, y + 60);
        c.fillStyle = '#7a5a34'; c.font = `900 12px ${FONT}`;
        c.fillText(shortFmt(def.price) + '원', x + s / 2, y + 92);
      }
      if (tile.cont) {
        c.fillStyle = 'rgba(90,60,20,.65)'; c.font = `800 9px ${FONT}`; c.textAlign = 'right';
        c.fillText('2칸', x + s - 5, y + 39);
      }
    } else {
      const sp = KO.SPECIAL[tile.kind];
      rr(c, x, y, s, s, 12); c.fillStyle = '#fdf3da'; c.fill();
      c.save(); rr(c, x, y, s, s, 12); c.clip();
      c.fillStyle = sp.color; c.fillRect(x, y, s, 8);
      c.restore();
      rr(c, x, y, s, s, 12); c.lineWidth = 4; c.strokeStyle = sp.color; c.stroke();
      c.font = `900 34px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText(sp.icon, x + s / 2, y + 50);
      c.fillStyle = sp.kind === 'start' ? '#1f6b2c' : '#4a2f14';
      fitFont(c, sp.name, s - 12, 15, 900);
      c.fillText(sp.name, x + s / 2, y + 88);
    }

    // 장애물
    if (G) {
      const hz = G.hazards.find((h) => h.tile === i);
      if (hz) {
        c.font = `900 22px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle';
        c.fillText(hz.type === 'barrier' ? '🚧' : '💣', x + s - 17, y + s - 17);
      }
    }
    // 선택 표시
    if (selectedTile === i) {
      rr(c, x - 2, y - 2, s + 4, s + 4, 14); c.lineWidth = 5; c.strokeStyle = '#ffe66a'; c.stroke();
    }
    c.restore();
  }

  // ---------------- 미니맵 ----------------
  function drawMinimap() {
    const S = 240;
    mctx.clearRect(0, 0, S, S);
    mctx.fillStyle = 'rgba(28,17,8,.9)'; mctx.fillRect(0, 0, S, S);
    const k = S / KO.WORLD;
    // 링 타일
    for (let i = 0; i < KO.CELLS; i++) {
      const [cx, cy] = KO.RING[i], tile = KO.TILES[i];
      let col = '#e6d3a8';
      if (tile.t === 'prop') {
        const prop = G ? G.props[tile.pid] : null;
        if (prop && prop.owner != null) col = G.players[prop.owner].color;
        else col = KO.REGIONS[KO.PROPS[tile.pid].region].color;
      } else col = KO.SPECIAL[tile.kind].color;
      mctx.fillStyle = col;
      mctx.fillRect(cx * KO.CELL * k, cy * KO.CELL * k, KO.CELL * k + 0.5, KO.CELL * k + 0.5);
    }
    // 가운데
    mctx.fillStyle = 'rgba(120,170,95,.55)';
    mctx.fillRect(KO.CELL * k, KO.CELL * k, S - KO.CELL * 2 * k, S - KO.CELL * 2 * k);
    // 플레이어
    if (G) {
      for (const p of G.players) {
        if (p.bankrupt) continue;
        const c = tileCenter(p.pos);
        mctx.beginPath(); mctx.arc(c.x * k, c.y * k, 7, 0, Math.PI * 2);
        mctx.fillStyle = p.color; mctx.fill(); mctx.lineWidth = 2; mctx.strokeStyle = '#fff'; mctx.stroke();
      }
      // 신
      for (const e of G.gods) {
        if (e.holder != null || e.tile == null) continue;
        const c = tileCenter(e.tile);
        mctx.beginPath(); mctx.arc(c.x * k, c.y * k, 4, 0, Math.PI * 2);
        mctx.fillStyle = KO.godDef(e.gid).color; mctx.fill();
      }
    }
    // 현재 시야 사각형
    const wx0 = cam.x - (view.w / 2) / cam.zoom, wy0 = cam.y - (view.h / 2) / cam.zoom;
    const ww = view.w / cam.zoom, wh = view.h / cam.zoom;
    mctx.strokeStyle = '#ffe66a'; mctx.lineWidth = 3;
    mctx.strokeRect(clamp(wx0 * k, 1, S - 2), clamp(wy0 * k, 1, S - 2), Math.min(ww * k, S - 2), Math.min(wh * k, S - 2));
  }

  // ---------------- 포인터(팬·줌·탭) ----------------
  const pointers = new Map();
  let drag = null, pinch = null;
  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 1) {
      drag = { sx: e.clientX, sy: e.clientY, moved: 0, t: performance.now() };
      pinch = null;
    } else if (pointers.size === 2) {
      const pts = [...pointers.values()];
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      const rect = canvas.getBoundingClientRect();
      const mid = { x: (pts[0].x + pts[1].x) / 2 - rect.left, y: (pts[0].y + pts[1].y) / 2 - rect.top };
      pinch = { d0: dist, z0: cam.zoom, wm: screenToWorld(mid.x, mid.y) };
      drag = null;
      camAnim = null;
    }
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!pointers.has(e.pointerId)) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 2 && pinch) {
      const pts = [...pointers.values()];
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      const rect = canvas.getBoundingClientRect();
      const mid = { x: (pts[0].x + pts[1].x) / 2 - rect.left, y: (pts[0].y + pts[1].y) / 2 - rect.top };
      const z = clamp(pinch.z0 * (dist / pinch.d0), 0.34, 1.9);
      cam.zoom = z;
      cam.x = pinch.wm.x - (mid.x - view.w / 2) / z;
      cam.y = pinch.wm.y - (mid.y - view.h / 2) / z;
      clampCam();
      camUserMoved = true;
      requestDraw();
    } else if (pointers.size === 1 && drag) {
      const dx = e.clientX - drag.sx, dy = e.clientY - drag.sy;
      drag.sx = e.clientX; drag.sy = e.clientY;
      drag.moved += Math.abs(dx) + Math.abs(dy);
      if (drag.moved > 6) {
        cam.x -= dx / cam.zoom; cam.y -= dy / cam.zoom;
        clampCam();
        camUserMoved = true; camAnim = null;
        requestDraw();
      }
    }
  });
  function pointerEnd(e) {
    pointers.delete(e.pointerId);
    if (pointers.size < 2) pinch = null;
    if (drag && pointers.size === 0) {
      const wasTap = drag.moved <= 8 && performance.now() - drag.t < 600;
      drag = null;
      if (wasTap) {
        const rect = canvas.getBoundingClientRect();
        const wx = screenToWorld(e.clientX - rect.left, e.clientY - rect.top);
        const col = Math.floor(wx.x / KO.CELL), row = Math.floor(wx.y / KO.CELL);
        const idx = KO.RING.findIndex((r) => r[0] === col && r[1] === row);
        if (idx >= 0 && phase !== 'title') { sound('click'); selectedTile = idx; requestDraw(); openCellInfo(idx); }
      }
    }
  }
  canvas.addEventListener('pointerup', pointerEnd);
  canvas.addEventListener('pointercancel', pointerEnd);
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    const rect = canvas.getBoundingClientRect();
    const mx = e.clientX - rect.left, my = e.clientY - rect.top;
    const wm = screenToWorld(mx, my);
    const z = clamp(cam.zoom * (e.deltaY < 0 ? 1.12 : 0.9), 0.34, 1.9);
    cam.zoom = z; cam.x = wm.x - (mx - view.w / 2) / z; cam.y = wm.y - (my - view.h / 2) / z;
    clampCam();
    camUserMoved = true; camAnim = null; requestDraw();
  }, { passive: false });

  $('btnMinimap').addEventListener('click', () => {
    mini.classList.toggle('hidden');
    sound('click');
    if (!mini.classList.contains('hidden')) drawMinimap();
  });
  mini.addEventListener('click', (e) => {
    const rect = mini.getBoundingClientRect();
    const k = KO.WORLD / rect.width;
    const wx = (e.clientX - rect.left) * k, wy = (e.clientY - rect.top) * k;
    camUserMoved = true;
    setCameraTarget(clamp(wx, 0, KO.WORLD), clamp(wy, 0, KO.WORLD), cam.zoom, 320);
    sound('click');
  });
  $('btnZoomIn').addEventListener('click', () => { sound('click'); setZoom(cam.zoom * 1.25); });
  $('btnZoomOut').addEventListener('click', () => { sound('click'); setZoom(cam.zoom / 1.25); });

  // ---------------- HUD ----------------
  function currentPlayer() { return G && G.players ? G.players[G.turnIndex] : null; }
  function isHumanTurn() { const p = currentPlayer(); return !!(G && !G.over && p && p.isHuman && !p.bankrupt); }
  async function waitNoModal() {
    // 사람이 열어 둔 정보 창(주식·도감 등)이 있으면 닫을 때까지 AI 진행을 잠시 멈춘다
    let guard = 0;
    while (modalOpen && G && !G.over && guard < 800) { await sleep(150); guard++; }
  }

  function updateHUD() {
    if (!G) {
      $('dateText').textContent = '2027.01.01 (금)';
      $('turnText').textContent = 'TURN -';
      $('inflText').textContent = '물가 ×1.00';
      $('weekendBadge').classList.add('hidden');
      $('players').innerHTML = KO.PLAYER_PRESETS.map((p, i) => `<div class="pcard ${p.cls}"><div class="p-top"><div class="p-ava">${p.avatar}</div><div class="p-name">${p.name}</div></div><div class="p-cash">₩10,000,000</div><div class="p-sub">대한민국 52칸 대부옹</div></div>`).join('');
      $('myAssets').textContent = '내 자산: ₩10,000,000 · 보유 도시 0개';
      $('btnRoll').disabled = true;
      $('badgeShop').classList.add('hidden');
      return;
    }
    $('dateText').textContent = E.todayStr();
    $('weekendBadge').classList.toggle('hidden', !E.isWeekend(G.date));
    const limit = G.cfg.winCond === 'turns30' ? 30 : G.cfg.winCond === 'turns50' ? 50 : null;
    $('turnText').textContent = `TURN ${G.round}${limit ? ' / ' + limit : ''}`;
    $('inflText').textContent = `물가 ×${E.inflation().toFixed(2)}`;

    // 플레이어 카드
    let html = '';
    for (const p of G.players) {
      const active = p.id === G.turnIndex && !G.over;
      const gd = E.godDefOf(p);
      const majors = E.stockMajorCount(p.id);
      let badges = '';
      if (gd) badges += `<span class="p-badge ${gd.kind}" title="${gd.name}">${gd.glyph}${E.getGod(p) ? E.getGod(p).turnsLeft : ''}</span>`;
      if (p.jail > 0) badges += `<span class="p-badge">⛓${p.jail}</span>`;
      if (p.hospital > 0) badges += `<span class="p-badge">🏥${p.hospital}</span>`;
      if (p.sleep > 0) badges += `<span class="p-badge">💤${p.sleep}</span>`;
      if (p.slow > 0) badges += `<span class="p-badge">🐢${p.slow}</span>`;
      if (p.bomb) badges += `<span class="p-badge bad">💣${p.bomb.turns}</span>`;
      if (p.insuranceDays > 0) badges += `<span class="p-badge">🛡️</span>`;
      const cities = E.propsOf(p.id).length;
      html += `<div class="pcard ${p.cls}${active ? ' active' : ''}${p.bankrupt ? ' out' : ''}" data-pid="${p.id}">
        ${majors > 0 ? `<span class="p-crown" title="대주주 ${majors}개">👑</span>` : ''}
        <div class="p-badges">${badges}</div>
        <div class="p-top">${active ? '<span class="p-turn-arrow">▶</span>' : ''}<div class="p-ava">${p.avatar}</div><div class="p-name">${p.name}</div></div>
        <div class="p-cash">${p.bankrupt ? '파산' : fmt(p.cash)}</div>
        <div class="p-sub">예금 ${shortFmt(p.deposit)} · P ${p.points} · 도시 ${cities}</div>
      </div>`;
    }
    $('players').innerHTML = html;
    [...document.querySelectorAll('.pcard')].forEach((el) => {
      el.addEventListener('click', () => { const pid = +el.dataset.pid; if (phase !== 'title') openPlayerInfo(pid); });
    });

    // 내 자산 표시 (현재 차례가 사람이면 그 사람, 아니면 첫 번째 사람 기준)
    const cur = currentPlayer();
    let viewer = cur && cur.isHuman && !cur.bankrupt ? cur : (G.players.find((p) => p.isHuman && !p.bankrupt) || cur);
    if (viewer) {
      $('myAssets').textContent = `${viewer === cur ? '내' : viewer.name} 자산: ${fmt(E.totalAssets(viewer))} · 보유 도시 ${E.propsOf(viewer.id).length}개`;
    }

    // 주사위 바
    renderDiceBar();
    // 굴리기 버튼
    const canRoll = phase === 'idle' && isHumanTurn();
    const btn = $('btnRoll');
    btn.disabled = !canRoll;
    const curP = currentPlayer();
    if (curP && curP.isHuman) {
      $('rollLabel').textContent = curP.slow > 0 && canRoll ? '거북이 1칸 고정!' : (phase === 'idle' ? '주사위 굴리기' : phase === 'busy' ? '진행 중…' : '주사위 굴리기');
    } else {
      $('rollLabel').textContent = G && !G.over ? 'AI 차례…' : '주사위 굴리기';
    }
    $('diceFace').textContent = lastDice ? (lastDice.length === 1 ? ['⚀', '⚁', '⚂', '⚃', '⚄', '⚅'][lastDice[0] - 1] : '🎲') : '🎲';
    // 카드 배지
    if (curP) {
      const n = E.inventoryCount(curP);
      const b = $('badgeShop');
      if (n > 0) { b.textContent = n; b.classList.remove('hidden'); } else b.classList.add('hidden');
    }
    if (phase !== 'title') drawMinimap();
  }

  function renderDiceBar() {
    const p = currentPlayer();
    const bar = $('diceBar');
    if (!p || !p.isHuman) { bar.innerHTML = ''; return; }
    const can = p.vehicle.car ? 3 : p.vehicle.moto ? 2 : 1;
    const lock = phase !== 'idle' || forcedDice === 1 || p.slow > 0;
    let html = '';
    for (let i = 1; i <= 3; i++) {
      const owned = i <= can;
      const on = diceCount === i && owned;
      const label = i === 1 ? '🎲 1개' : i === 2 ? '🛵 2개' : '🚗 3개';
      html += `<div class="dchip ${on ? 'on' : ''} ${!owned || lock ? 'lock' : ''}" data-dc="${i}">${label}</div>`;
    }
    bar.innerHTML = html;
    [...bar.querySelectorAll('.dchip')].forEach((el) => {
      el.addEventListener('click', () => {
        const i = +el.dataset.dc;
        if (i > can || phase !== 'idle' || forcedDice === 1) return;
        diceCount = i; sound('click'); updateHUD();
      });
    });
  }

  // ---------------- 타이틀 / 시작 ----------------
  function openTitleModal() {
    phase = 'title';
    const hasSave = !!E.load();
    const c = titleCfg;
    const winOpts = KO.WIN_CONDS.map((w) => `<button class="opt-card ${c.winCond === w.id ? 'sel' : ''}" data-win="${w.id}">${w.name}<small>${w.desc}</small></button>`).join('');
    const cashOpts = [[10000000, '1,000만'], [20000000, '2,000만'], [30000000, '3,000만']].map(([v, l]) => `<button class="opt-card center ${c.startCash === v ? 'sel' : ''}" data-cash="${v}">${l}원</button>`).join('');
    const assetOpts = [[30000000, '3천만'], [50000000, '5천만'], [100000000, '1억']].map(([v, l]) => `<button class="opt-card center ${c.targetAssets === v ? 'sel' : ''}" data-asset="${v}">${l}원</button>`).join('');
    const humanOpts = [2, 3, 4].map((n) => `<button class="opt-card center ${c.humans === n ? 'sel' : ''}" data-humans="${n}">${n}인<small>${n < 4 ? `AI ${4 - n}명 포함` : '전원 사람'}</small></button>`).join('');
    const html = `
      ${headHTML('🎲 코리아 대부옹', '90년대 레트로 대한민국 보드게임', false)}
      <div class="m-body">
        <div class="title-hero">
          <img src="icon-192.png" alt="코리아 대부옹 아이콘">
          <div><h1>코리아 대부옹</h1><p>대한민국 52칸 대형 맵 · 코스피 주식 10종목<br>특수 카드·아이템 28종 · 신(神) 12종 빙의</p></div>
        </div>
        <div class="panel">
          <h4>🎮 플레이 모드</h4>
          <div class="opt-grid c2">
            <button class="opt-card ${c.mode === 'solo' ? 'sel' : ''}" data-mode="solo">🤖 1인 vs AI 3명<small>혼자서 AI 3명과 대결</small></button>
            <button class="opt-card ${c.mode === 'pass' ? 'sel' : ''}" data-mode="pass">👨‍👩‍👧‍👦 가족 패스앤플레이<small>한 폰으로 돌아가며 (부족한 자리 AI)</small></button>
          </div>
          ${c.mode === 'pass' ? `<div class="opt-grid" style="grid-template-columns:repeat(3,1fr); margin-top:5px;">${humanOpts}</div><div class="tiny mt6">📱 턴이 바뀌면 “OO님 차례 — 폰을 건네주세요” 안내가 나옵니다.</div>` : ''}
        </div>
        <div class="panel">
          <h4>🏆 승리 조건</h4>
          <div class="opt-grid c2">${winOpts}</div>
          ${c.winCond === 'assets' ? `<div class="tiny mt6 mb6">목표 자산</div><div class="opt-grid" style="grid-template-columns:repeat(3,1fr)">${assetOpts}</div>` : ''}
        </div>
        <div class="panel">
          <h4>💰 시작 자금</h4>
          <div class="opt-grid" style="grid-template-columns:repeat(3,1fr)">${cashOpts}</div>
        </div>
        <div class="m-foot">
          <button class="btn primary" id="tStart" style="min-width:140px; font-size:14px;">🎮 게임 시작</button>
          ${hasSave ? `<button class="btn blue" id="tContinue">💾 이어하기</button>` : ''}
        </div>
        <div class="tiny center mt6">💡 아이폰 사파리 <b>공유 → 홈 화면에 추가</b>를 하면 정식 앱처럼 실행됩니다.</div>
      </div>`;
    showModal(html, { closable: false });

    modalBox.querySelectorAll('[data-mode]').forEach((b) => b.addEventListener('click', () => { sound('click'); titleCfg.mode = b.dataset.mode; if (titleCfg.mode === 'solo') titleCfg.humans = 1; else if (titleCfg.humans < 2) titleCfg.humans = 2; openTitleModal(); }));
    modalBox.querySelectorAll('[data-humans]').forEach((b) => b.addEventListener('click', () => { sound('click'); titleCfg.humans = +b.dataset.humans; openTitleModal(); }));
    modalBox.querySelectorAll('[data-win]').forEach((b) => b.addEventListener('click', () => { sound('click'); titleCfg.winCond = b.dataset.win; openTitleModal(); }));
    modalBox.querySelectorAll('[data-asset]').forEach((b) => b.addEventListener('click', () => { sound('click'); titleCfg.targetAssets = +b.dataset.asset; openTitleModal(); }));
    modalBox.querySelectorAll('[data-cash]').forEach((b) => b.addEventListener('click', () => { sound('click'); titleCfg.startCash = +b.dataset.cash; openTitleModal(); }));
    $('tStart').addEventListener('click', () => { sound('click'); startGame(Object.assign({}, titleCfg)); });
    if ($('tContinue')) $('tContinue').addEventListener('click', () => { sound('click'); continueGame(); });
  }

  function startGame(cfg) {
    E.clearSave();
    G = E.newGame(cfg);
    E.set(G);
    phase = 'idle';
    selectedTile = null; lastDice = null; diceCount = 1; forcedDice = null;
    camUserMoved = false;
    closeModal(true);
    resizeCanvas();
    cam.zoom = fitZoom();
    const c0 = tileCenter(0);
    cam.x = c0.x; cam.y = c0.y; camAnim = null;
    clampCam();
    E.save();
    updateHUD(); requestDraw();
    sound('win');
    beginTurn();
  }

  function continueGame() {
    const loaded = E.load();
    if (!loaded) { showToast('저장된 게임이 없습니다.'); return; }
    G = loaded; E.set(G);
    phase = 'idle'; selectedTile = null; lastDice = null; diceCount = 1; forcedDice = null;
    closeModal(true);
    resizeCanvas();
    cam.zoom = fitZoom();
    const cur = currentPlayer() || G.players[0];
    const c = tileCenter(cur.pos); cam.x = c.x; cam.y = c.y;
    clampCam();
    updateHUD(); requestDraw();
    showToast('💾 저장된 게임을 불러왔습니다.', 1800);
    beginTurn();
  }

  function openMenuModal() {
    const html = `
      ${headHTML('☰ 메뉴 · 도움말')}
      <div class="m-body">
        <div class="opt-grid">
          <button class="opt-card" id="mmHelp">📖 게임 방법 보기<small>맵·통행료·코스피·카드·신 시스템 요약</small></button>
          <button class="opt-card" id="mmNew">🏠 타이틀 화면으로 (새 게임)<small>진행 중인 게임은 저장되어 있습니다</small></button>
          <button class="opt-card" id="mmSave">💾 지금 저장하기<small>매 턴 종료 시 자동 저장됩니다</small></button>
          <button class="opt-card" id="mmSound">${soundOn ? '🔊 효과음: 켜짐' : '🔇 효과음: 꺼짐'}<small>Web Audio 레트로 효과음</small></button>
        </div>
        <div class="m-foot"><button class="btn" id="mmClose2">닫기</button></div>
      </div>`;
    showModal(html);
    bindClose();
    $('mmHelp').addEventListener('click', () => { sound('click'); openHelpModal(); });
    $('mmNew').addEventListener('click', () => { sound('click'); if (G) E.save(); openTitleModal(); });
    $('mmSave').addEventListener('click', () => { sound('click'); if (G) { if (phase === 'idle') { E.save(); showToast('💾 저장 완료!'); } else showToast('💾 매 턴이 끝날 때 자동 저장됩니다.'); } });
    $('mmSound').addEventListener('click', () => { toggleSound(); openMenuModal(); });
    $('mmClose2').addEventListener('click', () => { sound('click'); closeModal(); });
  }

  function toggleSound() {
    soundOn = !soundOn;
    try { localStorage.setItem('korea_daoboo_sound', soundOn ? '1' : '0'); } catch (e) {}
    const b = $('btnSound');
    b.textContent = soundOn ? '🔊' : '🔇';
    b.classList.toggle('off', !soundOn);
  }

  function openHelpModal() {
    const html = `
      ${headHTML('📖 게임 방법')}
      <div class="m-body">
        <div class="help-grid">
          <div class="help-card"><b>🗺️ 52칸 한국 맵</b>손가락으로 드래그·핀치 줌, 우측 미니맵으로 전체 판 확인. 칸을 누르면 토지/시설 정보가 열립니다.</div>
          <div class="help-card"><b>🏠 소형 토지</b>매입 → 1~5층 증축. 같은 권역 땅을 모으면 연쇄 합산 +25%/곳, 개조카드로 체인점 전환 시 전국 합산!</div>
          <div class="help-card"><b>🏢 대형 토지 (2칸)</b>호텔·쇼핑몰·주유소·연구소·공원 중 선택 건설, 최대 3단계 확장.</div>
          <div class="help-card"><b>📈 물가지수</b>전체 자산이 커지면 물가(×1.0~5.0)가 올라 통행료·벌금도 함께 커집니다.</div>
          <div class="help-card"><b>🏦 KB금융 은행</b>예금 월 10% 이자, 대출 월 5%. KB금융 대주주는 한도 2배·이자 면제·융통 가능.</div>
          <div class="help-card"><b>🛍️ 신세계 백화점</b>점권(P)으로 카드·아이템 구매. 신세계 대주주는 방문 시 무료 선물.</div>
          <div class="help-card"><b>🛡️ 삼성화재</b>보험 가입 시 입원·수감 1일당 보험금. 대주주는 무료 가입·보험료 배당.</div>
          <div class="help-card"><b>📈 코스피 10종목</b>주말 휴장, 상한가 매도만/하한가 매수만, 매월 15일 배당. 최다 보유자에게 👑대주주 특권.</div>
          <div class="help-card"><b>⛩️ 신(神) 12종</b>맵을 떠돌며 7일간 빙의. 길신 6종·흉신 6종. 신쫓기·청소로봇으로 쫓아낼 수 있습니다.</div>
          <div class="help-card"><b>🎰 로또</b>로또 칸에서 티켓(1~30)을 받고 매월 15일 추첨! 당첨금은 당첨자끼리 나눕니다.</div>
          <div class="help-card"><b>🚓 교도소 · 🏥 병원</b>3~5턴 행동 정지. 30P 보석(감옥) 또는 면죄카드로 즉시 탈출!</div>
          <div class="help-card"><b>🏆 승리 조건</b>파산 최후 1인 / 30·50턴 총자산 1위 / 목표 자산 달성 중 선택.</div>
        </div>
        <div class="m-foot"><button class="btn primary" id="hlOk">확인</button></div>
      </div>`;
    showModal(html);
    bindClose();
    $('hlOk').addEventListener('click', () => { sound('click'); closeModal(); });
  }

  // ---------------- 게임 진행 ----------------
  async function beginTurn() {
    if (!G || G.over) return;
    const p = currentPlayer();
    phase = 'busy';
    updateHUD(); requestDraw();
    if (!p) return;
    if (p.bankrupt) { setTimeout(() => endPlayerTurn(p), 100); return; }
    focusOnPlayer(p);
    sound('turn');
    if (p.isHuman) {
      showBanner(`${p.avatar} ${p.name}의 차례${G.cfg.mode === 'pass' ? ' · 폰을 건네주세요' : ''}`, 1500);
      if (p.jail > 0) { openJailTurnModal(p); return; }
      if (p.hospital > 0) { openHospitalTurnModal(p); return; }
      humanTurnStart(p);
    } else {
      showBanner(`🤖 ${p.name}(AI) 차례`, 1100);
      await sleep(480);
      await waitNoModal();
      aiTurn(p);
    }
  }

  function humanTurnStart(p) {
    if (!G || G.over) return;
    const st = E.startTurnCheck(p);
    updateHUD(); requestDraw();
    if (st.messages && st.messages.length) showToast(st.messages.join(' · '), 2600);
    if (st.skip) {
      phase = 'busy';
      const what = st.kind === 'jail' ? '교도소 수감' : st.kind === 'hospital' ? '병원 입원' : '수면';
      showBanner(`${p.name}: ${what} 중 (남은 ${st.remaining}일)`, 1700);
      updateHUD();
      setTimeout(() => { if (G && !G.over) endPlayerTurn(p); }, 1200);
      return;
    }
    forcedDice = st.forcedDice || null;
    diceCount = 1;
    lastDice = null;
    phase = 'idle';
    updateHUD(); requestDraw();
    if (forcedDice === 1) showToast('🐢 거북이 저주 — 이번 턴은 1칸만 이동!', 2200);
    else if (st.messages && st.messages.length) showToast(st.messages.join(' · '), 2600);
  }

  async function aiTurn(p) {
    if (!G || G.over) return;
    phase = 'busy';
    const st = E.aiStartDecision(p);
    updateHUD(); requestDraw();
    if (st.messages && st.messages.length) showToast(`${p.name}: ${st.messages[0]}`, 1800);
    if (st.skip) {
      const what = st.kind === 'jail' ? '수감 중' : st.kind === 'hospital' ? '입원 중' : '수면 중';
      showBanner(`${p.name}: ${what} (남은 ${st.remaining}일)`, 1200);
      await sleep(900);
      if (G && !G.over) endPlayerTurn(p);
      return;
    }
    E.aiFreeActions(p);
    updateHUD();
    await sleep(380);
    await waitNoModal();
    if (G.over) return;
    let dc = st.forcedDice ? 1 : E.aiDiceCount(p);
    const dice = E.rollDice(dc);
    await doRoll(p, dice);
  }

  async function doRoll(p, dice) {
    phase = 'busy';
    lastDice = dice;
    $('btnRoll').classList.add('rolling');
    sound('dice');
    updateHUD();
    await sleep(460);
    $('btnRoll').classList.remove('rolling');
    const steps = dice.reduce((a, b) => a + b, 0);
    showToast(`🎲 ${p.name} 주사위 ${dice.join(' + ')} = ${steps}칸`, 1400);
    await movePlayer(p, steps);
    await land(p);
  }

  async function movePlayer(p, steps) {
    for (let i = 0; i < steps; i++) {
      p.pos = (p.pos + 1) % KO.CELLS;
      const evs = E.onPassTile(p, p.pos);
      if (evs.length) sound(evs.some((e) => e.kind === 'gain') ? 'coin' : 'bad');
      updateHUD(); requestDraw();
      const c = tileCenter(p.pos);
      const s = worldToScreen(c.x, c.y);
      if (s.x < 40 || s.x > view.w - 40 || s.y < 40 || s.y > view.h - 40) focusTile(p.pos, 220);
      sound('step');
      await sleep(115);
      for (const ev of evs) floatFx(ev.text, ev.kind, p.pos);
      if (G.hazards.some((h) => h.tile === p.pos && h.type === 'barrier')) { await sleep(120); break; }
    }
    focusOnPlayer(p);
    updateHUD(); requestDraw();
    await sleep(140);
  }

  async function land(p) {
    if (!G || G.over) return;
    phase = 'prompt';
    const prompt = E.resolveLanding(p);
    updateHUD(); requestDraw();
    if (prompt.kind === 'done') {
      if (p.isHuman) {
        showResultModal(prompt, () => endPlayerTurn(p));
      } else {
        sound(prompt.tone === 'bad' ? 'bad' : prompt.tone === 'good' ? 'coin' : 'click');
        showResultModal(prompt, () => endPlayerTurn(p), 1300);
      }
      return;
    }
    if (p.isHuman) {
      handleHumanPrompt(p, prompt);
    } else {
      const res = E.aiApplyPrompt(p, prompt);
      updateHUD(); requestDraw();
      await waitNoModal();
      if (G.over) return;
      if (res) { sound(res.tone === 'bad' ? 'bad' : 'coin'); showResultModal(res, () => endPlayerTurn(p), 1300); }
      else endPlayerTurn(p);
    }
  }

  function showResultModal(res, cb, autoMs) {
    clearTimeout(resultTimer);
    const toneCls = res.tone === 'bad' ? 'red' : res.tone === 'good' ? 'green' : '';
    const html = `
      ${headHTML(res.title || '알림', '', false)}
      <div class="m-body center">
        <div class="small" style="font-size:13px; line-height:1.6; padding:6px 2px;">${res.text || ''}</div>
        <div class="m-foot"><button class="btn ${toneCls || 'primary'}" id="resOk">확인</button></div>
      </div>`;
    showModal(html, { closable: false });
    const done = () => { clearTimeout(resultTimer); sound('click'); closeModal(true); if (cb) cb(); };
    $('resOk').addEventListener('click', done);
    if (autoMs) resultTimer = setTimeout(() => { if (modalOpen && $('resOk')) done(); }, autoMs);
  }

  function finishPrompt(p) {
    updateHUD(); requestDraw();
    endPlayerTurn(p);
  }

  function endPlayerTurn(p) {
    if (!G || phase === 'over') return;
    phase = 'busy';
    selectedTile = null;
    updateHUD(); requestDraw();
    const res = E.finishTurn(p);
    updateHUD(); requestDraw();
    if (res.over) { E.clearSave(); showGameOver(res.over); return; }
    E.save();
    const after = () => { if (!G.over) beginTurn(); };
    if (res.dayRes && res.dayRes.monthly) showMonthlyModal(res.dayRes.lines, after);
    else after();
  }

  function showMonthlyModal(lines, cb) {
    const html = `
      ${headHTML('📅 월간 정산', E.todayStr(), false)}
      <div class="m-body">
        <div class="panel small" style="max-height:46dvh; overflow-y:auto;">
          ${lines.map((l) => `<div style="padding:2px 0; border-bottom:1px dashed rgba(150,110,55,.35);">${l}</div>`).join('')}
        </div>
        <div class="m-foot"><button class="btn primary" id="monOk">확인</button></div>
      </div>`;
    showModal(html, { closable: false });
    let closed = false;
    const go = () => { if (closed) return; closed = true; clearTimeout(t); sound('click'); closeModal(true); if (cb) cb(); };
    $('monOk').addEventListener('click', go);
    const t = setTimeout(go, 5000);
  }

  // ---------------- 휴먼 프롬프트 ----------------
  function handleHumanPrompt(p, prompt) {
    switch (prompt.kind) {
      case 'buy': openBuyModal(p, prompt); break;
      case 'own': openUpgradeModal(p, prompt); break;
      case 'toll': openTollModal(p, prompt); break;
      case 'bank': openBankModal(p, { fromLanding: true, onClose: () => finishPrompt(p) }); break;
      case 'dept': openShopModal(p, { fromLanding: true, giftMsg: prompt.giftMsg, onClose: () => finishPrompt(p) }); break;
      case 'insurance': openInsuranceModal(p, { fromLanding: true, onClose: () => finishPrompt(p) }); break;
      case 'jail': openJailPrompt(p, () => finishPrompt(p)); break;
      case 'hospital': openHospitalPrompt(p, () => finishPrompt(p)); break;
      default: finishPrompt(p);
    }
  }

  function openBuyModal(p, prompt) {
    const pid = prompt.pid, def = KO.PROPS[pid], prop = G.props[pid];
    const price = E.landPrice(p, pid);
    const g = E.godDefOf(p);
    let facHtml = '';
    let facSel = 'hotel';
    if (def.big) {
      facHtml = `<div class="tiny mt6 mb6">건설할 시설을 선택하세요 (1단계로 건설됩니다)</div><div class="opt-grid c2">${KO.FACILITY_ORDER.map((fid) => { const f = KO.FACILITIES[fid]; return `<button class="opt-card ${fid === 'hotel' ? 'sel' : ''}" data-fac="${fid}">${f.icon} ${f.name}<small>${f.desc}</small></button>`; }).join('')}</div>`;
    }
    const disc = g && (g.id === 'daebok' || g.id === 'sobok') ? `<span class="pill green">${g.name} ${g.id === 'daebok' ? '무료!' : '50% 할인'}</span>` : '';
    const html = `
      ${headHTML(`${def.icon} ${def.city} ${def.big ? '대형 토지' : '토지'} 매입`, `${KO.REGIONS[def.region].name} · 현재 현금 ${fmt(p.cash)}`, false)}
      <div class="m-body">
        <div class="panel">
          ${infoRow('매입가', `${disc} <b>${fmt(price)}</b>`)}
          ${infoRow('권역', KO.REGIONS[def.region].name)}
          ${def.big ? infoRow('대형 토지', '호텔·쇼핑몰·주유소·연구소·공원 건설') : infoRow('기본 통행료', `${fmt(def.toll)} / 1층`)}
          ${infoRow('증축 비용', `${fmt(def.buildCost)} / ${def.big ? '단계' : '층'}`)}
          ${infoRow(def.big ? '기본 통행료' : '예상 통행료(1층)', `${fmt(Math.round(def.toll * E.inflation() / 1000) * 1000)} (물가 ×${E.inflation().toFixed(2)})`)}
        </div>
        ${facHtml}
        <div class="small mt6">${def.big ? '💡 대형 토지는 1단계 시설이 함께 건설됩니다. 최대 3단계까지 확장 가능.' : '💡 소형 토지는 1층 건물로 매입됩니다. 최대 5층까지 증축 가능.'}</div>
        <div class="m-foot">
          <button class="btn primary" id="buyYes" ${p.cash < price ? 'disabled' : ''}>🏠 매입하기 (${fmt(price)})</button>
          <button class="btn" id="buyNo">포기</button>
        </div>
      </div>`;
    showModal(html, { closable: false });
    modalBox.querySelectorAll('[data-fac]').forEach((b) => b.addEventListener('click', () => {
      facSel = b.dataset.fac; sound('click');
      modalBox.querySelectorAll('[data-fac]').forEach((x) => x.classList.toggle('sel', x === b));
    }));
    $('buyYes').addEventListener('click', () => {
      const r = E.buyProp(p, pid, facSel);
      sound(r.ok ? 'coin' : 'bad'); showToast(r.msg, 1800);
      closeModal(true); finishPrompt(p);
    });
    $('buyNo').addEventListener('click', () => { sound('click'); E.addLog(`${p.name} ${def.city} 매입 포기`, 'normal'); closeModal(true); finishPrompt(p); });
  }

  function openUpgradeModal(p, prompt) {
    const pid = prompt.pid, def = KO.PROPS[pid], prop = G.props[pid];
    const g = E.godDefOf(p);
    const free = g && (g.id === 'sobok' || g.id === 'daebok');
    const cost = free ? 0 : def.buildCost;
    const maxed = def.big ? prop.level >= 3 : prop.floors >= 5;
    const curTxt = def.big ? `${KO.FACILITIES[prop.facility].name} ${prop.level}단계` : `${prop.floors}층`;
    const maxTxt = def.big ? '3단계' : '5층';
    const html = `
      ${headHTML(`🏠 내 땅 — ${def.city}`, `${curTxt} · 현재 현금 ${fmt(p.cash)}`, false)}
      <div class="m-body">
        <div class="panel">
          ${infoRow('현재 건물', curTxt)}
          ${infoRow('증축 비용', free ? `<span class="pill green">${g.name} 무료 증축!</span>` : fmt(cost))}
          ${infoRow('최대 단계', maxTxt)}
          ${infoRow('통행료(현재)', fmt(E.computeToll(p, prop).amount))}
          ${def.big ? `<div class="tiny mt6">${KO.FACILITIES[prop.facility].desc}</div>` : ''}
        </div>
        <div class="m-foot">
          <button class="btn primary" id="upYes" ${maxed || p.cash < cost ? 'disabled' : ''}>${maxed ? '최대 단계' : `🏗️ 증축하기 (${fmt(cost)})`}</button>
          <button class="btn" id="upNo">${maxed ? '닫기' : '그냥 지나가기'}</button>
        </div>
      </div>`;
    showModal(html, { closable: false });
    $('upYes').addEventListener('click', () => {
      const r = E.upgradeProp(p, pid);
      sound(r.ok ? 'coin' : 'bad'); showToast(r.msg, 1800);
      closeModal(true); finishPrompt(p);
    });
    $('upNo').addEventListener('click', () => { sound('click'); closeModal(true); finishPrompt(p); });
  }

  function openTollModal(p, prompt) {
    const def = KO.PROPS[prompt.pid], prop = G.props[prompt.pid], t = prompt.toll;
    const owner = G.players[t.ownerId];
    const freeN = p.cards.free || 0, pardN = p.cards.pardon || 0;
    const html = `
      ${headHTML(`💰 통행료 — ${def.city}`, `${owner.avatar} ${owner.name}의 땅 · 통행료 ${fmt(t.amount)}`, false)}
      <div class="m-body">
        <div class="panel">
          ${t.parts.map((s) => `<div class="tiny" style="padding:1px 0;">· ${s}</div>`).join('')}
          <div class="info-row mt6"><span class="k">최종 통행료</span><span class="v" style="font-size:16px; color:#b0271c;">${fmt(t.amount)}</span></div>
          ${infoRow('내 현금', fmt(p.cash))}
        </div>
        <div class="m-foot">
          <button class="btn red" id="tollPay" ${p.cash < t.amount && p.deposit <= 0 ? '' : ''}>💸 지불하기 (${fmt(t.amount)})</button>
          ${freeN > 0 ? `<button class="btn blue" id="tollFree">🎫 무료카드 사용 (${freeN})</button>` : ''}
          ${pardN > 0 ? `<button class="btn green" id="tollPardon">🕊️ 면죄카드 사용 (${pardN})</button>` : ''}
        </div>
        <div class="tiny center mt6">현금이 부족하면 예금 → 주식 순으로 자동 정리되며, 그래도 부족하면 파산합니다.</div>
      </div>`;
    showModal(html, { closable: false });
    $('tollPay').addEventListener('click', () => {
      let amt = t.amount;
      if (amt > 0) {
        const res = E.payMoney(p, amt, t.ownerId, `통행료(${def.city})`);
        sound(res.bankrupt ? 'bad' : 'coin');
        showToast(res.bankrupt ? `💀 현금 부족 — ${p.name} 파산!` : `통행료 ${fmt(amt)} 지불 완료`, 2000);
      }
      closeModal(true); finishPrompt(p);
    });
    if ($('tollFree')) $('tollFree').addEventListener('click', () => {
      E.consumeCard(p, 'free'); E.addLog(`🎫 ${p.name} 무료카드 사용 — ${def.city} 통행료 면제!`, 'good');
      sound('card'); showToast('🎫 무료카드로 통행료를 면제받았습니다!', 1800);
      closeModal(true); finishPrompt(p);
    });
    if ($('tollPardon')) $('tollPardon').addEventListener('click', () => {
      E.consumeCard(p, 'pardon'); E.addLog(`🕊️ ${p.name} 면죄카드 사용 — ${def.city} 통행료 면제!`, 'good');
      sound('card'); showToast('🕊️ 면죄카드로 통행료를 면제받았습니다!', 1800);
      closeModal(true); finishPrompt(p);
    });
  }

  function openJailPrompt(p, cb) {
    const pardN = p.cards.pardon || 0;
    const html = `
      ${headHTML('🚓 교도소', '교도소에 수감될 위기입니다!', false)}
      <div class="m-body center">
        <div style="font-size:42px;">🚓</div>
        <div class="small">교도소에 수감되면 3~5턴 동안 이동·거래·카드 사용이 모두 정지됩니다.<br>면죄카드가 있다면 즉시 면제할 수 있습니다.</div>
        <div class="m-foot">
          ${pardN > 0 ? `<button class="btn green" id="jpPardon">🕊️ 면죄카드 사용 (${pardN}장)</button>` : ''}
          <button class="btn red" id="jpAccept">수감 수락 (3~5턴)</button>
        </div>
      </div>`;
    showModal(html, { closable: false });
    if ($('jpPardon')) $('jpPardon').addEventListener('click', () => {
      E.consumeCard(p, 'pardon'); E.addLog(`🕊️ ${p.name} 면죄카드로 교도소 수감 면제!`, 'good');
      sound('card'); showToast('🕊️ 면죄카드로 수감을 면제받았습니다!', 1800);
      closeModal(true); cb();
    });
    $('jpAccept').addEventListener('click', () => {
      const d = E.applyJail(p, 3, 5); sound('bad');
      showToast(`🚓 ${d}일 수감되었습니다.`, 1800);
      closeModal(true); cb();
    });
  }

  function openHospitalPrompt(p, cb) {
    const pardN = p.cards.pardon || 0;
    const html = `
      ${headHTML('🏥 병원', '병원에 입원할 위기입니다!', false)}
      <div class="m-body center">
        <div style="font-size:42px;">🏥</div>
        <div class="small">입원하면 3~5턴 동안 행동이 정지됩니다. 보험이 있으면 입원 일수만큼 보험금이 지급됩니다.</div>
        <div class="m-foot">
          ${pardN > 0 ? `<button class="btn green" id="hpPardon">🕊️ 면죄카드 사용 (${pardN}장)</button>` : ''}
          <button class="btn red" id="hpAccept">입원 수락 (3~5턴)</button>
        </div>
      </div>`;
    showModal(html, { closable: false });
    if ($('hpPardon')) $('hpPardon').addEventListener('click', () => {
      E.consumeCard(p, 'pardon'); E.addLog(`🕊️ ${p.name} 면죄카드로 입원 면제!`, 'good');
      sound('card'); showToast('🕊️ 면죄카드로 입원을 면제받았습니다!', 1800);
      closeModal(true); cb();
    });
    $('hpAccept').addEventListener('click', () => {
      const d = E.applyHospital(p, 3, 5); sound('bad');
      showToast(`🏥 ${d}일 입원합니다.`, 1800);
      closeModal(true); cb();
    });
  }

  // 턴 시작 시 감옥/병원 탈출 선택
  function openJailTurnModal(p) {
    const html = `
      ${headHTML('🚓 교도소 수감 중', `${p.name} · 남은 수감 ${p.jail}일 · 보유 ${p.points}P`, false)}
      <div class="m-body center">
        <div style="font-size:42px;">⛓️</div>
        <div class="small">이번 턴은 이동할 수 없습니다. 탈출 수단이 있다면 지금 사용하세요.</div>
        <div class="m-foot">
          <button class="btn primary" id="jtBail" ${p.points < KO.JAIL_BAIL_POINTS ? 'disabled' : ''}>💎 보석 30P로 출소 (보유 ${p.points}P)</button>
          ${(p.cards.pardon || 0) > 0 ? `<button class="btn green" id="jtPardon">🕊️ 면죄카드 (${p.cards.pardon}장)</button>` : ''}
          <button class="btn" id="jtWait">참기 (${p.jail}일 남음)</button>
        </div>
      </div>`;
    showModal(html, { closable: false });
    $('jtBail').addEventListener('click', () => {
      if (p.points < KO.JAIL_BAIL_POINTS) return;
      p.points -= KO.JAIL_BAIL_POINTS; p.jail = 0;
      E.addLog(`💎 ${p.name} 보석 30P로 교도소 즉시 출소!`, 'good');
      sound('coin'); showToast('💎 보석으로 즉시 출소했습니다!', 1600);
      closeModal(true); humanTurnStart(p);
    });
    if ($('jtPardon')) $('jtPardon').addEventListener('click', () => {
      E.consumeCard(p, 'pardon'); p.jail = 0;
      E.addLog(`🕊️ ${p.name} 면죄카드로 교도소 즉시 출소!`, 'good');
      sound('card'); showToast('🕊️ 면죄카드로 출소했습니다!', 1600);
      closeModal(true); humanTurnStart(p);
    });
    $('jtWait').addEventListener('click', () => { sound('click'); closeModal(true); humanTurnStart(p); });
  }

  function openHospitalTurnModal(p) {
    const html = `
      ${headHTML('🏥 병원 입원 중', `${p.name} · 남은 입원 ${p.hospital}일`, false)}
      <div class="m-body center">
        <div style="font-size:42px;">🏥</div>
        <div class="small">이번 턴은 이동할 수 없습니다.${p.insuranceDays > 0 ? '<br>🛡️ 보험 가입 중 — 입원 일수만큼 보험금이 지급됩니다.' : ''}</div>
        <div class="m-foot">
          ${(p.cards.pardon || 0) > 0 ? `<button class="btn green" id="htPardon">🕊️ 면죄카드 사용 (${p.cards.pardon}장)</button>` : ''}
          <button class="btn" id="htWait">참기 (${p.hospital}일 남음)</button>
        </div>
      </div>`;
    showModal(html, { closable: false });
    if ($('htPardon')) $('htPardon').addEventListener('click', () => {
      E.consumeCard(p, 'pardon'); p.hospital = 0;
      E.addLog(`🕊️ ${p.name} 면죄카드로 병원 즉시 퇴원!`, 'good');
      sound('card'); showToast('🕊️ 면죄카드로 퇴원했습니다!', 1600);
      closeModal(true); humanTurnStart(p);
    });
    $('htWait').addEventListener('click', () => { sound('click'); closeModal(true); humanTurnStart(p); });
  }

  // ---------------- 게임 오버 ----------------
  function showGameOver(over) {
    phase = 'over';
    sound('win');
    const rows = over.ranking.map((r, i) => {
      const medal = ['🥇', '🥈', '🥉', '4️⃣'][i] || '';
      return `<div class="rank-row ${i === 0 ? 'first' : ''}"><div class="rk">${medal}</div><div class="rn">${r.avatar} ${r.name}${r.bankrupt ? ' (파산)' : ''}</div><div class="rv">${fmt(r.assets)}</div></div>`;
    }).join('');
    const w = G.players[over.winnerId];
    const html = `
      ${headHTML('🏆 게임 종료', over.reason, false)}
      <div class="m-body">
        <div class="center" style="padding:4px 0 8px;">
          <div style="font-size:44px;">👑</div>
          <div style="font-size:20px; font-weight:900; color:#7a3b12;">${w ? w.avatar + ' ' + w.name + ' 승리!' : '무승부'}</div>
          <div class="small">${over.reason}</div>
        </div>
        ${rows}
        <div class="m-foot">
          <button class="btn primary" id="goAgain">🔄 같은 설정으로 다시</button>
          <button class="btn" id="goTitle">🏠 타이틀</button>
        </div>
      </div>`;
    showModal(html, { closable: false });
    $('goAgain').addEventListener('click', () => { sound('click'); startGame(Object.assign({}, G.cfg)); });
    $('goTitle').addEventListener('click', () => { sound('click'); E.clearSave(); openTitleModal(); });
  }

  // ---------------- 정보 모달: 칸 상세 ----------------
  function openCellInfo(idx) {
    const tile = KO.TILES[idx];
    let title, sub, body = '';
    if (tile.t === 'prop') {
      const def = KO.PROPS[tile.pid], prop = G ? G.props[tile.pid] : null, reg = KO.REGIONS[def.region];
      title = `${def.icon} ${def.city}`; sub = `${reg.name} · ${def.big ? '대형 토지(2칸)' : '소형 토지(1칸)'} · ${idx}번 칸`;
      body += infoRow('권역', reg.name);
      body += infoRow('구분', def.big ? '대형 토지 — 시설 건설' : '소형 토지 — 1~5층 증축');
      if (!G) {
        body += infoRow('매입가', fmt(def.price)) + infoRow('1층 건설비', fmt(def.buildCost)) + infoRow('기본 통행료', fmt(def.toll) + ' / 1층');
      } else if (!prop || prop.owner == null) {
        body += infoRow('소유주', '없음 (매입 가능)') + infoRow('매입가', fmt(def.price)) + infoRow(def.big ? '시설 건설비' : '1층 증축비', fmt(def.buildCost));
        if (def.big) body += infoRow('선택 시설', KO.FACILITY_ORDER.map((f) => KO.FACILITIES[f].name).join(' · '));
      } else {
        const o = G.players[prop.owner];
        body += infoRow('소유주', `${o.avatar} ${o.name}`);
        body += infoRow('현재 건물', def.big ? `${KO.FACILITIES[prop.facility].name} ${prop.level}단계` : `${prop.floors}층${prop.chain ? ' · 🏪 체인점(편의점)' : ''}`);
        const nextCost = def.big ? `${fmt(def.buildCost)} (${prop.level}→${Math.min(3, prop.level + 1)}단계)` : `${fmt(def.buildCost)} (${prop.floors}→${Math.min(5, prop.floors + 1)}층)`;
        body += infoRow('다음 증축비', (def.big ? prop.level >= 3 : prop.floors >= 5) ? '최대 단계' : nextCost);
        const viewer = currentPlayer() || G.players[0];
        const t = E.computeToll(viewer, prop);
        body += infoRow('예상 통행료', t.amount ? `<b style="color:#b0271c">${fmt(t.amount)}</b>` : '없음');
        body += `<div class="tiny mt6">${t.parts.join(' · ')}</div>`;
        if (def.big) body += `<div class="tiny mt6">시설 효과: ${KO.FACILITIES[prop.facility].desc}</div>`;
        else body += `<div class="tiny mt6">같은 권역(${reg.name}) 보유 토지가 늘수록 연쇄 합산 +25%/곳. 개조카드로 체인점이 되면 전국 체인점 통행료가 합산됩니다.</div>`;
      }
    } else {
      const sp = KO.SPECIAL[tile.kind];
      title = `${sp.icon} ${sp.name}`; sub = `${idx}번 칸 · 특수 시설`;
      body += `<div class="small" style="line-height:1.6;">${sp.desc}</div>`;
      if (G && tile.kind === 'lotto') {
        const cur = currentPlayer();
        body += infoRow('당첨금 풀', fmt(G.lotto.pot)) + infoRow('내 티켓', cur ? (G.lotto.tickets[cur.id].join(', ') || '없음') : '-') + infoRow('다음 추첨', '매월 15일');
      } else if (G && tile.kind === 'bank') {
        body += infoRow('예금 이자', '월 10%') + infoRow('대출 이자', '월 5%') + infoRow('KB금융 대주주', (() => { const m = E.majorHolder(KO.STOCKS.findIndex((s) => s.linked === 'bank')); return m >= 0 ? G.players[m].name : '없음'; })());
      } else if (G && tile.kind === 'dept') {
        body += infoRow('신세계 대주주', (() => { const m = E.majorHolder(KO.STOCKS.findIndex((s) => s.linked === 'dept')); return m >= 0 ? G.players[m].name : '없음'; })());
      } else if (G && tile.kind === 'insurance') {
        body += infoRow('보험료', fmt(Math.round(KO.INSURANCE_PREMIUM * E.inflation() / 10000) * 10000) + ' / 30일') + infoRow('보험금', fmt(Math.round(KO.INSURANCE_PAYOUT * E.inflation() / 10000) * 10000) + ' / 1일');
      }
    }
    if (G && tile.t === 'prop') body += `<div class="tiny mt6">🛠️ 보유 카드/아이템은 하단 🎒 버튼에서 사용할 수 있습니다.</div>`;
    const html = `${headHTML(title, sub)}<div class="m-body"><div class="panel">${body}</div><div class="m-foot"><button class="btn primary" id="ciOk">닫기</button></div></div>`;
    showModal(html);
    bindClose();
    $('ciOk').addEventListener('click', () => { sound('click'); closeModal(); });
  }

  function openPlayerInfo(pid) {
    const p = G.players[pid];
    if (!p) return;
    const gd = E.godDefOf(p);
    const props = E.propsOf(pid);
    let stockVal = 0; const holdings = [];
    for (let i = 0; i < KO.STOCKS.length; i++) { if (p.stocks[i] > 0) { stockVal += p.stocks[i] * G.stocks[i].price; holdings.push(`${KO.STOCKS[i].name} ${p.stocks[i]}주`); } }
    const body = `
      ${infoRow('현금', fmt(p.cash))}
      ${infoRow('예금', fmt(p.deposit))}
      ${infoRow('대출', fmt(p.loan))}
      ${infoRow('점권 P', p.points + 'P')}
      ${infoRow('주식 평가액', fmt(stockVal))}
      ${infoRow('보유 도시', props.length + '곳')}
      ${infoRow('총자산', '<b>' + fmt(E.totalAssets(p)) + '</b>')}
      ${infoRow('보유 주식', holdings.length ? holdings.join(', ') : '없음')}
      ${infoRow('보유 카드·아이템', E.inventoryCount(p) + '개')}
      ${gd ? infoRow('빙의한 신', `${gd.name} (${E.getGod(p).turnsLeft}일 남음)`) : ''}
      ${infoRow('보험', p.insuranceDays > 0 ? `${p.insuranceDays}일 남음` : '미가입')}
      ${infoRow('차량', [p.vehicle.moto ? '🛵 오토바이' : '', p.vehicle.car ? '🚗 자동차' : ''].filter(Boolean).join(' ') || '없음')}
      ${p.jail > 0 ? infoRow('수감', p.jail + '일') : ''}${p.hospital > 0 ? infoRow('입원', p.hospital + '일') : ''}
    `;
    const html = `${headHTML(`${p.avatar} ${p.name}`, p.isHuman ? '플레이어' : 'AI' + (pid === G.turnIndex ? ' · 현재 차례' : ''))}<div class="m-body"><div class="panel">${body}</div><div class="m-foot"><button class="btn primary" id="piOk">닫기</button></div></div>`;
    showModal(html);
    bindClose();
    $('piOk').addEventListener('click', () => { sound('click'); closeModal(); });
  }

  // ---------------- 정보 모달: 코스피 ----------------
  function sparkDraw(cv, hist) {
    const w = 120, h = 52;
    cv.width = w; cv.height = h;
    const c2 = cv.getContext('2d');
    c2.clearRect(0, 0, w, h);
    if (!hist || hist.length < 1) return;
    const min = Math.min(...hist), max = Math.max(...hist);
    const range = max - min || 1;
    const up = hist[hist.length - 1] >= hist[0];
    const col = up ? '#d9352a' : '#2e6cb0';
    c2.beginPath();
    hist.forEach((v, i) => {
      const x = 4 + (i / Math.max(1, hist.length - 1)) * (w - 8);
      const y = h - 6 - ((v - min) / range) * (h - 14);
      if (i === 0) c2.moveTo(x, y); else c2.lineTo(x, y);
    });
    c2.strokeStyle = col; c2.lineWidth = 3; c2.lineJoin = 'round'; c2.stroke();
    // 마지막 점
    const lx = w - 4, ly = h - 6 - ((hist[hist.length - 1] - min) / range) * (h - 14);
    c2.beginPath(); c2.arc(lx, ly, 3.5, 0, Math.PI * 2); c2.fillStyle = col; c2.fill();
    // 기준선
    c2.beginPath(); c2.setLineDash([3, 3]); c2.moveTo(4, h / 2); c2.lineTo(w - 4, h / 2); c2.strokeStyle = 'rgba(120,90,50,.35)'; c2.lineWidth = 1; c2.stroke(); c2.setLineDash([]);
  }

  function openStockModal() {
    if (!G) return;
    const p = (currentPlayer() && currentPlayer().isHuman) ? currentPlayer() : (G.players.find((x) => x.isHuman) || G.players[0]);
    const live = isHumanTurn() && phase === 'idle' && !E.isWeekend(G.date) && p.jail <= 0 && p.hospital <= 0 && p.sleep <= 0;
    const weekend = E.isWeekend(G.date);
    let rows = '';
    for (let i = 0; i < KO.STOCKS.length; i++) {
      const s = KO.STOCKS[i], st = G.stocks[i];
      const chg = st.prev ? ((st.price - st.prev) / st.prev) * 100 : 0;
      const dir = chg > 0.01 ? 'up' : chg < -0.01 ? 'down' : 'flat';
      const major = E.majorHolder(i);
      const majorTxt = major === p.id ? '<span class="crown" title="내가 대주주">👑</span>' : major >= 0 ? `<span class="crown" title="대주주 ${G.players[major].name}">👑</span>` : '';
      const sub = s.linked ? `[${({ bank: '은행', dept: '백화점', insure: '보험', motor: '모빌리티', it: 'IT' })[s.linked]}${major === p.id ? ' 대주주' : ''}]` : s.note;
      const limitTxt = st.limit === 'up' ? '<small style="color:#c22d20; font-weight:900;">[상한가]</small>' : st.limit === 'down' ? '<small style="color:#2459a8; font-weight:900;">[하한가]</small>' : '';
      const myQ = p.stocks[i];
      const buyDisabled = !live || st.limit === 'up' || p.cash < st.price;
      const sellDisabled = !live || st.limit === 'down' || myQ <= 0;
      rows += `<div class="stock-row" data-sidx="${i}">
        <div class="s-name">${s.name} ${majorTxt}<small>${sub}${myQ ? ' · 보유 ' + myQ + '주' : ''}</small></div>
        <div class="s-price ${dir}">${st.price.toLocaleString('ko-KR')}${limitTxt}<small>${chg > 0 ? '▲' : chg < 0 ? '▼' : ''}${Math.abs(chg).toFixed(1)}%</small></div>
        <div><canvas class="spark" data-hist="${i}"></canvas></div>
        <div class="s-btns">
          <button class="s-buy" data-trade="buy" data-idx="${i}" ${buyDisabled ? 'disabled' : ''}>매수</button>
          <button class="s-sell" data-trade="sell" data-idx="${i}" ${sellDisabled ? 'disabled' : ''}>매도</button>
        </div>
      </div>`;
    }
    let stockVal = 0; for (let i = 0; i < 10; i++) stockVal += p.stocks[i] * G.stocks[i].price;
    const html = `
      ${headHTML('📈 코스피(KOSPI) 주식시장', `현금 ${fmt(p.cash)} · 보유주식 ${fmt(stockVal)} · TURN ${G.round}`)}
      <div class="m-body">
        <div class="panel row between" style="padding:6px 8px;">
          <div class="small"><b>수량</b></div>
          <div class="qty-row">
            <button class="qty-chip ${qtyMode === 1 ? 'on' : ''}" data-qty="1">1주</button>
            <button class="qty-chip ${qtyMode === 10 ? 'on' : ''}" data-qty="10">10주</button>
            <button class="qty-chip ${qtyMode === 'max' ? 'on' : ''}" data-qty="max">최대</button>
          </div>
          ${weekend ? '<span class="pill blue">주말 휴장</span>' : live ? '<span class="pill green">거래 가능</span>' : '<span class="pill">관람 모드</span>'}
        </div>
        <div class="panel" style="padding:4px 6px;">
          <div class="stock-head"><div>종목명</div><div class="center">시세</div><div class="center">차트</div><div class="center">거래</div></div>
          ${rows}
        </div>
        <div class="tiny mt6">※ 주식 가격은 매 턴마다 변동합니다. 주말 휴장 · 상한가(매도만) / 하한가(매수만) · 매월 15일 배당(대주주 +50%).</div>
        <div class="tiny mt6">👑 대주주 특권 — ${Object.values(KO.LINKED_PRIVILEGE).map((s) => s.replace('대주주 특권: ', '')).join(' / ')}</div>
        <div class="m-foot"><button class="btn primary" id="stOk">확인 / 거래 완료</button></div>
      </div>`;
    showModal(html, { wide: true });
    bindClose();
    // 스파크라인
    modalBox.querySelectorAll('canvas.spark').forEach((cv) => { const i = +cv.dataset.hist; sparkDraw(cv, G.stocks[i].hist); });
    modalBox.querySelectorAll('[data-qty]').forEach((b) => b.addEventListener('click', () => {
      qtyMode = b.dataset.qty === 'max' ? 'max' : +b.dataset.qty; sound('click'); openStockModal();
    }));
    modalBox.querySelectorAll('[data-trade]').forEach((b) => b.addEventListener('click', () => {
      const i = +b.dataset.idx, side = b.dataset.trade;
      let q = qtyMode === 'max' ? (side === 'buy' ? Math.floor((p.cash * 0.9) / G.stocks[i].price) : p.stocks[i]) : qtyMode;
      if (q <= 0) q = 1;
      const r = E.tradeStock(p, i, side, q);
      sound(r.ok ? 'coin' : 'bad'); showToast(r.msg, 1600);
      updateHUD(); openStockModal();
    }));
    $('stOk').addEventListener('click', () => { sound('click'); closeModal(); });
  }
  let qtyMode = 1;

  // ---------------- 정보 모달: 백화점 (상점 + 보유 도감) ----------------
  function openShopModal(p, opts) {
    opts = opts || {};
    shopState = { p: p.id, tab: opts.tab || (shopState ? shopState.tab : 'shop'), fromLanding: !!opts.fromLanding, giftMsg: opts.giftMsg || '', onClose: opts.onClose || null };
    const st = shopState;
    const cur = G.players[st.p];
    const canAct = (isHumanTurn() && phase === 'idle' && cur.id === currentPlayer().id) || (st.fromLanding && cur.isHuman && phase === 'prompt');
    const isShop = st.tab !== 'owned';
    let grid = '';
    if (isShop) {
      grid = KO.ALL_SHOP.map((it) => {
        const owned = E.ownedCardOrItem(cur, it.id);
        const soldOut = it.permanent && owned > 0;
        const canBuy = canAct && cur.points >= it.price && !soldOut;
        return `<div class="item-card ${it.cat === 'card' ? 'card' : ''}">
          ${owned > 0 ? `<span class="own">${soldOut ? '보유' : '×' + owned}</span>` : ''}
          <div class="ic">${it.icon}</div>
          <div class="nm">${it.name}</div>
          <div class="pr">💰 ${it.price}P</div>
          <div class="ds">${it.desc}</div>
          <button class="btn xs ${canBuy ? 'primary' : ''}" data-buy="${it.id}" ${!canBuy ? 'disabled' : ''}>${soldOut ? '보유 중' : canBuy ? '구매' : (cur.points < it.price ? 'P 부족' : '내 차례만')}</button>
        </div>`;
      }).join('');
    } else {
      const owned = KO.ALL_SHOP.filter((it) => E.ownedCardOrItem(cur, it.id) > 0);
      grid = owned.length ? `<div class="item-grid">${owned.map((it) => {
        const n = E.ownedCardOrItem(cur, it.id);
        const perma = !!it.permanent;
        return `<div class="item-card ${it.cat === 'card' ? 'card' : ''}">
          <span class="own">×${n}</span>
          <div class="ic">${it.icon}</div>
          <div class="nm">${it.name}</div>
          <div class="ds">${it.desc}</div>
          <button class="btn xs ${canAct && !perma ? 'green' : ''}" data-use="${it.id}" data-cat="${it.cat}" ${!canAct || perma ? 'disabled' : ''}>${perma ? '자동 적용' : '사용'}</button>
        </div>`;
      }).join('')}</div>` : `<div class="small center" style="padding:14px 0;">보유한 카드·아이템이 없습니다.<br>상점에서 점권(P)으로 구매해 보세요!</div>`;
    }
    const html = `
      ${headHTML('🛍️ 백화점 · 카드 & 아이템 도감', `${cur.avatar} ${cur.name} · 보유 💰 ${cur.points}P${st.fromLanding ? ' · 신세계 백화점 방문!' : ''}`)}
      <div class="m-body">
        ${st.giftMsg ? `<div class="pill gold" style="margin-bottom:6px;">${st.giftMsg}</div>` : ''}
        <div class="tabs">
          <button class="tab ${isShop ? 'on' : ''}" data-tab="shop">🛒 상점 (${KO.ALL_SHOP.length}종)</button>
          <button class="tab ${!isShop ? 'on' : ''}" data-tab="owned">🎒 내 카드·아이템 (${E.inventoryCount(cur)})</button>
        </div>
        ${isShop ? `<div class="item-grid">${grid}</div>` : grid}
        ${!canAct ? `<div class="tiny mt6">💡 구매·사용은 내 차례(이동 전)에만 가능합니다.</div>` : ''}
        <div class="m-foot">
          <button class="btn primary" id="shopClose">${st.fromLanding ? '백화점 나가기' : '닫기'}</button>
        </div>
      </div>`;
    showModal(html, { wide: true, onClose: st.onClose || null, closable: true });
    bindClose('mClose', () => { const cb = st.onClose; shopState = null; closeModal(true); if (cb) cb(); });
    modalBox.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => { sound('click'); openShopModal(cur, { tab: b.dataset.tab, fromLanding: st.fromLanding, giftMsg: st.giftMsg, onClose: st.onClose }); }));
    modalBox.querySelectorAll('[data-buy]').forEach((b) => b.addEventListener('click', () => {
      const r = E.buyShop(cur, b.dataset.buy);
      sound(r.ok ? 'coin' : 'bad'); showToast(r.msg, 1600);
      updateHUD(); openShopModal(cur, { tab: 'shop', fromLanding: st.fromLanding, giftMsg: st.giftMsg, onClose: st.onClose });
    }));
    modalBox.querySelectorAll('[data-use]').forEach((b) => b.addEventListener('click', () => handleUseClick(cur, b.dataset.use, b.dataset.cat)));
    if ($('shopClose')) $('shopClose').addEventListener('click', () => {
      sound('click');
      const cb = st.onClose; shopState = null; closeModal(true); if (cb) cb();
    });
  }

  // ---------------- 정보 모달: 신 도감 ----------------
  function openGodsModal() {
    if (!G) return;
    const cur = currentPlayer();
    const myGod = cur ? E.getGod(cur) : null;
    const items = KO.GODS.map((g) => {
      const ent = G.gods.find((e) => e.gid === g.id);
      let status = '대기 중 (아직 출몰하지 않음)';
      let on = false;
      if (ent) {
        if (ent.holder != null) { status = `🔥 ${G.players[ent.holder].name}에게 빙의 중 (${ent.turnsLeft}일 남음)`; on = true; }
        else if (ent.tile != null) { status = `🗺️ 맵 ${ent.tile}번 칸 출몰 중`; on = true; }
      }
      return `<div class="god-item ${on ? 'on' : ''}">
        <div class="g-ic" style="background:${g.color};">${g.glyph}</div>
        <div class="g-body">
          <div class="g-name">${g.name} <span class="g-kind ${g.kind}">${g.kind === 'good' ? '길신 · 버프' : '흉신 · 디버프'}</span></div>
          <div class="g-desc">${g.desc}</div>
          <div class="g-status">${status}</div>
        </div>
      </div>`;
    }).join('');
    const mapOnes = G.gods.filter((e) => e.holder == null).length;
    const holdOnes = G.gods.filter((e) => e.holder != null).length;
    const html = `
      ${headHTML('⛩️ 신(神) 도감 & 현재 현황', `총 ${KO.GODS.length}종 · 맵 출몰 ${mapOnes} · 빙의 ${holdOnes} · 빙의 지속 ${KO.GOD_TURNS}일`)}
      <div class="m-body">
        ${myGod ? `<div class="panel row between" style="padding:6px 8px;"><div class="small"><b>${cur.name}에게 빙의한 신</b> — ${KO.godDef(myGod.gid).name} (${myGod.turnsLeft}일 남음)</div><span class="pill ${KO.godDef(myGod.gid).kind === 'good' ? 'green' : 'red'}">${KO.godDef(myGod.gid).kind === 'good' ? '버프' : '디버프'}</span></div>` : `<div class="panel row between" style="padding:6px 8px;"><div class="small">현재 ${cur ? cur.name : ''}에게 빙의한 신이 없습니다.</div></div>`}
        <div class="mt6">${items}</div>
        <div class="tiny mt6">💡 신은 맵을 떠돌다가 밟거나 스치면 빙의합니다. <b>신쫓기 카드 · 청소로봇</b>으로 쫓아낼 수 있어요. (사신은 50% 확률)</div>
        <div class="m-foot"><button class="btn primary" id="gdOk">확인</button></div>
      </div>`;
    showModal(html, { wide: true });
    bindClose();
    $('gdOk').addEventListener('click', () => { sound('click'); closeModal(); });
  }

  // ---------------- 정보 모달: 은행 ----------------
  function openBankModal(p, opts) {
    opts = opts || {};
    bankState = { p: p.id, fromLanding: !!opts.fromLanding, onClose: opts.onClose || null };
    const cur = G.players[bankState.p];
    const major = E.isMajor(cur, 'bank');
    const net = E.totalAssets(cur);
    let limit = Math.max(0, Math.round(net * 0.5 / 10000) * 10000);
    if (major) limit *= 2;
    const othersDep = G.players.filter((x) => x.id !== cur.id && !x.bankrupt).reduce((s, x) => s + x.deposit, 0);
    const finLim = Math.round(othersDep * 0.2 / 10000) * 10000;
    const canAct = isHumanTurn() && phase === 'idle' && cur.id === currentPlayer().id || (bankState.fromLanding && cur.isHuman);
    const amtDefault = 1000000;
    const html = `
      ${headHTML('🏦 KB금융 은행', `${cur.avatar} ${cur.name} · ${major ? '👑 KB금융 대주주' : '일반 고객'}`)}
      <div class="m-body">
        <div class="panel">
          ${infoRow('내 현금', fmt(cur.cash))}
          ${infoRow('예금 잔액', fmt(cur.deposit) + ' (월 10% 이자)')}
          ${infoRow('대출 잔액', fmt(cur.loan) + (major ? ' (이자 면제)' : ' (월 5% 이자)'))}
          ${infoRow('대출 한도', fmt(Math.max(0, limit - cur.loan)))}
        </div>
        <div class="panel">
          <h4>💰 금액 선택</h4>
          <input id="bankAmt" type="number" inputmode="numeric" value="${amtDefault}" min="1" step="10000" style="width:100%; padding:7px 8px; border-radius:9px; border:2px solid #b98f4d; font-size:14px; font-weight:900; background:#fffaf0; color:#3a2412;">
          <div class="row wrap mt6">
            <button class="btn xs" data-add="1000000">+100만</button>
            <button class="btn xs" data-add="5000000">+500만</button>
            <button class="btn xs" data-add="10000000">+1,000만</button>
            <button class="btn xs" id="bankAllCash">현금 전액</button>
          </div>
        </div>
        <div class="opt-grid c2 mt6">
          <button class="btn green" id="bkDeposit" ${!canAct ? 'disabled' : ''}>💵 예금하기</button>
          <button class="btn blue" id="bkWithdraw" ${!canAct || cur.deposit <= 0 ? 'disabled' : ''}>🏧 출금하기</button>
          <button class="btn primary" id="bkLoan" ${!canAct || cur.loan > 0 || limit <= 0 ? 'disabled' : ''}>📄 대출받기</button>
          <button class="btn" id="bkRepay" ${!canAct || cur.loan <= 0 ? 'disabled' : ''}>💳 대출 상환</button>
        </div>
        <button class="btn red block mt6" id="bkFinance" ${!canAct || !major || cur.loan > 0 || finLim <= 0 ? 'disabled' : ''}>👑 대주주 융통 — 타인 예금의 20% 무이자 (한도 ${fmt(finLim)})</button>
        ${major ? `<div class="tiny mt6">👑 KB금융 대주주 특권: 대출 한도 2배 · 대출 이자 면제 · 예금 이자 +2%p · 타인 예금 20% 융통</div>` : ''}
        <div class="m-foot"><button class="btn primary" id="bkClose">${bankState.fromLanding ? '은행 나가기' : '닫기'}</button></div>
      </div>`;
    showModal(html, { wide: true, onClose: bankState.onClose || null });
    const closeAndMaybe = () => { const cb = bankState ? bankState.onClose : null; bankState = null; closeModal(true); if (cb) cb(); };
    bindClose('mClose', closeAndMaybe);
    const amt = () => Math.round(Number($('bankAmt').value) || 0);
    modalBox.querySelectorAll('[data-add]').forEach((b) => b.addEventListener('click', () => { sound('click'); $('bankAmt').value = amt() + (+b.dataset.add); }));
    $('bankAllCash').addEventListener('click', () => { sound('click'); $('bankAmt').value = cur.cash; });
    const doAct = (action) => {
      const r = E.bankAction(cur, action, amt());
      sound(r.ok ? 'coin' : 'bad'); showToast(r.msg, 1700);
      updateHUD(); openBankModal(cur, { fromLanding: bankState.fromLanding, onClose: bankState.onClose });
    };
    $('bkDeposit').addEventListener('click', () => doAct('deposit'));
    $('bkWithdraw').addEventListener('click', () => doAct('withdraw'));
    $('bkLoan').addEventListener('click', () => doAct('loan'));
    $('bkRepay').addEventListener('click', () => doAct('repay'));
    $('bkFinance').addEventListener('click', () => doAct('finance'));
    $('bkClose').addEventListener('click', () => { sound('click'); closeAndMaybe(); });
  }

  // ---------------- 정보 모달: 보험 ----------------
  function openInsuranceModal(p, opts) {
    opts = opts || {};
    insState = { p: p.id, fromLanding: !!opts.fromLanding, onClose: opts.onClose || null };
    const cur = G.players[insState.p];
    const major = E.isMajor(cur, 'insure');
    const infl = E.inflation();
    const cost = major ? 0 : Math.round(KO.INSURANCE_PREMIUM * infl / 10000) * 10000;
    const payout = Math.round(KO.INSURANCE_PAYOUT * infl / 10000) * 10000;
    const canAct = isHumanTurn() && cur.id === currentPlayer().id || (insState.fromLanding && cur.isHuman);
    const html = `
      ${headHTML('🛡️ 삼성화재 보험', `${cur.avatar} ${cur.name} · ${major ? '👑 삼성화재 대주주' : '보험 안내'}`)}
      <div class="m-body">
        <div class="panel">
          ${infoRow('보험 상태', cur.insuranceDays > 0 ? `가입 중 (${cur.insuranceDays}일 남음)` : '미가입')}
          ${infoRow('보험료', major ? '<span class="pill green">대주주 무료!</span>' : fmt(cost) + ' / 30일')}
          ${infoRow('보험금', fmt(payout) + ' / 입원·수감 1일당')}
          ${infoRow('내 현금', fmt(cur.cash))}
        </div>
        <div class="small mt6">입원·수감 중 매일 보험금이 지급됩니다. 삼성화재 주식을 가장 많이 보유한 대주주는 무료 가입 + 다른 플레이어 보험료의 20%를 배당받습니다.</div>
        <div class="m-foot">
          <button class="btn green" id="insBuy" ${!canAct || cur.insuranceDays > 0 || cur.cash < cost ? 'disabled' : ''}>🛡️ 보험 가입하기 (${major ? '무료' : fmt(cost)})</button>
          <button class="btn" id="insClose">${insState.fromLanding ? '보험사 나가기' : '닫기'}</button>
        </div>
      </div>`;
    showModal(html, { wide: true, onClose: insState.onClose || null });
    const closeAndMaybe = () => { const cb = insState ? insState.onClose : null; insState = null; closeModal(true); if (cb) cb(); };
    bindClose('mClose', closeAndMaybe);
    $('insBuy').addEventListener('click', () => {
      const r = E.buyInsurance(cur);
      sound(r.ok ? 'coin' : 'bad'); showToast(r.msg, 1900);
      updateHUD(); openInsuranceModal(cur, { fromLanding: insState.fromLanding, onClose: insState.onClose });
    });
    $('insClose').addEventListener('click', () => { sound('click'); closeAndMaybe(); });
  }

  // ---------------- 로그 ----------------
  function openLogModal() {
    if (!G) return;
    const list = G.log.slice(-120).reverse().map((l) => `<div class="log-item ${l.k === 'good' ? 'good' : l.k === 'bad' ? 'bad' : l.k === 'info' ? 'info' : ''}"><span class="ld">${l.d}<br>R${l.r}</span><span>${l.t}</span></div>`).join('');
    const html = `${headHTML('📜 게임 로그', `최근 ${Math.min(G.log.length, 120)}건`)}<div class="m-body"><div class="log-list">${list || '<div class="small center">기록이 없습니다.</div>'}</div><div class="m-foot"><button class="btn primary" id="lgOk">확인</button></div></div>`;
    showModal(html, { wide: true });
    bindClose();
    $('lgOk').addEventListener('click', () => { sound('click'); closeModal(); });
  }

  // ---------------- 카드/아이템 사용 ----------------
  function reopenShop() {
    if (shopState) {
      const st = shopState;
      openShopModal(G.players[st.p], { tab: st.tab, fromLanding: st.fromLanding, giftMsg: st.giftMsg, onClose: st.onClose });
    }
  }

  function handleUseClick(p, id, cat) {
    if (!(isHumanTurn() && phase === 'idle' && p.id === currentPlayer().id)) { showToast('내 차례(이동 전)에만 사용할 수 있습니다.', 1900); return; }
    const def = KO.shopItem(id);
    sound('click');
    switch (def.target) {
      case 'none':
        applyUse(p, id, cat, {});
        break;
      case 'steps': {
        const opts = [1, 2, 3, 4, 5, 6].map((n) => ({ label: `${n}칸 이동`, sub: '', value: n }));
        openPicker('🕹️ 리모콘 주사위', '이동할 칸 수를 선택하세요 (주사위 대신 사용)', opts, (v) => applyUse(p, id, cat, { steps: v }));
        break;
      }
      case 'opponent': {
        const opts = E.alive().filter((x) => x.id !== p.id).map((x) => ({ label: `${x.avatar} ${x.name}`, sub: `총자산 ${fmt(E.totalAssets(x))}`, value: x.id }));
        openPicker(`${def.icon} ${def.name}`, '대상 상대를 선택하세요', opts, (v) => applyUse(p, id, cat, { targetPid: v }), reopenShop);
        break;
      }
      case 'stock': {
        const opts = KO.STOCKS.map((s, i) => ({ label: `${s.name}`, sub: `현재가 ${G.stocks[i].price.toLocaleString()}원`, value: i }));
        openPicker(`${def.icon} ${def.name}`, '대상 종목을 선택하세요', opts, (v) => applyUse(p, id, cat, { stockIdx: v }), reopenShop);
        break;
      }
      case 'ownland': {
        const mine = E.propsOf(p.id);
        if (!mine.length) { showToast('보유한 땅이 없습니다.', 1700); return; }
        const opts = mine.map((x) => { const d = KO.PROPS[x.id]; return { label: `${d.city}${x.chain ? ' 🏪' : ''}`, sub: d.big ? `${KO.FACILITIES[x.facility].name} ${x.level}단계` : `${x.floors}층`, value: x.id }; });
        openPicker(`${def.icon} ${def.name}`, '대상 내 땅을 선택하세요', opts, (v) => applyUse(p, id, cat, { pid: v }), reopenShop);
        break;
      }
      case 'opponent_land': {
        const opp = G.props.filter((x) => x.owner != null && x.owner !== p.id);
        if (!opp.length) { showToast('상대 소유 토지가 없습니다.', 1700); return; }
        const opts = opp.map((x) => { const d = KO.PROPS[x.id]; const o = G.players[x.owner]; return { label: `${o.name}의 ${d.city}`, sub: d.big ? `${KO.FACILITIES[x.facility].name} ${x.level}단계 · 강제매입가 ${fmt(Math.round(d.price * 1.5 / 10000) * 10000)}` : `${x.floors}층 · 강제매입가 ${fmt(Math.round(d.price * 1.5 / 10000) * 10000)}`, value: x.id }; });
        openPicker(`${def.icon} ${def.name}`, '강제 매입할 상대 토지를 선택하세요 (시세 1.5배)', opts, (v) => applyUse(p, id, cat, { pid: v }), reopenShop);
        break;
      }
      case 'swap_land':
      case 'swap_build': {
        const mine = E.propsOf(p.id);
        if (!mine.length) { showToast('보유한 땅이 없습니다.', 1700); return; }
        const opts1 = mine.map((x) => { const d = KO.PROPS[x.id]; return { label: `${d.city}${x.chain ? ' 🏪' : ''}`, sub: d.big ? `${KO.FACILITIES[x.facility].name} ${x.level}단계` : `${x.floors}층`, value: x.id }; });
        openPicker(`${def.icon} ${def.name}`, '1단계 — 내 땅을 선택하세요', opts1, (myPid) => {
          const opp = G.props.filter((x) => x.owner != null && x.owner !== p.id && (def.id !== 'swap_build' || KO.PROPS[x.id].big === KO.PROPS[myPid].big));
          if (!opp.length) { showToast('교환할 상대 땅이 없습니다.', 1700); reopenShop(); return; }
          const opts2 = opp.map((x) => { const d = KO.PROPS[x.id]; const o = G.players[x.owner]; return { label: `${o.name}의 ${d.city}`, sub: d.big ? `${KO.FACILITIES[x.facility].name} ${x.level}단계` : `${x.floors}층`, value: x.id }; });
          openPicker(`${def.icon} ${def.name}`, '2단계 — 상대 땅을 선택하세요', opts2, (theirPid) => applyUse(p, id, cat, { myPid, theirPid }), reopenShop);
        }, reopenShop);
        break;
      }
      default: applyUse(p, id, cat, {});
    }
  }

  function applyUse(p, id, cat, params) {
    const res = cat === 'item' ? E.useItem(p, id, params) : E.useCard(p, id, params);
    if (res.ok) { sound(res.moveSteps ? 'dice' : 'card'); } else sound('bad');
    showToast(res.msg, 2000);
    updateHUD(); requestDraw();
    if (res.ok && res.moveSteps) { shopState = null; closeModal(true); doRemoteMove(p, res.moveSteps); return res; }
    // 사용 후 모달 갱신
    if (modalOpen && !shopState) closeModal(true);
    if (shopState) reopenShop();
    return res;
  }

  async function doRemoteMove(p, steps) {
    if (!G || G.over) return;
    phase = 'busy';
    updateHUD();
    showToast(`🕹️ 리모콘 주사위 — ${steps}칸 이동!`, 1400);
    await sleep(250);
    await movePlayer(p, steps);
    await land(p);
  }

  function openPicker(title, sub, options, onPick, backFn) {
    const html = `${headHTML(title, sub)}<div class="m-body"><div class="opt-grid">${options.map((o, i) => `<button class="opt-card" data-opt="${i}" ${o.disabled ? 'disabled' : ''}>${o.label}${o.sub ? `<small>${o.sub}</small>` : ''}</button>`).join('')}</div><div class="m-foot">${backFn ? '<button class="btn" id="pkBack">뒤로</button>' : ''}<button class="btn" id="pkCancel">취소</button></div></div>`;
    showModal(html, { wide: true });
    bindClose();
    modalBox.querySelectorAll('[data-opt]').forEach((b) => b.addEventListener('click', () => { sound('click'); const v = options[+b.dataset.opt].value; onPick(v); }));
    if ($('pkBack')) $('pkBack').addEventListener('click', () => { sound('click'); backFn(); });
    $('pkCancel').addEventListener('click', () => { sound('click'); closeModal(true); if (shopState) reopenShop(); });
  }

  // ---------------- 이벤트 바인딩 ----------------
  $('btnRoll').addEventListener('click', () => {
    if (phase !== 'idle' || !isHumanTurn()) return;
    const p = currentPlayer();
    let dc = forcedDice === 1 || p.slow > 0 ? 1 : diceCount;
    phase = 'busy';
    const dice = E.rollDice(dc);
    doRoll(p, dice);
  });
  $('btnShop').addEventListener('click', () => {
    if (!G) return;
    sound('click');
    const cur = currentPlayer() && currentPlayer().isHuman ? currentPlayer() : G.players.find((p) => p.isHuman) || G.players[0];
    openShopModal(cur, { tab: 'shop' });
  });
  $('btnStock').addEventListener('click', () => { if (!G) return; sound('click'); openStockModal(); });
  $('btnGods').addEventListener('click', () => { if (!G) return; sound('click'); openGodsModal(); });
  $('btnLog').addEventListener('click', () => { if (!G) return; sound('click'); openLogModal(); });
  $('btnSound').addEventListener('click', () => { toggleSound(); sound('click'); });
  $('btnHelp').addEventListener('click', () => { sound('click'); openMenuModal(); });

  window.addEventListener('resize', () => { resizeCanvas(); if (!camUserMoved && G) fitCameraForStart(); else requestDraw(); });
  function fitCameraForStart() {
    if (!G) { cam.x = KO.WORLD / 2; cam.y = KO.WORLD / 2; cam.zoom = fitZoom(); }
    else { cam.zoom = fitZoom(); focusOnPlayer(currentPlayer()); }
    clampCam();
    requestDraw();
  }

  // ---------------- 초기화 ----------------
  function init() {
    resizeCanvas();
    const z = fitZoom();
    cam.zoom = z;
    const c0 = tileCenter(0);
    cam.x = c0.x; cam.y = c0.y; camUserMoved = false;
    clampCam();
    $('btnSound').textContent = soundOn ? '🔊' : '🔇';
    $('btnSound').classList.toggle('off', !soundOn);
    updateHUD();
    requestDraw();
    openTitleModal();
    // 테스트/디버그 훅
    window.__KO = {
      KO, E,
      getG: () => G,
      getPhase: () => phase,
      getCam: () => cam,
      startGame, continueGame, openTitleModal,
    };
  }
  init();
})();
