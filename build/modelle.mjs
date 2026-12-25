// Wandelt die FBX-Dateien von Z-Anatomy (Ordner als Argument) in kompakte Dateien unter modelle/ um.
import fs from 'fs';
import zlib from 'zlib';
import * as THREE from 'three';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import { MeshoptSimplifier } from 'meshoptimizer';
globalThis.self = globalThis.window = globalThis;
const warn = console.warn; console.warn = () => {};
await MeshoptSimplifier.ready;
const QUELLE = process.argv[2] || '../quellen/za/Resources/Models/FBX';

// Farbpalette, der Index steht an jedem Punkt
const FARBEN = ['#e8dcc0','#a9c8d6','#b5443c','#e8e0d2','#d8d0b8','#d0342c','#2f62c8','#e9c23c','#d9a5a0','#c98e86',
  '#7c3b2e','#d98d86','#c97f5f','#d9b36a','#6f8f4e','#8e3b4a','#a0524a','#e3d6b5','#5fae62','#d8a687','#cfd8e6','#8a5a8c','#f2efe6'];
const F = { knochen:0, knorpel:1, muskel:2, sehne:3, band:4, arterie:5, vene:6, nerv:7, hirn:8, hirninnen:9, leber:10, lunge:11, darm:12, pankreas:13, galle:14, niere:15, herz:16, organ:17, lymphe:18, haut:19, liquor:20, milz:21, zahn:22 };

function farbe(system, name, mat) {
  if (system === 'skelett') return /cartilage|disc/i.test(mat + name) && !/Bone/.test(mat) ? F.knorpel : /tooth|incisor|canine|molar/i.test(name) ? F.zahn : F.knochen;
  if (system === 'baender') return /cartilage|disc|nucleus|menisc/i.test(mat + name) ? F.knorpel : F.band;
  if (system === 'muskeln') return /tendon|fascia|ligament|aponeuro/i.test(mat) ? F.sehne : /cartilage/i.test(mat) ? F.knorpel : F.muskel;
  if (system === 'kreislauf') return /pulmonary arter/i.test(mat) ? F.vene : /pulmonary vein/i.test(mat) ? F.arterie : /^vein/i.test(mat) ? F.vene : /^artery/i.test(mat) ? F.arterie : /cartilage|ligament/i.test(mat) ? F.sehne : F.herz;
  if (system === 'nerven') return /nerve/i.test(mat) ? F.nerv : /lcr/i.test(mat) ? F.liquor : /white|nucleus/i.test(mat) ? F.hirninnen : /lobe|brain|cerebell|insula|sulci/i.test(mat) ? F.hirn : /fascia|cartilage/i.test(mat) ? F.band : /artery/i.test(mat) ? F.arterie : F.nerv;
  if (system === 'lymphe') return /spleen/i.test(name) ? F.milz : F.lymphe;
  if (system === 'haut') return F.haut;
  if (/liver|hepatic/i.test(name)) return F.leber;
  if (/lung|bronch|trachea|larynx/i.test(name)) return /trachea|larynx|cartilage/i.test(name) ? F.knorpel : F.lunge;
  if (/gallbladder|bile|cystic/i.test(name)) return F.galle;
  if (/pancrea/i.test(name)) return F.pankreas;
  if (/kidney|renal/i.test(name)) return F.niere;
  if (/stomach|gastric|pylor|colon|intestin|jejunum|ileum|duoden|rectum|caecum|cecum|appendix|taenia|oesoph|esoph|pharynx/i.test(name)) return F.darm;
  return F.organ;
}

const SYSTEME = [
  { id:'skelett', datei:'SkeletalSystem100', budget:330000, weg:(n,m) => /^(Origin|End)-/.test(m) },
  { id:'muskeln', datei:'MuscularSystem100', budget:420000, weg:(n,m) => /bursa|Articular capsule|fascia/i.test(m) || /bursa|sheath|fascia/i.test(n) },
  { id:'kreislauf', datei:'CardioVascular41', budget:330000 },
  { id:'nerven', datei:'NervousSystem100', budget:300000 },
  { id:'organe', datei:'VisceralSystem100', budget:170000, weg:(n) => /^Pleura|periton|mesocolon|mesentery|omentum/i.test(n) },
  { id:'lymphe', datei:'LymphoidOrgans100', budget:40000 },
  { id:'baender', datei:'Joints100', budget:80000, weg:(n,m) => /Articular capsule|Fat/i.test(m) },
  { id:'haut', datei:'Regions of human body100', budget:70000, weg:(n) => /^Hairs/.test(n) },
];

function lies(sys) {
  const b = fs.readFileSync(`${QUELLE}/${sys.datei}.fbx`);
  const g = new FBXLoader().parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.length), '');
  g.updateMatrixWorld(true);
  const teile = [];
  g.traverse(o => {
    if (!o.isMesh) return;
    const pos = o.geometry.attributes.position, n = pos.count;
    if (n / 3 <= 64) return; // Beschriftungsklötzchen und Schnittebenen
    const mats = [].concat(o.material).map(m => m.name);
    const gruppen = o.geometry.groups.length ? o.geometry.groups : [{ start:0, count:n, materialIndex:0 }];
    const groesste = mats[[...gruppen].sort((a,b) => b.count - a.count)[0].materialIndex] || '';
    if (sys.weg?.(o.name, groesste)) return;
    const spiegel = o.matrixWorld.determinant() < 0, v = new THREE.Vector3();
    const map = new Map(), P = [], C = [], I = [];
    for (const gr of gruppen) {
      const c = farbe(sys.id, o.name, mats[gr.materialIndex] || '');
      for (let i = gr.start; i < Math.min(n, gr.start + gr.count); i += 3) {
        for (const k of spiegel ? [0,2,1] : [0,1,2]) {
          v.fromBufferAttribute(pos, i + k).applyMatrix4(o.matrixWorld);
          const key = `${Math.round(v.x*200)},${Math.round(v.y*200)},${Math.round(v.z*200)},${c}`;
          let j = map.get(key);
          if (j === undefined) { j = P.length / 3; map.set(key, j); P.push(v.x, v.y, v.z); C.push(c); }
          I.push(j);
        }
      }
    }
    teile.push({ name:o.name, P:new Float32Array(P), C, I:new Uint32Array(I) });
  });
  return teile;
}

function vereinfache(teile, budget) {
  const gesamt = teile.reduce((s,t) => s + t.I.length / 3, 0);
  const anteil = Math.min(1, budget / gesamt);
  for (const t of teile) {
    const ziel = Math.max(Math.min(t.I.length, 240), Math.floor(t.I.length * anteil / 3) * 3);
    const [I] = MeshoptSimplifier.simplify(t.I, t.P, 3, ziel, 0.25, ['ErrorAbsolute']);
    const neu = new Map(), P = [], C = [];
    t.I = I.map(i => { let j = neu.get(i); if (j === undefined) { j = neu.size; neu.set(i, j); P.push(t.P[3*i], t.P[3*i+1], t.P[3*i+2]); C.push(t.C[i]); } return j; });
    t.P = new Float32Array(P); t.C = C;
  }
}

// ---------- Gelenke ----------
// 0 Becken, 1 Lende, 2 Brust, 3 Kopf, 4-6 Arm links, 7-9 Arm rechts, 10-12 Bein links, 13-15 Bein rechts
const ELTERN = [-1,0,1,2, 2,4,5, 2,7,8, 0,10,11, 0,13,14];
const alle = {};
for (const sys of SYSTEME) { alle[sys.id] = lies(sys); vereinfache(alle[sys.id], sys.budget); }

const mitte = t => { const m = [0,0,0]; for (let i = 0; i < t.P.length; i++) m[i%3] += t.P[i]; return m.map(x => x / (t.P.length/3)); };
const xLinks = Math.sign(mitte(alle.skelett.find(t => t.name === 'Femurl'))[0]);
function segment(t) {
  const n = t.name, [x, y] = mitte(t), s = Math.sign(x) === xLinks ? 0 : 3;
  if (/^Humerus/.test(n)) return 4 + s;
  if (/^(Radius|Ulna)[lr]?$/.test(n)) return 5 + s;
  if (/^(Femur)/.test(n)) return 10 + s;
  if (/^(Tibia|Fibula|Patella)/.test(n)) return 11 + s;
  if (y < 12) return 12 + s;
  if (Math.abs(x) > 20 && y < 100) return 6 + s;
  if (/vertebra_L/i.test(n) || /(^|_)L[1-5]($|[_)\-])/.test(n)) return 1;
  if (/Sacrum|Coccyx|Hip_bone|Ilium|Ischium|Pubis/i.test(n)) return 0;
  if (/_T\d|rib|sternum|manubrium|xiphoid|clavicle|scapula|costal/i.test(n)) return 2;
  if (/Atlas|Axis|_C\d|hyoid/i.test(n) || y > 148) return 3;
  return y > 115 ? 2 : y > 100 ? 1 : 0;
}
const punkte = Array.from({length:16}, () => []);
for (const t of alle.skelett) { t.seg = segment(t); for (let i = 0; i < t.P.length; i += 3) punkte[t.seg].push([t.P[i], t.P[i+1], t.P[i+2]]); }
punkte.forEach((p, i) => { if (!p.length) throw Error('Segment leer: ' + i); });

function baum(p, tiefe = 0) {
  if (!p.length) return null;
  const a = tiefe % 3; p.sort((u,v) => u[a] - v[a]);
  const m = p.length >> 1;
  return { p:p[m], a, l:baum(p.slice(0,m), tiefe+1), r:baum(p.slice(m+1), tiefe+1) };
}
function naechster(k, x, y, z, best) {
  if (!k) return best;
  const p = k.p, d = (p[0]-x)**2 + (p[1]-y)**2 + (p[2]-z)**2;
  if (d < best) best = d;
  const q = (k.a === 0 ? x : k.a === 1 ? y : z) - p[k.a];
  best = naechster(q < 0 ? k.l : k.r, x, y, z, best);
  if (q*q < best) best = naechster(q < 0 ? k.r : k.l, x, y, z, best);
  return best;
}
const baeume = punkte.map(p => baum(p.slice()));

// Gelenkpunkte aus den Knochen
function ende(seg, oben, hoehe = 2.5) {
  const p = punkte[seg], ys = p.map(q => q[1]);
  const grenze = oben ? ys.reduce((a,b) => Math.max(a,b)) - hoehe : ys.reduce((a,b) => Math.min(a,b)) + hoehe;
  const q = p.filter(v => oben ? v[1] >= grenze : v[1] <= grenze);
  return [0,1,2].map(i => +(q.reduce((s,v) => s + v[i], 0) / q.length).toFixed(2));
}
const gelenke = [[0,95,0],[0,104,-3],[0,118,-4],[0,147,-2]];
for (const s of [0,3]) gelenke[4+s] = ende(4+s,true,4), gelenke[5+s] = ende(4+s,false), gelenke[6+s] = ende(5+s,false);
for (const s of [0,3]) gelenke[10+s] = ende(10+s,true,5), gelenke[11+s] = ende(10+s,false,3), gelenke[12+s] = ende(11+s,false);
gelenke[0] = [0, gelenke[10][1], gelenke[10][2]];

const NACHBARN = ELTERN.map((p,i) => [...(p >= 0 ? [p] : []), ...ELTERN.flatMap((q,j) => q === i ? [j] : [])]);
function gewichte(x, y, z, erlaubt, frei = false) {
  const d = new Array(16).fill(Infinity);
  let a = -1;
  for (const s of erlaubt) {
    const arm = s >= 4 && s <= 9, bein = s >= 10;
    if (!frei && arm && Math.abs(x) < 19 && y < 108) continue;
    if (bein && (y > 108 || Math.abs(x) > 22)) continue;
    d[s] = Math.sqrt(naechster(baeume[s], x, y, z, Infinity)) + 0.3;
    if (a < 0 || d[s] < d[a]) a = s;
  }
  let b = a;
  for (const s of NACHBARN[a]) if (d[s] < Infinity && (b === a || d[s] < d[b])) b = s;
  const wa = a === b ? 1 : d[b]**4 / (d[a]**4 + d[b]**4);
  return [a, b, Math.round(wa * 255)];
}
const ALLE = [...Array(16).keys()], RUMPF = [0,1,2,3];

// Rumpfteile (z. B. der breite Rückenmuskel) liegen dicht am hängenden Arm, gehören aber nicht zu ihm:
// Sie folgen nur dem Oberarm, und nur nahe an Knochen und Schultergelenk.
const istArmteil = t => {
  let arm = 0; const n = t.P.length / 3;
  for (let k = 0; k < n; k++) { const a = gewichte(t.P[3*k], t.P[3*k+1], t.P[3*k+2], ALLE)[0]; if (a >= 4 && a <= 9) arm++; }
  return arm / n > .7 || Math.abs(mitte(t)[0]) > 19 && mitte(t)[1] > 70;
};
function rumpfGewichte(x, y, z) {
  const g = gewichte(x, y, z, RUMPF);
  const ober = Math.sign(x) === xLinks ? 4 : 7, gelenk = gelenke[ober];
  const da = Math.sqrt(naechster(baeume[ober], x, y, z, Infinity));
  const dj = Math.hypot(x - gelenk[0], y - gelenk[1], z - gelenk[2]);
  const klemme = v => Math.max(0, Math.min(1, v));
  const w = klemme((8 - da) / 5) * klemme((17 - dj) / 7);
  return w > 0 ? [ober, g[2] >= 128 ? g[0] : g[1], Math.round(w * 255)] : g;
}

// ---------- Namen ----------
const namen = new Map();
const norm = s => s.toLowerCase().replace(/[^a-z0-9]/g, '');
for (const z of fs.readFileSync(new URL('namen.csv', import.meta.url), 'utf8').split(/\r?\n/).slice(1)) {
  const f = z.split(';'); if (f[0]) namen.set(norm(f[0]), { en:f[0].trim(), la:(f[2]||'').trim() });
}
function benenne(roh) {
  let kern = roh, seite = '';
  const m = roh.match(/^(.*?)([lr])$/);
  if (m && !namen.has(norm(roh))) kern = m[1], seite = m[2];
  kern = kern.replace(/_/g, ' ').replace(/[()*]/g, '').trim();
  const e = namen.get(norm(kern));
  return { en:e?.en.replace(/[()]/g,'') || kern, la:e?.la.replace(/[()]/g,'') || '', s:seite };
}

fs.mkdirSync('modelle', { recursive:true });
const register = {};
for (const sys of SYSTEME) {
  const teile = alle[sys.id];
  const nv = teile.reduce((s,t) => s + t.P.length/3, 0), ni = teile.reduce((s,t) => s + t.I.length, 0);
  // Aufbau: Positionen int16[3n] | Gelenk a, b, Gewicht uint8[3n] | Farbe uint8[n] | Indizes als Differenzen int32
  const pos = new Int16Array(nv*3), skin = new Uint8Array(nv*3), col = new Uint8Array(nv), idx = new Int32Array(ni);
  const info = []; let v = 0, i = 0, vorher = 0;
  for (const t of teile) {
    const n = t.P.length/3, armteil = sys.id !== 'skelett' && istArmteil(t);
    const nurRumpf = sys.id === 'organe' || /brain|cereb|gyr|sulc|ventric.*brain/i.test(t.name);
    for (let k = 0; k < n; k++) {
      const x = t.P[3*k], y = t.P[3*k+1], z = t.P[3*k+2];
      pos.set([Math.round(x*150), Math.round(y*150), Math.round(z*150)], 3*(v+k));
      const g = t.seg !== undefined && sys.id === 'skelett' ? [t.seg, t.seg, 255]
        : nurRumpf ? gewichte(x, y, z, RUMPF) : armteil ? gewichte(x, y, z, Math.sign(x) === xLinks ? [2,4,5,6] : [2,7,8,9], true) : y > 100 && y < 150 ? rumpfGewichte(x, y, z) : gewichte(x, y, z, [0,1,2,3,10,11,12,13,14,15]);
      skin.set(g, 3*(v+k));
      col[v+k] = t.C[k];
    }
    for (const j of t.I) { idx[i++] = j + v - vorher; vorher = j + v; }
    info.push({ ...benenne(t.name), v:n, i:t.I.length });
    v += n;
  }
  register[sys.id] = info.map(t => [t.en, t.la, t.s]);
  const kopf = Buffer.from(JSON.stringify({ nv, ni, teile:info }));
  const laenge = Buffer.alloc(4); laenge.writeUInt32LE(kopf.length);
  const roh = Buffer.concat([laenge, kopf, Buffer.from(pos.buffer), Buffer.from(skin.buffer), Buffer.from(col.buffer), Buffer.from(idx.buffer)]);
  const gz = zlib.gzipSync(roh, { level:9 });
  fs.writeFileSync(`modelle/${sys.id}.bin`, gz);
  console.log(sys.id, teile.length, 'Teile', ni/3, 'Dreiecke', (gz.length/1e6).toFixed(2), 'MB, Latein:', info.filter(t => t.la).length);
}
fs.writeFileSync('modelle/gelenke.json', JSON.stringify({ gelenke, eltern:ELTERN, farben:FARBEN, xLinks }));
fs.writeFileSync('modelle/namen.json', JSON.stringify(register));
