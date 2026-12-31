// Baut index.html (lädt die Modelle nach) und humanmed.html (alles in einer Datei zum Herunterladen).
import fs from 'fs';
import * as esbuild from 'esbuild';
const BAUKASTEN = process.env.BAUKASTEN ?? '../baukasten';   // was alle Apps gemeinsam haben
const r = await esbuild.build({ entryPoints:['src/app.js'], bundle:true, minify:true, format:'esm', write:false, legalComments:'inline' });
const code = r.outputFiles[0].text.replace(/<\/script/g, '<\\/script');
const html = fs.readFileSync('src/seite.html', 'utf8');
const setze = skript => html.replace('<!--SKRIPT-->', () => skript);
fs.writeFileSync('index.html', setze(`<script type="module">${code}</script>`));
const daten = Object.fromEntries(fs.readdirSync('modelle').map(f => [f, fs.readFileSync('modelle/' + f).toString('base64')]));
fs.writeFileSync('humanmed.html', setze(`<script>window.HUMANMED_DATEN=${JSON.stringify(daten)}</script><script type="module">${code}</script>`)
  .replace(/<link rel="(manifest|icon|apple-touch-icon)"[^>]*>\n/g, '')
  // In der Datei zum Herunterladen stehen die gemeinsamen Teile mit drin
  .replace(/<script src="\/baukasten\/([\w.]+)"([^>]*)><\/script>/g, (_, datei, mehr) => `<script${mehr}>${fs.readFileSync(BAUKASTEN + '/' + datei, 'utf8').replace(/<\/script/g, '<\\/script')}</script>`));
