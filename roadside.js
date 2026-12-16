// 길을 따라 되풀이되는 것: 난간 기둥, 가로등, 머리 위 표지판, 그림판, 바다 다리의 기둥. 차를 따라 한 무늬씩 건너뛰며 옮긴다
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export function buildRoadside({ cfg, group, steel, con, canvasTex, deep }) {
  const own = [], loops = [], loop = (period, ...objs) => { const g = new THREE.Group(); g.add(...objs); group.add(g); loops.push([g, period]); }, o = new THREE.Object3D();
  const many = (geo, mat, at, cast = true) => { const m = new THREE.InstancedMesh(geo, mat, at.length); m.frustumCulled = false; m.castShadow = cast; at.forEach(([x, y, z, turn = 0], i) => { o.position.set(x, y, z); o.rotation.y = turn; o.updateMatrix(); m.setMatrixAt(i, o.matrix); }); return m; };
  const rows = (step, x, y, off = 0, far = 560) => Array.from({ length: Math.ceil(far / step) }, (_, i) => [[-x, y, 20 - i * step - off, 0], [x, y, 20 - i * step - off, Math.PI]]).flat();
  loop(4, many(new THREE.BoxGeometry(.1, .95, .14), steel, rows(4, 6.2, .38)), many(new THREE.BoxGeometry(.02, .09, .09), new THREE.MeshStandardMaterial({ color: 0xff8a1e, emissive: 0xff6a00, emissiveIntensity: .7 }), rows(4, 6.06, .655, 2), false));
  if (cfg.sea) loop(24, many(new THREE.BoxGeometry(12, 8, 2.4), con, Array.from({ length: 30 }, (_, i) => [0, -4.9, 24 - i * 24]), false));
  if (!cfg.city && !cfg.base) { // 가로등
    const x = cfg.sea ? 7 : 7.6, grey = new THREE.MeshStandardMaterial({ color: 0x8d959d, metalness: .7, roughness: .4 }), pole = mergeGeometries([new THREE.CylinderGeometry(.07, .13, 8, 10).translate(0, 4, 0), new THREE.CylinderGeometry(.05, .06, 2.7, 8).rotateZ(Math.PI / 2 + .1).translate(1.3, 8.1, 0), new THREE.BoxGeometry(.9, .12, .32).translate(2.6, 8.2, 0)]);
    const at = Array.from({ length: 11 }, (_, i) => [[-x, 0, 50 - i * 60, 0], [x, 0, 20 - i * 60, Math.PI]]).flat(); loop(60, many(pole, grey, at), many(new THREE.BoxGeometry(.8, .03, .26).translate(2.6, 8.13, 0), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 1.5, 1.3) }), at, false));
  }
  const board = (w, h, bg, draw) => { const t = canvasTex(w, h, (x, W, H) => { x.fillStyle = '#fff'; x.fillRect(0, 0, W, H); x.fillStyle = bg; x.fillRect(10, 10, W - 20, H - 20); x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle'; draw(x, W, H); }); own.push(t); return new THREE.MeshStandardMaterial({ roughness: .4, map: t, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: cfg.base || cfg.city ? .5 : .12 }); };
  const face = (geo, mat) => new THREE.Mesh(geo, [steel, steel, steel, steel, mat, steel]), shade = g => (g.traverse(q => { q.castShadow = true; }), g);
  // 머리 위 표지판
  const arrow = (x, cx, cy, s) => { x.beginPath(); for (const [a, b] of [[0, -1], [.75, -.1], [.28, -.1], [.28, 1], [-.28, 1], [-.28, -.1], [-.75, -.1]]) x.lineTo(cx + a * s, cy + b * s); x.fill(); };
  const gate = new THREE.Group(), frame = new THREE.Mesh(mergeGeometries([[-7.3, 3.4, .3, 6.8, .3], [7.3, 3.4, .3, 6.8, .3], [0, 6.7, 14.9, .25, .25], [0, 5.5, 14.6, .16, .16]].map(([x, y, w, h, d]) => new THREE.BoxGeometry(w, h, d).translate(x, y, 0))), steel), sign = face(new THREE.BoxGeometry(9.6, 2.3, .16), board(1024, 246, '#0b7a43', (x, W, H) => { for (const k of [-.31, 0, .31]) arrow(x, W * (.5 + k), H / 2, 74); }));
  sign.position.set(0, 6.1, .22); gate.add(frame, sign); shade(gate); gate.position.z = -70; const gate2 = gate.clone(); gate2.position.z = -310; loop(240, gate, gate2);
  // 길가 그림판
  if (!cfg.city && !cfg.sea) loop(360, ...[['🏎️', '#e03131'], ['🚀', '#1c7ed6'], ['💥', '#f08c00'], ['🏁', '#343a40']].flatMap(([e, c], i) => {
    const m = face(new THREE.BoxGeometry(5.2, 2.9, .2), board(512, 286, c, (x, W, H) => { x.font = `${H * .72}px sans-serif`; x.fillText(e, W / 2, H * .55); })), leg = new THREE.Mesh(new THREE.BoxGeometry(.25, 3.4, .2), steel), s = i % 2 ? 1 : -1, a = new THREE.Group(); m.position.y = 4.2; leg.position.y = 1.3; a.add(m, leg); shade(a); a.position.set(s * 11.5, 0, 100 - i * 90); a.rotation.y = -s * .28; const b = a.clone(); b.position.z -= 360; return [a, b];
  }));
  return { own, follow(z) { for (const [g, p] of loops) g.position.z = Math.round(z / p) * p; } };
}
