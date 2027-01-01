// Rauchtest: App laden, alle Ebenen, Antippen, Suche, Bewegung, Links, ohne Netz.  npm run seite && npm test
// Die Teile unten laufen gleichzeitig; einzeln: npm test -- Links
import { createRequire } from 'module';
import http from 'http';
import fs from 'fs';
import path from 'path';
import assert from 'assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright');
const typ = { '.html':'text/html', '.js':'text/javascript', '.json':'application/json', '.png':'image/png', '.webmanifest':'application/manifest+json' };
const server = http.createServer((q, a) => {
  // Wie auf GitHub Pages: /baukasten/ ist das Nachbarprojekt
  let p = q.url.split('?')[0]; p = p.startsWith('/baukasten/') ? path.join(process.cwd(), '..', p) : path.join(process.cwd(), p); if (p.endsWith('/')) p += 'index.html';
  if (!fs.existsSync(p)) { a.writeHead(404); return a.end(); }
  a.writeHead(200, { 'content-type':typ[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(a);
});
await new Promise(r => server.listen(0, r));
const url = `http://localhost:${server.address().port}/`;
const browser = await chromium.launch({ args:['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
// Alles muss ohne seitliches Schieben erreichbar sein; in Listen darf man nur senkrecht scrollen
const erreichbar = async (seite, was) => assert.deepEqual(await seite.evaluate(w => [...document.querySelectorAll(w)].filter(b => {
  b.scrollIntoView({ block:'nearest', inline:'nearest' }); const r = b.getBoundingClientRect();
  return !(r.width && r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight && b.contains(document.elementFromPoint(r.x + r.width/2, r.y + r.height/2)));
}).map(b => b.textContent), was), [], was + ' nicht erreichbar');
// Jeder Teil bekommt ein eigenes Fenster und diese Helfer
async function starte(teil) {
const kontext = await browser.newContext({ viewport:{ width:390, height:780 } });
const s = await kontext.newPage(), fehler = [], anfang = Date.now();
s.on('pageerror', e => fehler.push(e.message)); s.setDefaultTimeout(120000);
const bereit = () => s.waitForFunction('window.humanmed');
const frei = async () => assert.ok(await s.evaluate(() => document.querySelector('canvas').getBoundingClientRect().bottom <= document.querySelector('#bewegen').getBoundingClientRect().top + 1
  || document.querySelector('#bewegen').getBoundingClientRect().height < 780 / 6), 'Bewegungsleiste verdeckt den Körper');
const lage = () => s.evaluate(() => JSON.stringify(humanmed.knochen.map(k => k.quaternion.toArray().concat(k.position.toArray()))));
const an = () => s.evaluate(() => [...document.querySelectorAll('[data-ebene][aria-pressed="true"]')].map(b => b.dataset.ebene).join());
await s.goto(url); await bereit();
await teil({ s, kontext, bereit, frei, lage, an });
assert.deepEqual(fehler, []); await kontext.close();
return Math.round((Date.now() - anfang) / 1000) + ' s';
}
const teile = {};
teile.Bedienung = async ({ s, lage, frei }) => {
await s.click('[data-blatt="ebenen"]'); await erreichbar(s, '[data-ebene]');
for (const e of ['muskeln','kreislauf','nerven','organe','lymphe','baender','haut']) {
  await s.click(`[data-ebene="${e}"]`);
  await s.waitForFunction(id => humanmed.ebenen[id].mesh?.visible, e, { timeout:120000 });
  await s.click(`[data-ebene="${e}"]`);
}
await s.click('[data-blatt="ebenen"]'); await s.click('.hb-lupe'); await s.fill('.hb-suchblatt input', 'femur'); await s.locator('.hb-fund').first().click();
assert.match(await s.locator('#kName').innerText(), /Oberschenkelknochen/);
await s.click('#kZu'); await s.click('[data-blick="0,0,1"]'); await s.waitForTimeout(1500);
let getroffen = false;
for (let y = 150; y < 600 && !getroffen; y += 12) { await s.mouse.click(195, y); getroffen = await s.locator('#karte').isVisible(); }
assert.ok(getroffen, 'Antippen findet nichts'); assert.equal(await s.evaluate(() => location.hash), '', 'Allein bleibt die Adresse, wie sie ist');
await s.click('#kZu'); await s.click('[data-blatt="bewegen"]');
await s.waitForSelector('[data-lauf]');
assert.equal(await s.locator('[data-lauf]').count(), 34);
await erreichbar(s, '[data-lauf], .leiste button');
await frei();
const ruhe = await lage(); assert.equal(JSON.parse(ruhe).length, 33);
await s.locator('[data-lauf]').first().click(); await s.waitForTimeout(600); await frei(); await s.click('#halt'); await s.waitForTimeout(700);
const steht = await lage(); await s.waitForTimeout(300); assert.equal(await lage(), steht, 'Anhalten');
await s.locator('#stand').fill('300'); assert.notEqual(await lage(), steht, 'Bild für Bild');
await s.click('#ruhe'); assert.equal(await lage(), ruhe, 'Grundstellung');
await s.click('#selbst'); await s.click('[data-gelenk="knie"]'); await s.locator('#regler').fill('90'); assert.notEqual(await lage(), ruhe, 'Knie von Hand');
await s.click('#ruhe'); assert.equal(await lage(), ruhe); await s.click('#andere'); await s.click('#selbst');
await s.click('#leben'); await s.waitForTimeout(300); await s.click('#leben');
// Drehen, auch wenn vorher das Loslassen eines Fingers verloren ging
const winkel = () => s.evaluate(() => humanmed.steuerung.getAzimuthalAngle());
await s.waitForTimeout(1200);
await s.evaluate(() => { humanmed.steuerung._pointers.push(77); humanmed.steuerung._pointerPositions[77] = { x:0, y:0 }; });
const vor = await winkel(); await s.mouse.move(150, 300); await s.mouse.down(); await s.mouse.move(260, 300, { steps:5 }); await s.mouse.up(); await s.waitForTimeout(300);
assert.ok(Math.abs(await winkel() - vor) > .3, 'Drehen hängt');
await s.click('[data-blatt="bewegen"]'); await s.click('[data-blatt="ebenen"]'); await s.click('[data-ebene="muskeln"]');
await s.locator('[data-deck="muskeln"]').fill('15');
assert.equal(await s.evaluate(() => humanmed.ebenen.muskeln.mesh.material.opacity), .15);
await s.screenshot({ path:process.env.BILD || '/tmp/durchsicht.png' });
await s.click('[data-ebene="muskeln"]'); await s.click('[data-blatt="ebenen"]');
};
teile.Antippen = async ({ s, kontext, an }) => {
// Einzelansichten: Kopf öffnen, Gehirnteil antippen, zurück
const vorher = await an();
await s.click('[data-blatt="orte"]'); await erreichbar(s, '[data-ort]'); await s.click('[data-ort="kopf"]');
await s.waitForFunction(() => humanmed.ort?.rahmen && humanmed.ebenen.nerven?.mesh?.visible, null, { timeout:120000 });
await erreichbar(s, '[data-szene], #oAus, #zurueck'); await s.locator('[data-szene]', { hasText:/^Gehirn$/ }).click(); await s.waitForTimeout(1500);
const tippe = async () => { const r = await s.evaluate(() => { const r = document.querySelector('canvas').getBoundingClientRect(); return [r.width/2, 56 + (r.height - 56) * .42]; }); await s.mouse.click(...r); };
await tippe(); assert.equal(await s.locator('#kSystem').innerText().then(t => /nerven/i.test(t)), true, 'Gehirnteil antippen');
await s.click('#kNur'); await s.click('#alles'); await s.click('#kZu').catch(() => {});
await s.locator('#oAus').fill('80'); await s.waitForTimeout(900); await tippe(); await s.click('#zurueck');
assert.equal(await an(), vorher, 'Ebenen nach der Einzelansicht'); assert.equal(await s.evaluate(() => humanmed.ort), null);
// Karte: vom Teil zur Einzelansicht
await s.click('.hb-lupe'); await s.fill('.hb-suchblatt input', 'Hippocampus'); await s.locator('.hb-fund').first().click(); await s.click('#kOrt');
await s.waitForFunction(() => humanmed.ort?.def.id === 'kopf' && humanmed.ort.rahmen); await s.click('#zurueck');
// Doppeltippen auf den Kopf
await s.evaluate(() => humanmed.blick([0,0,1])); await s.waitForTimeout(1500);
const stirn = await s.evaluate(() => { const v = humanmed.steuerung.target.clone().set(0, 165, 10).project(humanmed.steuerung.object), r = document.querySelector('canvas').getBoundingClientRect(); return [(v.x + 1) / 2 * r.width, (1 - v.y) / 2 * r.height]; });
// mit festen Zeiten wie von einem Finger; sonst zählte mit, wie langsam dieser Rechner zeichnet
const cdp = await kontext.newCDPSession(s), jetzt = Date.now() / 1000;
await Promise.all([['mousePressed', 0, 1], ['mouseReleased', .04, 1], ['mousePressed', .2, 2], ['mouseReleased', .24, 2]].map(([type, dt, clickCount]) =>
  cdp.send('Input.dispatchMouseEvent', { type, x:stirn[0], y:stirn[1], button:'left', clickCount, timestamp:jetzt + dt })));
await s.waitForFunction(() => humanmed.ort?.def.id === 'kopf' && humanmed.ort.rahmen, null, { timeout:20000 }); await s.click('#zurueck');
};
// alle 34 Bewegungen, auf drei Fenster verteilt; zusammen bewegen sie jedes der 33 Gelenke (geprüft ganz unten)
const bewegt = new Set();
for (const i of [0, 1, 2]) teile['Bewegungen' + (i + 1)] = async ({ s, lage, frei }) => {
await s.click('[data-blatt="bewegen"]'); await s.waitForSelector('[data-lauf]');
for (const id of await s.locator('[data-lauf]').evaluateAll((l, i) => l.map(b => b.dataset.lauf).filter((_, n) => n % 3 === i), i)) {
  if (await s.locator('#andere').isVisible()) await s.click('#andere');
  await s.click(`[data-lauf="${id}"]`); await s.waitForTimeout(250);
  const a = await lage(); let b = a;
  for (let n = 0; n < 20 && b === a; n++) { await s.waitForTimeout(250); b = await lage(); } // wartet auf das nächste Bild
  assert.ok(b !== a, id + ' bewegt sich nicht');
  assert.ok(!/null|NaN/.test(a), id);
  for (const x of [a, b]) JSON.parse(x).forEach((k, i) => { if (Math.abs(k[3]) < .9998) bewegt.add(i); }); // mehr als gut zwei Grad
}
await frei();
};
teile.Einzelansichten = async ({ s }) => {
// Jede Szene jeder Ansicht zeigt etwas, links wie rechts
assert.deepEqual(await s.evaluate(async () => {
  const leer = [];
  for (const o of humanmed.ORTE) for (const r of o.seitig ? [1, -1] : [1]) { await humanmed.oeffne(o, r);
    for (const [i, z] of o.szenen.entries()) { await humanmed.zeigeSzene(i);
      for (const id in z.teile) if (!humanmed.ebenen[id].teile.some(t => humanmed.gehoert(o, r, z, id, t))) leer.push([o.id, r, z.name, id].join(' ')); } }
  humanmed.verlasse(); return leer;
}), []);
};
teile.Bildschirme = async ({ s }) => {
// Computer mit Maus und Handy quer: dieselben Knöpfe ohne Wischen
for (const [width, height] of [[1280,800],[780,360],[360,600]]) {
  await s.setViewportSize({ width, height }); await s.click('[data-blatt="bewegen"]'); await erreichbar(s, '[data-lauf], .leiste button');
  await s.click('[data-lauf="salto"]'); await s.click('#ruhe'); await s.click('[data-blatt="bewegen"]');
  await s.click('[data-blatt="ebenen"]'); await erreichbar(s, '[data-ebene], [data-deck="skelett"], .leiste button'); await s.click('[data-blatt="ebenen"]');
  await s.click('[data-blatt="orte"]'); await erreichbar(s, '[data-ort]'); await s.click('[data-ort="auge"]');
  await s.waitForFunction(() => humanmed.ort?.rahmen); await erreichbar(s, '[data-szene], #oSeite, #oAus, #zurueck'); await s.click('#zurueck');
}
};
teile.Vollbild = async ({ s }) => {
// Lymphe: kein Muster-Knoten zwischen den Füßen, keine Zeigelinien, und von Weitem gut zu sehen
await s.click('[data-blatt="ebenen"]'); await s.click('[data-ebene="lymphe"]'); await s.waitForFunction(() => humanmed.ebenen.lymphe?.mesh?.visible); await s.click('[data-blatt="ebenen"]');
assert.deepEqual(await s.evaluate(() => Object.values(humanmed.ebenen).flatMap(e => e.teile ?? []).filter(t => /[a-z]j$|malleolusi$|^Lymph node$/.test(t.en)).map(t => t.en)), []);
const t = await s.evaluate(() => { const k = humanmed.steuerung.object, v = humanmed.steuerung.target.clone(), c = document.querySelector('canvas'); k.updateMatrixWorld(); let da = 0, n = 0;
  for (const t of humanmed.ebenen.lymphe.teile) if (/popliteal|inguinal|cubital/i.test(t.en)) { t.box.getCenter(v).project(k); n++;
    const x = (v.x + 1) / 2 * c.clientWidth, y = (1 - v.y) / 2 * c.clientHeight; let gut = false;
    for (let a = -9; a <= 9 && !gut; a += 3) for (let b = -9; b <= 9 && !gut; b += 3) gut = humanmed.treffer(x + a, y + b)?.e.id === 'lymphe'; da += gut; }
  return { da, n }; });
assert.ok(t.n > 10 && t.da === t.n, 'Lymphknoten nicht zu sehen: ' + JSON.stringify(t));
// Lymphgefäße: jeder Punkt hängt an einem Ring, sie sind antippbar und als vereinfacht gekennzeichnet
const g = await s.evaluate(() => { const e = humanmed.ebenen.lymphe, l = e.teile.filter(t => t.schema), a = e.mesh.geometry.attributes, w = [];
  for (let v = 0; v < a.teil.count; v++) if (e.teile[a.teil.getX(v)].schema) w.push(-a.knoten.getW(v));
  humanmed.waehle(e, e.teile.find(t => t.en === 'Thoracic duct').nr);
  const r = { n:l.length, min:Math.min(...w), max:Math.max(...w), name:document.querySelector('#kName').textContent, text:document.querySelector('#kSystem').textContent }; humanmed.waehle(null); return r; });
assert.equal(g.n, 24); assert.ok(g.min > .08 && g.max < .4, JSON.stringify(g)); assert.equal(g.name, 'Milchbrustgang'); assert.match(g.text, /vereinfacht/);
// Vollbild: nichts liegt vor dem Körper, der Körper wird größer, ✕ und Esc holen alles zurück
const abstand = () => s.evaluate(() => humanmed.steuerung.object.position.distanceTo(humanmed.steuerung.target)), weit = await abstand();
for (const zu of [() => s.click('#vollbildZu'), () => s.keyboard.press('Escape')]) {
  await s.click('#vollbild'); await s.waitForTimeout(500);
  assert.deepEqual(await s.evaluate(() => [...document.querySelectorAll('header, button, footer > *')].filter(b => b.offsetWidth && b.id !== 'vollbildZu').map(b => b.id || b.textContent)), []);
  assert.equal(await s.evaluate(() => document.querySelector('canvas').clientHeight === innerHeight), true);
  assert.ok(await abstand() < weit - 5, 'Körper nicht größer');
  await zu(); await s.waitForTimeout(500);
  await erreichbar(s, '.leiste button, .blicke button'); assert.ok(Math.abs(await abstand() - weit) < 1);
}
// Angetipptes zeigt im Vollbild nur seinen Namen
await s.click('#vollbild'); await s.evaluate(() => humanmed.waehle(humanmed.ebenen.skelett, 0));
assert.equal(await s.locator('#kName').isVisible(), true); assert.equal(await s.locator('#kHeran').isVisible(), false);
};
teile.Links = async ({ s, bereit, lage, an }) => {
const ruhe = await lage();
// Link von außen: hinspringen und hervorheben, auch aus einer Einzelansicht und einer Bewegung heraus
const springe = async key => { await s.evaluate(async k => { location.hash = 's=' + k; await humanmed.vonLink(); }, key);
  return s.evaluate(() => ({ name:document.querySelector('#karte').hidden ? null : document.querySelector('#kName').textContent, teile:humanmed.gewaehlt?.length ?? 0,
    blau:Object.values(humanmed.ebenen).flatMap(e => e.teile ? e.teile.filter(t => e.stand.image.data[4*t.nr+1]) : []).length })); };
assert.deepEqual(await springe('skeletal-system/femur'), { name:'Oberschenkelknochen', teile:2, blau:2 });
assert.equal((await springe('skeletal-system/tibia')).teile, 2, 'Schienbein links und rechts');
await s.click('[data-blatt="orte"]'); await s.click('[data-ort="kopf"]'); await s.waitForFunction(() => humanmed.ort?.rahmen);
const herz = await springe('cardiovascular-system/heart'); assert.equal(herz.name, 'Herz'); assert.ok(herz.teile > 5); assert.equal(herz.blau, herz.teile);
assert.equal(await an(), 'skelett,kreislauf'); assert.equal(await s.evaluate(() => humanmed.ort), null);
await s.click('#kNur'); await s.click('#kHeran'); await s.click('#alles'); await s.click('#kWeg'); await s.click('#alles');
await s.click('[data-blatt="bewegen"]'); await s.click('[data-lauf="salto"]');
assert.equal((await springe('muscular-system/biceps_brachii')).name, 'Bizeps'); assert.equal(await lage(), ruhe, 'Link beendet die Bewegung');
for (const quatsch of ['gibt/es_nicht', 'constructor', '%E0%A4%A']) { assert.deepEqual(await springe(quatsch), { name:null, teile:0, blau:0 }); assert.match(await s.locator('#meldung').innerText(), /noch nichts/); }
// Jeder Verweis zeigt auf vorhandene Teile und passt ins Bild
assert.deepEqual(await s.evaluate(async () => {
  const schlecht = [], V = await (await fetch('modelle/verweise.json')).json(), v = humanmed.steuerung.target.clone();
  for (const [key, [, wo, , gang]] of Object.entries(V)) {
    if (gang) continue; // Krankheiten mit Gangbild, gleich darunter
    history.replaceState(null, '', '#s=' + key); await humanmed.vonLink();
    const l = humanmed.gewaehlt, k = humanmed.steuerung.object, unten = document.querySelector('#karte').getBoundingClientRect().top; k.updateMatrixWorld();
    const passt = l?.length === Object.values(wo).flat().length && l.every(({ e, nr }) => { const b = e.teile[nr].box; b.getCenter(v).project(k);
      const x = (v.x + 1) / 2 * innerWidth, y = (1 - v.y) / 2 * innerHeight; return x > 0 && x < innerWidth && y > 50 && y < unten; });
    if (!passt) schlecht.push(key);
  }
  return schlecht;
}), []);
// Eine Krankheit aus der Bibliothek: Ihr Gang läuft, die Liste steht offen, die Knöpfe führen zum Eintrag
await s.evaluate(() => { history.replaceState(null, '', '#s=common-diseases/parkinson'); return humanmed.vonLink(); });
assert.equal(await s.locator('#laufName').innerText(), 'Parkinson-Gang'); assert.equal(await s.locator('[data-lauf="parkinson"]').getAttribute('aria-pressed'), 'true');
assert.match(await s.locator('#kLesen').getAttribute('href'), /apps=bibliothek,humanmed#common-diseases\/parkinson$/);
assert.match(await s.locator('#kKasten').getAttribute('href'), /apps=humanmed#common-diseases\/parkinson$/);
await s.click('[data-blatt="bewegen"]');
// Wer im geöffneten Link neu startet, landet wieder dort; ohne Link beginnt alles wie immer
await s.goto(url + '#s=skeletal-system/skull'); await s.reload(); await bereit(); assert.match(await s.locator('#kName').innerText(), /Schädel/); assert.match(await s.locator('#kKasten:visible').getAttribute('href'), /baukasten\/\?apps=humanmed#skeletal-system\/skull$/);
await s.locator('#kNur').click(); await s.locator('#kZu').click(); assert.equal(await s.locator('#kKasten:visible').getAttribute('href'), 'https://holgerbuick.github.io/baukasten/?apps=humanmed');
await s.goto(url); await s.reload(); await bereit(); assert.equal(await s.locator('#karte').isVisible(), false); assert.equal(await an(), 'skelett');
};
teile.Eingebettet = async ({ s }) => {
// Klein in einer anderen Seite (Konsole): das Teil ist zu sehen statt der Knöpfe; größer gezogen ist alles da
await s.setContent(`<body style="margin:0"><script>post = []; weg = []; dreh = []; onmessage = ev => ev.data.method === 'offline' ? weg.push(ev.data.params) : ev.data.method === 'gedreht' ? dreh.push(ev.data.params.blick) : post.push([ev.data.method, ev.data.params.id].join(' ').trim())</script><iframe style="border:0;width:390px;height:290px" src="${url}#s=skeletal-system/femur"></iframe>`);
const f = await (await s.waitForSelector('iframe')).contentFrame();
await f.waitForFunction(() => window.humanmed?.gewaehlt);
// Mitte des gewählten Teils, und was dort obenauf liegt
const mitte = () => f.evaluate(() => {
  const { e, nr } = humanmed.gewaehlt[0], v = e.teile[nr].box.getCenter(humanmed.steuerung.target.clone()); humanmed.steuerung.object.updateMatrixWorld(); v.project(humanmed.steuerung.object);
  const r = document.querySelector('canvas').getBoundingClientRect(), x = (v.x + 1) / 2 * r.width, y = (1 - v.y) / 2 * r.height;
  return { x, y, da:document.elementFromPoint(x, y)?.id };
});
for (const knopf of [null, 'Hinten', 'Vorn']) {
  if (knopf) await f.getByRole('button', { name:knopf }).click();
  assert.equal((await mitte()).da, 'buehne', 'verdeckt');
}
assert.equal(await f.locator('#kName').innerText(), 'Oberschenkelknochen');
// Gemeinsam drehen: Der eigene Blick wird gemeldet, ein fremder übernommen und nicht zurückgemeldet
await s.waitForFunction(() => dreh.at(-1)?.[2] > .9, null, { timeout:5000 }); // Vorn wird gemeldet, mit dem nächsten Bild
const drehe = blick => s.evaluate(b => document.querySelector('iframe').contentWindow.postMessage({ jsonrpc:'2.0', method:'drehe', params:{ blick:b } }, '*'), blick);
const richtung = () => f.evaluate(() => humanmed.steuerung.object.position.clone().sub(humanmed.steuerung.target).normalize().toArray());
const vorher = await s.evaluate(() => dreh.length); await drehe([1, 0, 0]); await s.waitForTimeout(600);
assert.ok((await richtung())[0] > .99, 'drehe'); assert.equal(await s.evaluate(() => dreh.length), vorher, 'kein Echo');
await drehe([0, 0, 1]); await s.waitForTimeout(400);
// Während hier gezogen wird, schwingt die andere App vielleicht noch nach: Der Finger hat Vorrang und wird weiter gemeldet
await s.mouse.move(100, 120); await s.mouse.down(); await s.mouse.move(160, 120, { steps:4 }); await s.waitForTimeout(900);
const gemeldet = await s.evaluate(() => dreh.length); await drehe([0, 0, 1]); await s.waitForTimeout(400);
assert.ok((await richtung())[2] < .99, 'gehalten'); await s.mouse.move(220, 120, { steps:4 }); await s.waitForTimeout(400); assert.ok(await s.evaluate(() => dreh.length) > gemeldet, 'wird gemeldet');
await s.mouse.up(); await s.waitForTimeout(1500); await drehe([0, 0, 1]); await s.waitForTimeout(400); assert.ok((await richtung())[2] > .99, 'nach dem Loslassen gilt wieder der fremde Blick');
// Strg + Ziehen dreht (statt zu schieben)
const ziel = await f.evaluate(() => humanmed.steuerung.target.toArray()), alt = await richtung();
await s.keyboard.down('Control'); await s.mouse.move(100, 120); await s.mouse.down(); await s.mouse.move(180, 140, { steps:6 }); await s.mouse.up(); await s.keyboard.up('Control'); await s.waitForTimeout(900);
assert.ok(Math.abs((await richtung())[0] - alt[0]) > .1, 'Strg dreht'); assert.deepEqual((await f.evaluate(() => humanmed.steuerung.target.toArray())).map(Math.round), ziel.map(Math.round), 'Strg schiebt nicht');
await f.getByRole('button', { name:'Vorn' }).click(); await s.waitForTimeout(400);
for (const w of ['header', '.leiste', '#ebenen', '#kHeran']) assert.equal(await f.locator(w).isVisible(), false, w); // klein: nur der Körper und der Name
// Rückweg: Antippen meldet der anderen Seite den Eintrag, ein Sprung von außen nicht; danach geht der Sprung zum vorigen Teil wieder
const post = () => s.evaluate(() => post.splice(0)), tippe = async en => {
  const [x, y] = await f.evaluate(en => { const t = humanmed.ebenen.skelett.teile.find(t => t.en === en && t.s === 'l'), v = t.box.getCenter(humanmed.steuerung.target.clone()), k = humanmed.steuerung.object;
    k.updateMatrixWorld(); v.project(k); return [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * document.querySelector('canvas').clientHeight]; }, en);
  await s.mouse.click(x, y); await s.waitForFunction(() => post.length); return post(); };
await s.waitForFunction(() => post.length); assert.deepEqual(await post(), ['bereit']);
await s.waitForTimeout(800);
const stand = () => f.evaluate(() => humanmed.steuerung.target.toArray().map(Math.round)), davor = await stand();
assert.deepEqual(await tippe('Femur'), ['gewaehlt skeletal-system/femur']); assert.equal(await f.locator('#kKasten').isHidden(), true);
await s.waitForTimeout(900); assert.deepEqual(await stand(), davor, 'Angetipptes bleibt, wo es ist');
await f.evaluate(() => { humanmed.steuerung.target.y -= 30; humanmed.steuerung.object.position.y -= 30; }); await s.waitForTimeout(500);
assert.deepEqual(await tippe('Tibia'), ['gewaehlt skeletal-system/tibia']); assert.match(await f.locator('#kName').innerText(), /Schienbein/);
await s.evaluate(u => document.querySelector('iframe').contentWindow.location.replace(u), url + '#s=skeletal-system/femur');
await f.waitForFunction(() => humanmed.gewaehlt?.length === 2 && /Oberschenkel/.test(document.querySelector('#kName').textContent)); await s.waitForTimeout(500); assert.deepEqual(await post(), []);
// Ein leeres # zeigt wieder das ganze Skelett, die Knöpfe für die Ebenen sind da und nichts Verdecktes
await s.evaluate(u => document.querySelector('iframe').contentWindow.location.replace(u), url + '#');
await f.waitForFunction(() => !humanmed.gewaehlt && [...document.querySelectorAll('#ebenen [aria-pressed=true]')].length === 1);
// klein bleibt von der Leiste nur „Ebenen“
assert.deepEqual(await f.locator('.leiste button:visible').allInnerTexts().then(t => t.length), 1); assert.deepEqual(await post(), []);
await f.locator('.leiste [data-blatt="ebenen"]').click(); await f.locator('#ebenen [data-ebene]').nth(1).click(); await f.waitForFunction(() => document.querySelectorAll('#ebenen [aria-pressed=true]').length === 2);
await f.locator('.leiste [data-blatt="ebenen"]').click();
await s.evaluate(u => document.querySelector('iframe').contentWindow.location.replace(u), url + '#s=skeletal-system/femur');
await f.waitForFunction(() => humanmed.gewaehlt?.length === 2); await s.waitForTimeout(500);
// Jedes Teil führt höchstens zu einem Eintrag
const schon = new Set(); for (const [key, [, wo, eigene = wo]] of Object.entries(JSON.parse(fs.readFileSync('modelle/verweise.json')))) for (const [id, l] of Object.entries(eigene)) for (const nr of l) { assert.ok(!schon.has(id + nr), key); schon.add(id + nr); }
assert.ok(schon.size > 2400);
await s.waitForFunction(() => { const w = weg.at(-1); return w && (w.fehler || w.fertig === w.gesamt); }); assert.deepEqual(await s.evaluate(() => weg.at(-1)), { fertig:13, gesamt:13 });
await s.setViewportSize({ width:760, height:780 }); await s.evaluate(() => { document.querySelector('iframe').style.width = '760px'; }); await s.waitForTimeout(300);
assert.equal((await mitte()).da, 'buehne', 'quer verdeckt');
await s.evaluate(() => { document.querySelector('iframe').style.cssText = 'border:0;width:390px;height:640px'; });
await f.waitForFunction(() => innerHeight === 640 && !document.documentElement.classList.contains('klein-drin'));
for (const w of ['header', '.leiste', '#kHeran']) assert.equal(await f.locator(w).isVisible(), true, w);
await s.waitForTimeout(300); assert.equal((await mitte()).da, 'buehne', 'groß verdeckt');
};
teile.OhneNetz = async ({ s, kontext, bereit }) => {
const namen = fs.readdirSync('modelle'), fehlt = () => s.evaluate(async namen => { const da = (await (await caches.open((await (await fetch('sw.js')).text()).match(/humanmed-\d+/)[0])).keys()).map(k => k.url); return namen.filter(n => !da.some(u => u.endsWith('/modelle/' + n))); }, namen);
for (let i = 0; i < 60 && (await fehlt()).length; i++) await s.waitForTimeout(500);
assert.deepEqual(await fehlt(), [], 'nicht für unterwegs gespeichert');
await kontext.setOffline(true);
await s.reload(); await bereit();
await s.click('[data-blatt="ebenen"]'); await s.click('[data-ebene="nerven"]'); await s.waitForFunction(() => humanmed.ebenen.nerven.mesh?.visible, null, { timeout:120000 });
};
// Erkennen: Ein Teil glimmt, vier Namen aus derselben Ebene stehen zur Wahl
teile.Erkennen = async ({ s }) => {
const frage = () => s.evaluate(() => { const l = humanmed.puzzle.lauf, t = humanmed.puzzle.teil; return { richtig:t && l.optionen.indexOf(t), namen:l.optionen.map(o => o.stamm), ebenen:l.optionen.map(o => o.ebene) }; });
const antworten = s.locator('#pAntworten button'), stand = () => s.locator('#pStand').innerText();
const spiele = async () => { await s.click('#pStart'); await s.waitForFunction(() => humanmed.puzzle.lauf && humanmed.puzzle.teil); await s.waitForTimeout(1500); };
const pruefe = async was => {
  const f = await frage();
  assert.equal(f.namen.length, 4, was); assert.equal(new Set(f.namen).size, 4, was + ': doppelte Namen ' + f.namen);
  assert.equal(new Set(f.ebenen).size, 1, was + ': gemischte Ebenen ' + f.ebenen);
  assert.deepEqual(await antworten.allInnerTexts(), f.namen);
  return f;
};
await s.click('#puzzleKnopf'); await s.click('[data-art="raten"]'); await s.click('[data-pe="organe"]'); await s.click('[data-pe="muskeln"]'); await s.selectOption('#pOrt', '');
await spiele();
assert.equal(await s.locator('#pRing').count(), 0, 'kein Ring mehr');
for (let i = 0; i < 6; i++) { await pruefe('Mann ' + i); await s.click('#pWeiter'); }
await erreichbar(s, '[data-antwort], #pWeiter, #pAnders, #pRaus');
await s.setViewportSize({ width:844, height:390 }); await erreichbar(s, '[data-antwort], #pWeiter, #pAnders, #pRaus'); await s.setViewportSize({ width:390, height:780 });
let f = await pruefe('falsch'); await antworten.nth((f.richtig + 1) % 4).click();
assert.match(await s.locator('#pName').innerText(), /✗ Das war:/); assert.equal(await s.locator('#pAntworten .falsch').count(), 1); assert.equal(await s.locator('#pAntworten .richtig').count(), 1);
assert.match(await stand(), /^0 /); await s.click('#pWeiter');
f = await pruefe('richtig'); await antworten.nth(f.richtig).click(); assert.match(await stand(), /^1 /);
await s.waitForFunction(() => !document.querySelector('#pAntworten button:disabled')); // von selbst weiter
await s.screenshot({ path:'/tmp/erkennen.png' });
// Frau, Lernliste und ganzes Buch
await s.click('#pAnders'); assert.match(await s.locator('#pStart').innerText(), /Weiterspielen \(1 erkannt/);
await s.click('[data-wer="frau"]'); await spiele(); await pruefe('Frau');
await s.click('#pAnders'); await s.click('[data-wer="mann"]'); await s.selectOption('#pOrt', 'buch:digestive-system'); await spiele(); await pruefe('Buch');
await s.evaluate(() => localStorage.setItem('hb:kartensets', JSON.stringify([{ id:'x', name:'Knochen', ids:['skeletal-system/femur'] }])));
await s.click('#pAnders'); await s.click('#pZu'); await s.click('#puzzleKnopf'); await s.selectOption('#pOrt', 'set:x'); await spiele();
f = await pruefe('Lernliste'); await antworten.nth(f.richtig).click();
await s.waitForFunction(() => /Geschafft/.test(document.querySelector('#pName').textContent));
assert.equal(await antworten.count(), 0);
};
teile.Puzzle = async ({ s, an }) => {
// Server zum Speichern nachgestellt (wie lernstand.mjs: Version prüfen, sonst 409)
const ablage = new Map(), kopf = { 'access-control-allow-origin':'*', 'access-control-allow-headers':'x-version', 'access-control-allow-methods':'GET, PUT', 'access-control-expose-headers':'x-version' };
const speicher = k => k.route('https://insel.tsoo.de/**', async r => {
  const q = r.request(), u = new URL(q.url()), id = u.pathname.split('/').pop();
  // ?wait: erst antworten, wenn ein anderes Gerät etwas gespeichert hat
  if (q.method() === 'GET' && u.searchParams.has('wait')) { const v = q.headers()['x-version']; for (let i = 0; i < 100 && ablage.get(id)?.v === v; i++) await new Promise(ja => setTimeout(ja, 250)); }
  const alt = ablage.get(id);
  if (q.method() === 'OPTIONS') return r.fulfill({ status:204, headers:kopf });
  if (q.method() === 'GET') return alt ? r.fulfill({ status:200, headers:{ ...kopf, 'x-version':alt.v }, body:alt.b }) : r.fulfill({ status:404, headers:kopf });
  if ((q.headers()['x-version'] ?? '') !== (alt?.v ?? 'new')) return r.fulfill({ status:409, headers:kopf });
  const v = 'v' + (+(alt?.v.slice(1) ?? 0) + 1); ablage.set(id, { v, b:q.postDataBuffer() }); return r.fulfill({ status:204, headers:{ ...kopf, 'x-version':v } });
});
await speicher(s.context());
const vorher = await an();
await s.click('#puzzleKnopf'); await erreichbar(s, '[data-wer], [data-fein], [data-pe], #pStart, #pZu, #pOnlineKnopf');
const warte = async seite => { await seite.waitForFunction('window.humanmed'); await seite.waitForFunction(() => humanmed.puzzle.lauf?.rahmen && humanmed.puzzle.teil); await seite.waitForTimeout(1200); };
const spiele = async () => { await s.click('#pStart'); await warte(s); return s.evaluate(() => humanmed.puzzle.lauf.teile.length); };
const lage = seite => seite.evaluate(() => { const t = humanmed.puzzle.teil; return [humanmed.puzzle.teilBild(), humanmed.puzzle.bild(t.home)]; });
const da = seite => seite.evaluate(() => humanmed.puzzle.lauf.teile.filter(p => p.da).length);
const ziehe = async () => {
  const n = await da(s), [von, nach] = await lage(s);
  await s.mouse.move(von.x, von.y); await s.mouse.down(); await s.mouse.move(nach.x, nach.y, { steps:6 }); await s.mouse.up();
  assert.equal(await da(s), n + 1, 'Teil rastet nicht ein');
};
await s.setViewportSize({ width:1280, height:800 });
assert.ok(await spiele() > 20, 'Handknochen fein'); await ziehe(); await s.screenshot({ path:process.env.BILD || '/tmp/puzzle-hand.png' });
// Körper drehen: Das lose Teil bleibt, wo es ist, und dreht sich nicht mit
const sicht = () => s.evaluate(() => { const t = humanmed.puzzle.teil; const c = humanmed.steuerung.object; c.updateMatrixWorld(); const m = c.matrixWorldInverse.clone().multiply(t.netz.matrixWorld); return [...humanmed.puzzle.teilBild ? Object.values(humanmed.puzzle.teilBild()) : [], ...m.elements.slice(0, 3).map(x => x / Math.hypot(...m.elements.slice(0, 3)))].map(x => Math.round(x * 100) / 100 + 0); });
const vorDrehen = await sicht();
await s.mouse.move(400, 300); await s.mouse.down(); await s.mouse.move(620, 330, { steps:8 }); await s.mouse.up(); await s.waitForTimeout(1500);
assert.deepEqual(await sicht(), vorDrehen, 'Teil dreht sich mit dem Körper');
await s.click('[data-blick="0,0,1"]'); await s.waitForTimeout(800);
await s.click('#pAnders'); await s.click('[data-fein="0"]'); await s.selectOption('#pOrt', ''); for (const e of ['muskeln','kreislauf','nerven','organe']) await s.click(`[data-pe="${e}"]`);
const grob = await spiele(); assert.ok(grob > 40 && grob < 200, 'grob: ' + grob); await ziehe();
// „Lösen“: Das Teil fliegt hin, erst dann zeigt es der Körper
const flug = await s.evaluate(() => { document.querySelector('#pEin').click(); const p = humanmed.puzzle.lauf.teile.find(q => q.fliegt); return p && [p.da, p.nrn.some(([e, n]) => humanmed.puzzle.zeigt(e, n))]; });
assert.deepEqual(flug, [true, false], 'Teil fliegt nicht');
await s.waitForFunction(() => !humanmed.puzzle.lauf.teile.some(q => q.fliegt));
for (let i = 0; i < 8; i++) await s.click('#pEin');
await s.screenshot({ path:'/tmp/puzzle-ganz.png' });
await s.click('#pAnders'); await s.click('[data-wer="frau"]'); assert.ok(await spiele() > 60, 'Frau'); await ziehe();
assert.equal(await s.locator('#pKarte').isVisible(), false);
for (let i = 0; i < 30; i++) await s.click('#pEin');
await s.screenshot({ path:'/tmp/puzzle-frau.png' });
// Lernliste aus der Lern-App als Puzzle, und zurück als Vormerkung
await s.click('#pAnders'); await s.click('[data-wer="mann"]');
await s.evaluate(() => { localStorage.setItem('hb:kartensets', JSON.stringify([{ id:'x', name:'Meine Knochen', ids:['skeletal-system/femur','skeletal-system/humerus','digestive-system/liver','x/gibtsnicht'] }])); });
await s.click('#pZu'); await s.click('#puzzleKnopf'); await s.selectOption('#pOrt', 'set:x');
assert.equal(await spiele(), 3, 'Lernliste'); await ziehe(); await s.click('#pKarte');
assert.equal((await s.evaluate(() => JSON.parse(localStorage.getItem('hb:lernliste')))).length, 1);
await s.click('#pAnders'); await s.selectOption('#pOrt', 'buch:digestive-system'); assert.ok(await spiele() > 8, 'ganzes Buch'); await ziehe();
await s.click('#pAnders'); await s.selectOption('#pOrt', 'set:x');
assert.match(await s.locator('#pStart').innerText(), /Weiterspielen \(1 /);
await spiele(); assert.equal(await da(s), 1, 'Stand der Lernliste');
// Anderswohin und zurück, schließen und neu öffnen: dasselbe Teil, derselbe Stand
const name = await s.locator('#pName').innerText();
await s.reload(); await warte(s);
assert.equal(await s.locator('#pName').innerText(), name, 'Nach dem Neuladen'); assert.equal(await da(s), 1);
await s.evaluate(() => { location.hash = '#s=skeletal-system/femur'; }); await s.waitForFunction(() => !humanmed.puzzle.spielt);
await s.click('#puzzleKnopf'); await warte(s); assert.equal(await da(s), 1, 'Nach anderer Ansicht');
// Online mit einem Code; ein zweites Gerät bekommt den Stand
await s.click('#pAnders'); await s.click('#pOnlineKnopf'); await s.getByRole('button', { name:'Neuen Code erstellen' }).click();
await s.getByText('Alles ist abgeglichen').waitFor(); await s.getByRole('button', { name:'Schließen' }).last().click();
const code = await s.evaluate(() => localStorage.getItem('hb:code')); assert.equal(code.length, 16); assert.ok(ablage.size >= 1);
const handy = await s.context().browser().newContext({ viewport:{ width:390, height:780 }, hasTouch:true, isMobile:true }), h = await handy.newPage();
await speicher(handy);
await h.goto(s.url().split('#')[0]); await h.waitForFunction('window.humanmed'); await h.tap('#puzzleKnopf'); await h.tap('#pOnlineKnopf'); await h.getByLabel('Code vom anderen Gerät').fill(code); await h.getByRole('button', { name:'Verbinden', exact:true }).tap(); await h.getByText('Alles ist abgeglichen').waitFor(); await h.locator('dialog.hb-stand .hb-zu').tap();
await h.waitForFunction(() => document.querySelector('#pStart').textContent.startsWith('Weiterspielen'), null, { timeout:15000 });
await h.tap('#pStart'); await warte(h); assert.equal(await da(h), 1, 'Stand vom anderen Gerät');
await erreichbar(h, '#pRaus, #pTipp, #pWeiter, #pEin, #pKarte, #pAnders');
assert.equal(await h.locator('.leiste').isVisible(), false);
assert.ok(await h.evaluate(() => document.querySelector('#puzzle').getBoundingClientRect().height) < 130, 'Fenster beim Spielen zu groß');
await h.screenshot({ path:'/tmp/puzzle-handy.png' });
const [von, nach] = await lage(h);
const cdp = await handy.newCDPSession(h), finger = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints:type === 'touchEnd' ? [] : [{ x, y }] });
await finger('touchStart', von.x, von.y); for (let i = 1; i <= 6; i++) await finger('touchMove', von.x + (nach.x - von.x) * i / 6, von.y + (nach.y - von.y) * i / 6); await finger('touchEnd');
await h.waitForFunction(() => humanmed.puzzle.lauf.teile.filter(p => p.da).length === 2, null, { timeout:10000 }); await h.screenshot({ path:'/tmp/puzzle-finger.png' });
await h.tap('#pAnders'); await h.selectOption('#pOrt', 'fuss'); await h.tap('#pStart');
// Auftakt: zusammengesetzt, dann fliegen die Teile auseinander, auch viele in wenigen Sekunden
await h.waitForFunction(() => humanmed.puzzle.lauf?.auftakt); assert.equal(await h.locator('#pEin').isVisible(), false);
await h.screenshot({ path:'/tmp/puzzle-auftakt.png' }); await warte(h);
// Live: Was am Handy eingesetzt wird, erscheint am Rechner, ohne Neuladen
await h.tap('#pAnders'); await h.selectOption('#pOrt', 'set:x');
await s.waitForFunction(() => document.querySelector('#pOrt').value === 'set:x', null, { timeout:30000 });   // schon die Wahl kommt herüber
await s.click('#pStart'); await warte(s);
const bisher = await da(s); await h.tap('#pStart'); await warte(h); await h.tap('#pEin');
await s.waitForFunction(n => humanmed.puzzle.lauf.teile.filter(p => p.da).length > n, bisher, { timeout:30000 });
await h.tap('#pRaus'); await handy.close(); await s.click('#pRaus');   // beendet das Puzzle
assert.equal(await an(), vorher, 'Ebenen nach dem Puzzle');
};
const wahl = Object.entries(teile).filter(([name]) => !process.argv[2] || name.startsWith(process.argv[2]));
assert.ok(wahl.length, 'Diesen Teil gibt es nicht');
const schief = [], alleBewegungen = wahl.filter(([name]) => name.startsWith('Bewegungen')).length === 3;
// höchstens vier zugleich, sonst bremsen sie sich gegenseitig
await Promise.all([1, 2, 3, 4].map(async () => { for (let w; (w = wahl.shift());) await starte(w[1]).then(t => console.log(w[0], 'gut', t), f => { console.error(w[0], 'SCHIEF', f); schief.push(w[0]); }); }));
await browser.close(); server.close();
if (alleBewegungen && !schief.length) for (let i = 0; i < 33; i++) assert.ok(bewegt.has(i), 'Gelenk ' + i + ' bewegt sich nie');
if (schief.length) process.exit(1);
console.log('Alles in Ordnung');
