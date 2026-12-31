// Baut index.html (lädt die Modelle nach) und humanmed.html (alles in einer Datei zum Herunterladen).
import fs from 'fs';
import * as esbuild from 'esbuild';
const r = await esbuild.build({ entryPoints:['src/app.js'], bundle:true, minify:true, format:'esm', write:false, legalComments:'inline' });
const code = r.outputFiles[0].text.replace(/<\/script/g, '<\\/script');
const html = fs.readFileSync('src/seite.html', 'utf8');
const setze = skript => html.replace('<!--SKRIPT-->', () => skript);
fs.writeFileSync('index.html', setze(`<script type="module">${code}</script>`));
const daten = Object.fromEntries(fs.readdirSync('modelle').map(f => [f, fs.readFileSync('modelle/' + f).toString('base64')]));
fs.writeFileSync('humanmed.html', setze(`<script>window.HUMANMED_DATEN=${JSON.stringify(daten)}</script><script type="module">${code}</script>`)
  .replace(/<link rel="(manifest|icon|apple-touch-icon)"[^>]*>\n/g, '')
  .replace('<script src="menue.js"></script>', () => `<script>${fs.readFileSync('menue.js', 'utf8')}</script>`)
  .replace('<script src="anmeldung.js"></script>', () => `<script>${fs.readFileSync('anmeldung.js', 'utf8')}</script>`)
  .replace('<script src="aussehen.js"></script>', () => `<script>${fs.readFileSync('aussehen.js', 'utf8')}</script>`));
