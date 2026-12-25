// Der Gelenkbaum, gemeinsam für App und Umrechnung (build/). Reihenfolge = Nummer in den Modelldateien.
// 0 Becken, 1 L3, 2 Brustkorb, 3 Schädel, 4-6 Arm links (Oberarm, Unterarm, Hand), 7-9 rechts, 10-12 Bein links, 13-15 rechts,
// 16/17 Zehen, 18-21 L5 L4 L2 L1, 22-28 C7 bis C1, 29/30 Schlüsselbein, 31/32 Schulterblatt (je links/rechts)
export const ELTERN = [-1,19,21,28, 31,4,5, 32,7,8, 0,10,11, 0,13,14, 12,15, 0,18,1,20, 2,22,23,24,25,26,27, 2,2,29,30];
// Zu welchem groben Körperteil (0-15) ein Gelenk gehört, für die Einzelansichten
export const GRUPPE = [...Array(16).keys(), 12,15, 1,1,1,1, 3,3,3,3,3,3,3, 2,2,2,2];
export const LENDE = [18,19,1,20,21], HALS = [22,23,24,25,26,27,28];
export const KETTE = [0, ...LENDE, 2, ...HALS, 3]; // Wirbelsäule von unten nach oben
export const ARME = [[1,4,29,31], [-1,7,30,32]]; // Vorzeichen, Oberarm, Schlüsselbein, Schulterblatt

const klemme = (v, a, b) => Math.max(a, Math.min(b, v)), GRAD = Math.PI / 180;
// Schultergürtel nach Regel: Vom Heben des Arms übernimmt das Schulterblatt rund ein Viertel, das Schlüsselbein davon einen Teil.
// q: Drehungen je Gelenk; q[Oberarm] ist beim Aufruf auf den Brustkorb bezogen, danach auf das Schulterblatt. Der Arm zeigt also weiter gleich.
export function schultern(THREE, q, xLinks = 1) {
  const v = new THREE.Vector3(), e = new THREE.Euler();
  for (const [s, arm, bein, blatt] of ARME) {
    v.set(.17 * s * xLinks, -.98, -.04).applyQuaternion(q[arm]);
    const hoch = Math.acos(klemme(-v.y / v.length(), -1, 1)) / GRAD, t = klemme((hoch - 20) / 150, 0, 1);
    const dreh = 40 * t * t * (3 - 2 * t), vor = klemme(v.z + .04, -.6, 1) * 14, heben = dreh * .4;
    q[bein].setFromEuler(e.set(0, -vor * GRAD * s * xLinks, heben * GRAD * s * xLinks, 'YXZ'));
    q[blatt].setFromEuler(e.set(0, 0, (dreh - heben) * GRAD * s * xLinks, 'YXZ'));
    q[arm].premultiply(q[bein].clone().multiply(q[blatt]).invert());
  }
}
