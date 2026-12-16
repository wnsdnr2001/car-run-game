// node test.mjs
import assert from 'node:assert/strict';
import { existsSync, statSync, readFileSync, readdirSync } from 'node:fs';
import * as R from './rules.js';
import { MAPS } from './maps.js';

// 1. 값은 싼 것부터 오르고 첫 차는 공짜
for (const t of [R.CARS, R.LIST]) {
  assert.equal(t[0].price, 0);
  t.forEach((c, i) => i && assert.ok(c.price > t[i - 1].price, c.file));
}
assert.equal(R.CARS.length, 37);
for (const c of R.CARS) assert.ok(['v6', 'v8', 'v10', 'v12', 'w16'].includes(R.engineOf(c)), c.file);
assert.equal(R.engineOf(R.carOf('lfa')), 'v10');
for (const f of ['v6', 'v8', 'v10', 'v12', 'w16'].flatMap(k => [`sound/${k}_loop.wav`, `sound/${k}_rev.wav`])) assert.ok(existsSync(f) && statSync(f).size < 200e3, f);
assert.equal(R.LIST[0].file, R.FIRST);

// 2. 돈: 0 이상, 늘면 줄지 않고, 쾅은 언제나 이득
const base = { dist: 900, coins: 4, cars: 3, props: 5, zone: 20 };
assert.ok(R.payout({}) === 0);
for (const k of Object.keys(base)) assert.ok(R.payout({ ...base, [k]: base[k] + 10 }) > R.payout(base), k);
for (const cls of 'nfs') for (let e = 0; e <= 5; e++) for (let t = 0; t <= 5; t++)
  assert.ok(R.hitLoss(R.topSpeed(cls, e), t) / 10 < R.carPay(0), `${cls} 엔진${e} 타이어${t}`);
assert.ok(Math.abs(R.RUN.rows.reduce((s, r) => s + r[1], 0) - 1) < 1e-9);

// 3. 진행 속도: 첫 판 뒤에 살 것이 있고, 5판 넘게 기다리지 않고, 23대 전부는 55~85판
function play(list, kid) {
  const s = R.newSave(); s.owned = [list[0].file];
  let run = 0, last = 0, gap = 0, first = 0;
  const left = () => [
    ...list.filter(c => !s.owned.includes(c.file)).slice(0, 1).map(c => ({ p: c.price, go: () => s.owned.push(c.file) })),
    ...Object.keys(R.UPGRADES).filter(k => s[k] < 5).map(k => ({ p: R.upgradePrice(k, s[k]), go: () => s[k]++ })),
  ].sort((a, b) => a.p - b.p);
  while (left().length && run < 500) {
    run++;
    const cls = list.find(c => c.file === s.owned.at(-1)).cls, v = R.topSpeed(cls, s.engine);
    const dist = v * R.RUN.time - kid.hits * R.hitLoss(v, s.tire);
    s.money += R.payout({ dist, coins: kid.coins, cars: kid.hits, props: kid.props, zone: Math.min(41, 30 + 3 * s.bumper) }, s.bumper);
    for (let o; (o = left()[0]) && o.p <= s.money;) { s.money -= o.p; o.go(); gap = Math.max(gap, run - last); last = run; first ||= run; }
  }
  return { run, gap, first };
}
const kids = { '보통': { hits: 8, coins: 10, props: 10 }, '쾅만': { hits: 13, coins: 4, props: 14 }, '조심': { hits: 2, coins: 18, props: 4 } };
for (const [name, kid] of Object.entries(kids)) {
  const all = play(R.CARS, kid), now = play(R.LIST, kid);
  console.log(`${name}: 전체 ${R.CARS.length}대 ${all.run}판(최대 ${all.gap}판 기다림), 지금 ${R.LIST.length}대 ${now.run}판(최대 ${now.gap}판)`);
  assert.equal(all.first, 1); assert.equal(now.first, 1);
  assert.ok(all.gap <= 5 && now.gap <= 5, name);
  assert.ok(all.run >= 55 && all.run <= 110, name);
}

// 4. 변신: 지금 차는 안 나오고 서로 다르다. 못 산 차가 더 자주 나온다
let mine = 0, other = 0;
const own = ['jeep', 'toyota', 'ford', 'tesla'], rest = R.LIST.length - own.length;
for (let i = 0; i < 3000; i++) {
  const t = R.pickTransforms('jeep', own).map(c => c.file);
  assert.equal(new Set(t).size, 3); assert.ok(!t.includes('jeep'));
  own.includes(t[0]) ? mine++ : other++;
}
assert.ok(other / mine > rest * 2 / 3 * 0.8, `${other}/${mine}`); // 못 산 차 × 2 : 산 3대 × 1

// 5. 깨진 저장 값
for (const bad of [null, '', '{', '[]', '1', '"x"', 'null', '{"money":-5,"owned":"x","engine":99,"selected":"ferrari"}'])
  assert.deepEqual(R.cleanSave(bad), R.newSave(), String(bad));
const ok = { money: 70, owned: ['hyundai', 'toyota'], selected: 'toyota', map: 'moon', engine: 2, tire: 1, bumper: 5, best: 1234, sound: false, paint: { toyota: 4 }, wheel: { hyundai: 0, toyota: 8 } };
assert.deepEqual(R.cleanSave(JSON.stringify(ok)), ok);
assert.deepEqual(R.cleanSave(JSON.stringify({ ...ok, paint: { toyota: 9, ferrari: 1, jeep: 'x' }, wheel: 3 })), { ...ok, paint: {}, wheel: {} });
assert.deepEqual(R.cleanSave('{"owned":["jeep"],"selected":"jeep"}').owned, ['hyundai', 'jeep']); // 예전 저장: 지프가 그대로 있다
for (const map of ['없는 맵', 'toString', 3]) assert.equal(R.cleanSave(JSON.stringify({ ...ok, map })).map, 'meadow');
assert.equal(R.COLORS.length, 9);

// 6. 사기
const s = { ...R.newSave(), money: 149 };
assert.ok(!R.buyCar(s, 'toyota')); s.money = 160; assert.ok(R.buyCar(s, 'toyota')); assert.equal(s.money, 10); assert.equal(s.selected, 'toyota');
assert.ok(!R.buyCar({ ...s, money: 999 }, 'toyota')); assert.ok(!R.buyUpgrade(s, 'engine'));
s.money = 50; assert.ok(R.buyUpgrade(s, 'engine')); assert.equal(s.engine, 1); assert.ok(!R.buyUpgrade({ ...s, engine: 5, money: 1e6 }, 'engine'));

// 7. 게임에 나오는 차마다 모델 2개, 이름 목소리, 출처
const credits = readFileSync('credits.html', 'utf8');
for (const c of R.LIST) {
  for (const [f, max] of [[`models/${c.file}.glb`, 1.7e6], [`models/${c.file}.lo.glb`, 250e3], [`voice/car_${c.file}.mp3`, 100e3]]) {
    assert.ok(existsSync(f), f); assert.ok(statSync(f).size <= max, f + ' 너무 큼');
  }
  assert.ok(credits.includes(`id="${c.file}"`), '출처 없음: ' + c.file);
}
// 8. 처음에 저장해 둘 파일이 모두 있고, 화면 코드도 빠짐없이 들어 있다
const files = eval(readFileSync('sw.js', 'utf8').match(/const FILES = (\[[\s\S]*?\]);/)[1]);
for (const f of files) if (f !== './') assert.ok(existsSync(f), f);
for (const f of readdirSync('.').filter(f => f.endsWith('.js') && f !== 'sw.js')) assert.ok(files.includes(f), '저장 목록에 없음: ' + f);
// 9. 맵마다 그림이 모두 있다
for (const [id, m] of Object.entries(MAPS)) {
  for (const f of ['map.json', 'sky.json', 'height.bin', 'sky.webp', 'env.hdr', 'ground.webp', 'mask.webp', 'clouds.webp', ...(m.trees ? ['trees.webp', 'trees.json', 'trees.bin'] : []), ...(m.grass ? ['grass.webp'] : []), ...(m.city ? ['city.bin', 'avenue.webp'] : []), ...(m.earth ? ['earth.webp'] : [])]) assert.ok(existsSync(`assets/${id}/${f}`), `${id}/${f}`);
  for (const f of ['d', 'n', 'r']) assert.ok(existsSync(`assets/common/${m.road}_${f}.webp`), `${id} 길 ${f}`);
}
// 10. 가장 빠른 차가 내내 부스터로 달려도 길(5,840 m)이 남는다
assert.ok(Math.max(...R.CARS.map(c => R.topSpeed(c.cls, 5))) * R.RUN.boost * R.RUN.time < 5200);
console.log('모두 통과');
