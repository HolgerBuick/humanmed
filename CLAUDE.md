# HumanMed

## Git

- **Immer direkt auf `main` arbeiten**, committen und pushen: keine eigenen Zweige, kein Pull Request, auch wenn eine Sitzung einen Branch vorschlägt (Wunsch des Besitzers; nur er und Claude arbeiten hier).
- Vor jedem Push den neuesten Stand holen (`git pull --rebase origin main`), nie Force-Push.
- Nur Getestetes pushen: `main` ist sofort live.

## Aufbau

- `src/app.js`, `src/seite.html`, `src/deutsch.js`: die App. `npm run seite` baut `index.html` und `humanmed.html` (nicht eingecheckt, Pages baut sie selbst).
- `src/orte.js`: Einzelansichten (Kopf, Herz, Hand …); neue Ansichten nur dort eintragen. Nichts in der Bedienung darf seitlich gewischt werden müssen (der Test prüft das).
- `src/gelenke.js`: Gelenkbaum (33 Gelenke) und Regel für den Schultergürtel, gemeinsam für App und `build/`. Nach Änderungen Modelle und Bewegungen neu erzeugen und in `sw.js` die Cache-Nummer erhöhen.
- `src/puzzle.js`: Puzzle-Modus mit „Einsetzen“ und „Erkennen“ (ein Teil ist markiert, ohne Ring und ohne Blinken, das ist Wunsch des Besitzers; vier Antworten; die falschen wählt `src/auswahl.js`: immer gleiche Ebene, nah und ähnlich, das ist Wunsch des Besitzers). Mann = Teile der App (grob nach Körperabschnitt oder jedes einzeln), Frau = `frau/koerper.glb` (nur grob, Namen in `src/frau-namen.js`, nicht in der heruntergeladenen Einzeldatei).
- `src/marke.js`: die eine Markierung für alles (Antippen, Suche, Links, Tipp, Ziehen, Erkennen): türkis, durch alles sichtbar, Rest Glas. Wunsch des Besitzers, keine zweite Art einführen. Grün und Rot nur für richtig und falsch.
- Puzzle-Stand: `localStorage` `humanmed-puzzle`, mit Code auf allen Geräten, live (`/baukasten/stand.js`; was mitgeht, steht dort im Verzeichnis und muss bei neuen Schlüsseln ergänzt werden). `aussehen.js`, `menue.js`, `stand.js` werden nicht kopiert, sondern von dort geladen. Austausch mit „Lernen“ über `hb:kartensets` und `hb:lernliste`: Konsole `VERTRAG.md`, „Speichern und Abgleichen“.
- `build/bewegungen.mjs`: erzeugt `modelle/bewegungen.bin` aus den BVH-Dateien der CMU.
- Krankheits-Gänge: Hier steht nur, **wie** sich der Körper bewegt (`build/bewegungen.json`, `build/gangbilder.mjs`). **Was** es ist (Name, Merkmale, „kommt vor bei“, Herkunft, zugehörige Einträge) steht im Regal, `colab-knowledge-graph/buecher/moves/moves.txt` und `quellen/<buch>/moves.txt`; `npm run verweise` holt es nach `modelle/gaenge.json`.
- `build/filme.mjs [Kennung …]`: dreht daraus die Filme fürs Regal (`buecher/moves/<Kennung>.webm`, für Lernen und Bibliothek). Nach jeder Änderung an einer solchen Bewegung, danach dort `python3 buecher/bauen.py`. Die Tagesprüfung der Konsole merkt veraltete Filme (`stand.json`).
- `build/modelle.mjs`: erzeugt `modelle/` aus den FBX-Dateien von Z-Anatomy, inklusive Gelenkzuordnung.
- `build/hirnatlas.mjs`: Kerne aus dem freien Hirnatlas (CC BY 4.0) und Hirnstammkerne aus dem Harvard-Atlas (CC0, Zenodo) als Ebene `hirn` (`modelle/hirn.bin`), auf das Gehirn von Z-Anatomy eingepasst.
- `src/bahnen.js`: Ansicht „Gehirn“, Wege der Gehirnkarte aus Pathways als Linien (`modelle/bahnen.json`, erzeugt mit `npm run verweise`, braucht `../pathways`).
- `build/lymphbahnen.mjs`: von Hand gesetzte, vereinfachte Lymphgefäße (nicht aus der Vorlage); nur diese Ebene neu: `node build/modelle.mjs ../quellen/za/Resources/Models/FBX lymphe`.
- `build/verweise.mjs`: erzeugt `modelle/verweise.json` für Links von außen (`#s=paket/kennung`) und den Rückweg beim Antippen (`sagWeiter` in `src/app.js`), beides genutzt von der Konsole.
- `npm test`: Rauchtest im Browser, Teile laufen gleichzeitig; einzeln: `npm test -- Links`.
- Lizenzangaben (LIZENZEN.md und im Menü der App) müssen erhalten bleiben.

## Gehört zur Konsole
**Vertrag** (Konsole, `VERTRAG.md`, „Die Konsole und ihre Apps“): Diese App läuft auch allein, wird aber zuerst für die Konsole entworfen und geprüft. Fertig ist sie erst, wenn sie dort läuft.
**Daten ergänzen** (Texte, Bilder, Videos, Ton, Modelle, Aufnahmen): erst `DATEN.md` in der Konsole (`HolgerBuick/baukasten`) lesen. Dort stehen die Schritte, was in den anderen Apps nachzuziehen ist, und was noch fehlt.
Neue Teile oder Ansichten sind erst fertig, wenn dieser Lauf dort nichts mehr meldet.
Alle Apps sind ein System (Zeichen, Knöpfe, Menü ⋯, „Als App installieren“, hell/dunkel): Sie sehen gleich aus und verhalten sich gleich, so auch der Konsolen-Knopf oben rechts (Klasse `bk-knopf`): dort `VERTRAG.md`, „Gemeinsame Bedienung“. Nicht nur hier ändern.

`HolgerBuick/baukasten` verbindet die Apps (welche: dort `katalog.json`); Module sprechen nur mit ihr, nie miteinander. Architektur und Schnittstelle: dort `VERTRAG.md` (Regeln) und `UEBERGABE.md` (Gründe, Offenes); vor Änderungen am Zusammenspiel lesen.
Von hier nutzt sie `#s=paket/kennung` in der Adresse, die Meldung `gewaehlt` beim Antippen und `modelle/verweise.json`: nicht umbenennen, ohne dort mitzuändern.
Ändert sich `modelle/verweise.json` (neue Teile, neue Modelle), danach in der Konsole `python3 inhalte/bau.py` und `python3 tests/bezuege.py`, sonst kennt sie die neuen Teile nicht.

## Suche
Die Lupe oben (`<hb-suche>` aus `/baukasten/menue.js`) und das Suchfeld der Konsole fragen beide `window.hbSuche` und finden dasselbe. Die Namen dafür baut `npm run verweise` (`modelle/suchworte.json`) aus den Büchern in `colab-knowledge-graph/buecher`; dort werden andere Namen gepflegt, nicht hier. Regeln: in der Konsole `VERTRAG.md`, „Ein Suchfeld für alles“.
