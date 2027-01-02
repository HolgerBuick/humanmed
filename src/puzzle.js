// Puzzle: Ein Teil nach dem anderen, zufällig gewählt, an seinen Platz ziehen.
// Das lose Teil hängt an der Kamera: Es dreht sich nicht mit, wenn man den Körper dreht.
// Erkennen (umgekehrt): Ein Teil glimmt am Körper, dazu vier Namen zur Wahl (auswahl.js).
// Spielstand: auf dem Gerät; mit dem gemeinsamen Code auf allen Geräten (stand.js aus der Konsole).
// Mann: die Teile des Modells selbst, grob (je Körperabschnitt) oder fein (jeder Knochen, Nerv, jede Ader).
// Frau: eigenes Modell (frau/koerper.glb), nur grob.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { name as frauName } from './frau-namen.js';
import { art, falsche } from './auswahl.js';
import { markiere } from './marke.js';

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
const BUECHER = { 'skeletal-system':'Skelett', 'muscular-system':'Muskeln', 'cardiovascular-system':'Herz und Kreislauf', 'nervous-system':'Nervensystem',
  'digestive-system':'Verdauung', 'respiratory-system':'Atmung', 'urinary-system':'Harnorgane', 'reproductive-system':'Geschlechtsorgane', 'endocrine-system':'Hormone',
  'immune-system':'Immunsystem', 'skin-and-senses':'Haut und Sinne' };
const lese = (k, sonst) => { try { return JSON.parse(localStorage.getItem(k)) ?? sonst; } catch { return sonst; } };
const schreibe = (k, x) => { try { localStorage.setItem(k, JSON.stringify(x)); } catch {} };
const RICHTIG = '#3ddc84', FALSCH = '#ff5a5a';
const WORT = s => s === 'l' ? 'links' : s === 'r' ? 'rechts' : '';

export function bauePuzzle(app) {
  const { szene, kamera, renderer, steuerung, ebenen } = app;
  // stand: { wahl, stände:{ schlüssel:{ t, da, weiter } }, weiter, offen }. Auf alle Geräte wandern wahl, stände und weiter (stand.js in der Konsole).
  // weiter: Der Puzzle-Knopf führt gleich ins Spiel. offen: Die App wurde mitten im Spiel geschlossen (nur dieses Gerät).
  const stand = Object.assign({ wahl:{}, stände:{}, weiter:false, offen:false }, lese('humanmed-puzzle', {}));
  delete stand.sets; delete stand.t;   // von früher
  const lernlisten = () => lese('hb:kartensets', []);   // aus „Lernen“
  const wahl = Object.assign({ art:'setzen', wer:'mann', ort:'hand', fein:true, ebenen:['skelett'] }, stand.wahl); stand.wahl = wahl;
  let lauf = null, zug = null, sel = null, frauModell = null, start = 0, liste_ = null;
  const gruppe = new THREE.Group(), schatten = new THREE.Group(), ablage = new THREE.Group(); szene.add(gruppe, schatten); kamera.add(ablage);
  const sichere = () => schreibe('humanmed-puzzle', stand);
  const merke = () => {
    if (lauf) stand.stände[lauf.schluessel] = { t:Date.now(), da:lauf.teile.filter(p => p.da).map(p => p.id), weiter:sel?.id };
    sichere();
  };

  // ---------- Auf allen Geräten (stand.js aus der Konsole) ----------
  // Kam etwas von einem anderen Gerät: neu lesen, ein laufendes Spiel nachziehen
  addEventListener('hb-stand', e => {
    if (e.detail.keys.includes('humanmed-puzzle')) {
      const neu = lese('humanmed-puzzle', {});
      Object.assign(wahl, neu.wahl); stand.weiter = !!neu.weiter; stand.stände = neu.stände ?? {};
      const da = lauf && new Set(stand.stände[lauf.schluessel]?.da);
      if (da && lauf.teile.some(p => p.da !== da.has(p.id))) { for (const p of lauf.teile) { p.da = da.has(p.id); if (p.da && !lauf.raten) stelleHin(p); } if (sel?.da && !lauf.antwort) naechstes(); else aktualisiere(); }
    }
    if (!lauf && !feld.hidden && e.detail.keys.some(k => k === 'humanmed-puzzle' || k === 'hb:kartensets')) zeigeWahl();
  });
  function zeigeCode() {
    const s = window.hbStand?.status(); $('#pOnline').hidden = !s;
    if (s) $('#pOnlineKnopf').textContent = s.zustand === 'aus' ? 'Auf allen Geräten speichern' : s.zustand === 'fehler' ? 'Auf allen Geräten: gerade nicht erreichbar' : '✓ Auf allen Geräten gespeichert';
  }
  $('#pOnlineKnopf').onclick = () => window.hbStand.oeffne();
  addEventListener('hb-stand-status', zeigeCode);

  // ---------- Feld ----------
  const feld = $('#puzzle');
  const knopf = (attr, wert, text, an) => `<button type="button" data-${attr}="${wert}" aria-pressed="${an}">${text}</button>`;
  const setVon = id => lernlisten().find(x => x.id === id);
  const schluesselVon = w => (w.art === 'raten' ? 'raten:' : '') + (w.wer === 'frau' ? ['frau', '', [...w.ebenen].sort()].join(':')
    : /^(set|buch):/.test(w.ort) ? w.ort : ['mann', [w.ort, +w.fein], [...w.ebenen].sort()].join(':'));
  function zeigeWahl() {
    const frau = wahl.wer === 'frau', raten = wahl.art === 'raten';
    $('#pArt').innerHTML = knopf('art','setzen','Einsetzen',!raten) + knopf('art','raten','Erkennen',raten);
    const gruppeVon = (name, l) => l.length ? `<optgroup label="${name}">${l.join('')}</optgroup>` : '';
    const opt = (v, n) => `<option value="${v}">${String(n).replace(/[<&]/g, ' ')}</option>`;
    $('#pOrt').innerHTML = opt('', 'Ganzer Mensch') + app.ORTE.map(o => opt(o.id, o.name)).join('')
      + gruppeVon('Meine Lernlisten', lernlisten().map(x => opt('set:' + x.id, `${x.name} (${x.ids.length})`)))
      + gruppeVon('Ganze Bücher', Object.entries(BUECHER).map(([id, n]) => opt('buch:' + id, n)));
    $('#pWer').innerHTML = knopf('wer','mann','Mann',!frau) + knopf('wer','frau','Frau',frau);
    $('#pNurMann').hidden = frau; $('#pFrauText').hidden = !frau;
    $('#pOrt').value = wahl.ort; if ($('#pOrt').selectedIndex < 0) $('#pOrt').value = wahl.ort = '';
    const karten = !frau && /^(set|buch):/.test(wahl.ort);
    $('#pFein').hidden = $('#pEbenen').hidden = karten;
    $('#pFein').innerHTML = knopf('fein',0,'Grob',!wahl.fein) + knopf('fein',1,'Fein: jedes einzelne Teil',wahl.fein);
    $('#pEbenen').innerHTML = PUZZLE_EBENEN.filter(([id]) => !frau || FRAU_GRUPPEN[id]).map(([id, n]) => knopf('pe',id,n,wahl.ebenen.includes(id))).join('');
    const alt = stand.stände[schluesselVon(wahl)];
    $('#pStart').textContent = alt?.da.length ? `Weiterspielen (${alt.da.length} ${raten ? 'erkannt' : 'eingesetzt'})` : raten ? 'Erkennen starten' : 'Puzzle starten';
    zeigeCode();
  }
  $('#pWahl').onclick = ev => {
    const b = ev.target.closest('#pArt button, #pWer button, #pFein button, #pEbenen button'); if (!b) return;
    const d = b.dataset;
    if (d.art) wahl.art = d.art;
    if (d.wer) wahl.wer = d.wer;
    if (d.fein) wahl.fein = d.fein === '1';
    if (d.pe) wahl.ebenen = wahl.ebenen.includes(d.pe) ? wahl.ebenen.filter(x => x !== d.pe) : [...wahl.ebenen, d.pe];
    merke(); zeigeWahl();
  };
  $('#pOrt').onchange = ev => { wahl.ort = ev.target.value; merke(); zeigeWahl(); };
  function ansicht(spielt) { $('#pWahl').hidden = spielt; $('#pSpiel').hidden = !spielt; feld.classList.toggle('spielt', spielt); document.body.classList.toggle('puzzelt', spielt); }

  // ---------- Teile ----------
  const innen = new Map(); // je Ebene: Ecken der Dreiecke je Teil
  function dreiecke(e) {
    if (!innen.has(e.id)) {
      const teil = e.fein.attributes.teil.array, index = e.fein.index.array, l = e.teile.map(() => []);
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
  // Ein Teil aus Karten kann über mehrere Ebenen gehen
  function zusammen(p) {
    const jeEbene = new Map(), g = new THREE.Group();
    for (const [id, nr] of p.nrn) jeEbene.set(id, [...jeEbene.get(id) ?? [], nr]);
    for (const [id, l] of jeEbene) g.add(netz(ebenen[id], l, p.home));
    return g;
  }
  // Teile aus einer Lernliste oder einem Buch: je Eintrag ein Teil
  async function kartenTeile() {
    const [art, id] = wahl.ort.split(':'), verweise = await app.verweise();
    const keys = art === 'set' ? setVon(id)?.ids ?? [] : Object.keys(verweise).filter(k => k.startsWith(id + '/'));
    const eintrag = k => ({ key:k, name:verweise[k][0], paare:Object.entries(verweise[k][1]).flatMap(([e, nrn]) => e === 'haut' || e === 'hirn' ? [] : nrn.map(n => [e, n])) });
    let l = keys.filter(k => verweise[k]).map(eintrag).filter(x => x.paare.length);
    const namen = l.map(x => new Set(x.paare.map(([e, n]) => e + n)));
    // In einem ganzen Buch zählt das Einzelne, nicht der Oberbegriff, der es enthält
    if (art === 'buch') l = l.filter((x, i) => !namen.some((m, j) => j !== i && (m.size < namen[i].size || m.size === namen[i].size && j < i) && [...m].every(v => namen[i].has(v))));
    const lagen = [...new Set(l.flatMap(x => x.paare.map(p => p[0])))], haut = !l.length || lagen.includes('skelett');
    await Promise.all([...new Set([...lagen, 'skelett', ...haut ? ['haut'] : []])].map(e => app.lade(e)));
    const teil = x => {
      const box = new THREE.Box3(); for (const [e, n] of x.paare) box.union(ebenen[e].teile[n].box);
      const p = { id:x.key, key:x.key, name:x.name, stamm:x.name, s:'', latein:'', en:x.name, ebene:x.paare[0][0], nrn:x.paare, box, home:box.getCenter(new THREE.Vector3()) };
      p.baue = () => zusammen(p); return p;
    };
    const teile = l.map(teil);
    // Antworten zur Wahl: alle Einträge aus denselben Büchern, die in den geladenen Ebenen liegen
    const buecher = new Set(keys.map(k => k.split('/')[0]));
    const vorrat = wahl.art !== 'raten' ? [] : Object.keys(verweise).filter(k => buecher.has(k.split('/')[0])).map(eintrag)
      .filter(x => x.paare.length && x.paare.every(([e]) => lagen.includes(e))).map(teil);
    const weg = new Set(teile.flatMap(p => p.nrn.map(([e, n]) => e + n)));
    const da = new Set(ebenen.skelett.teile.map(t => 'skelett' + t.nr).filter(k => !weg.has(k)));
    if (haut) for (const t of ebenen.haut.teile) da.add('haut' + t.nr);
    return { teile, vorrat, da, an:[...new Set([...lagen, 'skelett', ...haut ? ['haut'] : []])], fehlen:keys.length - teile.length };
  }
  async function mannTeile() {
    if (/^(set|buch):/.test(wahl.ort)) return kartenTeile();
    const def = app.ORTE.find(o => o.id === wahl.ort) ?? { box:[[-999,-999,-999],[999,999,999]] };
    const teile = new Map(), basis = wahl.ebenen.includes('skelett') ? 'haut' : 'skelett';
    await Promise.all([...wahl.ebenen, basis].map(id => app.lade(id)));
    const bereich = new THREE.Box3(new THREE.Vector3(...def.box[0]), new THREE.Vector3(...def.box[1])), mitte = new THREE.Vector3();
    const drin = (id, t) => app.gehoert(def, 1, { teile:{ [id]:true } }, id, t) && bereich.containsPoint(t.box.getCenter(mitte));
    const sammle = (ziel, id, t) => {
      const [n, s] = wahl.fein ? [app.titel(t), WORT(t.s)] : grobName(id, t);
      const schluessel = `${id}|${n}|${s}`;
      let p = ziel.get(schluessel);
      if (!p) ziel.set(schluessel, p = { id:schluessel, ebene:id, name:n + (s ? ` ${s}` : ''), stamm:n, s, en:t.en, latein:wahl.fein && t.la !== n ? t.la : '', nrn:[], box:new THREE.Box3() });
      p.nrn.push([id, t.nr]); p.box.union(t.box);
    };
    const alle = new Map();
    for (const id of wahl.ebenen) for (const t of ebenen[id].teile) {
      if (drin(id, t)) sammle(teile, id, t);
      if (wahl.art === 'raten') sammle(alle, id, t);
    }
    for (const p of [...teile.values(), ...alle.values()]) { p.home = p.box.getCenter(new THREE.Vector3()); p.baue = () => zusammen(p); }
    const da = new Set(); // Kennungen, die im Körper selbst zu sehen sind
    const grund = ebenen[basis].teile.filter(t => drin(basis, t) || (basis === 'haut' && !wahl.ort));
    for (const t of basis === 'haut' ? ebenen.haut.teile : grund) if (basis === 'haut' || drin(basis, t)) da.add(basis + t.nr);
    return { teile:[...teile.values()], vorrat:[...alle.values()], da, an:[...wahl.ebenen, basis] };
  }
  // In der Vorlage der Frau (Organe und Skelett aus verschiedenen Quellen) liegt die Gebärmutter unter der Blase. Richtig ist: darüber.
  // Darum beim Laden: Blase kleiner (so ist sie leer) und tiefer, Gebärmutter, Eileiter und Eierstöcke höher und etwas nach vorn,
  // die Scheide oben mitgezogen. Maße in Metern, y nach oben, z nach vorn.
  function richteBecken(wurzel) {
    const HOCH = new THREE.Vector3(0, .026, .015), v = new THREE.Vector3();
    const aendere = (name, f) => {
      const node = wurzel.getObjectByName(name), box = new THREE.Box3().setFromObject(node);
      node.traverse(x => {
        if (!x.isMesh) return;
        const alt = x.geometry.attributes.position, neu = new Float32Array(alt.count * 3), zurueck = x.matrixWorld.clone().invert();
        for (let i = 0; i < alt.count; i++) { f(v.fromBufferAttribute(alt, i).applyMatrix4(x.matrixWorld), box); v.applyMatrix4(zurueck).toArray(neu, 3*i); }
        x.geometry = x.geometry.clone(); x.geometry.setAttribute('position', new THREE.BufferAttribute(neu, 3));
        x.geometry.computeBoundingBox(); x.geometry.computeBoundingSphere();
      });
    };
    for (const n of ['uterus', 'fallopian_tubes', 'ovary_l', 'ovary_r']) aendere(n, p => p.add(HOCH));
    aendere('vagina', (p, box) => p.addScaledVector(HOCH, (p.y - box.min.y) / (box.max.y - box.min.y)));
    // die Blase ohne ihr dünnes Band nach vorn gemessen (Mitte 0, .888, -.014)
    const von = new THREE.Vector3(0, .888, -.014), nach = new THREE.Vector3(0, .855, .002);
    aendere('bladder', p => p.sub(von).multiplyScalar(.7).add(nach));
  }
  async function frauTeile() {
    frauModell ??= new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync('frau/koerper.glb')
      .then(g => { g.scene.updateMatrixWorld(true); richteBecken(g.scene); return g; }).catch(f => { frauModell = null; throw f; });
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
        teile.push({ id:node.name, ebene:id, name:n[0], stamm:n[0].replace(/ (links|rechts)$/, ''), s:/ links$/.test(n[0]) ? 'links' : / rechts$/.test(n[0]) ? 'rechts' : '', en:node.name, latein:n[1], home, box,
          baue:() => { const m = kopie(node, material); for (const k of m.children) k.position.sub(home); return m; } });
      }
    }
    const haut = kopie(wurzel.getObjectByName('skin'), () => new THREE.MeshBasicMaterial({ color:'#8fb4d8', transparent:true, opacity:.09, depthWrite:false }));
    grund.add(haut);
    return { teile, vorrat:teile, grund };
  }

  // ---------- Spiel ----------
  const karten = () => wahl.wer === 'mann' && /^(set|buch):/.test(wahl.ort);
  async function beginne() {
    if (!karten() && !wahl.ebenen.filter(id => wahl.wer === 'mann' || FRAU_GRUPPEN[id]).length) return app.melde('Wähle mindestens eine Ebene.');
    const nr = ++start; $('#pStart').classList.add('laedt');
    let neu;
    try { neu = wahl.wer === 'frau' ? await frauTeile() : await mannTeile(); }
    catch (f) { console.error(f); return app.melde('Konnte nicht laden. Besteht eine Verbindung?', 5000); }
    finally { $('#pStart').classList.remove('laedt'); }
    if (nr !== start || feld.hidden) return;
    if (!neu.teile.length) return app.melde(karten() ? 'Von diesen Karten ist nichts im Körper zu sehen.' : 'In diesem Bereich gibt es dazu keine Teile.', 4000);
    zu = neu.grund ? new Set() : new Set(neu.da); lauf = neu; lauf.schluessel = schluesselVon(wahl); lauf.raten = wahl.art === 'raten';
    for (let i = lauf.teile.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [lauf.teile[i], lauf.teile[j]] = [lauf.teile[j], lauf.teile[i]]; }
    const alt = stand.stände[lauf.schluessel], schon = new Set(alt?.da);
    for (const p of lauf.teile) p.da = schon.has(p.id);
    if (lauf.teile.every(p => p.da)) for (const p of lauf.teile) p.da = false;
    await zeigeKoerper();
    if (nr !== start || !lauf) return;
    if (lauf.grund) gruppe.add(lauf.grund);
    for (const p of lauf.teile) if (p.da || lauf.raten) stelleHin(p); // beim Erkennen ist der Körper vollständig
    lauf.kasten = new THREE.Box3(); for (const p of lauf.teile) lauf.kasten.union(p.box);
    stand.weiter = stand.offen = true;
    ansicht(true); $('#pAntworten').hidden = !lauf.raten; app.groesse(); rahme();
    const vorige = lauf.teile.find(p => p.id === alt?.weiter && !p.da);
    const los = () => {
      hole(vorige ?? lauf.teile.find(p => !p.da)); merke();
      app.melde(lauf.fehlen ? `${lauf.teile.length} Teile. Ohne Bild im Körper: ${lauf.fehlen}.` : lauf.raten ? 'Was leuchtet am Körper?' : 'Zieh das Teil an seinen Platz.', 4000);
    };
    if (!lauf.raten && !lauf.teile.some(p => p.da)) zerlege(los); else los();
  }

  // ---------- Auftakt ----------
  // Ein neues Spiel beginnt zusammengesetzt; dann fliegen die Teile drehend auseinander, viele zugleich,
  // so dauert es auch bei Hunderten nur wenige Sekunden. Ein Tipp auf den Körper überspringt das.
  const auftakt = new THREE.Group(); szene.add(auftakt);
  let ueberspringe = null;
  function zerlege(danach) {
    if (ruhig.matches) return danach();
    const meins = lauf, mitte = lauf.kasten.getCenter(new THREE.Vector3()), g = lauf.kasten.getSize(new THREE.Vector3());
    const weit = Math.max(g.y, g.x, 14) * 1.6, zufall = () => Math.random() * 2 - 1;
    const STEHT = 900, FLUG = 1100, streuung = Math.min(2600, lauf.teile.length * 300);
    const los = mische(lauf.teile.map(p => {
      const m = p.baue(); m.position.copy(p.home); auftakt.add(m);
      // nach außen, von der Mitte weg, etwas gestreut
      const r = p.home.clone().sub(mitte).setZ(0).normalize().add(new THREE.Vector3(zufall(), zufall(), zufall() * .5)).normalize();
      return { m, von:p.home, nach:p.home.clone().addScaledVector(r, weit), achse:new THREE.Vector3(zufall(), zufall(), zufall()).normalize(), winkel:(2 + Math.random() * 3) * (Math.random() < .5 ? -1 : 1) };
    }));
    lauf.auftakt = true; sel = null; aktualisiere();
    let t0 = 0, bilder = 0; // die Uhr läuft erst, wenn das Ganze zu sehen ist: das erste Bild braucht manchmal lange
    const fertig = () => { ueberspringe = null; auftakt.clear(); if (lauf !== meins) return; lauf.auftakt = false; danach(); };
    ueberspringe = fertig;
    animiere(zeit => {
      if (ueberspringe !== fertig) return true; // abgebrochen
      if (bilder++ < 2) t0 = performance.now();
      const t = zeit - t0 - STEHT;
      let alle = true;
      los.forEach((x, i) => {
        const a = Math.min(1, Math.max(0, (t - i / Math.max(1, los.length - 1) * streuung) / FLUG)), w = a * a; // löst sich langsam und wird schneller
        x.m.position.lerpVectors(x.von, x.nach, w); x.m.quaternion.setFromAxisAngle(x.achse, x.winkel * a); x.m.visible = a < 1;
        if (a < 1) alle = false;
      });
      if (!alle) return false;
      setTimeout(fertig); return true;
    });
  }
  async function zeigeKoerper() {
    const an = lauf.grund ? [] : lauf.an;
    await Promise.all(app.EBENEN.map(([id]) => app.zeige(id, an.includes(id))));
    app.filtereAlle(); Object.values(ebenen).forEach(e => e.mesh && app.deckkraft(e));
  }
  function rahme() {
    const g = lauf.kasten.getSize(new THREE.Vector3()), m = lauf.kasten.getCenter(new THREE.Vector3());
    // rechts daneben bleibt Platz für das lose Teil
    lauf.rahmen = { hoch:Math.max(14, g.y * 1.12), breit:Math.max(14, g.x * (lauf.raten ? 1.15 : 1.6)), tief:g.z / 2, mitte:m.toArray() };
    app.blick([0,0,1]);
  }
  // Ist ein Teil eingesetzt, zeigt es der Körper selbst (Mann) oder sein Netz am Platz (Frau)
  function stelleHin(p) {
    if (p.netz) { p.netz.removeFromParent(); p.netz = null; }
    if (lauf.grund) { p.netz = p.baue(); p.netz.position.copy(p.home); gruppe.add(p.netz); }
  }
  let zu = null; // Kennungen, die der Körper zeigt
  function aktualisiere() {
    const liegt = p => lauf.raten || p.da && !p.fliegt;
    zu = lauf.grund ? new Set() : new Set([...lauf.da, ...lauf.teile.filter(p => liegt(p) && p.nrn).flatMap(p => p.nrn.map(([e, n]) => e + n))]);
    app.filtereAlle();
    const offen = lauf.teile.filter(p => !p.da).length, raten = lauf.raten, antwort = lauf.antwort, baut = lauf.auftakt;
    $('#pStand').textContent = `${lauf.teile.length - offen} / ${lauf.teile.length}`;
    // Beim Erkennen steht der Name erst da, wenn geantwortet ist
    $('#pName').textContent = baut ? 'Gleich geht’s los …' : !sel ? (raten ? 'Geschafft! Alles erkannt.' : 'Geschafft! Alles ist an seinem Platz.') : !raten ? sel.name
      : !antwort ? 'Was leuchtet hier?' : antwort === sel ? `✓ ${sel.name}` : `✗ Das war: ${sel.name}`;
    $('#pLatein').textContent = !raten || antwort ? sel?.latein ?? '' : '';
    for (const id of ['#pTipp', '#pEin']) $(id).hidden = !sel || raten;
    $('#pWeiter').hidden = !sel || antwort === sel;
    $('#pWeiter').textContent = antwort ? 'Weiter' : 'Später';
    $('#pKarte').hidden = !sel || wahl.wer === 'frau' || raten && !antwort;
    $('#pNeu').hidden = !!sel || baut;
    if (raten) zeigeAntworten();
    app.neu();
  }
  // Die Markierung (marke.js): das Teil an seinem Platz, der Körper darum wird zu Glas
  function zeigeSchatten(p, farbe) {
    schatten.clear();
    if (p) { const m = markiere(p.baue(), farbe); m.position.copy(p.home); schatten.add(m); }
    glas(!!p);
  }
  function glas(an) {
    app.glasAn(an);
    // Die Frau besteht aus eigenen Netzen; ihre Haut ist schon fast durchsichtig
    gruppe.traverse(o => {
      const m = o.material; if (!o.isMesh || !m.isMeshStandardMaterial) return;
      m.transparent = an; m.opacity = an ? .22 : 1; m.depthWrite = !an; m.needsUpdate = true;
    });
  }

  // ---------- Bewegtes ----------
  const tut = new Set(); // je Bild aufgerufen, bis es true liefert
  const ruhig = matchMedia('(prefers-reduced-motion: reduce)');
  function takt(zeit) { for (const f of [...tut]) if (f(zeit)) tut.delete(f); app.neu(); if (tut.size) requestAnimationFrame(takt); }
  function animiere(f) { if (!tut.size) requestAnimationFrame(takt); tut.add(f); }
  const weich = x => x < .5 ? 4 * x * x * x : 1 - (2 - 2 * x) ** 3 / 2;
  // Fortschritt 0 bis 1 ab jetzt
  const ab = dauer => { const t0 = performance.now(); return zeit => ruhig.matches ? 1 : Math.min(1, Math.max(0, (zeit - t0) / dauer)); };

  // Ein Teil fliegt an seinen Platz. Unterwegs hängt es an der Kamera, so verdeckt der Körper es nicht:
  // Am Ziel ist es verkleinert so nah, dass es genau deckungsgleich mit dem echten erscheint, der dann übernimmt.
  const fluege = new Set(), blitze = new THREE.Group(); szene.add(blitze);
  function fliege(p, netz, dauer) {
    const von = { pos:ablage.position.clone(), mass:ablage.scale.x, q:netz.quaternion.clone() }, wieWeit = ab(dauer);
    const flug = () => {
      if (!fluege.has(flug)) return true; // abgebrochen
      const x = wieWeit(performance.now()), w = weich(x), bogen = Math.sin(Math.PI * w);
      kamera.updateMatrixWorld();
      const ziel = p.home.clone().applyMatrix4(kamera.matrixWorldInverse), k = von.pos.z / ziel.z;
      if (x < 1 && k > 0) {
        ziel.multiplyScalar(k);
        netz.position.lerpVectors(von.pos, ziel, w); netz.position.y += bogen * .2 * von.pos.distanceTo(ziel);
        netz.scale.setScalar((von.mass + (k - von.mass) * w) * (1 + .25 * bogen));
        netz.quaternion.slerpQuaternions(von.q, kamera.quaternion.clone().invert(), w);
        return false;
      }
      fluege.delete(flug); netz.removeFromParent(); p.fliegt = false; ablage.visible = !fluege.size;
      stelleHin(p); aktualisiere(); blitze_(p);
      return true;
    };
    flug.ende = () => { netz.removeFromParent(); p.fliegt = false; };
    netz.position.copy(von.pos); netz.scale.setScalar(von.mass); kamera.add(netz);
    p.fliegt = true; ablage.visible = false; fluege.add(flug); animiere(flug);
  }
  // Kurzes Aufleuchten, wo das Teil gelandet ist
  function blitze_(p) {
    const m = faerbe(p, '#4fd1c5', .7), wieWeit = ab(500); blitze.add(m);
    animiere(zeit => { const x = wieWeit(zeit); m.traverse(o => { if (o.isMesh) o.material.opacity = .7 * (1 - x); }); if (x < 1) return false; m.removeFromParent(); return true; });
  }
  function halteAn() { for (const f of fluege) f.ende(); fluege.clear(); blitze.clear(); ablage.visible = true; clearTimeout(weiterUhr); ueberspringe = null; auftakt.clear(); }
  // Ein Teil am Platz, einfarbig und durch alles hindurch zu sehen
  function faerbe(p, farbe, deckt) {
    const m = p.baue(); m.position.copy(p.home);
    m.traverse(o => { if (o.isMesh) { o.material = new THREE.MeshBasicMaterial({ color:farbe, transparent:true, opacity:deckt, depthTest:false, depthWrite:false }); o.renderOrder = 20; } });
    return m;
  }

  // ---------- Erkennen ----------
  const merkmal = p => ({ p, stamm:p.stamm, ebene:p.ebene, art:art(p.en), mitte:p.home.toArray(), teile:new Set(p.nrn?.map(([e, n]) => e + n) ?? [p.id]) });
  const mische = l => { for (let i = l.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [l[i], l[j]] = [l[j], l[i]]; } return l; };
  let weiterUhr = 0;
  function frage(p) {
    clearTimeout(weiterUhr); lauf.antwort = null; zeigeSchatten(null); sel = p ?? null;
    lauf.optionen = p ? mische([p, ...falsche(merkmal(p), lauf.vorrat.map(merkmal)).map(k => k.p)]) : [];
    aktualisiere();
    if (!p) return;
    zeigeSchatten(p);
    app.groesse(); zeigeStelle(p);
  }
  // Die Kamera fliegt hin: kleine Teile aus der Nähe, mit genug Umgebung zum Wiedererkennen; hinten liegende von hinten
  function zeigeStelle(p) {
    const g = p.box.getSize(new THREE.Vector3()), ganz = lauf.kasten.getSize(new THREE.Vector3()), mitte = lauf.kasten.getCenter(new THREE.Vector3());
    const voll = Math.max(14, ganz.y * 1.12), hoch = Math.min(voll, Math.max(24, Math.max(g.x, g.y) * 3));
    const nahe = hoch < voll * .7;
    lauf.rahmen = { hoch, breit:nahe ? Math.max(g.x * 1.4, hoch * .5) : Math.max(14, ganz.x * 1.15), tief:ganz.z / 2, mitte:(nahe ? p.home : mitte).toArray() };
    const hinten = p.nrn ? app.vonHinten(p.nrn.map(([e, n]) => ({ e:ebenen[e], nr:n }))) : /back|trapez|glute|hamstring|calf|scapula|rotator/i.test(p.en); // die Frau: nach dem Namen
    const vonPos = kamera.position.clone(), vonZiel = steuerung.target.clone(), vonOben = kamera.up.clone();
    app.blick([.12, 0, hinten ? -1 : 1]);
    kamera.up.copy(vonOben); app.drehen.aufrecht(700);
    const nachPos = kamera.position.clone(), nachZiel = steuerung.target.clone();
    // im Bogen um den Körper, nicht hindurch
    const a = new THREE.Spherical().setFromVector3(vonPos.clone().sub(vonZiel)), b = new THREE.Spherical().setFromVector3(nachPos.clone().sub(nachZiel));
    const dreh = Math.atan2(Math.sin(b.theta - a.theta), Math.cos(b.theta - a.theta)), wieWeit = ab(700), s = new THREE.Spherical();
    let halt = false; const stopp = () => { halt = true; };
    steuerung.addEventListener('start', stopp);
    const fahre = x => {
      const w = weich(x);
      steuerung.target.lerpVectors(vonZiel, nachZiel, w);
      s.set(a.radius + (b.radius - a.radius) * w, a.phi + (b.phi - a.phi) * w, a.theta + dreh * w);
      kamera.position.setFromSpherical(s).add(steuerung.target); steuerung.update();
    };
    fahre(0);
    animiere(zeit => {
      const x = wieWeit(zeit), vorbei = halt || sel !== p || !lauf;
      if (!vorbei) fahre(x);
      if (!vorbei && x < 1) return false;
      steuerung.removeEventListener('start', stopp); return true;
    });
  }
  function zeigeAntworten() {
    const feldA = $('#pAntworten'), a = lauf.antwort;
    feldA.hidden = !sel;
    feldA.innerHTML = !sel ? '' : lauf.optionen.map((o, i) => `<button type="button" data-antwort="${i}"${a ? ` disabled class="${o === sel ? 'richtig' : o === a ? 'falsch' : ''}"` : ''}>${o.stamm.replace(/[<&]/g, ' ')}</button>`).join('');
  }
  $('#pAntworten').onclick = ev => {
    const b = ev.target.closest('button'); if (!b || !sel || lauf.antwort) return;
    const p = sel; lauf.antwort = lauf.optionen[+b.dataset.antwort];
    zeigeSchatten(p, lauf.antwort === p ? RICHTIG : FALSCH);
    app.sage(p.key ? [p.key] : p.nrn);
    if (lauf.antwort === p) { p.da = true; merke(); weiterUhr = setTimeout(() => { if (sel === p) naechstes(); }, 1400); }
    aktualisiere();
  };

  // ---------- Das lose Teil ----------
  // wo: Platz im Bild (-1 bis 1). Es hängt nah vor der Kamera (nie im Körper versteckt), so verkleinert, dass es gleich groß erscheint.
  const PLATZ = () => new THREE.Vector2(.62, -.55);
  function richte() {
    const p = sel; if (!p?.netz || lauf.raten) return;
    const tan = Math.tan(THREE.MathUtils.degToRad(kamera.fov / 2)), d = kamera.position.distanceTo(steuerung.target);
    const nah = Math.max(1.5, d * .15), H = renderer.domElement.clientHeight || 1;
    const px = Math.max(1, p.mass * H / (2 * d * tan)), f = zug?.bewegt ? 1 : Math.min(Math.max(1, 90 / px), H * .24 / px);
    ablage.position.set(p.wo.x * nah * tan * kamera.aspect, p.wo.y * nah * tan, -nah);
    ablage.scale.setScalar(f * nah / d);
    ablage.updateMatrixWorld(true);
  }
  // Nähert sich das gezogene Teil seinem Platz, dreht es sich so, wie der Körper dort gerade steht.
  function drehePassend(p, r) {
    richte();
    const a = bild(ablage.getWorldPosition(new THREE.Vector3())), b = bild(p.home), H = renderer.domElement.clientHeight;
    const weitab = Math.max(3 * r, Math.min(renderer.domElement.clientWidth, H) * .5);
    const naehe = Math.min(1, Math.max(0, (weitab - Math.hypot(a.x - b.x, a.y - b.y)) / (weitab - r)));
    p.netz.quaternion.identity().slerp(kamera.quaternion.clone().invert(), naehe * naehe * (3 - 2 * naehe));
  }
  steuerung.addEventListener('change', richte);
  function hole(p) {
    if (lauf.raten) return frage(p);
    if (sel?.netz && !sel.da) { ablage.clear(); sel.netz = null; }
    sel = p ?? null; zeigeSchatten(null);
    if (p) {
      p.netz = p.baue(); ablage.add(p.netz); p.wo = PLATZ(); p.hilfe = false;
      const g = p.box.getSize(new THREE.Vector3()); p.mass = Math.max(g.x, g.y, g.z * .6, .1);
      richte();
    }
    aktualisiere();
  }
  function naechstes() {
    const offen = lauf.teile.filter(p => !p.da && p !== sel);
    hole(offen[0] ?? (sel && !sel.da ? sel : null));
  }

  // ---------- Ziehen ----------
  const strahl = new THREE.Raycaster();
  const ndc = (x, y) => { const r = renderer.domElement.getBoundingClientRect(); return new THREE.Vector2((x - r.left) / r.width * 2 - 1, -(y - r.top) / r.height * 2 + 1); };
  const bild = v => { const r = renderer.domElement.getBoundingClientRect(), q = v.clone().project(kamera); return { x:(q.x + 1) / 2 * r.width + r.left, y:(1 - q.y) / 2 * r.height + r.top }; };
  const teilBild = () => { richte(); return bild(ablage.getWorldPosition(new THREE.Vector3())); };
  const nah = (ziel, r) => { const a = teilBild(), b = bild(ziel); return Math.hypot(a.x - b.x, a.y - b.y) < r; };
  // ---------- Mit den anderen Apps ----------
  // Was man hier antippt, zeigen die anderen Apps; beim Erkennen erst, wenn geantwortet ist (sonst stünde die Lösung daneben)
  const sage = p => { if (p && (!lauf.raten || p.da)) app.sage(p.key ? [p.key] : p.nrn); };
  // Von außen gewählt (Kennungen der Teile im Körper): Gehört es zum Spiel, wird es genommen bzw. gezeigt; das Spiel bleibt
  function vonAussen(gesucht) {
    if (!lauf || lauf.auftakt) return false;
    const passt = lauf.teile.filter(p => p.nrn?.some(([e, n]) => gesucht.has(e + n)));
    if (!passt.length) return false;
    const p = passt.find(q => !q.da);
    if (p && !lauf.raten) { if (p !== sel) { hole(p); merke(); } app.melde(p.name); }
    else if (!lauf.raten) { zeigeSchatten(passt[0]); clearTimeout(tippUhr); tippUhr = setTimeout(() => { if (!zug) zeigeSchatten(null); }, 2500); app.melde(`✓ ${passt[0].name}`); }
    return true;
  }

  // Vor OrbitControls: Wer das lose Teil anfasst, dreht nicht den Körper
  addEventListener('pointerdown', ev => {
    if (!lauf || lauf.raten || zug || !sel?.netz || ev.target !== renderer.domElement || !ev.isPrimary || ev.button > 0) return;
    const s = teilBild();
    strahl.setFromCamera(ndc(ev.clientX, ev.clientY), kamera);
    if (!strahl.intersectObject(sel.netz, true).length && Math.hypot(s.x - ev.clientX, s.y - ev.clientY) > 40) return;
    ev.stopPropagation();
    zug = { p:sel, id:ev.pointerId, dx:s.x - ev.clientX, dy:s.y - ev.clientY, r:ev.pointerType === 'mouse' ? 28 : 40, x:ev.clientX, y:ev.clientY, bewegt:false };
    steuerung.enabled = false; zeigeSchatten(sel);
  }, true);
  addEventListener('pointermove', ev => {
    if (!zug || ev.pointerId !== zug.id) return;
    if (Math.hypot(ev.clientX - zug.x, ev.clientY - zug.y) > 4) zug.bewegt = true;
    if (zug.bewegt) { zug.p.wo = ndc(ev.clientX + zug.dx, ev.clientY + zug.dy); drehePassend(zug.p, zug.r); app.neu(); }
  });
  const lass = ev => {
    if (!zug || ev.pointerId !== zug.id) return;
    const { p, bewegt, r } = zug; zug = null; steuerung.enabled = true; zeigeSchatten(null); richte(); app.neu();
    if (!bewegt && ev.type === 'pointerup') sage(p);
    if (!bewegt || ev.type !== 'pointerup' || p !== sel) return;
    if (nah(p.home, r)) return setze(p, `✓ ${p.name}`, 320);
    if (p.s && lauf.teile.some(q => q !== p && q.stamm === p.stamm && q.s && nah(q.home, r))) app.melde('Fast! Das ist die Gegenseite. Links und rechts gelten aus Sicht des Körpers.', 4000);
  };
  addEventListener('pointerup', lass); addEventListener('pointercancel', lass);
  // dauer: kurz, wenn man das Teil selbst hingezogen hat
  function setze(p, text, dauer = 950) {
    richte(); const netz = p.netz;
    p.da = true; p.netz = null; fliege(p, netz, dauer); naechstes(); merke();
    app.melde(lauf.teile.every(q => q.da) ? 'Geschafft! Alle Teile sind an ihrem Platz.' : text); app.neu();
  }

  // ---------- Lernkarten ----------
  // Die Lern-App holt sich Vorgemerktes aus dem gemeinsamen Speicher, sofort oder beim nächsten Öffnen
  async function karte() {
    const p = sel; if (!p) return;
    const keys = p.key ? [p.key] : await app.keys(p.nrn);
    if (!keys.length) return app.melde('Dazu gibt es noch keine Karte.');
    schreibe('hb:lernliste', [...new Set([...lese('hb:lernliste', []), ...keys])]);
    app.melde(keys.length > 1 ? `${keys.length} Karten für „Flashcards“ vorgemerkt.` : 'Für „Flashcards“ vorgemerkt.');
  }

  // ---------- Knöpfe ----------
  let tippUhr = 0;
  addEventListener('pointerdown', ev => { if (ueberspringe && ev.target === renderer.domElement) ueberspringe(); });
  // Ein Tipp auf ein Teil, das schon am Platz ist, nennt es
  let tip = null;
  addEventListener('pointerdown', ev => { tip = lauf && !zug && ev.isPrimary && ev.target === renderer.domElement ? [ev.clientX, ev.clientY] : null; });
  addEventListener('pointerup', ev => {
    const t = tip; tip = null;
    if (!t || !lauf || lauf.auftakt || lauf.raten || Math.hypot(ev.clientX - t[0], ev.clientY - t[1]) >= (ev.pointerType === 'touch' ? 14 : 8)) return;
    const h = app.treffer(ev.clientX, ev.clientY), p = h && lauf.teile.find(q => q.da && q.nrn?.some(([e, n]) => e === h.e.id && n === h.nr));
    if (p) { app.melde(p.name); sage(p); }
  });
  $('#pStart').onclick = beginne;
  $('#pTipp').onclick = () => { if (!sel) return; const p = sel; zeigeSchatten(p); clearTimeout(tippUhr); tippUhr = setTimeout(() => { if (!zug && sel === p) zeigeSchatten(null); }, 2500); };
  $('#pEin').onclick = () => { if (sel) setze(sel, `Eingesetzt: ${sel.name}`); };
  $('#pWeiter').onclick = () => { if (!sel) return; lauf.teile.push(...lauf.teile.splice(lauf.teile.indexOf(sel), 1)); naechstes(); merke(); };
  $('#pKarte').onclick = karte;
  $('#pNeu').onclick = () => { halteAn(); for (const p of lauf.teile) { p.da = false; if (p.netz) { p.netz.removeFromParent(); p.netz = null; } } sel = null; if (lauf.raten) { for (const p of lauf.teile) stelleHin(p); naechstes(); merke(); } else { aktualisiere(); zerlege(() => { naechstes(); merke(); }); } };
  $('#pAnders').onclick = () => { stand.weiter = false; ende(true); app.groesse(); app.blick(); };
  let vorher = null; // Ebenen vor dem Puzzle
  function oeffne() {
    vorher ??= app.EBENEN.map(([id]) => id).filter(id => ebenen[id]?.an);
    feld.hidden = false; ansicht(false); zeigeWahl();
    if (stand.weiter) beginne();
  }
  // bleibt: nur zurück zur Auswahl. Der Spielstand bleibt in jedem Fall.
  function ende(bleibt) {
    if (!vorher) return;
    if (lauf) merke();
    stand.offen = false; sichere();
    start++; halteAn(); zug = sel = null; steuerung.enabled = true; zeigeSchatten(null); gruppe.clear(); ablage.clear(); app.neu();
    const hatte = lauf; lauf = null; zu = null; ansicht(false);
    if (hatte) { for (const p of hatte.teile) p.netz = null; app.EBENEN.forEach(([id]) => app.zeige(id, vorher.includes(id))); app.filtereAlle(); Object.values(ebenen).forEach(e => e.mesh && app.deckkraft(e)); }
    if (bleibt) return zeigeWahl();
    vorher = null; feld.hidden = true;
  }
  // ✕: ganz hinaus; der Puzzle-Knopf zeigt danach wieder die Auswahl
  $('#pZu').onclick = $('#pRaus').onclick = () => { const hatte = lauf; stand.weiter = false; ende(); sichere(); app.groesse(); if (hatte) app.blick(); };

  return { oeffne, ende, richte, get offen() { return stand.offen; }, get teil() { return sel; }, teilBild, get spielt() { return !!lauf; }, vonAussen, get rahmen() { return lauf?.rahmen; },
    zeigt:(id, nr) => !lauf || zu.has(id + nr), deck:id => lauf ? (id === 'haut' ? 12 : 100) : undefined,
    get lauf() { return lauf; }, bild };
}
