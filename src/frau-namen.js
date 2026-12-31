// Schlüssel: [Deutsch, Latein]. {s} = Seite (rechts/links), {S} = dexter/sinister
const P = {
  back_muscles:['Rückenmuskeln','Mm. dorsi'], calf:['Wadenmuskeln','M. triceps surae u. a.'],
  chest_muscles:['Brustmuskeln','Mm. pectorales'], deltoid:['Deltamuskel','M. deltoideus'],
  foot_muscles:['Fußmuskeln','Mm. pedis'], forearm_muscles:['Unterarmmuskeln','Mm. antebrachii'],
  gluteal:['Gesäßmuskeln','Mm. glutei'], hamstrings:['Ischiokrurale Muskeln','Mm. ischiocrurales'],
  hand_muscles:['Handmuskeln','Mm. manus'], iliopsoas:['Hüftbeuger','M. iliopsoas'],
  adductors:['Adduktoren','Mm. adductores'], intercostals:['Zwischenrippenmuskeln','Mm. intercostales'],
  neck_muscles:['Halsmuskeln','Mm. colli'], quadriceps:['Vierköpfiger Oberschenkelmuskel','M. quadriceps femoris'],
  rotator_cuff:['Rotatorenmanschette','Mm. rotatores'], shin_muscles:['Schienbeinmuskeln','Mm. cruris anteriores'],
  shoulder_muscles:['Schultergürtelmuskeln','Mm. cinguli pectoralis'], trapezius:['Trapezmuskel','M. trapezius'],
  upper_arm_muscles:['Oberarmmuskeln','Mm. brachii'],
  adrenal:['Nebenniere','Glandula suprarenalis'], eye:['Auge','Bulbus oculi'], kidney:['Niere','Ren'],
  lung:['Lungenflügel','Pulmo'], ureter:['Harnleiter','Ureter'],
  clavicle:['Schlüsselbein','Clavicula'], foot:['Fußskelett','Ossa pedis'], forearm:['Elle und Speiche','Ulna et radius'],
  hand:['Handskelett','Ossa manus'], patella:['Kniescheibe','Patella'], ribs:['Rippen','Costae'],
  lower_leg:['Schien- und Wadenbein','Tibia et fibula'], scapula:['Schulterblatt','Scapula'],
  femur:['Oberschenkelknochen','Femur'], humerus:['Oberarmknochen','Humerus'],
  arteries_arm:['Armarterien','Aa. membri superioris'], arteries_leg:['Beinarterien','Aa. membri inferioris'],
  veins_arm:['Armvenen','Vv. membri superioris'], veins_leg:['Beinvenen','Vv. membri inferioris'],
  carotid:['Halsschlagader','A. carotis'],
};
const E = {
  abdominal_muscles:['Bauchwandmuskeln','Mm. abdominis'], diaphragm:['Zwerchfell','Diaphragma'],
  pelvic_floor:['Beckenboden','Diaphragma pelvis'], cranial_nerves:['Hirn- und Augennerven','Nn. craniales'],
  spinal_cord:['Rückenmark','Medulla spinalis'], appendix:['Wurmfortsatz','Appendix vermiformis'],
  brain:['Großhirn','Cerebrum'], brainstem:['Hirnstamm','Truncus encephali'], bronchi:['Bronchien','Bronchi'],
  cerebellum:['Kleinhirn','Cerebellum'], esophagus:['Speiseröhre','Oesophagus'],
  gallbladder:['Gallenblase und Gallengänge','Vesica biliaris'], heart:['Herz','Cor'],
  colon:['Dickdarm','Colon'], larynx:['Kehlkopf','Larynx'], liver:['Leber','Hepar'],
  reproductive:['Männliche Geschlechtsorgane','Organa genitalia masculina'], pancreas:['Bauchspeicheldrüse','Pancreas'],
  pharynx:['Rachen','Pharynx'], pituitary:['Hirnanhangdrüse','Hypophysis'], prostate:['Vorsteherdrüse','Prostata'],
  salivary_glands:['Speicheldrüsen','Glandulae salivariae'], small_intestine:['Dünndarm','Intestinum tenue'],
  spleen:['Milz','Splen'], stomach:['Magen','Gaster'], thymus:['Thymus','Thymus'], tongue:['Zunge','Lingua'],
  breast_l:['Brust links','Mamma sin.'], breast_r:['Brust rechts','Mamma dext.'], uterus:['Gebärmutter','Uterus'], ovary_l:['Eierstock links','Ovarium sin.'],
  ovary_r:['Eierstock rechts','Ovarium dext.'], fallopian_tubes:['Eileiter','Tubae uterinae'], vagina:['Scheide','Vagina'],
  trachea:['Luftröhre','Trachea'], bladder:['Harnblase','Vesica urinaria'],
  spine_cervical:['Halswirbelsäule','Vertebrae cervicales'], spine_thoracic:['Brustwirbelsäule','Vertebrae thoracicae'],
  spine_lumbar:['Lendenwirbelsäule','Vertebrae lumbales'], mandible:['Unterkiefer','Mandibula'],
  pelvis:['Becken und Kreuzbein','Pelvis et os sacrum'], skull:['Schädel','Cranium'], sternum:['Brustbein','Sternum'],
  teeth:['Zähne und Zahnfleisch','Dentes et gingiva'], aorta:['Hauptschlagader','Aorta'],
  arteries_abdomen:['Bauchraumarterien','Aa. abdominis'], arteries_thorax:['Brustraumarterien','Aa. thoracis'],
  arteries_head:['Kopf- und Halsarterien','Aa. capitis et colli'], arteries_pelvis:['Beckenarterien','Aa. pelvis'],
  coronary_arteries:['Herzkranzgefäße','Aa. coronariae'], vena_cava_inferior:['Untere Hohlvene','Vena cava inferior'],
  vena_cava_superior:['Obere Hohlvene','Vena cava superior'], pulmonary_vessels:['Lungengefäße','Vasa pulmonalia'],
  veins_abdomen:['Bauchraumvenen','Vv. abdominis'], veins_thorax:['Brustraumvenen','Vv. thoracis'],
  veins_pelvis:['Beckenvenen','Vv. pelvis'],
};
export function name(key){
  if (E[key]) return E[key];
  const m = key.match(/^(.*)_([lr])$/);
  if (!m || !P[m[1]]) return null;
  const links = m[2]==='l';
  return [`${P[m[1]][0]} ${links?'links':'rechts'}`, `${P[m[1]][1]} ${links?'sin.':'dext.'}`];
}
