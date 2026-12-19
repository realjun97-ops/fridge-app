/* 코리아 대부옹 — 게임 데이터 (맵·토지·주식·아이템·카드·신) */
(function () {
  const KO = (window.KO = window.KO || {});

  KO.N = 14;          // 14x14 격자 외곽 = 52칸
  KO.CELLS = 52;
  KO.CELL = 118;      // 월드 1칸 크기(px)
  KO.WORLD = KO.N * KO.CELL;

  KO.REGIONS = {
    metro:    { name: '수도권',        color: '#d94f6a', bg: '#fde1e6', mul: 1.0 },
    chung:    { name: '충청·강원',     color: '#1f9b90', bg: '#d8f2ee', mul: 1.0 },
    yeongnam: { name: '영남·호남·제주', color: '#3f78c9', bg: '#dce8fb', mul: 1.0 },
  };

  KO.SPECIAL = {
    start:     { name: '시작점',        icon: '🚩', color: '#3f8f4f', desc: '매 바퀴 지나갈 때마다 월급을 받습니다.' },
    bank:      { name: 'KB금융 은행',   icon: '🏦', color: '#b8860b', desc: '예금(월 10% 이자) · 대출 · KB금융 대주주 융통.' },
    dept:      { name: '신세계 백화점', icon: '🛍️', color: '#c0392b', desc: '점권(P)으로 카드·아이템을 구매합니다. 신세계 대주주는 방문 시 무료 선물!' },
    insurance: { name: '삼성화재',      icon: '🛡️', color: '#2f6db3', desc: '보험 가입 시 입원·수감 일수만큼 보험금을 받습니다. 삼성화재 대주주는 무료 가입.' },
    jail:      { name: '교도소',        icon: '🚓', color: '#4a4a55', desc: '3~5턴 수감됩니다. 30점권 보석 또는 면죄카드로 즉시 출소할 수 있습니다.' },
    hospital:  { name: '병원',          icon: '🏥', color: '#d94a4a', desc: '3~5턴 입원합니다. 보험 가입 시 입원 일수만큼 보험금을 받습니다.' },
    magic:     { name: '마법의 집',     icon: '🪄', color: '#7c4dbe', desc: '내 상황에 따라 조건이 다른 랜덤 타깃 이벤트가 발생합니다.' },
    lotto:     { name: '로또',          icon: '🎰', color: '#2e7d32', desc: '로또 티켓(1~30)을 받습니다. 매월 15일에 추첨해 당첨금을 나눠 갖습니다.' },
    treasure:  { name: '보물상자',      icon: '💎', color: '#b8860b', desc: '점권 500P를 즉시 획득합니다.' },
    gift:      { name: '선물상자',      icon: '🎁', color: '#c0392b', desc: '랜덤 카드 또는 아이템을 획득합니다.' },
    news:      { name: '뉴스',          icon: '📰', color: '#3d6b8a', desc: '돌발 뉴스 이벤트가 발생합니다.' },
    fate:      { name: '운명',          icon: '🎲', color: '#6b4a8a', desc: '운명 카드 이벤트가 발생합니다.' },
  };

  KO.PROPS = [
    // 수도권
    { key: 'myeongdong',    city: '명동',      region: 'metro',    big: false, price: 2000000, buildCost: 700000,  toll: 180000, icon: '🏙️' },
    { key: 'seongsu',       city: '성수',      region: 'metro',    big: false, price: 1600000, buildCost: 560000,  toll: 140000, icon: '🏘️' },
    { key: 'gangnam',       city: '강남',      region: 'metro',    big: true,  price: 4000000, buildCost: 1400000, toll: 380000, icon: '🏢' },
    { key: 'yeouido',       city: '여의도',    region: 'metro',    big: false, price: 2400000, buildCost: 840000,  toll: 220000, icon: '🏦' },
    { key: 'incheonsongdo', city: '인천송도',  region: 'metro',    big: false, price: 1300000, buildCost: 460000,  toll: 110000, icon: '🌉' },
    { key: 'pangyo',        city: '판교',      region: 'metro',    big: true,  price: 3000000, buildCost: 1050000, toll: 280000, icon: '💻' },
    // 충청·강원
    { key: 'daejeon',       city: '대전',      region: 'chung',    big: false, price: 1000000, buildCost: 350000,  toll: 90000,  icon: '🏙️' },
    { key: 'sejong',        city: '세종',      region: 'chung',    big: true,  price: 1500000, buildCost: 520000,  toll: 150000, icon: '🏛️' },
    { key: 'cheongju',      city: '청주',      region: 'chung',    big: false, price: 850000,  buildCost: 300000,  toll: 75000,  icon: '🏘️' },
    { key: 'chuncheon',     city: '춘천',      region: 'chung',    big: false, price: 800000,  buildCost: 280000,  toll: 70000,  icon: '🛶' },
    { key: 'gangneung',     city: '강릉',      region: 'chung',    big: false, price: 900000,  buildCost: 320000,  toll: 80000,  icon: '🏖️' },
    // 영남·호남·제주
    { key: 'daegu',         city: '대구',      region: 'yeongnam', big: false, price: 1100000, buildCost: 390000,  toll: 100000, icon: '🏙️' },
    { key: 'ulsan',         city: '울산',      region: 'yeongnam', big: false, price: 950000,  buildCost: 330000,  toll: 85000,  icon: '🏭' },
    { key: 'gyeongju',      city: '경주',      region: 'yeongnam', big: false, price: 800000,  buildCost: 280000,  toll: 70000,  icon: '🏯' },
    { key: 'busanhaeundae', city: '부산해운대', region: 'yeongnam', big: true,  price: 2600000, buildCost: 900000,  toll: 250000, icon: '🌊' },
    { key: 'gwangju',       city: '광주',      region: 'yeongnam', big: false, price: 950000,  buildCost: 330000,  toll: 85000,  icon: '🎨' },
    { key: 'jeonju',        city: '전주',      region: 'yeongnam', big: false, price: 800000,  buildCost: 280000,  toll: 70000,  icon: '🏘️' },
    { key: 'jeju',          city: '제주',      region: 'yeongnam', big: true,  price: 2200000, buildCost: 770000,  toll: 220000, icon: '🌴' },
  ];

  // 52칸 시퀀스. big 은 2칸(연속) 대형 토지로 확장된다.
  const SEQ = [
    ['start'],
    ['prop', 'myeongdong'],
    ['prop', 'seongsu'],
    ['news'],
    ['big', 'gangnam'],
    ['prop', 'yeouido'],
    ['fate'],
    ['prop', 'incheonsongdo'],
    ['bank'],
    ['big', 'pangyo'],
    ['lotto'],
    ['prop', 'daejeon'],
    ['big', 'sejong'],
    ['gift'],
    ['prop', 'cheongju'],
    ['fate'],
    ['prop', 'chuncheon'],
    ['magic'],
    ['insurance'],
    ['prop', 'gangneung'],
    ['news'],
    ['hospital'],
    ['prop', 'daegu'],
    ['treasure'],
    ['prop', 'ulsan'],
    ['fate'],
    ['prop', 'gyeongju'],
    ['lotto'],
    ['big', 'busanhaeundae'],
    ['dept'],
    ['gift'],
    ['prop', 'gwangju'],
    ['prop', 'jeonju'],
    ['magic'],
    ['fate'],
    ['big', 'jeju'],
    ['news'],
    ['jail'],
    ['treasure'],
    ['lotto'],
    ['gift'],
    ['magic'],
    ['fate'],
    ['news'],
    ['treasure'],
    ['gift'],
    ['fate'],
  ];

  // 타일 배열 생성: {t:'special'|'prop', kind, pid, big, cont(대형 2칸째)}
  KO.TILES = [];
  KO.PROPS.forEach((p, i) => { p.id = i; p.cells = []; });
  SEQ.forEach((s) => {
    if (s[0] === 'prop') {
      const pid = KO.PROPS.findIndex((p) => p.key === s[1]);
      KO.TILES.push({ t: 'prop', pid, big: false, cont: false });
      KO.PROPS[pid].cells.push(KO.TILES.length - 1);
    } else if (s[0] === 'big') {
      const pid = KO.PROPS.findIndex((p) => p.key === s[1]);
      const idx = KO.TILES.length;
      KO.TILES.push({ t: 'prop', pid, big: true, cont: false });
      KO.TILES.push({ t: 'prop', pid, big: true, cont: true });
      KO.PROPS[pid].cells.push(idx, idx + 1);
    } else {
      KO.TILES.push({ t: 'special', kind: s[0] });
    }
  });
  while (KO.TILES.length < KO.CELLS) KO.TILES.push({ t: 'special', kind: 'treasure' });
  KO.TILES = KO.TILES.slice(0, KO.CELLS);

  // 14x14 외곽 링 좌표(시계방향, 0번 = 하단 중앙 시작점 부근)
  KO.RING = (function () {
    const N = KO.N, out = [];
    // 하단 행: (5,13) → (0,13)
    for (let x = 5; x >= 0; x--) out.push([x, N - 1]);
    // 좌측 열: (0,12) → (0,0)
    for (let y = N - 2; y >= 0; y--) out.push([0, y]);
    // 상단 행: (1,0) → (13,0)
    for (let x = 1; x <= N - 1; x++) out.push([x, 0]);
    // 우측 열: (13,1) → (13,13)
    for (let y = 1; y <= N - 1; y++) out.push([N - 1, y]);
    // 하단 행: (12,13) → (6,13)
    for (let x = N - 2; x >= 6; x--) out.push([x, N - 1]);
    return out;
  })();

  // 대형 토지 시설 (2칸 대형 토지에 건설)
  KO.FACILITIES = {
    hotel:    { id: 'hotel',    name: '호텔',    icon: '🏨', desc: '숙박비: 기본 통행료 ×(2.0~3.0) + 레벨' },
    mall:     { id: 'mall',     name: '쇼핑몰',  icon: '🛒', desc: '룰렛 소비배수(×1~3) 적용 통행료' },
    gas:      { id: 'gas',      name: '주유소',  icon: '⛽', desc: '교통비 할증: 차량(오토바이·자동차) 보유자 ×1.5' },
    lab:      { id: 'lab',      name: '연구소',  icon: '🔬', desc: '통행료 + 밟은 자의 주인에게 고급 아이템 제작' },
    park:     { id: 'park',     name: '공원',    icon: '🌳', desc: '통행료 없음 · 밟은 사람에게 100P 휴식 보너스' },
  };
  KO.FACILITY_ORDER = ['hotel', 'mall', 'gas', 'lab', 'park'];

  // 코스피 10종목
  KO.STOCKS = [
    { sym: '005930', name: '삼성전자',      base: 78500,  linked: null,     divRate: 0.012, note: '반도체' },
    { sym: '000660', name: 'SK하이닉스',    base: 192000, linked: null,     divRate: 0.010, note: 'HBM' },
    { sym: '005380', name: '현대차',        base: 245000, linked: 'motor',  divRate: 0.014, note: '모빌리티' },
    { sym: '105560', name: 'KB금융',        base: 89000,  linked: 'bank',   divRate: 0.018, note: '은행' },
    { sym: '004170', name: '신세계',        base: 164000, linked: 'dept',   divRate: 0.012, note: '백화점' },
    { sym: '000810', name: '삼성화재',      base: 342000, linked: 'insure', divRate: 0.013, note: '보험' },
    { sym: '009830', name: '한화솔루션',    base: 28500,  linked: null,     divRate: 0.009, note: '태양광' },
    { sym: '373220', name: 'LG에너지솔루션', base: 382000, linked: null,    divRate: 0.008, note: '2차전지' },
    { sym: '035420', name: 'NAVER',         base: 204000, linked: null,     divRate: 0.010, note: '인터넷' },
    { sym: '018260', name: '삼성SDS',       base: 156000, linked: 'it',     divRate: 0.012, note: 'IT 서비스' },
  ];

  KO.LINKED_PRIVILEGE = {
    bank:   '대주주 특권: 대출 한도 2배·이자 면제 · 타인 예금 이자 1%p 융통',
    dept:   '대주주 특권: 신세계 백화점 방문 시 무료 카드/아이템 증정',
    insure: '대주주 특권: 보험 무료 가입 · 타인 보험료의 20% 배당',
    motor:  '대주주 특권: 차량 주유비 면제 · 배당 +50%',
    it:     '대주주 특권: IT 이용료 면제 · 배당 +50%',
  };

  // ---------------- 아이템 (도구) ----------------
  KO.ITEMS = [
    { id: 'remote',  name: '리모콘 주사위', price: 30,  icon: '🕹️', desc: '원하는 1~6칸을 골라 이동', target: 'steps' },
    { id: 'barrier', name: '바리케이드',    price: 30,  icon: '🚧', desc: '4칸 앞에 설치 · 밟으면 이동 정지 + 벌금', target: 'none' },
    { id: 'mine',    name: '지뢰',          price: 25,  icon: '💣', desc: '5칸 앞에 설치 · 밟으면 병원 2~4턴', target: 'none' },
    { id: 'bomb',    name: '시한폭탄',      price: 50,  icon: '⏱️', desc: '지목한 상대에 부착 · 3턴 후 폭발(병원 3~5턴)', target: 'opponent' },
    { id: 'missile', name: '미사일',        price: 100, icon: '🚀', desc: '지목한 상대 원격 폭격 · 건물 -1층 + 병원 2턴', target: 'opponent' },
    { id: 'robot',   name: '청소로봇',      price: 60,  icon: '🤖', desc: '앞길 장애물(바리케이드·지뢰) 제거 + 흉신 쫓기', target: 'none' },
    { id: 'moto',    name: '오토바이',      price: 80,  icon: '🛵', desc: '보유 시 주사위 2개까지 선택 가능', target: 'none', permanent: true },
    { id: 'car',     name: '자동차',        price: 150, icon: '🚗', desc: '보유 시 주사위 3개까지 선택 가능', target: 'none', permanent: true },
    { id: 'worker',  name: '기계일꾼',      price: 70,  icon: '🔧', desc: '내 땅 1곳 즉시 +1층 증축', target: 'ownland' },
  ];

  // ---------------- 특수 카드 ----------------
  KO.CARDS = [
    { id: 'red',         name: '레드카드',   price: 50,  icon: '🟥', desc: '지정 종목을 상한가(+30%)로 강제 상승', target: 'stock' },
    { id: 'black',       name: '블랙카드',   price: 50,  icon: '⬛', desc: '지정 종목을 하한가(-30%)로 강제 하락', target: 'stock' },
    { id: 'equal_rich',  name: '균부카드',   price: 200, icon: '⚖️', desc: '전원 현금을 합산해 균등 분배', target: 'none' },
    { id: 'equal_poor',  name: '균빈카드',   price: 150, icon: '📉', desc: '전원 현금 30% 소각 후 나머지 균등 분배', target: 'none' },
    { id: 'forced_buy',  name: '강제매입',   price: 180, icon: '📜', desc: '상대 토지를 시세 1.5배에 강제 매입', target: 'opponent_land' },
    { id: 'swap_land',   name: '땅바꾸기',   price: 150, icon: '🔄', desc: '내 땅 1곳과 상대 땅 1곳 교환', target: 'swap_land' },
    { id: 'swap_build',  name: '건물바꾸기', price: 150, icon: '🏗️', desc: '내 땅과 상대 땅의 건물 층수 교환', target: 'swap_build' },
    { id: 'remodel',     name: '개조카드',   price: 120, icon: '🏪', desc: '내 소형 토지를 체인점(편의점)으로 개조', target: 'ownland' },
    { id: 'angel',       name: '천사카드',   price: 160, icon: '😇', desc: '천사를 소환해 7일간 빙의(내 땅 +1층 · 감옥/병원 면제)', target: 'none' },
    { id: 'devil',       name: '악마카드',   price: 160, icon: '😈', desc: '상대에게 악마를 7일간 빙의(내 땅 -1층)', target: 'opponent' },
    { id: 'turtle',      name: '거북이카드', price: 80,  icon: '🐢', desc: '상대가 3턴 동안 주사위 1칸 고정', target: 'opponent' },
    { id: 'sleep',       name: '수면카드',   price: 70,  icon: '😴', desc: '상대를 1턴 수면에 빠뜨림', target: 'opponent' },
    { id: 'freeze',      name: '동면카드',   price: 120, icon: '🧊', desc: '상대를 3턴 수면에 빠뜨림', target: 'opponent' },
    { id: 'trap',        name: '함정카드',   price: 150, icon: '⛓️', desc: '상대를 교도소에 3~5턴 수감', target: 'opponent' },
    { id: 'pardon',      name: '면죄카드',   price: 25,  icon: '🕊️', desc: '감옥/병원 즉시 탈출 또는 통행료 1회 면제', target: 'none' },
    { id: 'free',        name: '무료카드',   price: 50,  icon: '🎫', desc: '통행료 1회 무료 통과', target: 'none' },
    { id: 'audit',       name: '세무조사',   price: 200, icon: '🧾', desc: '상대 보유 현금의 20%를 징수', target: 'opponent' },
    { id: 'summon_god',  name: '신소환',     price: 120, icon: '🔮', desc: '길신 중 하나를 즉시 소환해 빙의', target: 'none' },
    { id: 'expel_god',   name: '신쫓기',     price: 100, icon: '🧹', desc: '내게 빙의한 신을 쫓아냄 (사신은 50% 확률)', target: 'none' },
  ];

  KO.ALL_SHOP = [...KO.ITEMS.map((x) => ({ ...x, cat: 'item' })), ...KO.CARDS.map((x) => ({ ...x, cat: 'card' }))];
  KO.shopItem = (id) => KO.ALL_SHOP.find((x) => x.id === id);

  // ---------------- 신(神) 12종 ----------------
  // 글리프는 보드 토큰/도감 아이콘에 사용하는 한자 한 글자
  KO.GODS = [
    { id: 'daejae',  name: '대재신', kind: 'good', glyph: '財', color: '#d99a1e', desc: '통행료 100% 면제 · 현금 보너스 지급 [버프]' },
    { id: 'sojae',   name: '소재신', kind: 'good', glyph: '財', color: '#e2b84d', desc: '통행료 50% 면제 · 소량의 현금 [버프]' },
    { id: 'daebok',  name: '대복신', kind: 'good', glyph: '福', color: '#4e9a5b', desc: '땅 무료 매입 · 무료 카드 2장 · 지나가는 내 땅 +1층 [버프]' },
    { id: 'sobok',   name: '소복신', kind: 'good', glyph: '福', color: '#77b86a', desc: '땅 매입 50% 할인 · 무료 카드 1장 · 소량의 현금 [버프]' },
    { id: 'toji',    name: '토지신', kind: 'good', glyph: '土', color: '#3f8a5f', desc: '밟는 빈 땅·상대 소형 땅을 즉시 내 땅으로 흡수 [버프]' },
    { id: 'angel',   name: '천사',   kind: 'good', glyph: '天', color: '#6fb6e8', desc: '지나가는 내 땅 +1층 증축 · 감옥/병원 면제 [버프]' },
    { id: 'daegung', name: '대궁신', kind: 'bad',  glyph: '窮', color: '#5b4a8a', desc: '통행료 2배 할증 · 현금 손실 [디버프]' },
    { id: 'sogung',  name: '소궁신', kind: 'bad',  glyph: '窮', color: '#6a5a99', desc: '통행료 1.5배 할증 · 현금 손실 [디버프]' },
    { id: 'daesoe',  name: '대쇠신', kind: 'bad',  glyph: '衰', color: '#6b4f6b', desc: '보유 카드 1장 분실 · 땅 매입·투자 실패 [디버프]' },
    { id: 'sosoe',   name: '소쇠신', kind: 'bad',  glyph: '衰', color: '#7a607a', desc: '보유 카드 1장 분실 · 땅 매입 실패 [디버프]' },
    { id: 'devil',   name: '악마',   kind: 'bad',  glyph: '魔', color: '#8a2f3f', desc: '지나가는 내 땅 건물 1층 파괴 [디버프]' },
    { id: 'sasin',   name: '사신',   kind: 'bad',  glyph: '死', color: '#2c2c3a', desc: '매 턴 거액 손실 · 수감/입원 연장 · 다른 플레이어와 스쳐 지나가면 떠넘기기 [디버프]' },
  ];
  KO.godDef = (id) => KO.GODS.find((g) => g.id === id);
  KO.GOD_TURNS = 7; // 빙의 지속(자기 턴 기준)

  KO.PLAYER_PRESETS = [
    { name: '민우',   avatar: '🧢', color: '#d9483d', light: '#f7a29a', cls: 'p0' },
    { name: '수진',   avatar: '🎀', color: '#3d7fc4', light: '#a9d0f5', cls: 'p1' },
    { name: '김사장', avatar: '🕶️', color: '#3f9451', light: '#b4e6b8', cls: 'p2' },
    { name: '미나',   avatar: '🌸', color: '#dfa52a', light: '#ffe39a', cls: 'p3' },
  ];

  KO.SALARY = 1000000;        // 시작점 월급(기본, 물가 연동)
  KO.DEPOSIT_RATE = 0.10;     // 예금 월 이자 10%
  KO.LOAN_RATE = 0.05;        // 대출 월 이자 5%
  KO.INSURANCE_PREMIUM = 500000;
  KO.INSURANCE_DAYS = 30;
  KO.INSURANCE_PAYOUT = 500000; // 입원/수감 1일당
  KO.LOTTO_TICKET_COST = 300000;
  KO.LOTTO_MAX = 30;
  KO.JAIL_BAIL_POINTS = 30;

  KO.WIN_CONDS = [
    { id: 'last',     name: '파산 최후 1인',  desc: '다른 플레이어가 모두 파산하면 승리' },
    { id: 'turns30',  name: '30턴 목표',      desc: '30턴 후 총자산 1위 승리' },
    { id: 'turns50',  name: '50턴 목표',      desc: '50턴 후 총자산 1위 승리' },
    { id: 'assets',   name: '목표 자산 달성', desc: '목표 총자산에 먼저 도달하면 즉시 승리' },
  ];

  KO.formatWon = function (n) {
    n = Math.round(n);
    const sign = n < 0 ? '-' : '';
    return sign + '₩' + Math.abs(n).toLocaleString('ko-KR');
  };
  KO.formatShort = function (n) {
    n = Math.round(n);
    const a = Math.abs(n);
    if (a >= 100000000) return (n / 100000000).toFixed(2).replace(/\.?0+$/, '') + '억';
    if (a >= 10000) return (n / 10000).toFixed(a >= 1000000 ? 0 : 1).replace(/\.0$/, '') + '만';
    return n.toLocaleString('ko-KR');
  };
})();
