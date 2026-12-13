// 게임의 숫자와 규칙은 모두 여기에만 있다. 화면 코드 없음 (node test.mjs 로 점검)

export const KMH = { n: 100, f: 140, s: 180 }; // 보통, 빠름, 슈퍼카
export const CLASS_NAME = { n: '🚗 보통', f: '🏎️ 빠름', s: '🚀 슈퍼카' };

// 23대 전체 표. model 이 있는 차만 게임에 나온다.
export const CARS = [
  { file: 'hyundai', brand: 'HYUNDAI', name: '현대 아이오닉 5', cls: 'n', price: 0 },
  { file: 'kia', brand: 'KIA', name: '기아 EV6', cls: 'n', price: 50 },
  { file: 'volkswagen', brand: 'VOLKSWAGEN', name: '폭스바겐 ID. 버즈', cls: 'n', price: 100 },
  { file: 'toyota', brand: 'TOYOTA', name: '토요타 GR 수프라', cls: 'f', price: 150, model: true },
  { file: 'jeep', brand: 'JEEP', name: '지프 랭글러', cls: 'n', price: 250, model: true },
  { file: 'ford', brand: 'FORD', name: '포드 머스탱', cls: 'f', price: 350, model: true },
  { file: 'byd', brand: 'BYD', name: 'BYD 씰', cls: 'n', price: 450 },
  { file: 'volvo', brand: 'VOLVO', name: '볼보 XC90', cls: 'n', price: 550 },
  { file: 'bmw', brand: 'BMW', name: 'BMW i8', cls: 'f', price: 650 },
  { file: 'tesla', brand: 'TESLA', name: '테슬라 사이버트럭', cls: 'n', price: 750, model: true },
  { file: 'chevrolet', brand: 'CHEVROLET', name: '쉐보레 콜벳', cls: 'f', price: 850 },
  { file: 'genesis', brand: 'GENESIS', name: '제네시스 GV80', cls: 'n', price: 950 },
  { file: 'lamborghini', brand: 'LAMBORGHINI', name: '람보르기니 베네노', cls: 's', price: 1050, model: true },
  { file: 'lincoln', brand: 'LINCOLN', name: '링컨 내비게이터', cls: 'n', price: 1150 },
  { file: 'audi', brand: 'AUDI', name: '아우디 R8', cls: 'f', price: 1250, model: true },
  { file: 'mercedes', brand: 'MERCEDES-BENZ', name: '벤츠 G클래스', cls: 'n', price: 1350 },
  { file: 'porsche', brand: 'PORSCHE', name: '포르쉐 911', cls: 'f', price: 1450, model: true },
  { file: 'lexus', brand: 'LEXUS', name: '렉서스 LFA', cls: 'f', price: 1500 },
  { file: 'ferrari', brand: 'FERRARI', name: '페라리 SF90', cls: 's', price: 1550 },
  { file: 'bentley', brand: 'BENTLEY', name: '벤틀리 컨티넨탈 GT', cls: 'f', price: 1600 },
  { file: 'rollsroyce', brand: 'ROLLS-ROYCE', name: '롤스로이스 고스트', cls: 'n', price: 1650, model: true },
  { file: 'mclaren', brand: 'McLAREN', name: '맥라렌 720S', cls: 's', price: 1700 },
  { file: 'bugatti', brand: 'BUGATTI', name: '부가티 시론', cls: 's', price: 1800 },
];
// 처음부터 있는 차. 아이오닉 5 모델이 들어오면 'hyundai' 로 바꾼다(지프는 250 으로 돌아간다).
export const FIRST = 'jeep';
export const LIST = CARS.filter(c => c.model).map(c => c.file === FIRST ? { ...c, price: 0 } : c).sort((a, b) => a.price - b.price);
export const carOf = file => LIST.find(c => c.file === file);

export const UPGRADES = {
  engine: { name: '엔진', icon: '🔧', price: [50, 200, 400, 700, 1000] },
  tire: { name: '타이어', icon: '🛞', price: [50, 150, 300, 500, 800] },
  bumper: { name: '범퍼', icon: '💥', price: [50, 150, 300, 500, 800] },
};
export const upgradePrice = (kind, level) => UPGRADES[kind].price[level]; // 다 샀으면 undefined

export const RUN = {
  time: 40, speedUp: 2, rowGap: 1.6, firstRow: 2.6, lastRow: 37.6, boxAt: [8, 20, 32],
  traffic: 0.4, // 다른 차는 내 최고 속도의 40% 로 달린다
  hitSpeed: 0.4, boost: 1.3, boostTime: 3,
  rows: [['car', 0.40], ['coins', 0.25], ['props', 0.20], ['pad', 0.10], ['empty', 0.05]],
};
export const topSpeed = (cls, engine) => (KMH[cls] + 20 * engine) / 3.6; // m/s
export const recoverTime = tire => 2.5 - 0.4 * tire;                     // 쾅 한 뒤 다시 빨라지는 시간(초)
export const carPay = bumper => 8 + bumper;
// 차를 들이받아 잃는 거리(m): hitSpeed 에서 일직선으로 회복하는 동안 모자란 만큼
export const hitLoss = (speed, tire) => speed * (1 - RUN.hitSpeed) / 2 * recoverTime(tire);
export const payout = ({ dist = 0, coins = 0, cars = 0, props = 0, zone = 0 }, bumper = 0) =>
  Math.floor(dist / 10) + coins * 5 + cars * carPay(bumper) + props + zone;

export function pickRow(rnd = Math.random) {
  let r = rnd();
  for (const [kind, p] of RUN.rows) if ((r -= p) < 0) return kind;
  return 'empty';
}
// 이번 판에 변신할 차 n대: 지금 차는 빼고, 못 산 차는 2배로 잘 나온다
export function pickTransforms(current, owned, n = 3, rnd = Math.random) {
  const pool = LIST.filter(c => c.file !== current), out = [];
  while (out.length < n && pool.length) {
    const w = pool.map(c => owned.includes(c.file) ? 1 : 2);
    let r = rnd() * w.reduce((a, b) => a + b), i = 0;
    while (i < pool.length - 1 && (r -= w[i]) >= 0) i++;
    out.push(...pool.splice(i, 1));
  }
  return out;
}

export const newSave = () => ({ money: 0, owned: [FIRST], selected: FIRST, engine: 0, tire: 0, bumper: 0, best: 0, sound: true });
// 저장 값이 깨져 있어도 안전한 값으로 시작한다
export function cleanSave(text) {
  let s = null;
  try { s = JSON.parse(text); } catch { /* 깨진 글자 */ }
  const d = newSave();
  if (!s || typeof s !== 'object') return d;
  const int = (v, max) => Number.isInteger(v) && v >= 0 && v <= max ? v : 0;
  if (Array.isArray(s.owned)) d.owned = [...new Set([FIRST, ...s.owned.filter(f => CARS.some(c => c.file === f))])];
  if (d.owned.includes(s.selected) && carOf(s.selected)) d.selected = s.selected;
  for (const k of ['engine', 'tire', 'bumper']) d[k] = int(s[k], 5);
  d.money = int(s.money, 1e9); d.best = int(s.best, 1e6); d.sound = s.sound !== false;
  return d;
}
// 사기: 살 수 있으면 저장 값을 바꾸고 true
export function buyCar(s, file) {
  const c = carOf(file);
  if (!c || s.owned.includes(file) || s.money < c.price) return false;
  s.money -= c.price; s.owned.push(file); s.selected = file;
  return true;
}
export function buyUpgrade(s, kind) {
  const p = upgradePrice(kind, s[kind]);
  if (p === undefined || s.money < p) return false;
  s.money -= p; s[kind]++;
  return true;
}
