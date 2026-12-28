# Sakura Overdrive · Multiplayer-Plan

## Was bereits funktioniert

Jede Fahrt läuft lokal. Die Physik rechnet in festen Schritten von 1/120 s. `dist/replay.js` speichert die beste Kitsune-Fahrt als Folge von Position, Ausrichtung, Geschwindigkeit, Lenkung und Lichtsignalen. Der Geist kollidiert nicht. Er kann weder Kontrolltore auslösen noch Credits verdienen. Die Seite verschickt keine Spielstände. Andere Spieler können sich noch nicht verbinden.

## 1. Zeitduelle mit Geistern

- Die lokale Aufzeichnung um Versionsnummern für Karte und Physik, Strecken-ID, Ausstattung und eine serverseitig festgelegte Startzeit ergänzen.
- Einladungen für einzelne Zeitduelle anbieten. Nur freiwillig freigegebene Fahrten hochladen. Den lokalen Geist separat behalten.
- Eingabeprotokolle zur Prüfung verwenden. Den Positionsstrom nur zur Darstellung nutzen. Bei einem Kartenwechsel keine veralteten Zeiten in dieselbe Rangliste aufnehmen.
- Abnahme: Ein zweiter Browser sieht den freigegebenen Geist zum gleichen Startzeitpunkt. Entfernen einer Freigabe und Offline-Fahren funktionieren.

## 2. Private Treffen mit zwei bis vier Autos

- Eine separate zustandsbehaftete Rauminstanz pro Lobby betreiben. Clients verbinden sich über WSS. Der Server prüft Mitgliedschaft und Kapazität und verteilt kurze, widerrufbare Einladungscodes.
- Die Welt erst freigeben, wenn Karte, Fahrzeugdaten und Physikversion zusammenpassen. Uhrzeit, Jahreszeit und Startpositionen synchronisieren. Für die erste Version Kollisionen zwischen Spielern ausschalten.
- Eingaben mit Sequenznummern bei 30 Hz bündeln. Der Server rechnet je Paket vier Physikschritte und veröffentlicht rund 15–20 Zustände pro Sekunde. Den eigenen Wagen lokal vorhersagen. Abweichungen nach Bestätigung glätten. Andere Wagen aus einem ungefähr 100 ms langen Puffer interpolieren.
- Abnahme: Drei weitere Autos fahren bei 100 ms Laufzeit und gelegentlichem Paketverlust ohne dauerhafte Positionssprünge. Verbindungsabbruch, erneuter Beitritt und Lobby-Auflösung sind getestet.

## 3. Rennen, Rallye und Verfolgung

- Gemeinsame Startampel, sequentielle Torprüfung, Zieleinlauf und Driftwertung vom Server bestätigen lassen. Nur der Server darf Online-Credits gutschreiben oder Fahrzeuge kaufen. Lokale Spielstände bleiben vom Wettbewerb getrennt.
- Rallye mit versetzten Starts und geteilten Zwischenzeiten, danach Rundkurs mit Geisterkollisionen und kooperative Flucht. Erst nach Netzwerktests echte Fahrzeugkontakte einschalten.
- Abnahme: Falsche Tore und doppelte Ergebnismeldungen bringen keine Belohnung. Abbruch, Reconnect, gleichzeitige Zieleinfahrt und unpassende Tuningklassen sind abgedeckt.

## Betrieb und Privatsphäre

Für echte Sitzungen braucht es einen Multiplayer-Server mit persistenten Räumen, Identitäten und einer Datenbank, die der aktuelle statische Build nicht enthält. Vor der Freischaltung Nutzungsgrenzen und Löschfristen festlegen, Eingaben begrenzen und Fehler sichtbar melden. Keine öffentlichen Profile, Chats oder GPS-Daten für den ersten Test. Die bestehende private Website bleibt bis zu einer getrennten Freigabe privat.
