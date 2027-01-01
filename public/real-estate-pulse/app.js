/* Real Estate Pulse KR v1.0 — SPA (vanilla JS + Chart.js)
 * 시연·테스트용 샘플 데이터 · 실제 시세 아님
 */
(function () {
  'use strict';

  const $ = (s, el) => (el || document).querySelector(s);
  const $$ = (s, el) => Array.from((el || document).querySelectorAll(s));
  const nf0 = new Intl.NumberFormat('ko-KR');
  const nf1 = new Intl.NumberFormat('ko-KR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

  const REP_SGG = {
    '11': '11440', '12': '12240', '26': '26350', '27': '27260', '28': '28185', '30': '30200', '31': '31140',
    '36': '36110', '41': '41135', '43': '43113', '44': '44200', '47': '47190', '48': '48250',
    '50': '50110', '51': '51130', '52': '52111',
  };
  const SIDO_TYPE_ORDER = ['특별시', '통합특별시', '광역시', '특별자치시', '도', '특별자치도'];
  const SGG_TYPE_ORDER = ['특례시', '일반시', '군', '자치구', '행정시', '단일시'];
  const SGG_TYPE_LABEL = {
    '특례시': '특례시 (하위 일반구 포함)', '일반시': '일반시', '군': '군', '자치구': '자치구',
    '행정시': '행정시 (제주특별자치도)', '단일시': '단일시 (세종특별자치시)',
  };
  const MAP_LABEL_OFFSET = {
    '서울': [-2, -40], '인천': [-52, 36], '경기': [44, 12], '세종': [-16, -18], '충북': [30, -6], '충남': [-34, 10],
    '대전': [24, 20], '전북': [-8, 2], '전남광주': [-2, 14], '경북': [6, -12], '대구': [-30, 6],
    '경남': [-8, 6], '울산': [24, -8], '부산': [22, 16], '강원': [4, 0], '제주': [0, 26],
  };
  const MAP_NAME_FIX = { '강원도': '강원특별자치도', '전라북도': '전북특별자치도' };

  const state = {
    tab: 'home',
    health: null, regions: null, geo: null, mapShapes: null,
    overview: null, metric: 'temperature',
    detailCode: localStorage.getItem('rep.detail') || '11440', detailMonths: 24, detail: null,
    leadingCode: localStorage.getItem('rep.leading') || '11440', leading: null,
    compareCodes: (() => { try { return JSON.parse(localStorage.getItem('rep.compare') || '') || ['11440', '41117', '26350']; } catch (e) { return ['11440', '41117', '26350']; } })(),
    compare: null, charts: {}, askResult: null,
  };
  if (!Array.isArray(state.compareCodes) || !state.compareCodes.length) state.compareCodes = ['11440', '41117', '26350'];

  // ── utils ────────────────────────────────────────────────
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  function fmt(v, d = 0) {
    if (v == null || isNaN(v)) return '-';
    return d ? nf1.format(v) : nf0.format(Math.round(v));
  }
  function fmt1(v) { return v == null || isNaN(v) ? '-' : nf1.format(v); }
  function sgn(v, d = 0) {
    if (v == null || isNaN(v)) return '-';
    const a = d ? Math.abs(v).toFixed(d) : nf0.format(Math.abs(Math.round(v)));
    return (v > 0 ? '+' : v < 0 ? '−' : '') + a;
  }
  function tri(v, d = 1) {
    if (v == null || isNaN(v)) return '';
    if (v > 0) return '▲ ' + Math.abs(v).toFixed(d);
    if (v < 0) return '▼ ' + Math.abs(v).toFixed(d);
    return '0.0';
  }
  function eok(manwon) { return manwon == null ? '-' : (manwon / 10000).toFixed(2) + '억'; }
  function fmt2(v) { return v == null || isNaN(v) ? '-' : Number(v).toFixed(2); }
  function ymFmt(ym) { return ym && String(ym).length >= 6 ? String(ym).slice(0, 4) + '-' + String(ym).slice(4, 6) : (ym || '-'); }
  function signalClass(level) { return level === 'RED' ? 'red' : level === 'AMBER' ? 'amber' : 'green'; }
  function signalLabel(level, label) { return label || ({ RED: '경계', AMBER: '주의', GREEN: '안정' }[level] || '안정'); }
  function signalHtml(level, label, count) {
    const n = count == null ? '' : ` <span style="opacity:.75;font-weight:700">${count}건</span>`;
    return `<span class="signal ${signalClass(level)}">${esc(signalLabel(level, label))}${n}</span>`;
  }
  function sparkline(vals, color) {
    if (!vals || !vals.length) return '';
    const w = 120, h = 26, nums = vals.filter((v) => v != null);
    if (!nums.length) return '';
    const min = Math.min.apply(null, nums), max = Math.max.apply(null, nums), span = (max - min) || 1;
    const n = vals.length;
    const pts = vals.map((v, i) => {
      if (v == null) return null;
      const x = n > 1 ? (i / (n - 1)) * (w - 4) + 2 : w / 2;
      const y = h - 3 - ((v - min) / span) * (h - 7);
      return x.toFixed(1) + ',' + y.toFixed(1);
    }).filter(Boolean).join(' ');
    return `<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="none"><polyline points="${pts}" fill="none" stroke="${color || '#2563EB'}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  }
  function toast(msg, isErr) {
    const t = $('#toast');
    t.textContent = msg;
    t.className = 'toast show' + (isErr ? ' err' : '');
    clearTimeout(toast._t);
    toast._t = setTimeout(() => { t.className = 'toast'; }, 2600);
  }
  let loadingCount = 0;
  function loading(on) {
    loadingCount = Math.max(0, loadingCount + (on ? 1 : -1));
    $('#loading').classList.toggle('hidden', loadingCount === 0);
  }
  async function api(path, opts) {
    loading(true);
    try {
      const r = await fetch(path, Object.assign({ headers: { 'Content-Type': 'application/json' } }, opts || {}));
      let j = null;
      try { j = await r.json(); } catch (e) { /* ignore */ }
      if (!r.ok) {
        let msg = 'HTTP ' + r.status;
        if (j && j.detail) msg = (j.detail.message) || (typeof j.detail === 'string' ? j.detail : JSON.stringify(j.detail));
        else if (Array.isArray(j && j.detail)) msg = j.detail.map((d) => d.msg).join(', ');
        throw new Error(msg);
      }
      return j;
    } finally { loading(false); }
  }
  function saveSetting(k, v) { try { localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v)); } catch (e) { /* ignore */ } }

  // ── tabs ─────────────────────────────────────────────────
  function showTab(name) {
    state.tab = name;
    $$('.tab').forEach((b) => b.classList.toggle('active', b.dataset.tab === name));
    $$('.view').forEach((v) => v.classList.toggle('active', v.id === 'view-' + name));
    if (name === 'detail') ensureDetail();
    if (name === 'leading') ensureLeading();
    if (name === 'compare') ensureCompare();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  // ── regions selects (행정계층: 시도 유형 optgroup → 시군구 유형 optgroup · 일반구는 상위 시 아래 들여쓰기) ──
  function sidoOptions(selected) {
    let html = '';
    const seen = new Set();
    SIDO_TYPE_ORDER.forEach((t) => {
      const list = state.regions.sido.filter((si) => (si.sido_type || '') === t);
      if (!list.length) return;
      seen.add(t);
      html += `<optgroup label="${esc(t)}">` + list.map((si) => `<option value="${si.sido_cd}" ${si.sido_cd === selected ? 'selected' : ''}>${esc(si.sido_name)} (${si.sido_cd})</option>`).join('') + '</optgroup>';
    });
    const rest = state.regions.sido.filter((si) => !seen.has(si.sido_type || ''));
    if (rest.length) html += `<optgroup label="기타">` + rest.map((si) => `<option value="${si.sido_cd}" ${si.sido_cd === selected ? 'selected' : ''}>${esc(si.sido_name)} (${si.sido_cd})</option>`).join('') + '</optgroup>';
    return html;
  }
  function sggOptions(sidoCd, selected) {
    const list = state.regions.sigungu.filter((g) => g.sido_cd === sidoCd);
    const kidsBy = {};
    list.forEach((g) => { if (g.parent_city_cd) (kidsBy[g.parent_city_cd] = kidsBy[g.parent_city_cd] || []).push(g); });
    const opt = (g, text) => `<option value="${g.lawd_cd}" ${g.lawd_cd === selected ? 'selected' : ''}>${esc(text)}</option>`;
    const done = new Set();
    let html = '';
    SGG_TYPE_ORDER.forEach((t) => {
      const typed = list.filter((g) => (g.sigungu_type || '') === t && !done.has(g.lawd_cd));
      if (!typed.length) return;
      const parts = [];
      typed.forEach((g) => {
        if (done.has(g.lawd_cd)) return;
        done.add(g.lawd_cd);
        const kids = (kidsBy[g.lawd_cd] || []).slice().sort((x, y) => x.lawd_cd.localeCompare(y.lawd_cd));
        if (kids.length) {
          const suffix = t === '특례시' ? ' · 특례시' : ` · 구 ${kids.length}개(상위 묶음)`;
          parts.push(opt(g, `${g.sigungu_name} (${g.lawd_cd})${suffix}`));
          kids.forEach((kd) => { done.add(kd.lawd_cd); parts.push(opt(kd, `\u00A0\u00A0\u00A0└ ${kd.sigungu_name} (${kd.lawd_cd})`)); });
        } else {
          const suffix = t === '행정시' ? ' · 행정시' : t === '단일시' ? ' · 단일시' : '';
          parts.push(opt(g, `${g.sigungu_name} (${g.lawd_cd})${suffix}`));
        }
      });
      if (parts.length) html += `<optgroup label="${esc(SGG_TYPE_LABEL[t] || t)}">${parts.join('')}</optgroup>`;
    });
    const rest = list.filter((g) => !done.has(g.lawd_cd));
    if (rest.length) html += `<optgroup label="기타">` + rest.map((g) => opt(g, `${g.sigungu_name} (${g.lawd_cd})`)).join('') + '</optgroup>';
    return html;
  }
  function bindRegionPickers(root, code, onChange) {
    const reg = state.regions.sigungu.find((g) => g.lawd_cd === code) || state.regions.sigungu[0];
    const sidoSel = $('.sel-sido', root), sggSel = $('.sel-sgg', root);
    if (!sidoSel || !sggSel) return;
    sidoSel.innerHTML = sidoOptions(reg.sido_cd);
    sggSel.innerHTML = sggOptions(reg.sido_cd, code);
    sidoSel.onchange = () => {
      const list = state.regions.sigungu.filter((g) => g.sido_cd === sidoSel.value);
      sggSel.innerHTML = sggOptions(sidoSel.value);
      const first = list.find((g) => g.is_rtms_callable === 1) || list[0];
      if (first) onChange(first.lawd_cd);
    };
    sggSel.onchange = () => onChange(sggSel.value);
  }
  function findRegion(qraw) {
    const list = state.regions.sigungu;
    const q0 = String(qraw || '').trim();
    if (!q0) return null;
    const q = q0.replace(/\s+/g, '');
    const direct = list.find((g) => g.lawd_cd === q0) || list.find((g) => g.lawd_cd === q);
    if (direct) return direct;
    const strip = (x) => x.replace(/(특별자치시|특별시|광역시|시|군|구)$/, '') || x;
    const base = (g) => strip(g.sigungu_name);
    const qn = strip(q);
    const full = list.find((g) => g.full_name.replace(/\s+/g, '') === q);
    if (full) return full;
    // 시·도 이름(예: 광주, 전남, 서울, 경기) → 해당 시·도 대표 지역
    if (q === qn) {
      const sido = state.regions.sido.find((si) => si.sido_name === q0 || si.sido_name === q || si.short === q0 || (si.short && q.includes(si.short)));
      if (sido) {
        const rep = list.find((g) => g.lawd_cd === REP_SGG[sido.sido_cd]);
        if (rep) return rep;
        const first = list.find((g) => g.sido_cd === sido.sido_cd && g.is_rtms_callable === 1);
        if (first) return first;
      }
    }
    const byBase = list.find((g) => base(g) === qn);
    if (byBase) return byBase;
    const hits = list.filter((g) => g.full_name.replace(/\s+/g, '').includes(q) || base(g).includes(qn));
    if (!hits.length) return null;
    hits.sort((a2, b2) => (a2.is_rtms_callable === 1 ? 0 : 1) - (b2.is_rtms_callable === 1 ? 0 : 1)
      || a2.full_name.length - b2.full_name.length || a2.lawd_cd.localeCompare(b2.lawd_cd));
    return hits[0];
  }
  function bindSearch(input, onPick) {
    if (!input) return;
    input.addEventListener('change', () => {
      const q = input.value.trim();
      if (!q) return;
      const hit = findRegion(q);
      if (hit) { onPick(hit.lawd_cd); input.value = ''; } else { toast('검색 결과가 없습니다: ' + q, true); }
    });
  }

  // ═════════════════════════════════════════════════════════
  // ① HOME
  // ═════════════════════════════════════════════════════════
  const METRICS = [
    ['temperature', '시장온도'], ['price', '매매'], ['jeonse', '전세가율'], ['unsold', '미분양'], ['migration', '순이동'],
  ];

  async function loadOverview(metric) {
    state.metric = metric;
    try {
      state.overview = await api('/api/overview?metric=' + encodeURIComponent(metric));
      renderHome();
    } catch (e) { toast('개요 로드 실패: ' + e.message, true); }
  }

  function binFor(value, meta) {
    if (value == null) return { color: '#E2E8F0', ink: '#334155' };
    for (const b of meta.bins) {
      if ((b.lo == null || value >= b.lo) && (b.hi == null || value < b.hi)) return b;
    }
    return meta.bins[meta.bins.length - 1];
  }

  function renderHome() {
    const o = state.overview;
    if (!o) return;
    const n = o.national, meta = o.metric_meta, prov = o.provinces;
    const byShort = {};
    prov.forEach((p) => { byShort[p.short] = p; });

    const kpis = [
      { label: '시장온도', val: fmt1(n.market_temp), unit: '/100', delta: tri(n.temp_delta) + ' 전월', cls: 'plain', sub: '전월 대비 · 활황도 0~100', spark: n.temp_spark, color: '#2563EB' },
      { label: '거래량 (최근 3개월)', val: fmt(n.trade_3m), unit: '건', delta: (n.trade_yoy_pct != null ? tri(n.trade_yoy_pct) + '% 전년동기' : ''), cls: (n.trade_yoy_pct || 0) >= 0 ? 'up' : 'down', sub: '시·군·구 합산 거래건수', spark: n.trade_spark, color: '#0E7490' },
      { label: '미분양', val: fmt(n.unsold), unit: '호', delta: (n.unsold_mom_pct != null ? tri(n.unsold_mom_pct) + '% 전월' : ''), cls: (n.unsold_mom_pct || 0) <= 0 ? 'good' : 'bad', sub: `준공후 ${fmt(n.unsold_completed)}호 (${fmt1(n.unsold_share_pct)}%)`, spark: n.unsold_spark, color: '#DC2626' },
      { label: '순이동 (최근 12개월)', val: sgn(n.net_move_12m), unit: '명', delta: '', cls: 'plain', sub: `수도권 ${sgn(n.net_move_cap)} · 비수도권 ${sgn(n.net_move_noncap)}`, spark: n.move_spark, color: '#B45309' },
      { label: 'PIR (전국)', val: fmt1(n.pir), unit: '배', delta: '', cls: 'plain', sub: `서울 ${fmt1(n.pir_seoul)}배 · 84㎡ 환산가 ÷ 가구 연소득`, spark: n.pir_spark, color: '#7C3AED' },
    ];
    const sparkKeys = { '시장온도': 'temp', '거래량': 'trade', '미분양': 'unsold', '순이동': 'move', 'PIR': 'pir' };
    const kpiHtml = kpis.map((k) => {
      const key = Object.keys(sparkKeys).find((s) => k.label.startsWith(s));
      const active = state.metric === sparkKeys[key] ? 'sel' : '';
      return `<div class="kpi" data-spark="${active}">
        <div class="k-label">${esc(k.label)}</div>
        <div class="k-main"><span class="k-val">${k.val}</span><span class="k-unit">${esc(k.unit)}</span></div>
        <div class="k-delta ${k.cls}">${esc(k.delta)}</div>
        <div class="k-sub" title="${esc(k.sub)}">${esc(k.sub)}</div>
        <div class="k-spark">${sparkline(k.spark, k.color)}</div>
      </div>`;
    }).join('');

    const maxVal = Math.max.apply(null, prov.map((p) => Math.abs(p.value || 0)).concat([1]));
    const rankHtml = (list, isTop) => list.map((p, i) => {
      const b = binFor(p.value, meta);
      const w = Math.max(4, Math.min(100, Math.abs(p.value || 0) / maxVal * 100));
      const dv = p.delta == null ? '' : (meta.key === 'migration' ? sgn(p.delta) : (p.delta > 0 ? '+' : '') + fmt1(p.delta));
      return `<button class="rank-item ${isTop ? 'top' : 'bot'}" data-sido="${p.sido_cd}">
        <span class="rank-no">${i + 1}</span>
        <span class="rank-name">${esc(p.short)}</span>
        <span class="rank-bar"><i style="width:${w}%;background:${b.color === '#EFF6FF' ? '#93C5FD' : b.color}"></i></span>
        <span class="rank-val">${fmt1(p.value)}<span class="d">${esc(dv)}</span></span>
      </button>`;
    }).join('');

    const H = (state.regions && state.regions.hierarchy) || null;
    const PSN = n.presale_summary || {};
    const hierChips = H ? [
      `<span class="chip chip-blue">시·도 ${fmt(H.sido_total)}개</span>`,
      `<span class="chip chip-green">실거래 조회단위 ${fmt(H.callable_total)}개</span>`,
      ...Object.entries(H.callable_by_type || {}).sort((x, y) => x[0].localeCompare(y[0])).map(([t, c]) => `<span class="chip chip-soft">${esc(t)} ${fmt(c)}</span>`),
      `<span class="chip chip-orange">상위 묶음 ${fmt(H.parent_rows)}개 (특례시 5 + 구 보유 일반시 8)</span>`,
    ].join('') : '';
    const hierCard = H ? `
      <div class="card mt" id="hier-card">
        <div class="card-title"><span class="bar"></span>전국 행정구역 계층 요약 <small>${esc(H.basis || '')}</small></div>
        <div class="hier-chips">${hierChips}</div>
        <div class="muted small mt">${esc(H.note || '')}</div>
      </div>` : '';
    const presaleCard = `
      <div class="card mt" id="presale-home">
        <div class="card-title"><span class="bar"></span>신규 분양단지 현황 <span class="chip chip-orange" style="margin-left:4px">샘플</span><small>${esc(PSN.badge || '[시연·테스트용 샘플 데이터 · 실제 분양공고 아님]')} · 실거래 조회단위 기준</small></div>
        <div class="ps-kpis">
          <div class="mini"><div class="m-label">신규 분양 예정·접수</div><div class="m-val">${fmt(PSN.upcoming_total)}<small>곳</small></div><div class="m-sub">청약접수 ${fmt(PSN.open_count)} · 분양예정 ${fmt(PSN.upcoming_count)} · 마감 ${fmt(PSN.closed_count)}</div></div>
          <div class="mini"><div class="m-label">평균 공급 평당가</div><div class="m-val">${fmt(PSN.avg_supply_pyeong)}<small>만원/평</small></div><div class="m-sub">전용 환산 ${fmt(PSN.avg_exclu_converted)}만원/평</div></div>
          <div class="mini"><div class="m-label">평균 안전마진</div><div class="m-val">${fmt1(PSN.avg_safety_margin_pct)}<small>%</small></div><div class="m-sub">(주변 시세 − 분양 전용환산) ÷ 주변 시세</div></div>
          <div class="mini"><div class="m-label">모집세대수 합</div><div class="m-val">${fmt(PSN.sale_households)}<small>세대</small></div><div class="m-sub">분양단지 ${fmt(PSN.count)}곳 · 시·도별 지도 툴팁에도 표시</div></div>
        </div>
      </div>`;
    const briefHtml = (o.briefing_items || []).map((b) => {
      const typ = { unsold_streak: '미분양 연속↑', supply_overhang: '공급과잉', price_up: '가격 급등', price_down: '가격 하락', jeonse_risk: '전세가율', completed_unsold_up: '준공후 미분양' }[b.type] || b.type;
      return `<div class="brief" data-code="${b.lawd_cd}"><div class="b-tag">${esc(typ)}</div><div class="b-title">${esc(b.title)}</div><div class="b-detail">${esc(b.detail)}</div></div>`;
    }).join('');

    $('#view-home').innerHTML = `
      <div class="sec-head">
        <div>
          <h2>전국 지도 홈</h2>
          <p>${H ? esc(H.label) : `17개 시·도 · ${n.coverage.sigungu}개 시·군·구`} — 지표 탭을 누르면 지도·색상·KPI·랭킹이 바로 전환됩니다.</p>
        </div>
        <div class="right">
          <span class="chip chip-soft">지표 탭: <b>${esc(meta.label)}</b></span>
          <span class="muted">기준 ${esc(o.as_of)} (샘플)</span>
        </div>
      </div>
      <div class="row" style="justify-content:space-between;margin-bottom:10px">
        <div class="seg seg-soft" id="metric-tabs">
          ${METRICS.map(([k, v]) => `<button data-metric="${k}" class="${k === state.metric ? 'active' : ''}">${v}</button>`).join('')}
        </div>
        <div class="legend">${meta.bins.map((b) => `<span class="lg"><span class="sw" style="background:${b.color}"></span>${esc(b.label)}</span>`).join('')}<span class="muted">${esc(meta.unit)} · ${esc(meta.desc)}</span></div>
      </div>
      <div class="grid g5" id="kpi-row">${kpiHtml}</div>
      ${hierCard}
      ${presaleCard}
      <div class="home-grid mt">
        <div class="card">
          <div class="card-title"><span class="bar"></span>시·도별 ${esc(meta.label)} 히트맵 <small>${esc(meta.desc)} · 클릭 시 상세 분석으로 이동</small></div>
          <div class="map-wrap" id="map-wrap"><div class="map-tip" id="map-tip"></div></div>
        </div>
        <div style="display:flex;flex-direction:column;gap:14px">
          <div class="card">
            <div class="card-title"><span class="bar"></span>TOP 5 <span class="chip chip-red" style="margin-left:4px">높음</span><small>${esc(meta.label)}</small></div>
            <div class="rank-list">${rankHtml(o.top5, true)}</div>
          </div>
          <div class="card">
            <div class="card-title"><span class="bar"></span>BOTTOM 5 <span class="chip chip-blue" style="margin-left:4px">낮음</span><small>${esc(meta.label)}</small></div>
            <div class="rank-list">${rankHtml(o.bottom5, false)}</div>
          </div>
        </div>
      </div>
      <div class="card mt">
        <div class="card-title"><span class="bar"></span>주간/월간 핵심 변동 요약 <small>미분양 3개월 연속↑ · 공급과잉 · 급등락 지역 · 전세가율 60%↑</small></div>
        <div class="brief-list">${briefHtml || '<div class="muted">표시할 변동 항목이 없습니다.</div>'}</div>
      </div>
      <div class="muted mt small">※ 모든 수치는 시연·테스트용 샘플 데이터 — ${esc(n.coverage.note)} · 전용 평당가 기준 · 해제거래(cdealType) 제외</div>`;

    // metric tabs
    $$('#metric-tabs button').forEach((b) => b.addEventListener('click', () => loadOverview(b.dataset.metric)));
    // rank clicks
    $$('#view-home .rank-item').forEach((el) => el.addEventListener('click', () => openDetailForSido(el.dataset.sido)));
    $$('#view-home .brief').forEach((el) => el.addEventListener('click', () => openDetail(el.dataset.code)));
    // map
    renderMap(prov, meta);
  }

  async function ensureGeo() {
    if (state.mapShapes) return state.mapShapes;
    if (!state.geo) {
      const r = await fetch((window.REP_STATIC ? window.REP_STATIC.base : '') + 'data/korea_provinces.geojson');
      state.geo = await r.json();
    }
    return buildMap(state.geo);
  }

  function buildMap(geojson) {
    const feats = geojson.features;
    let minLon = 1e9, maxLon = -1e9, minLat = 1e9, maxLat = -1e9;
    feats.forEach((f) => {
      const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
      polys.forEach((p) => p.forEach((ring) => ring.forEach(([lon, lat]) => {
        if (lon < minLon) minLon = lon; if (lon > maxLon) maxLon = lon;
        if (lat < minLat) minLat = lat; if (lat > maxLat) maxLat = lat;
      })));
    });
    const W = 560, H = 620, pad = 14;
    const latMean = (minLat + maxLat) / 2 * Math.PI / 180;
    const kx = Math.cos(latMean);
    const spanX = (maxLon - minLon) * kx, spanY = (maxLat - minLat);
    const scale = Math.min((W - pad * 2) / spanX, (H - pad * 2) / spanY);
    const ox = (W - spanX * scale) / 2, oy = (H - spanY * scale) / 2;
    const proj = ([lon, lat]) => [ox + (lon - minLon) * kx * scale, oy + (maxLat - lat) * scale];
    const shapes = feats.map((f) => {
      const name = f.properties.name;
      const norm = MAP_NAME_FIX[name] || name;
      let short = norm.replace('특별시', '').replace('광역시', '').replace('특별자치시', '').replace('특별자치도', '').replace('도', '');
      if (norm === '전남광주통합특별시') short = '전남광주';
      const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
      let d = '';
      polys.forEach((poly) => poly.forEach((ring) => {
        ring.forEach((pt, i) => {
          const [x, y] = proj(pt);
          d += (i === 0 ? 'M' : 'L') + x.toFixed(1) + ' ' + y.toFixed(1);
        });
        d += 'Z';
      }));
      // 라벨 기준점: 가장 큰 외곽링의 무게중심 근사(정점 평균)
      let best = poly0(polys), bx = 0, by = 0;
      best.forEach((pt) => { const [x, y] = proj(pt); bx += x; by += y; });
      bx /= best.length; by /= best.length;
      const off = MAP_LABEL_OFFSET[short] || [0, 0];
      return { name: norm, short: short, d: d, lx: bx + off[0], ly: by + off[1], cx: bx, cy: by };
    });
    state.mapShapes = shapes;
    return shapes;
  }
  function poly0(polys) {
    let best = polys[0][0], area = -1;
    polys.forEach((poly) => {
      const ring = poly[0];
      let a = 0;
      for (let i = 0; i < ring.length - 1; i++) a += ring[i][0] * ring[i + 1][1] - ring[i + 1][0] * ring[i][1];
      if (Math.abs(a) > area) { area = Math.abs(a); best = ring; }
    });
    return best;
  }

  async function renderMap(provinces, meta) {
    let shapes;
    try { shapes = await ensureGeo(); } catch (e) { $('#map-wrap').innerHTML = '<div class="empty">지도 데이터를 불러오지 못했습니다.</div>'; return; }
    const wrap = $('#map-wrap');
    if (!wrap) return;
    const byName = {};
    provinces.forEach((p) => { byName[p.name] = p; });
    const showVal = meta.key === 'temperature';
    let paths = '';
    shapes.forEach((s) => {
      const p = byName[s.name];
      const b = binFor(p ? p.value : null, meta);
      paths += `<path d="${s.d}" fill="${b.color}" data-name="${esc(s.name)}" stroke="#fff"></path>`;
    });
    let labels = '';
    shapes.forEach((s) => {
      const p = byName[s.name];
      if (!p) return;
      const b = binFor(p.value, meta);
      const v = meta.key === 'migration' ? sgn(p.value) : (meta.key === 'price' ? fmt(p.value) : fmt1(p.value));
      labels += `<g pointer-events="none"><text x="${s.lx.toFixed(1)}" y="${s.ly.toFixed(1)}" text-anchor="middle" font-size="11.5" font-weight="800" fill="${b.ink}" style="paint-order:stroke;stroke:#fff;stroke-width:2.6px;stroke-linejoin:round">${esc(s.short)}${showVal ? ' ' + v : ''}</text></g>`;
    });
    wrap.innerHTML = `<div class="map-tip" id="map-tip"></div>
      <svg viewBox="0 0 560 620" role="img" aria-label="대한민국 16개 시·도 히트맵">${paths}${labels}</svg>`;
    const tip = $('#map-tip', wrap);
    $$('path', wrap).forEach((el) => {
      const p = byName[el.dataset.name];
      el.addEventListener('mousemove', (ev) => {
        if (!p) { tip.style.opacity = 0; return; }
        const rect = wrap.getBoundingClientRect();
        tip.innerHTML = `<b>${esc(p.name)}</b><div class="t-row"><span>${esc(meta.label)}</span><span>${meta.key === 'migration' ? sgn(p.value) : fmt1(p.value)} ${esc(meta.unit)}</span></div>
          <div class="t-row"><span>시장온도</span><span>${fmt1(p.temp)} (${p.temp_delta >= 0 ? '+' : ''}${fmt1(p.temp_delta)})</span></div>
          <div class="t-row"><span>매매 전용 평당가</span><span>${fmt(p.median_pyeong)}만원/평</span></div>
          <div class="t-row"><span>전세가율</span><span>${fmt1(p.jeonse_ratio)}%</span></div>
          <div class="t-row"><span>미분양</span><span>${fmt(p.unsold)}호</span></div>
          <div class="t-row"><span>신규 분양(예정·접수)</span><span>${fmt(p.presale_upcoming_total)}곳 · 평균 공급 ${fmt(p.presale_avg_supply_pyeong)}만원/평 · 마진 ${fmt1(p.presale_avg_safety_margin_pct)}%</span></div>
          <div class="t-row"><span>순이동 12M</span><span>${sgn(p.net_move_12m)}명</span></div>
          <div class="t-row"><span>PIR</span><span>${fmt1(p.pir)}배</span></div>
          <div class="t-row"><span>신호등</span><span>안정 ${p.risk.GREEN} · 주의 ${p.risk.AMBER} · 경계 ${p.risk.RED}</span></div>`;
        tip.style.opacity = 1;
        let x = ev.clientX - rect.left + 14, y = ev.clientY - rect.top + 12;
        if (x + 240 > rect.width) x = ev.clientX - rect.left - 250;
        if (y + 170 > rect.height) y = ev.clientY - rect.top - 170;
        tip.style.left = Math.max(4, x) + 'px';
        tip.style.top = Math.max(4, y) + 'px';
      });
      el.addEventListener('mouseleave', () => { tip.style.opacity = 0; });
      el.addEventListener('click', () => { if (p) openDetailForSido(p.sido_cd); });
    });
  }

  function openDetailForSido(sidoCd) {
    const code = REP_SGG[sidoCd] || (state.regions && (state.regions.sigungu.find((g) => g.sido_cd === sidoCd) || {}).lawd_cd);
    if (code) openDetail(code);
  }
  function openDetail(code) {
    state.detailCode = code;
    saveSetting('rep.detail', code);
    showTab('detail');
  }

  // ═════════════════════════════════════════════════════════
  // ② DETAIL
  // ═════════════════════════════════════════════════════════
  async function ensureDetail() {
    if (!state.detail || state.detail.lawd_cd !== state.detailCode || state.detail.months !== state.detailMonths) {
      await loadDetail(state.detailCode, state.detailMonths);
    } else {
      renderDetail();
    }
  }
  async function loadDetail(code, months) {
    try {
      state.detailCode = code; state.detailMonths = months;
      saveSetting('rep.detail', code);
      state.detail = await api(`/api/region/${encodeURIComponent(code)}?months=${months}`);
      renderDetail();
    } catch (e) { toast('상세 로드 실패: ' + e.message, true); }
  }

  function destroyCharts(scope) {
    Object.keys(state.charts).forEach((k) => {
      const cnv = document.getElementById(k);
      if (!cnv || (scope && !scope.contains(cnv))) { try { state.charts[k].destroy(); } catch (e) { /* ignore */ } delete state.charts[k]; }
    });
  }
  function makeChart(id, cfg) {
    const el = document.getElementById(id);
    if (!el) return null;
    if (state.charts[id]) { try { state.charts[id].destroy(); } catch (e) { /* ignore */ } }
    const c = new Chart(el, cfg);
    state.charts[id] = c;
    return c;
  }

  function renderDetail() {
    const d = state.detail; if (!d) return;
    const k = d.kpi, view = $('#view-detail');
    destroyCharts(view);
    const lvl = k.risk_level || 'GREEN';
    const natPir = state.overview ? state.overview.national.pir : null;
    const sidoPir = state.overview ? (state.overview.provinces.find((p) => p.sido_cd === d.sido_cd) || {}).pir : null;
    const pirMax = Math.max(k.pir || 0, sidoPir || 0, natPir || 0, 1);

    const flags = d.flags.map((f) => `<div class="flag ${f.level}"><span class="f-tag">${f.level === 'warn' ? '주의' : '양호'}</span><div><div class="f-title">${esc(f.title)}</div><div class="f-detail">${esc(f.detail)}</div></div></div>`).join('');
    const psm = d.presale_summary || {};
    const plist = d.presale_list || d.presales || [];
    const stCls = (st) => st === '청약접수' ? 'chip-green' : st === '분양예정' ? 'chip-blue' : 'chip-slate';
    const presaleSummaryHtml = `<div class="ps-summary">
      <span class="chip chip-blue">신규 분양단지 ${fmt(psm.count)}곳</span>
      <span class="chip chip-green">청약접수 ${fmt(psm.open_count)}</span>
      <span class="chip chip-blue">분양예정 ${fmt(psm.upcoming_count)}</span>
      <span class="chip chip-slate">마감 ${fmt(psm.closed_count)}</span>
      <span class="chip chip-soft">평균 공급 ${fmt(psm.avg_supply_pyeong)}만원/평 → 전용 환산 ${fmt(psm.avg_exclu_converted)}</span>
      <span class="chip chip-orange">평균 안전마진 ${fmt1(psm.avg_safety_margin_pct)}%</span>
      <span class="chip chip-soft">모집 ${fmt(psm.sale_households)}세대</span>
      <span class="chip chip-orange">[시연·테스트용 샘플 데이터 · 실제 분양공고 아님]</span>
    </div>`;
    const presaleCardsHtml = plist.map((p) => {
      const ov = p.business_overview || {};
      const mg = p.safety_margin_pct;
      const tid = 'ov-' + String(p.pblanc_no || p.id || '').replace(/[^0-9A-Za-z_-]/g, '');
      return `<div class="ps-card" data-pblanc="${esc(p.pblanc_no || '')}">
        <div class="ps-head">
          <div class="ps-title"><b class="ps-name">${esc(p.complex_name)}</b>
            <span class="chip ${stCls(p.project_status)}">${esc(p.project_status || '-')}</span>
            <span class="chip chip-soft">${esc(p.asset_type || '아파트')}</span>
            <span class="chip chip-slate">${esc(p.pblanc_no || '')}</span></div>
          <div class="ps-price">공급 <b>${fmt(p.pyeong_price_supply)}</b> → 전용환산 <b>${fmt(p.pyeong_price_exclu_ref)}</b>만원/평</div>
        </div>
        <div class="ps-grid">
          <div><span>모집세대수</span><b>${fmt(p.sale_households)}세대</b><small>총 ${fmt(p.total_households)}세대 중</small></div>
          <div><span>분양가 (전용률 ${fmt1((p.exclu_ratio || 0) * 100)}%)</span><b>${fmt(p.pyeong_price_supply)}만원/평</b><small>전용 환산 ${fmt(p.pyeong_price_exclu_ref)}만원/평</small></div>
          <div><span>청약 경쟁률</span><b>${p.rank1_rate != null ? fmt2(p.rank1_rate) + ':1' : '-'}</b><small>누적 ${p.cmlt_rate != null ? fmt2(p.cmlt_rate) + ':1' : '-'}</small></div>
          <div><span>당첨 가점 (최저/평균)</span><b>${p.cut_low != null ? p.cut_low : '-'} / ${fmt1(p.cut_avg)}점</b><small>최고 ${p.cut_high != null ? p.cut_high : '-'}점</small></div>
          <div><span>입주예정</span><b>${ymFmt(p.move_in_ym)}</b><small>모집공고 ${esc(p.announce_date || '-')}</small></div>
          <div><span>주변 시세 대비 안전마진</span><b class="${(mg || 0) >= 0 ? 'good' : 'bad'}">${fmt1(mg)}%</b><small>시세 ${fmt(p.nearby_avg_pyeong)} − 분양 ${fmt(p.pyeong_price_exclu_ref)}</small></div>
        </div>
        <div class="ps-actions">
          <button type="button" class="btn btn-outline btn-sm ps-toggle" data-target="${esc(tid)}" aria-expanded="false">사업개요 보기 ▾</button>
          <span class="muted small">청약 ${esc(p.apply_start_dt || '-')} ~ ${esc(p.apply_end_dt || '-')} · 당첨발표 ${esc(p.winner_date || '-')} · 계약 ${esc(p.contract_start_dt || '-')} ~ ${esc(p.contract_end_dt || '-')}</span>
        </div>
        <div class="ps-ov" id="${esc(tid)}" style="display:none">
          <table class="ps-table">
            <tbody>
              <tr><th>대지위치</th><td colspan="3">${esc(ov.location_text || p.location_text || '-')}</td></tr>
              <tr><th>사업주체 (시행사/신탁사)</th><td>${esc(p.developer || '-')}</td><th>시공사</th><td>${esc(p.contractor || '-')}</td></tr>
              <tr><th>건축규모</th><td>${esc(p.floors_text || ov.floors_text || '-')}</td><th>동 수</th><td>${ov.bldg_count != null ? fmt(ov.bldg_count) + '개 동' : (p.bldg_count != null ? fmt(p.bldg_count) + '개 동' : '-')}</td></tr>
              <tr><th>대지면적</th><td>${fmt(p.site_area_m2)}㎡</td><th>연면적</th><td>${fmt(p.gross_area_m2)}㎡</td></tr>
              <tr><th>건폐율</th><td>${fmt1(p.bcr_pct)}%</td><th>용적률</th><td>${fmt1(p.far_pct)}%</td></tr>
              <tr><th>총 세대수 / 분양</th><td>${fmt(ov.total_households)} / ${fmt(ov.sale_households)}세대</td><th>주차대수</th><td>${fmt(p.parking_total)}대 (세대당 ${fmt1(p.parking_per_hh)}대)</td></tr>
              <tr><th>주택형 (전용면적 구성)</th><td colspan="3">${esc(p.unit_mix || ov.unit_mix || '-')}</td></tr>
              <tr><th>분양·청약 일정</th><td colspan="3">모집공고 ${esc(p.announce_date || '-')} · 접수 ${esc(p.apply_start_dt || '-')} ~ ${esc(p.apply_end_dt || '-')} · 당첨발표 ${esc(p.winner_date || '-')} · 계약 ${esc(p.contract_start_dt || '-')} ~ ${esc(p.contract_end_dt || '-')} · 입주예정 ${ymFmt(p.move_in_ym)}</td></tr>
              <tr><th>전매제한</th><td>${esc(p.pre_sale_limit || '-')}</td><th>재당첨제한</th><td>${esc(p.re_win_limit || '-')}</td></tr>
              <tr><th>실거주 의무</th><td>${esc(p.residence_obligation || '-')}</td><th>대표 주택형 분양가</th><td>${p.total_price != null ? fmt(p.total_price) + '만원 (' + (p.total_price / 10000).toFixed(2) + '억 · ' + esc(p.house_ty || '') + ')' : '-'}</td></tr>
            </tbody>
          </table>
          <div class="muted small">※ [시연·테스트용 샘플 데이터 · 실제 분양공고 아님] — 위치·사업주체·시공사·규모·규제·일정은 모두 가상 샘플입니다. ${esc(d.badge || '')}</div>
        </div>
      </div>`;
    }).join('') || '<div class="muted">신규 분양단지 데이터가 없습니다.</div>';
    const hierChips = [
      d.sido_type ? `<span class="chip chip-soft">시·도 유형 · ${esc(d.sido_type)}</span>` : '',
      d.sigungu_type ? `<span class="chip chip-blue">${esc(d.sigungu_type)}</span>` : '',
      d.parent_city_name ? `<span class="chip chip-soft">${esc(d.parent_city_name)} 소속 일반구</span>` : '',
      d.is_rtms_callable === 0 ? `<span class="chip chip-orange">상위 묶음 행 · 하위 일반구 ${d.sigungu_type === '특례시' ? '포함' : '포함'}</span>` : `<span class="chip chip-green">실거래 조회단위</span>`,
    ].join('');
    const macro = Object.entries(d.macro || {}).slice(0, 6).map(([code, m]) => `<span class="chip chip-soft" title="${esc(m.name)}">${esc(m.name.split('(')[0])} <b>${fmt1(m.value)}${esc(m.unit === '%' ? '%' : '')}</b></span>`).join('');

    view.innerHTML = `
      <div class="detail-head">
        <h2>${esc(d.full_name)}</h2>
        <span class="chip chip-blue">lawd_cd ${esc(d.lawd_cd)}</span>
        ${hierChips}
        <span class="chip ${lvl === 'RED' ? 'chip-red' : lvl === 'AMBER' ? 'chip-orange' : 'chip-green'}">시장온도 ${fmt1(k.market_temp)} · ${esc(k.risk_label)}</span>
        <span class="chip chip-soft">${esc(d.sido_name)}</span>
        <span class="chip chip-green">전용 평당가 기준</span>
        <span class="spacer"></span>
        <select class="sel sel-sido" title="시·도"></select>
        <select class="sel sel-sgg" title="시·군·구"></select>
        <input class="inp input-sm" id="d-search" list="sgg-list" placeholder="지역 검색 (예: 포천·수원·영통·부천·군위·분당)" style="width:170px">
        <datalist id="sgg-list">${state.regions ? state.regions.sigungu.map((g) => `<option value="${esc(g.full_name)}">${esc(g.sigungu_type)} · ${g.lawd_cd}</option>`).join('') : ''}</datalist>
      </div>
      <div class="row" style="justify-content:space-between;margin-bottom:12px">
        <div class="row">
          <div class="seg" id="period-tabs">
            <button data-m="3" class="${d.months === 3 ? 'active' : ''}">3M</button>
            <button data-m="6" class="${d.months === 6 ? 'active' : ''}">6M</button>
            <button data-m="12" class="${d.months === 12 ? 'active' : ''}">1Y</button>
            <button data-m="24" class="${d.months === 24 ? 'active' : ''}">2Y</button>
          </div>
          <span class="muted">기준 ${esc(d.as_of)} (샘플) · 기간 탭은 차트 표시 구간</span>
        </div>
        <div class="row">
          <button class="btn btn-ghost btn-sm" id="d-export-pdf" title="인쇄 대화상자에서 PDF로 저장">⬇ PDF 리포트 (3쪽)</button>
          <button class="btn btn-ghost btn-sm" id="d-export-excel" title="5시트 XLSX 내려받기">⬇ Excel (5시트)</button>
          <button class="btn btn-outline btn-sm" id="d-add-compare">＋ 비교함에 추가</button>
        </div>
      </div>

      <div class="grid g6">
        <div class="kpi"><div class="k-label">시장온도</div><div class="k-main"><span class="k-val">${fmt1(k.market_temp)}</span><span class="k-unit">/100</span></div><div class="k-delta ${k.temp_delta >= 0 ? 'up' : 'down'}">${tri(k.temp_delta)} 전월</div><div class="k-sub">${esc(k.risk_label)} · 플래그 ${d.risk.count}건</div></div>
        <div class="kpi"><div class="k-label">매매 전용 평당가 (중위)</div><div class="k-main"><span class="k-val">${fmt(k.median_pyeong_exclu)}</span><span class="k-unit">만원/평</span></div><div class="k-delta ${(k.chg_3m_pct || 0) >= 0 ? 'up' : 'down'}">${k.chg_3m_pct != null ? tri(k.chg_3m_pct) + '% 3M · ' + tri(k.chg_1y_pct) + '% 1Y' : ''}</div><div class="k-sub">평균 ${fmt(k.avg_pyeong_exclu)} · 84㎡ 중위 ${fmt1(k.h84_median_eok)}억</div></div>
        <div class="kpi"><div class="k-label">전세가율</div><div class="k-main"><span class="k-val">${fmt1(k.jeonse_ratio)}</span><span class="k-unit">%</span></div><div class="k-delta ${(k.jeonse_ratio || 0) < (k.province_jeonse_ratio || 0) ? 'bad' : 'plain'}">${k.province_jeonse_ratio != null ? esc(d.sido_short) + ' 평균 ' + fmt1(k.province_jeonse_ratio) + '% 대비 ' + (k.jeonse_ratio - k.province_jeonse_ratio >= 0 ? '+' : '') + fmt1(k.jeonse_ratio - k.province_jeonse_ratio) + '%p' : ''}</div><div class="k-sub">전세 중위 ${fmt(k.jeonse_median_pyeong)}만원/평 · ${fmt(k.jeonse_median_deposit)}만원</div></div>
        <div class="kpi"><div class="k-label">미분양</div><div class="k-main"><span class="k-val">${fmt(k.unsold_general)}</span><span class="k-unit">호</span></div><div class="k-delta ${(k.unsold_mom_pct || 0) <= 0 ? 'good' : 'bad'}">${k.unsold_mom_pct != null ? tri(k.unsold_mom_pct) + '% 전월' : ''}</div><div class="k-sub">준공후 ${fmt(k.unsold_completed)}호 (${fmt1((k.unsold_completed || 0) / Math.max(1, k.unsold_general || 1) * 100)}%)</div></div>
        <div class="kpi"><div class="k-label">순이동 (12M)</div><div class="k-main"><span class="k-val">${sgn(k.net_migration_12m)}</span><span class="k-unit">명</span></div><div class="k-delta plain">${k.unsold_streak_up ? '미분양 ' + k.unsold_streak_up + '개월 연속↑' : ''}</div><div class="k-sub">가구 ${fmt(k.households)} · 인구 ${fmt(k.population)}</div></div>
        <div class="kpi"><div class="k-label">PIR (가구소득 대비)</div><div class="k-main"><span class="k-val">${fmt1(k.pir)}</span><span class="k-unit">배</span></div><div class="k-delta plain">RIR ${fmt1(k.rir)}%</div><div class="k-sub">84㎡ ${fmt1(k.h84_median_eok)}억 ÷ ${fmt(k.household_income_annual)}만원 (${k.income_year || '-'}년)</div></div>
      </div>

      <div class="card mt">
        <div class="card-title"><span class="bar"></span>매매·전세 전용 평당가 추이 + 입주물량 <small>만원/평 · 막대 = 월 입주물량(세대, 연간 배분) · 우측 축</small>
          <span class="spacer"></span>
          <span class="toggle-row" id="main-toggles">
            <label class="toggle-check on"><input type="checkbox" data-ds="0" checked>매매</label>
            <label class="toggle-check on"><input type="checkbox" data-ds="1" checked>전세</label>
            <label class="toggle-check on"><input type="checkbox" data-ds="2" checked>입주물량</label>
          </span>
        </div>
        <div class="chart-box h300"><canvas id="chart-main"></canvas></div>
      </div>

      <div class="grid g3 mt">
        <div class="card">
          <div class="card-title"><span class="bar"></span>인구 · 가구 추이 <small>명 / 호</small></div>
          <div class="chart-box h200"><canvas id="chart-pop"></canvas></div>
        </div>
        <div class="card">
          <div class="card-title"><span class="bar"></span>소득 · 구매력 카드 <small>소득 ${k.income_year || '-'}년 귀속(추정)</small></div>
          <div class="mini-grid">
            <div class="mini"><div class="m-label">가구 평균소득</div><div class="m-val">${fmt(k.household_income_annual)}<small>만원</small></div><div class="m-sub">국세청 TASIS·KOSIS (샘플)</div></div>
            <div class="mini"><div class="m-label">PIR</div><div class="m-val">${fmt1(k.pir)}<small>배</small></div><div class="m-sub">84㎡ ${fmt1(k.h84_median_eok)}억 ÷ ${fmt(k.household_income_annual)}</div></div>
            <div class="mini"><div class="m-label">RIR (임대료 부담)</div><div class="m-val">${fmt1(k.rir)}<small>%</small></div><div class="m-sub">월세 ${fmt(k.rent_median_monthly)}×12 ÷ 소득</div></div>
            <div class="mini"><div class="m-label">분양가 구매력</div><div class="m-val">${fmt1(k.presale_pir)}<small>배</small></div><div class="m-sub">분양 전용환산 ${fmt1(k.h84_presale_eok)}억</div></div>
            <div class="mini"><div class="m-label">신규 분양가(공급)</div><div class="m-val">${fmt(k.presale_supply_pyeong)}<small>만원/평</small></div><div class="m-sub">전용률 ${fmt1((k.exclu_ratio || 0.75) * 100)}% → 전용환산 ${fmt(k.presale_exclu_converted)}</div></div>
            <div class="mini"><div class="m-label">안전마진</div><div class="m-val">${fmt1(k.safety_margin_pct)}<small>%</small></div><div class="m-sub">시세 ${fmt(k.avg_pyeong_exclu)} − 분양 ${fmt(k.presale_exclu_converted)}</div></div>
          </div>
          <div style="margin-top:9px">
            <div class="hbar-row"><span class="hb-label">지역 PIR</span><span class="hbar-track"><i style="width:${Math.min(100, (k.pir || 0) / pirMax * 100)}%;background:#1D4ED8"></i></span><span class="hb-val">${fmt1(k.pir)}배</span></div>
            <div class="hbar-row"><span class="hb-label">${esc(d.sido_short)} 평균</span><span class="hbar-track"><i style="width:${Math.min(100, (sidoPir || 0) / pirMax * 100)}%;background:#60A5FA"></i></span><span class="hb-val">${fmt1(sidoPir)}배</span></div>
            <div class="hbar-row"><span class="hb-label">전국 평균</span><span class="hbar-track"><i style="width:${Math.min(100, (natPir || 0) / pirMax * 100)}%;background:#94A3B8"></i></span><span class="hb-val">${fmt1(natPir)}배</span></div>
          </div>
        </div>
        <div class="card">
          <div class="card-title"><span class="bar"></span>전세가율 · 미분양 리스크 <small>전세 중위 ÷ 매매 중위</small></div>
          <div class="row" style="justify-content:space-between"><b style="font-size:20px">${fmt1(k.jeonse_ratio)}%</b><span class="muted">${esc(d.sido_short)} 평균 ${fmt1(k.province_jeonse_ratio)}%</span></div>
          <div class="gauge"><div class="g-mark" style="left:${Math.min(98, Math.max(0, (k.jeonse_ratio || 0) / 70 * 100))}%"></div>${k.province_jeonse_ratio != null ? `<div class="g-avg" style="left:${Math.min(98, Math.max(0, k.province_jeonse_ratio / 70 * 100))}%"></div>` : ''}</div>
          <div class="gauge-labels"><span>0%</span><span>40%</span><span>55%</span><span>70%</span></div>
          <div class="kv"><span>일반 미분양</span><b>${fmt(k.unsold_general)}호 <span class="muted">(전월 ${sgn(k.unsold_mom_pct, 1)}%)</span></b></div>
          <div class="kv"><span>준공 후 미분양</span><b>${fmt(k.unsold_completed)}호</b></div>
          <div class="kv"><span>해소기간(최근 6개월 소화)</span><b>${fmt1(k.unsold_months_to_clear)}개월</b></div>
          <div class="kv"><span>미분양 연속 증가</span><b>${k.unsold_streak_up || 0}개월</b></div>
          <div class="kv"><span>거래 1개월 표본</span><b>${fmt(k.trade_count_m)}건</b></div>
        </div>
      </div>

      <div class="grid g2 mt">
        <div class="card">
          <div class="card-title"><span class="bar"></span>신규 공급 파이프라인 (2022~2028) <small>입주 세대 vs 적정수요(세대수×0.65%/년) · 27~28E는 추정</small></div>
          <div class="chart-box h230"><canvas id="chart-supply"></canvas></div>
          <div class="muted small mt">${esc(d.supply_note)}</div>
        </div>
        <div class="card">
          <div class="card-title"><span class="bar"></span>리스크 플래그 <small>${esc(k.risk_label)} · 경고 ${d.risk.count}건 · 신호등 = 플래그 개수(0 안정 / 1 주의 / 2+ 경계)</small></div>
          <div class="flag-list">${flags || '<div class="muted">플래그가 없습니다.</div>'}</div>
          <div class="muted small mt">※ 시장온도(0~100 활황도)는 별도 지표이며 신호등과 다릅니다.</div>
        </div>
      </div>

      <div class="card mt" id="presale-section">
        <div class="card-title"><span class="bar"></span>신규 분양단지 <small>사업개요 포함 · 공급 평당가와 전용 환산 병기 · 배지: [시연·테스트용 샘플 데이터 · 실제 분양공고 아님]</small></div>
        ${presaleSummaryHtml}
        <div class="presale-cards">${presaleCardsHtml}</div>
      </div>

      <div class="card mt">
        <div class="card-title"><span class="bar"></span>거시 지표 스냅샷 <small>기준월 ${esc(d.as_of)} · 시연 값</small></div>
        <div class="row">${macro || '<span class="muted">금리 데이터 없음</span>'}</div>
        <div class="kv mt" style="border-top:1px dashed var(--line);padding-top:8px"><span>시장온도 구성 점수 (0~100)</span><span class="muted">가격모멘텀 ${fmt1(d.subscores.s_price_momentum)} · 거래량 ${fmt1(d.subscores.s_trade_volume)} · 전세가율 ${fmt1(d.subscores.s_jeonse_ratio)} · 순이동 ${fmt1(d.subscores.s_net_migration)} · PIR ${fmt1(d.subscores.s_pir_burden)} · 미분양 ${fmt1(d.subscores.s_unsold)} · 공급 ${fmt1(d.subscores.s_supply_pipeline)} · 청약 ${fmt1(d.subscores.s_subscription)}</span></div>
      </div>
      <div class="muted mt small">※ 전용 평당가 = 거래금액 ÷ (전용면적 excluUseAr ÷ 3.305785) · 공급 평당가 전용 환산 = 공급 평당가 ÷ 전용률(75%) · ${esc(d.badge || '')}</div>`;

    // bindings
    bindRegionPickers(view, d.lawd_cd, (code) => loadDetail(code, state.detailMonths));
    bindSearch($('#d-search', view), (code) => loadDetail(code, state.detailMonths));
    $$('#period-tabs button', view).forEach((b) => b.addEventListener('click', () => loadDetail(d.lawd_cd, parseInt(b.dataset.m, 10))));
    $('#d-add-compare', view).addEventListener('click', () => addCompare(d.lawd_cd));
    $('#d-export-pdf', view).addEventListener('click', () => { if (window.REP_EXPORT) window.REP_EXPORT.pdf(d.lawd_cd); });
    $('#d-export-excel', view).addEventListener('click', () => { if (window.REP_EXPORT) window.REP_EXPORT.excel(d.lawd_cd); });
    $$('.ps-toggle', view).forEach((b) => b.addEventListener('click', () => {
      const el = document.getElementById(b.dataset.target);
      if (!el) return;
      const open = el.style.display === 'none' || !el.style.display;
      el.style.display = open ? 'block' : 'none';
      b.textContent = open ? '사업개요 접기 ▴' : '사업개요 보기 ▾';
      b.setAttribute('aria-expanded', open ? 'true' : 'false');
    }));

    drawDetailCharts(d);
  }

  function drawDetailCharts(d) {
    const s = d.series;
    const labels = s.map((x) => x.ym.slice(2).replace('-', '.'));
    const k = d.kpi;
    makeChart('chart-main', {
      data: {
        labels: labels,
        datasets: [
          { type: 'line', label: '매매 전용 평당가', data: s.map((x) => x.trade_pyeong), borderColor: '#1D4ED8', backgroundColor: 'rgba(37,99,235,.08)', fill: true, tension: .35, pointRadius: 0, pointHoverRadius: 4, borderWidth: 2.2, yAxisID: 'y', order: 1 },
          { type: 'line', label: '전세 전용 평당가', data: s.map((x) => x.jeonse_pyeong), borderColor: '#D97706', backgroundColor: 'transparent', tension: .35, pointRadius: 0, pointHoverRadius: 4, borderWidth: 2, yAxisID: 'y', order: 1 },
          { type: 'bar', label: '입주물량(월)', data: s.map((x) => x.move_in), backgroundColor: 'rgba(100,116,139,.28)', hoverBackgroundColor: 'rgba(100,116,139,.45)', borderRadius: 3, yAxisID: 'y1', order: 2, barPercentage: .72 },
        ],
      },
      options: chartOpts({
        y: { position: 'left', title: { display: true, text: '만원/평 (전용)' }, grid: { color: '#EEF2F7' } },
        y1: { position: 'right', title: { display: true, text: '입주(세대)' }, grid: { drawOnChartArea: false }, beginAtZero: true },
      }),
    });
    makeChart('chart-pop', {
      type: 'line',
      data: {
        labels: labels,
        datasets: [
          { label: '인구(명)', data: s.map((x) => x.population), borderColor: '#0E7490', backgroundColor: 'rgba(14,116,144,.08)', tension: .3, pointRadius: 0, borderWidth: 2, fill: true, yAxisID: 'y' },
          { label: '가구(호)', data: s.map((x) => x.households), borderColor: '#7C3AED', tension: .3, pointRadius: 0, borderWidth: 1.8, yAxisID: 'y1', borderDash: [5, 3] },
        ],
      },
      options: chartOpts({
        y: { position: 'left', grid: { color: '#EEF2F7' }, ticks: { callback: (v) => compact(v) } },
        y1: { position: 'right', grid: { drawOnChartArea: false }, ticks: { callback: (v) => compact(v) } },
      }),
    });
    const sa = d.supply_annual;
    const verdictColor = { '과잉': '#DC2626', '주의': '#F59E0B', '적정': '#16A34A', '부족': '#0EA5E9' };
    makeChart('chart-supply', {
      data: {
        labels: sa.map((a) => a.year + (a.is_plan ? 'E' : '')),
        datasets: [
          { type: 'bar', label: '입주(세대)', data: sa.map((a) => a.move_in), backgroundColor: sa.map((a) => verdictColor[a.verdict] || '#94A3B8'), borderRadius: 4, barPercentage: .62 },
          { type: 'line', label: '적정수요(추정)', data: sa.map((a) => a.demand), borderColor: '#B45309', borderDash: [5, 3], pointRadius: 0, borderWidth: 1.6, tension: .2 },
        ],
      },
      options: chartOpts({ y: { beginAtZero: true, grid: { color: '#EEF2F7' }, ticks: { callback: (v) => compact(v) } }, x: { grid: { display: false } } }),
    });
    // toggle datasets
    $$('#main-toggles input').forEach((cb) => {
      cb.addEventListener('change', () => {
        const idx = parseInt(cb.dataset.ds, 10);
        const ch = state.charts['chart-main'];
        if (ch) { ch.setDatasetVisibility(idx, cb.checked); ch.update(); }
        cb.closest('.toggle-check').classList.toggle('on', cb.checked);
      });
    });
  }

  function compact(v) {
    if (Math.abs(v) >= 1e8) return (v / 1e8).toFixed(1) + '억';
    if (Math.abs(v) >= 1e4) return (v / 1e4).toFixed(Math.abs(v) >= 1e6 ? 0 : 1) + '만';
    return nf0.format(v);
  }
  function chartOpts(scales) {
    return {
      responsive: true, maintainAspectRatio: false, animation: { duration: 250 },
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: { position: 'top', align: 'end', labels: { boxWidth: 14, boxHeight: 8, font: { size: 11, weight: '600' }, usePointStyle: false } },
        tooltip: { backgroundColor: '#0B1B36', padding: 10, titleFont: { size: 11 }, bodyFont: { size: 11 }, callbacks: {} },
      },
      scales: Object.assign({ x: { grid: { display: false }, ticks: { maxTicksLimit: 12, font: { size: 10 } } } }, scales),
    };
  }

  // ═════════════════════════════════════════════════════════
  // ③ LEADING
  // ═════════════════════════════════════════════════════════
  async function ensureLeading() {
    if (!state.leading || state.leading.lawd_cd !== state.leadingCode) await loadLeading(state.leadingCode);
    else renderLeading();
  }
  async function loadLeading(code) {
    try {
      state.leadingCode = code;
      saveSetting('rep.leading', code);
      state.leading = await api(`/api/region/${encodeURIComponent(code)}/leading`);
      renderLeading();
    } catch (e) { toast('리딩단지 로드 실패: ' + e.message, true); }
  }

  function renderLeading() {
    const L = state.leading; if (!L) return;
    const view = $('#view-leading');
    destroyCharts(view);
    const pc = L.presale_compare || {};
    const top1 = L.leading[0];
    const cards = L.leading.map((c, i) => `
      <div class="lead-card r${c.rank}">
        <div class="rank">${c.rank}</div>
        <div class="lc-body">
          <div class="lc-name">${esc(c.complex_name)}</div>
          <div class="lc-sub">전용 ${fmt1(c.rep_exclu_area)}㎡ · ${c.build_year || '-'}년 준공 · ${fmt(c.households)}세대 · ${esc(c.umd_name)}</div>
        </div>
        <div class="lc-price">${fmt(c.median_pyeong_exclu)} <small>만원/평 · 84㎡ 약 ${fmt1(c.h84_eok)}억</small></div>
        <div class="lc-meta">
          <span class="chip chip-soft">전용 평당가(중위)</span>
          <span class="chip chip-slate">거래 ${c.trade_count_12m}건</span>
          <span class="chip ${(c.chg_12m_pct || 0) >= 0 ? 'chip-red' : 'chip-blue'}">12M ${c.chg_12m_pct != null ? tri(c.chg_12m_pct) + '%' : '-'}</span>
          <span class="chip chip-blue">지역 중위 대비 ${sgn(c.gap_to_region_pct, 1)}%</span>
        </div>
        <div class="lc-foot">
          <span class="muted small">최근 거래 ${esc(c.latest_trade_date || '-')} · ${fmt(c.latest_deal_amount)}만원 (${fmt(c.latest_pyeong_exclu)}만원/평)</span>
          <button class="pin-btn ${c.pinned ? 'on' : ''}" data-pin="${esc(c.complex_name)}" data-rank="${c.rank}">${c.pinned ? '📌 고정됨' : '📌 고정'}</button>
        </div>
      </div>`).join('');

    const bars = [
      { label: `리딩 TOP1 (${top1 ? top1.complex_name : '-'})`, value: pc.leading_top1_pyeong, color: '#1D4ED8' },
      { label: '지역 중위 (실거래)', value: pc.region_median_pyeong, color: '#64748B' },
      { label: '신규 분양 (공급 평당가)', value: pc.presale_supply_pyeong, color: '#F59E0B' },
      { label: `신규 분양 (전용 환산 ${fmt1((pc.exclu_ratio || .75) * 100)}%)`, value: pc.presale_exclu_converted, color: '#FBBF24' },
    ];
    const bmax = Math.max.apply(null, bars.map((b) => b.value || 0).concat([1]));
    const barsHtml = bars.map((b) => `<div class="hbar-row"><span class="hb-label" title="${esc(b.label)}">${esc(b.label)}</span><span class="hbar-track"><i style="width:${Math.min(100, (b.value || 0) / bmax * 100)}%;background:${b.color}"></i></span><span class="hb-val">${fmt(b.value)}만원/평</span></div>`).join('');

    view.innerHTML = `
      <div class="sec-head">
        <div>
          <h2>리딩(대장) 아파트 TOP 3 & 추이</h2>
          <p>${esc(L.full_name)} · 전용 84㎡ 밴드 · 최근 12개월 · 거래 5건 이상 · Pin 고정(이 기기 저장) · 추이 vs 지역 평균</p>
        </div>
        <div class="right">
          <select class="sel sel-sido"></select>
          <select class="sel sel-sgg"></select>
          <span class="chip chip-soft">기준 ${esc(L.as_of)} (샘플)</span>
        </div>
      </div>
      <div class="lead-cards">${cards || '<div class="empty">리딩 단지 데이터가 없습니다.</div>'}</div>
      <div class="grid g2 mt">
        <div class="card">
          <div class="card-title"><span class="bar"></span>최근 24개월 전용 평당가 추이 <small>단지 vs 지역 평균(중위) · 만원/평</small></div>
          <div class="chart-box h300"><canvas id="chart-lead"></canvas></div>
        </div>
        <div style="display:flex;flex-direction:column;gap:14px">
          <div class="card">
            <div class="card-title"><span class="bar"></span>신규 분양가 비교 <small>전용 평당가 기준 · 만원/평</small>
              <span class="chip chip-orange" style="margin-left:6px">전용률 ${fmt1((pc.exclu_ratio || .75) * 100)}% 환산 병기</span></div>
            ${barsHtml}
            <div class="muted small mt">공급 평당가 ${fmt(pc.presale_supply_pyeong)} ÷ 전용률 ${(pc.exclu_ratio || .75).toFixed(2)} = <b>전용 환산 ${fmt(pc.presale_exclu_converted)}만원/평</b> · ${esc(pc.note || '')}</div>
          </div>
          <div class="card">
            <div class="card-title"><span class="bar"></span>선정 기준 · 주의사항 <small>자동 선정 + 수동 Pin</small></div>
            <ol class="muted" style="margin:0;padding-left:18px;font-size:12.5px;line-height:1.75">
              <li>표본: 최근 12개월 거래 <b>5건 이상</b> · 해제거래(cdealType) 제외</li>
              <li>필터: 소규모(세대 300 미만) · 초고가 왜곡 거래 제외</li>
              <li>대표 평형: 전용 <b>84㎡ 밴드(60~86㎡)</b> — 중위 전용면적 ${top1 ? fmt1(top1.rep_exclu_area) : '-'}㎡</li>
              <li><b>Pin</b> 고정 단지는 최우선 · 나머지는 중위 전용 평당가 순</li>
              <li>전용 평당가 = 실거래가(만원) ÷ (excluUseAr ÷ 3.305785)</li>
            </ol>
            <div class="muted small mt">※ 단지명·수치는 시연용 가상 데이터입니다. · ${esc(L.badge || '')}</div>
          </div>
        </div>
      </div>`;

    bindRegionPickers(view, L.lawd_cd, (code) => loadLeading(code));
    $$('.pin-btn', view).forEach((b) => b.addEventListener('click', () => togglePin(b.dataset.pin, b.dataset.rank)));
    // chart
    const labels = (L.region_avg_series || []).map((x) => x.ym.slice(2).replace('-', '.'));
    const colors = ['#1D4ED8', '#0E7490', '#7C3AED'];
    const ds = L.leading.map((c, i) => ({ label: c.complex_name, data: c.series.map((x) => x.pyeong), borderColor: colors[i % 3], backgroundColor: 'transparent', tension: .3, pointRadius: 0, borderWidth: 2.2 }));
    ds.push({ label: '지역 평균(중위)', data: L.region_avg_series.map((x) => x.pyeong), borderColor: '#94A3B8', borderDash: [5, 4], pointRadius: 0, borderWidth: 1.5, tension: .2 });
    makeChart('chart-lead', {
      type: 'line',
      data: { labels: labels, datasets: ds },
      options: chartOpts({ y: { grid: { color: '#EEF2F7' }, ticks: { callback: (v) => nf0.format(v) } }, x: { ticks: { maxTicksLimit: 8, font: { size: 10 } } } }),
    });
  }

  async function togglePin(complexName, rank) {
    const L = state.leading;
    const item = (L.leading || []).find((c) => c.complex_name === complexName);
    try {
      if (item && item.pinned) {
        let pinId = item.pin_id;
        if (!pinId) {
          const pins = await api('/api/pins?pin_type=leading_complex');
          const hit = (pins.pins || []).find((p) => p.lawd_cd === L.lawd_cd && p.complex_name === complexName);
          pinId = hit ? hit.id : null;
        }
        if (pinId) await api('/api/pins/' + pinId, { method: 'DELETE' });
        toast('Pin 해제: ' + complexName);
      } else {
        await api('/api/pins', { method: 'POST', body: JSON.stringify({ pin_type: 'leading_complex', lawd_cd: L.lawd_cd, complex_name: complexName, label: '대장 고정' }) });
        toast('Pin 고정(이 기기에 저장): ' + complexName);
      }
      await loadLeading(L.lawd_cd);
    } catch (e) { toast('Pin 처리 실패: ' + e.message, true); }
  }

  // ═════════════════════════════════════════════════════════
  // ④ COMPARE + ASKING
  // ═════════════════════════════════════════════════════════
  async function ensureCompare() {
    if (!state.compare) await loadCompare();
    else renderCompare();
  }
  async function loadCompare() {
    if (!state.compareCodes.length) state.compareCodes = ['11440', '41117', '26350'];
    try {
      state.compare = await api('/api/compare?codes=' + state.compareCodes.map(encodeURIComponent).join(','));
      saveSetting('rep.compare', state.compareCodes);
      renderCompare();
    } catch (e) { toast('비교함 로드 실패: ' + e.message, true); }
  }
  function addCompare(code) {
    if (state.compareCodes.includes(code)) { toast('이미 비교함에 있습니다.'); showTab('compare'); return; }
    if (state.compareCodes.length >= 5) { toast('비교는 최대 5곳까지 가능합니다.', true); return; }
    state.compareCodes.push(code);
    state.compare = null;
    showTab('compare');
  }

  function renderCompare() {
    const C = state.compare; if (!C) return;
    const view = $('#view-compare');
    const items = C.items;
    const chips = items.map((it) => `<span class="cmp-chip">${esc(it.sido_short)} ${esc(it.sigungu_name)} <button data-remove="${it.lawd_cd}" title="제거">✕</button></span>`).join('');
    const rows = [
      { label: '종합 신호등', sub: '리스크 플래그 0/1/2+', render: (it) => `${signalHtml(it.risk_level, it.risk_label, it.risk_count)}` },
      { label: '시장온도', sub: '0~100 · 활황 정도', render: (it) => `<b>${fmt1(it.market_temp)}</b> <span class="muted">${it.temp_delta >= 0 ? '▲' : '▼'} ${fmt1(Math.abs(it.temp_delta || 0))}</span>` },
      { label: '매매 전용 평당가', sub: '중위 · 84㎡ 환산 · 평균', render: (it) => `<b>${fmt(it.median_pyeong_exclu)}</b>만원/평 <div class="muted small">84㎡ ${fmt1(it.h84_median_eok)}억 · 평균 ${fmt(it.avg_pyeong_exclu)}</div>` },
      { label: '전세가율', sub: '전세 중위 ÷ 매매 중위', render: (it) => `<b>${fmt1(it.jeonse_ratio)}%</b> <div class="muted small">전세 중위 ${fmt(it.jeonse_median_deposit)}만원</div>` },
      { label: '신규 분양단지', sub: '분양단지 수 · 상태(기준 2027-01-01) · 평균 공급 평당가 · 평균 안전마진', render: (it) => `<b>${fmt(it.presale_count)}곳</b> <span class="muted">(청약접수 ${fmt(it.presale_open_count)} · 분양예정 ${fmt(it.presale_upcoming_count)} · 마감 ${fmt(it.presale_closed_count)})</span> <div class="muted small">평균 공급 ${fmt(it.presale_avg_supply_pyeong)}만원/평 · 평균 안전마진 ${fmt1(it.presale_avg_safety_margin_pct)}%</div>` },
      { label: '신규 분양가', sub: '공급 평당가 → 전용 환산', render: (it) => `공급 <b>${fmt(it.presale_supply_pyeong)}</b> <div class="muted small">→ 전용 환산 ${fmt(it.presale_exclu_converted)} (전용률 ${fmt1((it.exclu_ratio || .75) * 100)}%)</div>` },
      { label: '안전마진', sub: '(전용 시세 − 분양 전용환산) ÷ 시세', render: (it) => `<b>${fmt1(it.safety_margin_pct)}%</b> <div class="muted small">시세 ${fmt(it.avg_pyeong_exclu)} − 분양 ${fmt(it.presale_exclu_converted)}</div>` },
      { label: '미분양 (준공후)', sub: '일반 미분양 · 전월비', render: (it) => `<b>${fmt(it.unsold_general)}</b>호 <span class="muted">(준공후 ${fmt(it.unsold_completed)})</span> <div class="muted small">전월 ${sgn(it.unsold_mom_pct, 1)}%</div>` },
      { label: '순이동 (12개월)', sub: '전입 − 전출 합계', render: (it) => `<b>${sgn(it.net_migration_12m)}</b>명 <div class="muted small">인구 ${fmt(it.population)} · 가구 ${fmt(it.households)}</div>` },
      { label: 'PIR', sub: '84㎡ 환산가 ÷ 가구소득', render: (it) => `<b>${fmt1(it.pir)}</b>배 <div class="muted small">가구소득 ${fmt(it.household_income_annual)}만원 · RIR ${fmt1(it.rir)}%</div>` },
      { label: '2027 입주 / 적정수요', sub: '입주예정(추정) · 공급경보', render: (it) => `<b>${it.supply_ratio_3y ? (it.supply_ratio_3y * 100).toFixed(0) + '%' : '-'}</b> <span class="muted">(${it.supply_alert || '-'})</span> <div class="muted small">${fmt(it.move_in_next_year)} / ${fmt(it.demand_year)}세대</div>` },
    ];
    const tableRows = rows.map((r) => `<tr><td title="${esc(r.sub)}">${esc(r.label)}</td>${items.map((it) => `<td class="${it.lawd_cd === state.detailCode ? 'cur' : ''}">${r.render(it)}</td>`).join('')}</tr>`).join('');
    const askSelSido = items[0] ? items[0].lawd_cd.slice(0, 2) : '11';

    view.innerHTML = `
      <div class="sec-head">
        <div>
          <h2>관심 사업장 비교함 & 호가 괴리율 보조</h2>
          <p>2~5개 지역 비교 매트릭스 · 관심 사업장은 Pin으로 저장 · 호가 괴리율은 관심 단지 <b>1곳씩 수동 입력</b>하는 보조 패널(자동 수집 없음)</p>
        </div>
        <div class="right">
          <select class="sel sel-sido" id="c-add-sido" title="시·도"></select>
          <select class="sel sel-sgg" id="c-add-sgg" title="시·군·구"></select>
          <button class="btn btn-outline btn-sm" id="c-add-btn">＋ 지역 추가</button>
          <button class="btn btn-ghost btn-sm" id="c-save-pins">📌 관심 사업장 저장</button>
        </div>
      </div>
      <div class="row" style="margin-bottom:12px">
        <span class="chip chip-soft">관심 사업장 ${items.length}곳</span>
        <div class="cmp-chips">${chips}</div>
        <span class="spacer"></span>
        <span class="muted">기준 ${esc(C.as_of)} (샘플) · 신호등 = 리스크 플래그 개수(0 안정 / 1 주의 / 2+ 경계)</span>
      </div>
      <div class="card">
        <div class="table-wrap">
          <table class="tbl">
            <thead><tr><th>지표</th>${items.map((it) => `<th><b>${esc(it.sido_short)} ${esc(it.sigungu_name)}</b><div class="muted small" style="font-weight:600">lawd_cd ${it.lawd_cd}</div></th>`).join('')}</tr></thead>
            <tbody>${tableRows}</tbody>
          </table>
        </div>
        <div class="muted small mt">※ 전용 평당가 기준 · 공급 평당가는 전용률 75% 환산 참고치 병기 · 소득은 2025년 귀속(추정) · 모든 수치는 시연·테스트용 샘플입니다.</div>
      </div>

      <div class="card mt">
        <div class="card-title"><span class="bar"></span>호가 괴리율 보조 패널 <span class="chip chip-orange" style="margin-left:4px">BETA · 수동 입력</span><small>네이버 부동산 자동 수집 불가 → 관심 단지 1곳의 호가 텍스트를 붙여넣어 실거래 중위 전용 평당가 대비 괴리율 계산·이 기기 저장</small></div>
        <div class="ask-layout">
          <div class="ask-form">
            <div class="two">
              <label class="fld">지역 (시·도 / 시·군·구)
                <span class="row" style="gap:6px;flex-wrap:nowrap">
                  <select class="sel sel-sido" id="ask-sido" style="flex:1;min-width:90px"></select>
                  <select class="sel sel-sgg" id="ask-sgg" style="flex:1.4;min-width:110px"></select>
                </span>
              </label>
              <label class="fld">단지명 (관심 단지 1곳)
                <input class="inp" id="ask-complex" list="ask-complex-list" placeholder="예: 마포 리버크레스트 1단지">
                <datalist id="ask-complex-list"></datalist>
              </label>
            </div>
            <div class="two">
              <label class="fld">전용면적 (㎡)
                <input class="inp" id="ask-area" type="number" step="0.01" value="84.95" placeholder="예: 84.95">
              </label>
              <label class="fld">입력 방식 / 출처
                <select class="sel" id="ask-channel">
                  <option value="manual_text">직접 붙여넣기 (manual_text)</option>
                  <option value="ego_lite">ego(lite) 조회 텍스트 (ego_lite)</option>
                  <option value="manual_link">매물 링크 (manual_link)</option>
                </select>
              </label>
            </div>
            <label class="fld">호가 텍스트 붙여넣기 (여러 금액이면 최저·평균·최고로 자동 계산)
              <textarea class="inp" id="ask-text" placeholder="예) 매매 15억 2,000 (최저) / 15억 6,000 (평균) — 2건"></textarea>
            </label>
            <div class="two">
              <label class="fld">또는 호가 숫자 직접 입력 (만원)
                <input class="inp" id="ask-price" type="number" step="100" placeholder="예: 152000">
              </label>
              <label class="fld">비교 기간
                <select class="sel" id="ask-window">
                  <option value="6">최근 6개월</option>
                  <option value="3">최근 3개월</option>
                  <option value="12">최근 12개월</option>
                </select>
              </label>
            </div>
            <div class="row">
              <button class="btn btn-orange" id="ask-calc">괴리율 계산 →</button>
              <span class="muted small">계산 결과는 이 브라우저(localStorage)에 스냅샷으로 저장됩니다 · 조회 시각/출처 기록</span>
            </div>
          </div>
          <div class="ask-result" id="ask-result">
            <div class="empty">호가를 입력하고 <b>괴리율 계산</b>을 누르면 실거래 중위값 대비 괴리율이 표시됩니다.</div>
          </div>
        </div>
        <div class="muted small mt">※ 네이버 부동산 자동 수집 코드 없음 — 사람이 조회한 1개 단지의 텍스트/숫자만 수동 입력하는 보조 지표입니다. |괴리율| ≤3% 정상 · ≤8% 주의 · &gt;8% 괴리 큼</div>
      </div>`;

    // region add picker
    const addSido = $('#c-add-sido', view), addSgg = $('#c-add-sgg', view);
    const curReg = state.regions.sigungu.find((g) => g.lawd_cd === state.detailCode) || state.regions.sigungu[0];
    addSido.innerHTML = sidoOptions(curReg.sido_cd);
    addSgg.innerHTML = sggOptions(curReg.sido_cd, null);
    addSido.onchange = () => { addSgg.innerHTML = sggOptions(addSido.value, null); };
    $('#c-add-btn', view).addEventListener('click', () => { if (addSgg.value) addCompare(addSgg.value); });
    $('#c-save-pins', view).addEventListener('click', async () => {
      try {
        for (const it of items) {
          await api('/api/pins', { method: 'POST', body: JSON.stringify({ pin_type: 'watch_region', lawd_cd: it.lawd_cd, label: it.full_name, memo: '관심 사업장 비교함 저장' }) });
        }
        toast(`관심 사업장 ${items.length}곳을 이 기기에 저장했습니다.`);
      } catch (e) { toast('저장 실패: ' + e.message, true); }
    });
    $$('[data-remove]', view).forEach((b) => b.addEventListener('click', () => {
      if (state.compareCodes.length <= 1) { toast('최소 1곳은 남아 있어야 합니다.', true); return; }
      state.compareCodes = state.compareCodes.filter((c) => c !== b.dataset.remove);
      state.compare = null; loadCompare();
    }));

    // asking form
    const askSido = $('#ask-sido', view), askSgg = $('#ask-sgg', view);
    const askCode = state.compareCodes[0];
    const askReg = state.regions.sigungu.find((g) => g.lawd_cd === askCode) || state.regions.sigungu[0];
    askSido.innerHTML = sidoOptions(askReg.sido_cd);
    askSgg.innerHTML = sggOptions(askReg.sido_cd, askReg.lawd_cd);
    askSido.onchange = () => { askSgg.innerHTML = sggOptions(askSido.value, null); onAskRegion(); };
    askSgg.onchange = onAskRegion;
    $('#ask-complex', view).addEventListener('change', loadAskHistory);
    function onAskRegion() { loadAskComplexes(askSgg.value); loadAskHistory(); }
    loadAskComplexes(askReg.lawd_cd);
    loadAskHistory();
    if (state.askResult) renderAskResult(state.askResult);
    $('#ask-calc', view).addEventListener('click', doAskingCalc);
    bindSearch(null, null);
  }

  async function loadAskComplexes(code) {
    try {
      const L = await api(`/api/region/${encodeURIComponent(code)}/leading`);
      const dl = $('#ask-complex-list');
      if (dl) dl.innerHTML = (L.complexes || []).map((n) => `<option value="${esc(n)}"></option>`).join('');
      const inp = $('#ask-complex');
      if (inp && !inp.value && L.leading && L.leading[0]) inp.placeholder = '예: ' + L.leading[0].complex_name;
    } catch (e) { /* ignore */ }
  }
  async function loadAskHistory() {
    const code = ($('#ask-sgg') || {}).value;
    const complex = (($('#ask-complex') || {}).value || '').trim() || null;
    if (!code) return;
    try {
      const h = await api(`/api/asking/history?lawd_cd=${encodeURIComponent(code)}${complex ? '&complex_name=' + encodeURIComponent(complex) : ''}&limit=6`);
      const box = $('#ask-hist');
      if (box) box.innerHTML = (h.history || []).map(histRow).join('') || '<div class="muted small">저장된 스냅샷이 없습니다.</div>';
    } catch (e) { /* ignore */ }
  }
  function histRow(x) {
    const g = x.gap_pct;
    const cls = Math.abs(g) <= 3 ? 'ok' : Math.abs(g) <= 8 ? 'warn' : 'hot';
    return `<div class="hist-item"><span><b>${esc(String(x.captured_at || '').slice(0, 10))}</b> · ${esc(x.complex_name || '-')} <span class="muted">${esc(x.area_desc || '')} · 호가 ${eok(x.asking_price)}</span></span><span>실거래 ${fmt(x.trade_median_pyeong_exclu)} → <b>${sgn(g, 1)}%</b> <span class="verdict ${cls}">${cls === 'ok' ? '정상' : cls === 'warn' ? '주의' : '괴리 큼'}</span></span></div>`;
  }

  async function doAskingCalc() {
    const code = $('#ask-sgg').value;
    const complex = $('#ask-complex').value.trim();
    const area = parseFloat($('#ask-area').value) || null;
    const text = $('#ask-text').value.trim();
    const price = $('#ask-price').value.trim();
    const channel = $('#ask-channel').value;
    const win = parseInt($('#ask-window').value, 10) || 6;
    if (!text && !price) { toast('호가 텍스트를 붙여넣거나 숫자를 입력하세요.', true); return; }
    const body = { lawd_cd: code, complex_name: complex || null, area_m2: area, asking_text: text || null, asking_price: price ? parseFloat(price) : null, source_channel: channel, window_m: win, save: true };
    try {
      const res = await api('/api/asking/calc', { method: 'POST', body: JSON.stringify(body) });
      if (res.error === 'no_trade') { toast(res.message || '비교할 실거래가 없습니다.', true); return; }
      state.askResult = res;
      renderAskResult(res);
      loadAskHistory();
      toast('괴리율 계산 완료' + (res.saved ? ' · 스냅샷 저장' : ''));
    } catch (e) { toast('계산 실패: ' + e.message, true); }
  }

  function renderAskResult(res) {
    const box = $('#ask-result');
    if (!box) return;
    const g = res.gap, t = res.trade, p = res.parsed, a = res.asking;
    const cls = Math.abs(g.avg_pct) <= 3 ? 'ok' : Math.abs(g.avg_pct) <= 8 ? 'warn' : 'hot';
    const pos = Math.min(98, Math.max(0, g.avg_pct / 15 * 100));
    box.innerHTML = `
      <div class="row" style="justify-content:space-between">
        <b>${esc(res.complex_name || '(단지명 미입력)')} · 전용 ${fmt1(res.area_m2)}㎡</b>
        <span class="verdict ${cls}">${esc(g.verdict)} · 평균 ${sgn(g.avg_pct, 1)}%</span>
      </div>
      <div class="gauge"><div class="g-mark" style="left:${pos}%"></div></div>
      <div class="gauge-labels"><span>0%</span><span>3%</span><span>8%</span><span>15%</span></div>
      <div class="ask-cards">
        <div class="mini"><div class="m-label">실거래 중위 (${esc(t.window_from)}~${esc(t.window_to)})</div><div class="m-val">${fmt1(t.median_pyeong_exclu)}<small>만원/평</small></div><div class="m-sub">${fmt1(t.median_deal_eok)}억 · ${t.count}건 · ${t.scope === 'complex' ? '단지 매칭' : '지역 84㎡ 밴드'}</div></div>
        <div class="mini"><div class="m-label">호가 (평균 ${p.count}건)</div><div class="m-val">${fmt1(a.avg_pyeong_exclu)}<small>만원/평</small></div><div class="m-sub">${fmt1(p.avg_eok)}억 (최저 ${fmt1(p.low_eok)} / 최고 ${fmt1(p.high_eok)}억)</div></div>
        <div class="mini"><div class="m-label">괴리율 (평균 대비)</div><div class="m-val">${sgn(g.avg_pct, 1)}<small>%</small></div><div class="m-sub">최저가 ${sgn(g.low_pct, 1)}% · 최고가 ${sgn(g.high_pct, 1)}%</div></div>
      </div>
      <div class="muted small" style="margin-top:7px">파싱: ${p.items.map((x) => `${esc(x.token)} → ${fmt(x.manwon)}만원`).join(' · ')}${t.note ? ' · ' + esc(t.note) : ''}${res.saved ? ' · 스냅샷 #' + res.id + ' 저장됨' : ''}</div>
      <div style="margin-top:9px"><div class="m-label" style="font-size:11px;font-weight:700;color:var(--slate)">최근 호가 스냅샷 이력</div><div id="ask-hist">${(res.history || []).map(histRow).join('') || '<div class="muted small">이력 없음</div>'}</div></div>`;
  }

  // ═════════════════════════════════════════════════════════
  // INIT
  // ═════════════════════════════════════════════════════════
  async function init() {
    Chart.defaults.font.family = "'Pretendard','Noto Sans KR','Apple SD Gothic Neo','Malgun Gothic',sans-serif";
    Chart.defaults.font.size = 11;
    Chart.defaults.color = '#64748B';
    $$('.tab').forEach((b) => b.addEventListener('click', () => showTab(b.dataset.tab)));
    try {
      const [health, regions] = await Promise.all([api('/api/health'), api('/api/regions')]);
      state.health = health; state.regions = regions;
      state.hierarchy = regions.hierarchy || null;
      $('#foot-health').textContent = `정적 JSON 번들${health.static_bundle ? '' : ''} · 총 ${fmt(health.total_rows)}행 · 모드 ${health.mode === 'demo_sample' ? '시연 샘플(DEMO)' : '실데이터'} · 저장: 이 브라우저(localStorage)`;
      $('#top-asof').textContent = `기준 ${health.as_of || '-'} (샘플)`;
      $('#top-mode').textContent = health.mode === 'demo_sample' ? 'DEMO · 샘플 모드' : 'LIVE';
      if (health.mode !== 'demo_sample') {
        $('#top-badge').style.display = 'none';
      }
    } catch (e) {
      toast('서버 연결 실패: ' + e.message, true);
    }
    await loadOverview(state.metric);
    // preload detail/leading code validity
    if (state.regions && !state.regions.sigungu.some((g) => g.lawd_cd === state.detailCode)) state.detailCode = '11440';
    if (state.regions && !state.regions.sigungu.some((g) => g.lawd_cd === state.leadingCode)) state.leadingCode = '11440';
    if (state.regions) state.compareCodes = state.compareCodes.filter((c) => state.regions.sigungu.some((g) => g.lawd_cd === c));
    if (!state.compareCodes.length) state.compareCodes = ['11440', '41117', '26350'];
  }

  document.addEventListener('DOMContentLoaded', init);
})();
