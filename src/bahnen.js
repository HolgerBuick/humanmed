// Ansicht „Gehirn“: die Wege der Gehirnkarte aus Pathways als Linien zwischen den Teilen (modelle/bahnen.json, build/verweise.mjs).
// Je Ebene der Karte eine Wahl; ihre Stationen werden markiert, der Rest wird zu Glas. Pfeil: regt an, Querstrich: hemmt.
export function baueBahnen({ THREE, szene, json, schnitt, ebenen, setze, neu, glasAn, xLinks, wahl, teile, kennung, verweise, offen }) {
  const gruppe = new THREE.Group(); szene.add(gruppe);
  let daten, stationen = [], kanten = [], kennungen = new Set();
  const lade = () => daten ??= Promise.all([json('bahnen.json'), verweise()]).then(([b, v]) => {
    wahl.append(...b.ebenen.map(e => new Option(e.name, e.id)));
    return { ...b, verweise:v };
  }).catch(f => { daten = null; throw f; });

  // Die Teile einer Station: über ihre Einträge. Der ganze Thalamus zählt nur, wenn es keinen genaueren Kern gibt.
  function teileVon(dinge, v) {
    const l = new Map();
    for (const d of dinge) {
      if (l.size && d === 'nervous-system/thalamus') continue;
      for (const id of ['hirn', 'nerven', 'organe']) for (const nr of v[d]?.[1][id] ?? []) {
        const t = ebenen[id]?.teile?.[nr];
        // nur, was in der Ansicht liegt (das Rückenmark reicht weit darunter)
        if (t && t.box.min.y > schnitt.von.value.y) l.set(kennung(ebenen[id], nr), { e:ebenen[id], nr, t });
      }
    }
    return [...l.values()];
  }

  function leere() {
    markiere(false);
    for (const m of gruppe.children) { m.geometry.dispose(); m.material.dispose(); }
    gruppe.clear(); stationen = []; kanten = []; kennungen = new Set(); neu();
  }
  function markiere(an) { for (const s of stationen) for (const x of s.teile) setze(x.e, x.nr, 1, an); }

  async function waehle(id) {
    leere();
    if (!id) return glasAn(false);
    const d = await lade(), ebene = d.ebenen.find(e => e.id === id);
    if (!ebene || !offen()) return;
    // Auf welcher Seite eine Station gezeigt wird: links beginnen, bei jedem Kreuzen wechseln
    const seite = new Map(), wege = ebene.wege;
    for (const [start] of wege) {
      if (seite.has(start)) continue;
      seite.set(start, 'l');
      for (const liste = [start]; liste.length;) {
        const a = liste.shift();
        for (const [von, nach, , kreuzt] of wege) {
          const b = von === a ? nach : nach === a ? von : null;
          if (b && !seite.has(b)) { seite.set(b, kreuzt ? seite.get(a) === 'l' ? 'r' : 'l' : seite.get(a)); liste.push(b); }
        }
      }
    }
    const je = new Map();
    for (const [name, s] of seite) {
      const alle = teileVon(d.stationen[name] ?? [], d.verweise), eine = alle.filter(x => !x.t.s || x.t.s === s);
      if (!alle.length) continue;
      const st = { teile:eine.length ? eine : alle };
      je.set(name, st); stationen.push(st);
      for (const x of st.teile) kennungen.add(kennung(x.e, x.nr));
    }
    kanten = wege.flatMap(([von, nach, hemmt]) => je.has(von) && je.has(nach) && von !== nach ? [{ a:je.get(von), b:je.get(nach), hemmt, farbe:ebene.farbe }] : []);
    ziehe(); markiere(true); glasAn(true);
  }

  // Lage der Stationen und Linien, auch beim Auseinanderziehen
  function ziehe() {
    for (const m of gruppe.children) { m.geometry.dispose(); m.material.dispose(); }
    gruppe.clear();
    for (const s of stationen) {
      const alles = new THREE.Box3();
      for (const { t } of s.teile) alles.union(t.box.clone().translate(t.box.getCenter(new THREE.Vector3()).sub(schnitt.mitte.value).multiplyScalar(schnitt.aus.value)));
      s.ort = alles.getCenter(new THREE.Vector3());
    }
    const dazu = (geometrie, farbe, rang = 30) => {
      const m = new THREE.Mesh(geometrie, new THREE.MeshBasicMaterial({ color:farbe, depthTest:false, transparent:true }));
      m.renderOrder = rang; gruppe.add(m); return m;
    };
    // Kleine Netze (die Basalganglien) bekommen dünnere Linien und Punkte
    const rahmen = new THREE.Box3().setFromPoints(stationen.map(s => s.ort)), k = Math.min(1, Math.max(.4, rahmen.getSize(new THREE.Vector3()).length() / 9));
    for (const { a, b, hemmt, farbe } of kanten) {
      const d = a.ort.distanceTo(b.ort); if (d < .3 * k) continue;
      // leichter Bogen nach außen, damit Hin und Zurück nebeneinander laufen
      const quer = new THREE.Vector3().subVectors(b.ort, a.ort).cross(new THREE.Vector3(Math.sign(xLinks), 0, 0)).normalize();
      const mitte = a.ort.clone().add(b.ort).multiplyScalar(.5).addScaledVector(quer, Math.min(1.2, d * .12));
      const bogen = new THREE.QuadraticBezierCurve3(a.ort, mitte, b.ort), lang = bogen.getLength();
      dazu(new THREE.TubeGeometry(bogen, 32, .09 * k, 8), farbe);
      const u = Math.max(.5, 1 - Math.min(.8 * k, lang * .3) / lang), spitze = bogen.getPointAt(u), richtung = bogen.getTangentAt(u);
      const m = dazu(hemmt ? new THREE.CylinderGeometry(.42 * k, .42 * k, .14 * k, 16) : new THREE.ConeGeometry(.32 * k, .8 * k, 16), farbe, 31);
      m.position.copy(spitze); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), richtung);
    }
    for (const s of stationen) dazu(new THREE.SphereGeometry(.22 * k, 16, 12), '#ffffff', 32).position.copy(s.ort);
    neu();
  }

  // Von wo man die Stationen am besten auseinanderhält (von vorn, von der Seite, von oben oder dazwischen)
  function blickwinkel(s) {
    const l = [[0, .15, 1], [.5 * s, .2, 1], [s, .2, .6], [s, .1, .05], [.5 * s, .8, .6], [0, 1, .15]];
    const wert = r => {
      const d = new THREE.Vector3(...r).normalize(); let summe = 0;
      stationen.forEach((a, i) => { for (const b of stationen.slice(i + 1)) summe += Math.min(1.5, new THREE.Vector3().subVectors(a.ort, b.ort).projectOnPlane(d).length()); });
      return summe;
    };
    return l.map(r => [wert(r), r]).sort((a, b) => b[0] - a[0])[0][1];
  }

  return { liste:lade, blickwinkel, waehle, leere, markiere, ziehe, zeigt:k => kennungen.has(k), verstecke:an => { gruppe.visible = !an; }, get an() { return stationen.length > 0; }, get kanten() { return kanten.length; } };
}
