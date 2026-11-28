# Morchelradar 0.3

Eigenständige statische Testversion, kein Build und keine API-Schlüssel erforderlich.

## Lokal testen
Im Ordner mit index.html einen lokalen Webserver starten, zum Beispiel `python -m http.server 8000`, dann http://localhost:8000 öffnen. Nicht per Doppelklick auf index.html testen: GPS und Service Worker benötigen einen sicheren Kontext (localhost oder HTTPS). Internet ist für Leaflet, Kartenkacheln, Suche und Wetter nötig. Die App-Oberfläche und lokale Einträge sind nach erstem Besuch grundsätzlich offline erreichbar; Karte, Suche und Wetter sind nicht offline verfügbar. Installierbarkeit hängt vom Browser ab.

## GitHub Pages
1. ZIP entpacken. Auf github.com anmelden und über New repository ein öffentliches Repository `morchelradar` erstellen.
2. Unter Add file → Upload files **den Inhalt** des entpackten Ordners hochladen, sodass index.html direkt im Repository liegt. Commit changes wählen.
3. Settings → Pages öffnen. Unter Build and deployment bei Source „Deploy from a branch“, dann Branch `main` und Ordner `/(root)` wählen und speichern.
4. Nach dem Deployment die unter Settings → Pages angezeigte HTTPS-Adresse öffnen, üblicherweise https://BENUTZERNAME.github.io/morchelradar/ . GPS-Zugriff bei Nachfrage erlauben. Zur Installation das Browser-Menü „App installieren“ bzw. auf iPhone/iPad „Zum Home-Bildschirm“ nutzen, soweit verfügbar.
5. Änderungen durch erneutes Hochladen und Commit veröffentlichen; die Aktualisierung kann etwas dauern. Die App im Browser neu laden.

## Datenschutz und Grenzen
Funde liegen unverschlüsselt im lokalen Browser-Speicher des jeweiligen Ursprungs und sind weder synchronisiert noch vor anderen Gerätenutzern geschützt. Browserdaten löschen entfernt sie; JSON-Export regelmäßig sichern. Beim Import werden gleiche IDs ersetzt. Suchbegriffe und die gewählten Koordinaten werden zur Suche bzw. Wetterabfrage an Open-Meteo übertragen. Beim Laden der Karte erhält der Kacheldienst Kartenbereich und IP-Adresse; Leaflet wird über unpkg geladen. GPS wird nur auf Knopfdruck angefragt. Vor öffentlichem Betrieb sind Datenschutzhinweise, Dienstbedingungen, Nutzungsgrenzen, rechtliche Prüfung und ggf. geeignete kommerzielle Dienste notwendig. GitHub Pages veröffentlicht den Quellcode und die Seite bei einem öffentlichen Repository; private Funddaten werden nicht ins Repository geschrieben.

Das Radar ist eine rein illustrative, nicht validierte Wetterregel und weder Habitatkarte noch Fundwahrscheinlichkeit. Keine Bestimmung oder Verzehrfreigabe. Open-Meteo-Daten sind modellbasiert. Dienste und Kacheln benötigen Internet. Die App ist eine Testversion, ohne Werbung, Kauf oder Abo.
