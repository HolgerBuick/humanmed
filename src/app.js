import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { DE } from './deutsch.js';
import { ORTE, boxVon, gehoert, ortFuer } from './orte.js';
import { LENDE, HALS, schultern } from './gelenke.js';
import { bauePuzzle } from './puzzle.js';
import { dicke, DICKE_GLSL, FARBE_GLSL } from './marke.js';
import { MeshoptSimplifier } from 'meshoptimizer';
import { baueBahnen } from './bahnen.js';

const $ = s => document.querySelector(s);
const EBENEN = [
  ['skelett','Skelett','#e8dcc0'], ['muskeln','Muskeln','#b5443c'], ['kreislauf','Kreislauf','#d0342c'], ['nerven','Nerven','#e9c23c'],
  ['organe','Organe','#8e3b4a'], ['lymphe','Lymphe','#5fae62'], ['baender','Bänder','#d8d0b8'], ['haut','Haut','#d8a687'], ['hirn','Hirnkerne','#b48ae0']];
const EINGEBETTET = window.HUMANMED_DATEN;

// ---------- Laden ----------
const FRISCH = { cache:'no-cache' }; // beim Server nachfragen, damit App und Modelle immer zusammenpassen
async function bytes(name) {
  if (EINGEBETTET) return new Blob([Uint8Array.from(atob(EINGEBETTET[name]), c => c.charCodeAt(0))]);
  const r = await fetch('modelle/' + name, FRISCH);
  if (!r.ok) throw Error(name + ': ' + r.status);
  return r.blob();
}
const json = async name => JSON.parse(await (await bytes(name)).text());
async function entpacke(name) {
  const blob = await bytes(name);
  return new Response(blob.stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}

// ---------- Szene ----------
const renderer = new THREE.WebGLRenderer({ canvas:$('#buehne'), antialias:true, alpha:true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
const szene = new THREE.Scene();
const kamera = new THREE.PerspectiveCamera(32, 1, .5, 3000);
const steuerung = new OrbitControls(kamera, renderer.domElement);
steuerung.enableDamping = true; steuerung.zoomToCursor = true; steuerung.minDistance = 3; steuerung.maxDistance = 900;
// Mausrad: eine Raste zählt wie in ChronoGlobe rund ein Viertel; Zwei-Finger-Zoom bleibt eins zu eins
renderer.domElement.addEventListener('wheel', () => steuerung.zoomSpeed = 5, { capture:true, passive:true });
renderer.domElement.addEventListener('pointerdown', () => steuerung.zoomSpeed = 1, { capture:true });
const drehen = hbDrehen.kamera(steuerung); // frei drehen, in allen Apps gleich
szene.add(new THREE.HemisphereLight('#ffffff', '#38404f', 1.7));
const licht = new THREE.DirectionalLight('#fff6ec', 1.6); licht.position.set(60, 90, 160);
kamera.add(licht); szene.add(kamera);

let schmutzig = true, lauf = null, ort = null; // lauf: die gespielte Bewegung, ort: die offene Einzelansicht
const neu = () => { schmutzig = true; };
let puzzle = null, bahnen = null;
steuerung.addEventListener('change', () => { dreht = performance.now() + 200; neu(); });
// Auf breiten Bildschirmen stehen offene Felder links neben dem Körper (gleiche Bedingung wie in seite.html).
const breit = matchMedia('(min-width:901px), (max-height:500px) and (min-width:600px)');
// Auf schmalen endet die Bühne über dem offenen Feld, damit man den ganzen Körper sieht.
// Klein eingebettet, etwa in der Konsole: Dort verdeckten die Knöpfe sonst den Körper. Größer gezogen kommen sie wieder.
const kleinDrin = () => document.documentElement.classList.contains('klein-drin');
const nurBild = () => document.documentElement.classList.contains('nur-bild'); // Vollbild: alle Knöpfe weg
const knotenPx = { value:0 }; // Lymphknoten: Mindestradius auf dem Bildschirm, je Längeneinheit Abstand zur Kamera
let ganz = null; // Ziel und Abstand, solange der ganze Körper eingepasst ist
function groesse() {
  document.documentElement.classList.toggle('klein-drin', window.parent !== window && innerHeight < 480);
  const feld = ['#puzzle', '#bewegen', '#ebenen', '#ort'].map($).find(f => !f.hidden);
  const h = !feld || breit.matches || kleinDrin() || nurBild() ? innerHeight : Math.max(220, feld.getBoundingClientRect().top - 4);
  renderer.domElement.style.height = h + 'px';
  renderer.setSize(innerWidth, h, false);
  knotenPx.value = 2.6 * 2 * Math.tan(THREE.MathUtils.degToRad(16)) / h;
  dicke.value = knotenPx.value;
  kamera.aspect = innerWidth / h; kamera.updateProjectionMatrix(); puzzle?.richte(); neu();
}
addEventListener('resize', () => neuEinpassen()); groesse();
// Größe übernehmen; wer nicht selbst herangeholt oder verschoben hat, sieht wieder den ganzen Körper
function neuEinpassen() {
  const r = kamera.position.clone().sub(steuerung.target), war = ganz && ganz.ziel.distanceTo(steuerung.target) < .5 && Math.abs(r.length() - ganz.d) < .5;
  groesse(); if (war) blick(r.toArray());
}

function blick(richtung = [0,0,1], ziel, abstand) {
  // so weit weg, dass der ganze Körper zwischen Kopfzeile und Fußzeile passt
  const H = renderer.domElement.clientHeight, oben = kleinDrin() || nurBild() ? 8 : 56, unten = nurBild() ? 8 : H < innerHeight ? 4 : kleinDrin() && !$('#karte').hidden ? 8 : H - ($('.leiste').getBoundingClientRect().top || H) + 6;
  const r = lauf?.rahmen ?? puzzle?.rahmen ?? ort?.rahmen ?? { hoch:175, breit:80, tief:0, mitte:[0, 86, 0] };
  const hoehe = Math.max(r.hoch * H / Math.max(160, H - oben - unten), r.breit / kamera.aspect);
  const d = abstand ?? hoehe / (2 * Math.tan(THREE.MathUtils.degToRad(16))) + r.tief;
  // Bleibt die Blickrichtung, bleibt auch, wie weit gekippt ist; ein neuer Blick steht aufrecht
  if (new THREE.Vector3(...richtung).distanceTo(kamera.position.clone().sub(steuerung.target)) > 1e-6) drehen.aufrecht();
  steuerung.target.set(...ziel ?? [r.mitte[0], r.mitte[1] + (oben - unten) / 2 * hoehe / H, r.mitte[2]]);
  kamera.position.set(...richtung).normalize().multiplyScalar(d).add(steuerung.target);
  ganz = ziel ? null : { ziel:steuerung.target.clone(), d };
  steuerung.update(); neu();
}

// ---------- Gelenke ----------
const G = await json('gelenke.json');
const knochen = G.eltern.map(() => new THREE.Bone());
G.eltern.forEach((p, i) => {
  const o = G.gelenke[i], e = p < 0 ? [0,0,0] : G.gelenke[p];
  knochen[i].position.set(o[0]-e[0], o[1]-e[1], o[2]-e[2]);
  if (p >= 0) knochen[p].add(knochen[i]);
});
szene.add(knochen[0]); szene.updateMatrixWorld(true);
const skelett = new THREE.Skeleton(knochen);
const farben = G.farben.map(f => new THREE.Color(f));
// Teile, die in der Vorlage nur die Farbe ihrer Ebene haben
const TEILFARBEN = [[/^iris$/i, '#4a7f96'], [/^retina$/i, '#d9805f'], [/^cornea$|^lens$|vitreous|anterior chamber/i, '#bfe0ec'], [/eyeball|sclera|zonular/i, '#f3efe6'],
  [/^cochlea$|^vestibule$/i, '#c9a7e0'], [/tympanic membrane/i, '#e8b9a6'], [/lacrimal gland/i, '#e3a27a']].map(([r, f]) => [r, new THREE.Color(f)]);

// Die Hirnkerne in eigenen Farben, damit man Nachbarn unterscheidet
const KERNFARBEN = [[/pallidus externus/i, '#6fb3d9'], [/pallidus internus/i, '#3f7fc4'], [/subthalamic/i, '#e59a4a'], [/nigra/i, '#6b5560'], [/accumbens/i, '#d96f8c'],
  [/basal forebrain/i, '#7fbf7a'], [/anterior thalamic/i, '#d9c36a'], [/mediodorsal/i, '#c98e55'], [/intralaminar/i, '#b0553f'], [/ventral anterior/i, '#9c86d4'], [/ventral lateral/i, '#7a6cc0'],
  [/posterolateral/i, '#55a8a0'], [/posteromedial/i, '#7cc7b0'], [/pulvinar/i, '#c9a0c0'], [/incerta/i, '#a8a8a8'], [/claustrum/i, '#d8c9a0'], [/cerebellar/i, '#d98d6a'],
  [/tegmental/i, '#e0705a'], [/periaqueductal/i, '#b9a37a'], [/dorsal raphe/i, '#57b8d0'], [/median raphe/i, '#3f8f9e'], [/coeruleus/i, '#4a6fd0'], [/pedunculopontine/i, '#a8c060']].map(([r, f]) => [r, new THREE.Color(f)]);

// ---------- Ebenen ----------
const puls = { herz:{ value:0 }, atem:{ value:0 }, mitte:{ value:new THREE.Vector3(2, 128, 2) } };
const auswahlModus = { value:0 };
let vonAussen = false; // Das Gewählte kam über einen Link: dann wird es auch nach einer neuen Größe wieder eingepasst
const geist = { value:0 };      // 1: Etwas ist gewählt, alles andere wird zu Glas (VERTRAG.md in der Konsole)
// Einzelansicht: Ausschnitt (von, bis) und Auseinanderziehen der Teile um eine Mitte
const schnitt = { von:{ value:new THREE.Vector3(-999,-999,-999) }, bis:{ value:new THREE.Vector3(999,999,999) }, aus:{ value:0 }, mitte:{ value:new THREE.Vector3() } };
const ebenen = {};
let deck = {};
try { deck = JSON.parse(localStorage.getItem('humanmed-deckkraft')) || {}; } catch {}
const deckVon = id => puzzle?.deck(id) ?? ort?.deck[id] ?? deck[id] ?? (id === 'haut' ? 35 : 100);

// glas: der zweite Durchgang, der nur das nicht Gewählte zeichnet (unten, verglase)
function material(e, glas = false) {
  const m = new THREE.MeshStandardMaterial({ vertexColors:true, roughness:.62, metalness:0, side:THREE.DoubleSide });
  if (e.id === 'lymphe') m.defines.KNOTEN = 1;
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uStand:{ value:e.stand }, uHerz:puls.herz, uAtem:puls.atem, uMitte:puls.mitte, uWahl:auswahlModus, uGeist:geist, uGlas:{ value:glas }, uEbene:{ value:e.nr }, uMitten:{ value:e.mitten }, uVon:schnitt.von, uBis:schnitt.bis, uAus:schnitt.aus, uZentrum:schnitt.mitte, uKnoten:knotenPx, uDicke:dicke });
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>
        attribute float teil; attribute float regung; uniform sampler2D uStand; uniform float uHerz, uAtem, uDicke; uniform vec3 uMitte;
        uniform sampler2D uMitten; uniform float uAus; uniform vec3 uZentrum; varying vec3 vRuhe;
        varying vec4 vStand; flat varying int vTeil;
        #ifdef KNOTEN
        attribute vec4 knoten; uniform float uKnoten;
        #endif`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vTeil = int(teil + .5); vStand = texelFetch(uStand, ivec2(vTeil, 0), 0);
        if (regung > 0. && regung < 1.5) transformed = uMitte + (transformed - uMitte) * (1. - .09 * uHerz);
        else if (regung > 1.5) { vec3 c = vec3(uMitte.x * .2, uMitte.y, uMitte.z * .3); transformed = c + (transformed - c) * (1. + .06 * uAtem); }
        #ifdef KNOTEN
        // Echte Lymphknoten sind wenige Millimeter groß: aus der Ferne vergrößert, damit man sie sieht
        if (knoten.w > 0.) transformed = knoten.xyz + (transformed - knoten.xyz) * max(2., uKnoten * distance(cameraPosition, knoten.xyz) / knoten.w);
        else if (knoten.w < 0.) transformed = knoten.xyz + (transformed - knoten.xyz) * max(1., -.4 * uKnoten * distance(cameraPosition, knoten.xyz) / knoten.w);
        #endif
        vRuhe = position; transformed += (texelFetch(uMitten, ivec2(vTeil, 0), 0).xyz - uZentrum) * uAus;`)
      .replace('#include <project_vertex>', `#include <project_vertex>
        if (vStand.g > .5) { ${DICKE_GLSL} }`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform int uWahl, uEbene, uGeist; uniform bool uGlas; uniform vec3 uVon, uBis; varying vec3 vRuhe; varying vec4 vStand; flat varying int vTeil;`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
        if (vStand.r > .5 || any(lessThan(vRuhe, uVon)) || any(greaterThan(vRuhe, uBis))) discard;`)
      .replace('#include <dithering_fragment>', `#include <dithering_fragment>
        if (uGlas && uWahl == 1) discard; // beim Antippen zählt das Glas nicht
        if (vStand.g > .5) { if (uGlas) discard; ${FARBE_GLSL} }
        else if (uGlas) { // Glas: aufgehellt und nur wenig durchsichtig, am Rand dichter: der Rest bleibt hell und gut erkennbar, das Gewählte scheint durch
          float rand = 1. - abs(dot(normal, normalize(vViewPosition)));
          gl_FragColor = vec4(mix(min(gl_FragColor.rgb * 1.35, 1.), vec3(.82, .88, 1.), .18), opacity * mix(.64, .92, rand * rand));
        }
        else if (uGeist == 1 && uWahl == 0) discard; // den Rest zeichnet das Glas
        if (uWahl == 1) gl_FragColor = vec4(float(vTeil % 256) / 255., float(vTeil / 256) / 255., float(uEbene + 1) / 255., 1.);`);
  };
  return m;
}

// Lymphgefäße (build/lymphbahnen.mjs) sind Rohre aus Ringen zu 6 Punkten. Je Punkt: Mitte des Rings und Radius, zur Unterscheidung negativ.
// Ein Teil wie „Nodi axillares“ besteht aus mehreren Kugeln. Je Punkt: Mitte und Radius seiner Kugel (0: kein Lymphknoten)
const istKnoten = t => /\bnodes?\b/i.test(t.en), KNOTENFARBE = new THREE.Color('#6dff78'), BAHNFARBE = new THREE.Color('#25c79a');
function knotenMitten(teile, pos, teil, index) {
  const chef = Uint32Array.from(teil, (_, v) => v), wurzel = v => { while (chef[v] !== v) v = chef[v] = chef[chef[v]]; return v; };
  for (let i = 0; i < index.length; i += 3) for (const j of [1, 2]) chef[wurzel(index[i+j])] = wurzel(index[i]);
  const kugeln = new Map(), aus = new Float32Array(teil.length * 4), p = new THREE.Vector3();
  for (let v = 0; v < teil.length; v++) if (istKnoten(teile[teil[v]])) {
    const w = wurzel(v); if (!kugeln.has(w)) kugeln.set(w, new THREE.Box3()); kugeln.get(w).expandByPoint(p.fromArray(pos, 3*v));
  }
  for (const [w, b] of kugeln) kugeln.set(w, [...b.getCenter(p).toArray(), Math.max(...b.getSize(new THREE.Vector3()).toArray()) / 2]);
  for (let v = 0; v < teil.length; v++) aus.set(kugeln.get(wurzel(v)) ?? [0,0,0,0], 4*v);
  for (let v = 0; v < teil.length; v++) if (teile[teil[v]].schema) {
    const m = new THREE.Vector3(); for (let k = 0; k < 6; k++) m.addScaledVector(p.fromArray(pos, 3*(v+k)), 1 / 6);
    const r = -m.distanceTo(p); for (let k = 0; k < 6; k++) aus.set([...m.toArray(), r], 4*(v+k));
    v += 5;
  }
  return aus;
}

async function lade(id) {
  const e = ebenen[id] ??= { id, nr:EBENEN.findIndex(x => x[0] === id), an:false };
  return e.versprechen ??= (async () => {
    const puffer = await entpacke(id + '.bin');
    const n = new DataView(puffer).getUint32(0, true);
    const kopf = JSON.parse(new TextDecoder().decode(new Uint8Array(puffer, 4, n)));
    let o = 4 + n;
    const nimm = (Typ, l) => { const a = new Typ(puffer.slice(o, o + l * Typ.BYTES_PER_ELEMENT)); o += l * Typ.BYTES_PER_ELEMENT; return a; };
    const q = nimm(Int16Array, kopf.nv*3), skin = nimm(Uint8Array, kopf.nv*5), col = nimm(Uint8Array, kopf.nv), diff = nimm(Int32Array, kopf.ni);
    const pos = new Float32Array(kopf.nv*3), farbe = new Float32Array(kopf.nv*3), si = new Uint8Array(kopf.nv*4), sw = new Uint8Array(kopf.nv*4);
    const teil = new Uint16Array(kopf.nv), regung = new Uint8Array(kopf.nv), index = new Uint32Array(kopf.ni);
    for (let i = 0; i < pos.length; i++) pos[i] = q[i] / 150;
    for (let i = 0, v = 0; i < kopf.ni; i++) index[i] = v += diff[i];
    const mitte = puls.mitte.value;
    let v = 0;
    e.teile = kopf.teile.map((t, nr) => {
      const box = new THREE.Box3(), p = new THREE.Vector3(), eigen = id === 'hirn' ? KERNFARBEN.find(([r]) => r.test(t.en))?.[1] : id === 'nerven' ? TEILFARBEN.find(([r]) => r.test(t.en))?.[1] : id === 'lymphe' && (t.schema ? BAHNFARBE : istKnoten(t) && KNOTENFARBE);
      for (let k = 0; k < t.v; k++, v++) {
        teil[v] = nr; box.expandByPoint(p.fromArray(pos, 3*v));
        (eigen || farben[col[v]]).toArray(farbe, 3*v);
        for (let j = 0; j < 3; j++) si[4*v+j] = skin[5*v+j];
        sw[4*v] = skin[5*v+3]; sw[4*v+1] = skin[5*v+4]; sw[4*v+2] = 255 - sw[4*v] - sw[4*v+1];
        if (id === 'kreislauf' && p.distanceTo(mitte) < 7.5) regung[v] = 1;
        if (id === 'organe' && col[v] === 11) regung[v] = 2;
      }
      return { ...t, nr, box, knochen:skin[5*(v - t.v)], gelenk:G.gruppe[skin[5*(v - t.v)]] };
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(farbe, 3));
    geo.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
    geo.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4, true));
    geo.setAttribute('teil', new THREE.BufferAttribute(teil, 1));
    geo.setAttribute('regung', new THREE.BufferAttribute(regung, 1));
    geo.setIndex(new THREE.BufferAttribute(index, 1));
    geo.computeVertexNormals();
    e.fein = geo;
    e.stand = new THREE.DataTexture(new Uint8Array(e.teile.length * 4), e.teile.length, 1);
    e.mitten = new THREE.DataTexture(new Float32Array(e.teile.flatMap(t => [...t.box.getCenter(new THREE.Vector3()).toArray(), 0])), e.teile.length, 1, THREE.RGBAFormat, THREE.FloatType);
    e.mitten.needsUpdate = true;
    e.mesh = new THREE.SkinnedMesh(geo, material(e));
    e.mesh.frustumCulled = false; e.mesh.visible = false;
    szene.add(e.mesh); e.mesh.bind(skelett, new THREE.Matrix4());
    if (id === 'lymphe') {
      geo.setAttribute('knoten', new THREE.BufferAttribute(knotenMitten(e.teile, pos, teil, index), 4));
      // Was von den Knoten hinter Knochen oder Muskeln liegt, schimmert durch: noch einmal zeichnen, nur wo etwas davor ist
      const g = new THREE.BufferGeometry(); Object.assign(g.attributes, geo.attributes);
      g.setIndex(new THREE.BufferAttribute(index.filter((_, i) => { const t = e.teile[teil[index[i - i % 3]]]; return t.schema || istKnoten(t); }), 1));
      const m = material(e); Object.assign(m, { depthFunc:THREE.GreaterDepth, depthWrite:false, transparent:true, side:THREE.FrontSide, polygonOffset:true, polygonOffsetFactor:-1, polygonOffsetUnits:-1 });
      e.schimmer = new THREE.SkinnedMesh(g, m); e.schimmer.frustumCulled = false; e.schimmer.renderOrder = 1;
      e.mesh.add(e.schimmer); e.schimmer.bind(skelett, new THREE.Matrix4());
    }
    verglase(e); vorbereite(e); deckkraft(e); filtere(e);
    (window.requestIdleCallback ?? setTimeout)(() => vereinfache(e));
    return e;
  })().catch(f => { delete e.versprechen; throw f; });
}

// ---------- Flüssig drehen ----------
// Alle Ebenen zusammen sind rund 1,5 Millionen Dreiecke, durchsichtig wird jedes mehrfach gezeichnet. Ruckelt das Drehen,
// zeigt es so lange eine vereinfachte Fassung jeder Ebene in weniger Bildpunkten; sobald der Blick ruht, wieder alles.
const SCHARF = Math.min(devicePixelRatio, 2);
let grob = false, dreht = 0, traege = 0, davor = 0, zaehGlas = false; // zaehGlas: Mit Markierung hat es hier schon geruckelt
async function vereinfache(e) {
  if (e.grob || !MeshoptSimplifier.supported || e.fein.index.count < 30000) return;
  await MeshoptSimplifier.ready;
  // 0.002 der Ausdehnung: wenige Millimeter, so bleiben auch dünne Gefäße und Nerven erhalten
  const [index] = MeshoptSimplifier.simplify(e.fein.index.array, e.fein.attributes.position.array, 3, 3 * Math.floor(e.fein.index.count / 12), .002);
  const g = new THREE.BufferGeometry(); Object.assign(g.attributes, e.fein.attributes); // dieselben Punkte, nur weniger Dreiecke
  g.setIndex(new THREE.BufferAttribute(index, 1)); e.grob = g;
}
function vergroebere(an) {
  grob = an;
  for (const e of alleTeile()) if (e.mesh) for (const m of [e.mesh, e.vorn, ...e.glas]) m.geometry = an && e.grob || e.fein;
  renderer.setPixelRatio(an ? Math.min(SCHARF, 1) : SCHARF); neu();
}
// Je Bild: Zwei langsame Bilder nacheinander beim Drehen schalten auf grob, Ruhe schaltet zurück
function fluessig(zeit) {
  const bewegt = performance.now() < dreht;
  traege = bewegt && davor && zeit - davor > 28 ? traege + 1 : 0;
  davor = bewegt ? zeit : 0;
  if (!grob && bewegt && (traege >= 2 || zaehGlas && geist.value)) { zaehGlas ||= !!geist.value; vergroebere(true); } else if (grob && !bewegt) vergroebere(false);
}

// Glas in zwei Zügen: zuerst nur die Tiefe, dann die Farbe der vordersten Fläche. So liegt nie mehr als eine Scheibe vor dem Gewählten.
function verglase(e) {
  const tiefe = material(e, true), farbe = material(e, true);
  Object.assign(tiefe, { transparent:true, colorWrite:false });
  Object.assign(farbe, { transparent:true, depthWrite:false });
  e.glas = [tiefe, farbe].map((m, i) => {
    const s = new THREE.SkinnedMesh(e.mesh.geometry, m); s.frustumCulled = false; s.renderOrder = 10 + i; s.visible = !!geist.value;
    e.mesh.add(s); s.bind(skelett, new THREE.Matrix4());
    return s;
  });
}
// Durchsichtiges zeichnet die Grafik in fester Reihenfolge: Hinteres läge mal über, mal unter Vorderem und schiene beim Drehen an und aus.
// Darum vorab nur die Tiefe, dann zeigt jede Ebene genau ihre vorderste Fläche, stufenlos von 100 % abwärts.
function vorbereite(e) {
  const m = material(e); Object.assign(m, { transparent:true, colorWrite:false });
  e.vorn = new THREE.SkinnedMesh(e.mesh.geometry, m); e.vorn.frustumCulled = false; e.vorn.visible = false;
  e.mesh.add(e.vorn); e.vorn.bind(skelett, new THREE.Matrix4());
}
// Von innen nach außen gezeichnet. Organe, Adern, Nerven und Lymphe bekommen die Vorab-Tiefe nur, wenn sonst nichts durchsichtig ist:
// Sonst verdeckten sie, was man durch sie hindurch sehen will. Die Haut bleibt, wie sie ist.
const HUELLEN = { skelett:2.2, baender:2.4, muskeln:2.6 };
function ordne() {
  const klar = alleTeile().filter(e => e.mesh && e.an && e.id !== 'haut' && deckVon(e.id) < 100);
  for (const e of alleTeile()) {
    if (!e.mesh) continue;
    const durch = deckVon(e.id) < 100, rang = e.id === 'haut' ? 3 : !durch ? 0 : HUELLEN[e.id] ?? 2;
    e.vorn.visible = durch && e.id !== 'haut' && (e.id in HUELLEN || klar.length === 1);
    e.vorn.renderOrder = rang; e.mesh.renderOrder = e.vorn.visible ? rang + .1 : rang;
  }
  neu();
}
function deckkraft(e) {
  if (!e.mesh) return;
  const a = deckVon(e.id) / 100;
  const m = e.mesh.material;
  if (m.transparent !== a < 1) m.needsUpdate = true;
  m.transparent = a < 1; m.depthWrite = a >= 1; m.opacity = a;
  if (e.schimmer) e.schimmer.material.opacity = .6 * a;
  for (const g of e.glas) g.material.opacity = a;
  ordne();
}

// ---------- Schalter ----------
let meldungsUhr;
function melde(text, dauer = 3000) {
  $('#meldung').textContent = text; clearTimeout(meldungsUhr);
  if (dauer) meldungsUhr = setTimeout(() => { $('#meldung').textContent = ''; }, dauer);
}
async function zeige(id, an) {
  const knopf = $(`[data-ebene="${id}"]`);
  const e = ebenen[id] ??= { id, nr:EBENEN.findIndex(x => x[0] === id), an:false };
  e.an = an; knopf.setAttribute('aria-pressed', an);
  if (an && !e.mesh) {
    knopf.classList.add('laedt');
    try { await lade(id); } catch (f) { console.error(f); e.an = false; knopf.setAttribute('aria-pressed', false); melde('Konnte nicht laden. Besteht eine Verbindung?', 5000); }
    knopf.classList.remove('laedt');
  }
  if (e.mesh) { e.mesh.visible = e.an; ordne(); }
  regler();
}
// Je Ebene eine Zeile: Schalter und, solange sie eingeblendet ist, ihr Regler für die Deckkraft
$('#deckregler').innerHTML = EBENEN.map(([id, name, f]) => `<div class="ebene" data-zeile="${id}"><button type="button" data-ebene="${id}" aria-pressed="false" style="--f:${f}"><i></i>${name}</button><input type="range" data-deck="${id}" min="5" max="100" aria-label="${name}: Deckkraft"><output></output></div>`).join('');
$('#ebenen').onclick = ev => { const b = ev.target.closest('[data-ebene]'); if (b) zeige(b.dataset.ebene, b.getAttribute('aria-pressed') !== 'true'); };
function regler() {
  for (const zeile of $('#deckregler').children) {
    const id = zeile.dataset.zeile, a = deckVon(id);
    zeile.classList.toggle('an', !!ebenen[id]?.an); zeile.querySelector('input').value = a; zeile.querySelector('output').textContent = a + ' %';
  }
  if (!$('#ebenen').hidden) einpassen();
}
// Bühne an die Höhe eines offenen Felds anpassen und den ganzen Körper wieder zeigen
function einpassen() {
  const vorher = renderer.domElement.clientHeight; groesse();
  if (renderer.domElement.clientHeight !== vorher) blick(kamera.position.clone().sub(steuerung.target).toArray());
}
$('#deckregler').oninput = ev => {
  const id = ev.target.dataset.deck;
  (ort ? ort.deck : deck)[id] = +ev.target.value; ev.target.nextElementSibling.textContent = ev.target.value + ' %';
  if (ebenen[id]) deckkraft(ebenen[id]);
  if (ort) return; // in der Einzelansicht gilt es nur dort
  try { localStorage.setItem('humanmed-deckkraft', JSON.stringify(deck)); } catch {}
};
document.querySelectorAll('[data-blick]').forEach(b => b.onclick = () => {
  const r = b.dataset.blick.split(',').map(Number);
  if (kleinDrin() && gewaehlt) rahme(r); else blick(r);
});

// Alles außer dem Markierten zu Glas (marke.js)
function glasAn(an) {
  geist.value = an ? 1 : 0;
  for (const x of alleTeile()) for (const g of x.glas ?? []) g.visible = an;
  neu();
}

// ---------- Auswahl ----------
const alleTeile = () => Object.values(ebenen).filter(e => e.teile);
function setze(e, nr, kanal, wert) { e.stand.image.data[4*nr + kanal] = wert ? 255 : 0; e.stand.needsUpdate = true; neu(); }
// Was ist zu sehen? Von Hand Ausgeblendetes, „Nur das“ und die offene Einzelansicht zusammen
const weg = new Set(); let nur = null; // nur: Menge von Kennungen
const kennung = (e, nr) => e.id + nr;
function filtere(e) {
  for (const t of e.teile) {
    const k = kennung(e, t.nr);
    e.stand.image.data[4*t.nr] = weg.has(k) || (nur && !nur.has(k)) || (puzzle && !puzzle.zeigt(e.id, t.nr)) || (ort && !gehoert(ort.def, ort.s, ort.szene, e.id, t) && !bahnen?.zeigt(k)) ? 255 : 0;
  }
  e.stand.needsUpdate = true; neu();
}
function filtereAlle() { alleTeile().forEach(filtere); $('#alles').hidden = !nur && !weg.size; }
let gewaehlt = null; // Liste der hervorgehobenen Teile, meist nur eines
const titel = t => {
  const de = DE[t.en.toLowerCase()];
  return de || t.la || t.en;
};
const seite = t => t.s === 'l' ? 'links' : t.s === 'r' ? 'rechts' : '';
// gruppe und name: mehrere Teile zusammen, z. B. das ganze Herz
function waehle(e, nr, gruppe = [{ e, nr }], name) {
  if (e) for (const id of ['bewegen','ebenen','orte']) if (!$('#' + id).hidden) $(`[data-blatt="${id}"]`).click();
  for (const x of gewaehlt ?? []) setze(x.e, x.nr, 1, false);
  gewaehlt = e ? gruppe : null; vonAussen = false; bahnen?.markiere(!e); glasAn(!!e || !!bahnen?.an);
  $('#karte').hidden = !e; $('#ort').hidden = !ort || !!e || !$('#ebenen').hidden;
  if (!e) return imKasten(); // nichts gewählt: der Knopf oben führt zum ganzen Körper
  for (const x of gruppe) setze(x.e, x.nr, 1, true);
  const t = e.teile[nr], gleich = gruppe.every(x => x.e.teile[x.nr].en === t.en), h = name && !gleich ? name : titel(t);
  $('#kName').textContent = h + (gruppe.length === 1 && seite(t) ? ` (${seite(t)})` : '');
  $('#kLatein').textContent = gleich && t.la && t.la !== h ? t.la : '';
  $('#kEnglisch').textContent = gleich && t.en !== h ? t.en : '';
  $('#kSystem').textContent = EBENEN[e.nr][1] + (t.schema ? ' · vereinfacht eingezeichnet' : '');
  const o = ortFuer(e.id, t, ort?.def.id);
  $('#kOrt').hidden = !o; if (o) hbZeige($('#kOrt'), 'suchen', `${o.ort.name} einzeln ansehen`);
  $('#kOrt').onclick = () => oeffne(o.ort, o.s); imKasten(); // der Eintrag dazu kommt nach, wenn er feststeht
}
const kennungen = liste => liste.map(x => kennung(x.e, x.nr));
$('#kZu').onclick = () => waehle(null);
$('#kWeg').onclick = () => { const l = gewaehlt; waehle(null); kennungen(l).forEach(k => weg.add(k)); filtereAlle(); };
$('#kNur').onclick = () => { nur = new Set(kennungen(gewaehlt)); filtereAlle(); heran(gewaehlt); };
$('#kHeran').onclick = () => heran(gewaehlt);
$('#alles').onclick = () => { weg.clear(); nur = null; filtereAlle(); };
// Wo die Teile gerade sind: mit Haltung und Auseinanderziehen
function kastenVon(liste) {
  const alle = new THREE.Box3();
  for (const { e, nr } of liste) {
    const t = e.teile[nr], k = t.knochen, c = t.box.getCenter(new THREE.Vector3());
    alle.union(t.box.clone().translate(c.sub(schnitt.mitte.value).multiplyScalar(schnitt.aus.value))
      .applyMatrix4(new THREE.Matrix4().multiplyMatrices(knochen[k].matrixWorld, skelett.boneInverses[k])));
  }
  return alle;
}
function heran(liste) {
  const kasten = kastenVon(liste), r = kasten.getSize(new THREE.Vector3()).length();
  blick(kamera.position.clone().sub(steuerung.target).toArray(), kasten.getCenter(new THREE.Vector3()).toArray(), Math.max(ort ? 6 : 28, r * 2.6));
}

// Antippen: Ein kleines Feld unter dem Finger wird mit Kennfarben statt Licht gezeichnet; es zählt der Bildpunkt, der der Mitte am nächsten ist.
// So trifft man auch dünne Gefäße und Nerven, ohne genau zu zielen.
const NAH = 7, FELD = 2 * NAH + 1, ziel = new THREE.WebGLRenderTarget(FELD, FELD);
function treffer(x, y) {
  const sichtbar = alleTeile().filter(e => e.mesh.visible);
  const fest = e => e.id !== 'haut' && deckVon(e.id) >= 40, hatFeste = sichtbar.some(fest);
  const vorher = sichtbar.map(e => [e.mesh.material.transparent, e.mesh.material.depthWrite, e.mesh.visible]);
  sichtbar.forEach(e => { const m = e.mesh.material; if (hatFeste && !fest(e)) e.mesh.visible = false; m.transparent = false; m.depthWrite = true; });
  auswahlModus.value = 1; bahnen?.verstecke(true);
  const glas = sichtbar.flatMap(e => e.glas).filter(g => g.visible); glas.forEach(g => { g.visible = false; }); // das Glas zählt nicht und kostet nur Zeit
  const w = renderer.domElement.clientWidth, h = renderer.domElement.clientHeight;
  kamera.setViewOffset(w, h, x - NAH, y - NAH, FELD, FELD);
  renderer.setRenderTarget(ziel); renderer.setClearColor(0, 0); renderer.clear(); renderer.render(szene, kamera);
  const punkte = new Uint8Array(4 * FELD * FELD); renderer.readRenderTargetPixels(ziel, 0, 0, FELD, FELD, punkte);
  let p = null, naechster = Infinity;
  for (let i = 0; i < FELD * FELD; i++) { const d = (i % FELD - NAH) ** 2 + (Math.floor(i / FELD) - NAH) ** 2; if (punkte[4*i+2] && d < naechster) { naechster = d; p = punkte.subarray(4*i, 4*i+4); } }
  glas.forEach(g => { g.visible = true; });
  renderer.setRenderTarget(null); kamera.clearViewOffset(); auswahlModus.value = 0; bahnen?.verstecke(false);
  sichtbar.forEach((e, i) => { const m = e.mesh.material; [m.transparent, m.depthWrite, e.mesh.visible] = vorher[i]; });
  neu();
  return p ? { e:ebenen[EBENEN[p[2]-1][0]], nr:p[0] + 256 * p[1] } : null;
}
let start = null, finger = 0, letzter = null; // letzter: das vorige Antippen, für Doppeltippen
// Geht das Loslassen eines Fingers verloren (Anruf, Systemgeste), zählte der nächste als zweiter und Drehen ginge nicht mehr.
addEventListener('pointerdown', ev => {
  if (!ev.isPrimary) return;
  finger = 0; steuerung._pointers.length = 0; steuerung._pointerPositions = {};
}, true);
renderer.domElement.addEventListener('pointerdown', ev => { finger++; start = finger === 1 ? [ev.clientX, ev.clientY, ev.timeStamp] : null; });
addEventListener('pointercancel', () => { finger = 0; start = null; });
addEventListener('pointerup', ev => {
  finger = Math.max(0, finger - 1);
  if (!start || ev.target !== renderer.domElement || puzzle?.spielt) return;
  if (Math.hypot(ev.clientX - start[0], ev.clientY - start[1]) < (ev.pointerType === 'touch' ? 14 : 8) && ev.timeStamp - start[2] < 600) { // ein Finger wackelt beim Tippen
    const t = treffer(ev.clientX, ev.clientY), zeit = ev.timeStamp; // Zeit des Tippens, nicht des Rechnens: langsame Geräte
    const o = t && letzter && zeit - letzter.zeit < 400 && Math.hypot(ev.clientX - letzter.x, ev.clientY - letzter.y) < 25 && ortFuer(t.e.id, t.e.teile[t.nr], ort?.def.id);
    letzter = { zeit, x:ev.clientX, y:ev.clientY };
    if (o) oeffne(o.ort, o.s); else if (t || !DRIN) { // in der Konsole gilt das Gewählte für alle Apps: ein Tipp daneben nimmt es nicht weg
      waehle(t?.e, t?.nr); if (t) { sagWeiter(t.e, t.nr); } } // nicht in die Mitte rücken: Man hat es ja vor sich; das tun nur die anderen Apps
  }
  start = null;
});

// ---------- Suche (Lupe oben: menue.js, in der Konsole fragt dessen Suchfeld dasselbe) ----------
// Jeder Eintrag des gemeinsamen Regals steht einmal da, unter allen Namen aus den Büchern; dazu die Teile, die nur das Modell kennt, links und rechts einzeln.
const fundName = x => titel(x.t) + (seite(x.t) ? ' · ' + seite(x.t) : ''), ebeneName = id => EBENEN.find(e => e[0] === id)[1];
let register;
const ladeRegister = () => register ??= Promise.all([json('namen.json'), json('suchworte.json'), verweise ??= json('verweise.json')]).then(([namen, { worte, ohne }, liste]) => hbRegister([
  ...Object.entries(worte).map(([key, andere]) => ({ key, name:liste[key][0], ebene:Object.keys(liste[key][1])[0], namen:[liste[key][0], ...andere] })),
  ...Object.entries(namen).flatMap(([id, l]) => { const weg = new Set(ohne[id]); return l.flatMap(([en, la, s], nr) => { if (weg.has(nr)) return []; const x = { id, nr, t:{ en, la, s } }; return { ...x, name:fundName(x), ebene:id, namen:[fundName(x), la, en] }; }); }),
], x => x.namen)).catch(f => { register = verweise = null; throw f; });
window.hbSuche = async text => (await ladeRegister())(text).map(({ ding:x, guete, auch }) => ({ name:x.name, text:x.ebene ? ebeneName(x.ebene) : 'Gangbild', id:x.key, guete, auch,
  tu:async () => { if (!x.key) return nimmFund(x.id, x.nr); const n = sprung + 1; await zeigeEintrag(x.key); if (n === sprung) sagKey(x.key); } }));
window.hbSuche.alles = true;
async function nimmFund(id, nr) {
  puzzle.ende();
  await zeige(id, true);
  const e = ebenen[id]; if (!e.mesh) return;
  if (ort && !gehoert(ort.def, ort.s, ort.szene, id, e.teile[nr])) { verlasse(); await zeige(id, true); }
  weg.delete(kennung(e, +nr)); if (!nur?.has(kennung(e, +nr))) nur = null;
  filtereAlle(); waehle(e, +nr); heran(gewaehlt); sagWeiter(e, +nr);
}
// ---------- Einzelansichten ----------
bahnen = baueBahnen({ THREE, szene, json, schnitt, ebenen, setze, neu, glasAn, xLinks:G.xLinks, wahl:$('#oBahn'),
  teile:() => alleTeile(), kennung, verweise:() => verweise ??= json('verweise.json'), offen:() => ort });
$('#orte').innerHTML = '<div class="hb-kopf"><b class="hb-titel">Körperteile</b><button type="button" class="hb-zu" data-zu="orte" aria-label="Schließen">✕</button></div><p class="klein">Ein Körperteil allein ansehen. Schneller geht es mit Doppeltippen auf den Körper.</p><div class="reihe">'
  + ORTE.map(o => `<button type="button" data-ort="${o.id}">${o.kurz}</button>`).join('') + '</div>';
$('#orte').onclick = ev => { const b = ev.target.closest('[data-ort]'); if (b) oeffne(ORTE.find(o => o.id === b.dataset.ort), 1); };
let vorOrt = null; // eingeschaltete Ebenen und Blick vor der Einzelansicht
function schliesseBlaetter() {
  document.querySelectorAll('.blatt').forEach(x => { x.hidden = true; });
  document.querySelectorAll('[data-blatt]').forEach(x => x.setAttribute('aria-expanded', false));
}
async function oeffne(def, s) {
  puzzle.ende(); waehle(null); schliesseBlaetter(); modus(null); weg.clear(); nur = null;
  vorOrt ??= { an:EBENEN.map(e => e[0]).filter(id => ebenen[id]?.an), richtung:kamera.position.clone().sub(steuerung.target).toArray() };
  ort = { def, s, deck:{}, szene:def.szenen[0] };
  document.documentElement.classList.add('einzeln');
  $('#oName').textContent = def.name;
  $('#oSeite').hidden = !def.seitig; $('#oSeite').textContent = s < 0 ? 'Rechts' : 'Links';
  $('#oSzenen').innerHTML = def.szenen.map((z, i) => `<button type="button" data-szene="${i}">${z.name}</button>`).join('');
  bahnen.leere(); $('#oBahnen').hidden = !def.bahnen; $('#oBahn').value = '';
  if (def.bahnen) bahnen.liste().catch(() => { $('#oBahnen').hidden = true; });
  const [a, b] = boxVon(def, s); schnitt.von.value.set(...a); schnitt.bis.value.set(...b);
  await zeigeSzene(0);
}
async function zeigeSzene(i) {
  const o = ort, z = o.szene = o.def.szenen[i];
  o.deck = Object.fromEntries(EBENEN.map(([id]) => [id, z.deck?.[id] ?? 100])); weg.clear(); nur = null;
  document.querySelectorAll('[data-szene]').forEach(x => x.setAttribute('aria-pressed', +x.dataset.szene === i));
  $('#ort').hidden = false;
  await Promise.all(EBENEN.map(([id]) => zeige(id, id in z.teile)));
  if (ort !== o || o.szene !== z) return; // inzwischen weitergetippt
  await bahnen.waehle($('#oBahn').value);
  if (ort !== o || o.szene !== z) return;
  alleTeile().forEach(deckkraft); filtereAlle();
  rahmeOrt(z.weit ?? 0);
  blickOrt();
}
function blickOrt() {
  const [x, y, t] = ort.szene.blick ?? [.3,.1,1];
  blick(bahnen.an ? bahnen.blickwinkel(ort.s) : [ort.szene.halb ? x : x * ort.s, y, t]);
}
// Rahmen um das, was wirklich zu sehen ist
function rahmeOrt(aus) {
  const o = ort, z = o.szene, kasten = new THREE.Box3();
  // mit gewählter Bahn: um deren Stationen
  for (const e of alleTeile()) for (const t of e.teile) if (bahnen.an ? bahnen.zeigt(kennung(e, t.nr)) : gehoert(o.def, o.s, z, e.id, t)) kasten.union(t.box);
  kasten.intersect(new THREE.Box3(schnitt.von.value, schnitt.bis.value));
  // nie so nah, dass man die Lage verliert
  if (bahnen.an) { const c = kasten.getCenter(new THREE.Vector3()); kasten.expandByPoint(c.clone().subScalar(4)).expandByPoint(c.addScalar(4)); }
  const g = kasten.getSize(new THREE.Vector3()), m = kasten.getCenter(schnitt.mitte.value);
  o.kasten = { g, m:m.toArray() };
  ziehe(aus); $('#oAus').value = aus * 100;
  groesse();
}
function ziehe(aus) {
  schnitt.aus.value = aus;
  const { g, m } = ort.kasten, k = (1 + aus) * 1.08;
  bahnen.ziehe();
  ort.rahmen = { hoch:Math.max(g.y, Math.min(g.x, g.z) * .6) * k, breit:Math.hypot(g.x, g.z) * .92 * k, tief:Math.min(g.x, g.z) * .4 * k, mitte:m };
}
$('#oBahn').onchange = async ev => {
  await bahnen.waehle(ev.target.value); if (!ort) return;
  waehle(null); filtereAlle(); rahmeOrt(schnitt.aus.value); blickOrt();
};
$('#oSzenen').onclick = ev => { const b = ev.target.closest('button'); if (b) zeigeSzene(+b.dataset.szene); };
$('#oSeite').onclick = async () => { const { def, s, szene } = ort; await oeffne(def, -s); if (szene !== def.szenen[0]) zeigeSzene(def.szenen.indexOf(szene)); };
$('#oAus').oninput = ev => { if (ort.kasten) { ziehe(ev.target.value / 100); blick(kamera.position.clone().sub(steuerung.target).toArray()); } };
function verlasse() {
  if (!ort) return;
  ort = null; bahnen.leere(); waehle(null); weg.clear(); nur = null; schliesseBlaetter();
  document.documentElement.classList.remove('einzeln');
  schnitt.von.value.setScalar(-999); schnitt.bis.value.setScalar(999); schnitt.aus.value = 0;
  const { an, richtung } = vorOrt; vorOrt = null;
  EBENEN.forEach(([id]) => zeige(id, an.includes(id)));
  alleTeile().forEach(deckkraft); filtereAlle(); groesse(); blick(richtung);
}
$('#zurueck').onclick = verlasse;

// ---------- Bewegen ----------
const rad = THREE.MathUtils.degToRad;
const linksPlus = G.xLinks > 0 ? 1 : -1;
// Von Hand: Name, Grenzen in Grad, betroffene Gelenke. Arme und Beine gibt es links (s = 1) und rechts (s = -1).
const REGLER = [
  ['armSeit','Arm seitlich',0,110], ['armVor','Arm nach vorn',-40,140], ['ellbogen','Ellenbogen',0,140], ['hand','Handgelenk',-60,70],
  ['huefte','Hüfte',-20,100], ['knie','Knie',0,130], ['fuss','Fuß',-45,20], ['rumpfBeuge','Rumpf beugen',-15,45], ['rumpfDreh','Rumpf drehen',-35,35],
  ['kopfDreh','Kopf drehen',-70,70], ['kopfNeige','Kopf nicken',-30,35]];
const SEITIG = 7;
const leer = () => Object.fromEntries(REGLER.map(r => [r[0], 0]));
const haltung = { links:leer(), rechts:leer() };
let wer = 'beide', gelenk = REGLER[0];
function stelle() {
  for (const [w, s, arm, bein] of [[haltung.links, 1, 4, 10], [haltung.rechts, -1, 7, 13]]) {
    knochen[arm].rotation.set(rad(-w.armVor), 0, rad(w.armSeit) * s * linksPlus, 'ZXY');
    knochen[arm+1].rotation.set(rad(-w.ellbogen), 0, 0);
    knochen[arm+2].rotation.set(rad(-w.hand), 0, 0);
    knochen[bein].rotation.set(rad(-w.huefte), 0, 0);
    knochen[bein+1].rotation.set(rad(w.knie), 0, 0);
    knochen[bein+2].rotation.set(rad(-w.fuss), 0, 0);
  }
  const w = haltung.links;
  for (const k of [0, 16, 17]) knochen[k].rotation.set(0, 0, 0); // Becken und Zehen
  knochen[0].position.set(...G.gelenke[0]);
  // Die Biegung verteilt sich auf die Wirbel; den Kopf dreht zur Hälfte der oberste Halswirbel
  for (const k of [...LENDE, 2]) knochen[k].rotation.set(rad(w.rumpfBeuge) / 6, rad(w.rumpfDreh) / 6, 0);
  for (const k of [...HALS, 3]) knochen[k].rotation.set(rad(w.kopfNeige) * (k === 3 ? .3 : .1), rad(w.kopfDreh) * (k === 28 ? .5 : k === 3 ? .08 : .07), 0, 'YXZ');
  schultern(THREE, knochen.map(k => k.quaternion), linksPlus);
  neu();
}
$('#gelenke').innerHTML = REGLER.map(([id, name]) => `<button type="button" data-gelenk="${id}" aria-pressed="false">${name}</button>`).join('');
function zeigeRegler() {
  const [id, name, a, b] = gelenk, seitig = REGLER.indexOf(gelenk) < SEITIG, r = $('#regler');
  r.min = a; r.max = b; r.value = haltung[seitig && wer === 'rechts' ? 'rechts' : 'links'][id]; r.setAttribute('aria-label', name);
  $('#wer').hidden = !seitig; $('#wer').textContent = { beide:'Beide', links:'Links', rechts:'Rechts' }[wer];
  document.querySelectorAll('[data-gelenk]').forEach(x => x.setAttribute('aria-pressed', x.dataset.gelenk === id));
}
$('#gelenke').onclick = ev => { const b = ev.target.closest('button'); if (b) { gelenk = REGLER.find(r => r[0] === b.dataset.gelenk); zeigeRegler(); } };
$('#wer').onclick = () => { wer = { beide:'links', links:'rechts', rechts:'beide' }[wer]; zeigeRegler(); };
$('#regler').oninput = ev => {
  const seitig = REGLER.indexOf(gelenk) < SEITIG;
  for (const s of ['links','rechts']) if (!seitig || wer === 'beide' || wer === s) haltung[s][gelenk[0]] = +ev.target.value;
  $('#ruhe').hidden = false; stelle();
};

// Aufgezeichnete Bewegungen (build/bewegungen.mjs): je Bild 16 Drehungen und die Lage der Hüfte
let sammlung;
const BREIT = G.eltern.length * 3 + 3; // Werte je Bild
const holeBewegungen = () => sammlung ??= Promise.all([entpacke('bewegungen.bin'), json('gaenge.json')]).then(([puffer, gaenge]) => {
  const n = new DataView(puffer).getUint32(0, true), kopf = JSON.parse(new TextDecoder().decode(new Uint8Array(puffer, 4, n)));
  let o = 4 + n;
  for (const l of kopf.liste) {
    if (gaenge[l.id]) { l.krankheit = gaenge[l.id]; l.name = l.krankheit.name; } // Name, Merkmale und Einträge stehen im Regal (build/verweise.mjs)
    l.werte = new Int16Array(puffer, o, l.bilder * BREIT); o += l.bilder * BREIT * 2; l.dauer = l.bilder / kopf.rate;
    const [a, b] = [l.min, l.max], breit = Math.hypot(b[0] - a[0], b[2] - a[2]);
    l.rahmen = { hoch:b[1] - a[1] + 6, breit:Math.max(80, breit * .85), tief:breit * .3, mitte:a.map((x, i) => (x + b[i]) / 2) };
  }
  return Object.fromEntries(kopf.liste.map(l => [l.id, l]));
}).catch(f => { sammlung = null; throw f; });
const TEMPO = [[1,'1×','normal'], [.5,'½×','halb'], [.25,'¼×','viertel']];
let stand = 0, spielt = true, tempo = 0, alteZeit = 0, blende = 1, vorher = null;
const qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), pa = new THREE.Vector3();
const liesQ = (q, w, o) => { const x = w[o] / 32767, y = w[o+1] / 32767, z = w[o+2] / 32767; return q.set(x, y, z, Math.sqrt(Math.max(0, 1 - x*x - y*y - z*z))); };
function stelleBild() {
  const w = lauf.werte, f = stand * lauf.bilder, i = Math.floor(f) % lauf.bilder, a = i * BREIT, b = (i + 1) % lauf.bilder * BREIT, t = f - Math.floor(f);
  knochen.forEach((k, n) => {
    liesQ(qa, w, a + n*3).slerp(liesQ(qb, w, b + n*3), t);
    if (blende < 1) k.quaternion.slerpQuaternions(vorher.q[n], qa, blende); else k.quaternion.copy(qa);
  });
  pa.set(...[3, 2, 1].map(x => BREIT - x).map(n => (w[a+n] * (1 - t) + w[b+n] * t) / 100));
  if (blende < 1) knochen[0].position.lerpVectors(vorher.p, pa, blende); else knochen[0].position.copy(pa);
  neu();
}
function spiele(zeit) {
  const dt = Math.min(.1, (zeit - alteZeit) / 1000); alteZeit = zeit;
  if (!lauf || (!spielt && blende >= 1)) return;
  if (blende < 1) blende = Math.min(1, blende + dt / .4);
  if (spielt) { stand = (stand + dt * TEMPO[tempo][0] / lauf.dauer) % 1; $('#stand').value = stand * 1000; }
  stelleBild();
}
function halte(an) { spielt = !an; hbZeige($('#halt'), an ? 'start' : 'pause'); $('#halt').setAttribute('aria-label', an ? 'Abspielen' : 'Anhalten'); }
// art: null = Grundstellung, 'selbst' oder eine Bewegung
function modus(art) {
  const l = typeof art === 'object' ? art : null, hatte = lauf;
  if (l) { vorher = { q:knochen.map(k => k.quaternion.clone()), p:knochen[0].position.clone() }; blende = 0; stand = 0; halte(false); }
  lauf = l;
  if (!l) { for (const s of ['links','rechts']) Object.assign(haltung[s], leer()); stelle(); zeigeRegler(); }
  $('#spieler').hidden = !l; $('#hand').hidden = art !== 'selbst'; $('#ruhe').hidden = !l;
  $('#krank').hidden = !l?.krankheit;
  if (l?.krankheit) { $('#kZeichen').textContent = l.krankheit.zeichen; $('#kBei').textContent = 'Kommt vor bei: ' + l.krankheit.bei + '.'; $('#kHerkunft').textContent = l.krankheit.herkunft + ' Nicht zur Diagnose.';
    $('#kLesen').hidden = DRIN; $('#kLesen').href = 'https://holgerbuick.github.io/baukasten/?apps=bibliothek,humanmed#' + l.krankheit.eintraege[0]; }
  $('#wahl').hidden = !art; $('#laufName').textContent = l ? l.name : 'Selbst bewegen';
  $('#bewegen').classList.toggle('zu', !!art); // schmaler Bildschirm: Liste einklappen, damit der Körper Platz hat
  $('#selbst').setAttribute('aria-pressed', art === 'selbst');
  document.querySelectorAll('[data-lauf]').forEach(x => x.setAttribute('aria-pressed', x.dataset.lauf === l?.id));
  groesse();
  if (l) blick(l.blick); else if (hatte) blick(); else if (!$('#bewegen').hidden) blick(kamera.position.clone().sub(steuerung.target).toArray());
}
$('#ruhe').onclick = () => modus($('#hand').hidden ? null : 'selbst');
$('#andere').onclick = () => { $('#bewegen').classList.remove('zu'); einpassen(); };
$('#selbst').onclick = () => { const an = $('#hand').hidden; modus(an ? 'selbst' : null); };
$('#halt').onclick = () => halte(spielt);
$('#tempo').onclick = () => { tempo = (tempo + 1) % TEMPO.length; $('#tempo').textContent = TEMPO[tempo][1]; $('#tempo').setAttribute('aria-label', 'Tempo: ' + TEMPO[tempo][2]); };
$('#stand').oninput = ev => { halte(true); blende = 1; stand = Math.min(.9999, ev.target.value / 1000); stelleBild(); };
$('#laeufe').addEventListener('click', async ev => {
  const b = ev.target.closest('[data-lauf]'); if (!b) return;
  const l = b.getAttribute('aria-pressed') === 'true' ? null : (await holeBewegungen())[b.dataset.lauf];
  sprung++; modus(l);
  // Zu einer Krankheit gehört ihr Eintrag: In der Konsole zeigt ihn die Bibliothek, allein führen die Knöpfe dorthin
  const key = l?.krankheit?.eintraege[0];
  if (!DRIN) imKasten(key); else if (key) sagKey(key);
});
async function zeigeLaeufe() {
  if ($('[data-lauf]')) return;
  try {
    const liste = Object.values(await holeBewegungen());
    const knopf = l => `<button type="button" data-lauf="${l.id}" aria-pressed="false">${l.name}</button>`;
    if (!$('[data-lauf]')) $('#laeufe').insertAdjacentHTML('beforeend', '<h3>Krankheiten am Gang erkennen</h3>' + liste.filter(l => l.krankheit).map(knopf).join('')
      + '<h3>Alltag und Sport</h3>' + liste.filter(l => !l.krankheit).map(knopf).join(''));
    einpassen();
  } catch (f) { console.error(f); melde('Bewegungen konnten nicht geladen werden. Besteht eine Verbindung?', 5000); }
}
let leben = false;
$('#leben').onclick = () => { leben = !leben; $('#leben').setAttribute('aria-pressed', leben); if (!leben) puls.herz.value = puls.atem.value = 0; neu(); };

// Das Drehen läuft dem Finger nach und schwingt aus. Gerechnet nach Zeit, nicht je Bild: Sonst hinge auf langsamen
// Geräten die Ansicht Sekunden hinterher.
let bildZeit = 0;
renderer.setAnimationLoop(zeit => {
  steuerung.dampingFactor = 1 - Math.pow(.75, Math.min(100, zeit - bildZeit) / 16.7); bildZeit = zeit;
  steuerung.update();
  spiele(zeit);
  if (leben) {
    const schlag = (zeit / 850) % 1;
    puls.herz.value = Math.exp(-((schlag - .12) ** 2) / .004) + .6 * Math.exp(-((schlag - .34) ** 2) / .003);
    puls.atem.value = (1 - Math.cos(zeit / 4000 * 2 * Math.PI)) / 2;
    schmutzig = true;
  }
  fluessig(zeit);
  if (!schmutzig) return;
  schmutzig = false;
  renderer.render(szene, kamera);
});

// ---------- Drehen mit den Tasten ----------
// Pfeiltasten drehen, + und - zoomen, wie in Cube Swap
addEventListener('keydown', ev => {
  if (ev.ctrlKey || ev.metaKey || ev.altKey || /^(INPUT|SELECT|TEXTAREA)$/.test(ev.target.tagName) || ev.target.closest?.('dialog, .hb-blatt')) return;
  const pfeil = { ArrowLeft:[-1,0], ArrowRight:[1,0], ArrowUp:[0,-1], ArrowDown:[0,1] }[ev.key], zoom = { '+':.92, '=':.92, '-':1.08 }[ev.key];
  if (!pfeil && !zoom) return;
  ev.preventDefault();
  if (pfeil) { drehen.halt(); drehen.dreh(pfeil[0] * .09, pfeil[1] * .09); }
  else kamera.position.sub(steuerung.target).setLength(Math.min(steuerung.maxDistance, Math.max(steuerung.minDistance, kamera.position.distanceTo(steuerung.target) * zoom))).add(steuerung.target);
  steuerung.update(); neu();
});

// ---------- Link von außen ----------
// #s=skeletal-system/femur zeigt das Teil zu einem Eintrag der Lern-App (modelle/verweise.json aus build/verweise.mjs)
let verweise, sprung = 0;
async function vonLink(ev) {
  const roh = location.hash.match(/^#s=(.+)$/)?.[1];
  if (!roh) { // ein leeres # zeigt wieder den Anfang: das ganze Skelett, nichts gewählt
    const n = ++sprung; if (!ev) return;
    puzzle.ende(); waehle(null); verlasse(); modus(null); schliesseBlaetter(); groesse(); weg.clear(); nur = null; filtereAlle();
    await Promise.all(EBENEN.map(([id]) => zeige(id, id === 'skelett')));
    return n === sprung ? blick() : undefined;
  }
  let key = roh; try { key = decodeURIComponent(roh); } catch {}
  return zeigeEintrag(key);
}
async function zeigeEintrag(key) {
  if (puzzle.spielt) {
    const liste = await (verweise ??= json('verweise.json')).catch(() => null);
    const wo = liste && Object.hasOwn(liste, key) && liste[key][1];
    if (wo && puzzle.vonAussen(new Set(Object.entries(wo).flatMap(([id, nrn]) => nrn.map(n => id + n))))) return;
  }
  puzzle.ende();
  const n = ++sprung; let liste; try { liste = await (verweise ??= json('verweise.json')); }
  catch (f) { console.error(f); verweise = null; return melde('Konnte nicht laden. Besteht eine Verbindung?', 5000); }
  if (n !== sprung) return;
  waehle(null);
  if (!Object.hasOwn(liste, key)) return melde('Dazu gibt es noch nichts im 3D-Modell.', 5000);
  const [name, wo, , gang] = liste[key];
  if (gang) return zeigeGang(n, gang);
  verlasse(); modus(null); schliesseBlaetter(); groesse();
  // Das Skelett bleibt als Orientierung, sonst nur, was zum Ziel gehört
  await Promise.all(EBENEN.map(([id]) => zeige(id, id in wo || id === 'skelett')));
  if (n !== sprung) return;
  const teile = Object.entries(wo).sort((a, b) => b[1].length - a[1].length)
    .flatMap(([id, nrn]) => ebenen[id].mesh ? nrn.map(nr => ({ e:ebenen[id], nr })) : []);
  if (!teile.length) return; // nicht geladen, zeige() hat es gemeldet
  weg.clear(); nur = null; filtereAlle();
  waehle(teile[0].e, teile[0].nr, teile, name); imKasten(key); vonAussen = true;
  rahme([.15, 0, vonHinten(teile) ? -1 : 1]);
}
// Eine Krankheit mit Gangbild: Das Skelett geht es vor; die Liste unter „Bewegen“ steht dabei offen
async function zeigeGang(n, id) {
  verlasse(); modus(null); schliesseBlaetter(); groesse(); weg.clear(); nur = null; filtereAlle();
  await Promise.all(EBENEN.map(([e]) => zeige(e, e === 'skelett')));
  if (n !== sprung) return;
  if ($('#bewegen').hidden) $('.leiste [data-blatt="bewegen"]').click();
  await zeigeLaeufe();
  const l = (await holeBewegungen())[id];
  if (n !== sprung || !l) return;
  modus(l); imKasten(l.krankheit.eintraege[0]);
}
// Die gewählten Teile zwischen Kopfzeile und Infokarte einpassen
function rahme(richtung) {
  const kasten = kastenVon(gewaehlt), g = kasten.getSize(new THREE.Vector3()), m = kasten.getCenter(new THREE.Vector3());
  const H = renderer.domElement.clientHeight, oben = kleinDrin() || nurBild() ? 6 : 60, unten = $(breit.matches && !kleinDrin() && !nurBild() ? '.leiste' : '#karte').getBoundingClientRect().top - 10;
  const hoehe = Math.max(26, 1.5 * Math.max(g.y * H / Math.max(120, unten - oben), g.x / kamera.aspect));
  m.y -= (H / 2 - (oben + unten) / 2) / H * hoehe;
  blick(richtung, m.toArray(), hoehe / (2 * Math.tan(rad(16))) + g.z / 2);
}
// Liegen die Teile hinter den Knochen derselben Stelle, zeigt der Blick von hinten mehr.
function vonHinten(teile) {
  let hinten = 0;
  for (const { e, nr } of teile) {
    const b = e.teile[nr].box, z = (b.min.z + b.max.z) / 2, um = new THREE.Box3();
    for (const t of ebenen.skelett.teile ?? []) if (t.box.min.x < b.max.x && t.box.max.x > b.min.x && t.box.min.y < b.max.y && t.box.max.y > b.min.y) um.union(t.box);
    if (!um.isEmpty()) hinten += Math.sign((um.min.z + um.max.z) / 2 - .1 * (um.max.z - um.min.z) - z);
  }
  return hinten > 0;
}
// Rückweg: Steckt HumanMed in einer anderen Seite (Konsole), erfährt sie, welcher Eintrag zum angetippten Teil gehört.
const DRIN = parent !== window, anSeite = (method, params = {}) => { if (DRIN) parent.postMessage({ jsonrpc:'2.0', method, params }, '*'); };
let rueck; // Kennung des Teils → Eintrag
// Allein führt der Knopf oben in die Konsole, mit dem gewählten Eintrag (dort VERTRAG.md, „Gemeinsame Bedienung“).
const imKasten = key => { $('#kKasten').hidden = DRIN; $('#kKasten').href = 'https://holgerbuick.github.io/baukasten/?apps=humanmed' + (key ? '#' + key : ''); };
imKasten();
async function eintraege() {
  try { verweise ??= json('verweise.json'); return rueck ??= new Map(Object.entries(await verweise).flatMap(([key, [, wo, eigene = wo]]) => Object.entries(eigene).flatMap(([id, l]) => l.map(x => [id + x, key])))); }
  catch (f) { console.error(f); verweise = null; return new Map(); }
}
async function sagWeiter(e, nr) {
  const n = ++sprung;
  await eintraege(); if (!rueck) return;
  if (n !== sprung) return; // inzwischen etwas anderes
  const key = rueck.get(kennung(e, nr));
  if (!DRIN) return imKasten(key);
  if (!key) return melde('Dazu gibt es noch keinen Text.');
  sagKey(key);
}
function sagKey(key) {
  if (!DRIN) return;
  history.replaceState(null, '', '#s=' + key); // sonst bliebe ein späterer Link auf das vorige Teil ohne Wirkung
  anSeite('gewaehlt', { id:key });
}
addEventListener('hashchange', vonLink);
let warKlein = kleinDrin();
addEventListener('resize', () => {
  if (warKlein === kleinDrin()) return;
  warKlein = kleinDrin(); if (gewaehlt && vonAussen) rahme(kamera.position.clone().sub(steuerung.target).toArray());
});

// ---------- Vollbild: nur der Körper, keine Knöpfe ----------
// Das iPhone kennt kein Vollbild für Webseiten; dort verschwinden nur die Knöpfe.
function bildAllein(an) {
  if (an === nurBild()) return;
  document.documentElement.classList.toggle('nur-bild', an); neuEinpassen();
  if (an) document.documentElement.requestFullscreen?.()?.catch(() => {});
  else if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
}
$('#vollbild').onclick = () => bildAllein(true);
$('#vollbildZu').onclick = () => bildAllein(false);
addEventListener('fullscreenchange', () => { if (!document.fullscreenElement) bildAllein(false); });
addEventListener('keydown', ev => { if (ev.key === 'Escape') bildAllein(false); });

// ---------- Ohne Netz (Installieren, Herunterladen und Teilen macht menue.js) ----------
// ✕ oben rechts schließt ein Fenster wie sein Knopf unten in der Leiste
addEventListener('click', ev => { const z = ev.target.closest('[data-zu]'); if (z) $(`.leiste [data-blatt="${z.dataset.zu}"]`).click(); });
document.querySelectorAll('[data-blatt]').forEach(b => b.onclick = () => {
  const blatt = $('#' + b.dataset.blatt), auf = blatt.hidden;
  schliesseBlaetter(); if (auf && blatt.id === 'bewegen') verlasse();
  if (auf && blatt.id !== 'menue') puzzle.ende();
  blatt.hidden = !auf;
  if (!DRIN) { if (auf) waehle(null); } else $('#karte').hidden = auf || !gewaehlt; // in der Konsole bleibt die Markierung, nur die Karte macht Platz
  $('#ort').hidden = !ort || auf;
  document.querySelectorAll(`[data-blatt="${b.dataset.blatt}"]`).forEach(x => x.setAttribute('aria-expanded', auf));
  if (auf && blatt.id === 'bewegen') zeigeLaeufe();
  einpassen();
});
if (!EINGEBETTET && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js');
  // alles im Hintergrund in den Speicher holen, damit die App ohne Netz läuft
  navigator.serviceWorker.ready.then(() => setTimeout(async () => {
    const alle = [...EBENEN.map(([id]) => id + '.bin'), 'namen.json', 'verweise.json', 'suchworte.json', 'gaenge.json', 'bahnen.json', 'bewegungen.bin'].map(f => 'modelle/' + f);
    // die umgebende Seite erfährt, wie viel schon wirklich im Speicher liegt
    for (const [i, f] of alle.entries()) {
      await fetch(f, FRISCH).then(a => a.arrayBuffer()).catch(() => {});
      let da; for (let n = 0; n < 20 && !(da = await caches.match(f)); n++) await new Promise(ja => setTimeout(ja, 100));
      if (!da) return anSeite('offline', { fehler:true });
      anSeite('offline', { fertig:i + 1, gesamt:alle.length });
    }
  }, 4000));
}

// ---------- Puzzle (puzzle.js) ----------
puzzle = bauePuzzle({ szene, kamera, renderer, steuerung, drehen, ebenen, EBENEN, ORTE, gehoert, lade, zeige, filtereAlle, deckkraft, groesse, blick, neu, melde, titel, vonHinten, glasAn, treffer,
  // Im Puzzle Angetipptes an die anderen Apps: eine Kennung oder Teile [Ebene, Nummer]
  sage:async was => { if (!DRIN) return; const m = await eintraege(); const key = typeof was[0] === 'string' ? was[0] : was.map(([id, nr]) => ebenen[id] && m.get(kennung(ebenen[id], nr))).find(Boolean); if (key) sagKey(key); },
  verweise:() => verweise ??= json('verweise.json').catch(f => { verweise = null; throw f; }),
  keys:async paare => { const m = await eintraege(); return [...new Set(paare.map(([id, nr]) => m.get(kennung(ebenen[id], nr))).filter(Boolean))]; } });
$('#puzzleKnopf').onclick = () => {
  if (!$('#puzzle').hidden) return $('#pZu').click();
  waehle(null); verlasse(); modus(null); schliesseBlaetter(); weg.clear(); nur = null; filtereAlle();
  puzzle.oeffne(); einpassen();
};

// ---------- Start ----------
blick();
await zeige('skelett', true);
await vonLink();
$('#laden').hidden = true;
// Mitten im Spiel geschlossen: Auf dem Startbild (menue.js) heißt „Weitermachen“ dann dort weiter
if (puzzle.offen && window.hbStart?.offen) window.hbStart.mehr({ weiter: () => $('#puzzleKnopf').click(), neu: () => puzzle.ende() });
else if (puzzle.offen && !location.hash) $('#puzzleKnopf').click();
anSeite('bereit', { koerper:true });
window.humanmed = { bahnen, ORTE, gehoert, oeffne, verlasse, zeigeSzene, vonLink, get ort() { return ort; }, get gewaehlt() { return gewaehlt; }, steuerung, deck, zeige, blick, ebenen, treffer, waehle, stelle, haltung, knochen, get lauf() { return lauf; }, get grob() { return grob; }, puzzle, setzeStand:x => { $('#stand').value = x * 1000; $('#stand').oninput({ target:$('#stand') }); } };
