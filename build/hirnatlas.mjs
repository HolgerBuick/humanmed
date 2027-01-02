// Die Hirnkerne, die Z-Anatomy nicht hat, aus dem freien Atlas des Human Reference Atlas (HuBMAP, CC BY 4.0, nach dem Allen Human Reference Atlas).
// Legt ihn auf das vorhandene Gehirn (Anpassung an gleiche Teile in modelle/nerven.bin) und schreibt modelle/hirn.bin. Aufruf: node build/hirnatlas.mjs [brain.glb]
import fs from 'fs';
import zlib from 'zlib';
import { MeshoptSimplifier } from 'meshoptimizer';
await MeshoptSimplifier.ready;
const URL_GLB = 'https://cdn.humanatlas.io/digital-objects/ref-organ/brain-male/v1.4/assets/3d-allen-m-brain.glb';
const glb = process.argv[2] ? fs.readFileSync(process.argv[2]) : Buffer.from(await (await fetch(URL_GLB)).arrayBuffer());

// ---------- HRA lesen (Meter, y oben; ohne Verschiebungen an den Knoten) ----------
const jl = glb.readUInt32LE(12), j = JSON.parse(glb.subarray(20, 20 + jl)), bin = glb.subarray(28 + jl);
const lies = (i, n) => { const a = j.accessors[i], v = j.bufferViews[a.bufferView], off = (v.byteOffset || 0) + (a.byteOffset || 0), gross = { 5121:1, 5123:2, 5125:4, 5126:4 }[a.componentType], schritt = v.byteStride || gross * n;
  const r = { 5121:'readUInt8', 5123:'readUInt16LE', 5125:'readUInt32LE', 5126:'readFloatLE' }[a.componentType];
  return Array.from({ length:a.count * n }, (_, k) => bin[r](off + Math.floor(k / n) * schritt + k % n * gross)); };
const atlas = {};
for (const k of j.nodes) {
  if (k.mesh === undefined) continue;
  if (k.matrix || k.translation || k.rotation || k.scale) throw Error('Knoten mit Verschiebung: ' + k.name);
  const P = [], I = [];
  for (const p of j.meshes[k.mesh].primitives) { const ab = P.length / 3; for (const x of lies(p.attributes.POSITION, 3)) P.push(x * 100); for (const i of lies(p.indices, 1)) I.push(i + ab); }
  atlas[k.name.replace('Allen_', '')] = { P, I };
}
const hole = namen => namen.map(n => { if (!atlas[n]) throw Error('Fehlt im Atlas: ' + n); return atlas[n]; });

// ---------- Auf Z-Anatomy legen ----------
const za = {};
for (const ebene of ['nerven']) {
  const d = zlib.gunzipSync(fs.readFileSync(`modelle/${ebene}.bin`)), n = d.readUInt32LE(0), kopf = JSON.parse(d.subarray(4, 4 + n));
  let o = 4 + n;
  for (const t of kopf.teile) { za[t.en + '|' + t.s] = Array.from({ length:t.v * 3 }, (_, i) => d.readInt16LE(o + i * 2) / 150); o += t.v * 6; }
}
const AMY = ['amygdaloid_complex', 'lateral_nucleus', 'basolateral_nucleus_basal_nucleus', 'basomedial_nucleus_accessory_basal_nucleus', 'central_nuclear_group', 'medial_nucleus', 'anterior_cortical_nucleus', 'posterior_cortical_nucleus'];
const PAARE = [['Putamen', ['putamen', 'posteroventral_putamen']], ['Caudate nucleus', ['head_of_caudate', 'body_of_caudate', 'tail_of_caudate']],
  ['Globus pallidus', ['external_segment_of_globus_pallidus', 'internal_segment_of_globus_pallidus']], ['Red nucleus', ['red_nucleus']],
  ['Superior colliculus', ['superior_colliculus']], ['Inferior colliculus', ['inferior_colliculus']], ['Medial geniculate body', ['medial_geniculate_nuclei']],
  ['Lateral geniculate body', ['dorsal_lateral_geniculate_nucleus']], ['Hippocampus', ['head_of_hippocampus', 'body_of_hippocampus', 'tail_of_hippocampus']],
  ['Amygdaloid body', AMY], ['Olive', ['inferior_olive']], ['Precentral gyrus', ['primary_motor_cortex']], ['Postcentral gyrus', ['postcentral_gyrus']],
  ['Transverse temporal gyri', ['transverse_temporal_gyrus_Heschls_gyrus']], ['Middle temporal gyrus', ['middle_temporal_gyrus']]];
const mitte = listen => { const lo = [1e9,1e9,1e9], hi = [-1e9,-1e9,-1e9]; for (const P of listen) for (let i = 0; i < P.length; i++) { lo[i%3] = Math.min(lo[i%3], P[i]); hi[i%3] = Math.max(hi[i%3], P[i]); } return lo.map((x, i) => (x + hi[i]) / 2); };
const A = [], B = [];
for (const [name, hra] of PAARE) for (const [s, S] of [['l', '_L'], ['r', '_R']]) {
  if (!za[name + '|' + s]) throw Error('Fehlt im Modell: ' + name);
  A.push([...mitte(hole(hra.map(h => h + S)).map(t => t.P)), 1]); B.push(mitte([za[name + '|' + s]]));
}
// kleinste Quadrate: (AᵀA) M = AᵀB
const M = (() => {
  const l = [0,1,2,3].map(r => [...[0,1,2,3].map(c => A.reduce((s, a) => s + a[r] * a[c], 0)), ...[0,1,2].map(c => A.reduce((s, a, i) => s + a[r] * B[i][c], 0))]);
  for (let c = 0; c < 4; c++) { const p = l.slice(c).reduce((m, z) => Math.abs(z[c]) > Math.abs(m[c]) ? z : m); l.splice(l.indexOf(p), 1); l.splice(c, 0, p);
    l[c] = l[c].map((x, _, z) => x / z[c]); for (let r = 0; r < 4; r++) if (r !== c) l[r] = l[r].map((x, k) => x - l[r][c] * l[c][k]); }
  return l.map(z => z.slice(4)); // 4 Zeilen × 3
})();
const lege = (x, y, z) => [0,1,2].map(c => x * M[0][c] + y * M[1][c] + z * M[2][c] + M[3][c]);
const fehler = A.map((a, i) => Math.hypot(...lege(...a).map((v, c) => v - B[i][c])));
const det = M[0][0] * (M[1][1]*M[2][2] - M[1][2]*M[2][1]) - M[0][1] * (M[1][0]*M[2][2] - M[1][2]*M[2][0]) + M[0][2] * (M[1][0]*M[2][1] - M[1][1]*M[2][0]);
const mittel = fehler.reduce((a, b) => a + b) / fehler.length;
console.log(`Anpassung an ${A.length} gleiche Teile: im Mittel ${(mittel * 10).toFixed(1)} mm, höchstens ${(Math.max(...fehler) * 10).toFixed(1)} mm daneben`);
if (mittel > .8) throw Error('Atlas passt nicht');

// ---------- Teile, die hier neu sind: [englisch, lateinisch, Netze im Atlas] ----------
const TEILE = [
  ['Globus pallidus externus', 'Globus pallidus lateralis', ['external_segment_of_globus_pallidus']],
  ['Globus pallidus internus', 'Globus pallidus medialis', ['internal_segment_of_globus_pallidus']],
  ['Subthalamic nucleus', 'Nucleus subthalamicus', ['subthalamic_nucleus']],
  ['Substantia nigra', 'Substantia nigra', ['substantia_nigra']],
  ['Nucleus accumbens', 'Nucleus accumbens', ['nucleus_accumbens']],
  ['Basal forebrain', 'Pars basalis telencephali', ['basal_forebrain']],
  ['Anterior thalamic nucleus', 'Nuclei anteriores thalami', ['anterior_nuclear_complex_of_thalamus']],
  ['Mediodorsal nucleus', 'Nucleus mediodorsalis thalami', ['mediodorsal_nucleus_of_thalamus']],
  ['Intralaminar nuclei', 'Nuclei intralaminares thalami', ['centromedian_nucleus_of_thalamus', 'parafascicular_nucleus_of_thalamus']],
  ['Ventral anterior nucleus', 'Nucleus ventralis anterior thalami', ['ventral_anterior_nucleus_of_thalamus']],
  ['Ventral lateral nucleus', 'Nucleus ventralis lateralis thalami', ['ventral_lateral_nucleus_of_thalamus']],
  ['Ventral posterolateral nucleus', 'Nucleus ventralis posterolateralis thalami', ['ventral_posterior_lateral_nucleus']],
  ['Ventral posteromedial nucleus', 'Nucleus ventralis posteromedialis thalami', ['ventral_posterior_medial_nucleus']],
  ['Pulvinar', 'Pulvinar thalami', ['pulvinar_of_thalamus']],
  ['Zona incerta', 'Zona incerta', ['zona_incerta']],
  ['Claustrum', 'Claustrum', ['claustrum']],
  ['Deep cerebellar nuclei', 'Nuclei cerebelli', ['cerebellar_deep_nuclei']]];

const teile = [];
for (const [en, la, netze] of TEILE) for (const [s, S] of [['l', '_L'], ['r', '_R']]) {
  const punkte = new Map(), P = [], I = [];
  for (const t of hole(netze.map(n => n + S))) {
    for (let i = 0; i < t.I.length; i += 3) for (const k of det < 0 ? [0,2,1] : [0,1,2]) { // gespiegelt: Dreiecke umdrehen
      const q = t.I[i+k] * 3, p = lege(t.P[q], t.P[q+1], t.P[q+2]), key = p.map(x => Math.round(x * 150)).join();
      let n = punkte.get(key); if (n === undefined) { n = P.length / 3; punkte.set(key, n); P.push(...p); } I.push(n);
    }
  }
  const [klein] = MeshoptSimplifier.simplify(new Uint32Array(I), new Float32Array(P), 3, Math.min(I.length, 2400), .05, ['ErrorAbsolute']);
  const neu = new Map(), Q = [];
  const J = Array.from(klein, i => { let n = neu.get(i); if (n === undefined) { n = neu.size; neu.set(i, n); Q.push(P[3*i], P[3*i+1], P[3*i+2]); } return n; });
  teile.push({ en, la, s, P:Q, I:J });
}

// ---------- Schreiben (Aufbau wie build/modelle.mjs; alles hängt am Kopfgelenk) ----------
const KOPF = 3, FARBE = 9;
const nv = teile.reduce((a, t) => a + t.P.length / 3, 0), ni = teile.reduce((a, t) => a + t.I.length, 0);
const pos = new Int16Array(nv * 3), skin = new Uint8Array(nv * 5), col = new Uint8Array(nv).fill(FARBE), idx = new Int32Array(ni);
let v = 0, i = 0, vorher = 0;
for (const t of teile) {
  pos.set(t.P.map(x => Math.round(x * 150)), 3 * v);
  for (let k = 0; k < t.P.length / 3; k++) skin.set([KOPF, KOPF, KOPF, 255, 0], 5 * (v + k));
  for (const n of t.I) { idx[i++] = n + v - vorher; vorher = n + v; }
  v += t.P.length / 3;
}
const kopf = Buffer.from(JSON.stringify({ nv, ni, teile:teile.map(t => ({ en:t.en, la:t.la, s:t.s, v:t.P.length / 3, i:t.I.length })) }));
const laenge = Buffer.alloc(4); laenge.writeUInt32LE(kopf.length);
const gz = zlib.gzipSync(Buffer.concat([laenge, kopf, Buffer.from(pos.buffer), skin, col, Buffer.from(idx.buffer)]), { level:9 });
fs.writeFileSync('modelle/hirn.bin', gz);
const namen = JSON.parse(fs.readFileSync('modelle/namen.json'));
namen.hirn = teile.map(t => [t.en, t.la, t.s]);
fs.writeFileSync('modelle/namen.json', JSON.stringify(namen));
console.log(teile.length, 'Teile', ni / 3, 'Dreiecke', (gz.length / 1e3).toFixed(0), 'kB');
