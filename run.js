// 한 판: 달리기, 쾅, 변신, 쾅 존. 내 차는 물리로 굴리지 않고, 들이받힌 것만 물리(Rapier)로 날아간다.
import * as THREE from 'three';
import RAPIER from 'rapier';
import { RUN, topSpeed, recoverTime, pickRow, carPay, KMH, engineOf } from './rules.js';
import { LANES, canvasTex } from './world.js';
import { makeCar } from './cars.js';
import { sfx, engineSpeed, engineOn } from './sound.js';

const rnd = (a, b) => a + Math.random() * (b - a), pick = a => a[Math.floor(Math.random() * a.length)], clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const WOOD = [0xd9a066, 0xb9783c, 0xe8c08a].map(c => new THREE.Color(c)), TIN = [0xe03131, 0x1971c2, 0xced4da].map(c => new THREE.Color(c)), RUBBER = [0xff6b00, 0xffffff].map(c => new THREE.Color(c));
export const initPhysics = () => RAPIER.init();

// 길에 놓이는 물건: 모양, 물리 크기, 무게
function propKinds() {
  const crate = canvasTex(256, 256, (x, w) => {
    x.fillStyle = '#c98f52'; x.fillRect(0, 0, w, w);
    for (let i = 0; i < 5; i++) { x.fillStyle = ['#d39c60', '#c48a4d', '#cf9658', '#bd8347', '#d7a267'][i]; x.fillRect(0, i * 51.2, w, 49); x.fillStyle = 'rgba(70,35,10,.5)'; x.fillRect(0, i * 51.2 + 48, w, 3); }
    for (let i = 0; i < 150; i++) { x.fillStyle = `rgba(90,50,20,${Math.random() * .16})`; x.fillRect(Math.random() * w, Math.random() * w, 20 + Math.random() * 70, 1.5); }
    x.strokeStyle = '#a56d34'; x.lineWidth = 34; x.strokeRect(15, 15, 226, 226); x.beginPath(); x.moveTo(28, 228); x.lineTo(228, 28); x.stroke();
    x.strokeStyle = 'rgba(60,30,8,.55)'; x.lineWidth = 3; x.strokeRect(32, 32, 192, 192); x.strokeRect(1, 1, 254, 254);
    x.fillStyle = '#5b3a1a'; for (const a of [16, 240]) for (const b of [16, 240]) { x.beginPath(); x.arc(a, b, 5, 0, 7); x.fill(); }
  });
  const drumTex = canvasTex(256, 256, (x, w) => { x.fillStyle = '#fff'; x.fillRect(0, 0, w, w); x.fillStyle = 'rgba(0,0,0,.28)'; for (const y of [0, 80, 168, 248]) x.fillRect(0, y, w, 7); x.fillStyle = '#ffd43b'; x.fillRect(0, 104, w, 46); x.fillStyle = '#212529'; for (let i = -1; i < 9; i++) { x.beginPath(); x.moveTo(i * 32, 150); x.lineTo(i * 32 + 16, 150); x.lineTo(i * 32 + 34, 104); x.lineTo(i * 32 + 18, 104); x.fill(); } });
  const coneTex = canvasTex(32, 128, (x, w, h) => { x.fillStyle = '#ff5a00'; x.fillRect(0, 0, w, h); x.fillStyle = '#fff'; x.fillRect(0, 40, w, 20); x.fillRect(0, 76, w, 14); });
  const coneGeo = new THREE.LatheGeometry([[.3, 0], [.3, .06], [.2, .07], [.05, .74], [0, .75]].map(p => new THREE.Vector2(...p)), 18).translate(0, -.375, 0);
  return {
    crate: { geo: new THREE.BoxGeometry(1.1, 1.1, 1.1), mat: new THREE.MeshStandardMaterial({ map: crate, roughness: .8 }), h: .55, r: .62, col: () => RAPIER.ColliderDesc.cuboid(.55, .55, .55), n: 80, bits: WOOD, snd: 'wood' },
    drum: { geo: new THREE.CylinderGeometry(.42, .42, 1.15, 20), mat: new THREE.MeshStandardMaterial({ map: drumTex, metalness: .45, roughness: .4 }), h: .575, r: .45, col: () => RAPIER.ColliderDesc.cylinder(.575, .42), n: 30, bits: TIN, snd: 'tin', colors: [0xe03131, 0x1971c2, 0x2f9e44] },
    cone: { geo: coneGeo, mat: new THREE.MeshStandardMaterial({ map: coneTex, roughness: .6 }), h: .375, r: .32, col: () => RAPIER.ColliderDesc.cone(.375, .28), n: 30, bits: RUBBER, snd: 'pop' },
  };
}

export class Run {
  constructor(world, fx, camera, hud) {
    Object.assign(this, { world, fx, camera, hud, scene: world.scene, active: false });
    const s = this.scene;
    this.phys = new RAPIER.World({ x: 0, y: -15, z: 0 });
    this.phys.createCollider(RAPIER.ColliderDesc.cuboid(400, 1, 9000).setTranslation(0, -1, -8000).setFriction(.8));
    this.kinds = propKinds(); this.o = new THREE.Object3D();
    for (const k of Object.values(this.kinds)) {
      const m = k.mesh = new THREE.InstancedMesh(k.geo, k.mat, k.n); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; s.add(m);
      for (let i = 0; i < k.n; i++) m.setColorAt(i, new THREE.Color(k.colors ? k.colors[i % k.colors.length] : 0xffffff));
    }
    // 동전
    const coinTex = canvasTex(128, 128, (x) => { x.fillStyle = '#ffc61a'; x.fillRect(0, 0, 128, 128); x.strokeStyle = '#fff0a8'; x.lineWidth = 9; x.beginPath(); x.arc(64, 64, 50, 0, 7); x.stroke(); x.fillStyle = '#e08e00'; x.font = '900 78px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('★', 64, 68); });
    const gold = new THREE.MeshStandardMaterial({ color: 0xffc61a, metalness: .8, roughness: .22, emissive: 0x7a4a00 }), face = new THREE.MeshStandardMaterial({ map: coinTex, metalness: .5, roughness: .25, emissive: 0x6a4200 });
    this.coinMesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(.62, .62, .13, 26).rotateX(Math.PI / 2), [gold, face, face], 40); this.coinMesh.frustumCulled = false; this.coinMesh.castShadow = true; s.add(this.coinMesh);
    // ? 상자
    const q = canvasTex(256, 256, (x) => { const g = x.createLinearGradient(0, 0, 256, 256); g.addColorStop(0, '#7048e8'); g.addColorStop(1, '#f03e9e'); x.fillStyle = g; x.fillRect(0, 0, 256, 256); x.strokeStyle = '#ffe066'; x.lineWidth = 20; x.strokeRect(10, 10, 236, 236); x.fillStyle = '#fff'; x.font = '900 190px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('?', 128, 138); });
    this.boxProto = new THREE.Mesh(new THREE.BoxGeometry(1.7, 1.7, 1.7), new THREE.MeshStandardMaterial({ map: q, emissive: 0xffffff, emissiveIntensity: .55, emissiveMap: q, roughness: .25 })); this.boxProto.castShadow = true;
    // 초록 발판
    const pad = canvasTex(256, 512, (x) => { const g = x.createLinearGradient(0, 0, 0, 512); g.addColorStop(0, 'rgba(47,220,90,.75)'); g.addColorStop(1, 'rgba(20,130,60,.35)'); x.fillStyle = g; x.fillRect(0, 0, 256, 512); x.strokeStyle = '#eaffea'; x.lineWidth = 40; for (let i = 0; i < 3; i++) { x.beginPath(); x.moveTo(40, 190 + i * 140); x.lineTo(128, 100 + i * 140); x.lineTo(216, 190 + i * 140); x.stroke(); } x.strokeStyle = '#8dff9d'; x.lineWidth = 14; x.strokeRect(7, 7, 242, 498); });
    this.padProto = new THREE.Mesh(new THREE.PlaneGeometry(2.9, 6), new THREE.MeshBasicMaterial({ map: pad, transparent: true, depthWrite: false })); this.padProto.rotation.x = -Math.PI / 2;
    // 쾅 존 바닥 줄무늬와 깃발 문
    const stripe = canvasTex(256, 256, (x) => { x.fillStyle = '#ffd43b'; x.fillRect(0, 0, 256, 256); x.fillStyle = '#e03131'; for (let i = -2; i < 6; i++) { x.beginPath(); x.moveTo(i * 128, 256); x.lineTo(i * 128 + 64, 256); x.lineTo(i * 128 + 192, 0); x.lineTo(i * 128 + 128, 0); x.fill(); } }, { repeat: [3, 3] });
    const zone = this.zoneArt = new THREE.Group(), mat = new THREE.MeshBasicMaterial({ map: stripe }), floor = new THREE.Mesh(new THREE.PlaneGeometry(10.6, 12), new THREE.MeshStandardMaterial({ map: stripe, roughness: .8 })); floor.rotation.x = -Math.PI / 2; floor.position.set(0, .015, 9); floor.receiveShadow = true;
    const bang = new THREE.Mesh(new THREE.PlaneGeometry(9.5, 2.4), new THREE.MeshBasicMaterial({ map: canvasTex(1024, 258, (x, w, h) => { x.fillStyle = '#e03131'; x.fillRect(0, 0, w, h); x.strokeStyle = '#ffd43b'; x.lineWidth = 16; x.strokeRect(8, 8, w - 16, h - 16); x.font = '170px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; for (const k of [.18, .5, .82]) x.fillText('💥', w * k, h * .55); }) })); bang.position.set(0, 9.4, 3);
    for (const x of [-5.9, 5.9]) { const p = new THREE.Mesh(new THREE.BoxGeometry(.5, 10.6, .5), mat); p.position.set(x, 5.3, 3); p.castShadow = true; zone.add(p); }
    zone.add(floor, bang); zone.visible = false; s.add(zone);
  }

  // mine: 내 차 파일, others: 변신할 차(미리 불러 둔 makeCar 결과), traffic: 다른 차 파일들
  start({ save, carInfo, car, transforms, traffic }) {
    this.clear();
    Object.assign(this, {
      save, carInfo, car, transforms: [...transforms], trafficPool: traffic, cls: carInfo.cls, active: true, go: false, phase: 'ready',
      t: 0, z: 0, x: 0, vx: 0, v: 0, targetX: 0, slow: 0, recover: 0, recoverFrom: 0, boost: 0, launch: 0, shake: 0, roll: 0, yaw: 0, zoneT: 0, spin: 0,
      zoneZ: undefined, dist: 0, coins: 0, cars: 0, propsHit: 0, zoneHit: 0, nextRow: RUN.firstRow, boxes: [...RUN.boxAt], lastLane: 1, sndT: {},
    });
    car.root.position.set(0, 0, 0); car.root.rotation.set(0, 0, 0); this.scene.add(car.root); this.zoneArt.visible = false; this.fx.trail.clear();
    this.cam(0, true);
  }
  get top() { return topSpeed(this.cls, this.save.engine); }
  result() { return { dist: Math.round(this.dist), coins: this.coins, cars: this.cars, props: this.propsHit, zone: this.zoneHit }; }

  clear() {
    for (const p of this.props || []) this.phys.removeRigidBody(p.body);
    for (const c of this.traffic || []) { if (c.body) this.phys.removeRigidBody(c.body); this.scene.remove(c.car.root); }
    for (const i of this.items || []) if (i.mesh) this.scene.remove(i.mesh);
    if (this.car) this.scene.remove(this.car.root);
    this.props = []; this.traffic = []; this.items = []; this.active = false;
    for (const k of Object.values(this.kinds)) { k.free = Array.from({ length: k.n }, (_, i) => i); for (let i = 0; i < k.n; i++) this.hide(k.mesh, i); }
    this.coinFree = Array.from({ length: 40 }, (_, i) => i); for (let i = 0; i < 40; i++) this.hide(this.coinMesh, i);
  }
  hide(mesh, i) { this.o.position.set(0, -50, 0); this.o.scale.setScalar(0); this.o.updateMatrix(); mesh.setMatrixAt(i, this.o.matrix); mesh.instanceMatrix.needsUpdate = true; this.o.scale.setScalar(1); }
  sound(name, gap = .12) { if (!(this.t - (this.sndT[name] ?? -9) < gap)) { this.sndT[name] = this.t; sfx[name](); } }

  // ── 놓기 ──
  prop(type, x, y, z, yaw = 0, zone = false) {
    const k = this.kinds[type], i = k.free.pop(); if (i === undefined || this.props.length > 110) { if (i !== undefined) k.free.push(i); return; }
    const body = this.phys.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(x, y + k.h, z).setRotation({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) }).setAngularDamping(.4));
    this.phys.createCollider(k.col().setDensity(type === 'cone' ? .4 : 1).setFriction(.6).setRestitution(.22), body); body.sleep();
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
      const x = LANES[lane()], n = pick([3, 4]), step = clamp(this.top * .13, 3.4, 9);
      for (let i = 0; i < n; i++) { const c = this.coinFree.pop(); if (c !== undefined) this.items.push({ type: 'coin', i: c, x, z: z - i * step, born: this.t }); }
    } else if (kind === 'pad') {
      const m = this.padProto.clone(); m.position.set(LANES[lane()], .03, z); this.scene.add(m); this.items.push({ type: 'pad', mesh: m, born: this.t });
    } else if (kind === 'props') {
      const x = LANES[lane()], f = pick(['pyramid', 'drums', 'cones', 'tower']);
      if (f === 'pyramid') for (const [a, b] of [[-1.13, 0], [0, 0], [1.13, 0], [-.57, 1], [.57, 1], [0, 2]]) this.prop('crate', x + a, b * 1.1, z, rnd(-.07, .07));
      if (f === 'tower') for (let i = 0; i < 4; i++) this.prop('crate', x, i * 1.1, z, rnd(-.15, .15));
      if (f === 'drums') for (const [a, b, c] of [[-.9, 0, 0], [0, 0, 0], [.9, 0, 0], [-.45, 1, 0], [.45, 1, 0]]) this.prop('drum', x + a, b * 1.15, z + c);
      if (f === 'cones') for (let i = 0; i < 6; i++) this.prop('cone', x + (i % 2 ? .6 : -.6), 0, z - i * 1.5);
    }
  }
  async spawnCar(x, z) {
    const car = await makeCar(pick(this.trafficPool), { lo: true, recolor: true }); if (!this.active) return;
    car.root.position.set(x, 0, z); this.scene.add(car.root);
    this.traffic.push({ car, x, z, born: this.t, v: this.top * RUN.traffic, half: car.size.clone().multiplyScalar(.5), body: null, kick: -9 });
  }
  buildZone() { // 상자 벽 35개 + 앞줄 드럼통 6개
    const z = this.zoneZ = this.z - this.v * (RUN.time - this.t) - Math.max(this.v, this.top * .8) * 1.5;
    for (const c of this.traffic) if (!c.body && c.z < z + 40) c.dead = true;
    for (const p of this.props) if (p.z0 < z + 14 && !p.hit) p.gone = 99;
    for (const i of this.items) if ((i.mesh ? i.mesh.position.z : i.z) < z + 10) i.dead = true;
    for (let r = 0; r < 5; r++) for (let c = 0; c < 7; c++) this.prop('crate', (c - 3) * 1.13 + (r % 2 ? .14 : -.14), r * 1.1, z + rnd(-.03, .03), rnd(-.03, .03), true);
    for (let i = 0; i < 6; i++) this.prop('drum', -3.75 + i * 1.5, 0, z + 1.9, rnd(0, 6), true);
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
    for (const s of [-2.4, 2.4]) this.fx.crash(s, 2.6, this.zoneZ + .5, this.v * .4, .8, WOOD);
  }
  boostNow() { // 부와아앙: 앞이 들리며 튀어 나가고 무지개가 남는다
    this.boost = RUN.boostTime; this.recover = 0; this.launch = 1; this.shake = Math.max(this.shake, .4); this.v = Math.max(this.v, this.top);
    sfx.boost(); navigator.vibrate?.(90); this.fx.burst(this.x, 1, this.z, this.v); this.hud.boost();
  }
  transform() {
    const next = this.transforms.shift(); if (!next) return;
    const { car } = next, old = this.car; car.root.position.copy(old.root.position); car.root.rotation.copy(old.root.rotation);
    this.scene.remove(old.root); this.scene.add(car.root); this.car = car; this.spin = 1;
    if (KMH[next.info.cls] > KMH[this.cls]) this.cls = next.info.cls;
    this.fx.ring(this.x, 1, this.z, this.v, 0xff8af0); this.fx.ring(this.x, 1, this.z - 1.5, this.v, 0xffe066);
    sfx.transform(); engineOn(engineOf(next.info)); this.boostNow(); this.hud.transform(next.info);
  }
  screen(x, y, z) { const v = new THREE.Vector3(x, y, z).project(this.camera); return [(v.x * .5 + .5) * innerWidth, (-v.y * .5 + .5) * innerHeight]; }

  // ── 매 순간 ──
  update(real) {
    if (!this.active) return;
    const scale = this.slow > 0 ? .3 : 1; this.slow = Math.max(0, this.slow - real); const dt = real * scale;
    if (this.go) this.drive(dt); else this.cam(real);
    this.objects(dt); this.fx.update(dt); this.world.update(this.x, this.z);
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
    if (boosting) { for (const s of [-.5, .5]) for (let i = 0; i < 3; i++) this.fx.flame(this.x + s, .38, tail, this.v); for (let i = 0; i < 2; i++) this.fx.star(this.x, .2, tail, this.v); }
    this.fx.trail.update(dt, boosting, this.x, tail - .2, car.size.x * .95);
    if (Math.abs(vx) > 5 && Math.random() < .5) this.fx.dust(this.x + pick([-.8, .8]), this.z + 1.4, this.v);
    // 일정
    if (this.phase === 'run') {
      const lead = clamp(230 / top, 3, 8);
      while (this.nextRow <= RUN.lastRow && this.nextRow - this.t < lead) { this.spawnRow(this.nextRow); this.nextRow += RUN.rowGap; }
      if (this.zoneZ === undefined && this.t > RUN.time - 2.2) this.buildZone();
      if (this.t >= RUN.time) { this.phase = 'zone'; this.boost = 0; this.hud.zone(); }
    } else if (this.phase === 'zone' && this.z - car.size.z / 2 - step < this.zoneZ + 2.6) {
      this.phase = 'crash'; this.zoneT = 0; this.slow = 1.3; this.shake = 1; this.burst(); sfx.big(); navigator.vibrate?.([120, 60, 200]);
      this.fx.crash(0, 1.4, this.zoneZ + 1, this.v * .5, 1.6, WOOD); this.hud.bang([innerWidth / 2, innerHeight * .34], '', true);
    } else if (this.phase === 'crash') { this.zoneT += dt; if (this.zoneT > 2.2) { this.phase = 'done'; this.hud.done(); } }
    this.cam(dt); this.hud.tick(this);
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
      if (p.hit) p.gone += dt;
      if (p.gone > 4.5 || t.z > z + 14) { p.dead = true; this.phys.removeRigidBody(p.body); this.hide(p.k.mesh, p.i); p.k.free.push(p.i); continue; }
      this.o.position.set(t.x, t.y, t.z); this.o.quaternion.copy(p.body.rotation()); this.o.scale.setScalar(grow(p.born)); this.o.updateMatrix(); p.k.mesh.setMatrixAt(p.i, this.o.matrix); p.k.mesh.instanceMatrix.needsUpdate = true;
    }
    this.props = this.props.filter(p => !p.dead); this.o.scale.setScalar(1);
    // 동전, 발판, ? 상자
    for (const i of this.items) {
      const iz = i.mesh ? i.mesh.position.z : i.z, ix = i.mesh ? i.mesh.position.x : i.x, g = grow(i.born);
      const got = this.phase === 'run' && z - hz - reach < iz + (i.type === 'pad' ? 3 : 1) && z + hz > iz - 1 && Math.abs(ix - x) < (i.type === 'box' ? 2.4 : 2);
      if (i.type === 'coin') {
        if (got) { this.coins++; i.dead = true; this.sound('coin', .05); for (let k = 0; k < 8; k++) this.fx.spark.add(ix, 1, iz, rnd(-4, 4), rnd(0, 5), -this.v + rnd(-3, 3), .35, .4, TIN[2].clone().set(0xffd75e), 1, 0, 8); }
        this.o.position.set(ix, 1.05, iz); this.o.rotation.set(0, this.t * 3.4 + iz * .12, 0); this.o.scale.setScalar(g); this.o.updateMatrix(); this.coinMesh.setMatrixAt(i.i, this.o.matrix); this.coinMesh.instanceMatrix.needsUpdate = true;
      } else if (i.type === 'box') { i.mesh.rotation.set(.18, this.t * 1.9, .1); i.mesh.position.y = 1.5 + Math.sin(this.t * 3) * .16; i.mesh.scale.setScalar(g); if (got) { i.dead = true; this.transform(); } }
      else { i.mesh.scale.setScalar(g); if (got && !i.used) { i.used = true; this.boostNow(); } }
      if (i.dead || iz > z + 12) { i.dead = true; if (i.mesh) this.scene.remove(i.mesh); else { this.hide(this.coinMesh, i.i); this.coinFree.push(i.i); } }
    }
    this.items = this.items.filter(i => !i.dead); this.o.rotation.set(0, 0, 0); this.o.scale.setScalar(1);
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
