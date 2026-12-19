/* 코리아 대부옹 — 게임 엔진 (상태·규칙·경제·AI 보조) */
(function () {
  const KO = window.KO;
  const E = (KO.Engine = {});

  let G = null;
  const rnd = (n) => Math.floor(Math.random() * n);
  const rndInt = (a, b) => a + rnd(b - a + 1);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const fmt = KO.formatWon;

  // ---------------- 날짜 ----------------
  const DOW = ['일', '월', '화', '수', '목', '금', '토'];
  function dowOf(d) { return new Date(Date.UTC(d.y, d.m - 1, d.d)).getUTCDay(); }
  function addDays(d, n) {
    const t = new Date(Date.UTC(d.y, d.m - 1, d.d + n));
    return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() };
  }
  E.dateStr = (d) => `${d.y}.${String(d.m).padStart(2, '0')}.${String(d.d).padStart(2, '0')}`;
  E.dowOf = dowOf;
  E.dowName = (d) => DOW[dowOf(d)];
  E.isWeekend = (d) => { const w = dowOf(d); return w === 0 || w === 6; };
  E.todayStr = () => E.dateStr(G.date) + ' (' + DOW[dowOf(G.date)] + ')';

  // ---------------- 게임 생성 ----------------
  E.newGame = function (cfg) {
    const players = KO.PLAYER_PRESETS.map((preset, i) => ({
      id: i, name: preset.name, avatar: preset.avatar, color: preset.color, light: preset.light, cls: preset.cls,
      isHuman: i < cfg.humans,
      cash: cfg.startCash, deposit: 0, loan: 0, points: 0,
      stocks: KO.STOCKS.map(() => 0), items: {}, cards: {},
      pos: 0, jail: 0, hospital: 0, sleep: 0, slow: 0,
      god: null, insuranceDays: 0, vehicle: { moto: false, car: false },
      bankrupt: false, bomb: null, laps: 0,
    }));
    G = {
      v: 1,
      cfg: { mode: cfg.mode || 'solo', humans: cfg.humans || 1, winCond: cfg.winCond || 'last', targetAssets: cfg.targetAssets || 50000000, startCash: cfg.startCash || 10000000 },
      date: { y: 2027, m: 1, d: 1 },
      round: 1, turnIndex: 0,
      players,
      props: KO.PROPS.map((p) => ({ id: p.id, owner: null, floors: 0, facility: null, level: 0, chain: false })),
      stocks: KO.STOCKS.map((s) => ({ price: s.base, prev: s.base, hist: [s.base], limit: null })),
      gods: [], hazards: [], insurancePool: 0,
      lotto: { pot: 0, tickets: [[], [], [], []], lastDraw: null },
      log: [], seq: 1, over: null, started: true,
    };
    E.addLog('《코리아 대부옹》 시작! ' + (cfg.mode === 'pass' ? '가족 패스앤플레이' : '1인 vs AI 3명'), 'info');
    E.addLog(`승리 조건: ${KO.WIN_CONDS.find((w) => w.id === cfg.winCond).name} · 시작 자금 ${fmt(cfg.startCash)}`, 'info');
    return G;
  };
  E.set = (g) => { G = g; };
  E.get = () => G;

  // ---------------- 기본 조회 ----------------
  E.alive = () => G.players.filter((p) => !p.bankrupt);
  E.player = (id) => G.players[id];
  E.propOfTile = (idx) => { const t = KO.TILES[idx]; return t.t === 'prop' ? G.props[t.pid] : null; };
  E.getGod = (p) => (p && p.god != null ? G.gods.find((g) => g.uid === p.god) || null : null);
  E.godDefOf = (p) => { const e = E.getGod(p); return e ? KO.godDef(e.gid) : null; };
  E.propsOf = (pid) => G.props.filter((x) => x.owner === pid);

  E.propValue = function (prop) {
    const def = KO.PROPS[prop.id];
    if (!def.big) return def.price + prop.floors * def.buildCost;
    return def.price + (prop.level || 0) * def.buildCost;
  };
  E.totalAssets = function (p) {
    if (!p || p.bankrupt) return 0;
    let v = p.cash + p.deposit - p.loan;
    for (let i = 0; i < KO.STOCKS.length; i++) v += p.stocks[i] * G.stocks[i].price;
    for (const x of G.props) if (x.owner === p.id) v += E.propValue(x);
    return v;
  };
  E.inflation = function () {
    const base = G.cfg.startCash * 4;
    if (!base) return 1;
    const total = E.alive().reduce((s, p) => s + E.totalAssets(p), 0);
    const idx = 1 + Math.max(0, total - base) / (base * 1.2);
    return Math.round(clamp(idx, 1, 5) * 100) / 100;
  };
  E.salaryAmount = () => Math.round((KO.SALARY * E.inflation()) / 10000) * 10000;
  E.addLog = function (text, kind) {
    G.log.push({ d: E.dateStr(G.date), r: G.round, t: text, k: kind || 'normal' });
    if (G.log.length > 400) G.log.splice(0, G.log.length - 400);
  };
  E.addItem = function (p, id, n) { p.items[id] = (p.items[id] || 0) + (n || 1); if (id === 'moto') p.vehicle.moto = true; if (id === 'car') p.vehicle.car = true; };
  E.addCard = function (p, id, n) { p.cards[id] = (p.cards[id] || 0) + (n || 1); };
  E.consumeItem = function (p, id) { if ((p.items[id] || 0) <= 0) return false; p.items[id]--; if (p.items[id] <= 0) delete p.items[id]; return true; };
  E.consumeCard = function (p, id) { if ((p.cards[id] || 0) <= 0) return false; p.cards[id]--; if (p.cards[id] <= 0) delete p.cards[id]; return true; };
  E.inventoryCount = function (p) {
    let n = 0;
    for (const k in p.items) n += p.items[k];
    for (const k in p.cards) n += p.cards[k];
    return n;
  };
  E.ownedCardOrItem = function (p, id) { return (p.cards[id] || 0) + (p.items[id] || 0); };

  // ---------------- 주식 ----------------
  E.majorHolder = function (idx) {
    let best = -1, bestQ = 0;
    for (const p of G.players) {
      if (p.bankrupt) continue;
      const q = p.stocks[idx];
      if (q > bestQ) { bestQ = q; best = p.id; }
    }
    return bestQ > 0 ? best : -1;
  };
  E.isMajor = function (p, linkedKey) {
    if (!p) return false;
    for (let i = 0; i < KO.STOCKS.length; i++) {
      if (KO.STOCKS[i].linked === linkedKey) return E.majorHolder(i) === p.id;
    }
    return false;
  };
  E.stockMajorCount = (pid) => { let n = 0; for (let i = 0; i < KO.STOCKS.length; i++) if (E.majorHolder(i) === pid) n++; return n; };

  E.updateStocks = function () {
    const tradingDay = !E.isWeekend(G.date);
    for (let i = 0; i < KO.STOCKS.length; i++) {
      const st = G.stocks[i];
      if (!tradingDay) continue;
      st.prev = st.price;
      // 변동성: 종목별 ±0.2% ~ ±7%, 가끔 큰 변동
      let pct = (Math.random() - 0.48) * 0.09 + (Math.random() - 0.5) * 0.03;
      if (Math.random() < 0.06) pct += (Math.random() < 0.5 ? -1 : 1) * 0.12;
      let next = Math.round((st.price * (1 + pct)) / 50) * 50;
      const maxP = Math.round(st.prev * 1.3 / 50) * 50;
      const minP = Math.round(st.prev * 0.7 / 50) * 50;
      next = clamp(next, minP, maxP);
      if (next <= 0) next = st.prev;
      st.price = next;
      st.limit = next >= maxP ? 'up' : next <= minP ? 'down' : null;
      st.hist.push(next);
      if (st.hist.length > 24) st.hist.shift();
    }
  };

  E.tradeStock = function (p, idx, side, qty) {
    const st = G.stocks[idx];
    if (E.isWeekend(G.date)) return { ok: false, msg: '주말 휴장일에는 거래할 수 없습니다.' };
    if (p.jail > 0 || p.hospital > 0 || p.sleep > 0) return { ok: false, msg: '수감·입원·수면 중에는 거래할 수 없습니다.' };
    qty = Math.floor(qty);
    if (!(qty > 0)) return { ok: false, msg: '수량을 선택해 주세요.' };
    if (side === 'buy') {
      if (st.limit === 'up') return { ok: false, msg: '상한가 종목은 매도만 가능합니다.' };
      const g = E.godDefOf(p);
      if (g && (g.id === 'daesoe' || g.id === 'sosoe')) return { ok: false, msg: `${g.name} 빙의 중에는 투자할 수 없습니다.` };
      const cost = st.price * qty;
      if (p.cash < cost) return { ok: false, msg: '현금이 부족합니다.' };
      p.cash -= cost; p.stocks[idx] += qty;
      E.addLog(`${p.name} ${KO.STOCKS[idx].name} ${qty}주 매수 @${st.price.toLocaleString()}원`, 'normal');
      return { ok: true, msg: `${KO.STOCKS[idx].name} ${qty}주 매수 완료` };
    } else {
      if (st.limit === 'down') return { ok: false, msg: '하한가 종목은 매수만 가능합니다.' };
      if (p.stocks[idx] < qty) return { ok: false, msg: '보유 주식이 부족합니다.' };
      p.stocks[idx] -= qty; p.cash += st.price * qty;
      E.addLog(`${p.name} ${KO.STOCKS[idx].name} ${qty}주 매도 @${st.price.toLocaleString()}원`, 'normal');
      return { ok: true, msg: `${KO.STOCKS[idx].name} ${qty}주 매도 완료` };
    }
  };

  // ---------------- 자금 처리 ----------------
  E.raiseCash = function (p, need) {
    // 1) 예금 인출
    if (p.cash < need && p.deposit > 0) {
      const w = Math.min(p.deposit, need - p.cash);
      p.deposit -= w; p.cash += w;
    }
    // 2) 주식 매도 (비싼 종목부터)
    if (p.cash < need) {
      const order = KO.STOCKS.map((s, i) => i).sort((a, b) => G.stocks[b].price - G.stocks[a].price);
      for (const i of order) {
        if (p.cash >= need) break;
        while (p.stocks[i] > 0 && p.cash < need) {
          p.stocks[i]--; p.cash += G.stocks[i].price;
        }
      }
    }
    return p.cash >= need;
  };

  E.bankrupt = function (p) {
    p.bankrupt = true;
    E.addLog(`💀 ${p.name} 파산! 보유 자산이 모두 정리되었습니다.`, 'bad');
    p.cash = 0; p.deposit = 0; p.loan = 0; p.stocks = KO.STOCKS.map(() => 0);
    p.jail = 0; p.hospital = 0; p.sleep = 0; p.slow = 0; p.bomb = null;
    for (const x of G.props) if (x.owner === p.id) { x.owner = null; x.floors = 0; x.level = 0; x.facility = null; x.chain = false; }
    if (p.god != null) { const e = G.gods.find((g) => g.uid === p.god); if (e) { e.holder = null; e.tile = p.pos; } p.god = null; }
    p.points = 0;
  };

  // amount를 payer가 toPid(없으면 은행)에게 지불. 부족분은 예금·주식 자동 정리 후 파산.
  E.payMoney = function (payer, amount, toPid, reason) {
    amount = Math.round(amount);
    if (!(amount > 0)) return { paid: 0, bankrupt: false };
    if (!E.raiseCash(payer, amount)) {
      const paid = payer.cash;
      payer.cash = 0;
      if (toPid != null && G.players[toPid] && !G.players[toPid].bankrupt) G.players[toPid].cash += paid;
      E.addLog(`${payer.name} ${reason || '지불'} ${fmt(amount)} — 자금 부족으로 파산!`, 'bad');
      E.bankrupt(payer);
      return { paid, bankrupt: true };
    }
    payer.cash -= amount;
    if (toPid != null && G.players[toPid] && !G.players[toPid].bankrupt) G.players[toPid].cash += amount;
    E.addLog(`${payer.name} ${reason || '지불'} ${fmt(amount)}${toPid != null ? ' → ' + G.players[toPid].name : ''}`, 'normal');
    return { paid: amount, bankrupt: false };
  };
  E.giveMoney = function (p, amount, reason) {
    amount = Math.round(amount);
    if (amount === 0) return;
    p.cash += amount;
    if (reason) { if (amount > 0) E.addLog(`${p.name} ${reason} +${fmt(amount)}`, 'good'); }
  };

  // ---------------- 통행료 ----------------
  E.landPrice = function (p, pid) {
    const def = KO.PROPS[pid];
    const g = E.godDefOf(p);
    if (g && g.id === 'daebok') return 0;
    if (g && g.id === 'sobok') return Math.round(def.price * 0.5 / 10000) * 10000;
    return def.price;
  };

  E.computeToll = function (payer, prop, opts) {
    opts = opts || {};
    const def = KO.PROPS[prop.id];
    const owner = G.players[prop.owner];
    const infl = E.inflation();
    const parts = [];
    if (!def.big) {
      const f = Math.max(1, prop.floors);
      let base = def.toll * f;
      parts.push(`${f}층 × ${fmt(def.toll)}`);
      if (prop.chain) {
        const chainCount = G.props.filter((x) => x.chain && x.owner === prop.owner).length;
        const others = G.props.filter((x) => x.chain && x.owner === prop.owner && x.id !== prop.id).reduce((s, x) => s + KO.PROPS[x.id].toll * Math.max(1, x.floors), 0);
        const bonus = Math.round(others * 0.25);
        base += bonus;
        parts.push(`전국 체인점 ${chainCount}곳 합산${bonus > 0 ? ' +' + fmt(bonus) : ''}`);
      } else {
        const same = G.props.filter((x) => !KO.PROPS[x.id].big && KO.PROPS[x.id].region === def.region && x.owner === prop.owner && x.id !== prop.id);
        const others = same.reduce((s, x) => s + KO.PROPS[x.id].toll * Math.max(1, x.floors), 0);
        const bonus = Math.round(others * 0.25);
        base += bonus;
        if (bonus > 0) parts.push(`${KO.REGIONS[def.region].name} 연쇄 합산 +${fmt(bonus)}`);
      }
      var baseToll = base;
      var extra = 0;
    } else {
      const lvl = prop.level || 1;
      let base = def.toll;
      if (prop.facility === 'park') {
        return { amount: 0, base: 0, infl, godMul: 1, parts: ['공원 — 통행료 없음'], ownerId: prop.owner, park: true };
      } else if (prop.facility === 'mall') {
        const r = opts.roulette || rndInt(1, 3);
        base = Math.round(def.toll * (1 + 0.35 * lvl) * r);
        parts.push(`쇼핑몰 ${lvl}단계 룰렛 소비배수 ×${r}`);
      } else if (prop.facility === 'gas') {
        const veh = payer.vehicle.moto || payer.vehicle.car;
        base = Math.round(def.toll * (1 + 0.3 * lvl) * (veh ? 1.5 : 1));
        parts.push(`주유소 ${lvl}단계${veh ? ' · 차량 보유 할증 ×1.5' : ''}`);
      } else if (prop.facility === 'lab') {
        base = Math.round(def.toll * (1 + 0.3 * lvl));
        parts.push(`연구소 ${lvl}단계`);
      } else {
        base = Math.round(def.toll * (1.5 + 0.5 * lvl));
        parts.push(`호텔 ${lvl}성 ×${(1.5 + 0.5 * lvl).toFixed(1)}`);
      }
      var baseToll = base;
      var extra = 0;
    }
    // 신(神) 보정
    const g = E.godDefOf(payer);
    let godMul = 1;
    if (g) {
      if (g.id === 'daejae') { godMul = 0; parts.push('대재신: 통행료 100% 면제'); }
      else if (g.id === 'sojae') { godMul = 0.5; parts.push('소재신: 통행료 50% 면제'); }
      else if (g.id === 'daegung') { godMul = 2; parts.push('대궁신: 통행료 2배 할증'); }
      else if (g.id === 'sogung') { godMul = 1.5; parts.push('소궁신: 통행료 1.5배 할증'); }
    }
    const raw = baseToll * infl * godMul;
    const amount = Math.round(raw / 1000) * 1000;
    parts.push(`물가 ×${infl.toFixed(2)}`);
    return { amount, base: baseToll, infl, godMul, parts, ownerId: prop.owner, park: false };
  };

  // ---------------- 매입 / 증축 / 개조 ----------------
  E.buyProp = function (p, pid, facilityId) {
    const prop = G.props[pid], def = KO.PROPS[pid];
    if (prop.owner !== null) return { ok: false, msg: '이미 주인이 있는 땅입니다.' };
    const g = E.godDefOf(p);
    if (g && (g.id === 'daesoe' || g.id === 'sosoe')) return { ok: false, msg: `${g.name} 빙의 중에는 땅을 살 수 없습니다.` };
    const price = E.landPrice(p, pid);
    if (p.cash < price) return { ok: false, msg: '현금이 부족합니다.' };
    p.cash -= price;
    prop.owner = p.id;
    if (def.big) {
      prop.facility = facilityId && KO.FACILITIES[facilityId] ? facilityId : 'hotel';
      prop.level = 1; prop.floors = 0;
      E.addLog(`🏗️ ${p.name} ${def.city} 대형 토지 매입 (${KO.FACILITIES[prop.facility].name}) ${fmt(price)}${price === 0 ? ' · 대복신 무료!' : ''}`, 'good');
    } else {
      prop.floors = 1; prop.facility = null; prop.level = 0;
      E.addLog(`🏠 ${p.name} ${def.city} 매입 → 1층 건물 ${fmt(price)}${price === 0 ? ' · 대복신 무료!' : ''}`, 'good');
    }
    return { ok: true, msg: `${def.city} 매입 완료!` };
  };

  E.upgradeProp = function (p, pid, free) {
    const prop = G.props[pid], def = KO.PROPS[pid];
    if (prop.owner !== p.id) return { ok: false, msg: '내 땅이 아닙니다.' };
    const g = E.godDefOf(p);
    if (g && (g.id === 'daesoe' || g.id === 'sosoe')) return { ok: false, msg: `${g.name} 빙의 중에는 투자할 수 없습니다.` };
    const cost = free || (g && (g.id === 'sobok' || g.id === 'daebok')) ? 0 : def.buildCost;
    if (!def.big) {
      if (prop.floors >= 5) return { ok: false, msg: '소형 토지는 최대 5층까지 증축할 수 있습니다.' };
      if (p.cash < cost) return { ok: false, msg: '증축 비용이 부족합니다.' };
      p.cash -= cost; prop.floors++;
      E.addLog(`🏗️ ${p.name} ${def.city} ${prop.floors}층 증축${cost === 0 ? ' (무료!)' : ' ' + fmt(cost)}`, 'good');
      return { ok: true, msg: `${def.city} ${prop.floors}층 완성!` };
    } else {
      if (prop.level >= 3) return { ok: false, msg: '대형 시설은 최대 3단계까지 확장됩니다.' };
      if (p.cash < cost) return { ok: false, msg: '확장 비용이 부족합니다.' };
      p.cash -= cost; prop.level++;
      E.addLog(`🏗️ ${p.name} ${def.city} ${KO.FACILITIES[prop.facility].name} ${prop.level}단계로 확장${cost === 0 ? ' (무료!)' : ' ' + fmt(cost)}`, 'good');
      return { ok: true, msg: `${def.city} ${KO.FACILITIES[prop.facility].name} ${prop.level}단계!` };
    }
  };

  E.remodelProp = function (p, pid) {
    const prop = G.props[pid], def = KO.PROPS[pid];
    if (prop.owner !== p.id || def.big || prop.chain) return false;
    prop.chain = true;
    E.addLog(`🏪 ${p.name} ${def.city} → 체인점(편의점) 개조! 전국 체인점 합산 통행료 적용`, 'good');
    return true;
  };

  // ---------------- 신(神) ----------------
  E.possessGod = function (p, entity) {
    if (!p || p.bankrupt || p.god != null) return false;
    const gd = KO.godDef(entity.gid);
    entity.holder = p.id; entity.tile = null; entity.turnsLeft = KO.GOD_TURNS;
    p.god = entity.uid;
    E.addLog(`✨ ${gd.name}이(가) ${p.name}에게 빙의! (${KO.GOD_TURNS}일간) — ${gd.desc}`, gd.kind === 'good' ? 'good' : 'bad');
    const infl = E.inflation();
    if (entity.gid === 'daejae') E.giveMoney(p, Math.round(1000000 * infl / 10000) * 10000, '대재신 보너스');
    else if (entity.gid === 'sojae') E.giveMoney(p, Math.round(300000 * infl / 10000) * 10000, '소재신 선물');
    else if (entity.gid === 'daebok') { E.giveCardRandom(p, 2); }
    else if (entity.gid === 'sobok') { E.giveCardRandom(p, 1); E.giveMoney(p, Math.round(200000 * infl / 10000) * 10000, '소복신 선물'); }
    else if (entity.gid === 'daegung') E.payMoney(p, Math.round(500000 * infl / 10000) * 10000, null, '대궁신 손실');
    else if (entity.gid === 'sogung') E.payMoney(p, Math.round(200000 * infl / 10000) * 10000, null, '소궁신 손실');
    else if (entity.gid === 'daesoe' || entity.gid === 'sosoe') { if (E.loseRandomCard(p)) E.addLog(`🃏 ${p.name} 카드 1장 분실`, 'bad'); }
    return true;
  };
  E.releaseGod = function (p, silent) {
    if (p.god == null) return null;
    const e = E.getGod(p); if (!e) { p.god = null; return null; }
    const gd = KO.godDef(e.gid);
    p.god = null; e.holder = null; e.turnsLeft = 0; e.tile = p.pos;
    if (!silent) E.addLog(`${gd.name}이(가) ${p.name} 곁을 떠났습니다.`, 'info');
    return gd;
  };
  E.summonGod = function (p, gid) {
    const gd = KO.godDef(gid);
    let e = G.gods.find((g) => g.gid === gid);
    if (!e) {
      e = { uid: G.seq++, gid, holder: null, tile: null, turnsLeft: 0 };
      G.gods.push(e);
    }
    if (e.holder != null && e.holder !== p.id) {
      const prev = G.players[e.holder];
      prev.god = null;
      e.holder = null;
    }
    if (p.god != null && p.god !== e.uid) E.releaseGod(p, true);
    if (e.holder === p.id) { e.turnsLeft = KO.GOD_TURNS; return true; }
    return E.possessGod(p, e);
  };
  E.summonRandomGood = function (p) {
    const goods = KO.GODS.filter((g) => g.kind === 'good').map((g) => g.id);
    const gid = goods[rnd(goods.length)];
    E.summonGod(p, gid);
    return gid;
  };
  E.loseRandomCard = function (p) {
    const ids = Object.keys(p.cards).filter((k) => p.cards[k] > 0);
    if (!ids.length) return false;
    const id = ids[rnd(ids.length)];
    E.consumeCard(p, id);
    return true;
  };
  E.giveCardRandom = function (p, n) {
    for (let i = 0; i < n; i++) {
      const c = KO.CARDS[rnd(KO.CARDS.length)];
      E.addCard(p, c.id);
      E.addLog(`🎴 ${p.name} ${c.name} 획득`, 'good');
    }
  };
  E.giveItemRandom = function (p) {
    const it = KO.ITEMS[rnd(KO.ITEMS.length)];
    E.addItem(p, it.id);
    E.addLog(`🧰 ${p.name} ${it.name} 획득`, 'good');
    return it;
  };

  // 하루가 지날 때: 신 이동/출몰
  E.godsDaily = function () {
    // 이동
    for (const e of G.gods) {
      if (e.holder != null) continue;
      e.tile = (e.tile + rndInt(1, 3)) % KO.CELLS;
      const at = E.alive().find((p) => p.pos === e.tile && p.god == null);
      if (at) E.possessGod(at, e);
    }
    // 출몰
    const freeCount = G.gods.filter((g) => g.holder == null).length;
    if (freeCount < 3 && Math.random() < 0.42) {
      const activeIds = new Set(G.gods.map((g) => g.gid));
      const pool = KO.GODS.filter((g) => !activeIds.has(g.id));
      if (pool.length) {
        const gd = pool[rnd(pool.length)];
        const e = { uid: G.seq++, gid: gd.id, holder: null, tile: 1 + rnd(KO.CELLS - 1), turnsLeft: 0 };
        G.gods.push(e);
        E.addLog(`${gd.kind === 'good' ? '🍀' : '☠️'} ${gd.name}이(가) 맵 ${e.tile}번 칸에 출몰!`, gd.kind === 'good' ? 'good' : 'bad');
        const at = E.alive().find((p) => p.pos === e.tile && p.god == null);
        if (at) E.possessGod(at, e);
      }
    }
  };

  // ---------------- 이동 중 통과 처리 ----------------
  E.onPassTile = function (p, idx) {
    const ev = [];
    if (idx === 0) {
      const sal = E.salaryAmount();
      p.cash += sal; p.laps++;
      E.addLog(`💰 ${p.name} 시작점 통과 — 월급 ${fmt(sal)}`, 'good');
      ev.push({ text: `+${fmt(sal)}`, kind: 'gain', xy: [idx] });
    }
    const prop = E.propOfTile(idx);
    const g = E.getGod(p);
    if (prop && prop.owner === p.id) {
      const def = KO.PROPS[prop.id];
      if (g && (g.gid === 'angel' || g.gid === 'daebok')) {
        if (!def.big && prop.floors < 5) { prop.floors++; E.addLog(`😇 ${p.name} ${def.city} 천사 증축 → ${prop.floors}층`, 'good'); ev.push({ text: '천사 +1층', kind: 'gain', xy: [idx] }); }
        else if (def.big && prop.level < 3) { prop.level++; E.addLog(`😇 ${p.name} ${def.city} ${KO.FACILITIES[prop.facility].name} ${prop.level}단계`, 'good'); ev.push({ text: '천사 +1단계', kind: 'gain', xy: [idx] }); }
      } else if (g && g.gid === 'devil') {
        if (!def.big && prop.floors > 1) { prop.floors--; E.addLog(`😈 악마가 ${p.name} ${def.city} 건물 1층 파괴 → ${prop.floors}층`, 'bad'); ev.push({ text: '악마 -1층', kind: 'loss', xy: [idx] }); }
        else if (def.big && prop.level > 1) { prop.level--; E.addLog(`😈 악마가 ${p.name} ${def.city} 시설 1단계 파괴`, 'bad'); ev.push({ text: '악마 -1단계', kind: 'loss', xy: [idx] }); }
      }
    }
    // 사신 떠넘기기: 사신 빙의자가 있는 칸을 다른 사람이 지나가면
    const sasin = G.gods.find((e) => e.gid === 'sasin' && e.holder != null && e.holder !== p.id);
    if (sasin && G.players[sasin.holder].pos === idx && p.god == null && Math.random() < 0.5) {
      const prev = G.players[sasin.holder];
      prev.god = null; sasin.holder = null;
      E.possessGod(p, sasin);
      ev.push({ text: '사신 떠넘김!', kind: 'loss', xy: [idx] });
    }
    // 맵 위 신 빙의
    const freeGod = G.gods.find((e) => e.holder == null && e.tile === idx);
    if (freeGod && p.god == null) {
      E.possessGod(p, freeGod);
      ev.push({ text: KO.godDef(freeGod.gid).name + ' 빙의!', kind: KO.godDef(freeGod.gid).kind === 'good' ? 'gain' : 'loss', xy: [idx] });
    }
    return ev;
  };

  // ---------------- 착지 처리 ----------------
  // 반환: {kind:'done', ...} 또는 UI 상호작용이 필요한 prompt
  E.resolveLanding = function (p) {
    const idx = p.pos, tile = KO.TILES[idx];
    // 장애물
    const hzIdx = G.hazards.findIndex((h) => h.tile === idx);
    if (hzIdx >= 0) {
      const hz = G.hazards[hzIdx];
      G.hazards.splice(hzIdx, 1);
      const infl = E.inflation();
      if (hz.type === 'barrier') {
        const fine = Math.round(300000 * infl / 10000) * 10000;
        E.payMoney(p, fine, hz.owner, '바리케이드 벌금');
        return { kind: 'done', title: '🚧 바리케이드!', text: `${p.name}이(가) 바리케이드를 밟고 이동 정지! 벌금 ${fmt(fine)} → ${G.players[hz.owner].name}`, tone: 'bad' };
      } else {
        const days = rndInt(2, 4) + (E.godDefOf(p) && E.godDefOf(p).id === 'sasin' ? 2 : 0);
        if (E.godDefOf(p) && E.godDefOf(p).id === 'angel') {
          return { kind: 'done', title: '😇 천사의 가호', text: '지뢰가 폭발했지만 천사의 가호로 무사히 넘어갔습니다!', tone: 'good' };
        }
        p.hospital = Math.max(p.hospital, days);
        E.addLog(`💥 ${p.name} 지뢰 폭발! 병원 ${days}일 입원`, 'bad');
        return { kind: 'done', title: '💥 지뢰 폭발!', text: `${p.name}이(가) 병원에 ${days}일 입원합니다.`, tone: 'bad' };
      }
    }

    if (tile.t === 'prop') {
      const prop = G.props[tile.pid], def = KO.PROPS[tile.pid];
      const god = E.godDefOf(p);
      // 토지신: 빈 땅·상대 소형 땅 즉시 흡수
      if (god && god.id === 'toji' && !def.big && prop.owner !== p.id) {
        const prevOwner = prop.owner;
        prop.owner = p.id; prop.chain = false; if (prop.floors < 1) prop.floors = 1;
        E.addLog(`🌱 토지신! ${p.name} ${def.city}을(를) 즉시 흡수${prevOwner != null ? ' (' + G.players[prevOwner].name + ' 땅 강탈)' : ''}`, 'good');
        return { kind: 'done', title: '🌱 토지신 강림', text: `${def.city}이(가) ${p.name}의 땅이 되었습니다!`, tone: 'good' };
      }
      if (prop.owner === null) {
        if (god && (god.id === 'daesoe' || god.id === 'sosoe')) {
          return { kind: 'done', title: '☠️ ' + god.name, text: `${god.name}의 기운으로 땅을 매입하지 못했습니다.`, tone: 'bad' };
        }
        return { kind: 'buy', pid: prop.id };
      }
      if (prop.owner === p.id) {
        return { kind: 'own', pid: prop.id };
      }
      // 통행료
      const t = E.computeToll(p, prop);
      if (t.park) {
        p.points += 100;
        E.addLog(`🌳 ${p.name} ${def.city} 공원에서 휴식 (+100P)`, 'good');
        return { kind: 'done', title: '🌳 공원 휴식', text: `${def.city} 공원에서 쉬어가며 100P를 받았습니다.`, tone: 'good' };
      }
      // 연구소: 주인에게 고급 아이템 제작
      if (def.big && prop.facility === 'lab') {
        const owner = G.players[prop.owner];
        if (owner && !owner.bankrupt) { const it = KO.ITEMS[rnd(KO.ITEMS.length)]; E.addItem(owner, it.id); E.addLog(`🔬 연구소: ${owner.name} ${it.name} 제작`, 'normal'); }
      }
      return { kind: 'toll', pid: prop.id, toll: t };
    }

    // 특수 칸
    switch (tile.kind) {
      case 'start': {
        p.points += 500;
        E.addLog(`🏁 ${p.name} 시작점 정착 보너스 +500P`, 'good');
        return { kind: 'done', title: '🚩 시작점', text: `정착 보너스로 500P를 받았습니다. (월급은 이미 지급)`, tone: 'good' };
      }
      case 'bank': return { kind: 'bank' };
      case 'dept': {
        let giftMsg = '';
        if (E.isMajor(p, 'dept')) {
          if (Math.random() < 0.5) { E.giveCardRandom(p, 1); giftMsg = '👑 신세계 대주주 무료 선물: 카드 1장!'; }
          else { const it = E.giveItemRandom(p); giftMsg = `👑 신세계 대주주 무료 선물: ${it.name}!`; }
        }
        return { kind: 'dept', giftMsg };
      }
      case 'insurance': return { kind: 'insurance' };
      case 'jail': {
        if (E.godDefOf(p) && E.godDefOf(p).id === 'angel') {
          E.addLog(`😇 천사의 가호로 ${p.name} 교도소 면제!`, 'good');
          return { kind: 'done', title: '😇 천사의 가호', text: '감옥에 가지 않고 무사히 지나갑니다.', tone: 'good' };
        }
        return { kind: 'jail' };
      }
      case 'hospital': {
        if (E.godDefOf(p) && E.godDefOf(p).id === 'angel') {
          E.addLog(`😇 천사의 가호로 ${p.name} 병원 면제!`, 'good');
          return { kind: 'done', title: '😇 천사의 가호', text: '병원에 가지 않고 무사히 지나갑니다.', tone: 'good' };
        }
        return { kind: 'hospital' };
      }
      case 'magic': return E.applyMagic(p);
      case 'lotto': {
        const infl = E.inflation();
        if (G.lotto.tickets[p.id].length >= 3) {
          return { kind: 'done', title: '🎰 로또', text: '이번 달 로또 티켓은 이미 3장을 받았습니다. 추첨은 매월 15일!', tone: 'normal' };
        }
        const num = rndInt(1, KO.LOTTO_MAX);
        G.lotto.tickets[p.id].push(num);
        const cost = Math.round((KO.LOTTO_TICKET_COST * infl) / 10000) * 10000;
        G.lotto.pot += cost;
        E.addLog(`🎰 ${p.name} 로또 티켓 ${num}번 발급 (당첨금 풀 ${fmt(G.lotto.pot)})`, 'good');
        return { kind: 'done', title: '🎰 로또 티켓', text: `번호 ${num}번을 받았습니다! 매월 15일 추첨 · 현재 당첨금 풀 ${fmt(G.lotto.pot)}`, tone: 'good' };
      }
      case 'treasure': {
        p.points += 500;
        E.addLog(`💎 ${p.name} 보물상자에서 500P 획득!`, 'good');
        return { kind: 'done', title: '💎 보물상자', text: '점권 500P를 획득했습니다!', tone: 'good' };
      }
      case 'gift': {
        if (Math.random() < 0.5) { const c = KO.CARDS[rnd(KO.CARDS.length)]; E.addCard(p, c.id); E.addLog(`🎁 ${p.name} 선물상자에서 ${c.name} 획득`, 'good'); return { kind: 'done', title: '🎁 선물상자', text: `${c.name}을(를) 획득했습니다!`, tone: 'good' }; }
        const it = KO.ITEMS[rnd(KO.ITEMS.length)]; E.addItem(p, it.id); E.addLog(`🎁 ${p.name} 선물상자에서 ${it.name} 획득`, 'good');
        return { kind: 'done', title: '🎁 선물상자', text: `${it.name}을(를) 획득했습니다!`, tone: 'good' };
      }
      case 'news': return E.applyNews(p);
      case 'fate': return E.applyFate(p);
      default: return { kind: 'done', title: KO.SPECIAL[tile.kind].name, text: KO.SPECIAL[tile.kind].desc, tone: 'normal' };
    }
  };

  // 감옥/병원 적용
  E.applyJail = function (p, min, max) {
    const g = E.godDefOf(p);
    if (g && g.id === 'angel') { E.addLog(`😇 천사의 가호로 ${p.name} 수감 면제!`, 'good'); return 0; }
    let days = rndInt(min || 3, max || 5);
    if (g && g.id === 'sasin') days += 2;
    p.jail = Math.max(p.jail, days);
    E.addLog(`🚓 ${p.name} 교도소 수감 (${days}일)`, 'bad');
    return days;
  };
  E.applyHospital = function (p, min, max) {
    const g = E.godDefOf(p);
    if (g && g.id === 'angel') { E.addLog(`😇 천사의 가호로 ${p.name} 입원 면제!`, 'good'); return 0; }
    let days = rndInt(min || 3, max || 5);
    if (g && g.id === 'sasin') days += 2;
    p.hospital = Math.max(p.hospital, days);
    E.addLog(`🏥 ${p.name} 병원 입원 (${days}일)`, 'bad');
    return days;
  };

  // ---------------- 이벤트: 마법의 집 / 뉴스 / 운명 ----------------
  E.applyMagic = function (p) {
    const alive = E.alive();
    const others = alive.filter((x) => x.id !== p.id);
    const ranked = [...alive].sort((a, b) => E.totalAssets(b) - E.totalAssets(a));
    const richest = ranked[0], poorest = ranked[ranked.length - 1];
    const infl = E.inflation();
    const evs = [];
    evs.push({
      title: '🪄 마법의 집 — 부자 구제',
      run: () => {
        if (richest.id === p.id) { const loss = Math.round(p.cash * 0.1 / 10000) * 10000; E.payMoney(p, loss, null, '마법의 집(최고 부자 몰수)'); return { text: `가장 부유한 당신이 10%(${fmt(loss)})를 몰수당했습니다.`, tone: 'bad' }; }
        const loss = Math.min(richest.cash, Math.round(richest.cash * 0.1 / 10000) * 10000); E.payMoney(richest, loss, p.id, '마법의 집 부자 구제');
        return { text: `부자 ${richest.name}의 현금 10%(${fmt(loss)})가 ${p.name}에게 이전되었습니다!`, tone: 'good' };
      },
    });
    evs.push({
      title: '🪄 마법의 집 — 가난한 자의 행운',
      run: () => {
        const amt = Math.round(500000 * infl / 10000) * 10000;
        if (poorest.id === p.id) { E.giveMoney(p, amt, '마법의 집 행운'); return { text: `가장 가난한 당신에게 행운이! ${fmt(amt)} 획득`, tone: 'good' }; }
        E.giveMoney(poorest, amt, '마법의 집 구제'); return { text: `가장 가난한 ${poorest.name}에게 ${fmt(amt)}가 지급되었습니다.`, tone: 'normal' };
      },
    });
    evs.push({
      title: '🪄 마법의 집 — 신의 장난',
      run: () => {
        const tgt = others.length ? others[rnd(others.length)] : p;
        E.summonRandomGood(tgt); return { text: `${tgt.name}에게 길신이 빙의했습니다!`, tone: 'normal' };
      },
    });
    evs.push({
      title: '🪄 마법의 집 — 건물의 요정',
      run: () => {
        const mine = E.propsOf(p).filter((x) => (KO.PROPS[x.id].big ? x.level < 3 : x.floors < 5));
        if (!mine.length) { const amt = Math.round(300000 * infl / 10000) * 10000; E.giveMoney(p, amt, '마법의 집 위로금'); return { text: `증축할 땅이 없어 위로금 ${fmt(amt)}을 받았습니다.`, tone: 'normal' }; }
        const x = mine[rnd(mine.length)]; x.floors < 5 && !KO.PROPS[x.id].big ? x.floors++ : x.level++;
        E.addLog(`🪄 마법의 집: ${p.name} ${KO.PROPS[x.id].city} 자동 증축`, 'good');
        return { text: `${KO.PROPS[x.id].city}이(가) 한 단계 성장했습니다!`, tone: 'good' };
      },
    });
    evs.push({
      title: '🪄 마법의 집 — 세금 고지서',
      run: () => { const amt = Math.round(p.cash * 0.05 / 10000) * 10000; E.payMoney(p, amt, null, '마법의 집 세금'); return { text: `현금의 5%(${fmt(amt)})를 세금으로 냈습니다.`, tone: 'bad' }; },
    });
    evs.push({
      title: '🪄 마법의 집 — 카드 뽑기',
      run: () => { const c = KO.CARDS[rnd(KO.CARDS.length)]; E.addCard(p, c.id); E.addLog(`🪄 마법의 집: ${p.name} ${c.name} 획득`, 'good'); return { text: `${c.name} 카드를 받았습니다!`, tone: 'good' }; },
    });
    evs.push({
      title: '🪄 마법의 집 — 지뢰 제거',
      run: () => {
        if (p.god != null) { const gd = E.releaseGod(p); return { text: `${gd.name}이(가) 쫓겨났습니다.`, tone: 'good' }; }
        const amt = Math.round(150000 * infl / 10000) * 10000; E.giveMoney(p, amt, '마법의 집 선물'); return { text: `잠시 휴식하며 ${fmt(amt)}을 받았습니다.`, tone: 'normal' };
      },
    });
    const ev = evs[rnd(evs.length)];
    const res = ev.run();
    return { kind: 'done', title: ev.title, text: res.text, tone: res.tone };
  };

  const NEWS_EVENTS = [
    { t: '📰 공시지가 상승', run: (p, infl) => { const amt = Math.round(300000 * infl / 10000) * 10000; E.giveMoney(p, amt, '뉴스: 공시지가 상승 보상'); return { text: `보유 토지 가치 상승! ${fmt(amt)} 보상`, tone: 'good' }; } },
    { t: '📰 재산세 부과', run: (p) => { const amt = Math.round(p.cash * 0.08 / 10000) * 10000; E.payMoney(p, amt, null, '뉴스: 재산세'); return { text: `재산세 ${fmt(amt)} 납부`, tone: 'bad' }; } },
    { t: '📰 주가 조작 적발', run: (p) => { let qty = 0; for (let i = 0; i < 10; i++) qty += p.stocks[i]; if (!qty) return { text: '보유 주식이 없어 무사히 넘어갑니다.', tone: 'normal' }; const amt = Math.round(300000 * E.inflation() / 10000) * 10000; E.payMoney(p, amt, null, '뉴스: 과태료'); return { text: `과태료 ${fmt(amt)} 부과`, tone: 'bad' }; } },
    { t: '📰 복권 당첨 소식', run: (p, infl) => { const amt = Math.round(500000 * infl / 10000) * 10000; E.giveMoney(p, amt, '뉴스: 행운'); return { text: `행운의 ${fmt(amt)} 획득!`, tone: 'good' }; } },
    { t: '📰 교통사고', run: (p) => { const d = E.applyHospital(p, 1, 2); return { text: d ? `교통사고로 ${d}일 입원!` : '천사의 가호로 무사합니다.', tone: 'bad' }; } },
    { t: '📰 세무조사', run: (p) => { const amt = Math.round(p.cash * 0.05 / 10000) * 10000; E.payMoney(p, amt, null, '뉴스: 세무조사'); return { text: `세무조사로 ${fmt(amt)} 추징`, tone: 'bad' }; } },
    { t: '📰 국민 지원금', run: (p, infl) => { const amt = Math.round(400000 * infl / 10000) * 10000; E.giveMoney(p, amt, '뉴스: 국민 지원금'); return { text: `지원금 ${fmt(amt)} 지급!`, tone: 'good' }; } },
    { t: '📰 로또 당첨금 적립', run: (p, infl) => { const amt = Math.round(200000 * infl / 10000) * 10000; G.lotto.pot += amt; return { text: `로또 당첨금 풀이 ${fmt(amt)} 늘었습니다. (현재 ${fmt(G.lotto.pot)})`, tone: 'normal' }; } },
    { t: '📰 스카우트 제의', run: (p) => { const c = KO.CARDS[rnd(KO.CARDS.length)]; E.addCard(p, c.id); return { text: `${c.name} 카드를 받았습니다!`, tone: 'good' }; } },
    { t: '📰 기부 문화 확산', run: (p, infl) => { const amt = Math.round(200000 * infl / 10000) * 10000; E.payMoney(p, amt, null, '뉴스: 기부'); p.points += 100; return { text: `${fmt(amt)} 기부하고 100P를 받았습니다.`, tone: 'normal' }; } },
  ];
  const FATE_EVENTS = [
    { t: '🎲 운명의 수레바퀴', run: (p, infl) => { const amt = Math.round(300000 * infl / 10000) * 10000; E.giveMoney(p, amt, '운명: 행운'); return { text: `수레바퀴가 멈춰 ${fmt(amt)} 획득!`, tone: 'good' }; } },
    { t: '🎲 신의 계시', run: (p) => { const gid = E.summonRandomGood(p); return { text: `${KO.godDef(gid).name}이(가) 빙의했습니다!`, tone: 'good' }; } },
    { t: '🎲 저주받은 날', run: (p, infl) => { const amt = Math.round(250000 * infl / 10000) * 10000; E.payMoney(p, amt, null, '운명: 손실'); return { text: `불운으로 ${fmt(amt)}을 잃었습니다.`, tone: 'bad' }; } },
    { t: '🎲 돌아온 선물', run: (p) => { const it = KO.ITEMS[rnd(KO.ITEMS.length)]; E.addItem(p, it.id); return { text: `${it.name} 아이템을 받았습니다!`, tone: 'good' }; } },
    { t: '🎲 감옥의 그림자', run: (p) => { const d = E.applyJail(p, 1, 2); return { text: d ? `${d}일 수감되었습니다!` : '천사의 가호로 무사합니다.', tone: 'bad' }; } },
    { t: '🎲 부자의 세금', run: (p) => { const amt = Math.round(p.cash * 0.06 / 10000) * 10000; E.payMoney(p, amt, null, '운명: 세금'); return { text: `현금의 6%(${fmt(amt)})를 잃었습니다.`, tone: 'bad' }; } },
    { t: '🎲 잊힌 카드', run: (p) => { if (E.loseRandomCard(p)) return { text: '카드 1장을 잃어버렸습니다.', tone: 'bad' }; const amt = Math.round(150000 * E.inflation() / 10000) * 10000; E.giveMoney(p, amt, '운명: 위로'); return { text: `카드가 없어 위로금 ${fmt(amt)}을 받았습니다.`, tone: 'normal' }; } },
    { t: '🎲 네잎클로버', run: (p) => { p.points += 200; return { text: '네잎클로버 발견! 200P 획득', tone: 'good' }; } },
    { t: '🎲 건물 보수공사', run: (p, infl) => { const amt = Math.round(200000 * infl / 10000) * 10000; const mine = E.propsOf(p); if (!mine.length) return { text: '보유 땅이 없어 해프닝으로 끝났습니다.', tone: 'normal' }; E.payMoney(p, amt, null, '운명: 보수공사'); return { text: `건물 보수공사로 ${fmt(amt)} 지출`, tone: 'bad' }; } },
  ];
  E.applyNews = function (p) {
    const ev = NEWS_EVENTS[rnd(NEWS_EVENTS.length)];
    const res = ev.run(p, E.inflation());
    E.addLog(`📰 ${p.name} — ${ev.t}: ${res.text}`, res.tone === 'bad' ? 'bad' : res.tone === 'good' ? 'good' : 'normal');
    return { kind: 'done', title: ev.t, text: res.text, tone: res.tone };
  };
  E.applyFate = function (p) {
    const ev = FATE_EVENTS[rnd(FATE_EVENTS.length)];
    const res = ev.run(p, E.inflation());
    E.addLog(`${ev.t} — ${p.name}: ${res.text}`, res.tone === 'bad' ? 'bad' : res.tone === 'good' ? 'good' : 'normal');
    return { kind: 'done', title: ev.t, text: res.text, tone: res.tone };
  };

  // ---------------- 은행 / 보험 ----------------
  E.bankAction = function (p, action, amount) {
    amount = Math.round(amount);
    if (!(amount > 0)) return { ok: false, msg: '금액을 입력해 주세요.' };
    const major = E.isMajor(p, 'bank');
    if (action === 'deposit') {
      if (p.cash < amount) return { ok: false, msg: '현금이 부족합니다.' };
      p.cash -= amount; p.deposit += amount;
      E.addLog(`🏦 ${p.name} 예금 ${fmt(amount)}`, 'normal');
      return { ok: true, msg: `예금 ${fmt(amount)} 완료 (월 10% 이자)` };
    } else if (action === 'withdraw') {
      if (p.deposit < amount) return { ok: false, msg: '예금 잔액이 부족합니다.' };
      p.deposit -= amount; p.cash += amount;
      E.addLog(`🏦 ${p.name} 예금 인출 ${fmt(amount)}`, 'normal');
      return { ok: true, msg: `예금 인출 ${fmt(amount)} 완료` };
    } else if (action === 'loan') {
      if (p.loan > 0) return { ok: false, msg: '기존 대출을 먼저 상환해 주세요.' };
      const net = E.totalAssets(p);
      let limit = Math.max(0, Math.round(net * 0.5 / 10000) * 10000);
      if (major) limit *= 2;
      if (amount > limit) return { ok: false, msg: `대출 한도는 ${fmt(limit)}입니다.` };
      p.loan += amount; p.cash += amount;
      E.addLog(`🏦 ${p.name} 대출 ${fmt(amount)}${major ? ' (KB금융 대주주 이자 면제)' : ''}`, 'normal');
      return { ok: true, msg: `대출 ${fmt(amount)} 완료` };
    } else if (action === 'repay') {
      if (p.loan <= 0) return { ok: false, msg: '갚을 대출이 없습니다.' };
      const amt = Math.min(amount, p.loan);
      if (p.cash < amt) return { ok: false, msg: '현금이 부족합니다.' };
      p.cash -= amt; p.loan -= amt;
      E.addLog(`🏦 ${p.name} 대출 상환 ${fmt(amt)}`, 'normal');
      return { ok: true, msg: `대출 상환 ${fmt(amt)} 완료` };
    } else if (action === 'finance') {
      // KB금융 대주주 융통: 다른 플레이어 예금의 20%를 무이자로 융통
      if (!major) return { ok: false, msg: 'KB금융 대주주만 이용할 수 있습니다.' };
      if (p.loan > 0) return { ok: false, msg: '기존 대출을 먼저 상환해 주세요.' };
      const othersDep = G.players.filter((x) => x.id !== p.id && !x.bankrupt).reduce((s, x) => s + x.deposit, 0);
      const lim = Math.round(othersDep * 0.2 / 10000) * 10000;
      if (lim <= 0) return { ok: false, msg: '다른 플레이어의 예금이 없습니다.' };
      const amt = Math.min(amount, lim);
      p.loan += amt; p.cash += amt;
      E.addLog(`👑 ${p.name} KB금융 대주주 융통 ${fmt(amt)} (무이자)`, 'good');
      return { ok: true, msg: `대주주 융통 ${fmt(amt)} 완료` };
    }
    return { ok: false, msg: '알 수 없는 요청' };
  };

  E.buyInsurance = function (p) {
    if (p.insuranceDays > 0) return { ok: false, msg: `이미 보험 가입 중입니다. (${p.insuranceDays}일 남음)` };
    const major = E.isMajor(p, 'insure');
    const cost = major ? 0 : Math.round((KO.INSURANCE_PREMIUM * E.inflation()) / 10000) * 10000;
    if (p.cash < cost) return { ok: false, msg: '보험료가 부족합니다.' };
    p.cash -= cost; p.insuranceDays = KO.INSURANCE_DAYS;
    if (cost > 0) { G.insurancePool += cost; }
    E.addLog(`🛡️ ${p.name} 삼성화재 보험 가입${major ? ' (대주주 무료!)' : ' ' + fmt(cost)} · 30일간 입원/수감 보장`, 'good');
    return { ok: true, msg: `보험 가입 완료! 입원·수감 1일당 ${fmt(KO.INSURANCE_PAYOUT * E.inflation())} 지급` };
  };

  // ---------------- 상점 ----------------
  E.buyShop = function (p, id) {
    const it = KO.shopItem(id);
    if (!it) return { ok: false, msg: '상품을 찾을 수 없습니다.' };
    if (it.permanent && E.ownedCardOrItem(p, id) > 0) return { ok: false, msg: '이미 보유 중인 차량입니다.' };
    if (p.points < it.price) return { ok: false, msg: '점권(P)이 부족합니다.' };
    p.points -= it.price;
    if (it.cat === 'item') { E.addItem(p, id); } else { E.addCard(p, id); }
    E.addLog(`🛍️ ${p.name} ${it.name} 구매 (${it.price}P)`, 'normal');
    return { ok: true, msg: `${it.name} 구매 완료!` };
  };

  // ---------------- 카드/아이템 사용 ----------------
  E.useCard = function (p, id, params) {
    params = params || {};
    const def = KO.shopItem(id);
    if (!def || (p.cards[id] || 0) <= 0) return { ok: false, msg: '보유한 카드가 없습니다.' };
    if (id === 'free') return { ok: false, msg: '무료카드는 통행료를 낼 때 자동으로 사용할 수 있습니다.' };
    if (id === 'pardon') {
      if (p.jail > 0) { p.jail = 0; E.consumeCard(p, id); E.addLog(`🕊️ ${p.name} 면죄카드로 교도소 즉시 출소!`, 'good'); return { ok: true, msg: '면죄카드로 즉시 출소했습니다!' }; }
      if (p.hospital > 0) { p.hospital = 0; E.consumeCard(p, id); E.addLog(`🕊️ ${p.name} 면죄카드로 병원 즉시 퇴원!`, 'good'); return { ok: true, msg: '면죄카드로 병원에서 나왔습니다!' }; }
      return { ok: false, msg: '지금은 면죄카드를 쓸 상황이 아닙니다. (감옥·병원 또는 통행료 납부 시 사용)' };
    }
    if (id === 'expel_god') {
      if (p.god == null) return { ok: false, msg: '빙의한 신이 없습니다.' };
      const gd = E.godDefOf(p);
      if (gd.id === 'sasin' && Math.random() < 0.5) {
        E.consumeCard(p, id); E.addLog(`🧹 신쫓기 실패! 사신이 떠나지 않았습니다.`, 'bad');
        return { ok: true, msg: '사신이 버텼습니다! 신쫓기 실패…', noSave: true };
      }
      E.consumeCard(p, id); E.releaseGod(p);
      return { ok: true, msg: `${gd.name}을(를) 쫓아냈습니다!` };
    }
    if (id === 'red' || id === 'black') {
      const idx = params.stockIdx;
      if (idx == null) return { ok: false, msg: '대상 종목을 선택해 주세요.' };
      const st = G.stocks[idx];
      E.consumeCard(p, id);
      if (id === 'red') { st.price = Math.round(st.price * 1.3 / 50) * 50; st.limit = 'up'; }
      else { st.price = Math.round(st.price * 0.7 / 50) * 50; st.limit = 'down'; }
      st.hist.push(st.price); if (st.hist.length > 24) st.hist.shift();
      E.addLog(`${id === 'red' ? '🟥 레드카드' : '⬛ 블랙카드'} — ${p.name} ${KO.STOCKS[idx].name} ${id === 'red' ? '상한가(+30%)' : '하한가(-30%)'} 강제!`, id === 'red' ? 'good' : 'bad');
      return { ok: true, msg: `${KO.STOCKS[idx].name} ${id === 'red' ? '상한가' : '하한가'} 적용!` };
    }
    if (id === 'equal_rich') {
      const alive = E.alive();
      const pool = alive.reduce((s, x) => s + x.cash, 0);
      const share = Math.floor(pool / alive.length / 1000) * 1000;
      alive.forEach((x) => { x.cash = share; });
      E.consumeCard(p, id);
      E.addLog(`⚖️ 균부카드 — 전원 현금 ${fmt(share)}으로 균등 분배`, 'normal');
      return { ok: true, msg: `전원 현금이 ${fmt(share)}으로 균등해졌습니다.` };
    }
    if (id === 'equal_poor') {
      const alive = E.alive();
      let remain = 0;
      alive.forEach((x) => { x.cash = Math.floor(x.cash * 0.7 / 1000) * 1000; remain += x.cash; });
      const share = Math.floor(remain / alive.length / 1000) * 1000;
      alive.forEach((x) => { x.cash = share; });
      E.consumeCard(p, id);
      E.addLog(`📉 균빈카드 — 전원 현금 30% 소각 후 ${fmt(share)}씩 분배`, 'normal');
      return { ok: true, msg: `현금 30%가 소각되고 전원 ${fmt(share)}씩 나눴습니다.` };
    }
    if (id === 'forced_buy') {
      const pid = params.pid;
      if (pid == null) return { ok: false, msg: '대상 토지를 선택해 주세요.' };
      const prop = G.props[pid], def2 = KO.PROPS[pid];
      if (prop.owner == null || prop.owner === p.id) return { ok: false, msg: '상대 소유 토지만 대상입니다.' };
      const price = Math.round(def2.price * 1.5 / 10000) * 10000;
      if (p.cash < price) return { ok: false, msg: `필요 자금: ${fmt(price)} (현금 부족)` };
      const owner = G.players[prop.owner];
      p.cash -= price; owner.cash += price;
      prop.owner = p.id;
      E.consumeCard(p, id);
      E.addLog(`📜 강제매입 — ${p.name} ${def2.city}을(를) ${owner.name}에게서 ${fmt(price)}에 강제 매입!`, 'good');
      return { ok: true, msg: `${def2.city} 강제매입 완료! (${fmt(price)})` };
    }
    if (id === 'swap_land') {
      const a = params.myPid, b = params.theirPid;
      if (a == null || b == null) return { ok: false, msg: '교환할 두 토지를 선택해 주세요.' };
      const pa = G.props[a], pb = G.props[b];
      if (pa.owner !== p.id || pb.owner == null || pb.owner === p.id) return { ok: false, msg: '내 땅 1곳과 상대 땅 1곳을 골라야 합니다.' };
      const o = pb.owner; pa.owner = o; pb.owner = p.id;
      E.consumeCard(p, id);
      E.addLog(`🔄 땅바꾸기 — ${p.name} ${KO.PROPS[a].city} ↔ ${G.players[o].name} ${KO.PROPS[b].city}`, 'good');
      return { ok: true, msg: `${KO.PROPS[a].city}과(와) ${KO.PROPS[b].city}을(를) 교환했습니다!` };
    }
    if (id === 'swap_build') {
      const a = params.myPid, b = params.theirPid;
      if (a == null || b == null) return { ok: false, msg: '교환할 두 토지를 선택해 주세요.' };
      const pa = G.props[a], pb = G.props[b];
      if (pa.owner !== p.id || pb.owner == null || pb.owner === p.id) return { ok: false, msg: '내 땅 1곳과 상대 땅 1곳을 골라야 합니다.' };
      if (KO.PROPS[a].big !== KO.PROPS[b].big) return { ok: false, msg: '소형 토지끼리 또는 대형 토지끼리만 교환할 수 있습니다.' };
      const key = KO.PROPS[a].big ? 'level' : 'floors';
      const tmp = pa[key]; pa[key] = pb[key]; pb[key] = tmp;
      E.consumeCard(p, id);
      E.addLog(`🏗️ 건물바꾸기 — ${p.name} ${KO.PROPS[a].city} ↔ ${KO.PROPS[b].city}`, 'good');
      return { ok: true, msg: `${KO.PROPS[a].city}과(와) ${KO.PROPS[b].city}의 건물을 교환했습니다!` };
    }
    if (id === 'remodel') {
      const pid = params.pid;
      if (pid == null) return { ok: false, msg: '개조할 내 소형 토지를 선택해 주세요.' };
      const prop = G.props[pid], def2 = KO.PROPS[pid];
      if (prop.owner !== p.id || def2.big || prop.chain) return { ok: false, msg: '내 소형 토지(체인점 아님)만 개조할 수 있습니다.' };
      E.consumeCard(p, id); E.remodelProp(p, pid);
      return { ok: true, msg: `${def2.city}을(를) 체인점(편의점)으로 개조했습니다!` };
    }
    if (id === 'angel') {
      E.consumeCard(p, id); E.summonGod(p, 'angel');
      return { ok: true, msg: '천사가 빙의했습니다!' };
    }
    if (id === 'devil') {
      const tgt = G.players[params.targetPid];
      if (!tgt || tgt.bankrupt || tgt.id === p.id) return { ok: false, msg: '대상 상대를 선택해 주세요.' };
      E.consumeCard(p, id); E.summonGod(tgt, 'devil');
      return { ok: true, msg: `${tgt.name}에게 악마가 빙의했습니다!` };
    }
    if (id === 'turtle') {
      const tgt = G.players[params.targetPid];
      if (!tgt || tgt.bankrupt || tgt.id === p.id) return { ok: false, msg: '대상 상대를 선택해 주세요.' };
      E.consumeCard(p, id); tgt.slow = 3;
      E.addLog(`🐢 거북이카드 — ${tgt.name} 3턴 동안 주사위 1칸 고정`, 'bad');
      return { ok: true, msg: `${tgt.name}에게 거북이 저주!` };
    }
    if (id === 'sleep' || id === 'freeze') {
      const tgt = G.players[params.targetPid];
      if (!tgt || tgt.bankrupt || tgt.id === p.id) return { ok: false, msg: '대상 상대를 선택해 주세요.' };
      const d = id === 'freeze' ? 3 : 1;
      E.consumeCard(p, id); tgt.sleep = Math.max(tgt.sleep, d);
      E.addLog(`${id === 'freeze' ? '🧊 동면카드' : '😴 수면카드'} — ${tgt.name} ${d}턴 수면`, 'bad');
      return { ok: true, msg: `${tgt.name}이(가) ${d}턴 동안 잠들었습니다!` };
    }
    if (id === 'trap') {
      const tgt = G.players[params.targetPid];
      if (!tgt || tgt.bankrupt || tgt.id === p.id) return { ok: false, msg: '대상 상대를 선택해 주세요.' };
      if (E.godDefOf(tgt) && E.godDefOf(tgt).id === 'angel') return { ok: false, msg: `${tgt.name}은(는) 천사의 가호로 면제됩니다.` };
      E.consumeCard(p, id);
      const d = E.applyJail(tgt, 3, 5);
      return { ok: true, msg: `${tgt.name}을(를) ${d}일 수감했습니다!` };
    }
    if (id === 'audit') {
      const tgt = G.players[params.targetPid];
      if (!tgt || tgt.bankrupt || tgt.id === p.id) return { ok: false, msg: '대상 상대를 선택해 주세요.' };
      const amt = Math.floor(tgt.cash * 0.2 / 1000) * 1000;
      E.consumeCard(p, id);
      E.payMoney(tgt, amt, p.id, '세무조사 징수');
      return { ok: true, msg: `${tgt.name}에게서 ${fmt(amt)}를 징수했습니다!` };
    }
    if (id === 'summon_god') {
      E.consumeCard(p, id);
      const gid = E.summonRandomGood(p);
      return { ok: true, msg: `${KO.godDef(gid).name}이(가) 빙의했습니다!` };
    }
    return { ok: false, msg: '사용할 수 없는 카드입니다.' };
  };

  E.useItem = function (p, id, params) {
    params = params || {};
    const def = KO.shopItem(id);
    if (!def || (p.items[id] || 0) <= 0) return { ok: false, msg: '보유한 아이템이 없습니다.' };
    if (id === 'moto' || id === 'car') return { ok: false, msg: '보유 중인 차량입니다. 주사위 개수 선택에 자동 적용됩니다.' };
    if (id === 'remote') {
      const steps = params.steps;
      if (!(steps >= 1 && steps <= 6)) return { ok: false, msg: '이동할 칸(1~6)을 선택해 주세요.' };
      E.consumeItem(p, id);
      E.addLog(`🕹️ ${p.name} 리모콘 주사위 — ${steps}칸 이동`, 'normal');
      return { ok: true, msg: `리모콘 주사위로 ${steps}칸 이동!`, moveSteps: steps };
    }
    if (id === 'barrier') {
      const tile = (p.pos + 4) % KO.CELLS;
      if (G.hazards.some((h) => h.tile === tile)) return { ok: false, msg: '이미 장애물이 있는 칸입니다.' };
      E.consumeItem(p, id);
      G.hazards.push({ id: G.seq++, type: 'barrier', tile, owner: p.id });
      E.addLog(`🚧 ${p.name} ${tile}번 칸에 바리케이드 설치 (4칸 앞)`, 'normal');
      return { ok: true, msg: `${tile}번 칸에 바리케이드를 설치했습니다!` };
    }
    if (id === 'mine') {
      const tile = (p.pos + 5) % KO.CELLS;
      if (G.hazards.some((h) => h.tile === tile)) return { ok: false, msg: '이미 장애물이 있는 칸입니다.' };
      E.consumeItem(p, id);
      G.hazards.push({ id: G.seq++, type: 'mine', tile, owner: p.id });
      E.addLog(`💣 ${p.name} ${tile}번 칸에 지뢰 설치 (5칸 앞)`, 'normal');
      return { ok: true, msg: `${tile}번 칸에 지뢰를 설치했습니다!` };
    }
    if (id === 'bomb') {
      const tgt = G.players[params.targetPid];
      if (!tgt || tgt.bankrupt || tgt.id === p.id) return { ok: false, msg: '대상 상대를 선택해 주세요.' };
      if (tgt.bomb) return { ok: false, msg: `${tgt.name}은(는) 이미 폭탄을 달고 있습니다.` };
      E.consumeItem(p, id);
      tgt.bomb = { turns: 3, from: p.id };
      E.addLog(`⏱️ ${p.name} → ${tgt.name} 시한폭탄 부착 (3턴 후 폭발)`, 'bad');
      return { ok: true, msg: `${tgt.name}에게 시한폭탄을 부착했습니다!` };
    }
    if (id === 'missile') {
      const tgt = G.players[params.targetPid];
      if (!tgt || tgt.bankrupt || tgt.id === p.id) return { ok: false, msg: '대상 상대를 선택해 주세요.' };
      E.consumeItem(p, id);
      const targets = E.propsOf(tgt.id).filter((x) => (KO.PROPS[x.id].big ? x.level > 1 : x.floors > 1));
      let msg = `🚀 미사일이 ${tgt.name}을(를) 강타!`;
      if (targets.length) {
        const x = targets[rnd(targets.length)];
        if (KO.PROPS[x.id].big) x.level--; else x.floors--;
        msg += ` ${KO.PROPS[x.id].city} 건물 1단계 파괴!`;
      } else {
        const amt = Math.round(500000 * E.inflation() / 10000) * 10000;
        E.payMoney(tgt, amt, null, '미사일 피해');
        msg += ` 직접 피해 ${fmt(amt)}!`;
      }
      const d = E.applyHospital(tgt, 2, 2);
      if (d) msg += ` (${d}일 입원)`;
      E.addLog(msg, 'bad');
      return { ok: true, msg };
    }
    if (id === 'robot') {
      E.consumeItem(p, id);
      let removed = 0;
      for (let s = 1; s <= 12; s++) {
        const t = (p.pos + s) % KO.CELLS;
        const i = G.hazards.findIndex((h) => h.tile === t);
        if (i >= 0) { G.hazards.splice(i, 1); removed++; }
      }
      let godMsg = '';
      const gd = E.godDefOf(p);
      if (gd && gd.kind === 'bad') {
        if (gd.id === 'sasin' && Math.random() < 0.5) godMsg = ' 사신은 버텼습니다…';
        else { E.releaseGod(p); godMsg = ` ${gd.name}을(를) 쫓아냈습니다!`; }
      }
      E.addLog(`🤖 ${p.name} 청소로봇 — 앞길 장애물 ${removed}개 제거${godMsg}`, 'good');
      return { ok: true, msg: `청소로봇 가동! 장애물 ${removed}개 제거.${godMsg}` };
    }
    if (id === 'worker') {
      const pid = params.pid;
      if (pid == null) return { ok: false, msg: '증축할 내 땅을 선택해 주세요.' };
      const prop = G.props[pid], def2 = KO.PROPS[pid];
      if (prop.owner !== p.id) return { ok: false, msg: '내 땅만 대상입니다.' };
      const maxed = def2.big ? prop.level >= 3 : prop.floors >= 5;
      if (maxed) return { ok: false, msg: '이미 최대 단계입니다.' };
      E.consumeItem(p, id);
      if (def2.big) prop.level++; else prop.floors++;
      E.addLog(`🔧 ${p.name} 기계일꾼 — ${def2.city} +1 ${def2.big ? '단계' : '층'} (${def2.big ? prop.level + '단계' : prop.floors + '층'})`, 'good');
      return { ok: true, msg: `${def2.city}을(를) 한 단계 증축했습니다!` };
    }
    return { ok: false, msg: '사용할 수 없는 아이템입니다.' };
  };

  // ---------------- 턴 시작 처리 ----------------
  // 반환: { skip:bool, kind?:'jail'|'hospital'|'sleep', remaining?:n, forcedDice?:n, messages:[], exploded?:bool }
  E.startTurnCheck = function (p) {
    const out = { skip: false, kind: null, remaining: 0, forcedDice: null, messages: [], exploded: false };
    const infl = E.inflation();
    // 시한폭탄
    if (p.bomb) {
      p.bomb.turns--;
      if (p.bomb.turns <= 0) {
        const gd = E.godDefOf(p);
        if (gd && gd.id === 'angel') {
          out.messages.push('😇 천사의 가호로 시한폭탄이 무력화되었습니다!');
          E.addLog(`😇 천사의 가호로 ${p.name} 시한폭탄 무력화`, 'good');
        } else {
          const dmg = Math.round(500000 * infl / 10000) * 10000;
          E.payMoney(p, dmg, null, '시한폭탄 피해');
          const d = E.applyHospital(p, 3, 5);
          out.messages.push(`💣 시한폭탄 폭발! ${fmt(dmg)} 피해 + ${d}일 입원`);
          out.exploded = true;
        }
        p.bomb = null;
      } else {
        out.messages.push(`⏱️ 시한폭탄 카운트다운 ${p.bomb.turns}턴 남음`);
      }
    }
    // 사신 손실
    const gd = E.godDefOf(p);
    if (gd && gd.id === 'sasin') {
      const loss = Math.round(1000000 * infl / 10000) * 10000;
      E.payMoney(p, loss, null, '사신의 몫');
      out.messages.push(`💀 사신이 ${fmt(loss)}을(를) 가져갔습니다.`);
    }
    // 감금/입원/수면
    if (p.jail > 0) {
      if (p.insuranceDays > 0) { const pay = Math.round(KO.INSURANCE_PAYOUT * infl / 10000) * 10000; E.giveMoney(p, pay, '🛡️ 보험금(수감)'); }
      p.jail--;
      out.skip = true; out.kind = 'jail'; out.remaining = p.jail;
      if (!p.bankrupt && !out.exploded) return out;
      return out;
    }
    if (p.hospital > 0) {
      if (p.insuranceDays > 0) { const pay = Math.round(KO.INSURANCE_PAYOUT * infl / 10000) * 10000; E.giveMoney(p, pay, '🛡️ 보험금(입원)'); }
      p.hospital--;
      out.skip = true; out.kind = 'hospital'; out.remaining = p.hospital;
      return out;
    }
    if (p.sleep > 0) {
      p.sleep--;
      out.skip = true; out.kind = 'sleep'; out.remaining = p.sleep;
      return out;
    }
    if (p.slow > 0) { p.slow--; out.forcedDice = 1; }
    return out;
  };

  // ---------------- 일일 시장/월간 이벤트 ----------------
  E.advanceDay = function () {
    G.date = addDays(G.date, 1);
    const result = { lines: [] };
    for (const p of G.players) if (p.insuranceDays > 0) p.insuranceDays--;
    if (!E.isWeekend(G.date)) E.updateStocks();
    const dow = dowOf(G.date);
    const m = G.date.m, d = G.date.d;
    // 매월 1일: 예금 이자 / 대출 이자
    if (d === 1) {
      const infl = E.inflation();
      for (const p of E.alive()) {
        const majorBank = E.isMajor(p, 'bank');
        if (p.deposit > 0) {
          const rate = majorBank ? KO.DEPOSIT_RATE + 0.02 : KO.DEPOSIT_RATE;
          const intr = Math.round(p.deposit * rate / 1000) * 1000;
          p.deposit += intr;
          result.lines.push(`🏦 ${p.name} 예금 이자 +${fmt(intr)}`);
          E.addLog(`🏦 ${p.name} 예금 월 이자 +${fmt(intr)} (${(rate * 100).toFixed(0)}%)`, 'good');
        }
        if (p.loan > 0 && !majorBank) {
          const intr = Math.round(p.loan * KO.LOAN_RATE / 1000) * 1000;
          p.loan += intr;
          result.lines.push(`🏦 ${p.name} 대출 이자 +${fmt(intr)}`);
          E.addLog(`🏦 ${p.name} 대출 월 이자 ${fmt(intr)}`, 'bad');
        }
      }
    }
    // 매월 15일: 주식 배당 + 로또 추첨 + 보험료 배당
    if (d === 15) {
      result.lines.push('📈 매월 15일 — 코스피 배당금 정산');
      const totals = {};
      for (let i = 0; i < KO.STOCKS.length; i++) {
        const st = G.stocks[i], def = KO.STOCKS[i];
        const major = E.majorHolder(i);
        const perShare = Math.round(st.price * def.divRate);
        for (const p of E.alive()) {
          const q = p.stocks[i];
          if (!q) continue;
          const div = Math.round(perShare * q * (major === p.id ? 1.5 : 1));
          p.cash += div; totals[p.id] = (totals[p.id] || 0) + div;
        }
        E.addLog(`📈 ${def.name} 배당: 주당 ${fmt(perShare)}${major >= 0 ? ' · 대주주 ' + G.players[major].name + ' +50%' : ''}`, 'normal');
      }
      for (const k in totals) { result.lines.push(`📈 ${G.players[k].name} 배당금 +${fmt(totals[k])}`); E.addLog(`📈 ${G.players[k].name} 배당금 총 +${fmt(totals[k])}`, 'good'); }
      // 보험료 배당 (삼성화재 대주주)
      if (G.insurancePool > 0) {
        const insIdx = KO.STOCKS.findIndex((s) => s.linked === 'insure');
        const major = E.majorHolder(insIdx);
        if (major >= 0) {
          const div = Math.round(G.insurancePool * 0.2 / 1000) * 1000;
          G.players[major].cash += div;
          result.lines.push(`🛡️ 보험료 배당 ${G.players[major].name} +${fmt(div)}`);
          E.addLog(`🛡️ 삼성화재 대주주 ${G.players[major].name} 보험료 배당 +${fmt(div)}`, 'good');
        }
        G.insurancePool = 0;
      }
      // 로또 추첨
      const win = rndInt(1, KO.LOTTO_MAX);
      const winners = [];
      for (const p of E.alive()) {
        const cnt = G.lotto.tickets[p.id].filter((n) => n === win).length;
        for (let k = 0; k < cnt; k++) winners.push(p.id);
      }
      if (winners.length && G.lotto.pot > 0) {
        const share = Math.floor(G.lotto.pot / winners.length / 1000) * 1000;
        winners.forEach((id) => { G.players[id].cash += share; });
        const names = [...new Set(winners)].map((id) => G.players[id].name).join(', ');
        result.lines.push(`🎰 로또 추첨 — 당첨 번호 ${win}번! ${names} 당첨금 ${fmt(share)} 획득!`);
        E.addLog(`🎰 로또 추첨 결과: ${win}번 — ${names} ${fmt(share)} 획득!`, 'good');
        G.lotto.lastDraw = { win, winners, share, pot: G.lotto.pot };
        G.lotto.pot = 0;
      } else {
        result.lines.push(`🎰 로또 추첨 — 당첨 번호 ${win}번, 당첨자 없음. 당첨금 ${fmt(G.lotto.pot)} 이월!`);
        E.addLog(`🎰 로또 추첨 결과: ${win}번 — 당첨자 없음 (${fmt(G.lotto.pot)} 이월)`, 'normal');
        G.lotto.lastDraw = { win, winners: [], share: 0, pot: G.lotto.pot };
      }
      G.lotto.tickets = [[], [], [], []];
      result.lines.push('🎰 로또 티켓이 초기화되었습니다.');
    }
    if (d === 15 || d === 1) result.monthly = true;
    return result;
  };

  // ---------------- 턴 종료/진행 ----------------
  E.finishTurn = function (p) {
    // 신 지속턴 감소
    if (p.god != null) {
      const e = E.getGod(p);
      if (e) { e.turnsLeft--; if (e.turnsLeft <= 0) E.releaseGod(p); }
    }
    const dayRes = E.advanceDay();
    E.godsDaily();
    // 다음 플레이어
    let next = (p.id + 1) % 4;
    let guard = 0;
    while ((!G.players[next] || G.players[next].bankrupt) && guard < 4) { next = (next + 1) % 4; guard++; }
    if (next <= p.id && guard < 4) G.round++;
    G.turnIndex = next;
    E.checkWin();
    return { next: G.turnIndex, dayRes, over: G.over };
  };

  E.checkWin = function () {
    if (G.over) return G.over;
    const alive = E.alive();
    let over = null;
    if (alive.length <= 1) {
      over = { winnerId: alive.length ? alive[0].id : -1, reason: '최후의 1인 — 다른 플레이어 전원 파산!' };
    } else if (G.cfg.winCond === 'assets') {
      const w = alive.find((p) => E.totalAssets(p) >= G.cfg.targetAssets);
      if (w) over = { winnerId: w.id, reason: `목표 자산 ${fmt(G.cfg.targetAssets)} 달성!` };
    } else if (G.cfg.winCond === 'turns30' && G.round > 30) {
      const ranked = [...alive].sort((a, b) => E.totalAssets(b) - E.totalAssets(a));
      over = { winnerId: ranked[0].id, reason: '30턴 종료 — 총자산 1위!' };
    } else if (G.cfg.winCond === 'turns50' && G.round > 50) {
      const ranked = [...alive].sort((a, b) => E.totalAssets(b) - E.totalAssets(a));
      over = { winnerId: ranked[0].id, reason: '50턴 종료 — 총자산 1위!' };
    }
    if (over) {
      const ranking = G.players.map((p) => ({ id: p.id, name: p.name, avatar: p.avatar, color: p.color, cls: p.cls, assets: E.totalAssets(p), bankrupt: p.bankrupt }))
        .sort((a, b) => b.assets - a.assets);
      G.over = { winnerId: over.winnerId, reason: over.reason, ranking };
      const w = G.players[over.winnerId];
      E.addLog(`🏆 게임 종료 — ${w ? w.name : '무승부'} 승리! (${over.reason})`, 'good');
    }
    return G.over;
  };

  // ---------------- AI ----------------
  E.aiStartDecision = function (p) {
    // 감옥: 면죄카드 → 30P 보석 순으로 탈출 시도
    if (p.jail > 0) {
      if ((p.cards.pardon || 0) > 0) { p.jail = 0; E.consumeCard(p, 'pardon'); E.addLog(`🕊️ ${p.name} 면죄카드로 출소`, 'normal'); }
      else if (p.points >= KO.JAIL_BAIL_POINTS && p.cash > 600000) { p.points -= KO.JAIL_BAIL_POINTS; p.jail = 0; E.addLog(`💎 ${p.name} 보석 30P로 출소`, 'normal'); }
    }
    if (p.hospital > 0 && (p.cards.pardon || 0) > 0) { p.hospital = 0; E.consumeCard(p, 'pardon'); E.addLog(`🕊️ ${p.name} 면죄카드로 퇴원`, 'normal'); }
    const st = E.startTurnCheck(p);
    if (st.skip) return st;
    // 카드/아이템 자동 사용 (가끔)
    E.aiUseOffensive(p);
    return st;
  };

  E.aiUseOffensive = function (p) {
    const others = E.alive().filter((x) => x.id !== p.id);
    if (!others.length) return;
    const richest = [...others].sort((a, b) => E.totalAssets(b) - E.totalAssets(a))[0];
    if (Math.random() < 0.55) {
      const cards = Object.keys(p.cards).filter((k) => p.cards[k] > 0 && ['trap', 'sleep', 'freeze', 'audit', 'devil', 'turtle', 'bomb'].includes(k));
      if (cards.length) {
        const id = cards[rnd(cards.length)];
        const res = E.useCard(p, id, { targetPid: richest.id });
        if (res.ok) E.addLog(`🤖 AI ${p.name} ${KO.shopItem(id).name} 사용`, 'normal');
        return res;
      }
    }
    if (Math.random() < 0.4) {
      const items = Object.keys(p.items).filter((k) => (p.items[k] || 0) > 0 && ['bomb', 'missile'].includes(k));
      if (items.length) {
        const id = items[rnd(items.length)];
        return E.useItem(p, id, { targetPid: richest.id });
      }
    }
  };

  E.aiDiceCount = function (p) {
    if (p.slow > 0) return 1;
    if (p.vehicle.car) return Math.random() < 0.45 ? 3 : (p.vehicle.moto && Math.random() < 0.3 ? 2 : 1);
    if (p.vehicle.moto) return Math.random() < 0.35 ? 2 : 1;
    return 1;
  };

  // AI 착지 프롬프트 처리 (로컬에서 즉시 결정)
  E.aiApplyPrompt = function (p, prompt) {
    switch (prompt.kind) {
      case 'buy': {
        const pid = prompt.pid, def = KO.PROPS[pid];
        const price = E.landPrice(p, pid);
        const keep = 800000 + (def.big ? 1200000 : 0);
        if (p.cash >= price + keep) {
          let fac = 'hotel';
          if (def.big) {
            const options = ['hotel', 'mall', 'gas', 'lab', 'park'];
            fac = options[rnd(options.length)];
          }
          const r = E.buyProp(p, pid, fac);
          return { title: '🏠 토지 매입', text: `${p.name}: ${r.msg}`, tone: 'normal' };
        }
        E.addLog(`${p.name} ${def.city} 매입 포기 (현금 부족)`, 'normal');
        return { title: '🏠 매입 포기', text: `${p.name}이(가) 현금을 아끼기 위해 ${def.city} 매입을 포기했습니다.`, tone: 'normal' };
      }
      case 'own': {
        const prop = G.props[prompt.pid], def = KO.PROPS[prompt.pid];
        const maxed = def.big ? prop.level >= 3 : prop.floors >= 5;
        if (!maxed && p.cash > def.buildCost * 2.2 && Math.random() < 0.75) {
          const r = E.upgradeProp(p, prompt.pid);
          return { title: '🏗️ 증축', text: `${p.name}: ${r.msg}`, tone: 'normal' };
        }
        return { title: '🏠 내 땅', text: `${p.name}이(가) ${def.city}에서 잠시 쉬어갑니다.`, tone: 'normal' };
      }
      case 'toll': {
        const t = prompt.toll;
        let amount = t.amount;
        if (amount > 0 && (p.cards.free || 0) > 0 && amount >= 500000) {
          E.consumeCard(p, 'free');
          E.addLog(`🎫 ${p.name} 무료카드 사용 — 통행료 ${fmt(amount)} 면제!`, 'good');
          return { title: '🎫 무료카드', text: `${p.name}이(가) 무료카드로 통행료 ${fmt(amount)}을(를) 면제받았습니다.`, tone: 'good' };
        }
        if (amount > 0 && (p.cards.pardon || 0) > 0 && amount >= 1200000) {
          E.consumeCard(p, 'pardon');
          E.addLog(`🕊️ ${p.name} 면죄카드 사용 — 통행료 ${fmt(amount)} 면제!`, 'good');
          return { title: '🕊️ 면죄카드', text: `${p.name}이(가) 면죄카드로 통행료를 면제받았습니다.`, tone: 'good' };
        }
        if (amount > 0) {
          const res = E.payMoney(p, amount, t.ownerId, `통행료(${KO.PROPS[prompt.pid].city})`);
          return { title: '💰 통행료', text: `${p.name} → ${G.players[t.ownerId].name} 통행료 ${fmt(amount)} 지불`, tone: 'normal' };
        }
        return { title: '무료', text: `${p.name}: 통행료 없음`, tone: 'normal' };
      }
      case 'bank': {
        if (p.cash > 2500000) {
          const amt = Math.floor((p.cash - 1000000) * 0.5 / 10000) * 10000;
          if (amt > 0) { const r = E.bankAction(p, 'deposit', amt); return { title: '🏦 은행', text: `${p.name} 예금 ${fmt(amt)}`, tone: 'normal' }; }
        }
        return { title: '🏦 은행', text: `${p.name}이(가) 은행을 지나갑니다.`, tone: 'normal' };
      }
      case 'dept': {
        let bought = [];
        for (let tries = 0; tries < 6 && p.points >= 25; tries++) {
          const cands = KO.ALL_SHOP.filter((x) => x.price <= p.points && !(x.permanent && E.ownedCardOrItem(p, x.id) > 0));
          if (!cands.length) break;
          const it = cands[rnd(cands.length)];
          const r = E.buyShop(p, it.id);
          if (r.ok) bought.push(it.name);
          if (Math.random() < 0.4) break;
        }
        return { title: '🛍️ 백화점', text: bought.length ? `${p.name} ${bought.join(', ')} 구매` : `${p.name}이(가) 백화점을 구경합니다.`, tone: 'normal' };
      }
      case 'insurance': {
        if (p.insuranceDays <= 0 && p.cash > KO.INSURANCE_PREMIUM * E.inflation() * 1.5) {
          const r = E.buyInsurance(p);
          return { title: '🛡️ 보험', text: `${p.name}: ${r.msg}`, tone: 'normal' };
        }
        return { title: '🛡️ 보험', text: `${p.name}이(가) 보험사를 지나갑니다.`, tone: 'normal' };
      }
      case 'jail': {
        if ((p.cards.pardon || 0) > 0) { E.consumeCard(p, 'pardon'); E.addLog(`🕊️ ${p.name} 면죄카드로 수감 면제!`, 'good'); return { title: '🕊️ 면죄카드', text: `${p.name}이(가) 면죄카드로 교도소 수감을 면제받았습니다.`, tone: 'good' }; }
        const d = E.applyJail(p, 3, 5);
        return { title: '🚓 교도소', text: `${p.name}이(가) ${d}일 수감되었습니다.`, tone: 'bad' };
      }
      case 'hospital': {
        if ((p.cards.pardon || 0) > 0) { E.consumeCard(p, 'pardon'); E.addLog(`🕊️ ${p.name} 면죄카드로 입원 면제!`, 'good'); return { title: '🕊️ 면죄카드', text: `${p.name}이(가) 면죄카드로 입원을 면제받았습니다.`, tone: 'good' }; }
        const d = E.applyHospital(p, 3, 5);
        return { title: '🏥 병원', text: `${p.name}이(가) ${d}일 입원했습니다.`, tone: 'bad' };
      }
      default: return null;
    }
  };

  E.aiFreeActions = function (p) {
    // AI 주식 거래: 현금 여유 시 가끔 매수, 이익 시 매도
    if (!E.isWeekend(G.date) && p.jail <= 0 && p.hospital <= 0 && p.sleep <= 0) {
      if (p.cash > 4000000 && Math.random() < 0.5) {
        const g = E.godDefOf(p);
        if (!(g && (g.id === 'daesoe' || g.id === 'sosoe'))) {
          const i = rnd(10);
          const qty = Math.min(10, Math.floor((p.cash * 0.2) / G.stocks[i].price));
          if (qty > 0) E.tradeStock(p, i, 'buy', qty);
        }
      }
      for (let i = 0; i < 10; i++) {
        if (p.stocks[i] > 0 && G.stocks[i].price > 0 && Math.random() < 0.15) {
          // 평단을 모르므로 간단히 보유 수가 많고 현금 부족 시 매도
          if (p.cash < 1000000) E.tradeStock(p, i, 'sell', Math.min(p.stocks[i], 5));
        }
      }
    }
  };

  // 디버그/테스트 훅
  E.rigDice = null;
  E.rollDice = function (count) {
    const out = [];
    if (E.rigDice != null) {
      const rig = Array.isArray(E.rigDice) ? E.rigDice.slice() : [E.rigDice];
      for (let i = 0; i < count; i++) out.push(clamp(rig[i] != null ? rig[i] : rig[0], 1, 6));
      E.rigDice = null;
      return out;
    }
    for (let i = 0; i < count; i++) out.push(rndInt(1, 6));
    return out;
  };

  // 저장/불러오기
  E.save = function () {
    try { localStorage.setItem('korea_daeboo_save_v1', JSON.stringify(G)); return true; } catch (e) { return false; }
  };
  E.load = function () {
    try {
      const raw = localStorage.getItem('korea_daeboo_save_v1');
      if (!raw) return null;
      const g = JSON.parse(raw);
      if (!g || !g.players || g.players.length !== 4 || !g.props) return null;
      return g;
    } catch (e) { return null; }
  };
  E.clearSave = function () { try { localStorage.removeItem('korea_daeboo_save_v1'); } catch (e) {} };
})();
