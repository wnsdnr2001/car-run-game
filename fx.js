// 불꽃·연기(점)와 튀는 조각(작은 상자)
import * as THREE from 'three';

class Points {
  constructor(scene, n, additive) {
    this.n = n; this.i = 0; this.p = new Float32Array(n * 3); this.v = new Float32Array(n * 3); this.c = new Float32Array(n * 4); this.s = new Float32Array(n);
    this.life = new Float32Array(n); this.max = new Float32Array(n).fill(1); this.grow = new Float32Array(n); this.g = new Float32Array(n); this.a = new Float32Array(n);
    const geo = this.geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.p, 3)); geo.setAttribute('color', new THREE.BufferAttribute(this.c, 4)); geo.setAttribute('size', new THREE.BufferAttribute(this.s, 1));
    this.mat = new THREE.ShaderMaterial({
      uniforms: { scale: { value: 1 } }, transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      vertexShader: 'attribute float size; attribute vec4 color; varying vec4 c; uniform float scale; void main(){ c=color; vec4 m=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*m; gl_PointSize=min(size*scale/max(-m.z,.1),400.); }',
      fragmentShader: 'varying vec4 c; void main(){ float d=length(gl_PointCoord-.5)*2.; float a=smoothstep(1.,' + (additive ? '.0' : '.15') + ',d); gl_FragColor=vec4(c.rgb,c.a*a); if(gl_FragColor.a<.01) discard; }',
    });
    const m = new THREE.Points(geo, this.mat); m.frustumCulled = false; scene.add(m);
  }
  add(x, y, z, vx, vy, vz, size, life, color, alpha = 1, grow = 0, gravity = 0) {
    const i = this.i = (this.i + 1) % this.n;
    this.p.set([x, y, z], i * 3); this.v.set([vx, vy, vz], i * 3); this.c.set([color.r, color.g, color.b, alpha], i * 4);
    this.s[i] = size; this.life[i] = this.max[i] = life; this.grow[i] = grow; this.g[i] = gravity; this.a[i] = alpha;
  }
  update(dt) {
    const { p, v, c, s, life } = this;
    for (let i = 0; i < this.n; i++) {
      if (life[i] <= 0) { s[i] = 0; continue; }
      life[i] -= dt; v[i * 3 + 1] -= this.g[i] * dt;
      for (let k = 0; k < 3; k++) p[i * 3 + k] += v[i * 3 + k] * dt;
      if (p[i * 3 + 1] < 0.05) { p[i * 3 + 1] = 0.05; v[i * 3 + 1] *= -0.4; }
      s[i] += this.grow[i] * dt; c[i * 4 + 3] = this.a[i] * Math.max(0, life[i] / this.max[i]);
    }
    for (const a of Object.values(this.geo.attributes)) a.needsUpdate = true;
  }
}

// 무지개 잔상: 차가 지나간 자리를 잇는 빛의 띠. 색이 부드럽게 섞이고, 살짝 비치고, 물결치며, 빛줄기와 반짝이가 뒤로 흐른다.
// 부스터가 끝나면 꼬리부터 사라진다
const BOW = ['#ff3b5c', '#ff9a3c', '#ffe94a', '#4cf07a', '#3fc8ff', '#6a6cff', '#d05cff'];
class Trail {
  constructor(scene, n = 60) {
    this.n = n; this.pts = []; this.t = 0; this.pos = new Float32Array(n * 6); this.uv = new Float32Array(n * 4); this.col = new Float32Array(n * 8);
    const idx = []; for (let i = 0; i < n - 1; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    const canvas = (w, h, draw) => { const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const x = cv.getContext('2d'); draw(x, w, h); const m = new THREE.CanvasTexture(cv); m.colorSpace = THREE.SRGBColorSpace; m.wrapT = THREE.RepeatWrapping; return m; };
    const bow = (x, w, h) => { const g = x.createLinearGradient(0, 0, w, 0); BOW.forEach((c, i) => g.addColorStop(.06 + i / 6 * .88, c)); x.fillStyle = g; x.fillRect(0, 0, w, h); };
    const soft = (x, w, h, edge) => { const g = x.createLinearGradient(0, 0, w, 0); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(edge, '#000'); g.addColorStop(1 - edge, '#000'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.globalCompositeOperation = 'destination-in'; x.fillStyle = g; x.fillRect(0, 0, w, h); };
    const base = canvas(256, 4, (x, w, h) => { bow(x, w, h); soft(x, w, h, .16); }); // 색 띠: 가장자리가 부드럽게 사라진다
    const shine = this.shine = canvas(256, 512, (x, w, h) => { // 뒤로 흐르는 빛줄기와 별: 빛을 더하는 층
      bow(x, w, h); x.fillStyle = 'rgba(0,0,0,.72)'; x.fillRect(0, 0, w, h); x.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 46; i++) { const sx = Math.random() * w, sy = Math.random() * h, len = 60 + Math.random() * 200, g = x.createLinearGradient(0, sy, 0, sy + len); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(.5, `rgba(255,255,255,${.35 + Math.random() * .5})`); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; for (const o of [0, -h]) x.fillRect(sx, sy + o, 1.5 + Math.random() * 3, len); }
      for (let i = 0; i < 70; i++) { const sx = Math.random() * w, sy = Math.random() * h, r = 2 + Math.random() * 5, g = x.createRadialGradient(sx, sy, 0, sx, sy, r); g.addColorStop(0, '#fff'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(sx - r, sy - r, r * 2, r * 2); }
      x.globalCompositeOperation = 'source-over'; soft(x, w, h, .1);
    });
    const geo = this.geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(this.uv, 2)); geo.setAttribute('color', new THREE.BufferAttribute(this.col, 4)); geo.setIndex(idx); geo.setDrawRange(0, 0);
    const mat = o => new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, vertexColors: true, ...o });
    this.meshes = [mat({ map: base, opacity: .85 }), mat({ map: shine, blending: THREE.AdditiveBlending, opacity: .95 })].map((m, i) => { const mesh = new THREE.Mesh(geo, m); mesh.frustumCulled = false; mesh.renderOrder = 2 + i; scene.add(mesh); return mesh; });
  }
  update(dt, on, x, z, w) { // (x, z): 차 꽁무니, w: 띠의 폭
    const p = this.pts, last = p[1]; this.t += dt; this.shine.offset.y = this.t * 1.6;
    if (on) { if (!last || Math.hypot(x - last.x, z - last.z) > .7) p.splice(1, 0, { x, z, w }); p[0] = { x, z, w }; if (p.length > this.n) p.pop(); }
    else if (p.length) { this.gone = (this.gone || 0) + dt * 70; while (this.gone >= 1 && p.length) { p.pop(); this.gone--; } }
    const len = Math.max(2, p.length), pulse = .88 + Math.sin(this.t * 14) * .12;
    for (let i = 0; i < p.length; i++) {
      const q = p[i], k = i / (len - 1), wave = Math.sin(i * .42 - this.t * 9), half = q.w / 2 * (1 + k * .9) * (1 + wave * .05 * Math.min(1, i / 3)); // 뒤로 갈수록 넓게 퍼지며 물결친다
      const h = .22 + Math.min(1, i / 4) * (.16 + wave * .1), a = Math.min(1, i / 1.5 + .35) * (1 - k) ** 1.1 * pulse; // 뒤로 갈수록 옅어진다
      this.pos.set([q.x - half, h, q.z, q.x + half, h, q.z], i * 6); this.uv.set([0, i * .07, 1, i * .07], i * 4); this.col.set([1, 1, 1, a, 1, 1, 1, a], i * 8);
    }
    for (const k of ['position', 'uv', 'color']) this.geo.attributes[k].needsUpdate = true; this.geo.setDrawRange(0, Math.max(0, p.length - 1) * 6);
  }
  clear() { this.pts.length = 0; this.geo.setDrawRange(0, 0); }
}
const RAINBOW = [0xff2d2d, 0xff922b, 0xffe03d, 0x3ddc5a, 0x339af0, 0x4c4fd8, 0xb24dff].map(h => new THREE.Color(h));

const rnd = (a, b) => a + Math.random() * (b - a), C = h => new THREE.Color(h);
const FIRE = [C(0xfff3b0), C(0xffc233), C(0xff7a1a)], SMOKE = [C(0xe9ecef), C(0xced4da), C(0xadb5bd)], BITS = [C(0x22262b), C(0xd9dee3), C(0xf2a900), C(0xd00f1e), C(0xf5f6f8)];
const pick = a => a[Math.floor(Math.random() * a.length)];

export class Fx {
  constructor(scene) {
    this.smoke = new Points(scene, 160, false); this.spark = new Points(scene, 420, true); this.trail = new Trail(scene);
    this.bits = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ metalness: 0.4, roughness: 0.45 }), 120);
    this.bits.frustumCulled = false; this.bits.castShadow = true; scene.add(this.bits);
    this.list = Array.from({ length: 120 }, () => ({ life: 0, p: new THREE.Vector3(), v: new THREE.Vector3(), r: new THREE.Euler(), w: new THREE.Vector3(), s: new THREE.Vector3() })); this.k = 0; this.o = new THREE.Object3D();
    for (let i = 0; i < 120; i++) this.bits.setColorAt(i, C(0xffffff));
  }
  resize(h, fov) { const s = h / (2 * Math.tan(fov * Math.PI / 360)); this.smoke.mat.uniforms.scale.value = this.spark.mat.uniforms.scale.value = s; }
  crash(x, y, z, speed, power = 1, colors = BITS) { // speed: 앞으로 쓸려 가는 속도(m/s)
    for (let i = 0; i < 46 * power; i++) this.spark.add(x + rnd(-.6, .6), y + rnd(-.3, .5), z, rnd(-9, 9), rnd(1, 11), -speed + rnd(-10, 8), rnd(.12, .4), rnd(.3, .8), pick(FIRE), 1, 0, 14);
    for (let i = 0; i < 3 * power; i++) this.spark.add(x, y, z, rnd(-1, 1), 1, -speed, rnd(2, 3.6), .16, FIRE[0], .8, 10);
    for (let i = 0; i < 12 * power; i++) this.smoke.add(x + rnd(-1, 1), y + rnd(-.5, .5), z + rnd(-.5, .5), rnd(-3, 3), rnd(.5, 3.5), -speed * .85 + rnd(-3, 3), rnd(.8, 1.8), rnd(.6, 1.3), pick(SMOKE), .5, 2.6);
    this.debris(x, y, z, speed, 18 * power, colors);
  }
  debris(x, y, z, speed, n, colors, size = 1) {
    for (let i = 0; i < n; i++) {
      const j = this.k = (this.k + 1) % 120, b = this.list[j]; b.life = rnd(1, 2);
      b.p.set(x + rnd(-.8, .8), y + rnd(-.3, .5), z + rnd(-.5, .5)); b.v.set(rnd(-7, 7), rnd(3, 10), -speed + rnd(-8, 5)); b.w.set(rnd(-14, 14), rnd(-14, 14), rnd(-14, 14)); b.s.set(rnd(.08, .34) * size, rnd(.03, .1) * size, rnd(.08, .4) * size);
      this.bits.setColorAt(j, pick(colors)); this.bits.instanceColor.needsUpdate = true;
    }
  }
  flame(x, y, z, speed) { this.spark.add(x + rnd(-.08, .08), y, z, rnd(-.4, .4), rnd(-.2, .5), -speed + rnd(9, 15), rnd(.35, .7), rnd(.1, .2), pick(FIRE), .9, -1.5); }
  star(x, y, z, speed) { this.spark.add(x + rnd(-.9, .9), y + rnd(0, .9), z, rnd(-2, 2), rnd(0, 3), -speed * rnd(.25, .6), rnd(.3, .6), rnd(.35, .7), pick(RAINBOW), 1, -.4); } // 부스터 때 뒤로 흩날리는 반짝이
  burst(x, y, z, speed) { RAINBOW.forEach((c, k) => { for (let i = 0; i < 16; i++) { const a = i / 16 * 6.283, r = 5 + k * 1.3; this.spark.add(x, y, z, Math.cos(a) * r, Math.sin(a) * r, -speed + rnd(-2, 2), .6, .7, c, 1, .3); } }); } // 부스터가 켜질 때 무지개 고리
  dust(x, z, speed) { this.smoke.add(x, .15, z, rnd(-.6, .6), rnd(.3, 1), -speed * .6, .4, .6, SMOKE[0], .22, 2.2); }
  ring(x, y, z, speed, color) { const c = C(color); for (let i = 0; i < 40; i++) { const a = i / 40 * 6.283; this.spark.add(x, y, z, Math.cos(a) * 7, Math.sin(a) * 7, -speed + rnd(-2, 2), .5, .55, c, 1, .3); } }
  update(dt) {
    this.smoke.update(dt); this.spark.update(dt);
    this.list.forEach((b, i) => {
      if (b.life > 0) {
        b.life -= dt; b.v.y -= 16 * dt; b.p.addScaledVector(b.v, dt); b.r.x += b.w.x * dt; b.r.y += b.w.y * dt; b.r.z += b.w.z * dt;
        if (b.p.y < .04) { b.p.y = .04; b.v.y *= -.35; b.v.x *= .7; b.v.z *= .7; b.w.multiplyScalar(.6); }
      }
      this.o.position.copy(b.p); this.o.rotation.copy(b.r); this.o.scale.copy(b.s).multiplyScalar(b.life > 0 ? Math.min(1, b.life * 4) : 0); this.o.updateMatrix(); this.bits.setMatrixAt(i, this.o.matrix);
    });
    this.bits.instanceMatrix.needsUpdate = true;
  }
}
