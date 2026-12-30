// Krankheitstypische Gangbilder, nachgestellt: Sie entstehen aus dem gemessenen normalen Gehen, indem einzelne Gelenke
// nach der Lehrbuch-Beschreibung verändert werden. Nur die Halbseitenlähmung ist an einem Patienten gemessen; die App sagt, was was ist.
// Betroffen ist bei einseitigen Bildern immer die rechte Seite.
import fs from 'fs';
import * as THREE from 'three';
import { LENDE, HALS, ARME, schultern } from '../src/gelenke.js';

const SCHLAG = JSON.parse(fs.readFileSync(new URL('./schlaganfall.json', import.meta.url)));
const GRAD = Math.PI / 180, V = (...a) => new THREE.Vector3(...a);
const rest = x => x - Math.floor(x);
// weicher Buckel von 0 auf 1 und zurück zwischen den Stellen a und e eines Schritts (0..1)
const buckel = (f, a, e) => { const u = rest(f - a) / (e - a); return u < 1 ? Math.sin(Math.PI * u) ** 2 : 0; };
// Fenster mit weichen Rändern
const fenster = (f, a, e, r = .08) => { const u = rest(f - a + r), l = e - a; const s = t => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
  return s(u / (2 * r)) * s((l + 2 * r - u) / (2 * r)); };

export function gangbild(art, gehen, G, weltlage, SOHLE) {
  const L = G.xLinks > 0 ? 1 : -1, n = gehen.length;
  // Schritt beginnt, wenn der linke Fuß aufsetzt (am weitesten vorn)
  const vorn = gehen.map(b => { const { p } = weltlage(b); return p[12].z - p[0].z; });
  const start = vorn.indexOf(Math.max(...vorn));
  const bei = f => { // Bild an der Stelle f eines Schritts
    const x = rest(f) * n + start, i = Math.floor(x) % n, j = (i + 1) % n, t = x - Math.floor(x);
    return { q:gehen[i].q.map((q, k) => q.clone().slerp(gehen[j].q[k], t)), p:gehen[i].p.clone().lerp(gehen[j].p, t) };
  };
  const mittel = gehen[0].q.map((_, k) => { // mittlere Haltung, zum Verkleinern der Ausschläge
    const s = [0,0,0,0]; for (const b of gehen) { const q = b.q[k], v = q.w < 0 ? -1 : 1; [q.x,q.y,q.z,q.w].forEach((c, i) => s[i] += c * v); }
    return new THREE.Quaternion(...s).normalize(); });

  // Werkzeuge für ein Bild; Winkel in Grad. s: 1 = links, -1 = rechts
  const werkzeug = b => {
    const e = k => new THREE.Euler().setFromQuaternion(b.q[k], 'ZXY');
    const aendere = (k, f) => { const a = e(k), w = { x:a.x / GRAD, y:a.y / GRAD, z:a.z / GRAD }; f(w); b.q[k].setFromEuler(a.set(w.x * GRAD, w.y * GRAD, w.z * GRAD, 'ZXY')); };
    const vor = (k, x = 0, y = 0, z = 0) => b.q[k].premultiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(x * GRAD, y * GRAD, z * GRAD, 'ZXY')));
    const bein = s => s > 0 ? 10 : 13, arm = s => s > 0 ? 4 : 7;
    return {
      daempfe:(k, m) => b.q[k].copy(mittel[k].clone().slerp(b.q[k], m)),
      // Beugung der Hüfte, des Knies, Heben des Fußes: f bekommt den gemessenen Wert und gibt den neuen zurück
      huefte:(s, f) => aendere(bein(s), w => w.x = -f(-w.x)),
      knie:(s, f) => aendere(bein(s) + 1, w => w.x = f(w.x)),
      fuss:(s, f) => aendere(bein(s) + 2, w => w.x = -f(-w.x)),
      spreize:(s, g) => aendere(bein(s), w => w.z += g * s * L),
      einwaerts:(s, g) => aendere(bein(s), w => w.y -= g * s * L),
      rumpf:(beuge, seite = 0, dreh = 0) => { for (const k of [...LENDE, 2]) vor(k, beuge / 6, dreh / 6, seite * L / 6); }, // seite > 0: nach rechts
      kopf:g => { for (const k of HALS) vor(k, g / 7); },
      beckenKippt:g => { vor(0, 0, 0, -g * L); vor(LENDE[0], 0, 0, g * L); vor(13, 0, 0, g * L); }, // g > 0: linke Seite sinkt
      // Arme erst auf den Brustkorb beziehen, ändern, dann den Schultergürtel neu rechnen
      arme:f => {
        for (const [, k, c, sb] of ARME) b.q[k].premultiply(b.q[c].clone().multiply(b.q[sb]));
        f({ daempfe:(s, m) => { for (const k of [arm(s), arm(s) + 1, arm(s) + 2]) { const t = k === arm(s) ? mittel[k].clone() : mittel[k]; b.q[k].copy(t.clone().slerp(b.q[k], m)); } },
          seit:(s, g) => aendere(arm(s), w => w.z += g * s * L), nachVorn:(s, g) => aendere(arm(s), w => w.x -= g),
          ellbogen:(s, g) => aendere(arm(s) + 1, w => w.x = -g), hand:(s, g) => aendere(arm(s) + 2, w => w.x = -g) });
        schultern(THREE, b.q, L);
      },
    };
  };

  const MUSTER = {
    parkinson:{ dauer:1.0, je(w, f) {
      for (const s of [1, -1]) { w.huefte(s, x => x * .4 + 18); w.knie(s, x => x * .45 + 18); w.fuss(s, x => x * .35 + 4); }
      w.arme(a => { for (const s of [1, -1]) { a.daempfe(s, .15); a.nachVorn(s, 8); a.ellbogen(s, 55); } });
      w.rumpf(25); w.kopf(14);
    } },
    // Gemessen: Beugewinkel eines Menschen nach Schlaganfall (build/schlaganfall.json). Drehungen, Hände und Kopf vom normalen Gehen.
    halbseite:{ dauer:SCHLAG.dauer, je(w, f) {
      const wert = (seite, gelenk, achse) => { // Kurve über einen Schritt, der mit dem Aufsetzen dieses Fußes beginnt
        const k = SCHLAG[seite][gelenk][achse], x = rest(f - (seite === 'R' ? SCHLAG.versatz : 0)) * (k.length - 1), i = Math.floor(x);
        return k[i] + (k[Math.min(i + 1, k.length - 1)] - k[i]) * (x - i);
      };
      w.arme(a => { for (const [s, seite] of [[1, 'L'], [-1, 'R']]) {
        a.daempfe(s, 0); a.nachVorn(s, wert(seite, 'Shoulder', 0)); a.ellbogen(s, wert(seite, 'Elbow', 0));
      } });
      for (const [s, seite] of [[1, 'L'], [-1, 'R']]) {
        // Abzüge: Beckenneigung bzw. Versatz der Marker am Sprunggelenk, die unser Körper in der Grundstellung nicht hat
        w.huefte(s, () => wert(seite, 'Hip', 0) - wert(seite, 'Pelvis', 0));
        w.knie(s, () => Math.max(0, wert(seite, 'Knee', 0)));
        w.fuss(s, () => wert(seite, 'Ankle', 0) - 8);
      }
      w.rumpf((wert('L', 'Thorax', 0) + wert('R', 'Thorax', 0)) / 2);
    } },
    stepper:{ dauer:1.3, je(w, f) {
      const r = rest(f + .5), schwung = buckel(r, .55, 1.05), haengt = fenster(r, .6, 1.02, .1);
      w.fuss(-1, x => x * (1 - haengt) - 30 * haengt);
      w.huefte(-1, x => x + 28 * schwung); w.knie(-1, x => x + 38 * schwung);
    } },
    trendelenburg:{ dauer:1.3, je(w, f) {
      w.beckenKippt(14 * fenster(rest(f + .5), .08, .5)); // beim Stehen rechts sinkt das Becken links
    } },
    watschel:{ dauer:1.4, je(w, f) {
      const r = fenster(rest(f + .5), .08, .52, .12), l = fenster(f, .08, .52, .12);
      w.rumpf(-8, 16 * (r - l));
      for (const s of [1, -1]) { w.spreize(s, 5); w.huefte(s, x => x * .75); }
      w.arme(a => { for (const s of [1, -1]) a.seit(s, 12); });
    } },
    schon:{ dauer:1.4, zeit:t => { // das schmerzende rechte Bein trägt nur kurz
        const r = rest(t + .5), neu = r < .4 ? r / .4 * .6 : .6 + (r - .4) / .6 * .4; return rest(neu - .5); },
      je(w, f) {
        const stand = fenster(rest(f + .5), .05, .55);
        w.knie(-1, x => x * .7 + 8); w.huefte(-1, x => x * .7 + 4);
        w.rumpf(8 * stand, 9 * stand); w.kopf(6 * stand);
        w.arme(a => a.seit(1, 14 * stand));
    } },
    schere:{ dauer:1.5, je(w, f) {
      for (const s of [1, -1]) {
        w.huefte(s, x => x * .65 + 24); w.knie(s, x => x * .45 + 38); w.fuss(s, x => x * .3 - 10);
        w.spreize(s, -8); w.einwaerts(s, 22);
      }
      w.rumpf(12, 9 * (fenster(rest(f + .5), .08, .52, .12) - fenster(f, .08, .52, .12)));
      w.arme(a => { for (const s of [1, -1]) { a.daempfe(s, .5); a.seit(s, 10); a.ellbogen(s, 45); } });
    } },
    // drei ungleiche Schritte hintereinander: unregelmäßig, breitbeinig, der Rumpf schwankt
    ataxie:{ dauer:4.8, schritte:3, zeit:t => rest(3 * t + .16 * Math.sin(2 * Math.PI * t) + .07 * Math.sin(6 * Math.PI * t)),
      je(w, f, t) {
        const a = 2 * Math.PI * t, mal = 1 + .3 * Math.sin(a + 1) + .15 * Math.sin(4 * a);
        for (const s of [1, -1]) { w.spreize(s, 9 + 4 * Math.sin(2 * a + s)); w.huefte(s, x => x * mal); w.knie(s, x => x * (2 - mal) + 6); }
        w.rumpf(9 + 5 * Math.sin(3 * a), 9 * Math.sin(2 * a) + 4 * Math.sin(5 * a + 2), 6 * Math.sin(4 * a));
        w.arme(x => { for (const s of [1, -1]) { x.seit(s, 26 + 10 * Math.sin(3 * a + 2 * s)); x.nachVorn(s, 8 * Math.sin(5 * a + s)); } });
    } },
    // unwillkürliche, ungleiche Bewegungen an Armen, Rumpf, Kopf und Beinen; jeder der drei Schritte anders
    chorea:{ dauer:4.8, schritte:3, zeit:t => rest(3 * t + .12 * Math.sin(2 * Math.PI * t + 2) + .05 * Math.sin(8 * Math.PI * t)),
      je(w, f, t) {
        const a = 2 * Math.PI * t, zuck = (ab, breit) => Math.exp(-(((rest(t - ab + .5) - .5) / breit) ** 2)); // kurzer Ruck um die Stelle ab
        for (const s of [1, -1]) { w.spreize(s, 4 + 7 * zuck(s > 0 ? .23 : .71, .05)); w.knie(s, x => x + 22 * zuck(s > 0 ? .55 : .08, .04)); }
        w.rumpf(4 + 14 * zuck(.4, .06) - 10 * zuck(.86, .05), 10 * Math.sin(2 * a) * Math.sin(a + 1), 14 * Math.sin(3 * a + 1));
        w.kopf(16 * zuck(.15, .05) - 14 * zuck(.63, .04) + 6 * Math.sin(5 * a));
        w.arme(x => { for (const s of [1, -1]) {
          x.seit(s, 8 + 40 * zuck(s > 0 ? .32 : .77, .06)); x.nachVorn(s, 12 * Math.sin(3 * a + 2 * s) + 45 * zuck(s > 0 ? .68 : .2, .05));
          x.ellbogen(s, 30 + 50 * zuck(s > 0 ? .08 : .52, .06)); x.hand(s, 30 * Math.sin(7 * a + s));
        } });
    } },
    // kurze, flache, breite Schritte: Die Füße lösen sich kaum vom Boden
    magnet:{ dauer:1.3, je(w, f) {
      for (const s of [1, -1]) {
        w.huefte(s, x => x * .38 + 8); w.knie(s, x => x * .3 + 10); w.fuss(s, x => x * .2); w.spreize(s, 8); w.einwaerts(s, -10);
      }
      w.rumpf(8); w.kopf(6);
      w.arme(a => { for (const s of [1, -1]) { a.daempfe(s, .5); a.seit(s, 8); } });
    } },
    // hoch gehobene, auf den Boden geschlagene Füße, breit, der Blick sucht den Boden
    stampf:{ dauer:1.25, je(w, f) {
      for (const [s, r] of [[1, f], [-1, rest(f + .5)]]) {
        const schwung = buckel(r, .6, 1), schlag = fenster(r, .8, .93, .05);
        w.huefte(s, x => x + 24 * schwung); w.knie(s, x => x + 26 * schwung);
        w.fuss(s, x => x + 10 * schlag); w.spreize(s, 7);
      }
      w.rumpf(12); w.kopf(30);
      w.arme(a => { for (const s of [1, -1]) a.seit(s, 16); });
    } },
    // Duchenne-Hinken: Der Oberkörper legt sich beim Stehen rechts über das kranke Bein
    duchenne:{ dauer:1.3, je(w, f) {
      const stand = fenster(rest(f + .5), .05, .52, .12);
      w.rumpf(0, 20 * stand); w.kopf(0); w.beckenKippt(-3 * stand);
      w.arme(a => a.seit(-1, 10 * stand));
    } },
    // Kniestrecker rechts schwach: Das Standbein bleibt durchgedrückt, der Oberkörper geht nach vorn
    quadrizeps:{ dauer:1.35, je(w, f) {
      const stand = fenster(rest(f + .5), .02, .5, .1);
      w.knie(-1, x => x * (1 - stand) - 5 * stand);
      w.rumpf(16 * stand); w.kopf(-4 * stand);
    } },
  };

  const m = MUSTER[art]; if (!m) throw new Error('unbekanntes Gangbild ' + art);
  const laenge = Math.round(m.dauer * 25);
  const bilder = [...Array(laenge).keys()].map(i => {
    const t = i / laenge, f = m.zeit ? m.zeit(t) : t, b = bei(f);
    m.je(werkzeug(b), f, t);
    return b;
  });
  // Die veränderten Beine sind kürzer oder länger: Becken so heben, dass der tiefere Fuß immer am Boden steht
  const tief = bilder.map(b => { const { w, p } = weltlage(b); return Math.min(...SOHLE.slice(0, 4).map(([k, v]) => v.clone().applyQuaternion(w[k]).add(p[k]).y)); });
  bilder.forEach((b, i) => { let s = 0; for (let d = -1; d <= 1; d++) s += tief[(i + d + laenge) % laenge] / 3; b.p.y -= s; });
  return bilder;
}
