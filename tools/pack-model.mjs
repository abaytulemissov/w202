// Сжатие 3D-модели для телефона без сторонних программ.
// Читает model-src/scene.gltf + scene.bin, пишет model/w202.gltf + model/w202.bin:
//  • координаты точек — 16-битные целые вместо 32-битных дробных (KHR_mesh_quantization);
//  • нормали — 8-битные;
//  • текстурные координаты убраны (текстур в модели нет);
//  • номера точек в треугольниках — 16-битные, где точек меньше 65 536;
//  • крошечные, но очень подробные детали (звёзды-эмблемы) упрощаются слиянием близких точек.
// Запуск из папки проекта: node tools/pack-model.mjs
import fs from 'node:fs';
import path from 'node:path';

const SRC = 'model-src/scene.gltf', OUT_DIR = 'model', OUT = 'w202';
const g = JSON.parse(fs.readFileSync(SRC, 'utf8'));
const bin = fs.readFileSync(path.join(path.dirname(SRC), g.buffers[0].uri));
const COMP = { 5120: [Int8Array, 1], 5121: [Uint8Array, 1], 5122: [Int16Array, 2], 5123: [Uint16Array, 2], 5125: [Uint32Array, 4], 5126: [Float32Array, 4] };
const NCOMP = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };

function read(accIdx) {
  const a = g.accessors[accIdx], bv = g.bufferViews[a.bufferView];
  const [T, size] = COMP[a.componentType], n = NCOMP[a.type];
  const stride = bv.byteStride || size * n, off = (bv.byteOffset || 0) + (a.byteOffset || 0);
  const out = new (T === Float32Array ? Float32Array : Uint32Array)(a.count * n);
  const dv = new DataView(bin.buffer, bin.byteOffset);
  for (let i = 0; i < a.count; i++) for (let k = 0; k < n; k++) {
    const p = off + i * stride + k * size;
    out[i * n + k] = T === Float32Array ? dv.getFloat32(p, true) : T === Uint32Array ? dv.getUint32(p, true) : T === Uint16Array ? dv.getUint16(p, true) : dv.getUint8(p);
  }
  return out;
}

// слияние точек по сетке (для мелких перегруженных деталей)
function cluster(pos, nor, idx, cell) {
  const map = new Map(), remap = new Uint32Array(pos.length / 3), P = [], N = [];
  for (let i = 0; i < pos.length / 3; i++) {
    const key = `${Math.round(pos[i * 3] / cell)},${Math.round(pos[i * 3 + 1] / cell)},${Math.round(pos[i * 3 + 2] / cell)}`;
    let j = map.get(key);
    if (j === undefined) { j = P.length / 3; map.set(key, j); P.push(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]); N.push(nor[i * 3], nor[i * 3 + 1], nor[i * 3 + 2]); }
    remap[i] = j;
  }
  const I = [];
  for (let t = 0; t < idx.length; t += 3) {
    const a = remap[idx[t]], b = remap[idx[t + 1]], c = remap[idx[t + 2]];
    if (a !== b && b !== c && a !== c) I.push(a, b, c);
  }
  return [new Float32Array(P), new Float32Array(N), Uint32Array.from(I)];
}

const chunks = []; let byteLen = 0;
const views = [], accs = [];
function push(buf, target, stride) {
  const pad = (4 - (byteLen % 4)) % 4; if (pad) { chunks.push(Buffer.alloc(pad)); byteLen += pad; }
  views.push({ buffer: 0, byteOffset: byteLen, byteLength: buf.length, ...(stride ? { byteStride: stride } : {}), target });
  chunks.push(buf); byteLen += buf.length; return views.length - 1;
}

const meshNode = new Map(); // mesh -> node index
g.nodes.forEach((n, i) => { if (n.mesh != null) meshNode.set(n.mesh, i); });
let trisIn = 0, trisOut = 0;

for (let mi = 0; mi < g.meshes.length; mi++) {
  const mesh = g.meshes[mi];
  if (mesh.primitives.length !== 1) throw new Error('ожидался один примитив на деталь');
  const prim = mesh.primitives[0];
  let pos = read(prim.attributes.POSITION), nor = read(prim.attributes.NORMAL), idx = read(prim.indices);
  trisIn += idx.length / 3;
  // границы детали
  const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < pos.length; i += 3) for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], pos[i + k]); mx[k] = Math.max(mx[k], pos[i + k]); }
  const ext = Math.max(mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2]);
  if (idx.length / 3 > 40000 && ext < 20) [pos, nor, idx] = cluster(pos, nor, idx, ext / 90); // модель в сантиметрах
  trisOut += idx.length / 3;
  const vcount = pos.length / 3;
  const c = [0, 1, 2].map(k => (mn[k] + mx[k]) / 2), h = [0, 1, 2].map(k => Math.max((mx[k] - mn[k]) / 2, 1e-6));

  // точки: int16 x3 + выравнивание (шаг 8 байт), нормализованные к границам детали
  const pb = Buffer.alloc(vcount * 8), qmin = [32767, 32767, 32767], qmax = [-32767, -32767, -32767];
  for (let i = 0; i < vcount; i++) for (let k = 0; k < 3; k++) {
    const q = Math.max(-32767, Math.min(32767, Math.round((pos[i * 3 + k] - c[k]) / h[k] * 32767)));
    pb.writeInt16LE(q, i * 8 + k * 2); qmin[k] = Math.min(qmin[k], q); qmax[k] = Math.max(qmax[k], q);
  }
  // нормали: int8 x3 + выравнивание (шаг 4 байта)
  const nb = Buffer.alloc(vcount * 4);
  for (let i = 0; i < vcount; i++) {
    const x = nor[i * 3], y = nor[i * 3 + 1], z = nor[i * 3 + 2], l = Math.hypot(x, y, z) || 1;
    nb.writeInt8(Math.round(x / l * 127), i * 4); nb.writeInt8(Math.round(y / l * 127), i * 4 + 1); nb.writeInt8(Math.round(z / l * 127), i * 4 + 2);
  }
  const small = vcount < 65536;
  const ib = Buffer.alloc(idx.length * (small ? 2 : 4));
  for (let i = 0; i < idx.length; i++) small ? ib.writeUInt16LE(idx[i], i * 2) : ib.writeUInt32LE(idx[i], i * 4);

  const pv = push(pb, 34962, 8), nv = push(nb, 34962, 4), iv = push(ib, 34963);
  accs.push({ bufferView: pv, componentType: 5122, normalized: true, count: vcount, type: 'VEC3', min: qmin, max: qmax }); // по спецификации glTF — в «сырых» целых значениях
  const pa = accs.length - 1;
  accs.push({ bufferView: nv, componentType: 5120, normalized: true, count: vcount, type: 'VEC3' });
  const na = accs.length - 1;
  accs.push({ bufferView: iv, componentType: small ? 5123 : 5125, count: idx.length, type: 'SCALAR' });
  const ia = accs.length - 1;
  mesh.primitives = [{ attributes: { POSITION: pa, NORMAL: na }, indices: ia, material: prim.material, mode: prim.mode ?? 4 }];

  // перенос сжатой детали в дочерний узел, который «разжимает» координаты обратно
  const ni = meshNode.get(mi), node = g.nodes[ni];
  g.nodes.push({ name: (node.name || 'part') + '_q', mesh: mi, translation: c, scale: h });
  delete node.mesh; node.children = [...(node.children || []), g.nodes.length - 1];
}

g.accessors = accs; g.bufferViews = views;
g.buffers = [{ uri: `${OUT}.bin`, byteLength: byteLen }];
g.extensionsUsed = [...new Set([...(g.extensionsUsed || []), 'KHR_mesh_quantization'])];
g.extensionsRequired = [...new Set([...(g.extensionsRequired || []), 'KHR_mesh_quantization'])];
for (const m of g.materials) if (m.pbrMetallicRoughness) delete m.pbrMetallicRoughness.baseColorTexture;
delete g.textures; delete g.images; delete g.samplers;
g.asset = { ...g.asset, generator: 'W202 garage pack-model.mjs (from Sketchfab export; model by Res1n, CC BY 4.0)' };

fs.mkdirSync(OUT_DIR, { recursive: true });
fs.writeFileSync(path.join(OUT_DIR, `${OUT}.bin`), Buffer.concat(chunks));
fs.writeFileSync(path.join(OUT_DIR, `${OUT}.gltf`), JSON.stringify(g));
console.log(`треугольников: ${trisIn} → ${trisOut}; файл: ${(bin.length / 1e6).toFixed(1)} МБ → ${(byteLen / 1e6).toFixed(1)} МБ`);
