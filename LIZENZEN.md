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

# Bewegungen

`modelle/bewegungen.bin` enthält Ausschnitte aus der CMU Graphics Lab Motion Capture Database,
auf die Gelenke des Modells übertragen, geglättet und zu Schleifen geschlossen
(`build/bewegungen.mjs`, `build/bewegungen.json`). Die krankheitstypischen Gangbilder sind aus dem
Ausschnitt „Gehen“ nachgestellt (`build/gangbilder.mjs`), keine Aufzeichnungen von Patienten. Die Daten sind weltweit frei für Forschung
und kommerzielle Projekte.

The data used in this project was obtained from [mocap.cs.cmu.edu](http://mocap.cs.cmu.edu).
The database was created with funding from NSF EIA-0196217.
BVH-Fassung: Bruce Hahne, cgspeed.com
