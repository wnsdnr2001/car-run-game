// 화면 전체를 잇는다: 차고 ↔ 한 판 ↔ 결과, 저장, 화질 자동 조절
import * as THREE from 'three';
import { LIST, CARS, COLORS, CLASS_NAME, UPGRADES, RUN, carOf, upgradePrice, payout, pickTransforms, cleanSave, newSave, buyCar, buyUpgrade, engineOf } from './rules.js';
import { MAPS } from './maps.js';
import { buildWorld, START } from './world.js';
import { buildGarage } from './garage.js';
import { buildThings } from './things.js';
import { buildPost } from './post.js';
import { Fx } from './fx.js';
import { Run, initPhysics } from './run.js';
import { makeCar, preload } from './cars.js';
import * as snd from './sound.js';

const $ = id => document.getElementById(id), { sfx, say } = snd, wait = ms => new Promise(r => setTimeout(r, ms));
const KEY = 'car-run-game:save', num = n => Math.round(n).toLocaleString('ko-KR'), replay = (el, name) => { el.className = ''; void el.offsetWidth; el.className = name; };
const read = () => { try { return localStorage.getItem(KEY); } catch { return null; } };
let save = cleanSave(read());
const store = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { /* 저장이 막힌 브라우저 */ } };
snd.setSound(save.sound);

// ── 화면 ──
const renderer = new THREE.WebGLRenderer({ canvas: $('view'), powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
const camera = new THREE.PerspectiveCamera(62, 1, .4, 9000), world = buildWorld(renderer), scene = world.scene, garage = buildGarage(scene), fx = new Fx(scene), post = buildPost(renderer);
const QUALITY = [[2, 4, true], [1.5, 4, true], [1.25, 2, true], [1, 2, false], [.8, 0, false]]; let quality = 0; // 선명도, 계단 없애기, 빛 번짐
function resize() {
  const [q, msaa, bloom] = QUALITY[quality], p = Math.min(devicePixelRatio, q); renderer.setPixelRatio(p); renderer.setSize(innerWidth, innerHeight, false); const c = renderer.domElement;
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); post.resize(c.width, c.height, { msaa, bloom }); fx.resize(c.height, 66);
}
addEventListener('resize', resize); resize();
const show = id => { for (const s of ['garage', 'drive', 'result']) $(s).hidden = s !== id; };

// ── 차고 ──
const look = file => [COLORS[save.paint[file]], COLORS[save.wheel[file]]]; // 고른 색. 안 골랐으면 undefined = 원래 색
let at = Math.max(0, LIST.findIndex(c => c.file === save.selected)), mode = 'garage', run = null;
function refresh() {
  const c = LIST[at], own = save.owned.includes(c.file), can = !own && save.money >= c.price;
  $('money').textContent = num(save.money); $('best').textContent = num(save.best) + ' m';
  $('brand').textContent = c.brand; $('carname').textContent = `${c.name} · ${CLASS_NAME[c.cls]}`; $('lock').hidden = own;
  const go = $('go'); go.className = own ? 'go' : can ? 'buy' : 'poor'; go.disabled = false;
  go.innerHTML = own ? '▶ 출발!' : can ? `<span>🔓 🪙 ${num(c.price)}</span>` : `<i style="width:${save.money / c.price * 100}%"></i><span>🔒 🪙 ${num(c.price)}</span>`;
  $('dots').innerHTML = LIST.map((x, i) => `<i class="${i === at ? 'on' : ''} ${save.owned.includes(x.file) ? 'own' : save.money >= x.price ? 'can' : ''}"></i>`).join('');
  for (const [k, u] of Object.entries(UPGRADES)) {
    const p = upgradePrice(k, save[k]), b = $(k); b.classList.toggle('can', p !== undefined && save.money >= p);
    b.innerHTML = `<b>${u.icon}</b>${u.name}<span class="lv">${'●'.repeat(save[k])}${'○'.repeat(5 - save[k])}</span><span class="price">${p === undefined ? '⭐ 최고' : '🪙 ' + num(p)}</span>`;
  }
  $('sound').textContent = save.sound ? '🔊' : '🔇';
  for (const k of ['paint', 'wheel']) { $(k).style.visibility = own ? '' : 'hidden'; [...$(k).children].forEach((b, i) => b.classList.toggle('on', i > 0 && save[k][c.file] === i - 1)); }
  $('maps').innerHTML = Object.entries(MAPS).map(([id, m]) => `<button data-map="${id}" class="${id === save.map ? 'on' : ''}" aria-label="${m.name}">${m.icon}</button>`).join('');
}
for (const [k, icon] of [['paint', '🚗'], ['wheel', '🛞']]) { // 색 단추: 같은 색을 다시 누르면 원래 색
  $(k).innerHTML = `<b>${icon}</b>` + COLORS.map((c, i) => `<button data-i="${i}" style="background:#${c.toString(16).padStart(6, '0')}" aria-label="색 ${i + 1}"></button>`).join('');
  $(k).addEventListener('pointerdown', e => {
    const i = e.target.dataset.i, f = LIST[at].file; if (i === undefined || !save.owned.includes(f)) return; e.preventDefault(); snd.audio();
    if (save[k][f] === +i) delete save[k][f]; else save[k][f] = +i;
    store(); sfx.pop(); garage.paint(...look(f)); garage.hop(); refresh();
  });
}
$('maps').addEventListener('pointerdown', async e => { // 맵 고르기: 뒤의 세상이 바로 바뀐다
  const id = e.target.dataset.map; if (!id || id === save.map || busy) return; e.preventDefault(); snd.audio(); sfx.tap(); busy = true; $('wipe').className = 'on';
  try { await wait(180); await world.load(id); save.map = id; store(); refresh(); } catch (err) { console.error(err); sfx.no(); } finally { busy = false; $('wipe').className = ''; }
});
async function turn(d) {
  at = (at + d + LIST.length) % LIST.length; snd.audio(); sfx.tap(); refresh(); const c = LIST[at]; snd.prepEngine(engineOf(c));
  say('car_' + c.file).then(len => { if (LIST[at] === c && mode === 'garage') snd.rev(engineOf(c), len + .1); }); // 이름을 말한 뒤 부웅
  await garage.show(c.file, ...look(c.file)).catch(() => {});
}
const press = (id, fn) => $(id).addEventListener('pointerdown', e => { e.preventDefault(); snd.audio(); fn(); });
press('prev', () => turn(-1)); press('next', () => turn(1));
for (const k of Object.keys(UPGRADES)) press(k, () => {
  if (buyUpgrade(save, k)) { store(); sfx.buy(); garage.hop(); confetti(16); refresh(); const b = $(k); b.classList.remove('got'); void b.offsetWidth; b.classList.add('got'); } else sfx.no();
});
press('go', () => {
  const c = LIST[at];
  if (save.owned.includes(c.file)) { save.selected = c.file; store(); begin(); }
  else if (buyCar(save, c.file)) { store(); sfx.buy(); garage.hop(); confetti(40); refresh(); setTimeout(() => say('car_' + c.file), 500); }
  else { sfx.no(); const b = $('go'); b.classList.remove('shake'); void b.offsetWidth; b.classList.add('shake'); }
});
press('sound', () => { save.sound = !save.sound; snd.setSound(save.sound); store(); refresh(); });
// 🏆 를 3초 길게 누르면 처음부터 다시 (아빠용)
let hold = 0;
$('trophy').addEventListener('pointerdown', () => { hold = setTimeout(() => { $('ask').hidden = false; }, 3000); });
for (const e of ['pointerup', 'pointerleave', 'pointercancel']) $('trophy').addEventListener(e, () => clearTimeout(hold));
press('askno', () => { $('ask').hidden = true; });
press('askyes', () => { save = { ...newSave(), sound: save.sound, map: save.map }; store(); at = 0; $('ask').hidden = true; refresh(); garage.show(LIST[0].file, ...look(LIST[0].file)); });

async function toGarage() { mode = 'garage'; garage.visible(true); post.u.speed.value = 0; show('garage'); at = LIST.findIndex(c => c.file === save.selected); refresh(); await garage.show(save.selected, ...look(save.selected)); }

// ── 한 판 ──
const hud = {
  tick(r) {
    $('bar').style.width = Math.max(0, 1 - r.t / RUN.time) * 100 + '%'; $('bar').classList.toggle('low', r.t > RUN.time - 8);
    $('dist').textContent = num(r.dist) + ' m'; $('hits').textContent = r.cars; $('earn').textContent = num(payout(r.result(), save.bumper)); $('speed').textContent = Math.round(r.v * 3.6); post.u.speed.value = r.speedFx;
  },
  bang([x, y], text, kind = '') { // kind: big 쾅 벽, splash 바다에 풍덩
    const d = document.createElement('div'); d.className = 'bang ' + kind; d.innerHTML = `${kind === 'splash' ? '풍덩!' : kind === 'big' ? '쾅!!!' : '쾅!'}${text ? `<small>🪙${text}</small>` : ''}`;
    d.style.left = Math.max(90, Math.min(innerWidth - 90, x)) + 'px'; d.style.top = Math.max(190, Math.min(innerHeight * .6, y)) + 'px'; $('drive').append(d); setTimeout(() => d.remove(), kind === 'big' ? 1700 : 850);
  },
  transform(c) { replay($('flash'), 'go'); const b = $('newname'); b.innerHTML = `${c.brand}<small>${CLASS_NAME[c.cls]}</small>`; replay(b, 'go'); setTimeout(() => say('car_' + c.file), 350); },
  zone() { $('drive').classList.add('zone'); },
  boost() { const d = document.createElement('div'); d.className = 'zoom'; d.textContent = '부와아앙!'; $('drive').append(d); setTimeout(() => d.remove(), 1200); replay($('flash'), 'go rainbow'); },
  done() { finish(); },
};
let busy = false;
async function begin() {
  if (busy) return; busy = true; $('go').disabled = true;
  try {
    const info = carOf(save.selected), picks = pickTransforms(info.file, save.owned), lows = LIST.map(c => c.file);
    for (const n of ['roll3', 'roll2', 'roll1', ...picks.map(c => 'car_' + c.file)]) snd.loadClip(n);
    for (const c of [info, ...picks]) snd.prepEngine(engineOf(c));
    const trafficAll = lows.filter(f => f !== info.file).sort(() => Math.random() - .5);
    const paintOf = f => { const [paint, rim] = look(f); return { paint, rim }; };
    const [car, ...rest] = await Promise.all([makeCar(info.file, paintOf(info.file)), ...picks.map(c => makeCar(c.file, paintOf(c.file)).then(car => ({ car, info: c })).catch(() => null)), ...trafficAll.map(f => preload(f, true).catch(() => null))]);
    const transforms = rest.slice(0, picks.length).filter(Boolean), traffic = trafficAll.filter((f, i) => rest[picks.length + i]);
    garage.visible(false); run.start({ save, carInfo: info, car, transforms, traffic: traffic.length ? traffic : [info.file] });
    for (const t of transforms) { t.car.root.position.set(0, -20, START); scene.add(t.car.root); } // 미리 한 번 그려 두면 변신할 때 멈칫하지 않는다
    mode = 'run'; $('drive').classList.remove('zone'); show('drive'); hud.tick(run); run.update(0); post.compile(scene, camera); post.render(scene, camera);
    for (const t of transforms) scene.remove(t.car.root);
    snd.engineOn(engineOf(info));
    for (const n of [3, 2, 1]) { $('count').textContent = n; replay($('count'), 'go'); sfx.tick(); say('roll' + n); await awake(850); }
    $('count').textContent = '출발!'; replay($('count'), 'go'); sfx.go();
    run.go = true; run.phase = 'run';
  } catch (e) { console.error(e); snd.engineOff(); run.clear(); toGarage(); } finally { busy = false; }
}
const awake = async ms => { for (let t = 0; t < ms; t += 50) { await wait(50); while (document.hidden) await wait(200); } };

async function finish() {
  snd.engineOff(); const r = run.result(), total = payout(r, save.bumper), record = r.dist > save.best;
  save.money += total; if (record) save.best = r.dist; store(); // 화면을 닫아도 돈은 남는다
  const rows = [['🏁', num(r.dist) + ' m', payout({ dist: r.dist })], ['🪙', '× ' + r.coins, payout({ coins: r.coins })], ['🚗💥', '× ' + r.cars, payout({ cars: r.cars }, save.bumper)], ['📦💥', '× ' + (r.props + r.zone), r.props + r.zone]];
  $('rows').innerHTML = rows.map(([a, b]) => `<div><b>${a}</b><span>${b}</span><em>0</em></div>`).join(''); $('total').textContent = '0'; $('record').hidden = true; $('ok').disabled = true; show('result');
  let sum = 0;
  for (let i = 0; i < rows.length; i++) {
    const el = $('rows').children[i]; el.className = 'in'; const n = rows[i][2];
    for (let k = 1; k <= 12; k++) { const v = Math.round(n * k / 12); el.querySelector('em').textContent = '+' + num(v); $('total').textContent = num(sum + v); if (n && k % 2) sfx.count(); await wait(32); }
    sum += n; await wait(110);
  }
  $('total').textContent = num(total); sfx.win(); confetti(record ? 60 : 26); if (record) $('record').hidden = false; $('ok').disabled = false;
}
press('ok', () => { if (!$('ok').disabled) { run.clear(); toGarage(); } });
function confetti(n) { for (let i = 0; i < n; i++) { const c = document.createElement('div'); c.className = 'confetti'; c.style.cssText = `left:${Math.random() * 100}%;background:hsl(${Math.random() * 360} 90% 60%);animation-delay:${Math.random() * .5}s;animation-duration:${1.4 + Math.random()}s`; document.body.append(c); setTimeout(() => c.remove(), 3000); } }

// 손가락: 닿은 곳으로 차가 따라온다
const steer = e => { if (run && mode === 'run') run.targetX = Math.max(-4.3, Math.min(4.3, (e.clientX / innerWidth - .5) * 11)); };
addEventListener('pointerdown', steer); addEventListener('pointermove', e => { if (e.pointerType !== 'mouse' || e.buttons) steer(e); });
addEventListener('contextmenu', e => e.preventDefault());

// ── 매 장면 ──
let last = performance.now(), slowFor = 0, fpsN = 0, fpsT = 0; const stats = { fps: 0 };
function frame(now) {
  requestAnimationFrame(frame); const real = Math.min(.1, (now - last) / 1000); last = now; if (document.hidden) return;
  if (mode === 'garage') { garage.update(real, camera); world.update(camera, 0, garage.at.z, real); } else run.update(Math.min(real, .05)); post.render(scene, camera);
  fpsN++; fpsT += real;
  if (fpsT >= 1) { // 1초마다 재서 2초 이어서 느리면 화질을 한 단계 낮춘다
    stats.fps = fpsN / fpsT; slowFor = !busy && stats.fps < 46 ? slowFor + 1 : 0; fpsN = fpsT = 0;
    if (slowFor >= 2) { slowFor = 0; if (quality < QUALITY.length - 1) { quality++; resize(); } else if (world.sun.castShadow) world.sun.castShadow = false; }
  }
}
document.addEventListener('visibilitychange', () => { last = performance.now(); document.hidden ? snd.sleep() : snd.wake(); });

await Promise.all([initPhysics(), world.load(save.map).catch(e => { if (save.map === newSave().map) throw e; save.map = newSave().map; return world.load(save.map); }), garage.show(save.selected, ...look(save.selected)).catch(() => {}), buildThings(scene).then(t => { run = new Run(world, fx, camera, hud, t); })]);
run.clear(); show('garage'); refresh(); garage.update(0, camera); world.update(camera, 0, garage.at.z, 0); post.compile(scene, camera); post.render(scene, camera); $('loading').classList.add('bye'); setTimeout(() => $('loading').remove(), 600); last = performance.now(); requestAnimationFrame(frame);
for (const c of LIST) preload(c.file, true).catch(() => {}); // 도로의 다른 차들을 미리 받아 둔다
window.game = { get run() { return run; }, get save() { return save; }, stats, renderer, world, camera, get quality() { return quality; }, total: CARS.length }; // 점검용

if ('serviceWorker' in navigator) {
  // 새 버전이 깔리면 차고에 있을 때 한 번 새로 고친다 (처음 설치 때는 안 함)
  const updating = !!navigator.serviceWorker.controller; let reloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', async () => { if (!updating || reloaded) return; reloaded = true; while (mode !== 'garage' || busy) await wait(500); location.reload(); });
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).catch(() => {});
}
