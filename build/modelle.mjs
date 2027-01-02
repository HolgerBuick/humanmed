// Wandelt die FBX-Dateien von Z-Anatomy (Ordner als Argument) in kompakte Dateien unter modelle/ um.
import fs from 'fs';
import { fork } from 'child_process';
import zlib from 'zlib';
import * as THREE from 'three';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import { MeshoptSimplifier } from 'meshoptimizer';
import { lymphbahnen } from './lymphbahnen.mjs';
import { ELTERN, GRUPPE, KETTE, LENDE, HALS } from '../src/gelenke.js';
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
const alle = {};
// Ohne zweites Argument: jede Ebene in einem eigenen Prozess, alle gleichzeitig
if (!process.argv[3]) {
  const namen = {};
  await Promise.all(SYSTEME.map(s => new Promise((ja, nein) => fork(process.argv[1], [QUELLE, s.id]).on('message', m => { namen[s.id] = m; }).on('exit', c => c ? nein(Error(s.id)) : ja()))));
  fs.writeFileSync('modelle/namen.json', JSON.stringify({ ...JSON.parse(fs.readFileSync('modelle/namen.json')), ...Object.fromEntries(SYSTEME.map(s => [s.id, namen[s.id]])) })); // „hirn“ (build/hirnatlas.mjs) bleibt
  process.exit();
}
const NUR = SYSTEME.find(s => s.id === process.argv[3]);
for (const sys of new Set([SYSTEME[0], NUR])) { alle[sys.id] = lies(sys); vereinfache(alle[sys.id], sys.budget); }

const mitte = t => { const m = [0,0,0]; for (let i = 0; i < t.P.length; i++) m[i%3] += t.P[i]; return m.map(x => x / (t.P.length/3)); };
const xLinks = Math.sign(mitte(alle.skelett.find(t => t.name === 'Femurl'))[0]);
function segment(t) {
  const n = t.name, [x, y] = mitte(t), s = Math.sign(x) === xLinks ? 0 : 3;
  if (/^Humerus/.test(n)) return 4 + s;
  if (/^(Radius|Ulna)[lr]?$/.test(n)) return 5 + s;
  if (/^(Femur)/.test(n)) return 10 + s;
  if (/^(Tibia|Fibula|Patella)/.test(n)) return 11 + s;
  if (/phalanx/i.test(n) && y < 12) return 16 + s / 3;
  if (y < 12) return 12 + s;
  if (Math.abs(x) > 20 && y < 100) return 6 + s;
  if (/^Scapula/.test(n)) return 31 + s / 3;
  if (/^Clavicle/.test(n)) return 29 + s / 3;
  const w = n.match(/^(?:Vertebra|Atlas|Axis)[\W_]*([LC])(\d)/i); if (w) return w[1] === 'L' ? LENDE[5 - w[2]] : HALS[7 - w[2]];
  if (/hyoid_?(bone)?$/i.test(n)) return HALS[4];
  if (/thyroid|cricoid|arytenoid|corniculate|cuneiform_?cart|epiglott/i.test(n) && y < 152) return HALS[2]; // Kehlkopf bleibt ein Stück
  if (/Sacrum|Coccyx|Hip_bone|Ilium|Ischium|Pubis/i.test(n)) return 0;
  if (/_T\d|rib|sternum|manubrium|xiphoid|costal/i.test(n)) return 2;
  return y > 148 ? 3 : y > 115 ? 2 : y > 105 ? 1 : 0;
}
const punkte = ELTERN.map(() => []);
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
const mittel = q => [0,1,2].map(i => +(q.reduce((s,v) => s + v[i], 0) / q.length).toFixed(2));
// Mitte des Wirbelkörpers: der vordere Teil des Wirbels
const koerper = p => { const z = p.reduce((m,v) => Math.max(m, v[2]), -1e9), m = mittel(p.filter(v => v[2] > z - 1 && Math.abs(v[0]) < 2.5)); return [0, m[1], +(z - 1.6).toFixed(2)]; };
const wirbel = n => koerper(alle.skelett.filter(t => new RegExp('^Vertebra\\W*' + n + '$').test(t.name.replace(/_/g, ' ').trim())).flatMap(t => Array.from({ length:t.P.length / 3 }, (_, i) => [...t.P.slice(3*i, 3*i+3)])));
const halb = (a, b) => a.map((x, i) => +((x + b[i]) / 2).toFixed(2));
const KREUZ = [0, 96.5, -1.5], lende = LENDE.map(s => koerper(punkte[s])), hals = HALS.map(s => koerper(punkte[s].filter(v => v[2] < .35))) /* ohne Kehlkopf und Zungenbein */, T12 = wirbel('T12'), T1 = wirbel('T1');
const gelenke = []; gelenke[3] = [0, 155, -1.8]; gelenke[2] = halb(lende[4], T12);
LENDE.forEach((s, i) => { gelenke[s] = halb(i ? lende[i-1] : KREUZ, lende[i]); });
HALS.forEach((s, i) => { gelenke[s] = halb(i ? hals[i-1] : T1, hals[i]); });
for (const s of [0,3]) gelenke[4+s] = ende(4+s,true,4), gelenke[5+s] = ende(4+s,false), gelenke[6+s] = ende(5+s,false);
for (const s of [0,3]) gelenke[10+s] = ende(10+s,true,5), gelenke[11+s] = ende(10+s,false,3), gelenke[12+s] = ende(11+s,false);
gelenke[0] = [0, gelenke[10][1], gelenke[10][2]];
for (const s of [0,1]) {
  const sb = punkte[29+s].slice().sort((a,b) => Math.abs(a[0]) - Math.abs(b[0])), zehen = punkte[16+s], hinten = zehen.map(v => v[2] - Math.abs(v[0]) * -.45).sort((a,b) => a - b)[Math.floor(zehen.length * .02)];
  gelenke[29+s] = mittel(sb.slice(0, Math.ceil(sb.length * .06))); gelenke[31+s] = mittel(sb.slice(-Math.ceil(sb.length * .06)));
  const g = mittel(zehen.filter(v => v[2] + Math.abs(v[0]) * .45 < hinten + 1.2)); gelenke[16+s] = g;
}
if (NUR.id === 'skelett') console.log(gelenke.map((g, i) => i + ': ' + g.join(' ')).join('\n'));

const nah = (s, x, y, z) => Math.sqrt(naechster(baeume[s], x, y, z, Infinity));
const klemme = v => Math.max(0, Math.min(1, v));
const HOEHEN = [KREUZ[1] - 1, ...lende.map(m => m[1]), T12[1]], HOEHEN2 = [T1[1], ...hals.map(m => m[1]), 156];
const stufe = (h, y) => { if (y <= h[0]) return 0; for (let i = 1; i < h.length; i++) if (y < h[i]) return i - 1 + (y - h[i-1]) / (h[i] - h[i-1]); return h.length - 1; };
// Wo auf der Wirbelsäule hängt der Punkt? Nahe an Rippen, Becken oder Schädel folgt er diesen, sonst verteilt sich die Biegung gleichmäßig.
function rumpf(x, y, z) {
  const oben = y > 125, d0 = nah(oben ? 2 : 0, x, y, z), d1 = nah(oben ? 3 : 2, x, y, z), dw = Math.min(...(oben ? HALS : LENDE).map(s => nah(s, x, y, z)));
  const m = Math.min(d0, d1) + .01, k = m**3 / (m**3 + dw**3), n = oben ? 8 : 6;
  let u = (1 - k) * n * d0**3 / (d0**3 + d1**3 + 1e-9) + k * stufe(oben ? HOEHEN2 : HOEHEN, y);
  if (oben) u += (n - u) * klemme((y - 154.5) / 3) * (1 - k * klemme((157 - y) / 2));
  u = Math.max(0, Math.min(14, u + (oben ? 6 : 0)));
  const i = Math.min(13, Math.floor(u));
  return { d:Math.min(m, dw) + .3, w:[[KETTE[i], i + 1 - u], [KETTE[i+1], u - i]] };
}
// Liste [Gelenk, Gewicht] -> die drei stärksten: [a, b, c, Gewicht a, Gewicht b] (c bekommt den Rest)
function packe(liste) {
  const l = liste.filter(e => e[1] > 0).sort((a, b) => b[1] - a[1]).slice(0, 3), s = l.reduce((x, e) => x + e[1], 0);
  while (l.length < 3) l.push([l[0][0], 0]);
  const wa = Math.round(l[0][1] / s * 255), wb = Math.min(255 - wa, Math.round(l[1][1] / s * 255));
  return [l[0][0], l[1][0], l[2][0], wa, wb];
}
const mische = (r, w) => r.w.map(([g, x]) => [g, x * w]);
function amBein(x, y, z) {
  const r = rumpf(x, y, z); if (y > 108 || Math.abs(x) > 22) return packe(r.w);
  const d = {}; let a = -1;
  for (const s of [10,11,12,13,14,15,16,17]) { d[s] = nah(s, x, y, z) + .3; if (a < 0 || d[s] < d[a]) a = s; }
  if (r.d < d[a]) { const b = d[10] < d[13] ? 10 : 13; return packe([...mische(r, r.d**-4), [b, d[b]**-4]]); }
  let b = null;
  for (const s of Object.keys(d).map(Number)) if ((ELTERN[s] === a || ELTERN[a] === s) && (b === null || d[s] < d[b])) b = s;
  return a === 10 || a === 13 ? (r.d < d[b] ? packe([[a, d[a]**-4], ...mische(r, r.d**-4)]) : packe([[a, d[a]**-4], [b, d[b]**-4]])) : packe([[a, d[a]**-4], [b, d[b]**-4]]);
}
function amArm(x, y, z) {
  const s = Math.sign(x) === xLinks ? 0 : 1, l = [31+s, 29+s, 4+3*s, 5+3*s, 6+3*s].map(g => [g, (nah(g, x, y, z) + .3)**-4]);
  const k = klemme((Math.abs(gelenke[4+3*s][0]) - Math.abs(x)) / 4) * klemme((y - 118) / 5);
  if (k > 0) { const r = rumpf(x, y, z); l.push(...mische(r, k * r.d**-4)); }
  return packe(l);
}
const REST = ELTERN.map((_, s) => s).filter(s => s < 4 || s > 9);
const naherArm = (x, y, z) => { // liegt der Punkt näher am Arm als am Rest?
  if (Math.abs(x) < 10 || Math.abs(x) < 19 && y < 108) return false;
  let arm = Infinity; for (const s of x * xLinks > 0 ? [4,5,6] : [7,8,9]) arm = naechster(baeume[s], x, y, z, arm);
  return !REST.some(s => naechster(baeume[s], x, y, z, arm) < arm);
};

// Rumpfteile (z. B. der breite Rückenmuskel) liegen dicht am hängenden Arm, gehören aber nicht zu ihm:
// Sie folgen nur dem Oberarm, und nur nahe an Knochen und Schultergelenk.
const istArmteil = t => {
  let arm = 0; const n = t.P.length / 3;
  for (let k = 0; k < n; k++) if (naherArm(t.P[3*k], t.P[3*k+1], t.P[3*k+2])) arm++;
  return arm / n > .7 || Math.abs(mitte(t)[0]) > 19 && mitte(t)[1] > 70;
};
function amRumpf(x, y, z) {
  const r = rumpf(x, y, z), s = Math.sign(x) === xLinks ? 0 : 1, ober = 4 + 3*s, g = gelenke[ober];
  const l = [...mische(r, r.d**-4), ...[29+s, 31+s].map(k => [k, (nah(k, x, y, z) + .3)**-4])], sum = l.reduce((a, e) => a + e[1], 0);
  const w = klemme((8 - nah(ober, x, y, z)) / 5) * klemme((17 - Math.hypot(x - g[0], y - g[1], z - g[2])) / 7);
  return packe([...l.map(([k, v]) => [k, v / sum * (1 - w)]), [ober, w]]);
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
  // „Tibial“ ist die linke Tibia, nicht das lateinische „tibialis“; ebenso Fibular und Ulnar
  if (m && (!namen.has(norm(roh)) || /^(Tibia|Fibula|Ulna)$/.test(m[1]))) kern = m[1], seite = m[2];
  kern = kern.replace(/_/g, ' ').replace(/[()*]/g, '').trim();
  const e = namen.get(norm(kern));
  return { en:e?.en.replace(/[()]/g,'') || kern, la:e?.la.replace(/[()]/g,'') || '', s:seite };
}

fs.mkdirSync('modelle', { recursive:true });
{
  const sys = NUR;
  // Ohne Zeigelinien für Beschriftungen und ohne den Muster-Lymphknoten im Nullpunkt zwischen den Füßen.
  // Erst hier, damit sich die Gelenkpunkte dadurch nicht verschieben.
  const teile = alle[sys.id].filter(t => !/[a-z)]j$|^Lateral.malleolusi$|^Lymph.node$/.test(t.name));
  if (sys.id === 'lymphe') teile.push(...lymphbahnen(xLinks, F.lymphe));
  const nv = teile.reduce((s,t) => s + t.P.length/3, 0), ni = teile.reduce((s,t) => s + t.I.length, 0);
  // Aufbau: Positionen int16[3n] | Gelenke uint8[5n] (a, b, c, Gewicht a, Gewicht b) | Farbe uint8[n] | Indizes als Differenzen int32
  const pos = new Int16Array(nv*3), skin = new Uint8Array(nv*5), col = new Uint8Array(nv), idx = new Int32Array(ni);
  const info = []; let v = 0, i = 0, vorher = 0;
  for (const t of teile) {
    const n = t.P.length/3, armteil = sys.id !== 'skelett' && istArmteil(t);
    const nurRumpf = sys.id === 'organe' || /brain|cereb|gyr|sulc|ventric.*brain/i.test(t.name);
    for (let k = 0; k < n; k++) {
      pos.set([0,1,2].map(j => Math.round(t.P[3*k+j] * 150)), 3*(v+k));
      const [x, y, z] = (t.M ?? t.P).subarray(3*k, 3*k+3);
      const g = sys.id === 'skelett' ? [t.seg, t.seg, t.seg, 255, 0] : nurRumpf ? packe(rumpf(x, y, z).w)
        : armteil ? amArm(x, y, z) : y > 100 && y < 152 ? amRumpf(x, y, z) : amBein(x, y, z);
      skin.set(g, 5*(v+k));
      col[v+k] = t.C[k];
    }
    for (const j of t.I) { idx[i++] = j + v - vorher; vorher = j + v; }
    info.push({ ...t.titel ?? benenne(t.name), v:n, i:t.I.length });
    v += n;
  }
  const kurz = info.map(t => [t.en, t.la, t.s]);
  if (process.send) process.send(kurz);
  else fs.writeFileSync('modelle/namen.json', JSON.stringify({ ...JSON.parse(fs.readFileSync('modelle/namen.json')), [sys.id]:kurz })); // nur diese Ebene: node build/modelle.mjs <Quelle> lymphe
  const kopf = Buffer.from(JSON.stringify({ nv, ni, teile:info }));
  const laenge = Buffer.alloc(4); laenge.writeUInt32LE(kopf.length);
  const roh = Buffer.concat([laenge, kopf, Buffer.from(pos.buffer), Buffer.from(skin.buffer), Buffer.from(col.buffer), Buffer.from(idx.buffer)]);
  const gz = zlib.gzipSync(roh, { level:9 });
  fs.writeFileSync(`modelle/${sys.id}.bin`, gz);
  console.log(sys.id, teile.length, 'Teile', ni/3, 'Dreiecke', (gz.length/1e6).toFixed(2), 'MB, Latein:', info.filter(t => t.la).length);
}
if (NUR.id === 'skelett') fs.writeFileSync('modelle/gelenke.json', JSON.stringify({ gelenke, eltern:ELTERN, gruppe:GRUPPE, farben:FARBEN, xLinks }));

