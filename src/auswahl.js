// Erkennen: die falschen Antworten zu einem Teil. Sie sollen nahe liegen, sonst ist es zu leicht:
// immer aus derselben Ebene (nie Knochen gegen Organ), am liebsten dieselbe Art (Arterie, Vene, Zahn …) und aus der Nachbarschaft.
// Ein Kandidat: { stamm (Name ohne Seite), ebene, art, mitte:[x, y, z], teile:Set der Kennungen }

const ARTEN = [['zahn', /incisor|canine|molar|zahn/i], ['knorpel', /cartilage|\bdisc|knorpel|scheibe/i], ['band', /ligament|membran|retinaculum|\bband\b|bänder/i],
  ['vene', /\bveins?\b|\bvena|venous|sinus|vene/i], ['arterie', /arter|aorta|\btrunk\b|schlagader/i], ['knoten', /\bnodes?\b|knoten/i],
  ['nerv', /nerve|plexus|\broot\b|\bbranch|gangli|\bnerv/i], ['hirn', /gyrus|sulcus|nucleus|lobe|cortex|commissure|ventricle|thalam|fasciculus|tract|hirn/i]];
export const art = name => ARTEN.find(([, r]) => r.test(name))?.[0] ?? '';

const klein = s => s.toLowerCase().trim();
// Links und rechts liegen gleich nah
const abstand = (a, b) => Math.hypot(Math.abs(a[0]) - Math.abs(b[0]), a[1] - b[1], a[2] - b[2]);

export function falsche(richtig, vorrat, n = 3, zufall = Math.random) {
  const namen = new Set([klein(richtig.stamm)]);
  const nahe = vorrat
    .filter(k => k.ebene === richtig.ebene && ![...k.teile].some(t => richtig.teile.has(t))) // kein Oberbegriff, kein Stück davon
    .map(k => ({ k, weit:abstand(k.mitte, richtig.mitte) + (k.art === richtig.art ? 0 : 1000) }))
    .sort((a, b) => a.weit - b.weit)
    .filter(({ k }) => !namen.has(klein(k.stamm)) && namen.add(klein(k.stamm)));
  // aus den nächsten doppelt so vielen gelost, damit nicht immer dieselben drei dastehen
  const topf = nahe.slice(0, n * 2);
  const gleich = topf.filter(x => x.weit < 1000), rest = topf.filter(x => x.weit >= 1000);
  const aus = [];
  while (aus.length < n && (gleich.length || rest.length)) { const l = gleich.length ? gleich : rest; aus.push(l.splice(zufall() * l.length | 0, 1)[0].k); }
  return aus;
}
