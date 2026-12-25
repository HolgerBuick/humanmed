# HumanMed

Der menschliche Körper in 3D: https://holgerbuick.github.io/humanmed/

- Skelett, Muskeln, Kreislauf, Nerven, Organe, Lymphe, Bänder und Haut einzeln oder zusammen
- drehen, vergrößern, antippen (Name deutsch, lateinisch, englisch), suchen, ausblenden
- Gelenke bewegen, Gehen, Winken, Kniebeuge, Herzschlag und Atmung
- als App installierbar (läuft dann ohne Netz), als einzelne HTML-Datei herunterladbar, teilbar

Zum Lernen, nicht für Diagnosen oder Behandlung.

## Entwickeln

    npm ci
    npm run seite     # baut index.html und humanmed.html aus src/ und modelle/
    python3 -m http.server

Die Dateien unter `modelle/` entstehen aus den FBX-Dateien von
[Z-Anatomy](https://github.com/LluisV/Z-Anatomy) (`Resources/Models/FBX`):

    npm run modelle -- /pfad/zu/FBX

Lizenzen der 3D-Modelle: [LIZENZEN.md](LIZENZEN.md)
