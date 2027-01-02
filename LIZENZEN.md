# Lizenzen der 3D-Modelle und Namen

Die Dateien in `modelle/` und `build/namen.csv` sind vereinfachte und bearbeitete Fassungen
(Punktzahl verringert, Gelenkgewichte ergänzt, Farben geändert, Teile weggelassen) und stehen
unter **CC BY-SA 4.0**, soweit unten nichts anderes steht.

- [Z-Anatomy](https://www.z-anatomy.com/), The open source atlas of anatomy, CC BY-SA 4.0
- BodyParts3D, © The Database Center for Life Science, CC BY-SA 2.1 Japan

Die Lymphgefäße sind nicht aus Z-Anatomy, sondern vereinfacht dazugezeichnet (`build/lymphbahnen.mjs`).

In Z-Anatomy enthalten:

- Cranial Nerves and Foramina, University of Dundee, CAHID, CC BY 4.0
- Anatomy of the Inner Ear, University of Dundee School of Medicine, CC BY-NC-SA 4.0
- Kidney, lissiecowley, CC BY-NC 4.0
- Brainder und White matter, University of Washington

Wegen der Teile mit „NC“ dürfen die Modelle so nicht kommerziell genutzt werden.

# Hirnkerne

`modelle/hirn.bin` ist **CC BY 4.0**: 3D Reference Organ „Allen Brain“ (male, v1.4) der
[Human Reference Atlas](https://humanatlas.io/) (HuBMAP), abgeleitet vom Allen Human Reference Atlas des Allen Institute.
Bearbeitet (`build/hirnatlas.mjs`): ausgewählte Kerne, auf das vorhandene Gehirn eingepasst (im Mittel rund 6 mm Abweichung)
und vereinfacht.

Die Hirnstammkerne darin (VTA, periaquäduktales Grau, Raphe-Kerne, Locus coeruleus, Nucleus pedunculopontinus) sind aus dem
[Harvard Ascending Arousal Network Atlas 2.0](https://zenodo.org/records/8161638) (Edlow, Kinney u. a.), **CC0**; aus Voxeln zu
Oberflächen gemacht und an die Nachbarteile angepasst. Die Lage ist auf wenige Millimeter genau.

# Körper der Frau (Puzzle)

Beim Anzeigen werden Blase, Gebärmutter, Eileiter, Eierstöcke und Scheide zueinander verschoben (`richteBecken` in `src/puzzle.js`).
`frau/koerper.glb` ist unverändert `models/anatomy-female.glb` aus
[open-anatomy-3d](https://github.com/MervinR07/open-anatomy-3d) 0.1.0, **CC BY 4.0**:
BodyParts3D, © The Database Center for Life Science (CC BY 4.0); Human Reference Atlas,
3D Reference Organs, HuBMAP (CC BY 4.0); MakeHuman (CC0).

# Bewegungen

`modelle/bewegungen.bin` enthält Ausschnitte aus der CMU Graphics Lab Motion Capture Database,
auf die Gelenke des Modells übertragen, geglättet und zu Schleifen geschlossen
(`build/bewegungen.mjs`, `build/bewegungen.json`). Die krankheitstypischen Gangbilder sind aus dem
Ausschnitt „Gehen“ nachgestellt (`build/gangbilder.mjs`). Ausnahme Halbseitenlähmung: Die Gelenkwinkel
(`build/schlaganfall.json`) sind gemittelt aus den Aufnahmen der Person TVC41 in: T. Van Criekinge et al.,
„A full-body motion capture gait dataset of 138 able-bodied adults across the life span and 50 stroke survivors“,
Scientific Data 2023, Daten auf figshare unter CC0. Die Daten sind weltweit frei für Forschung
und kommerzielle Projekte.

The data used in this project was obtained from [mocap.cs.cmu.edu](http://mocap.cs.cmu.edu).
The database was created with funding from NSF EIA-0196217.
BVH-Fassung: Bruce Hahne, cgspeed.com

# Programmbibliotheken

[three.js](https://threejs.org/) (MIT) und [meshoptimizer](https://github.com/zeux/meshoptimizer) von Arseny Kapoulkine (MIT).
