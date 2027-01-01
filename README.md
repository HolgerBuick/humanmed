# HumanMed

Der menschliche Körper in 3D: https://holgerbuick.github.io/humanmed/

- Skelett, Muskeln, Kreislauf, Nerven, Organe, Lymphe, Bänder und Haut einzeln oder zusammen
- Vollbild blendet alle Knöpfe aus; Lymphknoten sind vergrößert und schimmern durch, weil sie in echt nur wenige Millimeter groß sind
- Lymphgefäße vereinfacht von Hand eingezeichnet (die Vorlage enthält keine)
- drehen, vergrößern, antippen (Name deutsch, lateinisch, englisch), suchen, ausblenden
- 21 aufgezeichnete Bewegungen (Gehen, Treppe, Rad, Salto, Tanz, Yoga …), anhalten, langsam, Bild für Bild
- 13 krankheitstypische Gangbilder (Parkinson, Halbseitenlähmung, Ataxie …) mit Merkmalen, je mit dem Eintrag der Bibliothek verbunden: die Halbseitenlähmung an einem Patienten gemessen, die anderen nachgestellt (`build/gangbilder.mjs`). Was sie zeigen, steht im gemeinsamen Regal; dort liegen sie auch als kurze Filme zum Lernen (`build/filme.mjs`)
- Erkennen (das umgekehrte Puzzle): Ein Teil glimmt am Körper (ruhig, ohne Blinken), aus vier Namen den richtigen wählen; die anderen drei sind aus derselben Ebene und Nachbarschaft
- Puzzle: ein Teil nach dem anderen an seinen Platz ziehen; ganzer Mensch, ein Bereich, ein Buch oder eine Lernliste aus „Lernen“, grob oder jedes einzelne Teil; zum Start fliegen die Teile auseinander, beim Ziehen dreht sich jedes passend zum Körper; wahlweise mit dem Körper der Frau (nur grob). Der Spielstand bleibt, mit einem Code auf allen Geräten
- Gelenke von Hand bewegen, Herzschlag und Atmung
- als App installierbar (läuft dann ohne Netz), als einzelne HTML-Datei herunterladbar, teilbar

Zum Lernen, nicht für Diagnosen oder Behandlung.

## Entwickeln

    npm ci
    npm run seite     # baut index.html und humanmed.html aus src/ und modelle/
    python3 -m http.server

Die Dateien unter `modelle/` entstehen aus den FBX-Dateien von
[Z-Anatomy](https://github.com/LluisV/Z-Anatomy) (`Resources/Models/FBX`):

    npm run modelle -- /pfad/zu/FBX

Andere Seiten können auf ein Körperteil verlinken: `…/humanmed/#s=skeletal-system/femur` springt hin und hebt es hervor.
Steckt HumanMed als Rahmen in einer anderen Seite, meldet es ihr beim Start `bereit` und beim Antippen `gewaehlt` mit der Kennung
(`postMessage`, `{ jsonrpc:'2.0', method, params:{ id } }`). Dazu `offline` mit `{ fertig, gesamt }`, während es sich für unterwegs speichert.
Welche Kennung zu welchen Teilen gehört, steht in `modelle/verweise.json`; sie entsteht aus dem Ordner der Lern-App:

    npm run verweise -- /pfad/zur/Lern-App

Die Bewegungen (`modelle/bewegungen.bin`) entstehen aus BVH-Dateien der CMU Motion Capture Database;
welche Ausschnitte, steht in `build/bewegungen.json`:

    node build/bewegungen.mjs /pfad/zu/BVH

Lizenzen der 3D-Modelle und Bewegungen: [LIZENZEN.md](LIZENZEN.md)
