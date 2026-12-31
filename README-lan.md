# Aphelion im lokalen Netzwerk

Der Spielserver läuft mit Node.js 24. Alle Mitspieler öffnen die vom Server gelieferte Seite im Browser. Per Doppelklick auf die HTML-Datei stehen die lokalen Spielmodi zur Verfügung.

## Auf einem Computer testen

Das Quellcodepaket entpacken und ein Terminal im Ordner mit `package.json` öffnen. Die erste Installation der Abhängigkeiten benötigt Netzwerkzugriff. Der kompilierte Blood-Kern in `public/game.wasm` ist enthalten.

```sh
npm ci
npm run build
npm run server
```

[Aphelion öffnen](http://127.0.0.1:3100). Für den zweiten Spieler ein separates Browserfenster mit derselben Adresse öffnen. Zum Beenden des Servers im Terminal Strg + C drücken.

## Mit anderen Geräten spielen

Der Server lauscht standardmäßig auf dem eigenen Rechner. Für ein vertrauenswürdiges lokales Netzwerk statt des letzten Befehls die LAN-Adresse des Rechners angeben. Im Beispiel hat der Rechner die Adresse 192.168.1.23. Unter Windows lässt sich die eigene IPv4-Adresse mit `ipconfig` ermitteln.

**Windows PowerShell**

```powershell
$env:HOST = "192.168.1.23"
npm run server
```

**Linux und macOS**

```sh
HOST=192.168.1.23 npm run server
```

Alle Spieler öffnen die passende Adresse, zum Beispiel `http://192.168.1.23:3100/`. Der Port lässt sich über die Umgebungsvariable `PORT` ändern. Eine eventuell erforderliche Firewall-Freigabe auf das private Netzwerk beschränken. HTTP überträgt die Sitzung unverschlüsselt. Den Server deshalb im vertrauenswürdigen LAN betreiben und keine Portweiterleitung ins Internet einrichten.

## Einladungen und Spielablauf

1. Im Partiemenü **Mehrspieler** öffnen und **Raum erstellen** wählen.
2. Den zwölfstelligen **Raum**-Code an den Gegner geben. Er trägt ihn in **Einladungscode** ein und wählt **Beitreten**.
3. Über den eigenen Code **Verbündete** können bis zu drei weitere Personen mit **Gemeinsam spielen** dieselbe Armee wie der Gastgeber steuern. Alle teilen das Konto und können dieselben Einheiten befehligen.
4. Über den Code **Zuschauer** lassen sich mit **Zuschauen** bis zu acht Beobachter mit voller Sicht und ohne Befehlsrechte einladen. Diesen Code nur Personen geben, die beide Seiten sehen dürfen.

Die Partie beginnt auf Eos und Nyx, sobald beide Seiten besetzt sind. Sie läuft auch bei offenen Menüs weiter. Die Simulation wartet, wenn eine Seite 15 Sekunden lang keine Verbindung mehr hat. Bei einer kurzen Unterbrechung versucht der Browser selbstständig, die Verbindung wiederherzustellen. Nach einem Neuladen im selben Tab unter **Mehrspieler** den ursprünglich verwendeten Code eingeben und **Wiederverbinden** wählen. Das funktioniert, solange der Tab den Sitzungsschlüssel behalten hat. Das Schließen des Tabs oder gesperrter Sitzungsspeicher kann die Wiederverbindung nach dem Neuladen verhindern.

Räume bleiben nach der letzten Aktivität 15 Minuten im Arbeitsspeicher erhalten. Ein Neustart des Servers beendet alle Partien. Die Spielersuche läuft über Einladungen. Die LAN-Rangliste gilt nur für den laufenden Server.

## Übertragung und Prüfung

Der Server führt die Blood-Simulation zehnmal pro Sekunde aus. Er prüft Befehle und entfernt verdeckte Einheiten und gegnerische Befehlsdaten aus der persönlichen Ansicht. Der Browser bestätigt die zuletzt erhaltene Ansicht. Ab dann überträgt der Server geänderte 32-Bit-Werte in Blöcken und komprimiert sie mit gzip, sofern der Browser es unterstützt. Eine fehlende oder veraltete Bestätigung führt zu einer neuen vollständigen Ansicht. Eine separat bestätigte Befehlsnummer verhindert, dass eine wiederholte Übertragung denselben Bauauftrag zweimal ausführt.

Bei großen Datenpaketen sinkt die Häufigkeit der Browserabrufe. Ziel sind im laufenden Spiel unter 200 kB/s pro Verbindung. Vollständige Ansichten, viele gleichzeitige Befehle und der erste Download der HTML-Datei können darüber liegen. Das ist keine garantierte Bandbreitengrenze.

```sh
node --test test/network.test.js
```

## Gewertetes Duell und Revanche

Partien sind standardmäßig ungewertet. Für ein Duell aktivieren beide Spieler vor dem Erstellen oder Beitreten **Gewertetes 1 gegen 1** und geben unterschiedliche Kürzel mit 2 bis 18 Zeichen ein. Erlaubt sind Buchstaben, Ziffern, Bindestrich und Unterstrich. Gespielt wird auf der festen Karte Eos und Nyx ohne Verbündete. Bei einem Verbindungsabbruch greift die normale Wartefrist. Nur abgeschlossene Duelle zählen.

Nach dem Gefecht über **Raum** die eigene Wertung ansehen. Wenn beide Spieler **Revanche anfragen** wählen und die Ansicht geöffnet lassen, startet im selben Raum ein neues Duell. Die **LAN-Rangliste** zeigt die 20 besten Kürzel des aktuellen Kalenderquartals nach UTC. Der Startwert beträgt 1.000 Elo mit K-Faktor 32. Ein Unentschieden zählt als halber Punkt.

Kürzel, Elo, Siege und Anzahl der Partien sind auf diesem Server sichtbar. Der Browser speichert einen zufälligen Schlüssel lokal, um dasselbe Kürzel wiederzuverwenden. Bei gesperrtem Browserspeicher bleibt der Schlüssel nur im Tab. Die Rangliste und die Zuordnung der Kürzel liegen im Arbeitsspeicher des Servers. Ein Serverneustart löscht beides. Die Wertung ist für private Spielrunden gedacht.

## Sternenfeldzug gemeinsam spielen

Der Gastgeber öffnet den Sternenfeldzug über den Spielserver, erkundet ein benachbartes System und wählt für diesen Einsatz den Koop-Start. Im Mehrspielerfenster den Code **Verbündete** an ein bis drei Mitspieler weitergeben. Sie öffnen **Mehrspieler**, tragen den Code ein und wählen **Gemeinsam spielen**. Der Raumcode des Gastgebers dient ihm in diesem Modus zur Wiederverbindung. Für Beobachter gibt es einen getrennten Zuschauercode.

Sobald der Gastgeber und mindestens ein Verbündeter verbunden sind, läuft der Einsatz gegen die KI. Alle Mitspieler steuern dieselbe Armee mit einem Commander, gemeinsamer Sicht, denselben Technikkarten und einem gemeinsamen Rohstoffkonto. Verlässt der Gastgeber oder der letzte Verbündete die Partie, wartet die Simulation nach der üblichen Verbindungsfrist. Die Wertung bleibt ausgeschaltet.

Der Server erzeugt das System und die Karteneffekte aus den geprüften Einsatzdaten. Den Verlauf des Feldzugs speichert der Browser des Gastgebers. Dort wird nach dem Sieg die nächste Technik gewählt. Für den nächsten gemeinsamen Einsatz öffnet der Gastgeber einen neuen Koop-Raum und verteilt dessen neuen Verbündetencode.
