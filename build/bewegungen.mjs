// Rechnet aufgezeichnete Bewegungen (BVH, CMU Motion Capture Database) auf unsere Gelenke (src/gelenke.js) um.
//   node build/bewegungen.mjs <Ordner mit den BVH-Dateien>   ->  modelle/bewegungen.bin
// Aufbau der Datei: Länge des Kopfs (uint32), Kopf (JSON), dann je Bild und Gelenk eine Drehung (3 × int16) und Hüfte (3 × int16, 1/100 cm).
import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import { pathToFileURL } from 'url';
import * as THREE from 'three';
import { LENDE, HALS, schultern } from '../src/gelenke.js';
import { gangbild } from './gangbilder.mjs';
import { BVHLoader } from 'three/examples/jsm/loaders/BVHLoader.js';

const G = JSON.parse(fs.readFileSync('modelle/gelenke.json', 'utf8'));
export const RATE = 25;
const V = (...a) => new THREE.Vector3(...a), Q = () => new THREE.Quaternion();
const ort = G.gelenke.map(g => V(...g));
// unser Gelenk -> Gelenk der Aufzeichnung; bei Armen und Beinen dazu, wohin der Knochen zeigt
// Lende und Hals werden aus den Messpunkten der Wirbelsäule verteilt, der Schultergürtel folgt einer Regel (dafür gibt es keine Messwerte).
const VON = ['Hips',,'Spine1','Head','LeftArm','LeftForeArm','LeftHand','RightArm','RightForeArm','RightHand',
  'LeftUpLeg','LeftLeg','LeftFoot','RightUpLeg','RightLeg','RightFoot'];
const RUECKEN = ['Hips','LowerBack','Spine','Spine1'], NACKEN = ['Spine1','Neck','Neck1','Head'];
const NACH = { 4:[5,'LeftForeArm'], 5:[6,'LeftHand'], 7:[8,'RightForeArm'], 8:[9,'RightHand'], 10:[11,'LeftLeg'], 11:[12,'LeftFoot'], 13:[14,'RightLeg'], 14:[15,'RightFoot'] };

const zwischen = (a, b, t) => ({ q:a.q.map((q, i) => q.clone().slerp(b.q[i], t)), p:a.p.clone().lerp(b.p, t) });
export function weltlage(bild) { // Vorwärtsrechnung: Lage aller Gelenke im Raum
  const w = [], p = [];
  const rechne = i => {
    if (w[i]) return; const e = G.eltern[i];
    if (e < 0) { w[i] = bild.q[i].clone(); p[i] = bild.p.clone(); return; }
    rechne(e); w[i] = w[e].clone().multiply(bild.q[i]); p[i] = ort[i].clone().sub(ort[e]).applyQuaternion(w[e]).add(p[e]);
  };
  G.eltern.forEach((_, i) => rechne(i));
  return { w, p };
}
// Punkte, die den Boden berühren können (Ferse, Ballen, Hände)
const SOHLE = [[12,V(0,-6.5,-5)],[12,V(1,-6.5,12)],[15,V(0,-6.5,-5)],[15,V(-1,-6.5,12)],[6,V(3,-17,2)],[9,V(-3,-17,2)],[6,V(1,-6,0)],[9,V(-1,-6,0)]];
export const tiefster = b => { const { w, p } = weltlage(b); return Math.min(...SOHLE.map(([i, v]) => v.clone().applyQuaternion(w[i]).add(p[i]).y)); };

// Biegung zwischen Anfang und Ende auf die Wirbel verteilen: halb gleichmäßig, halb nach den Messpunkten dazwischen (die einzeln stark zittern)
function verteile(w, wirbel, messung) {
  wirbel.forEach((k, i) => {
    const u = (i + 1) / (wirbel.length + 1), f = u * 3, a = Math.min(2, Math.floor(f));
    w[k] = messung[0].clone().slerp(messung[3], u).slerp(messung[a].clone().slerp(messung[a+1], f - a), .5);
  });
}
// Zehen: Die gemessenen Werte springen und wären oft unmöglich. Deshalb nach Regel: Hebt die Ferse ab, bleiben die Zehen flach am Boden.
function zehen(b, boden) {
  const winkel = b.map(x => { const { w, p } = weltlage(x); return [12, 15].map(f => {
    const ballen = V(0, -6.5, 12).applyQuaternion(w[f]).add(p[f]).y - boden, vor = V(0, 0, 1).applyQuaternion(w[f]);
    const kipp = Math.asin(Math.max(-1, Math.min(1, -vor.y))) * 180 / Math.PI, sohle = V(0, -1, 0).applyQuaternion(w[f]).y < 0 ? 1 : 0;
    const stufe = (v, a, e) => { const t = Math.max(0, Math.min(1, (v - a) / (e - a))); return t * t * (3 - 2 * t); };
    return Math.max(0, Math.min(60, kipp)) * stufe(ballen, 8, 2) * sohle * stufe(kipp, 88, 72);
  }); });
  const n = b.length;
  b.forEach((x, i) => [16, 17].forEach((k, s) => { let m = 0; for (let d = -2; d <= 2; d++) m += winkel[(i + d + n) % n][s] / 5; x.q[k].setFromAxisAngle(V(1, 0, 0), -m * Math.PI / 180); }));
}
export function lies(datei, von = 0, bis = 1e9) {
  const { skeleton, clip } = new BVHLoader().parse(fs.readFileSync(datei, 'utf8'));
  const wurzel = skeleton.bones[0], k = n => skeleton.bones.find(b => b.name === n);
  const mixer = new THREE.AnimationMixer(wurzel); mixer.clipAction(clip).play();
  const stelle = t => { mixer.setTime(t); wurzel.updateMatrixWorld(true); };
  const welt = n => k(n).getWorldQuaternion(Q()), punkt = n => k(n).getWorldPosition(V());
  stelle(0); // Bild 0 ist immer die T-Haltung
  const mass = (ort[10].y - ort[12].y) / (punkt('LeftUpLeg').y - punkt('LeftFoot').y);
  const alle = Object.fromEntries([...VON.filter(Boolean), ...RUECKEN, ...NACKEN].map(n => [n, welt(n).invert()])), ruhe = VON.map(n => alle[n]);
  const anlegen = VON.map((n, i) => { // unsere Grundstellung -> T-Haltung
    const q = Q(); if (!NACH[i]) return q;
    return q.setFromUnitVectors(ort[NACH[i][0]].clone().sub(ort[i]).normalize(), punkt(NACH[i][1]).sub(punkt(n)).normalize());
  });
  // Unser Modell hat die Handflächen vorn, die T-Haltung unten: Unterarm halb, Hand ganz eindrehen.
  for (const [u, h, s] of [[5,6,1],[8,9,-1]]) {
    const achse = V(s, 0, 0), dreh = g => Q().setFromAxisAngle(achse, THREE.MathUtils.degToRad(g) * s);
    anlegen[h] = dreh(90).multiply(anlegen[u]); anlegen[u] = dreh(45).multiply(anlegen[u]);
  }
  const bilder = [], ende = Math.min(bis, clip.duration - .01);
  for (let t = Math.max(von, .02); t < ende; t += 1 / RATE) {
    stelle(t);
    const w = VON.map((n, i) => welt(n).multiply(ruhe[i]).multiply(anlegen[i]));
    verteile(w, LENDE, RUECKEN.map(n => welt(n).multiply(alle[n]))); verteile(w, HALS, NACKEN.map(n => welt(n).multiply(alle[n])));
    for (const i of [29,30,31,32]) w[i] = w[2].clone();
    w[16] = w[12].clone(); w[17] = w[15].clone();
    const q = w.map((q, i) => G.eltern[i] < 0 ? q : w[G.eltern[i]].clone().invert().multiply(q));
    schultern(THREE, q, G.xLinks);
    bilder.push({ q, p:punkt('Hips').multiplyScalar(mass) });
  }
  return bilder;
}

const drehe = (b, q) => { b.q[0].premultiply(q); b.p.applyQuaternion(q); };
const gier = q => { const v = V(0,0,1).applyQuaternion(q); return Math.atan2(v.x, v.z); };
const abstand = (a, b) => a.q.reduce((s, q, i) => s + (i ? q.angleTo(b.q[i]) : 2 * q.angleTo(b.q[i])), 0);

export function baue(m, ordner) {
  let b = lies(path.join(ordner, m.datei + '.bvh'), m.von, m.bis);
  // Blickrichtung am Anfang (bei Gangarten: im Mittel) nach vorn drehen
  const n = m.lauf ? b.length : 5; let sx = 0, sy = 0;
  for (const x of b.slice(0, n)) { const g = gier(x.q[0]); sx += Math.cos(g); sy += Math.sin(g); }
  const q = Q().setFromAxisAngle(V(0,1,0), -Math.atan2(sy, sx)); b.forEach(x => drehe(x, q));
  let ende;
  if (m.schleife) { // wiederholte Bewegung: den Ausschnitt suchen, dessen Ende am besten in den Anfang übergeht
    const [min, max] = m.schleife.map(s => Math.round(s * RATE)); let best = [1e9];
    for (let i = 0; i + min < b.length - 1; i++) for (let j = i + min; j <= Math.min(i + max, b.length - 2); j++) {
      const d = abstand(b[i], b[j]) + abstand(b[i+1], b[j+1]); if (d < best[0]) best = [d, i, j];
    }
    m.guete = best[0] / 2; const [, i, j] = best; ende = b[j].p.clone(); const rest = b.slice(Math.max(0, i - 6), i); b = b.slice(i, j);
    // Rest-Unterschied über die letzten Bilder verteilen
    rest.forEach((r, x) => { const y = b.length - rest.length + x, t = (x + 1) / (rest.length + 1), w = zwischen(b[y], r, t); w.p.x = b[y].p.x; w.p.z = b[y].p.z; if (m.steigen) w.p.y = b[y].p.y; b[y] = w; });
  }
  // Auf der Stelle halten: den Weg abziehen, nur das Schwanken behalten
  const f = m.lauf ? 0 : Math.round(.5 * RATE), a0 = b[0].p.clone(), a1 = ende ?? b.at(-1).p.clone();
  const weg = b.map((_, i) => { if (m.lauf) return a0.clone().lerp(a1, i / b.length);
    const s = V(); let z = 0; for (let j = Math.max(0, i - f); j <= Math.min(b.length - 1, i + f); j++) { s.add(b[j].p); z++; } return s.divideScalar(z); });
  b.forEach((x, i) => { x.p.x -= weg[i].x; x.p.z -= weg[i].z; if (m.steigen) x.p.y -= weg[i].y - a0.y; });
  if (m.muster) b = gangbild(m.muster, b, G, weltlage, SOHLE); // nachgestelltes Gangbild aus diesem Gehen
  // Boden: die Sohle steht dort, wo sie in der Grundstellung steht
  const tief = b.map(tiefster).sort((x, y) => x - y)[Math.floor(b.length * .1)], boden = tiefster({ q:G.eltern.map(Q), p:ort[0].clone() });
  b.forEach(x => { x.p.y += boden - tief; });
  if (!m.schleife && !m.muster) { // einmalige Bewegung: weich zurück an den Anfang
    const e = b.at(-1), a = b[0], nr = Math.round((m.zurueck ?? .7) * RATE);
    for (let i = 1; i < nr; i++) { const t = i / nr; b.push(zwischen(e, a, t * t * (3 - 2 * t))); }
  }
  zehen(b, boden);
  return b;
}

export const LISTE = JSON.parse(fs.readFileSync('build/bewegungen.json', 'utf8'));
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const ordner = process.argv[2], kopf = { rate:RATE, liste:[] }, werte = [];
  for (const m of LISTE) {
    const b = baue(m, ordner); let min = V(1e9,1e9,1e9), max = V(-1e9,-1e9,-1e9);
    for (const x of b) {
      const { p, w } = weltlage(x);
      for (const y of p) { min.min(y); max.max(y); }
      for (const [i, v] of [...SOHLE, [3, V(0, 26, 0)]]) { const y = v.clone().applyQuaternion(w[i]).add(p[i]); min.min(y); max.max(y); }
      for (const q of x.q) { const s = q.w < 0 ? -32767 : 32767; werte.push(q.x*s, q.y*s, q.z*s); }
      werte.push(x.p.x*100, x.p.y*100, x.p.z*100);
    }
    kopf.liste.push({ id:m.id, name:m.name, ...(m.krankheit && { krankheit:m.krankheit }), blick:m.blick, bilder:b.length, min:min.toArray().map(Math.round), max:max.toArray().map(Math.round) });
    console.log(m.id.padEnd(14), (b.length / RATE).toFixed(1) + ' s', m.guete ? 'Übergang ' + m.guete.toFixed(2) : '', kopf.liste.at(-1).min.join(), kopf.liste.at(-1).max.join());
  }
  const k = Buffer.from(JSON.stringify(kopf)); const rand = Buffer.alloc((4 - k.length % 4) % 4, 32), l = Buffer.alloc(4); l.writeUInt32LE(k.length + rand.length);
  const aus = zlib.gzipSync(Buffer.concat([l, k, rand, Buffer.from(Int16Array.from(werte, Math.round).buffer)]), { level:9 });
  fs.writeFileSync('modelle/bewegungen.bin', aus); console.log(LISTE.length, 'Bewegungen,', Math.round(aus.length / 1024), 'KB');
}
