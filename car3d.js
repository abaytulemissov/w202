// Объёмная модель W202 (седан) из простых форм: боковой профиль кузова «выдавлен» по ширине.
// Координаты машины: x — от переднего бампера (0) к заднему (4.5 м), y — вверх, z — поперёк.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { computeBoundsTree, acceleratedRaycast } from 'three-mesh-bvh';
import { NODES, NODE_BY_ID } from './nodes.js';

// Быстрый поиск детали под курсором по настоящей модели (1,2 млн треугольников):
// three-mesh-bvh заранее раскладывает треугольники по вложенным «ящикам».
THREE.BufferGeometry.prototype.computeBoundsTree = computeBoundsTree;
THREE.Mesh.prototype.raycast = acceleratedRaycast;

const OFF = -2.25;              // сдвиг, чтобы центр машины был в нуле
const FRONT = 0.813, REAR = 3.485; // оси колёс (по модели)
const WR = 0.32;                    // радиус колеса
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function createCar(canvas, opts = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  renderer.toneMappingExposure = 1.0;

  const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 100);
  scene.add(new THREE.HemisphereLight(0xdfe8f0, 0x1a1c1f, 0.7));
  const sun = new THREE.DirectionalLight(0xffffff, 2.6); sun.position.set(-2, 8, 3); scene.add(sun);
  const rim = new THREE.DirectionalLight(0x9fb6d6, 1.2); rim.position.set(4, 2, -5); scene.add(rim);

  const car = new THREE.Group(); car.position.x = OFF; scene.add(car);

  // ---------- материалы ----------
  const MAT = {
    paint: () => new THREE.MeshPhysicalMaterial({ color: opts.paint || '#b9bcc0', metalness: 0.45, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.06, envMapIntensity: 1.0 }),
    glass: () => new THREE.MeshPhysicalMaterial({ color: '#0d1815', metalness: 0, roughness: 0.05, clearcoat: 0.6, envMapIntensity: 0.6, side: THREE.DoubleSide }),
    trim: () => new THREE.MeshStandardMaterial({ color: '#1b1d21', roughness: 0.65 }),
    clad: () => new THREE.MeshStandardMaterial({ color: '#3a3d42', roughness: 0.55, metalness: 0.2 }),
    chrome: () => new THREE.MeshStandardMaterial({ color: '#e6e8ea', metalness: 1, roughness: 0.12 }),
    tire: () => new THREE.MeshStandardMaterial({ color: '#111214', roughness: 0.9 }),
    rim: () => new THREE.MeshStandardMaterial({ color: '#c3c7cc', metalness: 0.9, roughness: 0.28 }),
    head: () => new THREE.MeshStandardMaterial({ color: '#eceae2', metalness: 0.4, roughness: 0.1, emissive: '#6d6a5c', emissiveIntensity: 0.35 }),
    tail: () => new THREE.MeshStandardMaterial({ color: '#8d1616', roughness: 0.25, emissive: '#4a0808', emissiveIntensity: 0.6 }),
    amber: () => new THREE.MeshStandardMaterial({ color: '#d88a1c', roughness: 0.3, emissive: '#5a3400', emissiveIntensity: 0.5 }),
    metal: () => new THREE.MeshStandardMaterial({ color: '#7b828a', metalness: 0.7, roughness: 0.4 }),
    dark: () => new THREE.MeshStandardMaterial({ color: '#2a2d31', metalness: 0.4, roughness: 0.5 }),
    brake: () => new THREE.MeshStandardMaterial({ color: '#9a9fa6', metalness: 0.8, roughness: 0.35 }),
    caliper: () => new THREE.MeshStandardMaterial({ color: '#8e2a22', roughness: 0.4 }),
    seat: () => new THREE.MeshStandardMaterial({ color: '#2c2a29', roughness: 0.8 }),
  };

  const meshes = [];
  // shell — внешняя оболочка (становится прозрачной в режиме «рентген»), glass — стёкла
  function add(geo, kind, node, { shell = false, glass = false, region = false } = {}) {
    const mat = MAT[kind]();
    if (shell || glass) { mat.transparent = true; }
    const m = new THREE.Mesh(geo, mat);
    m.userData = { node, shell, glass, region, kind, baseEmissive: mat.emissive ? mat.emissive.clone() : null, baseEI: mat.emissiveIntensity };
    car.add(m); meshes.push(m);
    return m;
  }
  const box = (x0, x1, y0, y1, z0, z1, kind, node, o) => {
    const m = add(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), kind, node, o);
    m.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); return m;
  };
  const both = fn => { fn(1); fn(-1); };
  const extrude = (pts, depth, bevel, kind, node, o) => {
    const s = new THREE.Shape(); s.moveTo(...pts[0]); pts.slice(1).forEach(p => s.lineTo(...p));
    const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel * 0.8, bevelSegments: 4, curveSegments: 24 });
    g.translate(0, 0, -depth / 2);
    return add(g, kind, node, o);
  };

  // ---------- кузов: боковой профиль W202 ----------
  {
    const s = new THREE.Shape();
    s.moveTo(0.06, 0.26); s.lineTo(FRONT - 0.38, 0.26); s.lineTo(FRONT - 0.38, WR);
    s.absarc(FRONT, WR, 0.38, Math.PI, 0, true);
    s.lineTo(FRONT + 0.38, 0.26); s.lineTo(REAR - 0.38, 0.26); s.lineTo(REAR - 0.38, WR);
    s.absarc(REAR, WR, 0.38, Math.PI, 0, true);
    s.lineTo(REAR + 0.38, 0.26); s.lineTo(4.44, 0.26); s.lineTo(4.50, 0.50); s.lineTo(4.49, 0.84);
    s.lineTo(4.41, 0.95); s.lineTo(3.86, 0.965); s.lineTo(1.60, 0.93); s.lineTo(0.16, 0.80);
    s.lineTo(0.04, 0.75); s.lineTo(0.0, 0.52); s.lineTo(0.06, 0.26);
    const g = new THREE.ExtrudeGeometry(s, { depth: 1.62, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.05, bevelSegments: 5, curveSegments: 32 });
    g.translate(0, 0, -0.81);
    add(g, 'paint', 'body', { shell: true, region: true });
  }
  // стеклянный «аквариум», крыша и стойки
  extrude([[1.60, 0.93], [3.88, 0.965], [3.24, 1.38], [2.30, 1.39]], 1.30, 0.06, 'glass', 'interior', { glass: true });
  extrude([[2.22, 1.335], [3.32, 1.335], [3.26, 1.415], [2.28, 1.425]], 1.38, 0.04, 'paint', 'body', { shell: true });
  both(sd => {
    const z = sd * 0.725;
    const a = extrude([[1.57, 0.92], [1.74, 0.93], [2.36, 1.37], [2.22, 1.37]], 0.05, 0, 'paint', 'body', { shell: true }); a.position.z = z;
    const c = extrude([[3.66, 0.955], [3.92, 0.965], [3.30, 1.37], [3.14, 1.37]], 0.05, 0, 'paint', 'body', { shell: true }); c.position.z = z;
    box(2.74, 2.84, 0.94, 1.36, z - 0.025, z + 0.025, 'trim', 'body', { shell: true });
    // зеркала
    box(1.72, 1.88, 0.95, 1.06, sd * 0.86 - 0.07, sd * 0.86 + 0.07, 'paint', 'body', { shell: true });
    // швы дверей и ручки
    for (const x of [1.63, 2.79, 3.80]) box(x - 0.004, x + 0.004, 0.32, 0.93, sd * 0.871 - 0.003, sd * 0.871 + 0.003, 'trim', 'body', { shell: true });
    box(2.50, 2.64, 0.79, 0.82, sd * 0.874 - 0.006, sd * 0.874 + 0.006, 'chrome', 'body', { shell: true });
    box(3.52, 3.66, 0.80, 0.83, sd * 0.874 - 0.006, sd * 0.874 + 0.006, 'chrome', 'body', { shell: true });
    // боковые накладки (молдинги)
    box(1.25, 3.14, 0.27, 0.45, sd * 0.875 - 0.02, sd * 0.875 + 0.02, 'clad', 'body', { shell: true });
    box(0.06, 0.46, 0.27, 0.45, sd * 0.84 - 0.03, sd * 0.84 + 0.03, 'clad', 'body', { shell: true });
    box(3.94, 4.44, 0.27, 0.45, sd * 0.84 - 0.03, sd * 0.84 + 0.03, 'clad', 'body', { shell: true });
    // фары, поворотники, фонари
    const hz0 = sd > 0 ? 0.25 : -0.79, hz1 = sd > 0 ? 0.79 : -0.25;
    box(-0.015, 0.05, 0.55, 0.73, hz0, hz1, 'head', 'electric', { shell: true });
    const iz0 = sd > 0 ? 0.56 : -0.82, iz1 = sd > 0 ? 0.82 : -0.56;
    box(-0.06, 0.0, 0.37, 0.46, iz0, iz1, 'amber', 'electric', { shell: true });
    const tz0 = sd > 0 ? 0.30 : -0.85, tz1 = sd > 0 ? 0.85 : -0.30;
    box(4.46, 4.525, 0.60, 0.86, tz0, tz1, 'tail', 'electric', { shell: true });
  });
  // бамперы
  box(-0.06, 0.22, 0.26, 0.50, -0.86, 0.86, 'clad', 'body', { shell: true });
  box(4.32, 4.56, 0.26, 0.52, -0.86, 0.86, 'clad', 'body', { shell: true });
  // решётка радиатора (хром, вертикальная, как у классических седанов)
  box(-0.035, 0.04, 0.52, 0.77, -0.215, 0.215, 'chrome', 'engine', { shell: true });
  box(-0.05, 0.0, 0.55, 0.74, -0.175, 0.175, 'trim', 'engine', { shell: true });
  for (let i = 0; i < 4; i++) box(-0.06, -0.04, 0.58 + i * 0.045, 0.59 + i * 0.045, -0.17, 0.17, 'chrome', 'engine', { shell: true });
  // выхлопная труба снаружи
  {
    const g = new THREE.CylinderGeometry(0.04, 0.04, 0.16, 20); g.rotateZ(Math.PI / 2);
    const m = add(g, 'chrome', 'exhaust', { shell: true }); m.position.set(4.50, 0.22, 0.48);
  }

  // ---------- колёса ----------
  const wheelPos = [[FRONT, 1], [FRONT, -1], [REAR, 1], [REAR, -1]];
  for (const [x, sd] of wheelPos) {
    const z = sd * 0.76;
    const tg = new THREE.CylinderGeometry(WR, WR, 0.21, 48); tg.rotateX(Math.PI / 2);
    const t = add(tg, 'tire', 'chassis', { shell: true }); t.position.set(x, WR, z);
    const rg = new THREE.CylinderGeometry(0.2, 0.2, 0.215, 40); rg.rotateX(Math.PI / 2);
    const r = add(rg, 'rim', 'chassis', { shell: true }); r.position.set(x, WR, z);
    for (let i = 0; i < 8; i++) {           // «восьмидырочные» диски
      const hg = new THREE.CylinderGeometry(0.03, 0.03, 0.22, 12); hg.rotateX(Math.PI / 2);
      const h = add(hg, 'dark', 'chassis', { shell: true });
      h.position.set(x + Math.cos(i * Math.PI / 4) * 0.13, WR + Math.sin(i * Math.PI / 4) * 0.13, z);
    }
    // тормоза (видны в рентгене)
    const dg = new THREE.CylinderGeometry(0.19, 0.19, 0.03, 36); dg.rotateX(Math.PI / 2);
    const d = add(dg, 'brake', 'brakes'); d.position.set(x, WR, sd * 0.61);
    box(x + 0.08, x + 0.2, WR + 0.08, WR + 0.2, sd * 0.61 - 0.05, sd * 0.61 + 0.05, 'caliper', 'brakes');
    // стойки подвески и рычаги
    const sg = new THREE.CylinderGeometry(0.045, 0.045, 0.5, 14);
    const st = add(sg, 'metal', 'chassis'); st.position.set(x + 0.05, 0.62, sd * 0.55);
    box(x - 0.2, x + 0.1, 0.2, 0.24, sd * 0.15, sd * 0.6, 'dark', 'chassis');
  }
  // ---------- внутренности (видны в режиме «рентген») ----------
  box(0.35, 1.15, 0.38, 0.80, -0.30, 0.30, 'metal', 'engine');
  box(0.40, 1.10, 0.80, 0.87, -0.22, 0.22, 'chrome', 'engine');
  box(0.32, 0.37, 0.36, 0.70, -0.42, 0.42, 'dark', 'engine'); // радиатор — за решёткой, не заходит в фары
  box(1.25, 1.52, 0.52, 0.76, -0.76, -0.50, 'dark', 'electric');
  {
    const g = new THREE.CylinderGeometry(0.13, 0.22, 0.8, 20); g.rotateZ(Math.PI / 2);
    add(g, 'metal', 'gearbox').position.set(1.55, 0.40, 0);
    const ds = new THREE.CylinderGeometry(0.04, 0.04, 1.6, 12); ds.rotateZ(Math.PI / 2);
    add(ds, 'metal', 'gearbox').position.set(2.75, 0.33, 0);
    add(new THREE.SphereGeometry(0.14, 20, 14), 'metal', 'gearbox').position.set(REAR, WR, 0);
    const ax = new THREE.CylinderGeometry(0.035, 0.035, 1.25, 10); ax.rotateX(Math.PI / 2);
    add(ax, 'metal', 'gearbox').position.set(REAR, WR, 0);
    const pipe = new THREE.CylinderGeometry(0.035, 0.035, 3.4, 12); pipe.rotateZ(Math.PI / 2);
    add(pipe, 'metal', 'exhaust').position.set(2.75, 0.2, 0.28);
    const cat = new THREE.CylinderGeometry(0.09, 0.09, 0.42, 18); cat.rotateZ(Math.PI / 2);
    add(cat, 'metal', 'exhaust').position.set(1.55, 0.2, 0.28);
    const fl = new THREE.CylinderGeometry(0.07, 0.07, 0.32, 18); fl.rotateZ(Math.PI / 2);
    add(fl, 'metal', 'exhaust').position.set(2.5, 0.2, 0.28);
    box(3.92, 4.40, 0.13, 0.31, 0.05, 0.66, 'metal', 'exhaust');
  }
  // салон
  both(sd => {
    box(2.20, 2.62, 0.42, 0.62, sd * 0.12, sd * 0.62, 'seat', 'interior');
    box(2.55, 2.68, 0.55, 1.08, sd * 0.14, sd * 0.60, 'seat', 'interior');
  });
  box(3.05, 3.55, 0.42, 0.62, -0.64, 0.64, 'seat', 'interior');
  box(3.50, 3.64, 0.55, 1.02, -0.64, 0.64, 'seat', 'interior');
  box(1.60, 1.90, 0.66, 0.95, -0.70, 0.70, 'seat', 'interior');
  {
    const g = new THREE.TorusGeometry(0.15, 0.018, 8, 32); g.rotateY(Math.PI / 2); g.rotateZ(-0.45);
    add(g, 'dark', 'interior').position.set(2.18, 0.9, 0.36);
  }

  // ---------- земля: мягкая тень и «чертёжные» круги ----------
  {
    const c = document.createElement('canvas'); c.width = c.height = 256;
    const x = c.getContext('2d'); const gr = x.createRadialGradient(128, 128, 10, 128, 128, 128);
    gr.addColorStop(0, 'rgba(0,0,0,0.9)'); gr.addColorStop(0.55, 'rgba(0,0,0,0.55)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = gr; x.fillRect(0, 0, 256, 256);
    const sh = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 2.5), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }));
    sh.rotation.x = -Math.PI / 2; sh.position.y = 0.002; scene.add(sh);
    for (const [r, o] of [[3.3, 0.35], [3.9, 0.18]]) {
      const pts = []; for (let i = 0; i <= 128; i++) pts.push(new THREE.Vector3(Math.cos(i / 64 * Math.PI) * r, 0, Math.sin(i / 64 * Math.PI) * r));
      scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: '#5b636d', transparent: true, opacity: o })));
    }
  }

  // ---------- подсветка узлов: «чертёжные» рамки ----------
  const HUD = {
    engine: [[-0.08, 1.60, 0.28, 0.98, -0.92, 0.92]],
    gearbox: [[1.12, 3.75, 0.14, 0.58, -0.68, 0.68]],
    chassis: wheelPos.map(([x, sd]) => [x - 0.42, x + 0.42, 0, 0.9, sd > 0 ? 0.42 : -0.92, sd > 0 ? 0.92 : -0.42]),
    brakes: wheelPos.map(([x, sd]) => [x - 0.26, x + 0.26, 0.05, 0.57, sd > 0 ? 0.55 : -0.68, sd > 0 ? 0.68 : -0.55]),
    exhaust: [[1.25, 4.62, 0.08, 0.34, 0.12, 0.70]],
    body: [[-0.10, 4.60, 0.22, 1.47, -0.94, 0.94]],
    interior: [[1.55, 3.92, 0.40, 1.44, -0.78, 0.78]],
    electric: [[0.0, 0.40, 0.55, 0.78, -0.82, 0.82], [4.22, 4.52, 0.70, 1.02, -0.82, 0.82], [1.20, 1.56, 0.48, 0.80, -0.80, -0.46]],
  };
  const hudGroups = {};
  for (const [id, boxes] of Object.entries(HUD)) {
    const g = new THREE.Group(); g.visible = false;
    const col = new THREE.Color(NODE_BY_ID[id].color);
    for (const [x0, x1, y0, y1, z0, z1] of boxes) {
      const geo = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0);
      const fill = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.07, depthWrite: false }));
      const edge = new THREE.LineSegments(new THREE.EdgesGeometry(geo), new THREE.LineBasicMaterial({ color: col, transparent: true, opacity: 0.95 }));
      for (const o of [fill, edge]) { o.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); g.add(o); }
    }
    car.add(g); hudGroups[id] = g;
  }

  // ---------- настоящая модель W202 (Sketchfab, Res1n, CC BY 4.0) ----------
  // Простые формы выше остаются невидимыми «зонами попадания» для мыши: проверять наведение
  // по 1,2 млн треугольников модели на каждое движение мыши было бы слишком медленно.
  const all = [...meshes];
  const modelMeshes = [];
  let pickList = null; // пока модель не готова к точному наведению, используем простые формы
  const MODEL_MAT = {
    carpaint: () => MAT.paint(),
    windowglass: () => MAT.glass(), darkglass: () => MAT.glass(),
    chrome: () => MAT.chrome(), mirror: () => MAT.chrome(),
    black: () => MAT.trim(), material: () => MAT.trim(),
    plastic: () => new THREE.MeshStandardMaterial({ color: '#141517', roughness: 0.55, metalness: 0.1, envMapIntensity: 0.6 }),
    mattemetal: () => new THREE.MeshStandardMaterial({ color: '#8c9198', metalness: 0.8, roughness: 0.35 }),
    tire: () => MAT.tire(), rim: () => MAT.rim(), brakedisk: () => MAT.brake(),
    interior: () => new THREE.MeshStandardMaterial({ color: '#34302d', roughness: 0.85 }),
    blue: () => new THREE.MeshStandardMaterial({ color: '#1f3b8c', metalness: 0.3, roughness: 0.3 }),
    clearglass: () => new THREE.MeshPhysicalMaterial({ color: '#e4ebef', roughness: 0.04, metalness: 0.1, envMapIntensity: 1.2, emissive: '#000000' }),
    redglass: () => new THREE.MeshStandardMaterial({ color: '#9c1212', roughness: 0.2, emissive: '#4a0606', emissiveIntensity: 0.7 }),
    orangeglass: () => new THREE.MeshStandardMaterial({ color: '#d88a1c', roughness: 0.25, emissive: '#5a3400', emissiveIntensity: 0.5 }),
  };
  const LIGHT_OP = { clearglass: 0.35, redglass: 0.85, orangeglass: 0.8 };
  const matCache = {};

  const status = t => opts.onStatus && opts.onStatus(t);
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  // Скачивание файла с повторами: большой файл модели (40 МБ) иногда обрывается на полпути.
  async function fetchBuf(url, onProgress) {
    for (let attempt = 1; ; attempt++) {
      try {
        const r = await fetch(url);
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        const total = +r.headers.get('content-length') || 0, reader = r.body.getReader(), parts = [];
        let got = 0;
        for (;;) {
          const { done, value } = await reader.read(); if (done) break;
          parts.push(value); got += value.length; if (total && onProgress) onProgress(got / total);
        }
        if (total && got < total) throw new Error('обрыв');
        const out = new Uint8Array(got); let o = 0; for (const c of parts) { out.set(c, o); o += c.length; }
        return out.buffer;
      } catch (e) {
        if (attempt >= 4) throw e;
        status('Связь прервалась, загружаю модель ещё раз…'); await sleep(800 * attempt);
      }
    }
  }
  async function loadModel(url) {
    try {
      const base = url.slice(0, url.lastIndexOf('/') + 1);
      const json = JSON.parse(new TextDecoder().decode(await fetchBuf(url)));
      const blobs = {};
      for (const b of json.buffers || []) {
        if (!b.uri || b.uri.startsWith('data:')) continue;
        const buf = await fetchBuf(base + b.uri, f => status(`Загружаю модель W202… ${Math.round(f * 100)}%`));
        blobs[b.uri] = URL.createObjectURL(new Blob([buf]));
      }
      status('Собираю модель…');
      const manager = new THREE.LoadingManager();
      manager.setURLModifier(u => { for (const [k, v] of Object.entries(blobs)) if (u.endsWith(k)) return v; return u; });
      new GLTFLoader(manager).parse(JSON.stringify(json), base, onModel, onFail);
    } catch (e) { onFail(e); }
  }
  // Строим «ящики» по одной детали за раз, чтобы страница не замирала; затем включаем точное наведение.
  async function buildPickTree() {
    const t0 = performance.now();
    const targets = modelMeshes.filter(m => m.visible);
    // короткая передышка между деталями через MessageChannel: в отличие от setTimeout, браузер её не замедляет
    const yieldNow = () => new Promise(r => { const ch = new MessageChannel(); ch.port1.onmessage = () => r(); ch.port2.postMessage(0); });
    for (const m of targets) { if (!m.geometry.boundsTree) m.geometry.computeBoundsTree(); await yieldNow(); }
    // видимые простые формы — внутренние агрегаты (двигатель, КПП, выхлоп, суппорты) для режима «рентген»
    pickList = [...targets, ...meshes.filter(m => m.material.visible)];
    if (window.__w202) window.__w202.bvhMs = Math.round(performance.now() - t0);
  }
  function onFail(err) {
    console.error(err);
    // модель так и не загрузилась — показываем упрощённую машину, чтобы приложением можно было пользоваться
    for (const m of meshes) m.material.visible = true;
    car.visible = true;
    status(null);
  }
  function onModel(gltf) {
    {
      const mdl = new THREE.Group(); mdl.add(gltf.scene);
      const fit = () => { mdl.updateMatrixWorld(true); return new THREE.Box3().setFromObject(mdl); };
      let bb = fit(), size = bb.getSize(new THREE.Vector3());
      if (size.z > size.x) { mdl.rotation.y = Math.PI / 2; bb = fit(); size = bb.getSize(new THREE.Vector3()); }
      mdl.scale.setScalar(4.52 / size.x);
      // задние фонари должны оказаться сзади (+x в координатах машины)
      bb = fit();
      const red = new THREE.Box3();
      gltf.scene.traverse(o => { if (o.isMesh && o.material.name === 'redglass') red.expandByObject(o); });
      if (!red.isEmpty() && red.getCenter(new THREE.Vector3()).x < bb.getCenter(new THREE.Vector3()).x) { mdl.rotation.y += Math.PI; bb = fit(); }
      const c = bb.getCenter(new THREE.Vector3());
      mdl.position.set(2.25 - c.x, -bb.min.y, -c.z);
      bb = fit();

      // центры колёс берём по шинам
      const wheels = [];
      gltf.scene.traverse(o => {
        if (!o.isMesh || o.material.name !== 'tire') return;
        const b = new THREE.Box3().setFromObject(o), sz = b.getSize(new THREE.Vector3());
        if (sz.x < 0.8 && sz.z < 0.4) wheels.push(b.getCenter(new THREE.Vector3())); // только отдельные колёса
      });
      const nearWheel = (p, d) => wheels.some(w => Math.hypot(w.x - p.x, w.y - p.y) < d && Math.abs(w.z - p.z) < 0.4);

      const list = [];
      gltf.scene.traverse(o => { if (o.isMesh) list.push(o); });
      // Отделяет от детали треугольники, центр которых попадает в заданную область (в координатах машины),
      // и делает из них отдельную деталь — чтобы, например, перекрасить пороги, не трогая крылья.
      const tv = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
      function splitTris(o, test) {
        const g = o.geometry, idx = g.index, pos = g.attributes.position; if (!idx) return null;
        const keep = [], move = [];
        for (let i = 0; i < idx.count; i += 3) {
          for (let k = 0; k < 3; k++) tv[k].fromBufferAttribute(pos, idx.getX(i + k)).applyMatrix4(o.matrixWorld);
          const cx = (tv[0].x + tv[1].x + tv[2].x) / 3, cy = (tv[0].y + tv[1].y + tv[2].y) / 3, cz = (tv[0].z + tv[1].z + tv[2].z) / 3;
          (test(cx, cy, cz) ? move : keep).push(idx.getX(i), idx.getX(i + 1), idx.getX(i + 2));
        }
        if (!move.length) return null;
        const g2 = new THREE.BufferGeometry();
        for (const [k, a] of Object.entries(g.attributes)) g2.setAttribute(k, a);
        g2.setIndex(move); g.setIndex(keep);
        g.computeBoundingBox(); g.computeBoundingSphere(); g2.computeBoundingBox(); g2.computeBoundingSphere();
        const n = new THREE.Mesh(g2, o.material); o.add(n); n.updateMatrixWorld(true);
        return n;
      }

      // Отличия от модели (рестайлинг 1997) под машину владельца — C180 1994 года:
      // люк заделан цветом кузова, бамперы, молдинги и пороги — чёрный пластик.
      const isSill = (x, y, z) => y < 0.37 && x > 1.1 && x < 3.2 && Math.abs(z) > 0.55;
      const isSunroof = (x, y, z) => y > 1.36 && x > 1.95 && x < 2.8 && Math.abs(z) < 0.5;
      const extra = [];
      for (const o of list) {
        const nm = o.material.name;
        if (nm === 'carpaint') { const n = splitTris(o, isSill); if (n) { n.userData.as = 'plastic'; extra.push(n); } }
        if (nm === 'black') { const n = splitTris(o, isSunroof); if (n) { n.userData.as = 'carpaint'; extra.push(n); } }
      }
      list.push(...extra);

      for (const o of list) {
        let name = o.userData.as || o.material.name || 'material';
        if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
        const box3 = o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld), p = box3.getCenter(new THREE.Vector3()), sz = box3.getSize(new THREE.Vector3());
        const small = Math.max(sz.x, sz.y, sz.z) < 0.7;
        // шильдик «E320» на крышке багажника — у этой машины C180, убираем
        if (name === 'chrome' && p.x > 4.3 && p.y > 0.85 && Math.abs(p.z) > 0.3 && sz.z < 0.25) { o.visible = false; continue; }
        if (name === 'darkglass') name = 'carpaint';                                              // стекло люка → крыша
        if (name === 'carpaint' && sz.y < 0.35 && (p.x < 0.6 || p.x > 3.7)) name = 'plastic';     // бамперы
        if (name === 'chrome' && sz.x > 2.5 && sz.y < 0.08) name = 'plastic';                     // хромовые полосы молдингов
        let node = 'body', shell = true, glass = false;
        if (name === 'tire' || name === 'rim') node = 'chassis';
        else if (name === 'brakedisk') { node = 'brakes'; shell = false; }
        else if (small && nearWheel(p, 0.3) && name === 'black') { node = 'brakes'; shell = false; }
        else if (small && nearWheel(p, 0.3)) node = 'chassis';              // диски и их эмблемы
        else if (name === 'chrome' && p.x > 3.4 && p.y < 0.4) node = 'exhaust'; // выхлопная труба
        else if (name in LIGHT_OP) node = 'electric';
        else if (name === 'windowglass' || name === 'darkglass') { node = 'interior'; shell = false; glass = true; }
        else if (name === 'interior') { node = 'interior'; shell = false; }
        const key = `${name}|${node}`;
        if (!matCache[key]) {
          const mk = MODEL_MAT[name] || (() => { const m = o.material.clone(); m.transparent = false; m.opacity = 1; return m; });
          const m = mk(); m.transparent = shell || glass || name in LIGHT_OP;
          if (name in LIGHT_OP) m.depthWrite = false;
          matCache[key] = m;
        }
        o.material = matCache[key];
        o.userData = { node, shell, glass, region: name === 'carpaint', kind: name === 'carpaint' ? 'paint' : name,
          baseOp: LIGHT_OP[name] ?? 1, baseEmissive: o.material.emissive ? o.material.emissive.clone() : null, baseEI: o.material.emissiveIntensity,
          center: p.toArray().map(v => +v.toFixed(3)), size: sz.toArray().map(v => +v.toFixed(3)) };
        if (name in LIGHT_OP) o.material.opacity = LIGHT_OP[name];
        o.renderOrder = name in LIGHT_OP || glass ? 2 : 0;
        modelMeshes.push(o); all.push(o);
      }
      car.add(mdl); car.visible = true;
      if (opts.paint) for (const m of all) if (m.userData.kind === 'paint') m.material.color.set(opts.paint);
      buildPickTree();
      window.__w202 = { camera, modelMeshes, wheels: wheels.map(w => w.toArray().map(v => +v.toFixed(3))), bbox: [bb.min.toArray(), bb.max.toArray()] };
      status(null);
    }
  }
  // Простой кузов, колёса, стёкла и сиденья рисует модель; из простых форм видны только внутренние агрегаты.
  // До загрузки модели машину не показываем вовсе, чтобы не мелькала «коробка».
  for (const m of meshes) {
    const u = m.userData;
    if (u.shell || u.glass || u.node === 'interior' || u.kind === 'brake') m.material.visible = false;
  }
  car.visible = false;
  opts.onStatus && opts.onStatus('Загружаю модель W202…');
  loadModel(opts.modelUrl || 'model/w202.gltf');

  // ---------- камера ----------
  const BASE = { az: -0.8, el: 0.4, r: 8.7, tx: 0, ty: 0.6, tz: 0 };
  const cam = { ...BASE }, goal = { ...BASE };
  let userZoom = 1;
  let hovered = null, selected = null;
  let xrayShell = 1, xrayGlass = 0.82;

  function applyState() {
    const active = selected || hovered;
    for (const [id, g] of Object.entries(hudGroups)) g.visible = id === active;
    for (const m of all) {
      const mat = m.material; if (!mat.emissive) continue;
      if (m.userData.node === active && !m.userData.region && m.userData.kind !== 'paint') {
        mat.emissive.set(NODE_BY_ID[active].color); mat.emissiveIntensity = m.userData.shell ? 0.35 : 0.8;
      } else { mat.emissive.copy(m.userData.baseEmissive); mat.emissiveIntensity = m.userData.baseEI; }
    }
    // Камера едет только к выбранному (нажатому) узлу. При простом наведении она стоит на месте,
    // иначе под неподвижным курсором оказывается другая часть и подсветка прыгает туда-обратно.
    const n = selected && NODE_BY_ID[selected];
    if (n && n.id !== 'other') {
      goal.tx = n.focus[0] + OFF; goal.ty = n.focus[1]; goal.tz = n.focus[2];
      goal.r = BASE.r * n.zoom * 0.92;
      if (n.az != null) goal.az = n.az;
    } else {
      goal.tx = BASE.tx; goal.ty = BASE.ty; goal.tz = BASE.tz; goal.r = BASE.r;
    }
    canvas.style.cursor = hovered ? 'pointer' : 'grab';
  }

  // ---------- выбор мышью ----------
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), local = new THREE.Vector3();
  function pickAt(e) {
    const r = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const xr = xrayShell < 0.5;
    const hit = ray.intersectObjects(pickList || meshes, false).find(h => !(xr && h.object.userData.shell && selected));
    if (!hit) return null;
    const u = hit.object.userData;
    local.copy(hit.point); car.worldToLocal(local);
    if (pickList) {
      // решётка радиатора (хром и пластик вокруг неё) и капот относятся к двигателю
      if (u.node === 'body' && local.x < 0.4 && Math.abs(local.z) < 0.36 && local.y > 0.52 && local.y < 0.82 && u.kind !== 'plastic') return 'engine';
      if (u.kind === 'paint' && local.x < 1.55 && local.y > 0.7 && Math.abs(local.z) < 0.7) return 'engine';
      return u.node;
    }
    if (u.region && local.x < 1.6 && local.y > 0.62) return 'engine';
    return u.node;
  }
  let down = null;
  canvas.addEventListener('pointerdown', e => { down = { x: e.clientX, y: e.clientY, az: cam.az, el: cam.el, moved: false }; });
  window.addEventListener('pointermove', e => {
    if (down) {
      const dx = e.clientX - down.x, dy = e.clientY - down.y;
      if (!down.moved && Math.hypot(dx, dy) > 6) down.moved = true;
      if (down.moved) { cam.az = goal.az = down.az - dx * 0.008; cam.el = goal.el = clamp(down.el + dy * 0.005, 0.06, 1.25); }
      return;
    }
    if (e.target !== canvas || e.pointerType === 'touch') return;
    const n = pickAt(e);
    if (n !== hovered) { hovered = n; applyState(); opts.onHover && opts.onHover(n); }
  });
  window.addEventListener('pointerup', e => {
    if (down && !down.moved && e.target === canvas) { const n = pickAt(e); if (n) opts.onPick && opts.onPick(n); }
    down = null;
  });
  canvas.addEventListener('pointerleave', () => { if (!down && hovered) { hovered = null; applyState(); opts.onHover && opts.onHover(null); } });
  // масштаб колесом — только с Ctrl, чтобы обычная прокрутка листала страницу
  canvas.addEventListener('wheel', e => { if (!e.ctrlKey) return; e.preventDefault(); userZoom = clamp(userZoom * (e.deltaY > 0 ? 1.08 : 0.93), 0.6, 1.5); }, { passive: false });

  // ---------- размер и анимация ----------
  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return;
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(canvas); resize();

  const lerp = (a, b, k) => a + (b - a) * k;
  function frame() {
    const k = 0.075;
    for (const p of ['az', 'el', 'r', 'tx', 'ty', 'tz']) cam[p] = lerp(cam[p], goal[p], k);
    const active = selected || hovered; const mode = active ? NODE_BY_ID[active].xray : 'none';
    xrayShell = lerp(xrayShell, mode === 'full' ? 0.13 : 1, 0.12);
    xrayGlass = lerp(xrayGlass, mode === 'full' ? 0.1 : mode === 'glass' ? 0.3 : 0.82, 0.12);
    for (const m of all) {
      const u = m.userData, b = u.baseOp ?? 1;
      if (u.shell) { m.material.opacity = b * xrayShell; m.material.depthWrite = b === 1 && xrayShell > 0.9; }
      if (u.glass) { m.material.opacity = xrayGlass; m.material.depthWrite = xrayGlass > 0.9; }
    }
    const aspectFit = Math.max(1, 1.35 / camera.aspect);
    const r = cam.r * userZoom * (active ? Math.sqrt(aspectFit) : aspectFit);
    camera.position.set(
      cam.tx + r * Math.cos(cam.el) * Math.sin(cam.az),
      cam.ty + r * Math.sin(cam.el),
      cam.tz + r * Math.cos(cam.el) * Math.cos(cam.az));
    camera.lookAt(cam.tx, cam.ty, cam.tz);
    renderer.render(scene, camera);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  return {
    hover(id) { hovered = id; applyState(); },
    select(id) { selected = id; if (!id) { goal.az = BASE.az; goal.el = BASE.el; } applyState(); },
    setPaint(hex) { for (const m of all) if (m.userData.kind === 'paint') m.material.color.set(hex); },
  };
}
