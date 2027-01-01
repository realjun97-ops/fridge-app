/* Real Estate Pulse KR — 정적 웹 버전 내보내기 (PDF 인쇄 리포트 · Excel 5시트)
 *
 * 로컬 PC 버전은 FastAPI 백엔드(reportlab·openpyxl)가 3쪽 PDF·5시트 XLSX 를 만들지만,
 * 정적 웹 버전에는 서버가 없으므로 같은 정적 JSON 데이터로 브라우저에서 직접 만든다.
 *   · PDF  : A4 가로 3쪽 인쇄용 리포트를 새 창에 그리고 인쇄 대화상자(인쇄/PDF 저장)를 연다.
 *   · Excel: 5개 시트(지역요약·월별추이·공급파이프라인·리스크·분양·신규분양_사업개요) XLSX 를 클라이언트에서 생성해 내려받는다.
 * 모든 수치는 [시연·테스트용 샘플 데이터 · 실제 시세 아님].
 */
(function () {
  'use strict';

  var BADGE = '[시연·테스트용 샘플 데이터 · 실제 시세 아님]';

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; });
  }
  function nf(v, d) {
    if (v == null || isNaN(v)) return '-';
    return Number(v).toLocaleString('ko-KR', { minimumFractionDigits: d || 0, maximumFractionDigits: d || 0 });
  }
  function showToast(msg, isErr) {
    var t = document.getElementById('toast');
    if (!t) return;
    t.textContent = msg;
    t.className = 'toast show' + (isErr ? ' err' : '');
    clearTimeout(showToast._t);
    showToast._t = setTimeout(function () { t.className = 'toast'; }, 3600);
  }

  // ── 정적 번들 조회 (static_api.js 가 fetch 를 /api → JSON 으로 연결) ──
  function getJson(path) {
    return fetch(path).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    });
  }

  // ═══════════════════════════════════════════════════════════
  // ① PDF — A4 가로 3쪽 인쇄용 리포트
  // ═══════════════════════════════════════════════════════════
  function pdf(code) {
    // 팝업 차단을 피하려고 클릭 직후 동기적으로 창을 연다.
    var w = window.open('about:blank', '_blank');
    if (!w) { showToast('새 창이 차단되었습니다. 브라우저의 팝업 허용 후 다시 눌러 주세요.', true); return; }
    try { w.document.write('<p style="font-family:sans-serif;padding:20px">리포트를 만드는 중…</p>'); } catch (e) { /* ignore */ }
    showToast('3쪽 PDF 리포트를 만드는 중…');

    Promise.all([
      getJson('/api/region/' + encodeURIComponent(code) + '?months=24'),
      getJson('/api/region/' + encodeURIComponent(code) + '/leading').catch(function () { return null; }),
    ]).then(function (res) {
      var d = res[0], L = res[1];
      var html = buildReportHtml(d, L);
      w.document.open();
      w.document.write(html);
      w.document.close();
      setTimeout(function () {
        try { w.focus(); w.print(); } catch (e) { /* ignore */ }
      }, 500);
      showToast('인쇄 창이 열렸습니다 — 대상에서 "PDF로 저장"을 선택하세요.');
    }).catch(function (e) {
      try { w.close(); } catch (er) { /* ignore */ }
      showToast('PDF 리포트 생성 실패: ' + e.message, true);
    });
  }

  function buildReportHtml(d, L) {
    var k = d.kpi, s = d.series, sa = d.supply_annual || [];
    var flags = (d.flags || []).map(function (f) {
      return '<tr><td>' + (f.level === 'warn' ? '주의' : '양호') + '</td><td>' + esc(f.title) + '</td><td>' + esc(f.detail) + '</td></tr>';
    }).join('') || '<tr><td colspan="3">플래그 없음</td></tr>';
    var plist = d.presale_list || d.presales || [];
    var psm = d.presale_summary || {};
    var presales = plist.map(function (p) {
      return '<tr><td>' + esc(p.complex_name) + '</td><td>' + esc(p.project_status || '-') + '</td><td>' + esc(p.asset_type || '-') + '</td><td>' +
        nf(p.sale_households) + '</td><td>' + nf(p.pyeong_price_supply) + '</td><td>' + nf(p.pyeong_price_exclu_ref) + '</td><td>' +
        (p.rank1_rate != null ? nf(p.rank1_rate, 2) + ':1' : '-') + '</td><td>' +
        ((p.cut_low != null ? p.cut_low : '-') + ' / ' + nf(p.cut_avg, 1)) + '</td><td>' +
        (p.move_in_ym ? String(p.move_in_ym).slice(0, 4) + '-' + String(p.move_in_ym).slice(4, 6) : '-') + '</td><td>' +
        nf(p.safety_margin_pct, 1) + '%</td></tr>';
    }).join('') || '<tr><td colspan="10">신규 분양단지 데이터가 없습니다.</td></tr>';
    var presaleSummary = '<div class="muted">신규 분양단지 <b>' + nf(psm.count) + '곳</b> (청약접수 ' + nf(psm.open_count) + ' · 분양예정 ' + nf(psm.upcoming_count) + ' · 마감 ' + nf(psm.closed_count) + ') · 평균 공급 평당가 <b>' +
      nf(psm.avg_supply_pyeong) + '만원/평</b> → 전용 환산 ' + nf(psm.avg_exclu_converted) + '만원/평 · 평균 안전마진 <b>' + nf(psm.avg_safety_margin_pct, 1) + '%</b> · 모집 ' + nf(psm.sale_households) + '세대</div>';
    var presaleOverview = plist.map(function (p) {
      var ov = p.business_overview || {};
      var sch = ov.schedule || {};
      return '<h2>' + esc(p.complex_name) + ' <span style="font-size:9px;font-weight:600;color:#64748B">' + esc(p.project_status || '') + ' · ' + esc(p.asset_type || '') + ' · ' + esc(p.pblanc_no || '') + '</span></h2>' +
        '<table class="t"><tbody>' +
        '<tr><th style="width:14%">대지위치</th><td colspan="3">' + esc(p.location_text || ov.location_text || '-') + '</td></tr>' +
        '<tr><th>사업주체 (시행사/신탁사)</th><td>' + esc(p.developer || '-') + '</td><th>시공사</th><td>' + esc(p.contractor || '-') + '</td></tr>' +
        '<tr><th>건축규모</th><td>' + esc(p.floors_text || ov.floors_text || '-') + '</td><th>대지면적 / 연면적</th><td>' + nf(p.site_area_m2) + '㎡ / ' + nf(p.gross_area_m2) + '㎡</td></tr>' +
        '<tr><th>건폐율 / 용적률</th><td>' + nf(p.bcr_pct, 1) + '% / ' + nf(p.far_pct, 1) + '%</td><th>총 세대수 / 분양 세대수</th><td>' + nf(p.total_households) + '세대 / ' + nf(p.sale_households) + '세대</td></tr>' +
        '<tr><th>주차대수</th><td>' + nf(p.parking_total) + '대 (세대당 ' + nf(p.parking_per_hh, 2) + '대)</td><th>주택형 (전용면적 구성)</th><td>' + esc(p.unit_mix || ov.unit_mix || '-') + '</td></tr>' +
        '<tr><th>분양가</th><td>공급 ' + nf(p.pyeong_price_supply) + '만원/평 → 전용 환산 ' + nf(p.pyeong_price_exclu_ref) + '만원/평 (전용률 ' + nf((p.exclu_ratio || 0) * 100, 1) + '%)</td><th>안전마진 / 대표 주택형 분양가</th><td>' + nf(p.safety_margin_pct, 1) + '% · ' + nf(p.total_price) + '만원 (' + esc(p.house_ty || '') + ')</td></tr>' +
        '<tr><th>청약 경쟁률 / 당첨 가점</th><td>1순위 ' + (p.rank1_rate != null ? nf(p.rank1_rate, 2) + ':1' : '-') + ' · 누적 ' + (p.cmlt_rate != null ? nf(p.cmlt_rate, 2) + ':1' : '-') + '</td><td>최저 ' + (p.cut_low != null ? p.cut_low : '-') + ' / 평균 ' + nf(p.cut_avg, 1) + ' / 최고 ' + (p.cut_high != null ? p.cut_high : '-') + '점</td></tr>' +
        '<tr><th>분양·청약 일정</th><td colspan="3">모집공고 ' + esc(p.announce_date || '-') + ' · 접수 ' + esc(p.apply_start_dt || '-') + ' ~ ' + esc(p.apply_end_dt || '-') + ' · 당첨발표 ' + esc(p.winner_date || '-') + ' · 계약 ' + esc(p.contract_start_dt || '-') + ' ~ ' + esc(p.contract_end_dt || '-') + ' · 입주예정 ' + (p.move_in_ym ? String(p.move_in_ym).slice(0, 4) + '-' + String(p.move_in_ym).slice(4, 6) : '-') + '</td></tr>' +
        '<tr><th>전매제한 / 재당첨제한</th><td>' + esc(p.pre_sale_limit || '-') + ' / ' + esc(p.re_win_limit || '-') + '</td><th>실거주 의무</th><td>' + esc(p.residence_obligation || '-') + '</td></tr>' +
        '</tbody></table>';
    }).join('') || '<div class="muted">신규 분양단지 데이터가 없습니다.</div>';
    var supply = sa.map(function (a) {
      return '<tr><td>' + a.year + (a.is_plan ? 'E' : '') + '</td><td>' + nf(a.move_in) + '</td><td>' + nf(a.demand) + '</td><td>' +
        (a.ratio_pct != null ? nf(a.ratio_pct, 1) + '%' : '-') + '</td><td>' + esc(a.verdict) + '</td></tr>';
    }).join('');
    var macro = Object.keys(d.macro || {}).map(function (c) {
      var m = d.macro[c]; return esc(m.name.split('(')[0]) + ' <b>' + nf(m.value, 1) + (m.unit === '%' ? '%' : '') + '</b>';
    }).join(' · ');
    // 24개월 추이표: 두 묶음으로 나눠 가로 폭을 줄인다
    var half = Math.ceil(s.length / 2);
    function seriesTable(rows) {
      return '<table class="t"><thead><tr><th>연월</th><th>매매 전용 평당가</th><th>전세 전용 평당가</th><th>전세가율</th><th>거래건수</th><th>입주물량</th><th>인구</th><th>가구</th><th>미분양</th></tr></thead><tbody>' +
        rows.map(function (x) {
          return '<tr><td>' + esc(x.ym) + '</td><td>' + nf(x.trade_pyeong) + '</td><td>' + nf(x.jeonse_pyeong) + '</td><td>' + (x.jeonse_ratio != null ? nf(x.jeonse_ratio, 1) + '%' : '-') + '</td><td>' +
            nf(x.trade_count) + '</td><td>' + nf(x.move_in) + '</td><td>' + nf(x.population) + '</td><td>' + nf(x.households) + '</td><td>' + nf(x.unsold_general) + '</td></tr>';
        }).join('') + '</tbody></table>';
    }
    var leadHtml = '';
    if (L && L.leading && L.leading.length) {
      leadHtml = '<table class="t"><thead><tr><th>순위</th><th>리딩 아파트</th><th>전용면적(㎡)</th><th>전용 평당가(중위)</th><th>84㎡ 환산</th><th>지역 중위 대비</th></tr></thead><tbody>' +
        L.leading.map(function (c) {
          return '<tr><td>' + c.rank + '</td><td>' + esc(c.complex_name) + '</td><td>' + nf(c.rep_exclu_area, 1) + '</td><td>' + nf(c.median_pyeong_exclu) + '</td><td>' +
            nf(c.h84_eok, 1) + '억</td><td>' + (c.gap_to_region_pct >= 0 ? '+' : '') + nf(c.gap_to_region_pct, 1) + '%</td></tr>';
        }).join('') + '</tbody></table>';
    }
    var sub = d.subscores || {};
    var subHtml = '가격모멘텀 ' + nf(sub.s_price_momentum, 1) + ' · 거래량 ' + nf(sub.s_trade_volume, 1) + ' · 전세가율 ' + nf(sub.s_jeonse_ratio, 1) + ' · 순이동 ' + nf(sub.s_net_migration, 1) +
      ' · PIR ' + nf(sub.s_pir_burden, 1) + ' · 미분양 ' + nf(sub.s_unsold, 1) + ' · 공급 ' + nf(sub.s_supply_pipeline, 1) + ' · 청약 ' + nf(sub.s_subscription, 1);

    return '<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8"><title>Real Estate Pulse KR — ' + esc(d.sigungu_name) + ' 동향 리포트 (샘플)</title><style>' +
      '@page{size:A4 landscape;margin:9mm}' +
      '*{box-sizing:border-box}body{font-family:"Apple SD Gothic Neo","Malgun Gothic","Noto Sans KR",sans-serif;color:#0F172A;margin:0;font-size:9.6px;line-height:1.38}' +
      '.page{page-break-after:always;padding:0 0 2mm}.page:last-child{page-break-after:auto}' +
      'h1{font-size:16px;margin:0 0 2px}h2{font-size:11.5px;margin:9px 0 4px;padding-left:6px;border-left:3px solid #2563EB}' +
      '.hd{display:flex;justify-content:space-between;align-items:flex-end;border-bottom:2px solid #0B1B36;padding-bottom:5px;margin-bottom:6px}' +
      '.badge{background:#FEF3C7;border:1px solid #F59E0B;color:#7C2D12;font-weight:700;padding:2px 6px;border-radius:4px;font-size:8.8px}' +
      '.kpi{display:grid;grid-template-columns:repeat(6,1fr);gap:5px;margin:6px 0}.kpi div{border:1px solid #CBD5E1;border-radius:4px;padding:5px 6px}' +
      '.kpi b{display:block;font-size:12px}.kpi span{font-size:8.2px;color:#64748B}' +
      'table.t{width:100%;border-collapse:collapse;margin:3px 0}table.t th,table.t td{border:1px solid #CBD5E1;padding:2.4px 4px;text-align:right;font-size:8.8px}' +
      'table.t th{background:#F1F5F9;font-weight:700}table.t td:first-child,table.t th:first-child{text-align:left}' +
      '.two{display:grid;grid-template-columns:1fr 1fr;gap:8px}.muted{color:#64748B;font-size:8.4px}' +
      '.flag-warn{color:#B91C1C;font-weight:700}.flag-ok{color:#15803D;font-weight:700}' +
      '</style></head><body>' +
      '<div class="page">' +
      '<div class="hd"><div><h1>Real Estate Pulse KR — ' + esc(d.full_name) + ' 동향 리포트</h1><div class="muted">전국 부동산 동향·사업성 조사 · 시·군·구 상세 분석 (심의 첨부용 3쪽) · v1.0 · lawd_cd ' + esc(d.lawd_cd) + '</div></div>' +
      '<div style="text-align:right"><span class="badge">' + BADGE + '</span><div class="muted">기준 ' + esc(d.as_of) + ' · 1/3쪽</div></div></div>' +
      '<div class="kpi">' +
      '<div><span>시장온도</span><b>' + nf(k.market_temp, 1) + '/100</b><span>' + esc(k.risk_label) + ' · 플래그 ' + d.risk.count + '건</span></div>' +
      '<div><span>매매 전용 평당가(중위)</span><b>' + nf(k.median_pyeong_exclu) + '</b><span>만원/평 · 평균 ' + nf(k.avg_pyeong_exclu) + '</span></div>' +
      '<div><span>전세가율</span><b>' + nf(k.jeonse_ratio, 1) + '%</b><span>' + esc(d.sido_short) + ' 평균 ' + nf(k.province_jeonse_ratio, 1) + '%</span></div>' +
      '<div><span>미분양</span><b>' + nf(k.unsold_general) + '호</b><span>준공후 ' + nf(k.unsold_completed) + '호</span></div>' +
      '<div><span>순이동(12M)</span><b>' + (k.net_migration_12m > 0 ? '+' : '') + nf(k.net_migration_12m) + '명</b><span>가구 ' + nf(k.households) + ' · 인구 ' + nf(k.population) + '</span></div>' +
      '<div><span>PIR / RIR</span><b>' + nf(k.pir, 1) + '배</b><span>RIR ' + nf(k.rir, 1) + '% · 소득 ' + nf(k.household_income_annual) + '만원</span></div>' +
      '</div>' +
      '<div class="two"><div>' +
      '<h2>리스크 플래그 (' + esc(k.risk_label) + ')</h2>' +
      '<table class="t"><thead><tr><th>구분</th><th>항목</th><th>상세</th></tr></thead><tbody>' + flags + '</tbody></table>' +
      '<div class="muted">시장온도 구성 점수(0~100): ' + subHtml + '</div>' +
      '</div><div>' +
      '<h2>신규 공급 파이프라인 (2022~2028)</h2>' +
      '<table class="t"><thead><tr><th>연도</th><th>입주(세대)</th><th>적정수요(추정)</th><th>비율</th><th>판정</th></tr></thead><tbody>' + supply + '</tbody></table>' +
      '<div class="muted">' + esc(d.supply_note || '') + '</div>' +
      '<h2>거시 지표 스냅샷</h2><div>' + (macro || '금리 데이터 없음') + '</div>' +
      '</div></div>' +
      '<h2>리딩(대장) 아파트 TOP 3</h2>' + (leadHtml || '<div class="muted">리딩 단지 데이터가 없습니다.</div>') +
      '<div class="muted" style="margin-top:6px">※ 본 리포트의 모든 수치는 시연·테스트용 샘플 데이터이며 실제 실거래·통계·분양가와 무관합니다. 전용 평당가 = 거래금액 ÷ (전용면적 ÷ 3.305785) · 공급 평당가는 전용률 환산 참고치 병기 · 계약 해제건 제외.</div>' +
      '</div>' +

      '<div class="page">' +
      '<div class="hd"><div><h1>' + esc(d.full_name) + ' — 24개월 추이 · 신규 분양단지</h1><div class="muted">전용 평당가(만원/평) · 입주물량(세대) · 인구/가구 · 미분양(호)</div></div>' +
      '<div style="text-align:right"><span class="badge">' + BADGE + '</span><div class="muted">기준 ' + esc(d.as_of) + ' · 2/3쪽</div></div></div>' +
      '<div class="two"><div>' + seriesTable(s.slice(0, half)) + '</div><div>' + seriesTable(s.slice(half)) + '</div></div>' +
      '<h2>신규 분양단지 (사업개요 포함 · 샘플)</h2>' +
      presaleSummary +
      '<table class="t"><thead><tr><th>단지명</th><th>상태</th><th>자산유형</th><th>모집세대</th><th>공급 평당가</th><th>전용 환산</th><th>경쟁률</th><th>가점(최저/평균)</th><th>입주예정</th><th>안전마진</th></tr></thead><tbody>' + presales + '</tbody></table>' +
      '<div class="muted" style="margin-top:6px">출처: Real Estate Pulse KR v2.0 정적 배포판(/real-estate-pulse/) · ' + esc(d.badge || BADGE) + '</div>' +
      '</div>' +
      '<div class="page">' +
      '<div class="hd"><div><h1>' + esc(d.full_name) + ' — 신규 분양단지 사업개요</h1><div class="muted">[시연·테스트용 샘플 데이터 · 실제 분양공고 아님] · 사업개요는 모두 가상 샘플입니다.</div></div>' +
      '<div style="text-align:right"><span class="badge">[시연·테스트용 샘플 데이터 · 실제 분양공고 아님]</span><div class="muted">기준 ' + esc(d.as_of) + ' · 3/3쪽</div></div></div>' +
      presaleOverview +
      '<div class="muted" style="margin-top:6px">※ 모든 단지명·위치·사업주체·시공사·규모·규제·일정은 시연·테스트용 가상 샘플이며 실제 분양공고와 무관합니다. · ' + esc(d.badge || BADGE) + '</div>' +
      '</div></body></html>';
  }

  // ═══════════════════════════════════════════════════════════
  // ② Excel — 5시트 XLSX 를 브라우저에서 직접 생성 (외부 라이브러리 없음)
  // ═══════════════════════════════════════════════════════════
  function excel(code) {
    showToast('Excel(5시트) 파일을 만드는 중…');
    Promise.all([
      getJson('/api/region/' + encodeURIComponent(code) + '?months=24'),
      getJson('/api/region/' + encodeURIComponent(code) + '/leading').catch(function () { return null; }),
    ]).then(function (res) {
      var d = res[0], L = res[1];
      var sheets = buildSheets(d, L);
      var blob = buildXlsx(sheets);
      var fname = 'RealEstatePulse_KR_' + d.sigungu_name + '_샘플.xlsx';
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url; a.download = fname;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 5000);
      showToast('Excel(5시트) 내려받기 시작 — ' + fname + ' (샘플 데이터)');
    }).catch(function (e) { showToast('Excel 생성 실패: ' + e.message, true); });
  }

  function buildSheets(d, L) {
    var k = d.kpi;
    // ① 지역요약
    var s1 = [
      { r: ['Real Estate Pulse KR — ' + d.full_name + ' 지역요약', BADGE], bold: true },
      { r: ['lawd_cd', d.lawd_cd, '시·도', d.sido_name, '기준월', d.as_of] },
      [],
      { r: ['지표', '값', '단위 / 비고'], bold: true },
      { r: ['시장온도', k.market_temp, '/100 · ' + k.risk_label + ' · 플래그 ' + d.risk.count + '건'] },
      { r: ['매매 전용 평당가 (중위)', k.median_pyeong_exclu, '만원/평'] },
      { r: ['매매 전용 평당가 (평균)', k.avg_pyeong_exclu, '만원/평'] },
      { r: ['84㎡ 환산 중위 매매가', k.h84_median_eok, '억원'] },
      { r: ['전세가율', k.jeonse_ratio, '%'] },
      { r: ['전세 중위 보증금', k.jeonse_median_deposit, '만원'] },
      { r: ['일반 미분양', k.unsold_general, '호'] },
      { r: ['준공 후 미분양', k.unsold_completed, '호'] },
      { r: ['미분양 해소기간', k.unsold_months_to_clear, '개월'] },
      { r: ['순이동 (12개월)', k.net_migration_12m, '명'] },
      { r: ['인구', k.population, '명'] },
      { r: ['가구', k.households, '호'] },
      { r: ['가구 평균소득', k.household_income_annual, '만원 · ' + (k.income_year || '-') + '년'] },
      { r: ['PIR', k.pir, '배'] },
      { r: ['RIR', k.rir, '%'] },
      { r: ['신규 분양가 (공급 평당가)', k.presale_supply_pyeong, '만원/평'] },
      { r: ['신규 분양가 (전용 환산)', k.presale_exclu_converted, '만원/평 · 전용률 ' + nf((k.exclu_ratio || 0.75) * 100, 1) + '%'] },
      { r: ['안전마진', k.safety_margin_pct, '%'] },
      { r: ['신규 분양단지 수', k.presale_count, '곳 (청약접수 ' + (k.presale_open_count || 0) + ' · 분양예정 ' + (k.presale_upcoming_count || 0) + ' · 마감 ' + (k.presale_closed_count || 0) + ')'] },
      { r: ['신규 분양 평균 공급 평당가', k.presale_avg_supply_pyeong, '만원/평'] },
      { r: ['신규 분양 평균 안전마진', k.presale_avg_safety_margin_pct, '%'] },
      { r: ['3개월 가격 변동', k.chg_3m_pct, '%'] },
      { r: ['1년 가격 변동', k.chg_1y_pct, '%'] },
    ];
    // ② 월별추이
    var s2 = [{ r: ['연월', '매매 전용 평당가(만원)', '전세 전용 평당가(만원)', '전세가율(%)', '거래건수', '입주물량(세대)', '인구(명)', '가구(호)', '순이동(명)', '미분양(호)', '시장온도'], bold: true }];
    (d.series || []).forEach(function (x) {
      s2.push({ r: [x.ym, x.trade_pyeong, x.jeonse_pyeong, x.jeonse_ratio, x.trade_count, x.move_in, x.population, x.households, x.net_migration, x.unsold_general, x.market_temp] });
    });
    // ③ 공급파이프라인
    var s3 = [{ r: ['연도', '입주(세대)', '적정수요(추정)', '비율(%)', '판정', '인허가', '착공', '분양예정', '준공', '추정여부'], bold: true }];
    (d.supply_annual || []).forEach(function (a) {
      s3.push({ r: [String(a.year) + (a.is_plan ? 'E' : ''), a.move_in, a.demand, a.ratio_pct, a.verdict, a.permit, a.start, a.sale_plan, a.completion, a.is_estimate ? '추정' : '실적'] });
    });
    // ④ 리스크·분양
    var s4 = [{ r: ['구분', '코드', '제목', '상세'], bold: true }];
    (d.flags || []).forEach(function (f) { s4.push({ r: [f.level === 'warn' ? '주의' : '양호', f.code, f.title, f.detail] }); });
    s4.push([]);
    s4.push({ r: ['신규 분양단지 (샘플)', '상태', '자산유형', '모집세대', '공급 평당가', '전용 환산', '경쟁률', '당첨(최저/평균)', '입주예정', '안전마진(%)'], bold: true });
    (d.presale_list || d.presales || []).forEach(function (p) {
      s4.push({ r: [p.complex_name, p.project_status, p.asset_type, p.sale_households, p.pyeong_price_supply, p.pyeong_price_exclu_ref, p.rank1_rate, (p.cut_low != null ? p.cut_low : '') + '/' + (p.cut_avg != null ? p.cut_avg : ''), p.move_in_ym, p.safety_margin_pct] });
    });
    s4.push([]);
    s4.push({ r: ['리딩 아파트 TOP 3', '전용면적(㎡)', '전용 평당가(중위)', '84㎡ 환산(억)', '지역 중위 대비(%)', '거래(12M)'], bold: true });
    if (L && L.leading) {
      L.leading.forEach(function (c) {
        s4.push({ r: [c.complex_name, c.rep_exclu_area, c.median_pyeong_exclu, c.h84_eok, c.gap_to_region_pct, c.trade_count_12m] });
      });
    }
    // ⑤ 신규분양 사업개요
    var s5 = [{ r: ['Real Estate Pulse KR — ' + d.full_name + ' 신규 분양단지 사업개요 (샘플)', BADGE], bold: true },
      { r: ['단지명', '자산유형', '상태', '대지위치', '사업주체(시행사/신탁사)', '시공사', '건축규모', '대지면적(㎡)', '연면적(㎡)', '건폐율(%)', '용적률(%)',
            '총 세대수', '분양 세대수', '주차대수', '세대당 주차', '주택형(전용면적 구성)', '공급 평당가(만원/평)', '전용 환산(만원/평)', '전용률(%)',
            '1순위 경쟁률', '당첨 최저(점)', '당첨 평균(점)', '당첨 최고(점)', '입주예정', '모집공고', '접수 시작', '접수 종료', '당첨발표', '계약 시작', '계약 종료',
            '전매제한', '재당첨제한', '실거주 의무', '주변 시세 평균(만원/평)', '안전마진(%)', '공고번호(샘플)'], bold: true }];
    (d.presale_list || d.presales || []).forEach(function (p) {
      s5.push({ r: [p.complex_name, p.asset_type, p.project_status, p.location_text, p.developer, p.contractor, p.floors_text,
        p.site_area_m2, p.gross_area_m2, p.bcr_pct, p.far_pct, p.total_households, p.sale_households, p.parking_total, p.parking_per_hh,
        p.unit_mix, p.pyeong_price_supply, p.pyeong_price_exclu_ref, p.exclu_ratio != null ? Math.round(p.exclu_ratio * 1000) / 10 : null,
        p.rank1_rate, p.cut_low, p.cut_avg, p.cut_high, p.move_in_ym, p.announce_date, p.apply_start_dt, p.apply_end_dt, p.winner_date,
        p.contract_start_dt, p.contract_end_dt, p.pre_sale_limit, p.re_win_limit, p.residence_obligation, p.nearby_avg_pyeong, p.safety_margin_pct, p.pblanc_no] });
    });
    return [
      { name: '지역요약', rows: s1, widths: [30, 22, 40, 16, 14, 14] },
      { name: '월별추이', rows: s2, widths: [10, 18, 18, 12, 10, 14, 12, 12, 12, 12, 10] },
      { name: '공급파이프라인', rows: s3, widths: [10, 12, 14, 10, 8, 10, 10, 10, 10, 10] },
      { name: '리스크·분양', rows: s4, widths: [30, 10, 44, 40, 14, 14, 12] },
      { name: '신규분양_사업개요', rows: s5, widths: [34, 10, 10, 34, 30, 24, 24, 12, 12, 9, 9, 10, 10, 9, 9, 30, 14, 14, 9, 12, 10, 10, 10, 10, 12, 18, 18, 12, 18, 18, 12, 12, 12, 14, 12, 16] },
    ];
  }

  // ── 최소 XLSX(ZIP store) 작성기 ───────────────────────────────
  function colName(i) {
    var s = '';
    i += 1;
    while (i > 0) { var r = (i - 1) % 26; s = String.fromCharCode(65 + r) + s; i = Math.floor((i - 1) / 26); }
    return s;
  }
  function xmlEsc(s) {
    return String(s).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c];
    });
  }
  function sheetXml(sheet) {
    var rows = sheet.rows || [];
    var cols = '';
    if (sheet.widths) {
      cols = '<cols>' + sheet.widths.map(function (w, i) { return '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + w + '" customWidth="1"/>'; }).join('') + '</cols>';
    }
    var body = rows.map(function (row, ri) {
      var r = ri + 1, cells = [];
      (row.r || []).forEach(function (v, ci) {
        if (v === null || v === undefined || v === '') return;
        var ref = colName(ci) + r, style = row.bold ? ' s="1"' : '';
        if (typeof v === 'number' && isFinite(v)) {
          cells.push('<c r="' + ref + '"' + style + '><v>' + v + '</v></c>');
        } else if (typeof v === 'boolean') {
          cells.push('<c r="' + ref + '" t="b"' + style + '><v>' + (v ? 1 : 0) + '</v></c>');
        } else {
          cells.push('<c r="' + ref + '" t="inlineStr"' + style + '><is><t xml:space="preserve">' + xmlEsc(v) + '</t></is></c>');
        }
      });
      return '<row r="' + r + '">' + cells.join('') + '</row>';
    }).join('');
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' + cols + '<sheetData>' + body + '</sheetData></worksheet>';
  }

  var CRC_TABLE = null;
  function crc32(u8) {
    if (!CRC_TABLE) {
      CRC_TABLE = new Uint32Array(256);
      for (var n = 0; n < 256; n++) {
        var c = n;
        for (var k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
        CRC_TABLE[n] = c >>> 0;
      }
    }
    var crc = 0xFFFFFFFF;
    for (var i = 0; i < u8.length; i++) crc = CRC_TABLE[(crc ^ u8[i]) & 0xFF] ^ (crc >>> 8);
    return (crc ^ 0xFFFFFFFF) >>> 0;
  }
  function zipStore(files) {
    var enc = new TextEncoder();
    var now = new Date();
    var dosTime = ((now.getHours() & 31) << 11) | ((now.getMinutes() & 63) << 5) | ((Math.floor(now.getSeconds() / 2)) & 31);
    var dosDate = (((now.getFullYear() - 1980) & 127) << 9) | (((now.getMonth() + 1) & 15) << 5) | (now.getDate() & 31);
    var locals = [], centrals = [], offset = 0;
    files.forEach(function (f) {
      var name = enc.encode(f.name), data = f.data, crc = crc32(data), size = data.length;
      var lh = new Uint8Array(30 + name.length), dv = new DataView(lh.buffer);
      dv.setUint32(0, 0x04034b50, true); dv.setUint16(4, 20, true); dv.setUint16(6, 0x0800, true);
      dv.setUint16(8, 0, true); dv.setUint16(10, dosTime, true); dv.setUint16(12, dosDate, true);
      dv.setUint32(14, crc, true); dv.setUint32(18, size, true); dv.setUint32(22, size, true);
      dv.setUint16(26, name.length, true); dv.setUint16(28, 0, true);
      lh.set(name, 30);
      locals.push(lh, data);
      var ch = new Uint8Array(46 + name.length), cv = new DataView(ch.buffer);
      cv.setUint32(0, 0x02014b50, true); cv.setUint16(4, 20, true); cv.setUint16(6, 20, true);
      cv.setUint16(8, 0x0800, true); cv.setUint16(10, 0, true); cv.setUint16(12, dosTime, true); cv.setUint16(14, dosDate, true);
      cv.setUint32(16, crc, true); cv.setUint32(20, size, true); cv.setUint32(24, size, true);
      cv.setUint16(28, name.length, true); cv.setUint16(30, 0, true); cv.setUint16(32, 0, true);
      cv.setUint16(34, 0, true); cv.setUint16(36, 0, true); cv.setUint32(38, 0, true);
      cv.setUint32(42, offset, true);
      ch.set(name, 46);
      centrals.push(ch);
      offset += lh.length + size;
    });
    var centralSize = 0; centrals.forEach(function (c) { centralSize += c.length; });
    var eocd = new Uint8Array(22), ev = new DataView(eocd.buffer);
    ev.setUint32(0, 0x06054b50, true); ev.setUint16(4, 0, true); ev.setUint16(6, 0, true);
    ev.setUint16(8, files.length, true); ev.setUint16(10, files.length, true);
    ev.setUint32(12, centralSize, true); ev.setUint32(16, offset, true); ev.setUint16(20, 0, true);
    return new Blob(locals.concat(centrals, [eocd]), { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  }
  function buildXlsx(sheets) {
    var enc = new TextEncoder();
    var files = [];
    function add(name, text) { files.push({ name: name, data: enc.encode(text) }); }
    var n = sheets.length;
    var ct = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>' +
      '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
      sheets.map(function (s, i) { return '<Override PartName="/xl/worksheets/sheet' + (i + 1) + '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'; }).join('') +
      '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>';
    var rels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>';
    var wb = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>' +
      sheets.map(function (s, i) { return '<sheet name="' + xmlEsc(s.name) + '" sheetId="' + (i + 1) + '" r:id="rId' + (i + 1) + '"/>'; }).join('') + '</sheets></workbook>';
    var wbRels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      sheets.map(function (s, i) { return '<Relationship Id="rId' + (i + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet' + (i + 1) + '.xml"/>'; }).join('') +
      '<Relationship Id="rId' + (n + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>';
    var styles = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
      '<fonts count="2"><font><sz val="11"/><name val="맑은 고딕"/></font><font><b/><sz val="11"/><name val="맑은 고딕"/></font></fonts>' +
      '<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>' +
      '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>' +
      '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
      '<cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs>' +
      '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';
    add('[Content_Types].xml', ct);
    add('_rels/.rels', rels);
    add('xl/workbook.xml', wb);
    add('xl/_rels/workbook.xml.rels', wbRels);
    add('xl/styles.xml', styles);
    sheets.forEach(function (s, i) { add('xl/worksheets/sheet' + (i + 1) + '.xml', sheetXml(s)); });
    return zipStore(files);
  }

  window.REP_EXPORT = { pdf: pdf, excel: excel, _buildXlsx: buildXlsx, _buildSheets: buildSheets };
})();
