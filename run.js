// 한 판: 달리기, 쾅, 변신, 쾅 존. 내 차는 물리로 굴리지 않고, 들이받힌 것만 물리(Rapier)로 날아간다.
import * as THREE from 'three';
import RAPIER from 'rapier';
import { RUN, topSpeed, recoverTime, pickRow, carPay, KMH, engineOf } from './rules.js';
import { LANES, START, canvasTex } from './world.js';
import { PILES, SOLID, WALL } from './things.js';
import { makeCar } from './cars.js';
import { TIRE } from './fx.js';
import { sfx, engineSpeed, engineOn } from './sound.js';

const rnd = (a, b) => a + Math.random() * (b - a), pick = a => a[Math.floor(Math.random() * a.length)], clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const C = (h, k = 1) => new THREE.Color(h).multiplyScalar(k), BITS = { wood: [C(0xb58a5a), C(0x8d6a42), C(0xd2aa78)], tin: [C(0xe03131), C(0x1971c2), C(0xced4da)], white: [C(0xffffff), C(0xe01e37)], hay: [C(0xd8b45a), C(0xb98f45)], duck: [C(0xffcc14), C(0xff9a12)], party: [0xff3b5c, 0xffc233, 0x3ddc5a, 0x339af0, 0xb24dff].map(h => C(h)), cone: [C(0xff5a12), C(0xffffff)], rubber: [C(0x1c1e21), C(0x33363a)], snow: [C(0xffffff), C(0xdcecff)], ice: [C(0xb5e4ff, 1.2), C(0xeefaff, 1.2)], rock: [C(0x8f8a84), C(0x5f5b57)] };
const PINK = C(0xff8af0, 1.4), GOLD = C(0xffe066, 1.4), SIDE = { x: 0, y: 0, z: Math.SQRT1_2, w: Math.SQRT1_2 };
// 물리 크기: h 반높이, r 옆으로 반폭
const shapeOf = ({ half, ball, lie, round }) => half ? { h: half[1], r: half[0], col: () => RAPIER.ColliderDesc.cuboid(...half) } : ball ? { h: ball, r: ball, col: () => RAPIER.ColliderDesc.ball(ball) } : lie ? { h: lie[0], r: lie[1], col: () => RAPIER.ColliderDesc.cylinder(lie[1], lie[0]).setRotation(SIDE) } : { h: round[1], r: round[0], col: () => RAPIER.ColliderDesc.cylinder(round[1], round[0]) };
export const initPhysics = () => RAPIER.init();

export class Run {
  constructor(world, fx, camera, hud, things) {
    Object.assign(this, { world, fx, camera, hud, things, scene: world.scene, active: false, speedFx: 0 });
    const s = this.scene;
    this.phys = new RAPIER.World({ x: 0, y: -15, z: 0 });
    this.floor = this.phys.createCollider(RAPIER.ColliderDesc.cuboid(400, 1, 9000).setTranslation(0, -1, -8000).setFriction(.8));
    this.kinds = Object.fromEntries(Object.entries(SOLID).map(([k, v]) => [k, { pool: things[k], snd: v.snd, bits: BITS[v.bits], ...shapeOf(v) }])); this.o = new THREE.Object3D();
    // ? 상자
    const q = canvasTex(256, 256, (x) => { const g = x.createLinearGradient(0, 0, 256, 256); g.addColorStop(0, '#7048e8'); g.addColorStop(1, '#f03e9e'); x.fillStyle = g; x.fillRect(0, 0, 256, 256); x.strokeStyle = '#ffe066'; x.lineWidth = 20; x.strokeRect(10, 10, 236, 236); x.fillStyle = '#fff'; x.font = '900 190px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('?', 128, 138); });
    this.boxProto = new THREE.Mesh(new THREE.BoxGeometry(1.7, 1.7, 1.7), new THREE.MeshStandardMaterial({ map: q, emissive: 0xffffff, emissiveIntensity: .55, emissiveMap: q, roughness: .25 })); this.boxProto.castShadow = true;
    // 초록 발판
    const pad = canvasTex(256, 512, (x) => { const g = x.createLinearGradient(0, 0, 0, 512); g.addColorStop(0, 'rgba(47,220,90,.75)'); g.addColorStop(1, 'rgba(20,130,60,.35)'); x.fillStyle = g; x.fillRect(0, 0, 256, 512); x.strokeStyle = '#eaffea'; x.lineWidth = 40; for (let i = 0; i < 3; i++) { x.beginPath(); x.moveTo(40, 190 + i * 140); x.lineTo(128, 100 + i * 140); x.lineTo(216, 190 + i * 140); x.stroke(); } x.strokeStyle = '#8dff9d'; x.lineWidth = 14; x.strokeRect(7, 7, 242, 498); });
    this.padProto = new THREE.Mesh(new THREE.PlaneGeometry(2.9, 6), new THREE.MeshBasicMaterial({ map: pad, color: new THREE.Color(1.5, 1.5, 1.5), transparent: true, depthWrite: false })); this.padProto.rotation.x = -Math.PI / 2;
    // 쾅 존 바닥 줄무늬와 깃발 문
    const stripe = canvasTex(256, 256, (x) => { x.fillStyle = '#ffd43b'; x.fillRect(0, 0, 256, 256); x.fillStyle = '#e03131'; for (let i = -2; i < 6; i++) { x.beginPath(); x.moveTo(i * 128, 256); x.lineTo(i * 128 + 64, 256); x.lineTo(i * 128 + 192, 0); x.lineTo(i * 128 + 128, 0); x.fill(); } }, { repeat: [3, 3] });
    const zone = this.zoneArt = new THREE.Group(), mat = new THREE.MeshBasicMaterial({ map: stripe }), floor = new THREE.Mesh(new THREE.PlaneGeometry(10.6, 12), new THREE.MeshStandardMaterial({ map: stripe, roughness: .8 })); floor.rotation.x = -Math.PI / 2; floor.position.set(0, .03, 9); floor.receiveShadow = true;
    const bang = new THREE.Mesh(new THREE.PlaneGeometry(9.5, 2.4), new THREE.MeshBasicMaterial({ map: canvasTex(1024, 258, (x, w, h) => { x.fillStyle = '#e03131'; x.fillRect(0, 0, w, h); x.strokeStyle = '#ffd43b'; x.lineWidth = 16; x.strokeRect(8, 8, w - 16, h - 16); x.font = '170px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; for (const k of [.18, .5, .82]) x.fillText('💥', w * k, h * .55); }) })); bang.position.set(0, 9.4, 3);
    for (const x of [-5.9, 5.9]) { const p = new THREE.Mesh(new THREE.BoxGeometry(.5, 10.6, .5), mat); p.position.set(x, 5.3, 3); p.castShadow = true; zone.add(p); }
    zone.add(floor, bang); zone.visible = false; s.add(zone);
  }

  // mine: 내 차 파일, others: 변신할 차(미리 불러 둔 makeCar 결과), traffic: 다른 차 파일들
  start({ save, carInfo, car, transforms, traffic }) {
    this.clear(); const cfg = this.cfg = this.world.map.cfg; this.floor.setHalfExtents({ x: cfg.sea ? 7.6 : 400, y: 1, z: 9000 }); this.fx.dustColor.setRGB(...(cfg.dust || [.5, .42, .27])); // 바다에서는 다리 밖으로 떨어진다
    Object.assign(this, {
      save, carInfo, car, transforms: [...transforms], trafficPool: traffic, cls: carInfo.cls, active: true, go: false, phase: 'ready',
      t: 0, z: START, x: 0, vx: 0, v: 0, targetX: 0, slow: 0, recover: 0, recoverFrom: 0, boost: 0, launch: 0, shake: 0, roll: 0, yaw: 0, zoneT: 0, spin: 0,
      zoneZ: undefined, dist: 0, coins: 0, cars: 0, propsHit: 0, zoneHit: 0, nextRow: RUN.firstRow, boxes: [...RUN.boxAt], lastLane: 1, sndT: {},
    });
    car.root.position.set(0, 0, START); car.root.rotation.set(0, 0, 0); this.scene.add(car.root); this.zoneArt.visible = false;
    this.cam(0, true);
  }
  get top() { return topSpeed(this.cls, this.save.engine); }
  result() { return { dist: Math.round(this.dist), coins: this.coins, cars: this.cars, props: this.propsHit, zone: this.zoneHit }; }

  clear() {
    for (const p of this.props || []) this.phys.removeRigidBody(p.body);
    for (const c of this.traffic || []) { if (c.body) this.phys.removeRigidBody(c.body); this.scene.remove(c.car.root); }
    for (const i of this.items || []) if (i.mesh) this.scene.remove(i.mesh);
    if (this.car) this.scene.remove(this.car.root);
    this.props = []; this.traffic = []; this.items = []; this.active = false; this.zoneArt.visible = false; this.fx.clear(); for (const k of Object.keys(SOLID)) this.things[k].clear(); this.things.coin.clear();
  }
  sound(name, gap = .12) { if (!(this.t - (this.sndT[name] ?? -9) < gap)) { this.sndT[name] = this.t; sfx[name](); } }

  // ── 놓기 ──
  prop(type, x, y, z, yaw = 0, zone = false) {
    const k = this.kinds[type], i = this.props.length > 110 ? undefined : k.pool.take(type === 'drum' ? pick([0xffffff, 0xff9a8a, 0x9ac8ff]) : undefined); if (i === undefined) return;
    const body = this.phys.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(x, y + k.h, z).setRotation({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) }).setAngularDamping(.4));
    this.phys.createCollider(k.col().setDensity(1).setFriction(.6).setRestitution(.22), body); body.sleep();
    this.props.push({ k, i, body, zone, z0: z, x0: x, y0: y + k.h, born: this.t, kick: -9, hit: false, gone: 0 });
  }
  spawnRow(at) { // at: 만나는 시각
    const gap = at - this.t, dz = this.top * gap, lane = () => { let l; do l = Math.floor(Math.random() * 3); while (l === this.lastLane && Math.random() < .6); return this.lastLane = l; };
    const z = this.z - dz;
    if (this.boxes.length && at >= this.boxes[0] - .8) {
      this.boxes.shift(); const m = this.boxProto.clone(); m.position.set(LANES[lane()], 1.45, z); this.scene.add(m); this.items.push({ type: 'box', mesh: m, born: this.t }); return;
    }
    const kind = pickRow();
    if (kind === 'car') {
      const a = lane(), n = Math.random() < .5 ? 2 : 1;
      for (let i = 0; i < n; i++) this.spawnCar(LANES[(a + i * pick([1, 2])) % 3], this.z - (this.top * (1 - RUN.traffic)) * gap - 2 - i * rnd(3, 9));
    } else if (kind === 'coins') {
      const x = LANES[lane()], n = pick([3, 4]), step = clamp(this.top * .13, 3.6, 9);
      for (let i = 0; i < n; i++) { const c = this.things.coin.take(); if (c !== undefined) this.items.push({ type: 'coin', i: c, x, z: z - i * step, born: this.t }); }
    } else if (kind === 'pad') {
      const m = this.padProto.clone(); m.position.set(LANES[lane()], .04, z); this.scene.add(m); this.items.push({ type: 'pad', mesh: m, born: this.t });
    } else if (kind === 'props') {
      const list = PILES[pick(this.cfg.piles)](), wide = Math.max(...list.map(([k, x]) => Math.abs(x) + this.kinds[k].r)), x = clamp(LANES[lane()], wide - 5.5, 5.5 - wide); // 난간에 안 걸리게
      for (const [k, dx, y, dz, yaw] of list) this.prop(k, x + dx, y, z + dz, yaw);
    }
  }
  async spawnCar(x, z) {
    const car = await makeCar(pick(this.trafficPool), { lo: true, recolor: true }); if (!this.active) return;
    car.root.position.set(x, 0, z); this.scene.add(car.root);
    this.traffic.push({ car, x, z, born: this.t, v: this.top * RUN.traffic, half: car.size.clone().multiplyScalar(.5), body: null, kick: -9 });
  }
  buildZone() { // 벽 35개 + 앞줄 6개. 무엇으로 쌓을지는 맵마다 다르다
    const z = this.zoneZ = this.z - this.v * (RUN.time - this.t) - Math.max(this.v, this.top * .8) * 1.5;
    for (const c of this.traffic) if (!c.body && c.z < z + 40) c.dead = true;
    for (const p of this.props) if (p.z0 < z + 14 && !p.hit) p.gone = 99;
    for (const i of this.items) if ((i.mesh ? i.mesh.position.z : i.z) < z + 10) i.dead = true;
    const [brick, front] = this.cfg.wall, [w, h] = WALL[brick];
    for (let r = 0; r < 5; r++) for (let c = 0; c < 7; c++) this.prop(brick, (c - 3) * w + (r % 2 ? .14 : -.14), r * h, z + rnd(-.03, .03), rnd(-.03, .03), true);
    for (let i = 0; i < 6; i++) this.prop(front, -4.4 + i * 1.76, 0, z + 2.2, rnd(-.4, .4), true);
    this.zoneArt.position.z = z; this.zoneArt.visible = true;
  }

  // ── 쾅 ──
  hitCar(c) {
    const { fx, save } = this, p = c.car.root.position, side = Math.sign(p.x - this.x) || pick([-1, 1]), first = !c.body, b = save.bumper;
    if (first) {
      c.body = this.phys.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(p.x, c.half.y + .05, p.z).setAngularDamping(.25));
      this.phys.createCollider(RAPIER.ColliderDesc.cuboid(c.half.x * .92, c.half.y * .8, c.half.z * .95).setDensity(.35).setFriction(.45).setRestitution(.3), c.body);
      c.car.under.visible = false;
    }
    const boosting = this.boost > 0; // 부스터 중에는 들이받아도 느려지지 않는다
    c.kick = this.t; const before = this.v, after = first && !boosting ? Math.min(this.v, this.top * RUN.hitSpeed) : this.v;
    c.body.setLinvel({ x: side * rnd(1.5, 5) + (p.x - this.x) * 1.2, y: first ? 7.2 + b * .85 + before * .03 : 4.5, z: -(after + 9 + b * 2 + before * .12) }, true);
    c.body.setAngvel({ x: -rnd(3, 6.5) - b * .5, y: side * rnd(-3, 3), z: -side * rnd(2.5, 6) }, true);
    fx.crash((p.x + this.x) / 2, .9, this.z - 2, after + 4, first ? 1 : .4);
    if (!first) { this.sound('wood'); return; }
    if (!boosting) { this.v = after; this.recover = this.recoverFrom = recoverTime(save.tire); this.slow = .25; }
    this.shake = .55; this.cars++;
    sfx.boom(); navigator.vibrate?.(60); this.hud.bang(this.screen(p.x, 5, p.z), `+${carPay(b)}`);
  }
  kickProp(p, power = 1) {
    const t = p.body.translation(), b = this.save.bumper, d = clamp((t.x - this.x) / 1.2, -1.4, 1.4), first = this.t - p.kick > 1.5;
    p.kick = this.t;
    p.body.setLinvel({ x: d * rnd(2.5, 6) + rnd(-1.5, 1.5), y: rnd(2.5, 6) + b * .5 + (t.y > 1.4 ? 1 : 0), z: -(this.v * rnd(.92, 1.06) + rnd(3, 8) + b) * power }, true);
    p.body.setAngvel({ x: rnd(-9, 2), y: rnd(-6, 6), z: rnd(-6, 6) }, true);
    if (first) { this.fx.debris(t.x, t.y, t.z, this.v * .8, 5, p.k.bits, .9); this.sound(p.k.snd, .09); if (!p.zone) this.shake = Math.max(this.shake, .16); }
  }
  burst() { // 쾅 존: 부딪힌 곳에서 가까울수록 세게. 빠르고 범퍼가 셀수록 멀리까지
    const b = this.save.bumper, k = .55 + b * .13 + this.v / 90, far = 2.2 + b * .5 + this.v / 45;
    for (const p of this.props) if (p.zone) {
      const t = p.body.translation(), dx = t.x, dy = t.y - .9, d = Math.hypot(dx, dy) || .1, w = k * Math.exp(-d / far); if (w < .22) continue;
      p.kick = this.t; p.body.setLinvel({ x: dx / d * w * 8 + rnd(-1.5, 1.5), y: w * rnd(4, 10), z: -w * rnd(12, 26) }, true); p.body.setAngvel({ x: -w * rnd(2, 9), y: rnd(-5, 5) * w, z: rnd(-6, 6) * w }, true);
    }
    for (const s of [-2.4, 2.4]) this.fx.crash(s, 2.6, this.zoneZ + .5, this.v * .4, .8, this.kinds[this.cfg.wall[0]].bits);
  }
  boostNow() { // 부와아앙: 앞이 들리며 튀어 나가고 무지개가 남는다
    this.boost = RUN.boostTime; this.recover = 0; this.launch = 1; this.shake = Math.max(this.shake, .4); this.v = Math.max(this.v, this.top);
    sfx.boost(); navigator.vibrate?.(90); this.fx.ring(this.x, 1, this.z, -this.v); this.hud.boost();
  }
  transform() {
    const next = this.transforms.shift(); if (!next) return;
    const { car } = next, old = this.car; car.root.position.copy(old.root.position); car.root.rotation.copy(old.root.rotation);
    this.scene.remove(old.root); this.scene.add(car.root); this.car = car; this.spin = 1;
    if (KMH[next.info.cls] > KMH[this.cls]) this.cls = next.info.cls;
    this.fx.ring(this.x, 1, this.z - 1.5, -this.v, [PINK, PINK, GOLD, GOLD]);
    sfx.transform(); engineOn(engineOf(next.info)); this.boostNow(); this.hud.transform(next.info);
  }
  screen(x, y, z) { const v = new THREE.Vector3(x, y, z).project(this.camera); return [(v.x * .5 + .5) * innerWidth, (-v.y * .5 + .5) * innerHeight]; }

  // ── 매 순간 ──
  update(real) {
    if (!this.active) return;
    const scale = this.slow > 0 ? .3 : 1; this.slow = Math.max(0, this.slow - real); const dt = real * scale;
    if (this.go) this.drive(dt); else this.cam(real);
    this.objects(dt); this.fx.update(dt); this.world.update(this.camera, this.x, this.z, dt);
    engineSpeed(this.go ? this.v * scale ** .3 : 6, this.boost > 0);
  }
  drive(dt) {
    this.t += dt; const { top, car } = this, ending = this.phase !== 'run';
    // 속도
    this.boost = Math.max(0, this.boost - dt); const goal = top * (this.boost > 0 && !ending ? RUN.boost : 1);
    if (this.phase === 'crash' || this.phase === 'done') this.v += ((this.phase === 'done' ? 0 : top * .25) - this.v) * Math.min(1, dt * 2);
    else if (this.recover > 0) { this.recover -= dt; const k = 1 - Math.max(0, this.recover) / this.recoverFrom; this.v = Math.max(this.v, top * (RUN.hitSpeed + (1 - RUN.hitSpeed) * k)); }
    else this.v = this.v < goal ? Math.min(goal, this.v + top / RUN.speedUp * dt * (this.boost > 0 ? 2 : 1)) : Math.max(goal, this.v - top * .5 * dt);
    const step = this.v * dt; this.z -= step; if (!ending) this.dist += step;
    // 손가락 따라가기 + 기울기
    const tx = ending ? 0 : this.targetX, old = this.x; this.x += (tx - this.x) * (1 - Math.exp(-dt / (ending ? .35 : .13)));
    const vx = dt > 0 ? (this.x - old) / dt : 0; this.yaw += (clamp(-vx * .035, -.32, .32) - this.yaw) * Math.min(1, dt * 12); this.roll += (clamp(vx * .012, -.1, .1) - this.roll) * Math.min(1, dt * 9);
    this.spin = Math.max(0, this.spin - dt * 1.7); const sp = this.spin * this.spin * Math.PI * 2;
    car.root.position.set(this.x, 0, this.z); car.root.rotation.y = this.yaw + sp; car.body.rotation.z = this.roll; this.launch = Math.max(0, this.launch - dt * 1.6); const up = Math.sin(this.launch * Math.PI);
    car.body.position.y = Math.sin(this.t * 31) * .006 + Math.sin(this.spin * Math.PI) * .7 + up * .45;
    car.body.rotation.x = (this.recover > 0 ? -.02 * this.recover : 0) + up * .16;
    for (const w of car.wheels) w.rotation.x -= step / .34;
    const boosting = this.boost > 0 && !ending, tail = this.z + car.size.z / 2;
    if (boosting) { for (const s of [-.5, .5]) this.fx.flame(this.x + s, .38, tail, 0, 0, -this.v); for (let i = 0; i < 2; i++) this.fx.star(this.x, .2, tail, 0, -this.v); }
    this.fx.trail.update(dt, boosting, this.x, .26, tail - .2, car.size.x * .95);
    if (Math.abs(vx) > 5 && Math.random() < .5) this.fx.dust(this.x + pick([-.8, .8]), 0, this.z + 1.4, this.v, .8, TIRE); if (this.cfg.roadDust && this.v > 9 && Math.random() < dt * 34) this.fx.dust(this.x + pick([-.7, .7]), 0, tail, this.v, 1.1);
    // 일정
    if (this.phase === 'run') {
      const lead = clamp(230 / top, 3, 8);
      while (this.nextRow <= RUN.lastRow && this.nextRow - this.t < lead) { this.spawnRow(this.nextRow); this.nextRow += RUN.rowGap; }
      if (this.zoneZ === undefined && this.t > RUN.time - 2.2) this.buildZone();
      if (this.t >= RUN.time) { this.phase = 'zone'; this.boost = 0; this.hud.zone(); }
    } else if (this.phase === 'zone' && this.z - car.size.z / 2 - step < this.zoneZ + 2.6) {
      this.phase = 'crash'; this.zoneT = 0; this.slow = 1.3; this.shake = 1; this.burst(); sfx.big(); navigator.vibrate?.([120, 60, 200]);
      this.fx.crash(0, 1.4, this.zoneZ + 1, this.v * .5, 1.6, this.kinds[this.cfg.wall[0]].bits); this.hud.bang([innerWidth / 2, innerHeight * .34], '', 'big');
    } else if (this.phase === 'crash') { this.zoneT += dt; if (this.zoneT > 2.2) { this.phase = 'done'; this.hud.done(); } }
    this.speedFx += ((boosting ? .85 : ending ? 0 : this.v / 260) - this.speedFx) * Math.min(1, dt * 5); this.cam(dt); this.hud.tick(this);
  }
  objects(dt) {
    const { x, z } = this, hz = this.car.size.z / 2, hx = this.car.size.x / 2 * .88, reach = this.v * dt, power = this.phase === 'crash' ? .25 + this.save.bumper * .22 + this.v / 90 : 0;
    const grow = b => Math.min(1, .15 + (this.t - b) * 4);
    // 다른 차
    for (const c of this.traffic) {
      const p = c.car.root.position;
      if (!c.body) {
        if (this.go) c.z -= c.v * dt; p.set(c.x, 0, c.z); c.car.root.scale.setScalar(grow(c.born));
        if (this.phase === 'run' && Math.abs(p.x - x) < c.half.x + hx - .12 && z - hz - reach < p.z + c.half.z && z + hz > p.z - c.half.z) this.hitCar(c);
        else for (const o of this.props) if (Math.abs(o.x0 - p.x) < 1.6 && Math.abs(o.z0 - p.z) < c.half.z + .5 && this.t - o.kick > 1) { o.kick = this.t; o.body.setLinvel({ x: rnd(-4, 4), y: rnd(2, 5), z: -c.v * 1.2 }, true); }
      } else {
        const t = c.body.translation(), r = c.body.rotation(); c.car.root.quaternion.set(r.x, r.y, r.z, r.w);
        this.o.position.set(0, -c.half.y, 0).applyQuaternion(c.car.root.quaternion); p.set(t.x + this.o.position.x, t.y + this.o.position.y, t.z + this.o.position.z);
        if (this.cfg.sea && t.y < -1 && !c.dead) { c.dead = true; this.fx.splash(t.x, -1.7, t.z, this.v * .5, 1.1); sfx.splash(); this.hud.bang(this.screen(t.x, 1, t.z), '', 'splash'); }
        if (this.t - c.kick > .7 && Math.abs(t.x - x) < 1.9 && t.y < 1.9 && Math.abs(t.z - z) < hz + 1.6) this.hitCar(c);
      }
      if (p.z > z + 14 || c.dead || (c.body && this.t - c.kick > 5)) { c.gone = true; this.scene.remove(c.car.root); if (c.body) this.phys.removeRigidBody(c.body); }
    }
    this.traffic = this.traffic.filter(c => !c.gone);
    // 상자·드럼통·고깔
    if (dt > 0) { this.phys.timestep = Math.min(dt, 1 / 30); this.phys.step(); }
    for (const p of this.props) {
      const t = p.body.translation(), near = Math.abs(t.x - x) < hx + p.k.r + (p.zone ? power : 0) && t.y < this.car.size.y + p.k.h + (p.zone ? power : 0) && z - hz - reach < t.z + p.k.r && z + hz > t.z - p.k.r;
      if (near && this.t - p.kick > .3 && this.go) this.kickProp(p, this.phase === 'crash' ? rnd(.5, 1) : 1);
      if (!p.hit && this.t - p.born > .2 && (Math.hypot(t.x - p.x0, t.z - p.z0) > .35 || t.y < p.y0 - .35)) { p.hit = true; p.zone ? this.zoneHit++ : this.propsHit++; }
      if (p.hit) p.gone += dt; if (this.cfg.sea && t.y < -1.5 && p.gone < 90) { p.gone = 99; this.fx.splash(t.x, -1.7, t.z, this.v * .4, .5); this.sound('splash', .25); }
      if (p.gone > 4.5 || t.z > z + 14) { p.dead = true; this.phys.removeRigidBody(p.body); p.k.pool.put(p.i); continue; }
      p.k.pool.set(p.i, t.x, t.y, t.z, this.o.quaternion.copy(p.body.rotation()), grow(p.born));
    }
    this.props = this.props.filter(p => !p.dead);
    // 동전, 발판, ? 상자
    for (const i of this.items) {
      const iz = i.mesh ? i.mesh.position.z : i.z, ix = i.mesh ? i.mesh.position.x : i.x, g = grow(i.born);
      const got = this.phase === 'run' && z - hz - reach < iz + (i.type === 'pad' ? 3 : 1) && z + hz > iz - 1 && Math.abs(ix - x) < (i.type === 'box' ? 2.4 : 2);
      if (i.type === 'coin') {
        if (got) { this.coins++; i.dead = true; this.sound('coin', .05); for (let k = 0; k < 8; k++) this.fx.spark.add(ix, 1, iz, rnd(-4, 4), rnd(0, 5), -this.v + rnd(-3, 3), .35, .4, GOLD, 1, 0, 8); }
        this.o.rotation.set(0, this.t * 3.4 + iz * .12, 0); this.things.coin.set(i.i, ix, 1.1, iz, this.o.quaternion, g);
      } else if (i.type === 'box') { i.mesh.rotation.set(.18, this.t * 1.9, .1); i.mesh.position.y = 1.5 + Math.sin(this.t * 3) * .16; i.mesh.scale.setScalar(g); if (got) { i.dead = true; this.transform(); } }
      else { i.mesh.scale.setScalar(g); if (got && !i.used) { i.used = true; this.boostNow(); } }
      if (i.dead || iz > z + 12) { i.dead = true; if (i.mesh) this.scene.remove(i.mesh); else this.things.coin.put(i.i); }
    }
    this.items = this.items.filter(i => !i.dead); this.o.rotation.set(0, 0, 0);
  }
  cam(dt, snap) {
    const c = this.camera, zone = this.phase === 'crash' || this.phase === 'done' ? 1 : 0, k = snap ? 1 : Math.min(1, dt * 8);
    this.zoneCam = snap ? 0 : this.zoneCam + (zone - this.zoneCam) * Math.min(1, dt * 7); const q = this.zoneCam;
    this.camX = snap ? 0 : this.camX + (this.x * .88 - this.camX) * k;
    const fov = 62 + clamp(this.v / 78, 0, 1.3) * 12 + (this.boost > 0 ? 9 : 0); c.fov += ((zone ? 64 : fov) - c.fov) * k; c.updateProjectionMatrix();
    this.shake = Math.max(0, this.shake - dt * 1.7); const s = this.shake * this.shake * .55;
    const low = this.go ? 0 : 1; this.low = snap ? 1 : this.low + (low - this.low) * Math.min(1, dt * 2.2);
    const lerp = THREE.MathUtils.lerp, stop = this.zoneZ ?? 0; // 쾅 존에서는 카메라가 벽 앞에 멈춰서 본다
    c.position.set(lerp(this.camX + this.low * 2.6, 2.6, q) + rnd(-s, s), lerp(3.55 - this.low * 1.5, 4.4, q) + rnd(-s, s), lerp(this.z + 8.3 - this.low * 1.4, stop + 15.5, q));
    c.lookAt(lerp(this.camX * 1.05, 0, q) + rnd(-s, s) * .6, lerp(.95, 2.1, q), lerp(this.z - 11 + this.low * 11.4, stop - 5, q));
  }
}
