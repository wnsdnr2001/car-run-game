// 차고: 어두운 방, 빛나는 받침대, 천천히 도는 차
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { canvasTex } from './world.js';
import { makeCar, tint } from './cars.js';

export function buildGarage(renderer) {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100), std = (color, o) => new THREE.MeshStandardMaterial({ color, ...o });
  scene.background = new THREE.Color(0x0a0f1c); scene.fog = new THREE.Fog(0x0a0f1c, 14, 34);
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.03).texture; scene.environmentIntensity = 0.5;
  const spot = new THREE.SpotLight(0xfff4e0, 210, 30, 0.55, 0.7); spot.position.set(3.5, 9, 5); spot.castShadow = true; spot.shadow.mapSize.set(1024, 1024); spot.shadow.bias = -0.0005;
  const rim = new THREE.SpotLight(0x5aa0ff, 160, 30, 0.7, 0.8); rim.position.set(-6, 5, -6);
  scene.add(spot, spot.target, rim, rim.target, new THREE.HemisphereLight(0x8fb4ff, 0x141a2c, 0.5));
  const add = (geo, mat, x, y, z, cast) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.receiveShadow = true; m.castShadow = !!cast; scene.add(m); return m; };
  const tiles = canvasTex(512, 512, (x, w) => { x.fillStyle = '#1b2130'; x.fillRect(0, 0, w, w); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) if ((i + j) % 2) { x.fillStyle = '#242c3f'; x.fillRect(i * 128, j * 128, 128, 128); } x.strokeStyle = '#0d111b'; x.lineWidth = 3; for (let i = 0; i <= 4; i++) { x.strokeRect(i * 128, -5, 128, 530); x.strokeRect(-5, i * 128, 530, 128); } }, { repeat: [12, 12] });
  add(new THREE.PlaneGeometry(60, 60), new THREE.MeshStandardMaterial({ map: tiles, metalness: 0.5, roughness: 0.35 }), 0, -0.3, 0).rotation.x = -Math.PI / 2;
  add(new THREE.CylinderGeometry(3.35, 3.55, 0.3, 72), std(0x2a3140, { metalness: 0.8, roughness: 0.25 }), 0, -0.15, 0, true);
  add(new THREE.TorusGeometry(3.4, 0.055, 12, 120), new THREE.MeshBasicMaterial({ color: 0xffd43b }), 0, 0.005, 0).rotation.x = Math.PI / 2;
  add(new THREE.PlaneGeometry(44, 14), std(0x202a44, { roughness: 0.85 }), 0, 6, -9);
  for (const [x, c] of [[-5.4, 0x4dabf7], [-2.7, 0xffd43b], [0, 0xff6b6b], [2.7, 0xffd43b], [5.4, 0x4dabf7]]) add(new THREE.BoxGeometry(0.14, 7.5, 0.1), new THREE.MeshBasicMaterial({ color: c, fog: false }), x, 4.4, -8.9); // 벽의 빛줄

  let car = null, want = '', hop = 0, angle = 0.65, look = [];
  async function show(file, paint, rim) { // 가벼운 모델을 먼저, 자세한 모델이 오면 바꾼다
    want = file; look = [paint, rim]; let swapped = false;
    const put = c => { if (want !== file) return; if (car) scene.remove(car.root); car = c; tint(c, ...look); car.root.rotation.y = angle; scene.add(car.root); if (!swapped) { hop = 1; swapped = true; } };
    const best = makeCar(file), quick = makeCar(file, { lo: true });
    let done = false; quick.then(c => { if (!done) put(c); }).catch(() => {});
    const c = await best; done = true; put(c);
  }
  return {
    scene, camera, show, hop() { hop = 1; }, paint(p, r) { look = [p, r]; if (car) tint(car, p, r); },
    resize(w, h) { const a = w / h; camera.aspect = a; camera.fov = a < 0.75 ? 40 : 34; const d = Math.max(1, 0.5 / a); camera.position.set(0, 2.7 * d, 13.6 * d); camera.lookAt(0, -0.7, 0); camera.updateProjectionMatrix(); }, // 아래쪽 단추들 위로 차가 보이게
    update(dt) { angle += dt * 0.5; hop = Math.max(0, hop - dt * 2.4); if (car) { car.root.rotation.y = angle; car.root.position.y = Math.abs(Math.sin(hop * Math.PI)) * 0.5; } },
  };
}
