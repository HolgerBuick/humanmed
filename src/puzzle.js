// Puzzle: Ein Teil nach dem anderen, zufällig gewählt, an seinen Platz ziehen.
// Das lose Teil hängt an der Kamera: Es dreht sich nicht mit, wenn man den Körper dreht.
// Spielstand: auf dem Gerät und, mit dem gemeinsamen Code (anmeldung.js), auf dem Server.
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
const BUECHER = { 'skeletal-system':'Skelett', 'muscular-system':'Muskeln', 'cardiovascular-system':'Herz und Kreislauf', 'nervous-system':'Nervensystem',
  'digestive-system':'Verdauung', 'respiratory-system':'Atmung', 'urinary-system':'Harnorgane', 'reproductive-system':'Geschlechtsorgane', 'endocrine-system':'Hormone',
  'immune-system':'Immunsystem', 'skin-and-senses':'Haut und Sinne' };
const lese = (k, sonst) => { try { return JSON.parse(localStorage.getItem(k)) ?? sonst; } catch { return sonst; } };
const schreibe = (k, x) => { try { localStorage.setItem(k, JSON.stringify(x)); } catch {} };
const WORT = s => s === 'l' ? 'links' : s === 'r' ? 'rechts' : '';

export function bauePuzzle(app) {
  const { szene, kamera, renderer, steuerung, ebenen } = app;
  // stand: { t, wahl, stände:{ schlüssel:{ t, da, weiter } }, sets:{ t, l }, weiter, offen }
  // weiter: Der Puzzle-Knopf führt gleich ins Spiel. offen: Die App wurde mitten im Spiel geschlossen.
  const stand = Object.assign({ t:0, wahl:{}, stände:{}, sets:{ t:0, l:[] }, weiter:false, offen:false }, lese('humanmed-puzzle', {}));
  for (const [k, v] of Object.entries(stand.stände)) if (Array.isArray(v)) stand.stände[k] = { t:0, da:v };
  const wahl = Object.assign({ wer:'mann', ort:'hand', fein:true, schwer:false, ebenen:['skelett'] }, stand.wahl); stand.wahl = wahl;
  let lauf = null, zug = null, sel = null, frauModell = null, start = 0, liste_ = null;
  const gruppe = new THREE.Group(), schatten = new THREE.Group(), ablage = new THREE.Group(); szene.add(gruppe, schatten); kamera.add(ablage);
  const sichere = () => schreibe('humanmed-puzzle', stand);
  const merke = () => {
    if (lauf) stand.stände[lauf.schluessel] = { t:Date.now(), da:lauf.teile.filter(p => p.da).map(p => p.id), weiter:sel?.id };
    stand.t = Date.now(); sichere(); bald();
  };

  // ---------- Online (anmeldung.js) ----------
  let uhr = 0, laeuft = null, fehler = false;
  const bald = () => { clearTimeout(uhr); uhr = setTimeout(gleiche, 1500); };
  function eigeneSets() {
    const l = lese('hb:kartensets', null);
    if (l && JSON.stringify(l) !== JSON.stringify(stand.sets.l)) { stand.sets = { t:Date.now(), l }; sichere(); }
  }
  function uebernimm(fremd) {
    eigeneSets();
    if (fremd) {
      for (const [k, v] of Object.entries(fremd.stände ?? {})) if (!stand.stände[k] || v.t > stand.stände[k].t) {
        stand.stände[k] = v;
        if (lauf?.schluessel === k) { const da = new Set(v.da); for (const p of lauf.teile) { p.da = da.has(p.id); if (p.da) stelleHin(p); } if (sel?.da) naechstes(); else aktualisiere(); }
      }
      if (fremd.sets?.t > stand.sets.t) stand.sets = fremd.sets; // vor der Wahl: Sie kann eine dieser Listen meinen
      if (fremd.t > stand.t) { Object.assign(wahl, fremd.wahl); stand.t = fremd.t; stand.weiter = fremd.weiter; }
      if (!lauf && !feld.hidden) zeigeWahl();
      sichere();
    }
    const { t, stände, sets, weiter } = stand;
    return { t, wahl, stände, sets, weiter };
  }
  function gleiche() {
    if (!window.hbAnmeldung?.code()) return Promise.resolve(false);
    return laeuft ??= hbAnmeldung.gleiche('puzzle', uebernimm).then(() => { fehler = false; return true; }, f => { console.warn(f); fehler = true; return false; })
      .finally(() => { laeuft = null; zeigeCode(); });
  }
  addEventListener('online', () => gleiche());
  document.addEventListener('visibilitychange', () => { if (window.hbAnmeldung?.code()) gleiche(); });
  addEventListener('storage', ev => { if (ev.key === 'hb:code') { zeigeCode(); gleiche(); } if (ev.key === 'hb:kartensets') { eigeneSets(); if (!lauf && !feld.hidden) zeigeWahl(); } });
  function zeigeCode(eingabe) {
    const feldC = $('#pCode'), A = window.hbAnmeldung; if (!A) { $('#pOnline').hidden = true; return; }
    const c = A.code();
    $('#pOnlineKnopf').textContent = c ? (fehler ? 'Online speichern: gerade nicht erreichbar' : '✓ Wird online gespeichert') : 'Auf allen Geräten speichern';
    if (feldC.hidden && !eingabe) return;
    if (feldC.dataset.an === c && !eingabe) return;
    feldC.dataset.an = c;
    feldC.innerHTML = c
      ? `<p class="klein">Dein Code für alle Apps: <b>${A.zeige(c)}</b>. Gib ihn auf dem anderen Gerät ein. Wer ihn kennt, sieht deinen Stand.</p><div class="reihe"><button type="button" data-code="kopie">Code kopieren</button><button type="button" data-code="ab">Überall abmelden</button></div>`
      : '<p class="klein">Ohne Konto: ein Code für alle Apps. Hast du schon einen (aus „Lernen“), gib ihn ein.</p><input id="pEingabe" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="ABCD-EFGH-JKLM-NPQR" aria-label="Code"><div class="reihe"><button type="button" data-code="an">Verbinden</button><button type="button" data-code="neu">Neuen Code erstellen</button></div>';
  }
  $('#pOnlineKnopf').onclick = () => { $('#pCode').hidden = !$('#pCode').hidden; $('#pCode').dataset.an = '?'; zeigeCode(); };
  $('#pCode').onclick = async ev => {
    const a = ev.target.closest('button')?.dataset.code, A = window.hbAnmeldung; if (!a) return;
    if (a === 'kopie') return navigator.clipboard?.writeText(A.zeige(A.code())).then(() => app.melde('Code kopiert.'), () => app.melde('Kopieren ging nicht.'));
    if (a === 'ab') { A.setze(''); $('#pCode').dataset.an = '?'; return zeigeCode(); }
    const c = a === 'neu' ? A.neu() : A.lies($('#pEingabe').value);
    if (!c) return app.melde('Ein Code hat 16 Zeichen (nie O, I, 0 oder 1).', 4000);
    A.setze(c); if (!await gleiche()) app.melde('Der Server ist gerade nicht erreichbar. Es wird später gespeichert.', 4000);
    zeigeCode(true);
  };

  // ---------- Feld ----------
  const feld = $('#puzzle');
  const knopf = (attr, wert, text, an) => `<button type="button" data-${attr}="${wert}" aria-pressed="${an}">${text}</button>`;
  const setVon = id => stand.sets.l.find(x => x.id === id);
  const schluesselVon = w => w.wer === 'frau' ? ['frau', '', [...w.ebenen].sort()].join(':')
    : /^(set|buch):/.test(w.ort) ? w.ort : ['mann', [w.ort, +w.fein], [...w.ebenen].sort()].join(':');
  function zeigeWahl() {
    eigeneSets();
    const frau = wahl.wer === 'frau';
    const gruppeVon = (name, l) => l.length ? `<optgroup label="${name}">${l.join('')}</optgroup>` : '';
    const opt = (v, n) => `<option value="${v}">${String(n).replace(/[<&]/g, ' ')}</option>`;
    $('#pOrt').innerHTML = opt('', 'Ganzer Mensch') + app.ORTE.map(o => opt(o.id, o.name)).join('')
      + gruppeVon('Meine Lernlisten', stand.sets.l.map(x => opt('set:' + x.id, `${x.name} (${x.ids.length})`)))
      + gruppeVon('Ganze Bücher', Object.entries(BUECHER).map(([id, n]) => opt('buch:' + id, n)));
    $('#pWer').innerHTML = knopf('wer','mann','Mann',!frau) + knopf('wer','frau','Frau',frau);
    $('#pNurMann').hidden = frau; $('#pFrauText').hidden = !frau;
    $('#pOrt').value = wahl.ort; if ($('#pOrt').selectedIndex < 0) $('#pOrt').value = wahl.ort = '';
    const karten = !frau && /^(set|buch):/.test(wahl.ort);
    $('#pFein').hidden = $('#pEbenen').hidden = karten;
    $('#pFein').innerHTML = knopf('fein',0,'Grob',!wahl.fein) + knopf('fein',1,'Fein: jedes einzelne Teil',wahl.fein);
    $('#pEbenen').innerHTML = PUZZLE_EBENEN.filter(([id]) => !frau || FRAU_GRUPPEN[id]).map(([id, n]) => knopf('pe',id,n,wahl.ebenen.includes(id))).join('');
    $('#pSchwer').setAttribute('aria-pressed', wahl.schwer);
    const alt = stand.stände[schluesselVon(wahl)];
    $('#pStart').textContent = alt?.da.length ? `Weiterspielen (${alt.da.length} eingesetzt)` : 'Puzzle starten';
    zeigeCode();
  }
  $('#pWahl').onclick = ev => {
    const b = ev.target.closest('#pWer button, #pFein button, #pEbenen button, #pSchwer'); if (!b) return;
    const d = b.dataset;
    if (d.wer) wahl.wer = d.wer;
    if (d.fein) wahl.fein = d.fein === '1';
    if (d.pe) wahl.ebenen = wahl.ebenen.includes(d.pe) ? wahl.ebenen.filter(x => x !== d.pe) : [...wahl.ebenen, d.pe];
    if (b.id === 'pSchwer') wahl.schwer = !wahl.schwer;
    merke(); zeigeWahl();
  };
  $('#pOrt').onchange = ev => { wahl.ort = ev.target.value; merke(); zeigeWahl(); };
  function ansicht(spielt) { $('#pWahl').hidden = spielt; $('#pSpiel').hidden = !spielt; feld.classList.toggle('spielt', spielt); document.body.classList.toggle('puzzelt', spielt); }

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
    let l = keys.filter(k => verweise[k]).map(k => ({ key:k, name:verweise[k][0], paare:Object.entries(verweise[k][1]).flatMap(([e, nrn]) => e === 'haut' ? [] : nrn.map(n => [e, n])) })).filter(x => x.paare.length);
    const namen = l.map(x => new Set(x.paare.map(([e, n]) => e + n)));
    // In einem ganzen Buch zählt das Einzelne, nicht der Oberbegriff, der es enthält
    if (art === 'buch') l = l.filter((x, i) => !namen.some((m, j) => j !== i && (m.size < namen[i].size || m.size === namen[i].size && j < i) && [...m].every(v => namen[i].has(v))));
    const lagen = [...new Set(l.flatMap(x => x.paare.map(p => p[0])))], haut = !l.length || lagen.includes('skelett');
    await Promise.all([...new Set([...lagen, 'skelett', ...haut ? ['haut'] : []])].map(e => app.lade(e)));
    const teile = l.map(x => {
      const box = new THREE.Box3(); for (const [e, n] of x.paare) box.union(ebenen[e].teile[n].box);
      const p = { id:x.key, key:x.key, name:x.name, stamm:x.name, s:'', latein:'', nrn:x.paare, box, home:box.getCenter(new THREE.Vector3()) };
      p.baue = () => zusammen(p); return p;
    });
    const weg = new Set(teile.flatMap(p => p.nrn.map(([e, n]) => e + n)));
    const da = new Set(ebenen.skelett.teile.map(t => 'skelett' + t.nr).filter(k => !weg.has(k)));
    if (haut) for (const t of ebenen.haut.teile) da.add('haut' + t.nr);
    return { teile, da, an:[...new Set([...lagen, 'skelett', ...haut ? ['haut'] : []])], fehlen:keys.length - teile.length };
  }
  async function mannTeile() {
    if (/^(set|buch):/.test(wahl.ort)) return kartenTeile();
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
        p.nrn.push([id, t.nr]); p.box.union(t.box);
      }
    }
    for (const p of teile.values()) { p.home = p.box.getCenter(new THREE.Vector3()); p.baue = () => zusammen(p); }
    const da = new Set(); // Kennungen, die im Körper selbst zu sehen sind
    const grund = ebenen[basis].teile.filter(t => drin(basis, t) || (basis === 'haut' && !wahl.ort));
    for (const t of basis === 'haut' ? ebenen.haut.teile : grund) if (basis === 'haut' || drin(basis, t)) da.add(basis + t.nr);
    return { teile:[...teile.values()], da, an:[...wahl.ebenen, basis] };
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
    zu = neu.grund ? new Set() : new Set(neu.da); lauf = neu; lauf.schluessel = schluesselVon(wahl);
    for (let i = lauf.teile.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [lauf.teile[i], lauf.teile[j]] = [lauf.teile[j], lauf.teile[i]]; }
    const alt = stand.stände[lauf.schluessel], schon = new Set(alt?.da);
    for (const p of lauf.teile) p.da = schon.has(p.id);
    if (lauf.teile.every(p => p.da)) for (const p of lauf.teile) p.da = false;
    await zeigeKoerper();
    if (nr !== start || !lauf) return;
    if (lauf.grund) gruppe.add(lauf.grund);
    for (const p of lauf.teile) if (p.da) stelleHin(p);
    stand.weiter = stand.offen = true;
    ansicht(true); app.groesse(); rahme();
    const vorige = lauf.teile.find(p => p.id === alt?.weiter && !p.da);
    hole(vorige ?? lauf.teile.find(p => !p.da)); merke();
    app.melde(lauf.fehlen ? `${lauf.teile.length} Teile. Ohne Bild im Körper: ${lauf.fehlen}.` : 'Zieh das Teil an seinen Platz.', 4000);
  }
  async function zeigeKoerper() {
    const an = lauf.grund ? [] : lauf.an;
    await Promise.all(app.EBENEN.map(([id]) => app.zeige(id, an.includes(id))));
    app.filtereAlle(); Object.values(ebenen).forEach(e => e.mesh && app.deckkraft(e));
  }
  function rahme() {
    const kasten = new THREE.Box3(); for (const p of lauf.teile) kasten.union(p.box);
    const g = kasten.getSize(new THREE.Vector3()), m = kasten.getCenter(new THREE.Vector3());
    // rechts daneben bleibt Platz für das lose Teil
    lauf.rahmen = { hoch:Math.max(14, g.y * 1.12), breit:Math.max(14, g.x * 1.6), tief:g.z / 2, mitte:m.toArray() };
    app.blick([0,0,1]);
  }
  // Ist ein Teil eingesetzt, zeigt es der Körper selbst (Mann) oder sein Netz am Platz (Frau)
  function stelleHin(p) {
    if (p.netz) { p.netz.removeFromParent(); p.netz = null; }
    if (lauf.grund) { p.netz = p.baue(); p.netz.position.copy(p.home); gruppe.add(p.netz); }
  }
  let zu = null; // Kennungen, die der Körper zeigt
  function aktualisiere() {
    zu = lauf.grund ? new Set() : new Set([...lauf.da, ...lauf.teile.filter(p => p.da && p.nrn).flatMap(p => p.nrn.map(([e, n]) => e + n))]);
    app.filtereAlle();
    const offen = lauf.teile.filter(p => !p.da).length;
    $('#pStand').textContent = `${lauf.teile.length - offen} / ${lauf.teile.length}`;
    $('#pName').textContent = sel ? sel.name : 'Geschafft! Alles ist an seinem Platz.';
    $('#pLatein').textContent = sel?.latein ?? '';
    for (const id of ['#pTipp', '#pDrehen', '#pWeiter', '#pEin', '#pKarte']) $(id).hidden = !sel;
    $('#pKarte').hidden = !sel || wahl.wer === 'frau';
    $('#pNeu').hidden = !!sel;
    $('#pKippen').hidden = !(wahl.schwer && sel);
    app.neu();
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

  // ---------- Das lose Teil ----------
  // wo: Platz im Bild (-1 bis 1). Es hängt nah vor der Kamera (nie im Körper versteckt), so verkleinert, dass es gleich groß erscheint.
  const PLATZ = () => new THREE.Vector2(.62, -.55);
  function richte() {
    const p = sel; if (!p?.netz) return;
    const tan = Math.tan(THREE.MathUtils.degToRad(kamera.fov / 2)), d = kamera.position.distanceTo(steuerung.target);
    const nah = Math.max(1.5, d * .15), H = renderer.domElement.clientHeight || 1;
    const px = Math.max(1, p.mass * H / (2 * d * tan)), f = zug?.bewegt ? 1 : Math.min(Math.max(1, 90 / px), H * .24 / px);
    ablage.position.set(p.wo.x * nah * tan * kamera.aspect, p.wo.y * nah * tan, -nah);
    ablage.scale.setScalar(f * nah / d);
    ablage.updateMatrixWorld(true);
  }
  steuerung.addEventListener('change', richte);
  function hole(p) {
    if (sel?.netz && !sel.da) { ablage.clear(); sel.netz = null; }
    sel = p ?? null; zeigeSchatten(null);
    if (p) {
      p.netz = p.baue(); ablage.add(p.netz); p.wo = PLATZ(); p.hilfe = false;
      const g = p.box.getSize(new THREE.Vector3()); p.mass = Math.max(g.x, g.y, g.z * .6, .1);
      if (wahl.schwer) p.netz.quaternion.setFromAxisAngle(new THREE.Vector3().setComponent(Math.random() * 3 | 0, 1), (1 + (Math.random() * 3 | 0)) * Math.PI / 2);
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
  // schwer: so wie im Körper, von hier aus gesehen (auf etwa 50 Grad)
  const gerade = p => !wahl.schwer || kamera.quaternion.clone().multiply(p.netz.quaternion).angleTo(new THREE.Quaternion()) < .9;
  // Vor OrbitControls: Wer das lose Teil anfasst, dreht nicht den Körper
  addEventListener('pointerdown', ev => {
    if (!lauf || zug || !sel?.netz || ev.target !== renderer.domElement || !ev.isPrimary || ev.button > 0) return;
    const s = teilBild();
    strahl.setFromCamera(ndc(ev.clientX, ev.clientY), kamera);
    if (!strahl.intersectObject(sel.netz, true).length && Math.hypot(s.x - ev.clientX, s.y - ev.clientY) > 40) return;
    ev.stopPropagation();
    zug = { p:sel, id:ev.pointerId, dx:s.x - ev.clientX, dy:s.y - ev.clientY, r:ev.pointerType === 'mouse' ? 28 : 40, x:ev.clientX, y:ev.clientY, bewegt:false };
    steuerung.enabled = false; if (!wahl.schwer) zeigeSchatten(sel);
  }, true);
  addEventListener('pointermove', ev => {
    if (!zug || ev.pointerId !== zug.id) return;
    if (Math.hypot(ev.clientX - zug.x, ev.clientY - zug.y) > 4) zug.bewegt = true;
    if (zug.bewegt) { zug.p.wo = ndc(ev.clientX + zug.dx, ev.clientY + zug.dy); richte(); app.neu(); }
  });
  const lass = ev => {
    if (!zug || ev.pointerId !== zug.id) return;
    const { p, bewegt, r } = zug; zug = null; steuerung.enabled = true; zeigeSchatten(null); richte(); app.neu();
    if (!bewegt || ev.type !== 'pointerup' || p !== sel) return;
    if (nah(p.home, r)) return gerade(p) ? setze(p, `✓ ${p.name}`) : app.melde('Richtiger Ort, aber noch verdreht.');
    if (p.s && lauf.teile.some(q => q !== p && q.stamm === p.stamm && q.s && nah(q.home, r))) app.melde('Fast! Das ist die Gegenseite. Links und rechts gelten aus Sicht des Körpers.', 4000);
  };
  addEventListener('pointerup', lass); addEventListener('pointercancel', lass);
  function setze(p, text) {
    p.da = true; ablage.clear(); p.netz = null; stelleHin(p); naechstes(); merke();
    app.melde(lauf.teile.every(q => q.da) ? 'Geschafft! Alle Teile sind an ihrem Platz.' : text); app.neu();
  }

  // ---------- Lernkarten ----------
  // Die Lern-App holt sich Vorgemerktes aus dem gemeinsamen Speicher, sofort oder beim nächsten Öffnen
  async function karte() {
    const p = sel; if (!p) return;
    const keys = p.key ? [p.key] : await app.keys(p.nrn);
    if (!keys.length) return app.melde('Dazu gibt es noch keine Karte.');
    schreibe('hb:lernliste', [...new Set([...lese('hb:lernliste', []), ...keys])]);
    app.melde(keys.length > 1 ? `${keys.length} Karten für „Lernen“ vorgemerkt.` : 'Für „Lernen“ vorgemerkt.');
  }

  // ---------- Knöpfe ----------
  $('#pStart').onclick = beginne;
  $('#pTipp').onclick = () => { if (!sel) return; const p = sel; zeigeSchatten(p); setTimeout(() => { if (!zug && sel === p) zeigeSchatten(null); }, 1800); };
  $('#pEin').onclick = () => { if (sel) setze(sel, `Eingesetzt: ${sel.name}`); };
  $('#pWeiter').onclick = () => { if (!sel) return; lauf.teile.push(...lauf.teile.splice(lauf.teile.indexOf(sel), 1)); naechstes(); merke(); };
  $('#pKarte').onclick = karte;
  $('#pNeu').onclick = () => { for (const p of lauf.teile) { p.da = false; if (p.netz) { p.netz.removeFromParent(); p.netz = null; } } sel = null; naechstes(); merke(); };
  $('#pAnders').onclick = () => { stand.weiter = false; ende(true); app.groesse(); app.blick(); };
  const drehe = achse => {
    if (!sel?.netz) return;
    sel.netz.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3().setComponent(achse, 1), Math.PI / 2)); app.neu();
  };
  $('#pDrehen').onclick = () => drehe(1);
  $('#pKippen').onclick = () => drehe(0);

  let vorher = null; // Ebenen vor dem Puzzle
  function oeffne() {
    vorher ??= app.EBENEN.map(([id]) => id).filter(id => ebenen[id]?.an);
    feld.hidden = false; ansicht(false); zeigeWahl(); gleiche();
    if (stand.weiter) beginne();
  }
  // bleibt: nur zurück zur Auswahl. Der Spielstand bleibt in jedem Fall.
  function ende(bleibt) {
    if (!vorher) return;
    if (lauf) merke();
    stand.offen = false; sichere();
    start++; zug = sel = null; steuerung.enabled = true; schatten.clear(); gruppe.clear(); ablage.clear(); app.neu();
    const hatte = lauf; lauf = null; zu = null; ansicht(false);
    if (hatte) { for (const p of hatte.teile) p.netz = null; app.EBENEN.forEach(([id]) => app.zeige(id, vorher.includes(id))); app.filtereAlle(); Object.values(ebenen).forEach(e => e.mesh && app.deckkraft(e)); }
    if (bleibt) return zeigeWahl();
    vorher = null; feld.hidden = true;
  }
  // ✕: ganz hinaus; der Puzzle-Knopf zeigt danach wieder die Auswahl
  $('#pZu').onclick = $('#pRaus').onclick = () => { const hatte = lauf; stand.weiter = false; ende(); sichere(); app.groesse(); if (hatte) app.blick(); };
  eigeneSets(); gleiche();

  return { oeffne, ende, richte, get offen() { return stand.offen; }, gleiche, get teil() { return sel; }, teilBild, get spielt() { return !!lauf; }, get rahmen() { return lauf?.rahmen; },
    zeigt:(id, nr) => !lauf || zu.has(id + nr), deck:id => lauf ? (id === 'haut' ? 12 : 100) : undefined,
    get lauf() { return lauf; }, bild };
}
