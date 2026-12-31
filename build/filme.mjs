// Dreht aus den Bewegungen (modelle/bewegungen.bin) kurze Filme für das gemeinsame Regal: So kann jede App sie zeigen, auch ohne 3D und ohne Netz.
//   npm run seite && node build/filme.mjs [Kennung …]   ->  ../colab-knowledge-graph/buecher/moves/<Kennung>.webm und stand.json
// Welche gedreht werden, steht dort in moves.txt. stand.json merkt sich, aus welcher Bewegung ein Film entstand; der Baukasten (tests/bezuege.py) meldet veraltete.
import { createRequire } from 'module';
import { spawn } from 'child_process';
import { once } from 'events';
import { createHash } from 'crypto';
import http from 'http';
import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
const { chromium } = createRequire(import.meta.url)('playwright');
const ZIEL = process.env.FILME ?? '../colab-knowledge-graph/buecher/moves', B = 400, H = 560, RATE = 25, MINDESTENS = 3; // Sekunden: kurze Schleifen mehrmals, damit der Film nicht dauernd neu ansetzt
const puffer = zlib.gunzipSync(fs.readFileSync('modelle/bewegungen.bin')), n = puffer.readUInt32LE(0), kopf = JSON.parse(puffer.subarray(4, 4 + n));
const BREIT = JSON.parse(fs.readFileSync('modelle/gelenke.json')).eltern.length * 3 + 3, liste = {};
let o = 4 + n;
for (const l of kopf.liste) { const ende = o + l.bilder * BREIT * 2; liste[l.id] = { ...l, summe:createHash('sha1').update(puffer.subarray(o, ende)).update(l.blick.join()).digest('hex').slice(0, 12) }; o = ende; }
const gewollt = fs.readFileSync(path.join(ZIEL, 'moves.txt'), 'utf8').split('\n').filter(z => z.trim() && !'#='.includes(z[0])).map(z => z.split('|')[0].trim());
const nur = process.argv.slice(2), offen = gewollt.filter(id => !nur.length || nur.includes(id));
for (const id of offen) if (!liste[id]) throw new Error('unbekannte Bewegung ' + id);

const typ = { '.html':'text/html', '.js':'text/javascript', '.json':'application/json' };
const server = http.createServer((q, a) => {
  let p = path.join(process.cwd(), q.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html';
  if (!fs.existsSync(p)) { a.writeHead(404); return a.end(); }
  a.writeHead(200, { 'content-type':typ[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(a);
});
await new Promise(r => server.listen(0, r));
const browser = await chromium.launch({ args:['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const stand = fs.existsSync(path.join(ZIEL, 'stand.json')) ? JSON.parse(fs.readFileSync(path.join(ZIEL, 'stand.json'))) : {};
async function drehe() {
  const s = await browser.newPage({ viewport:{ width:B, height:H }, serviceWorkers:'block' });
  await s.goto(`http://localhost:${server.address().port}/`); await s.waitForFunction('window.humanmed');
  await s.addStyleTag({ content:'#vollbildZu { display:none !important; }' });
  await s.click('[data-blatt="bewegen"]'); await s.waitForSelector('[data-lauf]', { state:'attached' });
  for (let id; id = offen.shift();) {
    await s.evaluate(id => { document.documentElement.classList.remove('nur-bild'); document.querySelector(`[data-lauf="${id}"]`).click(); }, id);
    await s.waitForFunction(id => humanmed.lauf?.id === id, id);
    await s.evaluate(() => { document.documentElement.classList.add('nur-bild'); dispatchEvent(new Event('resize')); humanmed.setzeStand(0); humanmed.blick(humanmed.lauf.blick); });
    const { bilder, summe } = liste[id], datei = path.join(ZIEL, id + '.webm'), mal = Math.ceil(MINDESTENS * RATE / bilder);
    const roh = [];
    for (let i = 0; i < bilder; i++) {
      await s.evaluate(x => { humanmed.setzeStand(x); return new Promise(ja => requestAnimationFrame(() => requestAnimationFrame(ja))); }, (i + .001) / bilder);
      roh.push(await s.screenshot({ type:'jpeg', quality:95 }));
    }
    const f = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', RATE, '-i', '-', '-an', '-c:v', 'libvpx-vp9', '-pix_fmt', 'yuv420p', '-crf', '40', '-deadline', 'good', '-cpu-used', '2', '-g', '250', '-b:v', '0', '-row-mt', '1', datei], { stdio:['pipe', 'inherit', 'inherit'] });
    for (let m = 0; m < mal; m++) for (const b of roh) if (!f.stdin.write(b)) await once(f.stdin, 'drain');
    f.stdin.end(); const [code] = await once(f, 'close'); if (code) throw new Error('ffmpeg: ' + id);
    stand[id] = summe; console.log(id.padEnd(14), bilder, 'Bilder ×', mal, Math.round(fs.statSync(datei).size / 1024) + ' KB');
  }
}
await Promise.all([1, 2, 3].map(drehe));
fs.writeFileSync(path.join(ZIEL, 'stand.json'), JSON.stringify(Object.fromEntries(Object.entries(stand).filter(([id]) => gewollt.includes(id)).sort()), null, 1) + '\n');
await browser.close(); server.close();
