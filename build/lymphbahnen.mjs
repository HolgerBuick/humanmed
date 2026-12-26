// Vereinfachte Lymphgefäße. Die Vorlage (Z-Anatomy) enthält keine; diese Linien sind von Hand gesetzt:
// die oberflächlichen Bahnen neben den Hautvenen des Modells, die tiefen neben den großen Gefäßen, dazwischen über die Lymphknoten.
// Sie zeigen den Weg der Lymphe, nicht die genaue Lage oder Zahl der Gefäße.
import * as THREE from 'three';
export const ECKEN = 6; // Punkte je Ring; app.js rechnet damit die Mitte des Rohrs aus
// Punkte [x, y, z] in cm für die linke Seite (x > 0), rechts gespiegelt. Zahl vor den Punkten: Radius
const WINKEL = [2.8, 141.4, 1.8]; // Venenwinkel: hier fließt die Lymphe ins Blut
const LEISTE = [4.2, 83, 5], ZISTERNE = [-.4, 108.7, 1.6];
const BEINVENE = [[6.4,11.5,-2.2],[5.8,16,-2.8],[4.9,21,-4],[4.1,26,-5.3],[3.6,31.4,-5.6],[3.6,36.7,-4.6],[3.1,41.6,-3.8],[2.4,46.4,-3.7],[2.2,50,-2.8],[2.5,55.4,-.8],[3.4,61,1.5],[3.7,66.3,2.8],[3.6,72,3.6],[3.5,78,4.6]];
const WADENVENE = [[9.4,6,-6.5],[9.3,10,-7.3],[9.2,15,-8.2],[9.1,20.2,-9.1],[8.6,26,-9.8],[8,33,-10],[7.8,40,-9],[7.6,45.2,-7],[7.6,49,-5.1]];
const neben = (l, dx, dz) => l.map(([x, y, z]) => [x + dx, y, z + dz]);
const BEIDE = [
  ['Superficial lymphatic vessels of lower limb', 'Vasa lymphatica superficialia membri inferioris', [
    [.12, [9.4,3.6,8.5], [8.6,5.4,4], [7.2,7.5,.5], ...BEINVENE, LEISTE],
    [.1, [8,3.6,8.8], [6.9,5.6,4], [6,8,-.6], ...neben(BEINVENE, -.5, 1.1), [2.4,83.5,5.7]],
    [.1, [5.6,17,-4], ...neben(BEINVENE.slice(3), .6, -1.3).map(([x, y, z], i, l) => i > l.length - 4 ? [x + 1.2, y, z + 1.8] : [x, y, z]), [5.6,82.5,4.9]],
    [.1, ...WADENVENE], [.1, [10.6,4.8,-4.8], ...neben(WADENVENE.slice(1, -1), .9, .3), [7.7,48.8,-5]]]],
  ['Deep lymphatic vessels of lower limb', 'Vasa lymphatica profunda membri inferioris', [
    [.12, [6,8.6,-5.4], [6.2,12.7,-5.9], [6.6,18.7,-5], [6.9,24,-4.6], [7.4,29,-4.6], [7.9,32,-4.7], [8.4,36,-4.8], [8,42,-6], [7.5,46.5,-5.2], [7.5,49.4,-3.8], [7.8,53.7,-2.6], [6.9,58,-.4], [6,64,2.1], [5.9,69,3], [6,74.2,3.4], [5.6,79,4], [4.4,84,5.2], [4.3,85.1,4.9]],
    [.1, [10.2,14,-2.4], [10.5,20,-2.8], [10.8,27,-2.2], [11,34.4,-1.5], [10.2,37.5,-3.2], [8.6,41,-5.4], [8,43.5,-5.8]]]],
  ['Iliac lymphatic vessels', 'Vasa lymphatica iliaca', [
    [.15, LEISTE, [4.3,85,4.9], [4.5,88.5,4], [4.7,90.7,2.9], [4.3,92.4,1.3], [3.7,94.4,.7], [2.8,97,1.3], [2.2,100,2.2]],
    [.12, [3.4,85,4.6], [3.4,88.5,3.3], [3.6,91,1.8], [3.1,94.5,.8], [2.2,97.4,1.6], [2.2,100,2.2]]]],
  ['Superficial lymphatic vessels of upper limb', 'Vasa lymphatica superficialia membri superioris', [
    [.12, [27.4,79,2], [28.4,86.2,.7], [27.7,91,.1], [27,96,.4], [25.8,100.5,.6], [24.5,104.5,.6], [23.9,109,-.3], [23.8,113,-1.2], [23.3,117.5,-1.4], [22.9,122,-1.2], [21.6,126.5,-.8], [19.1,131.5,.3], [16.3,135.7,2], [13.2,137.9,1.6], [10.6,139.9,.6]],
    [.12, [24.4,80,2.3], [23.7,86.6,1.2], [22.8,90.9,.8], [21.2,95.8,-.5], [20.3,100.5,-1.1], [20.6,106,-1], [19.6,111,-2.2], [18.8,115.5,-2.8], [17.9,120,-3], [16.8,124.5,-2.6], [15.6,129,-3], [15.3,131.2,-3.5]],
    [.1, [25.6,79.4,2.4], [25.6,87,2.6], [24.3,92.5,2.2], [23,97.5,1.6], [21.9,102.5,.9], [21.4,107.5,-.4], [20,111,-1.8]]]],
  ['Deep lymphatic vessels of upper limb', 'Vasa lymphatica profunda membri superioris', [
    [.1, [22.2,106,-.8], [21.3,110,-1.6], [20.2,114,-1.7], [19.3,118,-1.9], [18.8,122.8,-2.3], [17.8,127.6,-1.8], [15.9,130.8,-1.6], [15.2,133.4,-1.4]]]],
  ['Lymphatic vessels of head and neck', 'Vasa lymphatica capitis et colli', [
    [.1, [3.2,159,-8.8], [4.6,157,-5.6], [5.6,155.2,-2], [5.7,151.5,-1.2], [5.4,148.5,-1.2], [4.9,144.7,-.6], [3.9,142.4,1], WINKEL],
    [.1, [6.3,158.8,1.6], [5.9,156.4,.9], [5,154.4,.7], [3.6,153,0]],
    [.1, [2.1,156.5,7.9], [2.8,154.5,7.2], [2.7,152,7], [2.2,150.4,5.6], [2.8,150.6,3], [3.2,150.6,1.2]]]],
  ['Jugular trunk', 'Truncus jugularis', [[.15, [3.3,153,-.2], [3.3,150.5,.9], [3,148,1.2], [3.1,145,1.9], [3,142.9,1.9], WINKEL]]],
  ['Subclavian trunk', 'Truncus subclavius', [[.15, [15.3,131.2,-3.5], [15.2,133.4,-1.4], [14.2,135.6,.2], [12.8,137.8,.5], [10.6,139.9,.6], [7.5,140.8,.8], [4.8,141.3,1.6], WINKEL]]],
  ['Bronchomediastinal trunk', 'Truncus bronchomediastinalis', [[.13, [1.3,136.6,-1], [1.7,138.6,0], [2.2,140.2,1.1], WINKEL]]],
  ['Lumbar trunk', 'Truncus lumbalis', [[.18, [2.2,100,2.2], [1.9,103,2], [1.6,106,1.6], [.6,108,1.6], ZISTERNE]]],
];
const MITTE = [
  ['Intestinal lymphatic trunk', 'Truncus intestinalis', [[.18, [-.7,104.8,5], [-.7,108,4.9], [-.6,110.2,3.6], [-.4,110.2,1.8]]]],
  ['Cisterna chyli', 'Cisterna chyli', [[.36, ZISTERNE, [-.4,110,1.6], [-.4,111.4,1.5], [-.4,112.8,1.2]]]],
  ['Thoracic duct', 'Ductus thoracicus', [[.2, [-.4,112.6,1.2], [-.3,114.5,.7], [-.2,117.5,-.4], [-.2,120.7,-1.4], [-.2,124.2,-2.5], [-.1,127.8,-3], [.2,131.3,-3.3], [.9,134.5,-3.2], [1.3,138,-2.1], [1.6,141.5,-.7], [2.1,143.6,.2], [2.9,143.4,1.2], WINKEL]]],
  ['Right lymphatic duct', 'Ductus lymphaticus dexter', [[.2, [-3,142.9,1.9], WINKEL.map((x, i) => i ? x : -x)]]],
];

// Rohre aus Ringen; M ist je Punkt die Mitte seines Rings: Alle Punkte eines Rings folgen denselben Gelenken, so bleibt das Rohr rund.
function rohre(bahnen, spiegel) {
  const P = [], M = [], I = [];
  for (const [radius, ...punkte] of bahnen) {
    const kurve = new THREE.CatmullRomCurve3(punkte.map(([x, y, z]) => new THREE.Vector3(x * spiegel, y, z))), n = Math.max(3, Math.round(kurve.getLength() / .8));
    const { normals, binormals } = kurve.computeFrenetFrames(n), erster = P.length / 3;
    for (let i = 0; i <= n; i++) {
      const m = kurve.getPointAt(i / n);
      for (let k = 0; k < ECKEN; k++) {
        const w = k / ECKEN * 2 * Math.PI, p = m.clone().addScaledVector(normals[i], Math.cos(w) * radius).addScaledVector(binormals[i], Math.sin(w) * radius);
        P.push(p.x, p.y, p.z); M.push(m.x, m.y, m.z);
        if (i < n) { const a = erster + i * ECKEN + k, b = erster + i * ECKEN + (k + 1) % ECKEN; I.push(a, b, a + ECKEN, b, b + ECKEN, a + ECKEN); }
      }
    }
  }
  return { P:new Float32Array(P), M:new Float32Array(M), I:new Uint32Array(I) };
}
export function lymphbahnen(xLinks, farbe) {
  const teil = (en, la, s, bahnen, spiegel) => { const r = rohre(bahnen, spiegel * xLinks); return { ...r, name:en, C:Array(r.P.length / 3).fill(farbe), titel:{ en, la, s, schema:1 } }; };
  return [...MITTE.map(([en, la, b]) => teil(en, la, '', b, 1)),
    ...BEIDE.flatMap(([en, la, b]) => [teil(en, la, 'l', b, 1), teil(en, la, 'r', b, -1)])];
}
