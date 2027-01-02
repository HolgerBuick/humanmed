// Einzelansichten: ein Körperteil statt des ganzen Menschen. Neue Ansichten nur hier eintragen.
// box: Ausschnitt in cm [von, bis], x > 0 ist links; seitig: gibt es links und rechts (Angaben gelten für links).
// Alles wird an der Box abgeschnitten. gelenke: Teile an diesen Gelenken gehören dazu, auch wenn sie größer sind.
// fremd: Teile an diesen Gelenken nie zeigen (ragen nur zufällig in den Ausschnitt); streng: nicht über Teile öffnen, die nur in der Box liegen.
// szenen: teile = je Ebene true (alles in der Box) oder ein Muster für die englischen Namen; ohne = Muster für Ausnahmen;
//   deck = Deckkraft in Prozent; blick = Richtung, aus der man schaut; halb: rechte Hälfte weglassen; weit: Auseinanderziehen am Anfang.
const AUGE = /eyeball|cornea|^iris|^lens$|retina|sclera|vitreous|zonular/i;
const OHR = /^cochlea$|^vestibule$|tympanic|auditory tube/i;
const NERV = /nerve [IVX]+$|^optic|mandibular nerve|chorda|root of trigeminal|(maxillary|ophthalmic|buccal|lingual|alveolar|mental|cochlear|vestibular) nerve$|nerve to mylo/i;
const KEINHIRN = new RegExp([AUGE, OHR, NERV].map(r => r.source).join('|') + '|lacrimal|spinal|fascicul|propri|horn of|intermedi|ganglia?|sympath|posterolateral tract|central canal|spino|cervical|plexus$|root|branch|nerve$(?<!nucleus.*)', 'i');
const TIEF = /putamen|caudate|lentiform|pallidus|thalam|hippocamp|fornix|commissure|callosum|ventricle|septum|septal nuclei|amygdal|habenula|mamillary|geniculate|stria|midbrain|red nucleus|colliculus|aqueduct|^pons$|medulla oblongata$|olive|optic (chiasm|tract)/i;
const STAMM = /midbrain|^pons$|medulla oblongata$|olive|optic (chiasm|tract)|peduncle$/i;
const ZAHN = /incisor|canine|molar/i;
const KLAPPE = /leaflet|papillary/i, KRANZ = /coronary (artery|sinus)|interventricular|circumflex artery of heart|inferolateral branch|vein of left ventricle|cardiac vein/i;
const KAMMER = /^(left|right) (ventricle|atrium)$/i, STAMMGEFAESS = /aortic arch|ascending aorta|pulmonary trunk|superior vena cava/i;
const oder = (...r) => new RegExp(r.map(x => x.source).join('|'), 'i');
const HERZ = oder(KAMMER, KLAPPE, KRANZ);
const WIRBEL = /vertebra|atlas|axis|sacrum|coccyx/i;
// Ansicht „Gehirn“: Was im Atlas der Kerne (Ebene hirn) feiner geteilt vorliegt, zeigt sie nicht noch einmal als ein Stück
const GROB = /^thalamus$|pallidus|lentiform/i;
const KERNE = /putamen|caudate nucleus|hippocamp|amygdal|septal nuclei|habenula|mamillary|geniculate|red nucleus|colliculus|^hypothalamus$/i;
const RUMPFHIRN = /midbrain|^pons$|medulla oblongata$|cerebellum|vermis|tonsil of|fornix|corpus callosum/i;
const HORMONE = /pineal|hypophysis/i;

const glied = (extra = []) => [
  { name:'Knochen', teile:{ skelett:true } },
  { name:'Bänder', teile:{ skelett:true, baender:true } },
  { name:'Muskeln', teile:{ skelett:true, muskeln:true } },
  { name:'Adern und Nerven', teile:{ skelett:true, kreislauf:true, nerven:true }, deck:{ skelett:35 } }, ...extra];

export const ORTE = [
  { id:'kopf', name:'Kopf und Gehirn', kurz:'<hb-z n="gehirn"></hb-z> Kopf und Gehirn', box:[[-10,148.5,-13],[10,175,14]], gelenke:[3], szenen:[
    { name:'Schädel mit Gehirn', teile:{ skelett:true, nerven:true }, ohne:/spinal|lacrimal|vertebra|atlas|axis|cartilage of|thyroid|arytenoid|cricoid|corniculate|fascicul|sympath/i, deck:{ skelett:25 }, blick:[.8,.25,1] },
    { name:'Schädel offen', teile:{ skelett:true, nerven:true }, ohne:/parietal bone|frontal bone|spinal|vertebra|atlas|axis|thyroid|arytenoid|cricoid|corniculate|fascicul|sympath|cerebri/i, blick:[.8,.5,1] },
    { name:'Schädel', teile:{ skelett:true }, ohne:/vertebra|atlas|axis|thyroid|arytenoid|cricoid|corniculate/i, blick:[.7,.15,1] },
    { name:'Gehirn', teile:{ nerven:true }, ohne:oder(KEINHIRN, /cerebri|tentorium/), blick:[1,.3,.5] },
    { name:'Gehirn, Schnitt', teile:{ nerven:true, organe:/pineal|hypophysis/i }, ohne:oder(KEINHIRN, /cerebri|tentorium/), halb:true, blick:[-1,.05,.12] },
    { name:'Tief im Gehirn', teile:{ nerven:TIEF, organe:/pineal|hypophysis/i }, ohne:/nucleus of (?!.*thal)|plexus|spino/i, blick:[1,.25,.8] },
    { name:'Hirnnerven', teile:{ skelett:true, nerven:oder(NERV, STAMM, AUGE, OHR) }, ohne:/nucleus|vertebra|atlas|axis|thyroid|arytenoid|cricoid|corniculate/i, deck:{ skelett:15 }, blick:[1,.1,.7] },
    { name:'Muskeln', teile:{ skelett:true, muskeln:true, nerven:AUGE }, blick:[.6,.05,1] },
    { name:'Adern', teile:{ skelett:true, kreislauf:true }, deck:{ skelett:25 }, blick:[.9,.1,.7] }] },
  // bahnen: In dieser Ansicht lassen sich die Wege der Gehirnkarte (Pathways) zwischen die Teile ziehen
  { id:'gehirn', name:'Gehirn', kurz:'<hb-z n="gehirn"></hb-z> Gehirn', bahnen:true, streng:true, box:[[-8,153,-11],[8,172,10]], szenen:[
    { name:'Kerne', teile:{ hirn:true, nerven:KERNE, organe:HORMONE }, blick:[1,.25,.6] },
    { name:'Mit Hirnstamm', teile:{ hirn:true, nerven:oder(KERNE, RUMPFHIRN), organe:HORMONE }, ohne:GROB, blick:[1,.15,.5] },
    { name:'Ganzes Gehirn', teile:{ hirn:true, nerven:true, organe:HORMONE }, ohne:oder(KEINHIRN, /cerebri|tentorium/, GROB), blick:[1,.3,.5] }] },
  { id:'auge', name:'Auge', kurz:'<hb-z n="auge"></hb-z> Auge', seitig:true, box:[[.3,156.8,-1],[6,161.6,9]], szenen:[
    { name:'Augapfel', teile:{ nerven:oder(AUGE, /^optic nerve/) }, ohne:/suspensory|cornea|anterior (segment|chamber)/i, blick:[.5,.15,1] },
    { name:'Innen', teile:{ nerven:/cornea|^iris|^lens$|retina|zonular|^optic nerve/i }, blick:[1,.1,.25], weit:.6 },
    { name:'Augenmuskeln', teile:{ muskeln:/rectus|oblique|levator palpebrae|tendinous/i, nerven:oder(AUGE, /^optic nerve/) }, ohne:/suspensory|cornea|anterior (segment|chamber)/i, blick:[1,.35,.6] },
    { name:'In der Augenhöhle', teile:{ skelett:true, nerven:oder(AUGE, /^optic nerve|lacrimal/) }, ohne:/suspensory|cornea|anterior (segment|chamber)/i, deck:{ skelett:40 }, blick:[.4,.1,1] }] },
  { id:'ohr', name:'Ohr', kurz:'<hb-z n="ohr"></hb-z> Ohr', seitig:true, box:[[1,154.5,-4.5],[10,162.5,4]], szenen:[
    { name:'Mittel- und Innenohr', teile:{ skelett:/incus|malleus|stapes/i, nerven:oder(OHR, /^(cochlear|vestibular|vestibulocochlear) nerve/) }, blick:[.5,.2,1] },
    { name:'Gehörknöchelchen', teile:{ skelett:/incus|malleus|stapes/i, nerven:/tympanic/i }, blick:[.3,.1,1], weit:.5 },
    { name:'Im Schläfenbein', teile:{ skelett:/incus|malleus|stapes|temporal bone/i, nerven:OHR }, deck:{ skelett:35 }, blick:[1,.1,.3] },
    { name:'Mit Ohrmuschel', teile:{ skelett:/incus|malleus|stapes/i, nerven:OHR, haut:/auric|scaph|tragus|helix|concha|intertragic/i }, deck:{ haut:100 }, blick:[1,.1,.6] }] },
  { id:'mund', name:'Mund und Rachen', kurz:'<hb-z n="mund"></hb-z> Mund und Rachen', box:[[-6,146,-3],[6,158.5,11]], szenen:[
    { name:'Zähne und Zunge', teile:{ skelett:oder(ZAHN, /mandible|maxilla/), organe:/tongue|palate|gingiva/i }, ohne:/gingiva/i, deck:{ skelett:100 }, blick:[.5,.2,1] },
    { name:'Zähne', teile:{ skelett:ZAHN }, blick:[.5,.1,1] },
    { name:'Zunge und Rachen', teile:{ organe:/tongue|palate|pharynx|epiglottis|nasal cavity/i }, blick:[1,.1,.4] },
    { name:'Speicheldrüsen', teile:{ skelett:/mandible|incisor|canine|molar/i, organe:/parotid|submandibular|sublingual|tongue/i }, blick:[1,.05,.7] }] },
  { id:'herz', name:'Herz', kurz:'<hb-z n="herz"></hb-z> Herz', streng:true, box:[[-5,122,-5],[10,140,9.5]], szenen:[
    { name:'Ganzes Herz', teile:{ kreislauf:oder(KAMMER, KRANZ, STAMMGEFAESS) }, blick:[.1,.1,1] },
    { name:'Durchsichtig', teile:{ kreislauf:oder(KAMMER, KLAPPE) }, deck:{ kreislauf:35 }, blick:[.1,.1,1] },
    { name:'Klappen', teile:{ kreislauf:KLAPPE }, blick:[.2,.7,1] },
    { name:'Kranzgefäße', teile:{ kreislauf:KRANZ }, blick:[.1,.1,1] },
    { name:'Im Brustkorb', teile:{ kreislauf:oder(KAMMER, KRANZ, STAMMGEFAESS), skelett:true }, deck:{ skelett:25 }, blick:[.2,.1,1] }] },
  { id:'lunge', name:'Brustkorb und Lunge', kurz:'<hb-z n="lunge"></hb-z> Brustkorb und Lunge', box:[[-18,112,-15],[18,150,13]], streng:true, szenen:[
    { name:'Im Brustkorb', teile:{ skelett:/rib|sternum|costal|xiphoid|vertebra t/i, organe:/lung$|trachea/i }, deck:{ skelett:35 }, blick:[.3,.1,1] },
    { name:'Lunge', teile:{ organe:/lung$|trachea/i }, blick:[.2,.1,1] },
    { name:'Bronchien', teile:{ organe:/bronch|trachea/i }, blick:[0,.05,1] },
    { name:'Lungengefäße', teile:{ organe:/bronch|trachea/i, kreislauf:/of (left|right) lung|pulmonary/i }, ohne:/leaflet/i, blick:[0,.05,1] },
    { name:'Brustkorb', teile:{ skelett:/rib|sternum|costal|xiphoid|vertebra t/i }, blick:[.4,.1,1] }] },
  { id:'bauch', name:'Bauchorgane', kurz:'Bauchorgane', box:[[-17,84,-13],[17,127,14]], streng:true, szenen:[
    { name:'Alle Organe', teile:{ organe:true }, ohne:/bronch|lung$|penis|testis|epididym|ductus def|ejac|seminal|prostate|urethra/i, blick:[.1,.1,1] },
    { name:'Leber und Galle', teile:{ organe:/liver|bile|gallbladder|pancrea|papillary|duoden/i }, blick:[.1,.1,1] },
    { name:'Magen und Darm', teile:{ organe:/oesoph|stomach|duoden|jejun|colon|append|taenia/i }, blick:[.1,.1,1] },
    { name:'Nieren und Blase', teile:{ organe:/kidney|renal|ureter|bladder$|suprarenal/i, kreislauf:/renal|abdominal/i }, ohne:/gall/i, blick:[.1,.1,1] }] },
  { id:'becken', name:'Becken', kurz:'Becken', box:[[-20,72,-14],[20,106,13]], gelenke:[0], fremd:[2,3,4,5,6,7,8,9], szenen:[
    { name:'Knochen', teile:{ skelett:true } }, { name:'Bänder', teile:{ skelett:true, baender:true } },
    { name:'Organe', teile:{ skelett:true, organe:/bladder$|prostate|seminal|ductus|testis|epididym|penis|urethra|ureter|sigmoid/i }, deck:{ skelett:35 } },
    { name:'Muskeln', teile:{ skelett:true, muskeln:true } }, { name:'Adern und Nerven', teile:{ skelett:true, kreislauf:true, nerven:true }, deck:{ skelett:35 } }] },
  { id:'ruecken', name:'Wirbelsäule', kurz:'<hb-z n="knochen"></hb-z> Wirbelsäule', box:[[-9,82,-16],[9,157,6]], streng:true, szenen:[
    { name:'Wirbel', teile:{ skelett:WIRBEL }, blick:[1,.05,-.5] },
    { name:'Mit Bandscheiben', teile:{ skelett:WIRBEL, baender:/interverteb|longitudinal lig|ligamenta flava|interspin|supraspin|nuchal/i }, blick:[1,.05,-.5] },
    { name:'Mit Rückenmark', teile:{ skelett:WIRBEL, nerven:/spinal|fascicul|horn of|root of spinal/i }, ohne:/dura/i, deck:{ skelett:30 }, blick:[1,.05,-.5] }] },
  { id:'schulter', name:'Schulter', kurz:'Schulter', seitig:true, box:[[4,122,-15],[26,150,8]], streng:true, fremd:[3], szenen:glied() },
  { id:'ellbogen', name:'Ellenbogen', kurz:'Ellenbogen', seitig:true, box:[[15,100,-10],[31,121,6]], fremd:[0,1,2,3], szenen:glied() },
  { id:'hand', name:'Hand', kurz:'<hb-z n="hand"></hb-z> Hand', seitig:true, box:[[17,62,-8],[38,91,14]], gelenke:[6,9], szenen:glied() },
  { id:'knie', name:'Knie', kurz:'Knie', seitig:true, box:[[1,33,-12],[17,58,8]], fremd:[13,14,15], szenen:glied().map(s => ({ ...s, blick:[.5,.1,1] })) },
  { id:'fuss', name:'Fuß', kurz:'<hb-z n="fuss"></hb-z> Fuß', seitig:true, box:[[1,-2,-13],[24,15,20]], gelenke:[12,15], szenen:glied().map(s => ({ ...s, blick:[1,.4,.5] })) }];

export function boxVon(ort, s) { // s = -1: gespiegelt für rechts
  const [a, b] = ort.box;
  return s < 0 ? [[-b[0], a[1], a[2]], [-a[0], b[1], b[2]]] : [a, b];
}
// Gehört Teil t (mit box.min/.max) der Ebene id in diese Szene?
export function gehoert(ort, s, szene, id, t) {
  const m = szene.teile[id]; if (!m) return false;
  const [a, b] = boxVon(ort, s), u = t.box.min.toArray(), o = t.box.max.toArray();
  if (u.some((x, i) => x > b[i]) || o.some((x, i) => x < a[i])) return false;
  if (ort.fremd?.includes(s < 0 && t.gelenk > 9 ? (t.gelenk > 12 ? t.gelenk - 3 : t.gelenk + 3) : t.gelenk) || (ort.gelenke === undefined && ort.seitig && id === 'kreislauf' && HERZ.test(t.en))) return false;
  if (szene.halb && t.s === 'r' || /j$/.test(t.en)) return false; // „…j“ sind Hilfslinien der Vorlage
  return (m === true || m.test(t.en)) && !szene.ohne?.test(t.en);
}
// Kleinste Einzelansicht, in die das Teil ganz passt; sonst nach Gelenk
export function ortFuer(id, t, ausser) {
  const c = (t.box.min.x + t.box.max.x) / 2, s = c < 0 ? -1 : 1, groesse = o => o.box[1].reduce((p, x, i) => p * (x - o.box[0][i]), 1);
  const passt = ORTE.filter(o => {
    const [a, b] = boxVon(o, o.seitig ? s : 1), u = t.box.min.toArray(), h = t.box.max.toArray();
    return u.every((x, i) => x > a[i] - .5) && h.every((x, i) => x < b[i] + .5) && (!(o.streng || o.box[1][1] - o.box[0][1] < 14 && o.id !== 'fuss') || o.szenen.some(z => gehoert(o, s, z, id, t) && (z.teile[id] !== true || id === 'hirn')));
  }).sort((x, y) => groesse(x) - groesse(y));
  const o = passt[0] ?? ORTE.find(x => x.gelenke?.includes(t.gelenk));
  return o && o.id !== ausser ? { ort:o, s:o.seitig ? s : 1 } : null;
}
