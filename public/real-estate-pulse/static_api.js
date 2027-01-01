/* Real Estate Pulse KR — 정적 웹 배포 어댑터 (Vercel `/real-estate-pulse/`)
 *
 * 로컬 FastAPI 백엔드 없이 동일한 화면이 동작하도록, 프론트엔드의 `/api/...` 호출을
 * `data/static/*.json`(SQLite 백엔드가 계산한 응답을 그대로 추출한 번들) 조회로 바꾼다.
 * 서버 DB가 쓰던 상태(Pin 고정 · 관심 사업장 · 호가 괴리율 스냅샷)는 이 브라우저의
 * localStorage 에 저장한다.
 *
 * ⚠ 모든 수치는 [시연·테스트용 샘플 데이터 · 실제 시세 아님] (mode: demo_sample)
 */
(function () {
  'use strict';

  var BASE = (function () {
    var p = location.pathname, i = p.indexOf('/real-estate-pulse');
    if (i >= 0) return p.slice(0, i) + '/real-estate-pulse/';
    return new URL('./', location.href).pathname;
  })();
  var DATA = BASE + 'data/static/';

  var LS_PINS = 'rep.static.v1.pins';
  var LS_ASK = 'rep.static.v1.asking';
  var LS_SEEDED = 'rep.static.v1.seeded';
  var BADGE = '[시연·테스트용 샘플 데이터 · 실제 시세 아님]';
  var M2_PER_PYEONG = 3.305785;
  var OVERVIEW_METRICS = ['temperature', 'price', 'jeonse', 'unsold', 'migration'];
  var PIN_TYPES = ['leading_complex', 'watch_region', 'watch_complex', 'compare_group'];

  var origFetch = window.fetch.bind(window);
  var memStore = {};
  var jsonCache = {};
  var regionsP = null;
  var seedP = null;

  // ── 공통 유틸 ────────────────────────────────────────────
  function httpError(status, code, message) {
    var e = new Error(message);
    e.httpStatus = status; e.code = code;
    return e;
  }
  function jsonResponse(status, body) {
    var text = JSON.stringify(body);
    if (typeof Response === 'function') {
      return new Response(text, { status: status, headers: { 'Content-Type': 'application/json; charset=utf-8' } });
    }
    return {
      ok: status >= 200 && status < 300, status: status,
      json: function () { return Promise.resolve(JSON.parse(text)); },
      text: function () { return Promise.resolve(text); },
    };
  }
  function loadJson(rel) {
    if (!jsonCache[rel]) {
      var p = origFetch(DATA + rel, { cache: 'no-cache' }).then(function (r) {
        if (!r.ok) throw httpError(r.status === 404 ? 404 : 500, r.status === 404 ? 'not_found' : 'bundle_error', '정적 번들 파일을 찾을 수 없습니다: ' + rel);
        return r.json();
      });
      p.catch(function () { delete jsonCache[rel]; });
      jsonCache[rel] = p;
    }
    return jsonCache[rel];
  }
  function lsGet(k) {
    try { var v = localStorage.getItem(k); if (v != null) return v; } catch (e) { /* 접근 불가 시 메모리 사용 */ }
    return Object.prototype.hasOwnProperty.call(memStore, k) ? memStore[k] : null;
  }
  function lsSet(k, v) {
    memStore[k] = v;
    try { localStorage.setItem(k, v); } catch (e) { /* ignore */ }
  }
  function readList(k) {
    try { var a = JSON.parse(lsGet(k) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; }
  }
  function getPins() { return readList(LS_PINS); }
  function savePins(a) { lsSet(LS_PINS, JSON.stringify(a)); }
  function getAsking() { return readList(LS_ASK); }
  function saveAsking(a) { lsSet(LS_ASK, JSON.stringify(a)); }

  // 첫 방문 시 로컬 버전 시드와 같은 시연용 예시(Pin 1건 · 호가 스냅샷 3건)를 넣어 둔다.
  function ensureSeed() {
    if (!seedP) {
      seedP = loadJson('local_seed.json').then(function (seed) {
        if (lsGet(LS_SEEDED) !== '1') {
          if (lsGet(LS_PINS) == null && seed && seed.pins) savePins(seed.pins);
          if (lsGet(LS_ASK) == null && seed && seed.asking) saveAsking(seed.asking);
          lsSet(LS_SEEDED, '1');
        }
      }).catch(function () { /* 시드 없이도 동작 */ });
    }
    return seedP;
  }

  function baseInfo() {
    return loadJson('health.json').then(function (h) {
      return { as_of: h.as_of, as_of_ym: String(h.as_of || '').replace('-', ''), mode: h.mode, sample_mode: h.sample_mode, badge: h.badge };
    });
  }
  function regionsData() { if (!regionsP) regionsP = loadJson('regions.json'); return regionsP; }
  function regionNameMap() {
    return regionsData().then(function (r) { var m = {}; r.sigungu.forEach(function (g) { m[g.lawd_cd] = g.full_name; }); return m; });
  }
  function parseBody(init) {
    var b = init && init.body;
    if (b == null) return {};
    if (typeof b === 'string') { try { return JSON.parse(b); } catch (e) { return {}; } }
    try { return JSON.parse(String(b)); } catch (e) { return {}; }
  }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function localDateTime() {
    var d = new Date();
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()) + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes()) + ':' + pad2(d.getSeconds());
  }
  function localCapture() {
    var d = new Date();
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()) + 'T' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }
  function fmtYm(ym) { return ym ? ym.slice(0, 4) + '-' + ym.slice(4) : ym; }
  function ymPrev(ym, back) {
    var y = parseInt(ym.slice(0, 4), 10), m = parseInt(ym.slice(4), 10);
    var total = y * 12 + (m - 1) - back;
    return String(Math.floor(total / 12)) + pad2((total % 12) + 1);
  }

  // ── Python 백엔드(queries.py)와 같은 반올림·중위·평균 ──────────
  function pyRound(v, n) {
    // Python round(x, n) 과 같은 결과: double 의 정확한 2진 값을 10진수로 펼쳐
    // 반올림(정확히 .5 인 경우 짝수 쪽)한다.
    if (v == null || isNaN(v) || !isFinite(v)) return v;
    n = n || 0;
    if (v >= 1e15 || v <= -1e15) return Math.round(v * Math.pow(10, n)) / Math.pow(10, n);
    var neg = v < 0;
    var s = Math.abs(v).toFixed(Math.min(100, Math.max(20, n + 5)));
    var parts = s.split('.');
    var intPart = parts[0], frac = parts[1] || '';
    var keep = frac.slice(0, n);
    var rest = frac.slice(n);
    var digits = (intPart + keep).split('').map(Number);
    var roundUp = false;
    if (rest.length) {
      var first = rest.charCodeAt(0) - 48;
      if (first > 5) roundUp = true;
      else if (first === 5) {
        if (/[1-9]/.test(rest.slice(1))) roundUp = true;
        else roundUp = ((digits[digits.length - 1] || 0) % 2 !== 0);
      }
    }
    if (roundUp) {
      var i = digits.length - 1;
      while (i >= 0) { digits[i] += 1; if (digits[i] < 10) break; digits[i] = 0; i--; }
      if (i < 0) digits.unshift(1);
    }
    var ip = digits.slice(0, digits.length - n).join('') || '0';
    var fp = n ? digits.slice(digits.length - n).join('') : '';
    var out = fp ? Number(ip + '.' + fp) : Number(ip);
    return neg && out !== 0 ? -out : out;
  }
  function numAsc(a, b) { return a - b; }
  function median(arr) {
    var a = arr.slice().sort(numAsc), n = a.length;
    if (!n) return null;
    return (n % 2) ? a[(n - 1) / 2] : (a[n / 2 - 1] + a[n / 2]) / 2;
  }
  function mean(arr) {
    if (!arr.length) return null;
    var s = 0; for (var i = 0; i < arr.length; i++) s += arr[i];
    return s / arr.length;
  }

  // ── 호가 텍스트 파싱 (queries.parse_korean_price 이식) ─────────
  //   지원: '15억 2,000' · '15억' · '15.2억' · '152,000만원' · '152000' · '6억 8,500만원' 등
  function parseKoreanPrice(text) {
    if (!text) return [];
    var t = String(text).replace(/\s+/g, ' ');
    var found = [], spans = [];
    function overlap(a, b) {
      for (var i = 0; i < spans.length; i++) { var s = spans[i][0], e = spans[i][1]; if (!(b <= s || a >= e)) return true; }
      return false;
    }
    var m;
    // 1) 억 단위 (+ 선택적 만원 꼬리)
    var re1 = /(\d+(?:\.\d+)?)\s*억(?:\s*(\d[\d,]*(?:\.\d+)?)\s*(만원|만)?)?/g;
    while ((m = re1.exec(t))) {
      var eok = parseFloat(m[1]);
      var val = eok * 10000;
      if (m[2]) val += parseFloat(m[2].replace(/,/g, ''));
      var token = m[0].trim();
      found.push({ token: token, manwon: pyRound(val), idx: t.indexOf(token) });
      spans.push([m.index, m.index + m[0].length]);
    }
    // 2) 만원 단위 (억 패턴과 겹치지 않는 것만)
    var re2 = /(\d[\d,]*(?:\.\d+)?)\s*(만원|만)/g;
    while ((m = re2.exec(t))) {
      var a2 = m.index, b2 = m.index + m[0].length;
      if (overlap(a2, b2)) continue;
      var v2 = parseFloat(m[1].replace(/,/g, ''));
      if (v2 >= 100) {
        var tk2 = m[0].trim();
        found.push({ token: tk2, manwon: pyRound(v2), idx: t.indexOf(tk2) });
        spans.push([a2, b2]);
      }
    }
    // 3) 숫자만 (금액 표기가 없는 토큰)
    var re3 = /\d[\d,]*(?:\.\d+)?/g;
    while ((m = re3.exec(t))) {
      var a3 = m.index, b3 = m.index + m[0].length;
      if (overlap(a3, b3)) continue;
      var raw = m[0].replace(/,/g, '');
      if (m[0].indexOf(',') < 0 && raw.length < 4) continue;
      var v3 = parseFloat(raw);
      if (v3 >= 1000) {
        found.push({ token: m[0], manwon: pyRound(v3), idx: t.indexOf(m[0]) });
        spans.push([a3, b3]);
      }
    }
    found.sort(function (x, y) { return x.idx - y.idx; });
    return found.map(function (x) { return { token: x.token, manwon: x.manwon }; });
  }

  // ── 실거래 창(window) 중위값 (queries._trade_window 이식) ──────
  function tradeWindow(code, complexName, windowM, areaM2) {
    return loadJson('trades/' + encodeURIComponent(code) + '.json').then(function (T) {
      var latest = T.latest;
      var start = ymPrev(latest, windowM - 1);
      var rows = [];
      for (var i = 0; i < T.rows.length; i++) {
        var r = T.rows[i];
        var ym = T.yms[r[2]];
        if (ym >= start && ym <= latest) rows.push({ complex: T.complexes[r[0]], area: r[1], pyeong: r[3], amount: r[4] });
      }
      var scope = 'region_84', note = null;
      if (complexName) {
        var crows = rows.filter(function (x) { return x.complex === complexName; });
        if (crows.length) { rows = crows; scope = 'complex'; }
        else note = "'" + complexName + "' 최근 " + windowM + "개월 실거래 없음 → 지역 84㎡ 밴드 기준으로 비교";
      }
      if (areaM2) {
        var tol = Math.max(3.0, areaM2 * 0.06);
        var band = rows.filter(function (x) { return Math.abs(x.area - areaM2) <= tol; });
        if (band.length) rows = band;
      } else {
        var band2 = rows.filter(function (x) { return x.area >= 60.0 && x.area <= 86.0; });
        if (band2.length) rows = band2;
      }
      if (!rows.length) return null;
      var pys = rows.map(function (x) { return x.pyeong; }).filter(function (v) { return v != null; });
      var amts = rows.map(function (x) { return x.amount; });
      var areas = rows.map(function (x) { return x.area; });
      return {
        scope: scope, note: note, count: rows.length, window_from: start, window_to: latest,
        median_pyeong: median(pys), median_deal: median(amts), median_area: median(areas),
      };
    });
  }

  function askingRows(lawd, complexName, limit) {
    var list = getAsking().filter(function (r) {
      return (lawd == null || r.lawd_cd === lawd) && (complexName == null || r.complex_name === complexName);
    });
    list.sort(function (a, b) {
      if (a.captured_at !== b.captured_at) return a.captured_at < b.captured_at ? 1 : -1;
      return b.id - a.id;
    });
    return list.slice(0, limit).map(function (r) { return JSON.parse(JSON.stringify(r)); });
  }

  // ── /api/asking/calc (queries.asking_calc 이식) ────────────────
  function askingCalc(payload) {
    return Promise.resolve().then(function () {
      var lawd = String(payload.lawd_cd || '').trim();
      if (!lawd) throw httpError(400, 'invalid_request', 'lawd_cd 가 필요합니다.');
      var complexName = String(payload.complex_name || '').trim() || null;
      var areaM2 = payload.area_m2 ? parseFloat(payload.area_m2) : null;
      var windowM = parseInt(payload.window_m || 6, 10) || 6;
      windowM = Math.max(1, Math.min(24, windowM));
      var channel = payload.source_channel || 'manual_text';
      if (['ego_lite', 'manual_text', 'manual_link'].indexOf(channel) < 0) channel = 'manual_text';
      var text = String(payload.asking_text || '').trim();
      var direct = payload.asking_price;
      var parsed = [];
      if (direct !== null && direct !== undefined && direct !== '') {
        var num = Number(direct);
        if (isNaN(num)) throw httpError(400, 'invalid_request', 'asking_price 는 만원 단위 숫자여야 합니다.');
        parsed = [{ token: formatManwon(num) + '만원', manwon: pyRound(num) }];
      } else if (text) {
        parsed = parseKoreanPrice(text);
      }
      if (!parsed.length) throw httpError(400, 'invalid_request', "호가 금액을 인식하지 못했습니다. 예: '15억 2,000' 또는 '152,000만원' 또는 숫자 입력");

      return Promise.all([regionNameMap(), tradeWindow(lawd, complexName, windowM, areaM2)]).then(function (res) {
        var names = res[0], tw = res[1];
        var fullName = names[lawd];
        if (!fullName) throw httpError(400, 'invalid_request', '알 수 없는 지역 코드: ' + lawd);
        var txtShow = text || parsed.map(function (p) { return p.token; }).join(', ');
        if (!tw) {
          return { ok: true, saved: false, error: 'no_trade', message: '비교할 실거래 표본이 없습니다.', parsed: parsed, raw_text: txtShow };
        }
        var useArea = areaM2 || tw.median_area;
        var pyeongArea = useArea / M2_PER_PYEONG;
        var prices = parsed.map(function (p) { return p.manwon; }).sort(numAsc);
        var low = prices[0], high = prices[prices.length - 1], avg = mean(prices);
        var tradePy = tw.median_pyeong;
        function gapOf(price) {
          var askPy = price / pyeongArea;
          return [askPy, (askPy / tradePy - 1) * 100];
        }
        var lg = gapOf(low), ag = gapOf(avg), hg = gapOf(high);
        var verdict = Math.abs(ag[1]) <= 3 ? '정상' : (Math.abs(ag[1]) <= 8 ? '주의' : '괴리 큼');
        var snapId = null;
        if (payload.save !== false) {
          var list = getAsking();
          var maxId = 0; list.forEach(function (r) { if (r.id > maxId) maxId = r.id; });
          snapId = maxId + 1;
          var snap = {
            id: snapId, lawd_cd: lawd, complex_name: complexName || '(단지명 미입력)',
            area_desc: payload.area_desc || ('전용 ' + useArea.toFixed(1) + '㎡'), area_m2: pyRound(useArea, 2),
            source_channel: channel, source_url: payload.source_url || null,
            asking_price: pyRound(avg), asking_pyeong_exclu: pyRound(ag[0], 1), asking_sample_n: prices.length,
            trade_median_pyeong_exclu: pyRound(tradePy, 1), trade_window_m: windowM, gap_pct: pyRound(ag[1], 2),
            raw_text: txtShow, captured_at: payload.captured_at || localCapture(),
            entered_by: payload.entered_by || 'manual', note: payload.note || tw.note || null,
          };
          list.push(snap);
          saveAsking(list);
        }
        return baseInfo().then(function (b) {
          return {
            ok: true, saved: snapId !== null, id: snapId,
            lawd_cd: lawd, full_name: fullName, complex_name: complexName,
            source_channel: channel, area_m2: pyRound(useArea, 2), area_pyeong: pyRound(pyeongArea, 2),
            raw_text: txtShow,
            parsed: {
              count: prices.length, items: parsed,
              low_manwon: low, avg_manwon: pyRound(avg), high_manwon: high,
              low_eok: pyRound(low / 10000, 2), avg_eok: pyRound(avg / 10000, 2), high_eok: pyRound(high / 10000, 2),
            },
            asking: { low_pyeong_exclu: pyRound(lg[0], 1), avg_pyeong_exclu: pyRound(ag[0], 1), high_pyeong_exclu: pyRound(hg[0], 1) },
            trade: {
              median_pyeong_exclu: pyRound(tradePy, 1), median_deal_manwon: pyRound(tw.median_deal),
              median_deal_eok: pyRound(tw.median_deal / 10000, 2), count: tw.count, window_m: windowM,
              window_from: fmtYm(tw.window_from), window_to: fmtYm(tw.window_to), scope: tw.scope, note: tw.note,
            },
            gap: {
              low_pct: pyRound(lg[1], 2), avg_pct: pyRound(ag[1], 2), high_pct: pyRound(hg[1], 2), verdict: verdict,
              rule: '|괴리율| ≤3% 정상 · ≤8% 주의 · >8% 괴리 큼 (실거래 중위 전용 평당가 대비)',
            },
            history: askingRows(lawd, complexName, 6),
            evidence: channel === 'manual_text' ? txtShow : (payload.source_url || ''),
            note: '네이버 부동산 자동 수집 없음 — 관심 단지 1곳의 호가 텍스트/숫자를 수동 입력해 비교하는 보조 지표',
            storage: 'localStorage', as_of: b.as_of, as_of_ym: b.as_of_ym, mode: b.mode, sample_mode: b.sample_mode, badge: b.badge,
          };
        });
      });
    });
  }
  function formatManwon(v) {
    var s = String(pyRound(v));
    var neg = s.charAt(0) === '-'; if (neg) s = s.slice(1);
    s = s.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return (neg ? '-' : '') + s;
  }

  // ── API 라우팅 ────────────────────────────────────────────
  function handleApi(rel, sp, init) {
    var method = String((init && init.method) || 'GET').toUpperCase();
    var m;

    if (rel === '/health' && method === 'GET') return loadJson('health.json');
    if (rel === '/regions' && method === 'GET') return loadJson('regions.json');
    if (rel === '/briefing' && method === 'GET') return loadJson('briefing.json');
    if (rel === '/version' && method === 'GET') {
      return Promise.resolve({
        version: '2.0.0', badge: BADGE, static_bundle: true,
        endpoints: ['/api/health', '/api/overview', '/api/regions', '/api/region/{lawd_cd}', '/api/region/{lawd_cd}/leading',
          '/api/pins', '/api/compare', '/api/asking/calc', '/api/asking/history', '/api/briefing'],
      });
    }
    if (rel === '/overview' && method === 'GET') {
      var metric = sp.get('metric') || 'temperature';
      if (OVERVIEW_METRICS.indexOf(metric) < 0) metric = 'temperature';
      return loadJson('overview_' + metric + '.json');
    }

    // /api/region/{lawd_cd}?months=N — 24개월 번들에서 최근 N개월만 잘라 반환(백엔드와 동일)
    if ((m = rel.match(/^\/region\/([^/]+)$/)) && method === 'GET') {
      var code = decodeURIComponent(m[1]);
      var months = parseInt(sp.get('months') || '24', 10);
      if (isNaN(months)) months = 24;
      months = Math.max(3, Math.min(24, months));
      return loadJson('regions/' + encodeURIComponent(code) + '.json').then(function (d) {
        if (months >= d.series.length) return d;
        var series = d.series.slice(-months);
        return Object.assign({}, d, { series: series, months: series.length });
      }, function () {
        throw httpError(404, 'region_not_found', '해당 지역 코드를 찾을 수 없습니다. 시·군·구 5자리 lawd_cd를 입력하세요.');
      });
    }

    // /api/region/{lawd_cd}/leading — Pin 고정 상태는 localStorage 에서 다시 계산
    if ((m = rel.match(/^\/region\/([^/]+)\/leading$/)) && method === 'GET') {
      var lcode = decodeURIComponent(m[1]);
      return ensureSeed().then(function () {
        return loadJson('leading/' + encodeURIComponent(lcode) + '.json');
      }).then(function (L) {
        var pins = getPins().filter(function (p) { return p.is_active !== 0 && p.pin_type === 'leading_complex' && p.lawd_cd === lcode; });
        var byName = {};
        pins.forEach(function (p) { byName[p.complex_name] = p.id; });
        var leading = (L.leading || []).map(function (c) {
          var pid = Object.prototype.hasOwnProperty.call(byName, c.complex_name) ? byName[c.complex_name] : null;
          return Object.assign({}, c, { pinned: pid != null, pin_id: pid });
        });
        return Object.assign({}, L, {
          leading: leading,
          pins: pins.map(function (p) { return { id: p.id, complex_name: p.complex_name }; }),
        });
      }, function () {
        throw httpError(404, 'region_not_found', '해당 지역 코드를 찾을 수 없습니다. 시·군·구 5자리 lawd_cd를 입력하세요.');
      });
    }

    if (rel === '/pins' && method === 'GET') {
      var type = sp.get('pin_type');
      return ensureSeed().then(function () { return regionNameMap(); }).then(function (names) {
        var rows = getPins().filter(function (p) { return p.is_active !== 0 && (!type || p.pin_type === type); })
          .sort(function (a, b) { return (a.display_order || 0) - (b.display_order || 0) || a.id - b.id; })
          .map(function (p) { return Object.assign({}, p, { full_name: names[p.lawd_cd] || null }); });
        return baseInfo().then(function (b) { return Object.assign({ pins: rows, count: rows.length }, b); });
      });
    }

    if (rel === '/pins' && method === 'POST') {
      var body = parseBody(init);
      return ensureSeed().then(regionNameMap).then(function (names) {
        var pinType = String(body.pin_type || '').trim();
        if (PIN_TYPES.indexOf(pinType) < 0) throw httpError(400, 'invalid_request', 'pin_type 은 ' + JSON.stringify(PIN_TYPES.slice().sort()) + ' 중 하나여야 합니다.');
        var lawd = String(body.lawd_cd || '').trim() || null;
        var cname = String(body.complex_name || '').trim();
        var label = String(body.label || '').trim() || null;
        var memo = String(body.memo || '').trim() || null;
        if ((pinType === 'leading_complex' || pinType === 'watch_complex') && !(lawd && cname)) {
          throw httpError(400, 'invalid_request', 'leading_complex/watch_complex 는 lawd_cd 와 complex_name 이 필요합니다.');
        }
        if ((pinType === 'watch_region' || pinType === 'compare_group') && !lawd) throw httpError(400, 'invalid_request', 'lawd_cd 가 필요합니다.');
        if (lawd && !names[lawd]) throw httpError(400, 'invalid_request', '알 수 없는 지역 코드: ' + lawd);
        var check = Promise.resolve(true);
        if (pinType === 'leading_complex') {
          check = loadJson('leading/' + encodeURIComponent(lawd) + '.json').then(function (L) {
            var ok = (L.leading || []).some(function (c) { return c.complex_name === cname; });
            if (!ok) throw httpError(400, 'invalid_request', '해당 지역 리딩단지 목록에 없는 단지입니다.');
          });
        }
        return check.then(function () {
          var list = getPins(), now = localDateTime(), existing = null;
          for (var i = 0; i < list.length; i++) {
            var p = list[i];
            if (p.pin_type === pinType && String(p.lawd_cd || '') === (lawd || '') && (p.complex_name || '') === cname && String(p.label || '') === (label || '')) { existing = p; break; }
          }
          var pin;
          if (existing) {
            existing.is_active = 1;
            if (memo != null) existing.memo = memo;
            existing.updated_at = now;
            pin = existing;
          } else {
            var maxId = 0, maxOrder = 0;
            list.forEach(function (q) { if (q.id > maxId) maxId = q.id; if ((q.display_order || 0) > maxOrder) maxOrder = q.display_order || 0; });
            pin = { id: maxId + 1, pin_type: pinType, lawd_cd: lawd, complex_name: cname, label: label, memo: memo,
              display_order: maxOrder + 1, is_active: 1, created_at: now, updated_at: now };
            list.push(pin);
          }
          savePins(list);
          return { ok: true, pin: pin, storage: 'localStorage' };
        });
      });
    }

    if ((m = rel.match(/^\/pins\/(\d+)$/)) && method === 'DELETE') {
      return ensureSeed().then(function () {
        var id = parseInt(m[1], 10), list = getPins(), idx = -1;
        for (var i = 0; i < list.length; i++) if (list[i].id === id) { idx = i; break; }
        if (idx < 0) throw httpError(404, 'pin_not_found', '해당 Pin을 찾을 수 없습니다.');
        list.splice(idx, 1);
        savePins(list);
        return { ok: true, deleted_id: id, storage: 'localStorage' };
      });
    }

    if (rel === '/compare' && method === 'GET') {
      var raw = sp.get('codes') || '';
      var codes = [];
      raw.trim().split(/[,\s]+/).forEach(function (c) { c = c.trim(); if (c && codes.indexOf(c) < 0) codes.push(c); });
      if (!codes.length) return Promise.reject(httpError(400, 'invalid_request', 'codes 파라미터가 필요합니다. 예: /api/compare?codes=11440,41117,26350'));
      if (codes.length > 5) return Promise.reject(httpError(400, 'invalid_request', '비교는 최대 5곳까지 가능합니다.'));
      return loadJson('compare_index.json').then(function (ci) {
        var items = codes.map(function (c) {
          if (!ci.items[c]) throw httpError(404, 'region_not_found', '해당 지역 코드를 찾을 수 없습니다: ' + c);
          return ci.items[c];
        });
        return { codes: codes, count: codes.length, items: items, as_of: ci.as_of, as_of_ym: ci.as_of_ym, mode: ci.mode, sample_mode: ci.sample_mode, badge: ci.badge };
      });
    }

    if (rel === '/asking/calc' && method === 'POST') {
      return ensureSeed().then(function () { return askingCalc(parseBody(init)); });
    }

    if (rel === '/asking/history' && method === 'GET') {
      return ensureSeed().then(function () { return Promise.all([regionNameMap(), baseInfo()]); }).then(function (r) {
        var names = r[0], b = r[1];
        var lawd = sp.get('lawd_cd');
        var cname = sp.get('complex_name');
        var limit = parseInt(sp.get('limit') || '20', 10);
        if (isNaN(limit)) limit = 20;
        limit = Math.max(1, Math.min(100, limit));
        var rows = askingRows(lawd, cname, limit).map(function (x) { return Object.assign(x, { full_name: names[x.lawd_cd] || null }); });
        return Object.assign({ history: rows, count: rows.length }, b);
      });
    }

    if (rel.indexOf('/export/') === 0) {
      return Promise.reject(httpError(410, 'static_export', '정적 웹 버전에서는 화면의 PDF 리포트·Excel 버튼(브라우저에서 생성)을 사용하세요.'));
    }
    return Promise.reject(httpError(404, 'not_found', '알 수 없는 API 경로: /api' + rel));
  }

  window.fetch = function (input, init) {
    var url = typeof input === 'string' ? input : (input && input.url) || '';
    var u;
    try { u = new URL(url, location.href); } catch (e) { return origFetch(input, init); }
    var idx = u.pathname.indexOf('/api/');
    if (idx < 0) return origFetch(input, init);
    var rel = u.pathname.slice(idx + 4);
    return handleApi(rel, u.searchParams, init || {}).then(function (body) {
      return jsonResponse(200, body);
    }, function (e) {
      var status = (e && e.httpStatus) || 500;
      var code = (e && e.code) || 'internal_error';
      var msg = (e && e.message) || String(e);
      return jsonResponse(status, { detail: { code: code, message: status === 500 ? ('정적 번들 오류: ' + msg) : msg } });
    });
  };

  // 첫 로드 때 시드(로컬 버전과 같은 시연용 예시)를 준비해 둔다.
  ensureSeed();

  window.REP_STATIC = {
    base: BASE, dataUrl: DATA, load: loadJson, parseKoreanPrice: parseKoreanPrice,
    badge: BADGE, storage: 'localStorage',
  };
})();
