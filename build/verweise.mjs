// Welche Teile des 3D-Modells gehören zu welchem Eintrag im gemeinsamen Regal (colab-knowledge-graph, buecher/)?
// Damit findet ein Link wie #s=skeletal-system/femur das richtige Teil.
// npm run verweise -- [Ordner des Regals]  →  modelle/verweise.json: { Eintrag: [deutscher Name, { Ebene: [Nummern der Teile] }, eigene] }
// eigene: beim Antippen führen diese Teile zu diesem Eintrag; fehlt, wenn es genau die Teile davor sind. Jedes Teil steht nur einmal.
// Nach neuen Modellen oder neuen Einträgen erneut ausführen.
// Dazu modelle/suchworte.json für die Suche: { worte: { Eintrag: [andere Namen] }, ohne: { Ebene: [Teile, die nicht einzeln zu finden sind] } }
import { readFileSync, writeFileSync } from 'node:fs';
import { DE } from '../src/deutsch.js';
const REGAL = process.argv[2] || '../colab-knowledge-graph/buecher';
const lies = p => JSON.parse(readFileSync(p));
// je Ebene: in welchen Datensätzen zuerst gesucht wird
const SUCHE = {
  skelett: ['skeletal-system'], muskeln: ['muscular-system', 'skeletal-system'],
  kreislauf: ['cardiovascular-system'], nerven: ['nervous-system', 'skin-and-senses'],
  organe: ['digestive-system', 'respiratory-system', 'urinary-system', 'reproductive-system', 'endocrine-system'],
  lymphe: ['immune-system'], baender: ['skeletal-system', 'muscular-system'], haut: ['skin-and-senses'], hirn: ['nervous-system'],
};
const norm = s => s.toLowerCase().replace(/\(.*?\)/g, ' ').replace(/[^a-z0-9 ]+/g, ' ')
  .replace(/\b(the|left|right|muscles?|bones?)\b/g, ' ')
  .replace(/\bphalanges\b/g, 'phalanx').replace(/\b(arteries)\b/g, 'artery').replace(/\b(veins)\b/g, 'vein')
  .replace(/\b(nerves)\b/g, 'nerve').replace(/\b(nodes)\b/g, 'node').replace(/\b(ligaments)\b/g, 'ligament')
  .replace(/\b(vertebrae)\b/g, 'vertebra').replace(/\b(ribs)\b/g, 'rib').replace(/\s+/g, ' ').trim();
const daten = {};
for (const d of new Set(Object.values(SUCHE).flat())) {
  const en = lies(`${REGAL}/${d}.json`).nodes, index = new Map(), genau = new Map();
  for (const n of en) { index.set(norm(n.name), n.id); genau.set(n.name.toLowerCase(), n.id); }
  for (const n of en) for (const s of n.synonyms || []) if (!index.has(norm(s))) index.set(norm(s), n.id);
  // genau: „Left …“ und „Right …“ sind manchmal zwei Einträge
  daten[d] = { finde:name => genau.get(name.toLowerCase()) ?? index.get(norm(name)), de:new Map(lies(`${REGAL}/de/${d}.json`).nodes.map(n => [n.id, n])), en:new Map(en.map(n => [n.id, n])) };
}
// Ohne eigenen Eintrag: „gehört zu“ der übergeordneten Struktur. [Muster auf den Namen, Name in der Lern-App]
const ORDINAL = '(first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|eleventh|twelfth)';
const GEHOERT = {
  '*': [],
  skelett: [['phalanx.*foot', 'Phalanges of the foot'], ['phalanx.*hand', 'Phalanges of the hand'], ['sesamoid', 'Sesamoid bones'],
    ['metatarsal', 'Metatarsals'], ['metacarpal', 'Metacarpals'], ['cuneiform', 'Cuneiform bones'], ['^vertebra c', 'Cervical vertebrae (C1-C7)'],
    ['^vertebra t', 'Thoracic vertebrae (T1-T12)'], ['^vertebra l', 'Lumbar vertebrae (L1-L5)'], ['^atlas', 'Atlas (C1)'], ['^axis', 'Axis (C2)'],
    ['costal cartilage', 'Costal cartilage'], [ORDINAL + ' rib$', 'Ribs'], ['manubrium', 'Manubrium'], ['incisor', 'Incisors', 'digestive-system'],
    ['canine', 'Canines', 'digestive-system'], ['premolar', 'Premolars', 'digestive-system'], ['molar', 'Molars', 'digestive-system'],
    ['ethmoid', 'Ethmoid bone'], ['sinus of frontal', 'Frontal sinus'], ['sinus of sphenoid', 'Sphenoid sinus'], ['^tibial$', 'Tibia'], ['^fibular$', 'Fibula'],
    ['^ulnar$', 'Ulna'], ['mandibular symphysis|gnathion', 'Mandible'], ['lateral malleolus', 'Lateral malleolus'], ['mylohyoid', 'Mylohyoid', 'muscular-system'],
    ['hallucis', 'Abductor hallucis', 'muscular-system']],
  muskeln: [['biceps femoris', 'Biceps femoris'], ['biceps brachii', 'Biceps brachii'], ['triceps brachii', 'Triceps brachii'], ['gastrocnemius', 'Gastrocnemius'],
    ['deltoid', 'Deltoid'], ['pectoralis major', 'Pectoralis major'], ['trapezius', 'Trapezius'], ['rhomboid', 'Rhomboid major and minor'],
    ['adductor hallucis', 'Adductor hallucis'], ['flexor hallucis brevis', 'Flexor hallucis brevis'], ['adductor pollicis', 'Adductor pollicis'],
    ['flexor pollicis brevis', 'Flexor pollicis brevis'], ['flexor carpi ulnaris', 'Flexor carpi ulnaris'], ['extensor carpi ulnaris', 'Extensor carpi ulnaris'],
    ['digitorum superficialis', 'Flexor digitorum superficialis'], ['pronator teres', 'Pronator teres'], ['extensor digitorum longus', 'Extensor digitorum longus'],
    ['digiti minimi.*foot', 'Flexor digiti minimi brevis of the foot'], ['flexor digiti minimi.*hand', 'Flexor digiti minimi brevis of the hand'],
    ['opponens digiti minimi', 'Opponens digiti minimi'], ['lumbrical.*foot', 'Lumbricals of the foot'], ['lumbrical.*hand', 'Lumbricals of the hand'],
    ['gemellus', 'Superior and inferior gemelli'], ['adductor minimus', 'Adductor magnus'], ['extensor hallucis brevis', 'Extensor digitorum brevis'],
    ['frontalis|occipitalis|temporoparietalis|epicranial', 'Occipitofrontalis'], ['orbicularis oculi', 'Orbicularis oculi'], ['depressor septi', 'Nasalis'],
    ['bucinator', 'Buccinator'], ['levator nasolabialis|levator anguli', 'Levator labii superioris'], ['masseter', 'Masseter'], ['lateral pterygoid', 'Lateral pterygoid'],
    ['superior oblique', 'Superior oblique'], ['levator ani|pubo analis', 'Levator ani'], ['capitis.*(rectus|obliquus)|(rectus|obliquus).*capitis', 'Suboccipital muscles'],
    ['iliocostalis', 'Iliocostalis'], ['longissimus', 'Longissimus'], ['spinalis', 'Spinalis'], ['semispinalis', 'Semispinalis'], ['multifidus', 'Multifidus'],
    ['interspinales|intertransversarii', 'Deep muscles of the back'], ['splenius', 'Splenius muscles'], ['serratus posterior', 'Serratus posterior muscles'],
    ['external intercostal', 'External intercostals'], ['innermost intercostal', 'Innermost intercostals'], ['internal intercostal', 'Internal intercostals'],
    ['levatores', 'Levatores costarum'], ['scalenus', 'Scalene muscles'], ['constrictor', 'Pharyngeal constrictors'], ['digastric', 'Digastric'],
    ['thyro arytenoid', 'Thyroarytenoid (with vocalis)'], ['lateral crico arytenoid', 'Lateral cricoarytenoid'], ['posterior crico arytenoid', 'Posterior cricoarytenoid'],
    ['cricothyroid', 'Cricothyroid'], ['external abdominal oblique', 'External oblique'], ['internal abdominal oblique', 'Internal oblique'],
    ['extensor retinaculum of wrist', 'Extensor retinaculum of the hand'], ['flexor retinaculum of wrist', 'Flexor retinaculum of the hand'],
    ['retinaculum', 'Retinaculum'], ['palatopharyngeus', 'Muscles of the soft palate and pharynx']],
  kreislauf: [['inferior epigastric vein', 'External iliac vein'], ['musculophrenic vein|superior intercostal vein.*left|left superior intercostal vein', 'Brachiocephalic veins'],
    ['(ileocolic|right colic|middle colic).*vein', 'Superior mesenteric vein'], ['ileocolic|right colic|middle colic|ileal branch of ileocolic', 'Superior mesenteric artery'],
    ['internal pudendal artery', 'Internal iliac artery'], ['posterior inferior cerebellar', 'Vertebral artery'],
    ['segmental artery|lobar artery|lingular artery|bifurcation of pulmonary', 'Pulmonary trunk'], ['(lung).*vein|vein.*lung|pulmonary vein', 'Pulmonary veins'],
    ['pulmonary valve', 'Pulmonary valve'], ['coronary leaflet', 'Aortic valve'], ['left atrioventricular valve', 'Mitral valve (bicuspid valve)'],
    ['right atrioventricular valve', 'Tricuspid valve'], ['papillary muscle of left', 'Papillary muscles of the left ventricle'],
    ['papillary muscle of right', 'Papillary muscles of the right ventricle'], ['anterior interventricular', 'Left anterior descending artery'],
    ['circumflex artery of heart', 'Left circumflex artery'], ['of right coronary', 'Right coronary artery'], ['vein of left ventricle', 'Coronary sinus'],
    ['middle cerebral|lateral striate|precentral sulcus|central sulcus|angular gyrus|temporo occipital|parietal artery|postcentral|temporal branch|prefrontal|frontobasal', 'Middle cerebral artery'],
    ['callosomarginal|pericallosal|anterior cerebral', 'Anterior cerebral artery'], ['parieto occipital|medial occipital artery|lateral occipital artery', 'Posterior cerebral artery'],
    ['cerebellar|pontine', 'Basilar artery'], ['ophthalmic artery|ciliary|ethmoidal|supratrochlear|lacrimal|supra orbital|retinal', 'Internal carotid artery'],
    ['palmar arch', 'Palmar arches'], ['(palmar|carpal|metacarpal|digital).*(hand)|palmar|carpal', 'Palmar arches'], ['thoracodorsal|subscapular|circumflex scapular|humeral artery|thoraco acromial|lateral thoracic', 'Axillary artery'],
    ['brachial|collateral artery', 'Brachial artery'], ['radial artery|radial recurrent', 'Radial artery'], ['interosseous|ulnar', 'Ulnar artery'],
    ['thyrocervical|suprascapular artery|cervical artery|inferior thyroid|costocervical|supreme intercostal', 'Left subclavian artery'],
    ['posterior intercostal|subcostal artery', 'Posterior intercostal arteries'], ['musculophrenic artery|superior epigastric artery', 'Internal thoracic artery'],
    ['femoral arter|pudendal artery|genicular|superficial epigastric artery', 'Femoral artery'], ['tarsal|arcuate artery|metatarsal arter|foot', 'Dorsalis pedis artery'],
    ['plantar', 'Posterior tibial artery'], ['calcaneal', 'Posterior tibial artery'], ['patellar', 'Popliteal artery'],
    ['(temporal|facial|occipital|pharyngeal|labial|submental|angular).*arter', 'External carotid artery'],
    ['maxillary|alveolar|pterygoid|sphenopalatine|buccal|mental|mylohyoid|meningeal|palatine', 'External carotid artery'],
    ['gastroduodenal|proper hepatic', 'Common hepatic artery'], ['testicular artery', 'Gonadal arteries'], ['colic|sigmoid arter|anorectal', 'Inferior mesenteric artery'],
    ['ileocolic|appendicular|ileal|pancreaticoduodenal|marginal', 'Superior mesenteric artery'], ['renal|suprarenal artery|arteries of (right|left) kidney', 'Renal arteries'],
    ['inferior epigastric artery', 'External iliac artery'], ['gluteal artery|iliolumbar|obturator|of penis|internal iliac', 'Internal iliac artery'],
    ['thoracic aorta', 'Descending thoracic aorta'], ['phrenic arter', 'Aorta'],
    ['sagittal sinus|petrosal|cavernous|intercavernous|transverse sinus|straight sinus|occipital sinus|basilar venous', 'Dural venous sinuses'], ['ophthalmic vein', 'Cerebral venous system'],
    ['hemi azygos', 'Hemiazygos veins'], ['testicular vein', 'Gonadal veins'], ['veins of (right|left) kidney', 'Renal veins'], ['vena cava', 'Inferior vena cava'],
    ['femoral vein|genicular vein|pudendal veins|superficial epigastric vein|penis', 'Femoral vein'], ['gluteal vein|sacral vein|internal pudendal vein|iliolumbar vein', 'Internal iliac vein'],
    ['plantar|fibular vein', 'Posterior tibial vein'], ['dorsal.*(foot)|foot', 'Great saphenous vein'], ['gastro omental vein', 'Splenic vein'],
    ['colic vein|sigmoid vein', 'Inferior mesenteric vein'], ['lumbar vein', 'Lumbar veins'], ['intercostal vein|subcostal vein|phrenic vein', 'Azygos vein'],
    ['facial|temporal|maxillary|retromandibular|labial|submental|angular|lingual vein|thyroid vein', 'Internal jugular vein'],
    ['auricular vein|jugular|occipital vein|suprascapular vein', 'External jugular vein'],
    ['(antebrachial|radial|ulnar|palmar|digital|hand|circumflex humeral|subscapular|scapular|thoracodorsal|axillary|lateral thoracic).*vein|vein.*hand|venous (network|palmar)', 'Veins of the arm'],
    ['internal thoracic vein|musculophrenic|epigastric vein|vertebral vein', 'Brachiocephalic veins']],
  nerven: [['occipital (gyr|sulc|pole)|lunate', 'Occipital lobe'], ['inferior frontal', 'Inferior frontal gyrus'], ['superior frontal', 'Superior frontal gyrus'],
    ['precentral', 'Precentral gyrus (primary motor cortex)'], ['orbital (gyr|sulc)|olfactory sulcus|straight gyrus|frontopolar|frontomarginal', 'Frontal lobe'],
    ['superior temporal', 'Superior temporal gyrus'], ['inferior temporal', 'Inferior temporal gyrus'], ['temporal|occipitotemporal|collateral sulcus', 'Temporal lobe'],
    ['cingulate', 'Cingulate gyrus'], ['insula|lat fis', 'Insular cortex'], ['paracentral|central sulcus|postcentral|intraparietal|subparietal|interm prim|parieto occipital', 'Cerebral cortex'],
    ['lateral ventricle', 'Lateral ventricles'], ['white matter of telencephalon', 'Cerebral white matter'], ['lentiform', 'Basal ganglia (basal nuclei)'],
    ['amygdaloid', 'Amygdala'], ['mamillary', 'Mammillary bodies'], ['tonsil of cerebellum', 'Cerebellar tonsil'], ['flocculus|nodule of vermis', 'Flocculonodular lobe'],
    ['vermis|declive|folium|culmen|central lobule', 'Vermis'], ['lobule|cerebellum', 'Cerebellum'], ['^olive', 'Inferior olivary nucleus'],
    ['cochlear nucleus', 'Cochlear nuclei'], ['nucleus of hypoglossal', 'Hypoglossal nucleus'], ['nucleus of vagus', 'Dorsal motor nucleus of the vagus'],
    ['pyramid of medulla', 'Medullary pyramids'], ['nucleus of trochlear', 'Trochlear nucleus'], ['nucleus of oculomotor', 'Oculomotor nucleus'],
    ['base of peduncle', 'Crus cerebri (cerebral peduncle)'], ['aqueduct', 'Cerebral aqueduct (of Sylvius)'], ['nucleus of abducens', 'Abducens nucleus'],
    ['nucleus of facial', 'Facial motor nucleus'], ['spinocerebellar', 'Spinal white matter'], ['tract|fasciculus|white matter of spinal', 'Spinal white matter'],
    ['horn of spinal|intermedio|intermediate substance|reticular process', 'Spinal grey matter'], ['oculomotor nerve', 'Oculomotor nerve (CN III)'],
    ['abducens nerve', 'Abducens nerve (CN VI)'], ['olfactory nerve', 'Olfactory nerve (CN I)'], ['hypoglossal nerve', 'Hypoglossal nerve (CN XII)'],
    ['trigeminal', 'Trigeminal nerve (CN V)'], ['optic nerve', 'Optic nerve (CN II)'], ['glossopharyngeal', 'Glossopharyngeal nerve (CN IX)'], ['vagus', 'Vagus nerve (CN X)'],
    ['facial nerve', 'Facial nerve (CN VII)'], ['vestibulocochlear', 'Vestibulocochlear nerve (CN VIII)'], ['trochlear nerve', 'Trochlear nerve (CN IV)'],
    ['accessory nerve', 'Accessory nerve (CN XI)'], ['buccal|lingual|alveolar|mental|mylohyoid|mandibular', 'Mandibular nerve (V3)'], ['maxillary', 'Maxillary nerve (V2)'],
    ['radial|posterior interosseous|posterior antebrachial', 'Radial nerve'], ['axillary|superior lateral brachial', 'Axillary nerve'], ['subscapular', 'Upper and lower subscapular nerves'],
    ['median|anterior interosseous', 'Median nerve'], ['ulnar', 'Ulnar nerve'], ['pectoral', 'Medial and lateral pectoral nerves'],
    ['plexus|trunk of|antebrachial|brachial|subclavian nerve|dorsal scapular', 'Brachial plexus'], ['anterior root of spinal', 'Ventral (anterior) root'], ['posterior root of spinal', 'Dorsal (posterior) root'], ['posterior femoral', 'Sacral plexus'], ['ilio inguinal', 'Ilioinguinal nerve'], ['saphenous', 'Saphenous nerve'], ['genitofemoral', 'Genitofemoral nerve'], ['branches of femoral', 'Femoral nerve'], ['obturator', 'Obturator nerve'], ['quadratus femoris|piriformis', 'Sacral plexus'], ['lateral plantar', 'Lateral plantar nerve'],
    ['medial plantar', 'Medial plantar nerve'], ['sural', 'Sural nerve'], ['superficial fibular|dorsal cutaneous', 'Superficial fibular nerve'], ['deep fibular', 'Deep fibular nerve'],
    ['ganglia of sympathetic|sympathetic nerves', 'Sympathetic trunk'], ['spinal dura', 'Dura mater']],
  organe: [['segment.*liver', 'Liver segments'], ['uvula', 'Uvula'], ['bile duct', 'Common bile duct'], ['parotid', 'Parotid gland'], ['submandibular', 'Submandibular gland'],
    ['taenia', 'Taeniae coli'], ['meso appendix', 'Mesentery'], ['parathyroid', 'Parathyroid glands', 'endocrine-system'], ['adenohypophysis', 'Anterior pituitary', 'endocrine-system'],
    ['corpus spongiosum', 'Corpus spongiosum', 'reproductive-system'], ['nose|nasal', 'Nasal cavity', 'respiratory-system'], ['segmental bronchus', 'Segmental bronchi', 'respiratory-system'],
    ['bronchus', 'Lobar bronchi', 'respiratory-system'], ['lobe of.*lung', 'Lungs and pleura', 'respiratory-system']],
  lymphe: [['tonsil', 'Tonsils'], ['thymus', 'Thymus'], ['trunk', 'Lymphatic trunks'], ['vessel', 'Lymphatic vessels'], ['node', 'Lymph node']],
  baender: [['intervertebral disc', 'Intervertebral disc'], ['nucleus pulposus', 'Nucleus pulposus'], ['ligamenta flava', 'Ligamentum flavum'],
    ['ligament of head of femur', 'Fovea capitis'], ['tibial collateral', 'Medial collateral ligament'], ['meniscus', 'Meniscus'], ['talocalcaneal', 'Subtalar joint'],
    ['temporomandibular', 'Temporomandibular joint'], ['sternoclavicular', 'Sternoclavicular joint'], ['acromioclavicular', 'Acromioclavicular joint'],
    ['glenohumeral|coracohumeral|transverse humeral', 'Glenohumeral (shoulder) joint'], ['iliofemoral|pubofemoral|ischiofemoral|acetabular|zona orbicularis', 'Hip joint'],
    ['popliteal|knee', 'Knee joint'], ['sacro iliac|iliolumbar|sacrospinous|sacrotuberous', 'Sacroiliac joint'], ['pubic|interpubic', 'Pubic symphysis'],
    ['tibiofibular|fibular head|interosseous membrane of leg', 'Tibiofibular joints'], ['radio ulnar|annular ligament|interosseous membrane of forearm', 'Proximal radioulnar joint'],
    ['wrist|radiocarpal|ulnocarpal|intercarpal|carpal ligament|scapho|pisotriquetral|ulnocapitate|ulnolunate', 'Wrist (radiocarpal) joint'], ['ulnar collateral|radial collateral', 'Elbow joint'],
    ['of head of rib|costotransverse', 'Costovertebral joints'], ['intertransverse|interspinous', 'Ligaments of the vertebral column'],
    ['long plantar|calcaneonavicular|calcaneocuboid|talonavicular|cune|tibionavicular|tarsometatarsal', 'Arches of the foot']],
  haut: [['nail|perionyx', 'Nail plate'], ['hair', 'Hair'], ['auricle|tragus|helix|concha|scapha|antihelix|eminentia|auricular|tragic', 'Auricle']],
};
const unbekannt = new Set();
function gehoertZu(ebene, name) {
  const k = norm(name);
  for (const [muster, ziel, wo] of GEHOERT[ebene] || []) {
    if (!new RegExp(muster).test(k)) continue;
    // Venen nie einer Arterie zuordnen
    if (ebene === 'kreislauf' && /vein|venous|sinus/.test(k) && /artery|arteries|aorta|palmar arches/i.test(ziel)) continue;
    for (const d of wo ? [wo] : SUCHE[ebene]) { const id = daten[d].finde(ziel); if (id) return d + '/' + id; }
    unbekannt.add(ziel); return null;
  }
  return null;
}
// Endung j, o oder i ohne lateinischen Namen: Hilfslinien und Muskelansätze der Vorlage, keine eigenen Teile
const hilfe = ([en, la]) => !la && /[a-z]{3}[joi]$/.test(en) && !/(ii|zoi|ini|chi|oni|rii|ori|ei|ti|ci|li|si)$/.test(en);
const eigen = {}, ungefaehr = {}, uebrig = [];
for (const [ebene, liste] of Object.entries(lies('modelle/namen.json'))) liste.forEach((teil, nr) => {
  if (hilfe(teil)) return uebrig.push(teil[0]);
  const [name] = teil;
  let key = null;
  for (const d of SUCHE[ebene]) { const id = norm(name) && daten[d].finde(name); if (id) { key = d + '/' + id; break; } }
  const wo = key ? eigen : ungefaehr;
  if (key ??= gehoertZu(ebene, name)) ((wo[key] ??= {})[ebene] ??= []).push(nr);
});
// Wer ein eigenes Teil hat, zeigt genau das; sonst zählen die Teile, die dazugehören
const teile = { ...ungefaehr, ...eigen };
// Oberbegriffe (z. B. das ganze Herz) zeigen alles, was unter ihnen liegt
const alles = structuredClone(teile);
for (const [key, m] of Object.entries(teile)) {
  const [d, id] = key.split('/'), { de } = daten[d];
  for (let p = de.get(id).parent; p && de.has(p); p = de.get(p).parent) {
    const o = d + '/' + p; if (eigen[o]) continue;
    for (const [ebene, l] of Object.entries(m)) { const z = (alles[o] ??= {}); z[ebene] = [...new Set([...z[ebene] ?? [], ...l])]; }
  }
}
const fertig = Object.fromEntries(Object.keys(alles).sort().map(key => { const [d, id] = key.split('/');
  for (const l of Object.values(alles[key])) l.sort((a, b) => a - b);
  const tippen = {}; for (const m of [ungefaehr[key], eigen[key]]) for (const [ebene, l] of Object.entries(m ?? {})) tippen[ebene] = [...tippen[ebene] ?? [], ...l].sort((a, b) => a - b);
  const gleich = Object.keys(tippen).length === Object.keys(alles[key]).length && Object.entries(alles[key]).every(([ebene, l]) => String(tippen[ebene]) === String(l));
  return [key, [daten[d].de.get(id).name, alles[key], ...gleich ? [] : [tippen]]]; }));
// Gehirn: Einträge, die nur ungefähr an einem vorhandenen Teil liegen (ein Rindenfeld an seiner Windung). Sie zeigen das Teil,
// beim Antippen bleibt es aber beim Namen der Windung. [Eintrag, Ebene, Muster auf den englischen Namen, nur eine Seite]
const ZUSATZ = [
  ['nervous-system/primary_auditory_cortex', 'nerven', /^Transverse temporal gyri$/],
  ['nervous-system/primary_visual_cortex', 'nerven', /^Calcarine sulcus$/],
  ['nervous-system/orbitofrontal_cortex', 'nerven', /^Orbital gyri$/],
  ['nervous-system/brocas_area', 'nerven', /^(Opercular|Triangular) part of inferior frontal gyrus$/, 'l'],
  ['nervous-system/prefrontal_cortex', 'nerven', /^(Middle frontal gyrus|Transverse frontopolar gyrus and sulcus)$/],
  ['nervous-system/supplementary_motor_area', 'nerven', /^Superior frontal gyrus$/],
  ['nervous-system/wernickes_area', 'nerven', /^Temporal plane$/, 'l'],
  ['nervous-system/entorhinal_cortex', 'nerven', /Parahippocampal$/],
  ['nervous-system/visual_area_v2', 'nerven', /^(Cuneus|Lingual gyrus)$/],
  ['nervous-system/pontine_nuclei', 'nerven', /^Pons$/],
  ['nervous-system/cerebellar_cortex', 'nerven', /(quadrangular|semilunar|Biventral|Gracile) lobule$|central lobule$|^Central lobule$| of vermis$|^(Culmen|Declive|Flocculus|Tonsil of cerebellum)$/],
  ['nervous-system/nucleus_basalis', 'hirn', /^Basal forebrain$/],
  ['nervous-system/pineal_gland', 'organe', /^Pineal gland$/],
  ['nervous-system/anterior_pituitary', 'organe', /^Adenohypophysis$/],
  ['nervous-system/posterior_pituitary', 'organe', /^Neurohypophysis$/]];
for (const [key, ebene, muster, nur] of ZUSATZ) {
  const [d, id] = key.split('/'), n = daten[d]?.de.get(id) ?? lies(`${REGAL}/de/${d}.json`).nodes.find(n => n.id === id);
  const l = lies('modelle/namen.json')[ebene].flatMap(([en, , s], nr) => muster.test(en) && (!nur || s === nur) ? [nr] : []);
  if (!n || !l.length) throw Error('Zusatz ohne Eintrag oder Teil: ' + key);
  if (fertig[key]) throw Error('Zusatz doppelt: ' + key);
  fertig[key] = [n.name, { [ebene]:l }, {}];
}
// Die Bahnen der Gehirnkarte aus Pathways: Stationen mit ihren Einträgen, Wege je Ebene. Die Ansicht „Gehirn“ zieht sie zwischen die Teile.
const karte = lies('../pathways/daten/schaubilder.json').bilder.find(b => b.id === 'gehirn');
writeFileSync('modelle/bahnen.json', JSON.stringify({
  // „ganze Hirnrinde“ hat keinen Ort
  stationen:Object.fromEntries(karte.knoten.filter(k => k.id !== 'cortex').map(k => [k.id, [k.ding, ...k.auch ?? []]])),
  ebenen:karte.ebenen.map(e => ({ id:e.id, name:e.name, farbe:e.farbe, wege:e.wege.map(w => [w.von, w.nach, +!!w.hemmt, +!!w.kreuzt]) })) }));
// Krankheiten mit einem Gangbild: Was es zeigt und wozu es gehört, steht im Regal (buecher/moves/moves.txt), hier nur die Bewegung selbst. Ihr Eintrag zeigt die Bewegung statt einzelner Teile: [Name, {}, {}, Bewegung]
const krank = { de:new Map(lies(`${REGAL}/de/common-diseases.json`).nodes.map(n => [n.id, n])), en:new Map(lies(`${REGAL}/common-diseases.json`).nodes.map(n => [n.id, n])) };
const gaenge = {}, kann = new Set(lies('build/bewegungen.json').map(g => g.id)), wissen = {};
for (const [id, { eintraege, de }] of Object.entries(lies(`${REGAL}/moves/index.json`))) {
  if (!kann.has(id)) throw new Error(`Bewegung ${id} aus dem Regal gibt es hier nicht (build/bewegungen.json)`);
  if (eintraege.length) wissen[id] = { ...de, eintraege };
}
writeFileSync('modelle/gaenge.json', JSON.stringify(wissen));
for (const [bewegung, g] of Object.entries(wissen)) for (const key of g.eintraege) {
  const id = key.split('/')[1], n = krank.de.get(id);
  if (!n || gaenge[key]) throw new Error(`Gangbild ${bewegung}: ${key} fehlt im Regal oder hat schon ein Gangbild`);
  gaenge[key] = g; fertig[key] = [n.name, {}, {}, bewegung];
}
writeFileSync('modelle/verweise.json', JSON.stringify(fertig));
// Die anderen Namen stehen in den Büchern (englisch, deutsche und englische weitere); dazu, wie das eigene Teil im Modell heißt
const namen = lies('modelle/namen.json'), ohne = {};
const worte = Object.fromEntries(Object.keys(fertig).map(key => { const [d, id] = key.split('/'), buch = gaenge[key] ? krank : daten[d], de = buch.de.get(id), en = buch.en.get(id);
  const modell = Object.entries(eigen[key] ?? {}).flatMap(([ebene, l]) => { (ohne[ebene] ??= []).push(...l); return l.flatMap(nr => { const [e, la] = namen[ebene][nr]; return [DE[e.toLowerCase()], la, e]; }); });
  return [key, [...new Set([en.name, ...de.synonyms ?? [], ...en.synonyms ?? [], ...gaenge[key] ? [gaenge[key].name] : [], ...modell])].filter(n => n && n !== de.name)]; }));
for (const [ebene, l] of Object.entries(namen)) l.forEach((teil, nr) => { if (hilfe(teil)) (ohne[ebene] ??= []).push(nr); });
for (const l of Object.values(ohne)) l.sort((a, b) => a - b);
writeFileSync('modelle/suchworte.json', JSON.stringify({ worte, ohne }));
console.log(Object.keys(fertig).length, 'Einträge der Lern-App haben etwas im 3D-Modell, davon', Object.keys(eigen).length, 'ein eigenes Teil');
if (unbekannt.size) console.log('Ziele nicht gefunden:', [...unbekannt].join(' | '));
if (process.env.ZEIGE) console.log('Hilfslinien:', [...new Set(uebrig)].join(' | '));
