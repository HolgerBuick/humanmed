import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { DE } from './deutsch.js';

const $ = s => document.querySelector(s);
const EBENEN = [
  ['skelett','Skelett','#e8dcc0'], ['muskeln','Muskeln','#b5443c'], ['kreislauf','Kreislauf','#d0342c'], ['nerven','Nerven','#e9c23c'],
  ['organe','Organe','#8e3b4a'], ['lymphe','Lymphe','#5fae62'], ['baender','Bänder','#d8d0b8'], ['haut','Haut','#d8a687']];
const EINGEBETTET = window.HUMANMED_DATEN;

// ---------- Laden ----------
async function bytes(name) {
  if (EINGEBETTET) return new Blob([Uint8Array.from(atob(EINGEBETTET[name]), c => c.charCodeAt(0))]);
  const r = await fetch('modelle/' + name);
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
const kamera = new THREE.PerspectiveCamera(32, 1, 1, 3000);
const steuerung = new OrbitControls(kamera, renderer.domElement);
steuerung.enableDamping = true; steuerung.zoomToCursor = true; steuerung.minDistance = 8; steuerung.maxDistance = 900;
szene.add(new THREE.HemisphereLight('#ffffff', '#38404f', 1.7));
const licht = new THREE.DirectionalLight('#fff6ec', 1.6); licht.position.set(60, 90, 160);
kamera.add(licht); szene.add(kamera);

let schmutzig = true;
const neu = () => { schmutzig = true; };
steuerung.addEventListener('change', neu);
// Solange „Bewegen“ offen ist, endet die Bühne über dem Feld, damit man den ganzen Körper sieht.
function groesse() {
  const feld = ['#bewegen', '#durchsicht'].map($).find(f => !f.hidden);
  const h = !feld || innerWidth > 900 ? innerHeight : Math.max(220, feld.getBoundingClientRect().top - 4);
  renderer.domElement.style.height = h + 'px';
  renderer.setSize(innerWidth, h, false);
  kamera.aspect = innerWidth / h; kamera.updateProjectionMatrix(); neu();
}
addEventListener('resize', groesse); groesse();

function blick(richtung = [0,0,1], ziel, abstand) {
  // so weit weg, dass der ganze Körper zwischen Kopfzeile und Fußzeile passt
  const H = renderer.domElement.clientHeight, oben = 56, unten = H < innerHeight ? 4 : 129;
  const hoehe = Math.max(175 * H / Math.max(160, H - oben - unten), 80 / kamera.aspect);
  const d = abstand ?? hoehe / (2 * Math.tan(THREE.MathUtils.degToRad(16)));
  steuerung.target.set(...ziel ?? [0, 86 + (oben - unten) / 2 * hoehe / H, 0]);
  kamera.position.set(...richtung).normalize().multiplyScalar(d).add(steuerung.target);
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

// ---------- Ebenen ----------
const puls = { herz:{ value:0 }, atem:{ value:0 }, mitte:{ value:new THREE.Vector3(2, 128, 2) } };
const auswahlModus = { value:0 };
const ebenen = {};
let deck = {};
try { deck = JSON.parse(localStorage.getItem('humanmed-deckkraft')) || {}; } catch {}
const deckVon = id => deck[id] ?? (id === 'haut' ? 35 : 100);

function material(e) {
  const m = new THREE.MeshStandardMaterial({ vertexColors:true, roughness:.62, metalness:0, side:THREE.DoubleSide });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uStand:{ value:e.stand }, uHerz:puls.herz, uAtem:puls.atem, uMitte:puls.mitte, uWahl:auswahlModus, uEbene:{ value:e.nr } });
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>
        attribute float teil; attribute float regung; uniform sampler2D uStand; uniform float uHerz, uAtem; uniform vec3 uMitte;
        varying vec4 vStand; flat varying int vTeil;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vTeil = int(teil + .5); vStand = texelFetch(uStand, ivec2(vTeil, 0), 0);
        if (regung > 0. && regung < 1.5) transformed = uMitte + (transformed - uMitte) * (1. - .09 * uHerz);
        else if (regung > 1.5) { vec3 c = vec3(uMitte.x * .2, uMitte.y, uMitte.z * .3); transformed = c + (transformed - c) * (1. + .06 * uAtem); }`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform int uWahl, uEbene; varying vec4 vStand; flat varying int vTeil;`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
        if (vStand.r > .5) discard;`)
      .replace('#include <dithering_fragment>', `#include <dithering_fragment>
        if (vStand.g > .5) gl_FragColor = vec4(mix(gl_FragColor.rgb, vec3(.1, .85, 1.), .7), 1.);
        if (uWahl == 1) gl_FragColor = vec4(float(vTeil % 256) / 255., float(vTeil / 256) / 255., float(uEbene + 1) / 255., 1.);`);
  };
  return m;
}

async function lade(id) {
  const e = ebenen[id] ??= { id, nr:EBENEN.findIndex(x => x[0] === id), an:false };
  return e.versprechen ??= (async () => {
    const puffer = await entpacke(id + '.bin');
    const n = new DataView(puffer).getUint32(0, true);
    const kopf = JSON.parse(new TextDecoder().decode(new Uint8Array(puffer, 4, n)));
    let o = 4 + n;
    const nimm = (Typ, l) => { const a = new Typ(puffer.slice(o, o + l * Typ.BYTES_PER_ELEMENT)); o += l * Typ.BYTES_PER_ELEMENT; return a; };
    const q = nimm(Int16Array, kopf.nv*3), skin = nimm(Uint8Array, kopf.nv*3), col = nimm(Uint8Array, kopf.nv), diff = nimm(Int32Array, kopf.ni);
    const pos = new Float32Array(kopf.nv*3), farbe = new Float32Array(kopf.nv*3), si = new Uint8Array(kopf.nv*4), sw = new Uint8Array(kopf.nv*4);
    const teil = new Uint16Array(kopf.nv), regung = new Uint8Array(kopf.nv), index = new Uint32Array(kopf.ni);
    for (let i = 0; i < pos.length; i++) pos[i] = q[i] / 150;
    for (let i = 0, v = 0; i < kopf.ni; i++) index[i] = v += diff[i];
    const mitte = puls.mitte.value;
    let v = 0;
    e.teile = kopf.teile.map((t, nr) => {
      const box = new THREE.Box3(), p = new THREE.Vector3();
      for (let k = 0; k < t.v; k++, v++) {
        teil[v] = nr; box.expandByPoint(p.fromArray(pos, 3*v));
        farben[col[v]].toArray(farbe, 3*v);
        si[4*v] = skin[3*v]; si[4*v+1] = skin[3*v+1]; sw[4*v] = skin[3*v+2]; sw[4*v+1] = 255 - skin[3*v+2];
        if (id === 'kreislauf' && p.distanceTo(mitte) < 7.5) regung[v] = 1;
        if (id === 'organe' && col[v] === 11) regung[v] = 2;
      }
      return { ...t, nr, box, gelenk:skin[3*(v - t.v)] };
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
    e.stand = new THREE.DataTexture(new Uint8Array(e.teile.length * 4), e.teile.length, 1);
    e.stand.needsUpdate = true;
    e.mesh = new THREE.SkinnedMesh(geo, material(e));
    e.mesh.frustumCulled = false; e.mesh.visible = false;
    szene.add(e.mesh); e.mesh.bind(skelett, new THREE.Matrix4());
    deckkraft(e);
    return e;
  })().catch(f => { delete e.versprechen; throw f; });
}

function deckkraft(e) {
  if (!e.mesh) return;
  const a = deckVon(e.id) / 100;
  const m = e.mesh.material;
  if (m.transparent !== a < 1) m.needsUpdate = true;
  m.transparent = a < 1; m.depthWrite = a >= 1; m.opacity = a; e.mesh.renderOrder = e.id === 'haut' ? 3 : a < 1 ? 2 : 0;
  neu();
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
  if (e.mesh) { e.mesh.visible = e.an; neu(); }
  regler();
}
$('#ebenen').innerHTML = EBENEN.map(([id, name, f]) => `<button type="button" data-ebene="${id}" aria-pressed="false" style="--f:${f}"><i></i>${name}</button>`).join('');
$('#ebenen').onclick = ev => { const b = ev.target.closest('button'); if (b) zeige(b.dataset.ebene, b.getAttribute('aria-pressed') !== 'true'); };
// Deckkraft je Ebene: ein Regler für jede eingeblendete
function regler() {
  $('#deckregler').innerHTML = EBENEN.filter(([id]) => ebenen[id]?.an).map(([id, name]) =>
    `<label>${name} <output>${deckVon(id)} %</output><input type="range" data-deck="${id}" min="5" max="100" value="${deckVon(id)}"></label>`).join('')
    || '<p class="klein">Unten ein Körpersystem einschalten.</p>';
  if (!$('#durchsicht').hidden) einpassen();
}
// Bühne an die Höhe eines offenen Felds anpassen und den ganzen Körper wieder zeigen
function einpassen() {
  const vorher = renderer.domElement.clientHeight; groesse();
  if (renderer.domElement.clientHeight !== vorher) blick(kamera.position.clone().sub(steuerung.target).toArray());
}
$('#deckregler').oninput = ev => {
  const id = ev.target.dataset.deck;
  deck[id] = +ev.target.value; ev.target.previousElementSibling.textContent = deck[id] + ' %';
  if (ebenen[id]) deckkraft(ebenen[id]);
  try { localStorage.setItem('humanmed-deckkraft', JSON.stringify(deck)); } catch {}
};
document.querySelectorAll('[data-blick]').forEach(b => b.onclick = () => blick(b.dataset.blick.split(',').map(Number)));

// ---------- Auswahl ----------
const alleTeile = () => Object.values(ebenen).filter(e => e.teile);
function setze(e, nr, kanal, wert) { e.stand.image.data[4*nr + kanal] = wert ? 255 : 0; e.stand.needsUpdate = true; neu(); }
let gewaehlt = null;
const titel = t => {
  const de = DE[t.en.toLowerCase()];
  return de || t.la || t.en;
};
const seite = t => t.s === 'l' ? 'links' : t.s === 'r' ? 'rechts' : '';
function waehle(e, nr) {
  if (e) for (const id of ['bewegen','durchsicht']) if (!$('#' + id).hidden) $(`[data-blatt="${id}"]`).click();
  if (gewaehlt) setze(gewaehlt.e, gewaehlt.nr, 1, false);
  gewaehlt = e ? { e, nr } : null;
  $('#karte').hidden = !e;
  if (!e) return;
  setze(e, nr, 1, true);
  const t = e.teile[nr], h = titel(t);
  $('#kName').textContent = h + (seite(t) ? ` (${seite(t)})` : '');
  $('#kLatein').textContent = t.la && t.la !== h ? t.la : '';
  $('#kEnglisch').textContent = t.en !== h ? t.en : '';
  $('#kSystem').textContent = EBENEN[e.nr][1];
}
$('#kZu').onclick = () => waehle(null);
$('#kWeg').onclick = () => { const { e, nr } = gewaehlt; waehle(null); setze(e, nr, 0, true); $('#alles').hidden = false; };
$('#kNur').onclick = () => {
  const { e, nr } = gewaehlt;
  for (const x of alleTeile()) for (const t of x.teile) setze(x, t.nr, 0, x !== e || t.nr !== nr);
  $('#alles').hidden = false; heran(e, nr);
};
$('#kHeran').onclick = () => heran(gewaehlt.e, gewaehlt.nr);
$('#alles').onclick = () => { for (const x of alleTeile()) for (const t of x.teile) setze(x, t.nr, 0, false); $('#alles').hidden = true; };
function heran(e, nr) {
  const t = e.teile[nr], k = t.gelenk;
  const m = new THREE.Matrix4().multiplyMatrices(knochen[k].matrixWorld, skelett.boneInverses[k]);
  const c = t.box.getCenter(new THREE.Vector3()).applyMatrix4(m);
  const r = t.box.getSize(new THREE.Vector3()).length();
  const richtung = kamera.position.clone().sub(steuerung.target);
  blick(richtung.toArray(), c.toArray(), Math.max(28, r * 2.6));
}

// Antippen: Ein Pixel unter dem Finger wird mit Kennfarben statt Licht gezeichnet.
const ziel = new THREE.WebGLRenderTarget(1, 1);
function treffer(x, y) {
  const sichtbar = alleTeile().filter(e => e.mesh.visible);
  const fest = e => e.id !== 'haut' && deckVon(e.id) >= 40, hatFeste = sichtbar.some(fest);
  const vorher = sichtbar.map(e => [e.mesh.material.transparent, e.mesh.material.depthWrite, e.mesh.visible]);
  sichtbar.forEach(e => { const m = e.mesh.material; if (hatFeste && !fest(e)) e.mesh.visible = false; m.transparent = false; m.depthWrite = true; });
  auswahlModus.value = 1;
  const w = renderer.domElement.clientWidth, h = renderer.domElement.clientHeight;
  kamera.setViewOffset(w, h, x, y, 1, 1);
  renderer.setRenderTarget(ziel); renderer.setClearColor(0, 0); renderer.clear(); renderer.render(szene, kamera);
  const p = new Uint8Array(4); renderer.readRenderTargetPixels(ziel, 0, 0, 1, 1, p);
  renderer.setRenderTarget(null); kamera.clearViewOffset(); auswahlModus.value = 0;
  sichtbar.forEach((e, i) => { const m = e.mesh.material; [m.transparent, m.depthWrite, e.mesh.visible] = vorher[i]; });
  neu();
  return p[2] ? { e:ebenen[EBENEN[p[2]-1][0]], nr:p[0] + 256 * p[1] } : null;
}
let start = null, finger = 0;
renderer.domElement.addEventListener('pointerdown', ev => { finger++; start = finger === 1 ? [ev.clientX, ev.clientY, performance.now()] : null; });
addEventListener('pointercancel', () => { finger = 0; start = null; });
addEventListener('pointerup', ev => {
  finger = Math.max(0, finger - 1);
  if (!start || ev.target !== renderer.domElement) return;
  if (Math.hypot(ev.clientX - start[0], ev.clientY - start[1]) < 8 && performance.now() - start[2] < 500) {
    const t = treffer(ev.clientX, ev.clientY); waehle(t?.e, t?.nr);
  }
  start = null;
});

// ---------- Suche ----------
let register;
const falte = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
$('#suche').oninput = async () => {
  register ??= json('namen.json').then(n => Object.entries(n).flatMap(([id, l]) => l.map(([en, la, s], nr) => {
    const t = { en, la, s }; return { id, nr, t, text:falte(`${DE[en.toLowerCase()] || ''} ${la} ${en} ${seite(t)}`) };
  })));
  const liste = await register, worte = falte($('#suche').value).split(/\s+/).filter(Boolean);
  const funde = worte.join('').length < 2 ? [] : liste.filter(x => worte.every(w => x.text.includes(w)))
    .sort((a, b) => titel(a.t).length - titel(b.t).length).slice(0, 30);
  $('#funde').innerHTML = funde.map(x => `<li><button type="button" data-id="${x.id}" data-nr="${x.nr}"><b>${titel(x.t)}${seite(x.t) ? ' · ' + seite(x.t) : ''}</b><small>${x.t.en} · ${EBENEN.find(e => e[0] === x.id)[1]}</small></button></li>`).join('')
    || (worte.join('').length < 2 ? '' : '<li class="leer">Nichts gefunden</li>');
};
$('#funde').onclick = async ev => {
  const b = ev.target.closest('button'); if (!b) return;
  const { id, nr } = b.dataset;
  $('#funde').innerHTML = ''; $('#suche').value = ''; $('#suche').blur();
  await zeige(id, true);
  const e = ebenen[id]; if (!e.mesh) return;
  setze(e, +nr, 0, false); waehle(e, +nr); heran(e, +nr);
};

// ---------- Bewegen ----------
// Winkel in Grad. + beim Armheben heißt vom Körper weg bzw. nach vorn.
const REGLER = [
  ['armSeit','Arme seitlich',0,110], ['armVor','Arme nach vorn',-40,140], ['ellbogen','Ellenbogen',0,140],
  ['huefte','Hüfte',-20,100], ['knie','Knie',0,130], ['rumpfBeuge','Rumpf beugen',-15,45], ['rumpfDreh','Rumpf drehen',-35,35],
  ['kopfDreh','Kopf drehen',-70,70], ['kopfNeige','Kopf nicken',-30,35]];
const haltung = Object.fromEntries(REGLER.map(r => [r[0], 0]));
let wer = 'beide', bewegung = null, leben = false, t0 = 0;
$('#regler').innerHTML = REGLER.map(([id, name, a, b]) => `<label>${name}<input type="range" data-regler="${id}" min="${a}" max="${b}" value="0"></label>`).join('');
$('#regler').oninput = ev => { stoppe(); haltung[ev.target.dataset.regler] = +ev.target.value; stelle(); };
document.querySelectorAll('[data-wer]').forEach(b => b.onclick = () => {
  wer = b.dataset.wer; document.querySelectorAll('[data-wer]').forEach(x => x.setAttribute('aria-pressed', x === b)); stelle();
});
const rad = THREE.MathUtils.degToRad;
const linksPlus = G.xLinks > 0 ? 1 : -1;
function glied(seit, w) {
  // seit: +1 linke Körperseite, -1 rechte
  const arm = seit > 0 ? 4 : 7, bein = seit > 0 ? 10 : 13;
  knochen[arm].rotation.set(rad(-w.armVor), 0, rad(w.armSeit) * seit * linksPlus, 'ZXY');
  knochen[arm+1].rotation.x = rad(-w.ellbogen);
  knochen[bein].rotation.x = rad(-w.huefte);
  knochen[bein+1].rotation.x = rad(w.knie);
}
const NULL = { armSeit:0, armVor:0, ellbogen:0, huefte:0, knie:0 };
function stelle(links = wer === 'rechts' ? NULL : haltung, rechts = wer === 'links' ? NULL : haltung) {
  glied(1, links); glied(-1, rechts);
  knochen[1].rotation.set(rad(haltung.rumpfBeuge)/2, rad(haltung.rumpfDreh)/2, 0);
  knochen[2].rotation.copy(knochen[1].rotation);
  knochen[3].rotation.set(rad(haltung.kopfNeige), rad(haltung.kopfDreh), 0, 'YXZ');
  neu();
}
function stoppe() {
  bewegung = null; knochen[0].position.y = G.gelenke[0][1]; knochen[10].rotation.z = 0; knochen[8].rotation.set(0, 0, 0);
  document.querySelectorAll('[data-lauf]').forEach(x => x.setAttribute('aria-pressed', false));
}
function ruhe() {
  stoppe(); for (const k in haltung) haltung[k] = 0;
  document.querySelectorAll('[data-regler]').forEach(i => { i.value = 0; }); stelle();
}
$('#ruhe').onclick = ruhe;
document.querySelectorAll('[data-lauf]').forEach(b => b.onclick = () => {
  const an = b.getAttribute('aria-pressed') !== 'true';
  ruhe(); if (!an) return;
  b.setAttribute('aria-pressed', true); bewegung = b.dataset.lauf; t0 = performance.now();
});
$('#leben').onclick = () => { leben = !leben; $('#leben').setAttribute('aria-pressed', leben); if (!leben) puls.herz.value = puls.atem.value = 0; neu(); };
const laenge = (a, b) => G.gelenke[a][1] - G.gelenke[b][1];
function animiere(zeit) {
  const s = (zeit - t0) / 1000;
  if (bewegung === 'gehen') {
    const p = s * 4.6;
    const seite = phase => ({ armSeit:5, armVor:-Math.sin(phase) * 24, ellbogen:18 + Math.max(0, -Math.sin(phase)) * 20,
      huefte:Math.sin(phase) * 27, knie:8 + Math.max(0, Math.cos(phase)) * 52 });
    stelle(seite(p), seite(p + Math.PI));
    knochen[0].position.y = G.gelenke[0][1] + Math.cos(2*p) * 1.2;
  } else if (bewegung === 'winken') {
    stelle(NULL, { ...NULL, armSeit:95, armVor:10, ellbogen:0 });
    knochen[8].rotation.set(0, 0, -rad(95 + Math.sin(s*7) * 28) * linksPlus);
    knochen[3].rotation.z = rad(6) * linksPlus;
  } else if (bewegung === 'beuge') {
    const a = (1 - Math.cos(s * 1.7)) / 2;
    const w = { armSeit:4, armVor:80*a, ellbogen:0, huefte:80*a, knie:120*a };
    haltung.rumpfBeuge = 28*a; stelle(w, w); haltung.rumpfBeuge = 0;
    const ober = laenge(10, 11), unter = laenge(11, 12);
    knochen[0].position.y = G.gelenke[0][1] - ober * (1 - Math.cos(rad(80*a))) - unter * (1 - Math.cos(rad(40*a)));
  }
}

renderer.setAnimationLoop(zeit => {
  steuerung.update();
  if (bewegung) animiere(zeit);
  if (leben) {
    const schlag = (zeit / 850) % 1;
    puls.herz.value = Math.exp(-((schlag - .12) ** 2) / .004) + .6 * Math.exp(-((schlag - .34) ** 2) / .003);
    puls.atem.value = (1 - Math.cos(zeit / 4000 * 2 * Math.PI)) / 2;
    schmutzig = true;
  }
  if (bewegung) schmutzig = true;
  if (!schmutzig) return;
  schmutzig = false;
  renderer.render(szene, kamera);
});

// ---------- Menü: installieren, herunterladen, teilen ----------
document.querySelectorAll('[data-blatt]').forEach(b => b.onclick = () => {
  const blatt = $('#' + b.dataset.blatt), auf = blatt.hidden;
  document.querySelectorAll('.blatt').forEach(x => { x.hidden = true; });
  document.querySelectorAll('[data-blatt]').forEach(x => x.setAttribute('aria-expanded', false));
  blatt.hidden = !auf; if (auf) waehle(null);
  document.querySelectorAll(`[data-blatt="${b.dataset.blatt}"]`).forEach(x => x.setAttribute('aria-expanded', auf));
  einpassen();
});
const ADRESSE = 'https://holgerbuick.github.io/humanmed/';
$('#teilen').onclick = async () => {
  try {
    if (navigator.share) await navigator.share({ title:'HumanMed', text:'Der menschliche Körper in 3D', url:ADRESSE });
    else { await navigator.clipboard.writeText(ADRESSE); melde('Link kopiert'); }
  } catch (f) { if (f.name !== 'AbortError') melde(ADRESSE, 8000); }
};
let angebot;
addEventListener('beforeinstallprompt', ev => { ev.preventDefault(); angebot = ev; });
$('#installieren').onclick = async () => {
  if (angebot) { angebot.prompt(); await angebot.userChoice; angebot = null; }
  else melde(/iphone|ipad/i.test(navigator.userAgent) ? 'Unten auf „Teilen“ tippen, dann „Zum Home-Bildschirm“.' : 'Im Menü des Browsers „App installieren“ wählen.', 6000);
};
if (EINGEBETTET) { $('#installieren').hidden = true; $('#datei').hidden = true; }
else if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js');
  // alles im Hintergrund in den Speicher holen, damit die App ohne Netz läuft
  navigator.serviceWorker.ready.then(() => setTimeout(async () => {
    for (const [id] of EBENEN) await fetch(`modelle/${id}.bin`).catch(() => {});
    await fetch('modelle/namen.json').catch(() => {});
  }, 4000));
}

// ---------- Start ----------
blick();
await zeige('skelett', true);
$('#laden').hidden = true;
window.humanmed = { deck, zeige, blick, ebenen, treffer, waehle, heran, stelle, haltung };
