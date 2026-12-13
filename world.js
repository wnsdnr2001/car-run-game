// 도로와 풍경. 세상은 고정이고 내 차가 -Z 로 달린다. 도로·나무는 같은 무늬가 반복되는 묶음을 내 차에 맞춰 건너뛰며 옮긴다.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const LANES = [-3.5, 0, 3.5];
const rnd = (a, b) => a + Math.random() * (b - a);
export const canvasTex = (w, h, draw, o = {}) => {
  const c = Object.assign(document.createElement('canvas'), { width: w, height: h });
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  if (o.repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...o.repeat); }
  return t;
};
const speckle = (x, w, h, n, dark, light, size = 2) => {
  for (let i = 0; i < n; i++) { x.fillStyle = Math.random() < 0.5 ? dark : light; x.fillRect(Math.random() * w, Math.random() * h, rnd(1, size), rnd(1, size)); }
};
// 도형에 색을 칠해(꼭짓점 색) 한 덩어리로 합친다
const tint = (geo, color, bottom = color) => {
  const g = geo.index ? geo.toNonIndexed() : geo, a = new THREE.Color(bottom), b = new THREE.Color(color), p = g.attributes.position, c = new Float32Array(p.count * 3);
  g.computeBoundingBox(); const { min, max } = g.boundingBox;
  for (let i = 0; i < p.count; i++) a.clone().lerp(b, (p.getY(i) - min.y) / (max.y - min.y || 1)).toArray(c, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.deleteAttribute('uv'); return g;
};
const jitter = (geo, k) => { // 같은 자리 꼭짓점은 같이 움직인다
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), n = Math.sin(x * 12.9 + y * 78.2 + z * 37.7) * k; p.setXYZ(i, x * (1 + n), y * (1 + n * 0.6), z * (1 + n)); }
  geo.computeVertexNormals(); return geo;
};

const SKY = { top: '#0b55c4', mid: '#3d9bf0', low: '#d3ecff' };
export function buildWorld(renderer) {
  const scene = new THREE.Scene(), far = new THREE.Group();
  scene.fog = new THREE.Fog(0xcfe6f7, 110, 400); scene.add(far);

  // 하늘: 큰 공 안쪽에 그린다
  const sunDir = new THREE.Vector3(-0.5, 0.75, 0.42).normalize();
  const skyTex = canvasTex(2048, 1024, (x, w, h) => {
    const g = x.createLinearGradient(0, 0, 0, h / 2); g.addColorStop(0, SKY.top); g.addColorStop(0.66, SKY.mid); g.addColorStop(1, SKY.low);
    x.fillStyle = g; x.fillRect(0, 0, w, h); x.fillStyle = '#cfe6f7'; x.fillRect(0, h / 2, w, h / 2);
    x.filter = 'blur(2.5px)';
    for (let i = 0; i < 34; i++) { // 뭉게구름
      const cx = Math.random() * w, cy = h * rnd(0.3, 0.455), s = rnd(0.35, 0.75) * (1.35 - (cy / h - 0.3) * 5);
      for (let j = 0; j < 16; j++) { x.fillStyle = `rgba(255,255,255,${rnd(0.25, 0.7)})`; x.beginPath(); x.ellipse(cx + rnd(-100, 100) * s, cy + rnd(-26, 8) * s, rnd(24, 54) * s, rnd(14, 28) * s, 0, 0, 7); x.fill(); }
    }
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 24), new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false, depthWrite: false, toneMapped: false }));
  dome.renderOrder = -1; far.add(dome);

  // 차체에 비칠 주변(하늘 + 길 + 밝은 해)
  const envScene = new THREE.Scene(), lamp = (x, y, z, s, k) => { const m = new THREE.Mesh(new THREE.SphereGeometry(s, 12, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(k, k * 0.95, k * 0.85) })); m.position.set(x, y, z); envScene.add(m); };
  envScene.add(new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide })));
  const floor = new THREE.Mesh(new THREE.CircleGeometry(49, 32), new THREE.MeshBasicMaterial({ color: 0x3f4a40 })); floor.rotation.x = -Math.PI / 2; floor.position.y = -1.5; envScene.add(floor);
  lamp(sunDir.x * 40, sunDir.y * 40, sunDir.z * 40, 3.2, 60);
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(envScene, 0.01).texture;
  scene.environmentIntensity = 0.9;

  const sun = new THREE.DirectionalLight(0xfff0d4, 3.2);
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.04;
  Object.assign(sun.shadow.camera, { left: -17, right: 17, top: 40, bottom: -14, near: 1, far: 120 });
  scene.add(sun, sun.target, new THREE.HemisphereLight(0xcfe6ff, 0x55803a, 0.7));

  // 되풀이되는 묶음: group 안에 길이 period 의 무늬가 이어져 있다
  const loops = [];
  const loop = (period, ...objs) => { const g = new THREE.Group(); g.add(...objs); scene.add(g); loops.push([g, period]); };
  const dummy = new THREE.Object3D();
  const many = (geo, mat, spots, o = {}) => {
    const m = new THREE.InstancedMesh(geo, mat, spots.length); m.frustumCulled = false; m.castShadow = o.cast ?? true; m.receiveShadow = o.recv ?? false;
    spots.forEach((s, i) => { dummy.position.set(s[0], s[1], s[2]); dummy.rotation.set(0, s[3] || 0, 0); dummy.scale.setScalar(s[4] || 1); dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix); if (s[5]) m.setColorAt(i, s[5]); });
    return m;
  };

  // 땅과 도로 (무늬 하나 = 18 m)
  const L = 720, flat = (w, tex, y, o = {}) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, L), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.95, ...o })); m.rotation.x = -Math.PI / 2; m.position.set(0, y, -L / 2 + 54); m.receiveShadow = true; return m; };
  const grass = canvasTex(512, 512, (x, w, h) => { x.fillStyle = '#5c9f3c'; x.fillRect(0, 0, w, h); x.fillStyle = '#67ab44'; x.fillRect(0, 0, w, h / 2); speckle(x, w, h, 9000, 'rgba(45,95,28,.35)', 'rgba(160,205,95,.30)', 4); }, { repeat: [50, L / 18] });
  const road = canvasTex(1024, 1024, (x, w, h) => {
    const m = w / 13; // 1 m
    x.fillStyle = '#4c4d4f'; x.fillRect(0, 0, w, h); speckle(x, w, h, 26000, 'rgba(0,0,0,.16)', 'rgba(255,255,255,.09)', 3);
    for (const l of LANES) for (const o of [-0.8, 0.8]) { const c = (6.5 + l + o) * m, g = x.createLinearGradient(c - 28, 0, c + 28, 0); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.5, 'rgba(0,0,0,.17)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(c - 28, 0, 56, h); } // 바퀴 자국
    x.fillStyle = '#eef1f4'; for (const l of [-1.75, 1.75]) for (const y of [0.1, 0.6]) x.fillRect((6.5 + l - 0.09) * m, y * h, 0.18 * m, h * 0.22);
    x.fillStyle = '#ffd24a'; x.fillRect((6.5 - 5.45) * m, 0, 0.2 * m, h); x.fillStyle = '#eef1f4'; x.fillRect((6.5 + 5.25) * m, 0, 0.2 * m, h);
    x.fillStyle = '#9a9c98'; x.fillRect(0, 0, 0.42 * m, h); x.fillRect(w - 0.42 * m, 0, 0.42 * m, h);
  }, { repeat: [1, L / 18] });
  loop(18, flat(900, grass, -0.04), flat(13, road, 0, { roughness: 0.82 }));

  // 가드레일: 물결 모양 철판 + 기둥
  const steel = new THREE.MeshStandardMaterial({ color: 0xd5dbe0, metalness: 0.85, roughness: 0.34 });
  const wave = [[0, .42], [.09, .46], [.09, .54], [.02, .6], [.02, .66], [.09, .72], [.09, .8], [0, .84]], beam = new THREE.BufferGeometry(), P = [];
  for (let i = 0; i < wave.length - 1; i++) { const [a, b] = [wave[i], wave[i + 1]]; for (const [q, z] of [[a, 0], [b, 0], [b, -80], [a, 0], [b, -80], [a, -80]]) P.push(q[0], q[1], z); }
  beam.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); beam.computeVertexNormals(); steel.side = THREE.DoubleSide;
  const posts = Array.from({ length: 20 }, (_, i) => { const g = new THREE.BoxGeometry(0.1, 0.8, 0.16).toNonIndexed(); g.deleteAttribute('uv'); g.translate(-0.06, 0.4, -i * 4 - 2); return g; });
  const railGeo = mergeGeometries([beam, ...posts]), rails = [];
  for (let k = -1; k < 7; k++) rails.push([-6.75, 0, -k * 80, 0], [6.75, 0, -k * 80 - 80, Math.PI]);
  loop(80, many(railGeo, steel, rails, { recv: true }));

  // 나무: 속은 어두운 덩어리, 겉은 잎 뭉치 그림을 여러 장 세워 둔다. 그림 오른쪽 위 구석은 흰색(줄기·속에 쓴다)
  const leafTex = (needle) => canvasTex(256, 256, (x) => {
    for (let i = 0; i < (needle ? 620 : 300); i++) {
      const a = Math.random() * 6.283, r = Math.sqrt(Math.random()) * 92, px = 118 + Math.cos(a) * r, py = 138 + Math.sin(a) * r, l = 58 + Math.random() * 34 - r * .12;
      x.save(); x.translate(px, py); x.rotate(needle ? Math.PI / 2 + (px - 118) * -.012 + rnd(-.3, .3) : Math.random() * 6.283); x.fillStyle = `hsl(${rnd(84, 112)} ${rnd(34, 50)}% ${l}%)`;
      x.beginPath(); x.ellipse(0, 0, needle ? rnd(9, 17) : rnd(8, 14), needle ? 1.7 : rnd(4, 7), 0, 0, 7); x.fill(); x.restore();
    }
    x.fillStyle = '#fff'; x.fillRect(226, 0, 30, 30);
  });
  const solid = g => { const n = g.attributes.position.count, uv = new Float32Array(n * 2); for (let i = 0; i < n; i++) { uv[i * 2] = .96; uv[i * 2 + 1] = .96; } g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); return g; };
  const card = (c, dir, size, dark, light, shadeAt) => { // dir 쪽을 보는 잎 뭉치 한 장
    const g = new THREE.PlaneGeometry(size, size).toNonIndexed(), q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir.clone().addScaledVector(new THREE.Vector3(rnd(-1, 1), rnd(-.5, .9), rnd(-1, 1)), .55).normalize());
    g.rotateZ(rnd(0, 6)); g.applyQuaternion(q); g.translate(c.x, c.y, c.z);
    const p = g.attributes.position, n = g.attributes.normal, col = new Float32Array(p.count * 3), v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) { v.set(p.getX(i), p.getY(i), p.getZ(i)); n.setXYZ(i, dir.x, dir.y * .8 + .35, dir.z); new THREE.Color(dark).lerp(new THREE.Color(light), THREE.MathUtils.clamp(shadeAt(v), 0, 1)).toArray(col, i * 3); }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3)); return g;
  };
  const puffTree = (blobs, n, size, trunk) => { // blobs: [반지름, x, y, z]
    const top = Math.max(...blobs.map(b => b[2] + b[0])), low = Math.min(...blobs.map(b => b[2] - b[0])), parts = trunk ? [solid(tint(trunk, '#6b4a33'))] : [];
    for (const [r, x, y, z] of blobs) {
      parts.push(solid(tint(new THREE.IcosahedronGeometry(r * .82, 1).translate(x, y, z), '#4b7a2e', '#25451b')));
      const k = Math.round(n * r * r / blobs.reduce((s, b) => s + b[0] * b[0], 0));
      for (let i = 0; i < k; i++) { const h = 1 - 2 * (i + .5) / k, a = i * 2.39996, s = Math.sqrt(1 - h * h), d = new THREE.Vector3(Math.cos(a) * s, h, Math.sin(a) * s); parts.push(card(new THREE.Vector3(x, y, z).addScaledVector(d, r * .88), d, size * rnd(.8, 1.2), '#4c7a32', '#e6f5a6', v => (v.y - low) / (top - low) * .75 + d.y * .25)); }
    }
    return mergeGeometries(parts);
  };
  const pineTree = () => {
    const parts = [solid(tint(new THREE.CylinderGeometry(.1, .24, 3, 6).translate(0, 1.5, 0), '#5d4030')), solid(tint(new THREE.ConeGeometry(1.15, 6.4, 8).translate(0, 4.3, 0), '#2d5a33', '#16301c'))];
    for (let l = 0; l < 7; l++) { const y = 1.5 + l * .92, r = 1.75 * (1 - l / 7.6), k = Math.max(3, Math.round(9 * (1 - l / 8))); for (let i = 0; i < k; i++) { const a = i / k * 6.283 + l, d = new THREE.Vector3(Math.cos(a), .42, Math.sin(a)).normalize(); parts.push(card(new THREE.Vector3(Math.cos(a) * r * .62, y, Math.sin(a) * r * .62), d, 1.75 * (1 - l / 11), '#2f5f3a', '#b9e0a0', v => Math.hypot(v.x, v.z) / 2 + l * .04)); } }
    return mergeGeometries(parts);
  };
  const leafMat = needle => new THREE.MeshStandardMaterial({ map: leafTex(needle), vertexColors: true, alphaTest: .45, roughness: .9, side: THREE.DoubleSide, envMapIntensity: .5 });
  const oak = puffTree([[1.7, 0, 3.9, 0], [1.2, 1.25, 3.3, .4], [1.15, -1.15, 3.2, -.4], [1.15, .15, 5.1, .1]], 84, 1.35, new THREE.CylinderGeometry(.16, .3, 3, 7).translate(0, 1.5, 0)), bush = puffTree([[.75, 0, .5, 0], [.55, .75, .35, .2], [.5, -.65, .35, -.1]], 26, .8);
  const spread = (n, period, near, width) => { // period 안에 n 그루, 4번 반복
    const one = Array.from({ length: n }, () => [(Math.random() < .5 ? -1 : 1) * (near + Math.random() ** 1.6 * width), 0, -Math.random() * period, rnd(0, 6), rnd(.8, 1.5), new THREE.Color().setHSL(rnd(.2, .34), .3, rnd(.72, .95))]);
    return Array.from({ length: 4 }, (_, k) => one.map(s => [s[0], s[1], s[2] - (k - 1) * period, ...s.slice(3)])).flat();
  };
  const oaks = spread(20, 160, 10.5, 50), pines = spread(24, 160, 11, 62), bushes = spread(24, 160, 8.4, 16), soft = { cast: false };
  const shadeGeo = new THREE.PlaneGeometry(4.6, 3.6).rotateX(-Math.PI / 2).translate(.9, .0, -.5), shadeMat = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, map: canvasTex(64, 64, (x) => { const g = x.createRadialGradient(32, 32, 6, 32, 32, 32); g.addColorStop(0, 'rgba(12,30,8,.62)'); g.addColorStop(1, 'rgba(12,30,8,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); }) });
  const shades = many(shadeGeo, shadeMat, [...oaks, ...pines].map(s => [s[0], 0, s[2], 0, s[4]]), soft);
  const leafy = leafMat(false), pineMat = leafMat(true);
  loop(160, shades, many(pineTree(), pineMat, pines, soft), many(oak, leafy, oaks, soft), many(bush, leafy, bushes, soft));
  // 가로등, 길가 그림판, 머리 위 표지판
  const grey = '#b8c0c8', lampGeo = mergeGeometries([tint(new THREE.CylinderGeometry(.07, .12, 8, 8).translate(0, 4, 0), grey), tint(new THREE.CylinderGeometry(.05, .05, 2.6, 6).rotateZ(Math.PI / 2).translate(1.3, 8, 0), grey), tint(new THREE.BoxGeometry(.8, .12, .3).translate(2.5, 7.95, 0), '#f5f7fa')]);
  const metal = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.5, roughness: 0.5 }), lamps = [];
  for (let k = -1; k < 8; k++) lamps.push([-7.6, 0, -k * 60 - 10, 0], [7.6, 0, -k * 60 - 40, Math.PI]);
  loop(60, many(lampGeo, metal, lamps));
  const board = (w, h, bg, draw) => new THREE.MeshStandardMaterial({ roughness: .5, map: canvasTex(w, h, (x, W, H) => { x.fillStyle = '#fff'; x.fillRect(0, 0, W, H); x.fillStyle = bg; x.fillRect(10, 10, W - 20, H - 20); x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle'; draw(x, W, H); }) });
  const arrow = (x, cx, cy, s) => { x.beginPath(); for (const [a, b] of [[0, -1], [.75, -.1], [.28, -.1], [.28, 1], [-.28, 1], [-.28, -.1], [-.75, -.1]]) x.lineTo(cx + a * s, cy + b * s); x.fill(); };
  const gate = new THREE.Group(), frame = new THREE.Mesh(mergeGeometries([[-7.3, 3.4, .3, 6.8, .3], [7.3, 3.4, .3, 6.8, .3], [0, 6.7, 14.9, .25, .25], [0, 5.5, 14.6, .16, .16]].map(([x, y, w, h, d]) => new THREE.BoxGeometry(w, h, d).translate(x, y, 0))), steel);
  const sign = new THREE.Mesh(new THREE.BoxGeometry(9.6, 2.3, .16), [0, 0, 0, 0, 1, 0].map(f => f ? board(1024, 246, '#0b7a43', (x, W, H) => { for (const k of [-.31, 0, .31]) arrow(x, W * (.5 + k), H / 2, 74); }) : steel)); sign.position.set(0, 6.1, .22);
  gate.add(frame, sign); gate.traverse(o => o.castShadow = true); gate.position.z = -130;
  const gate2 = gate.clone(); gate2.position.z = -370; loop(240, gate, gate2);
  const ads = [['🏎️', '#e03131'], ['🚀', '#1c7ed6'], ['💥', '#f08c00'], ['🏁', '#343a40']].flatMap(([e, c], i) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(5.2, 2.9, .2), [0, 0, 0, 0, 1, 0].map(f => f ? board(512, 286, c, (x, W, H) => { x.font = `${H * .72}px sans-serif`; x.fillText(e, W / 2, H * .55); }) : steel));
    const leg = new THREE.Mesh(new THREE.BoxGeometry(.25, 3, .2), steel), side = i % 2 ? 1 : -1, a = new THREE.Group(); m.position.y = 4.2; leg.position.y = 1.5; a.add(m, leg);
    a.position.set(side * 11.5, 0, -60 - i * 90); a.rotation.y = -side * .28; const b = a.clone(); b.position.z -= 360; return [a, b];
  });
  loop(360, ...ads);

  // 먼 산: 내 차를 따라다닌다
  for (const [r, n, hMin, hMax, color, k] of [[760, 15, 60, 120, 0x8fb6cf, 0], [560, 17, 26, 62, 0x6fa27a, 1]]) for (let i = 0; i < n; i++) {
    const a = (i / n + k * .03) * Math.PI * 2, h = rnd(hMin, hMax), m = new THREE.Mesh(jitter(new THREE.ConeGeometry(rnd(1.5, 2.3) * h, h, k ? 24 : 9, 4), k ? .05 : .16), new THREE.MeshLambertMaterial({ color, fog: false, flatShading: !k }));
    if (k) m.scale.y = .62; m.position.set(Math.sin(a) * r, h * (k ? .24 : .42) - 4, Math.cos(a) * r); far.add(m);
  }

  return {
    scene, sun,
    update(x, z) {
      for (const [g, p] of loops) g.position.z = Math.round(z / p) * p;
      far.position.z = z;
      const s = Math.round(z / 2) * 2; sun.target.position.set(0, 0, s - 12); sun.position.copy(sun.target.position).addScaledVector(sunDir, 60);
    },
  };
}
