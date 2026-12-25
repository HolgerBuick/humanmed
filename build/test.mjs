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
const frei = async () => assert.ok(await s.evaluate(() => document.querySelector('canvas').getBoundingClientRect().bottom <= document.querySelector('#bewegen').getBoundingClientRect().top + 1
  || document.querySelector('#bewegen').getBoundingClientRect().height < 780 / 6), 'Bewegungsleiste verdeckt den Körper');
await frei();
const lage = () => s.evaluate(() => JSON.stringify(humanmed.knochen.map(k => k.quaternion.toArray().concat(k.position.toArray()))));
const ruhe = await lage();
for (const id of await s.locator('[data-lauf]').evaluateAll(l => l.map(b => b.dataset.lauf))) {
  await s.click(`[data-lauf="${id}"]`); await s.waitForTimeout(250);
  const a = await lage(); await s.waitForTimeout(250); assert.notEqual(await lage(), a, id + ' bewegt sich nicht');
  assert.ok(!/null|NaN/.test(a), id);
}
await frei(); await s.click('#halt'); await s.waitForTimeout(700);
const steht = await lage(); await s.waitForTimeout(300); assert.equal(await lage(), steht, 'Anhalten');
await s.locator('#stand').fill('300'); assert.notEqual(await lage(), steht, 'Bild für Bild');
await s.click('#ruhe'); assert.equal(await lage(), ruhe, 'Grundstellung');
await s.click('#selbst'); await s.click('[data-gelenk="knie"]'); await s.locator('#regler').fill('90'); assert.notEqual(await lage(), ruhe, 'Knie von Hand');
await s.click('#ruhe'); assert.equal(await lage(), ruhe); await s.click('#selbst');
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
await s.waitForFunction(async () => (await (await caches.open('humanmed-3')).keys()).length >= 15, null, { timeout:120000, polling:1000 });
await kontext.setOffline(true);
await s.reload(); await bereit();
await s.click('[data-ebene="nerven"]'); await s.waitForFunction(() => humanmed.ebenen.nerven.mesh?.visible, null, { timeout:120000 });
assert.deepEqual(fehler, []);
console.log('Alles in Ordnung');
await browser.close(); server.close();
