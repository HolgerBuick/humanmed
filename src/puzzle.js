// Puzzle: Teile des Körpers aus einer Liste an ihren Platz ziehen.
// Mann: die Teile des Modells selbst, grob (je Körperabschnitt) oder fein (jeder Knochen, Nerv, jede Ader).
// Frau: eigenes Modell (frau/koerper.glb), nur grob.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { name as frauName } from './frau-namen.js';

const $ = s => document.querySelector(s);
const PUZZLE_EBENEN = [['skelett','Knochen'],['muskeln','Muskeln'],['kreislauf','Adern'],['nerven','Nerven'],['organe','Organe'],['lymphe','Lymphe'],['baender','Bänder']];
const FRAU_GRUPPEN = { skelett:'skeleton', muskeln:'muscles', kreislauf:'vessels', nerven:'nerves', organe:'organs' };
const ABSCHNITT = ['Becken','Rumpf','Brust','Kopf und Hals','Oberarm','Unterarm','Hand','Oberarm','Unterarm','Hand','Oberschenkel','Unterschenkel','Fuß','Oberschenkel','Unterschenkel','Fuß'];
const EBENE_GROB = { skelett:'Knochen', muskeln:'Muskeln', kreislauf:'Adern', nerven:'Nerven', lymphe:'Lymphbahnen', baender:'Bänder' };
const ORGANE = [[/lung|bronch|trachea|epiglott/i,'Lunge und Luftwege'], [/liver|bile|gallbladder/i,'Leber und Gallenwege'], [/pancrea/i,'Bauchspeicheldrüse'],
  [/stomach|oesoph/i,'Magen und Speiseröhre'], [/colon|jejun|duoden|append|taenia/i,'Darm'], [/kidney|renal|ureter|urethra|urinary/i,'Nieren und Harnwege'],
  [/testis|penis|epididym|ductus def|ejac|seminal|prostate|corpus/i,'Geschlechtsorgane'], [/tongue|palate|pharynx|gingiva|nasal|parotid|submandibular|sublingual/i,'Mund, Nase und Rachen'],
  [/.*/,'Hormondrüsen']];
const KNOCHEN = [[/incisor|canine|molar/i,'Zähne'], [/rib|costal/i,'Rippen', true], [/sternum|xiphoid/i,'Brustbein'], [/vertebra c|atlas|axis/i,'Halswirbelsäule'],
  [/vertebra t/i,'Brustwirbelsäule'], [/vertebra l/i,'Lendenwirbelsäule'], [/sacrum|coccyx|hip bone/i,'Becken'], [/clavicle/i,'Schlüsselbein', true], [/scapula/i,'Schulterblatt', true]];
const WORT = s => s === 'l' ? 'links' : s === 'r' ? 'rechts' : '';

export function bauePuzzle(app) {
  const { szene, kamera, renderer, steuerung, ebenen } = app;
  let wahl = { wer:'mann', ort:'hand', fein:true, schwer:false, ebenen:['skelett'] }, stände = {};
  try { const g = JSON.parse(localStorage.getItem('humanmed-puzzle')); if (g) { Object.assign(wahl, g.wahl); stände = g.stände ?? {}; } } catch {}
  let lauf = null, zug = null, sel = null, frauModell = null, start = 0;
  const gruppe = new THREE.Group(), schatten = new THREE.Group(); szene.add(gruppe, schatten);
  const merke = () => {
    if (lauf) stände[lauf.schluessel] = lauf.teile.filter(p => p.da).map(p => p.id);
    try { localStorage.setItem('humanmed-puzzle', JSON.stringify({ wahl, stände })); } catch {}
  };

  // ---------- Feld ----------
  const feld = $('#puzzle');
  const knopf = (attr, wert, text, an) => `<button type="button" data-${attr}="${wert}" aria-pressed="${an}">${text}</button>`;
  $('#pOrt').innerHTML = '<option value="">Ganzer Mensch</option>' + app.ORTE.map(o => `<option value="${o.id}">${o.name}</option>`).join('');
  function zeigeWahl() {
    const frau = wahl.wer === 'frau';
    $('#pWer').innerHTML = knopf('wer','mann','Mann',!frau) + knopf('wer','frau','Frau',frau);
    $('#pNurMann').hidden = frau; $('#pFrauText').hidden = !frau;
    $('#pOrt').value = wahl.ort;
    $('#pFein').innerHTML = knopf('fein',0,'Grob',!wahl.fein) + knopf('fein',1,'Fein: jedes einzelne Teil',wahl.fein);
    $('#pEbenen').innerHTML = PUZZLE_EBENEN.filter(([id]) => !frau || FRAU_GRUPPEN[id]).map(([id, n]) => knopf('pe',id,n,wahl.ebenen.includes(id))).join('');
    $('#pSchwer').setAttribute('aria-pressed', wahl.schwer);
  }
  $('#pWahl').onclick = ev => {
    const d = ev.target.closest('button')?.dataset; if (!d) return;
    if (d.wer) wahl.wer = d.wer;
    if (d.fein) wahl.fein = d.fein === '1';
    if (d.pe) wahl.ebenen = wahl.ebenen.includes(d.pe) ? wahl.ebenen.filter(x => x !== d.pe) : [...wahl.ebenen, d.pe];
    if (ev.target.closest('#pSchwer')) wahl.schwer = !wahl.schwer;
    merke(); zeigeWahl();
  };
  $('#pOrt').onchange = ev => { wahl.ort = ev.target.value; merke(); };
  function ansicht(spielt) { $('#pWahl').hidden = spielt; $('#pSpiel').hidden = !spielt; feld.classList.toggle('spielt', spielt); }

  // ---------- Teile ----------
  const innen = new Map(); // je Ebene: Ecken der Dreiecke je Teil
  function dreiecke(e) {
    if (!innen.has(e.id)) {
      const teil = e.mesh.geometry.attributes.teil.array, index = e.mesh.geometry.index.array, l = e.teile.map(() => []);
      for (let i = 0; i < index.length; i++) l[teil[index[i]]].push(index[i]);
      innen.set(e.id, l);
    }
    return innen.get(e.id);
  }
  // Ein loses Teil ist ein eigenes, starres Netz um seine Mitte: so lässt es sich frei bewegen und drehen
  function netz(e, nrn, mitte) {
    const a = e.mesh.geometry.attributes, neuNr = new Map(), pos = [], farbe = [], index = [], l = dreiecke(e);
    for (const nr of nrn) for (const v of l[nr]) {
      let n = neuNr.get(v);
      if (n === undefined) { n = neuNr.size; neuNr.set(v, n); pos.push(a.position.getX(v) - mitte.x, a.position.getY(v) - mitte.y, a.position.getZ(v) - mitte.z); farbe.push(a.color.getX(v), a.color.getY(v), a.color.getZ(v)); }
      index.push(n);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(farbe, 3));
    g.setIndex(index); g.computeVertexNormals();
    return new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors:true, roughness:.62, side:THREE.DoubleSide }));
  }
  function grobName(id, t) {
    if (id === 'organe') return [ORGANE.find(([r]) => r.test(t.en))[1], ''];
    const s = WORT(t.s), abschnitt = ABSCHNITT[t.gelenk];
    if (id === 'skelett') {
      const k = KNOCHEN.find(([r]) => r.test(t.en));
      if (k) return [k[1], k[2] ? s : ''];
      if (t.gelenk === 3) return ['Schädel', ''];
      return [t.gelenk < 3 ? abschnitt + 'knochen' : 'Knochen ' + abschnitt, t.gelenk > 3 ? s : ''];
    }
    return [`${EBENE_GROB[id]} ${abschnitt}`, s];
  }
  async function mannTeile() {
    const def = app.ORTE.find(o => o.id === wahl.ort) ?? { box:[[-999,-999,-999],[999,999,999]] };
    const teile = new Map(), basis = wahl.ebenen.includes('skelett') ? 'haut' : 'skelett';
    await Promise.all([...wahl.ebenen, basis].map(id => app.lade(id)));
    const bereich = new THREE.Box3(new THREE.Vector3(...def.box[0]), new THREE.Vector3(...def.box[1])), mitte = new THREE.Vector3();
    const drin = (id, t) => app.gehoert(def, 1, { teile:{ [id]:true } }, id, t) && bereich.containsPoint(t.box.getCenter(mitte));
    for (const id of wahl.ebenen) {
      const e = ebenen[id];
      for (const t of e.teile) {
        if (!drin(id, t)) continue;
        const [n, s] = wahl.fein ? [app.titel(t), WORT(t.s)] : grobName(id, t);
        const schluessel = `${id}|${n}|${s}`;
        let p = teile.get(schluessel);
        if (!p) teile.set(schluessel, p = { id:schluessel, ebene:id, name:n + (s ? ` ${s}` : ''), stamm:n, s, latein:wahl.fein && t.la !== n ? t.la : '', nrn:[], box:new THREE.Box3() });
        p.nrn.push(t.nr); p.box.union(t.box);
      }
    }
    for (const p of teile.values()) { p.home = p.box.getCenter(new THREE.Vector3()); p.baue = () => netz(ebenen[p.ebene], p.nrn, p.home); }
    const da = new Set(); // Kennungen, die im Körper selbst zu sehen sind
    const grund = ebenen[basis].teile.filter(t => drin(basis, t) || (basis === 'haut' && !wahl.ort));
    for (const t of basis === 'haut' ? ebenen.haut.teile : grund) if (basis === 'haut' || drin(basis, t)) da.add(basis + t.nr);
    return { teile:[...teile.values()], da, basis };
  }
  async function frauTeile() {
    frauModell ??= new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync('frau/koerper.glb').catch(f => { frauModell = null; throw f; });
    const wurzel = (await frauModell).scene; wurzel.updateMatrixWorld(true);
    // Das Modell ist in Metern, HumanMed rechnet in Zentimetern
    const zuCm = new THREE.Matrix4().makeScale(100, 100, 100);
    const kopie = (o, material) => {
      const m = new THREE.Group();
      o.traverse(x => { if (!x.isMesh) return; const k = new THREE.Mesh(x.geometry, material(x)); zuCm.clone().multiply(x.matrixWorld).decompose(k.position, k.quaternion, k.scale); m.add(k); });
      return m;
    };
    const fest = x => new THREE.MeshStandardMaterial({ color:x.material.color, vertexColors:!!x.geometry.attributes.color, roughness:.65, side:THREE.DoubleSide });
    const teile = [], grund = new THREE.Group(), farben = { skelett:'#e8dcc0', muskeln:'#b5443c', kreislauf:'#d0342c', nerven:'#e9c23c', organe:'#b4606e' };
    for (const [id, g] of Object.entries(FRAU_GRUPPEN)) {
      const basis = id === 'skelett' && !wahl.ebenen.includes('skelett');
      if (!wahl.ebenen.includes(id) && !basis) continue;
      for (const node of wurzel.getObjectByName(g).children) {
        const n = frauName(node.name); if (!n) continue;
        const ton = node.name.startsWith('veins') || node.name.startsWith('vena') ? '#4a72c4' : farben[id];
        const material = () => new THREE.MeshStandardMaterial({ color:ton, roughness:.65, side:THREE.DoubleSide });
        const ganz = kopie(node, material);
        if (basis) { grund.add(ganz); continue; }
        const box = new THREE.Box3().setFromObject(ganz), home = box.getCenter(new THREE.Vector3());
        teile.push({ id:node.name, ebene:id, name:n[0], stamm:n[0].replace(/ (links|rechts)$/, ''), s:/ links$/.test(n[0]) ? 'links' : / rechts$/.test(n[0]) ? 'rechts' : '', latein:n[1], home, box,
          baue:() => { const m = kopie(node, material); for (const k of m.children) k.position.sub(home); return m; } });
      }
    }
    const haut = kopie(wurzel.getObjectByName('skin'), () => new THREE.MeshBasicMaterial({ color:'#8fb4d8', transparent:true, opacity:.09, depthWrite:false }));
    grund.add(haut);
    return { teile, grund };
  }

  // ---------- Spiel ----------
  async function beginne() {
    if (!wahl.ebenen.filter(id => wahl.wer === 'mann' || FRAU_GRUPPEN[id]).length) return app.melde('Wähle mindestens eine Ebene.');
    const nr = ++start; $('#pStart').classList.add('laedt');
    let neu;
    try { neu = wahl.wer === 'frau' ? await frauTeile() : await mannTeile(); }
    catch (f) { console.error(f); return app.melde('Konnte nicht laden. Besteht eine Verbindung?', 5000); }
    finally { $('#pStart').classList.remove('laedt'); }
    if (nr !== start || feld.hidden) return;
    if (!neu.teile.length) return app.melde('In diesem Bereich gibt es dazu keine Teile.');
    zu = neu.grund ? new Set() : new Set(neu.da); lauf = neu; lauf.schluessel = [wahl.wer, wahl.wer === 'mann' ? [wahl.ort, +wahl.fein] : '', [...wahl.ebenen].sort()].join(':');
    // gemischt, gleiche Reihenfolge ist nicht wichtig
    for (let i = lauf.teile.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [lauf.teile[i], lauf.teile[j]] = [lauf.teile[j], lauf.teile[i]]; }
    const schon = new Set(stände[lauf.schluessel]);
    for (const p of lauf.teile) p.da = schon.has(p.id);
    if (lauf.teile.every(p => p.da)) for (const p of lauf.teile) p.da = false;
    await zeigeKoerper();
    if (nr !== start || !lauf) return;
    if (lauf.grund) gruppe.add(lauf.grund);
    for (const p of lauf.teile) if (p.da) stelleHin(p);
    ansicht(true); liste(); app.groesse(); rahme(); app.neu();
    app.melde(matchMedia('(pointer:coarse)').matches ? 'Teil antippen, dann an seinen Platz ziehen.' : 'Teil aus der Liste an seinen Platz ziehen.', 5000);
  }
  async function zeigeKoerper() {
    const an = lauf.grund ? [] : [...wahl.ebenen, lauf.basis];
    await Promise.all(app.EBENEN.map(([id]) => app.zeige(id, an.includes(id))));
    app.filtereAlle(); Object.values(ebenen).forEach(e => e.mesh && app.deckkraft(e));
  }
  function rahme() {
    const kasten = new THREE.Box3(); for (const p of lauf.teile) kasten.union(p.box);
    const g = kasten.getSize(new THREE.Vector3()), m = kasten.getCenter(new THREE.Vector3());
    lauf.kasten = kasten;
    // rechts daneben bleibt Platz für das lose Teil
    lauf.rahmen = { hoch:Math.max(14, g.y * 1.12), breit:Math.max(14, g.x * 1.7), tief:g.z / 2, mitte:m.toArray() };
    app.blick([0,0,1]);
  }
  // Ist ein Teil eingesetzt, zeigt es der Körper selbst (Mann) oder sein Netz am Platz (Frau)
  function stelleHin(p) {
    if (p.netz) { gruppe.remove(p.netz); p.netz = null; }
    if (lauf.grund) { p.netz = p.baue(); p.netz.position.copy(p.home); gruppe.add(p.netz); }
  }
  const sichtbar = () => new Set(lauf.teile.filter(p => p.da && p.nrn).flatMap(p => p.nrn.map(n => p.ebene + n)));
  let zu = null; // Kennungen, die der Körper zeigt
  function liste() {
    zu = lauf.grund ? new Set() : new Set([...lauf.da, ...sichtbar()]);
    app.filtereAlle();
    const l = $('#pListe'), oben = l.scrollTop, offen = lauf.teile.filter(p => !p.da);
    l.textContent = '';
    for (const p of offen) {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'pTeil' + (p === sel ? ' gewaehlt' : ''); b.textContent = p.name;
      if (p.latein) { const s = document.createElement('small'); s.textContent = p.latein; b.append(s); }
      b.onpointerdown = ev => vonListe(ev, p); b.onclick = ev => { if (ev.detail === 0) nimm(p); }; // Tastatur
      l.append(b); p.knopf = b;
    }
    l.scrollTop = oben;
    if (!offen.length) l.innerHTML = '<p>Geschafft! Alle Teile sind an ihrem Platz.</p>';
    $('#pStand').textContent = `${lauf.teile.length - offen.length} / ${lauf.teile.length}`;
    $('#pDrehen').hidden = !(wahl.schwer && sel);
  }
  function zeigeSchatten(p) {
    schatten.clear();
    if (p) {
      const m = p.baue(); m.position.copy(p.home);
      m.traverse(o => { if (o.isMesh) { o.material = new THREE.MeshBasicMaterial({ color:'#4fd1c5', transparent:true, opacity:.32, depthTest:false, depthWrite:false }); o.renderOrder = 20; } });
      schatten.add(m);
    }
    app.neu();
  }
  // Teil neben den Körper holen
  function hole(p) {
    for (const q of lauf.teile) if (q !== p && q.netz && !q.da) { gruppe.remove(q.netz); q.netz = null; } // immer nur ein loses Teil
    if (p.netz) return;
    p.netz = p.baue(); gruppe.add(p.netz);
    const k = lauf.kasten, m = k.getCenter(new THREE.Vector3()), rechts = new THREE.Vector3().setFromMatrixColumn(kamera.matrixWorld, 0);
    const halb = kamera.position.distanceTo(steuerung.target) * Math.tan(THREE.MathUtils.degToRad(16)) * kamera.aspect;
    // neben den Körper, aber ganz im Bild
    const halbesTeil = p.box.getSize(new THREE.Vector3()).x / 2;
    p.netz.position.copy(m).addScaledVector(rechts, Math.max(0, Math.min(halb * .82 - halbesTeil, k.getSize(new THREE.Vector3()).x / 2 + halbesTeil + 2)));
    if (wahl.schwer) {
      const achse = new THREE.Vector3().setComponent(Math.random() * 3 | 0, 1);
      p.netz.quaternion.setFromAxisAngle(achse, (1 + (Math.random() * 3 | 0)) * Math.PI / 2);
    }
  }
  function waehle(p) {
    sel = p; zeigeSchatten(null);
    lauf.teile.forEach(q => q.knopf?.classList.toggle('gewaehlt', q === p));
    $('#pDrehen').hidden = !(wahl.schwer && p);
  }
  function nimm(p) { hole(p); waehle(p); app.neu(); app.melde(wahl.schwer ? `${p.name}: erst richtig drehen, dann an den Platz ziehen.` : `${p.name}: jetzt an den Platz ziehen.`); }

  // ---------- Ziehen ----------
  const strahl = new THREE.Raycaster();
  const ndc = (x, y) => { const r = renderer.domElement.getBoundingClientRect(); return new THREE.Vector2((x - r.left) / r.width * 2 - 1, -(y - r.top) / r.height * 2 + 1); };
  const bild = v => { const r = renderer.domElement.getBoundingClientRect(), q = v.clone().project(kamera); return { x:(q.x + 1) / 2 * r.width + r.left, y:(1 - q.y) / 2 * r.height + r.top }; };
  // gezogen wird parallel zum Bildschirm, in der Tiefe des Ziels
  function schiebe(p, x, y) {
    const ebene = new THREE.Plane().setFromNormalAndCoplanarPoint(kamera.getWorldDirection(new THREE.Vector3()), p.home);
    strahl.setFromCamera(ndc(x, y), kamera);
    const hin = strahl.ray.intersectPlane(ebene, new THREE.Vector3()); if (hin) p.netz.position.copy(hin);
    app.neu();
  }
  const nah = (p, ziel, r) => { const a = bild(p.netz.position), b = bild(ziel); return Math.hypot(a.x - b.x, a.y - b.y) < r; };
  const gerade = p => p.netz.quaternion.angleTo(new THREE.Quaternion()) < .1;
  function ziehe(p, ev, dx, dy) {
    zug = { p, id:ev.pointerId, dx, dy, r:ev.pointerType === 'mouse' ? 28 : 40, x:ev.clientX, y:ev.clientY, bewegt:false };
    steuerung.enabled = false; waehle(p); if (!wahl.schwer) zeigeSchatten(p);
  }
  function vonListe(ev, p) {
    if (ev.button > 0) return;
    if (ev.pointerType !== 'mouse') { ev.currentTarget.onclick = () => nimm(p); return; } // auf dem Handy rollt die Liste; antippen holt das Teil
    const x = ev.clientX, y = ev.clientY;
    const weg = () => { removeEventListener('pointermove', mit); removeEventListener('pointerup', los); };
    const mit = e => {
      if (document.elementFromPoint(e.clientX, e.clientY) !== renderer.domElement) return;
      weg(); hole(p); ziehe(p, e, 0, 0); zug.bewegt = true; schiebe(p, e.clientX, e.clientY);
    };
    const los = e => { weg(); if (Math.hypot(e.clientX - x, e.clientY - y) < 8) nimm(p); };
    addEventListener('pointermove', mit); addEventListener('pointerup', los);
  }
  // Vor OrbitControls: Wer das lose Teil anfasst, dreht nicht den Körper
  addEventListener('pointerdown', ev => {
    if (!lauf || zug || ev.target !== renderer.domElement || !ev.isPrimary || ev.button > 0) return;
    const p = lauf.teile.find(q => q.netz && !q.da); if (!p) return;
    strahl.setFromCamera(ndc(ev.clientX, ev.clientY), kamera);
    const s = bild(p.netz.position);
    if (!strahl.intersectObject(p.netz, true).length && Math.hypot(s.x - ev.clientX, s.y - ev.clientY) > 32) return;
    ev.stopPropagation(); ziehe(p, ev, s.x - ev.clientX, s.y - ev.clientY);
  }, true);
  addEventListener('pointermove', ev => {
    if (!zug || ev.pointerId !== zug.id) return;
    if (Math.hypot(ev.clientX - zug.x, ev.clientY - zug.y) > 4) zug.bewegt = true;
    if (zug.bewegt) schiebe(zug.p, ev.clientX + zug.dx, ev.clientY + zug.dy);
  });
  const lass = ev => {
    if (!zug || ev.pointerId !== zug.id) return;
    const { p, bewegt, r } = zug; zug = null; steuerung.enabled = true; zeigeSchatten(null);
    if (!bewegt || ev.type !== 'pointerup') return;
    if (nah(p, p.home, r)) return gerade(p) ? setze(p, `✓ ${p.name}`) : app.melde('Richtiger Ort, aber noch verdreht.');
    if (p.s && lauf.teile.some(q => q !== p && q.stamm === p.stamm && q.s && nah(p, q.home, r))) app.melde('Fast! Das ist die Gegenseite. Links und rechts gelten aus Sicht des Körpers.', 4000);
  };
  addEventListener('pointerup', lass); addEventListener('pointercancel', lass);
  function setze(p, text) {
    p.da = true; sel = null; stelleHin(p); merke(); liste();
    app.melde(lauf.teile.every(q => q.da) ? 'Geschafft! Alle Teile sind an ihrem Platz.' : text); app.neu();
  }

  // ---------- Knöpfe ----------
  $('#pStart').onclick = beginne;
  $('#pTipp').onclick = () => { if (!sel) return app.melde('Wähle zuerst ein Teil aus.'); zeigeSchatten(sel); app.melde(`Hier gehört „${sel.name}“ hin.`); setTimeout(() => { if (!zug) zeigeSchatten(null); }, 1800); };
  $('#pEin').onclick = () => sel ? setze(sel, `Eingesetzt: ${sel.name}`) : app.melde('Wähle zuerst ein Teil aus.');
  $('#pNeu').onclick = () => { delete stände[lauf.schluessel]; for (const p of lauf.teile) { p.da = false; if (p.netz) { gruppe.remove(p.netz); p.netz = null; } } sel = null; zeigeSchatten(null); merke(); liste(); };
  $('#pAnders').onclick = () => { ende(true); app.groesse(); app.blick(); };
  $('#pDrehen').onclick = ev => {
    const a = ev.target.closest('button')?.dataset.achse; if (!a || !sel?.netz) return;
    const v = new THREE.Vector3().setComponent('xyz'.indexOf(a), 1);
    sel.netz.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(v, Math.PI / 2)); app.neu();
    if (gerade(sel) && nah(sel, sel.home, 30)) setze(sel, `✓ ${sel.name}`);
  };

  let vorher = null; // Ebenen vor dem Puzzle
  function oeffne() {
    vorher ??= app.EBENEN.map(([id]) => id).filter(id => ebenen[id]?.an);
    zeigeWahl(); ansicht(false); feld.hidden = false;
  }
  // bleibt: nur zurück zur Auswahl
  function ende(bleibt) {
    if (!vorher) return;
    start++; zug = sel = null; steuerung.enabled = true; schatten.clear(); gruppe.clear(); app.neu();
    const hatte = lauf; merke(); lauf = null; zu = null; ansicht(false);
    if (hatte) { app.EBENEN.forEach(([id]) => app.zeige(id, vorher.includes(id))); app.filtereAlle(); Object.values(ebenen).forEach(e => e.mesh && app.deckkraft(e)); }
    if (bleibt) return zeigeWahl();
    vorher = null; feld.hidden = true;
  }
  $('#pZu').onclick = () => { const hatte = lauf; ende(); app.groesse(); if (hatte) app.blick(); };

  return { oeffne, ende, get spielt() { return !!lauf; }, get rahmen() { return lauf?.rahmen; },
    zeigt:(id, nr) => !lauf || zu.has(id + nr), deck:id => lauf ? (id === 'haut' ? 12 : 100) : undefined,
    get lauf() { return lauf; }, bild };
}
