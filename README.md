# Aphelion

Führe deinen Commander auf Eos in die Schlacht. Sichere Kristallfelder, errichte Fabriken und schicke deine Armee über den Orbit bis nach Nyx.

[**Spiel herunterladen**](https://github.com/enzocage/Aphelion/raw/refs/heads/main/index.html) · [Steuerung](#spielen) · [Screenshots](#screenshots) · [Entwicklung](#entwicklung) · [LAN](README-lan.md)

![Der vierbeinige Commander mit leuchtendem Reaktorkern zwischen Kraftwerk, Radar und Fabrik auf Eos](docs/screenshots/01-commander.jpg)

Aphelion ist ein eigenständiger, früher Low-Poly-RTS-Prototyp für WebGL 2. Die Spiellogik, Formen und Geländeberechnungen stehen in Blood. Three.js stellt die Szene dar. Die Oberfläche, die Eingabe, die Musik und der lokale Spielverlauf laufen in JavaScript.

## Spielen

Unter Windows die heruntergeladene **Aphelion-Offline.html** im Explorer doppelklicken. Bei der ZIP-Version zuerst „Alle extrahieren“ wählen und dann die enthaltene HTML-Datei öffnen. Die aktuelle Datei ist rund 54 MB groß und enthält das Spiel, das Logo, alle Schriften, WebAssembly, acht MP3s und den zehnsekündigen Trailer. Das Spiel benötigt einen aktuellen Browser mit WebGL 2. Die Schaltfläche **Trailer** auf dem Landebildschirm und im Partiemenü spielt das eingebettete Video ab. Die Musik pausiert während des Films. Mit **Esc** oder am Filmende geht es zurück.

Im Quellcodepaket startet auch die **index.html** im obersten Ordner direkt. Die Vorlage in `src/` ist für Vite bestimmt. Falls der Browser auf lokale Dateien keinen dauerhaften Speicherzugriff erlaubt, bleiben Spielstände und Einstellungen nur bis zum Schließen oder Neuladen des Tabs erhalten.

- **Enter** startet das Gefecht am markierten Punkt. Ein Klick in die Landezone verlegt die Startposition. Nach zwei Minuten erfolgt die Landung automatisch.
- **Menü** bietet einen Schnellstart mit Basis, einen freien Sandkasten und einen lokalen Speicherplatz. Im Sandkasten wechselt **X** die Seite für neue Einheiten.
- **Linksklick** wählt aus. **Umschalt** erweitert die Auswahl. Ziehen mit links markiert eine Gruppe. **Strg + Ziffer** speichert sie, die Ziffer allein ruft sie auf.
- **Rechtsklick** bewegt, greift an, repariert oder verwertet Wracks. Ziehen mit rechts legt eine Formation fest. **S** stoppt. **C** zentriert den Commander und **A** wählt die Kampfgruppe.
- **G** befiehlt einen Marsch, **R** lässt die Gruppe unterwegs zum Kampf anhalten. **P** schickt sie auf Patrouille zwischen Start und Ziel. **Umschalt** hängt weitere Wegpunkte an einen Marsch oder Angriff an. Ein neuer Auftrag beendet eine laufende Patrouille.
- Bei aktivem **R** oder **P** mit links einen Kreis aufziehen. Die Gruppe greift zum Befehlszeitpunkt geortete Gegner im Kreis an und rückt ins Zentrum vor oder patrouilliert über acht Punkte am Rand. Baubots reparieren unterwegs, helfen bei nahen Baustellen und verwerten Wracks.
- **Alt + Ziehen** oder die mittlere Maustaste dreht den Planeten. **V** wechselt die Perspektive, **F** schaltet die Oberfläche um. **H** zeigt die Hilfe.
- **Mausrad** zoomt am Mauszeiger. Ein Raster vergrößert die Ansicht standardmäßig um etwa 8 Prozent. **Umschalt + Mausrad** macht Viertelschritte. **+** und **−** zoomen zur Mitte der freien Spielfläche. Im Partiemenü lässt sich die Empfindlichkeit des Mausrads zwischen 25 und 175 Prozent einstellen.
- Beim Herauszoomen passt der ganze Planet zwischen Ressourcenleiste und Baupalette. Mit **F** nutzt er die volle Fensterfläche. Die Systemansicht hat einen eigenen Zoom und öffnet sich über **O** oder das Orbitsymbol.
- **Leertaste** pausiert. Das Tempo lässt sich oben rechts bis 8× erhöhen. Das Uhrsymbol rechts öffnet den Rückblick. Die Live-Partie läuft dabei weiter.
- **M** schaltet die Musik stumm. Im Menü wechselt der Titel per Klick. Die Lautstärke wird nach Möglichkeit lokal gespeichert.
- **D**, **E** und **U** geben Reparatur-, Verwertungs- und Übernahmebefehle. Mit links ein einzelnes Ziel wählen oder einen Kreis aufziehen. **B** feuert den Impuls des Commanders auf einen Punkt.
- **O** öffnet die 3D-Systemansicht. Ziehen dreht sie, ein Klick öffnet eine Welt. **N** richtet die Kamera nach Norden aus. **I** heftet eine Zweitansicht an oder springt zu ihr. **Umschalt + F1 bis F4** speichert eine Kameraposition, die Funktionstaste allein ruft sie auf.
- **Sternenfeldzug** öffnet die Kampagne. Erst eine Flotte wählen, dann einen benachbarten Stern erkunden und das Gefecht starten. Nach einem Sieg lässt sich eine Karte ausrüsten. Werden beide Festungen besiegt, ist der Feldzug gewonnen. Eine Niederlage beendet den Lauf.
- **Systemeditor** lädt fünf Vorlagen. „Frostschmiede“ enthält eine Metallwelt, „Dünenmeer“ einen Gasriesen. Ein Klick in die Vorschau setzt das gewählte Objekt, Ziehen dreht die Welt. Die Karte lässt sich lokal speichern oder als JSON-Datei exportieren und wieder importieren.
- **Gefecht einrichten** bietet Duelle, drei unabhängige Armeen und ein Team mit KI-Partner. Zum gemeinsamen Steuern einer Armee oder für gewertete Duelle den [LAN-Server](README-lan.md) nutzen.

### Bewegung

Ein Rechtsklick ins Gelände verteilt die Gruppe auf getrennte Zielpositionen. Robuste Einheiten bekommen die vorderen Plätze, Artillerie und Baubots die hinteren. Das Tempo orientiert sich an der langsamsten Einheit. Bei verschiedenen Umwegen kann die Gruppe auseinandergezogen werden. Die gestrichelten Linien zeigen die geplanten Wege. Ein orangefarbenes Kreuz kennzeichnet ein unerreichbares Ziel.

### Erste Partie

Wähle den Commander, dann einen Extraktor und platziere ihn auf einem Kristall. Eine Botfabrik auf flachem Boden produziert Kampfeinheiten und Baubots. Kraftwerke helfen bei Strommangel. Mit einem Radar siehst du Gegner als rote Punkte. Früh zwei Fabriken, Radar und mehrere Gruppen des Artilleriebots „Bogen“ zu bauen ist ein getesteter Weg zum Sieg.

Die Baupalette hängt von der Auswahl ab. Umschalt-Klick in einer Fabrik bestellt fünf Einheiten. Über „Serie“ wiederholt sich der nächste Auftrag. Ein Rechtsklick mit ausgewählter Fabrik setzt den Sammelpunkt. Baubots errichten Botlabore, die fortgeschrittene Konstrukteure ausbilden.

Für einen Mondtransfer baust du einen Raumhafen und einen Orbitalbauer. Wähle diesen aus und klicke mit rechts auf Nyx. Klicke dann auf den gewünschten Ankunftsort. Zum Verbinden zweier Sprungtore wählst du das erste aus, wechselst bei Bedarf den Planeten und klickst mit rechts auf das zweite. Bodentruppen betreten das verknüpfte Tor per Rechtsklick.

## Screenshots

Das [Titelbild](#aphelion) und die neun weiteren [Spielaufnahmen](docs/screenshots) stammen aus der Offline-Version. Ein Klick auf ein Bild öffnet es in voller Größe mit 1.600 × 900 Pixeln.

| Am Boden | Im Orbit |
| :--- | :--- |
| ![Markierte Landezone und Baupalette auf Eos](docs/screenshots/02-landung.jpg)<br>**Landung** · Wähle den Startpunkt für deine Basis. | ![Gesamter Planet Eos zwischen Ressourcenleiste und Baupalette](docs/screenshots/03-eos.jpg)<br>**Eos** · Behalte die ganze Hemisphäre im Blick. |
| ![Ausgewählte Fahrzeuge mit Patrouillenroute vor der Basis](docs/screenshots/04-patrouille.jpg)<br>**Patrouille** · Sichere mit deiner Kampfgruppe ein Gebiet. | ![Sonne Helios mit den Umlaufbahnen von Eos und Nyx](docs/screenshots/05-helios.jpg)<br>**Helios** · Wechsle zwischen den beiden Welten. |
| ![Blaue und rote Panzer im Feuergefecht vor dem Commander](docs/screenshots/06-gefecht.jpg)<br>**Sandkasten** · Teste zwei Armeen im direkten Gefecht. | ![Metallwelt Nyx mit fünf goldenen Standorten für Lichtanker](docs/screenshots/07-nyx.jpg)<br>**Nyx** · Besetze die fünf Standorte der Lichtanker. |
| ![Systemeditor mit der Lavakarte Zinnober und Geländereglern](docs/screenshots/08-systemeditor.jpg)<br>**Systemeditor** · Passe Gebirge, Wasser und Rohstoffe an. | ![Sternenkarte der Kampagne mit einer erkundeten Mission](docs/screenshots/09-sternenfeldzug.jpg)<br>**Sternenfeldzug** · Erkunde den nächsten Stern. |

### Zinnober

![Commander und Basis auf einer dunklen Landzunge der leuchtenden Lavawelt Zinnober](docs/screenshots/10-zinnober.jpg)

## Entwicklung

Für die Weboberfläche und die mitgelieferte `public/game.wasm` reichen Node.js 24 und npm.

```sh
npm ci
npm run build
npm test
npm run dev
```

Der Vite-Entwicklungsserver verwendet Port 3000. Für Netzwerkpartien gilt die [LAN-Anleitung](README-lan.md). `npm run build` und `npm run release` erzeugen die eigenständige `release/Aphelion-Offline.html` sowie identische Kopien als `index.html` im Projektstamm, in `dist/` und in `release/`. HTML-Änderungen in `src/index.html` vornehmen, da der Build die Kopien überschreibt. Bei neu hinzugefügten MP3s in `public/` Vite neu starten. Die Wiedergabeliste entsteht beim Start und beim Build.

Für Änderungen an `engine/*.blood` werden [Blood 0.0.23](https://github.com/anomalyco/blood/releases/tag/v0.0.23), Clang mit wasm32-Unterstützung und wasm-ld im PATH benötigt. Alternativ sucht das Buildskript in `.tools/bin`. Der hier getestete Build nutzt die Clang- und wasm-ld-Treiber von Zig 0.15.2.

```sh
npm run engine
npm run release
npm test
```

`engine/bloodshot.blood` enthält den benötigten Geometrieauszug aus [Bloodshot](https://github.com/anomalyco/bloodshot/tree/78bab21877f5a845ae6ff08d9bc53a455de41bc7/src/geometry/mesh). Die MIT-Lizenz liegt daneben. Es wird kein Filmrenderer gestartet. Die Gestaltung und Modelle sind für dieses Projekt entstanden. In `engine/facets.blood` entstehen die Profile der Fahrzeuge, des Commanders und der Vegetation. Das Gelände unterteilt große Dreiecke an Küsten und Berghängen. `src/landscape.js` blendet verdeckte Landschaftsobjekte aus und vereinfacht entfernte Bäume. Die Spielwerte in `src/catalog.json` basieren auf dem gelieferten Spezifikationsdokument. Die acht Musikdateien und das unveränderte Video in `public/trailer.mp4` stammen aus den bereitgestellten Uploads. Vor einer Veröffentlichung bitte die Rechte an diesen Medien prüfen.

## Stand der Spielregeln

Aphelion ist ein eigenständiges Spiel mit eigenen Namen, Modellen und Bedienelementen. Diese Übersicht ordnet die Funktionen den Kapiteln der gelieferten Spezifikation zu. Die dort genannten Maximalziele und Einzeldaten sind nur teilweise erreicht.

| Kapitel | Spielbar | Einschränkungen |
| --- | --- | --- |
| 1 · Spielkern | Landephase über 120 Sekunden, freie Landung als Option, Schnellstart, Commander, Sieg und Niederlage. Mehrere Commander, Kopfgeld und Sudden Death sind einstellbar. | Der primäre Start liegt auf Eos. |
| 2 · Sonnensystem | Zwei gleichzeitig simulierte Welten. Gelände aus einem Kartenschlüssel, vier Hauptbiome und Mond, Asteroid, Gasriese oder Metallwelt. Editor mit Symmetrie, Vorkommen, Einheiten, Wracks und neutralen Objekten. | Zwei Himmelskörper je Gefecht. Die Übersicht komprimiert Radien und Kreisbahnen. Die Startbereiche sind vorgegeben. Dekorative Bäume sind von verwertbaren Hainen getrennt. |
| 3 · Wirtschaft | Metall und Energie fließen laufend. Lager, Engpässe, Bauleistung, Verbrauch, Energiedefizit, Verwertung und Wirtschaftsfaktoren beeinflussen Produktion und Kampf. | Das Modell rechnet in Zehntelsekunden. Dadurch entstehen kleine Rundungsabweichungen. |
| 4 · Bau | Bauplatzprüfung, Extraktoren, Erdwärme, Bauketten, Helfer, Fabriken, Serienaufträge, Sammelpunkte und zwei Technikstufen. | Fabrikhilfe wird einheitlich mit halber Leistung gewertet. |
| 5 · Einheiten | 114 Datensätze einschließlich zweier Rohstoffobjekte in `src/catalog.json`. Bots, Fahrzeuge, Schiffe, Flugzeuge, Orbitaleinheiten, Großgeräte und Gebäude. | 22 gemeinsame Modellfamilien. Manche Spezialfälle teilen Waffenlogik und Animationen. Die Werte sind nicht für jede Einheit einzeln abgeglichen. |
| 6 · Kampf | Vorhalt, Geschosse, Direktfeuer, ballistische Flugbahnen, Flächenschaden, Raketenabwehr, Minen, Bomberanflüge, Haltungen und manuelle Impulswaffe. | Vereinfachte Flug- und Kollisionsmodelle. Waffen und Munition sind teilweise im Blood-Code definiert. |
| 7 · Aufklärung | Sicht je Armee, unbekannte Kontakte, letzte bekannte Gebäude, Sensoren für Minen, Orbit und Unterwasser, Störfelder und Energiegrenzen. | Spezialfälle der Sensorreichweite und der Informationsanzeige sind vereinfacht. LAN-Zuschauer haben volle Sicht. |
| 8 · Steuerung | Kugelbewegung, Wegsuche auf 10.242 Knoten, lokale Ausweichbewegungen, Formationen, Gruppen, Patrouillen, Gebiete, Reparatur, Übernahme, Zweitansicht und Kameramarken. | Verschiedene Umwege können Formationen trennen. Die Wegsuche verteilt hohe Last über mehrere Schritte. |
| 9 · Orbit | Fähre, Sprungtore, Kapselwerfer, Orbitalgefechte, Atomraketen, Abwehr, Triebwerkskollision, Planetenstrahl und Weltenbruch. | Orbitalflug dauert sechs Sekunden, Kapseltransfer fünf. Die dargestellten Flugbahnen dienen der Orientierung. Weltenbruch fasst Laden und Zünden zu 67 Sekunden zusammen. |
| 10 · Modi und KI | Lokal bis zu drei Armeen, getrennte Konten oder gemeinsame Sicht im Team, Sandbox, vier KI-Profile. Kampagne mit 13 Sternen, vier Startflotten, elf Karten, vier Kartenplätzen und zwei Festungen. LAN-Duell, gemeinsam gesteuerte Armee, Koop-Kampagne, Zuschauer, Wiederverbindung, Revanche und saisonale Elo-Wertung. | Die KI nutzt feste Baufolgen und einfache Gefahrenbewertungen. Sie plant keine vollständigen interplanetaren Feldzüge. Der LAN-Server bietet zwei Seiten, einen festen Duellkartensatz und Einladungen. Rangliste und Räume gehen beim Serverneustart verloren. |
| 11 · Architektur | Blood als WebAssembly, Three.js für WebGL 2, lokaler Spielkern oder autoritativer Node-Server mit gefilterten Zustandsänderungen. Zehn Schritte pro Sekunde, 2.000 Plätze einschließlich Baustellen und Wracks, 2.048 Geschosse. | Der Rückblick verwendet Momentaufnahmen im Abstand von etwa einer halben Sekunde für bis zu fünf Minuten. Die Übertragung verwendet Wertänderungen in Blöcken. Ein vollständiges Kurvenarchiv, 10.000 Einheiten, durchgehend 60 FPS und garantierte 200 kB/s je Client sind offen. |
| 12 · Abnahme | Die Tests laufen gegen die kompilierte Simulation, die fertige HTML-Datei sowie den lokalen Server. | Die Prüffälle unten sind wiederholbare Szenarien. Sie garantieren keine identischen Ergebnisse auf jeder Karte. |
| 13 · Offene Werte | Die unten aufgeführten Parameter sind eigene Spielentscheidungen. | Es gab keinen Abgleich mit den Installationsdateien eines anderen Spiels. |

### Eigene Parameter

| Mechanik | Gewählter Wert |
| --- | --- |
| Erdwärme | 1.350 Metall und 1.700 TP |
| Störfeld | 1.800 Metall, 1.300 TP und 1.200 Energie pro Sekunde. Störradius 170, auch für den mobilen Schleier. |
| Commander-Impuls | 6.000 Energie, 8 Sekunden Abklingzeit, Reichweite 145, Schaden 1.200 im Radius 38 |
| Lasertürme | Die kleine Variante dreht mit 180° pro Sekunde und erfasst ein neues Ziel in rund 0,4 Sekunden. Die schweren Varianten drehen mit 90° pro Sekunde und erfassen ein Ziel in rund 1,6 Sekunden. |
| Kontaktmine | 500 Schaden im Radius 22 |
| Metallwelt | Fünf aktive Lichtanker zu je 40.000 Metall und 45 Sekunden Ladezeit. Ein Ankerverlust unterbricht das Laden. Eos ist das einzige Ziel. |
| Kopfgeld | 25 Prozent zusätzliches Einkommen pro Commander-Abschuss |

### Speichern und Rückblick

Über das Partiemenü lässt sich eine lokale Partie mit Kamera, Gruppen, Serienproduktion und angehängten Aufträgen speichern. Die letzten fünf Minuten werden ergänzend in IndexedDB abgelegt, sofern der Browser dies zulässt. Das Uhrsymbol öffnet den Rückblick. Den Regler ziehen oder die Wiedergabetaste drücken. **Live** kehrt zur laufenden Partie zurück. Der Kampagnenfortschritt wird getrennt gespeichert. Im Koop gilt der Stand des Gastgebers. Ein Mehrspielerraum bleibt nur auf dem laufenden Server erhalten.

### Prüffälle der Spezifikation

Die folgenden 13 Fälle sind in `test/game.test.js`, `test/combat.test.js` und `test/rules.test.js` abgedeckt. Bei den Bauwerten gelten 0,11 Sekunden und 145 Energieeinheiten Toleranz gegenüber dem zeitdiskreten Sollwert.

| Nr. | Prüfszenario |
| --- | --- |
| 1 | Ein Baupanzer errichtet einen Doppellaser für 350 Metall in etwa 31,8 Sekunden bei 700 Energie pro Sekunde. |
| 2 | Mit Helfer sinkt die Zeit auf etwa 15,9 Sekunden bei doppeltem Energiebedarf pro Sekunde. |
| 3 | Bei halber Metallversorgung braucht der Einzelbauer etwa 63,6 Sekunden und entsprechend mehr Energie. |
| 4 | Die Botfabrik produziert einen Funken in drei Sekunden und wartet drei Sekunden vor dem nächsten Auftrag. |
| 5 | Bastion besiegt einen Funken. Zwölf Funken umzingeln und zerstören auf Nyx einen isolierten Doppellaser. Ein Teil der Angreifer fällt, ein Teil überlebt. |
| 6 | Der Commander behält nach der ersten Atomrakete 1.610 TP und stirbt an der zweiten. |
| 7 | Die Explosion eines Commanders schont benachbarte Verbündete. |
| 8 | Gleiter und amphibische Bots queren den See, normale Panzer fahren herum. |
| 9 | Radar fällt unter 90 Prozent Energieeffizienz aus und funktioniert nach Wiederherstellung erneut. |
| 10 | Das Wrack des Amboss enthält 400 Metall. |
| 11 | Der Polübergang erfolgt in gleichmäßigen Schritten auf der Kugel. |
| 12 | 500 Bots queren den schmalen Mauerdurchlass und erreichen die andere Seite. |
| 13 | Nach 3.000 weiteren Simulationsschritten lässt sich die frühere Momentaufnahme mitsamt Geschossen identisch wiederherstellen, ohne die laufende Partie zu verändern. |

Weitere Tests prüfen Kampagnenverlauf, Kartengenerator, Befehle, LAN, Mehrparteiengefechte, Planetenwaffen, Offline-Medien und das Verhalten bei gesperrtem Browserspeicher. `test/zoom.test.js` prüft die Mausrad- und Touchpad-Steuerung, die Kameraposition am Planetenrand und den Bildausschnitt in Hoch- und Querformat.
