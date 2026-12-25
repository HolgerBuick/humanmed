// Rauchtest: App laden, alle Ebenen, Antippen, Suche, Bewegung, ohne Netz.  npm run seite && npm test
import { createRequire } from 'module';
import http from 'http';
import fs from 'fs';
import path from 'path';
import assert from 'assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright');
const typ = { '.html':'text/html', '.js':'text/javascript', '.json':'application/json', '.png':'image/png', '.webmanifest':'application/manifest+json' };
const server = http.createServer((q, a) => {
  let p = path.join(process.cwd(), q.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html';
  if (!fs.existsSync(p)) { a.writeHead(404); return a.end(); }
  a.writeHead(200, { 'content-type':typ[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(a);
});
await new Promise(r => server.listen(0, r));
const url = `http://localhost:${server.address().port}/`;
const browser = await chromium.launch({ args:['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const kontext = await browser.newContext({ viewport:{ width:390, height:780 } });
const s = await kontext.newPage(), fehler = [];
s.on('pageerror', e => fehler.push(e.message));
const bereit = () => s.waitForFunction('window.humanmed', null, { timeout:120000 });
await s.goto(url); await bereit();
for (const e of ['muskeln','kreislauf','nerven','organe','lymphe','baender','haut']) {
  await s.click(`[data-ebene="${e}"]`);
  await s.waitForFunction(id => humanmed.ebenen[id].mesh?.visible, e, { timeout:120000 });
  await s.click(`[data-ebene="${e}"]`);
}
await s.fill('#suche', 'femur'); await s.locator('#funde button').first().click();
assert.match(await s.locator('#kName').innerText(), /Oberschenkelknochen/);
await s.click('#kZu'); await s.click('[data-blick="0,0,1"]'); await s.waitForTimeout(1500);
let getroffen = false;
for (let y = 150; y < 600 && !getroffen; y += 12) { await s.mouse.click(195, y); getroffen = await s.locator('#karte').isVisible(); }
assert.ok(getroffen, 'Antippen findet nichts');
await s.click('#kZu'); await s.click('[data-blatt="bewegen"]');
await s.waitForSelector('[data-lauf]');
assert.equal(await s.locator('[data-lauf]').count(), 21);
// Alles muss ohne seitliches Schieben erreichbar sein; in Listen darf man nur senkrecht scrollen
const erreichbar = async (seite, was) => assert.deepEqual(await seite.evaluate(w => [...document.querySelectorAll(w)].filter(b => {
  b.scrollIntoView({ block:'nearest', inline:'nearest' }); const r = b.getBoundingClientRect();
  return !(r.width && r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight && b.contains(document.elementFromPoint(r.x + r.width/2, r.y + r.height/2)));
}).map(b => b.textContent), was), [], was + ' nicht erreichbar');
await erreichbar(s, '[data-lauf], .leiste button, [data-ebene]');
const frei = async () => assert.ok(await s.evaluate(() => document.querySelector('canvas').getBoundingClientRect().bottom <= document.querySelector('#bewegen').getBoundingClientRect().top + 1
  || document.querySelector('#bewegen').getBoundingClientRect().height < 780 / 6), 'Bewegungsleiste verdeckt den Körper');
await frei();
const lage = () => s.evaluate(() => JSON.stringify(humanmed.knochen.map(k => k.quaternion.toArray().concat(k.position.toArray()))));
const ruhe = await lage(), bewegt = new Set(); assert.equal(JSON.parse(ruhe).length, 33);
for (const id of await s.locator('[data-lauf]').evaluateAll(l => l.map(b => b.dataset.lauf))) {
  if (await s.locator('#andere').isVisible()) await s.click('#andere');
  await s.click(`[data-lauf="${id}"]`); await s.waitForTimeout(250);
  const a = await lage(); await s.waitForTimeout(250); assert.notEqual(await lage(), a, id + ' bewegt sich nicht');
  assert.ok(!/null|NaN/.test(a), id);
  JSON.parse(a).forEach((k, i) => { if (Math.abs(k[3]) < .9998) bewegt.add(i); }); // mehr als gut zwei Grad
}
for (let i = 0; i < 33; i++) assert.ok(bewegt.has(i), 'Gelenk ' + i + ' bewegt sich nie');
await frei(); await s.click('#halt'); await s.waitForTimeout(700);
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
await s.click('[data-blatt="durchsicht"]'); await s.click('[data-ebene="muskeln"]');
await s.locator('[data-deck="muskeln"]').fill('15');
assert.equal(await s.evaluate(() => humanmed.ebenen.muskeln.mesh.material.opacity), .15);
await s.screenshot({ path:process.env.BILD || '/tmp/durchsicht.png' });
await s.click('[data-ebene="muskeln"]'); await s.click('[data-blatt="durchsicht"]');
// Einzelansichten: Kopf öffnen, Gehirnteil antippen, zurück
const an = () => s.evaluate(() => [...document.querySelectorAll('[data-ebene][aria-pressed="true"]')].map(b => b.dataset.ebene).join());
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
await s.fill('#suche', 'Hippocampus'); await s.locator('#funde button').first().click(); await s.click('#kOrt');
await s.waitForFunction(() => humanmed.ort?.def.id === 'kopf' && humanmed.ort.rahmen); await s.click('#zurueck');
// Doppeltippen auf den Kopf
await s.evaluate(() => humanmed.blick([0,0,1])); await s.waitForTimeout(1500);
const stirn = await s.evaluate(() => { const v = humanmed.steuerung.target.clone().set(0, 165, 10).project(humanmed.steuerung.object), r = document.querySelector('canvas').getBoundingClientRect(); return [(v.x + 1) / 2 * r.width, (1 - v.y) / 2 * r.height]; });
await s.mouse.dblclick(...stirn, { delay:20 }); await s.waitForFunction(() => humanmed.ort?.def.id === 'kopf' && humanmed.ort.rahmen); await s.click('#zurueck');
// Jede Szene jeder Ansicht zeigt etwas, links wie rechts
assert.deepEqual(await s.evaluate(async () => {
  const leer = [];
  for (const o of humanmed.ORTE) for (const r of o.seitig ? [1, -1] : [1]) { await humanmed.oeffne(o, r);
    for (const [i, z] of o.szenen.entries()) { await humanmed.zeigeSzene(i);
      for (const id in z.teile) if (!humanmed.ebenen[id].teile.some(t => humanmed.gehoert(o, r, z, id, t))) leer.push([o.id, r, z.name, id].join(' ')); } }
  humanmed.verlasse(); return leer;
}), []);
// Computer mit Maus und Handy quer: dieselben Knöpfe ohne Wischen
for (const [width, height] of [[1280,800],[780,360],[360,600]]) {
  await s.setViewportSize({ width, height }); await s.click('[data-blatt="bewegen"]'); await erreichbar(s, '[data-lauf], .leiste button, [data-ebene]');
  await s.click('[data-lauf="salto"]'); await s.click('#ruhe'); await s.click('[data-blatt="bewegen"]');
  await s.click('[data-blatt="orte"]'); await erreichbar(s, '[data-ort]'); await s.click('[data-ort="auge"]');
  await s.waitForFunction(() => humanmed.ort?.rahmen); await erreichbar(s, '[data-szene], #oSeite, #oAus, #zurueck'); await s.click('#zurueck');
}
await s.setViewportSize({ width:390, height:780 });
await s.waitForFunction(async () => (await (await caches.open('humanmed-4')).keys()).length >= 15, null, { timeout:120000, polling:1000 });
await kontext.setOffline(true);
await s.reload(); await bereit();
await s.click('[data-ebene="nerven"]'); await s.waitForFunction(() => humanmed.ebenen.nerven.mesh?.visible, null, { timeout:120000 });
assert.deepEqual(fehler, []);
console.log('Alles in Ordnung');
await browser.close(); server.close();
