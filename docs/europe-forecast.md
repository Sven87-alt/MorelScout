# Europäische Saisonorientierung für MorelScout

## Datenbestand

Das maschinenlesbare [Inventar](europe-forecast-audit.json) enthält **16.213 archivierte Einzelzeilen** aus bestehenden CSV-Katalogen, deutschen GBIF-Kacheln und dem neuen weltweiten GBIF-Import. Aufgeschlüsselt sind Katalog, Land, 2°-Zelle, Taxon, Jahr, Genauigkeit des Datums, des Orts und Pilzgruppe. Darunter sind 13.991 Zeilen mit Länderkennung im europäischen Untersuchungsraum. Dubletten, Kandidaten und Lorcheln sind in diesen Inventarzahlen sichtbar. Sie bilden keine Stichprobe unabhängiger Beobachtungen. Die separat dokumentierten 167 SwissFungi-Zellen und ihre 1.902 aggregierten Nachweise sind wegen Überlappung und fehlender Tagesschärfe weder additiv noch Trainingsdaten. Private Nutzereinträge und Live-Community-Meldungen sind im Modellbestand nicht enthalten.

| Geografische Genauigkeit im gesamten Inventar | Archivzeilen |
| --- | ---: |
| Bis 100 m | 4.455 |
| Über 100 m bis 2.000 m | 3.072 |
| Über 2.000 m | 3.679 |
| Unbekannt | 3.539 |
| Bereits regional veröffentlicht | 1.358 |
| Geschützt oder generalisiert | 110 |

Die Datumsklassen unterscheiden Tagesdatum, Monat, Jahr und Intervall bzw. unbekanntes Datum. Regionalkacheln werden im Bericht nur aus geeigneten Koordinaten oder bereits veröffentlichten Regionaldaten abgeleitet. Ungeprüfte und geschützte Zeilen erscheinen ohne Ortsraster. Die Länderprüfung verwendet Natural Earth 1:50 Mio., Version 5.1.2, Public Domain. Sie deckt die ausgewiesenen europäischen Länder, Mikro- und Grenzstaaten im geografischen Ausschnitt 34–83° N und 32° W–60° O ab. Grenzen und Inseln sind im Maßstab generalisiert. [Natural Earth](https://www.naturalearthdata.com/about/terms-of-use/)

## Anzeige im europäischen Ausland

Für die historische Anzeige bleiben **2.091 eindeutige Präsenzmeldungen aus 31 Ländern** mit mindestens Tagesgenauigkeit, veröffentlichungsfähigen Lizenzen samt Urheberbeleg bei CC BY und einer räumlichen Unsicherheit von höchstens 2.000 m. 114 zusätzliche, sonst geeignete Zeilen sind Dubletten. Lorcheln, Becherlinge, taxonomisch nicht zuordenbare Morcheln, ungeprüfte Kandidaten und geschützte Standorte fließen nicht in die Ansicht ein. Die vier Auswertungsgruppen sind Speisemorcheln, Spitzmorcheln, Käppchenmorcheln und Verpeln.

Die Anzeige bündelt die 2°-Zelle des Suchpunkts und ihre acht Nachbarzellen grenzüberschreitend. Pro Monat zählt jede Kombination aus Zelle, Jahr und Pilzgruppe einmal. Ein Monatsprofil erscheint ab Meldungen aus zwei Jahren. Es zeigt beobachtete Fundmonate aus den Jahren 2000 bis 2025 ohne Aussage über die heutige Fundchance. Leere Monate sind kein Nachweis fehlenden Wachstums.

Davon getrennt zeigt die App modellierte Standortbedingungen für heute und sieben Folgetage. Lufttemperatur, Bodentemperatur in 6 cm Tiefe, oberflächennahe Feuchte und der Niederschlag der sieben vorangegangenen Kalendertage werden neben Höhenlage und verfügbaren Vegetationshinweisen angezeigt. Frost und eine Abnahme der Oberflächenfeuchte bei ausbleibendem Regen sind beschreibende Hinweise. Für Deutschland bleibt die vorhandene Wachstumsprognose aktiv. Kartenfunktionen und Gestaltung bleiben erhalten.

## Dokumentation des zurückgestellten Modellversuchs

Der Modellversuch verwendete eine 2°-Zelle und ihre acht Nachbarzellen. Jede Kombination aus Zelle, Jahr und Pilzgruppe zählte gleich. Das kürzeste saisonale Fenster deckte 75 % der gewichteten Präsenzbelege ab, höchstens 20 Wochen. Es erforderte acht Zellenjahre, vier Jahre und zwei Zellen. Die zeitliche Prüfung hält 2023 bis 2025 komplett aus dem Training heraus. Die räumliche Prüfung hält ganze 4°-Blöcke aus dem historischen Training heraus. Eine Testeinheit ist eine Kombination aus Zelle, Jahr, Woche und Pilzgruppe mit beobachteter Präsenz. Verglichen wird mit einem einfachen, auf 13 Wochen gerundeten März-bis-Mai-Fenster auf den jeweils vom regionalen Modell abgedeckten Testeinheiten.

| Test | Gruppe | Einheiten | Mit Regionalfenster | Treffer Regionalfenster | Treffer Vergleichsfenster |
| --- | --- | ---: | ---: | ---: | ---: |
| Zeitlich | Speisemorcheln | 239 | 217 | 159 | 195 |
| Zeitlich | Spitzmorcheln | 26 | 0 | – | – |
| Zeitlich | Käppchenmorcheln | 70 | 42 | 30 | 41 |
| Zeitlich | Verpeln | 108 | 29 | 22 | 29 |
| Räumlich | Speisemorcheln | 178 | 152 | 97 | 135 |
| Räumlich | Spitzmorcheln | 4 | 0 | – | – |
| Räumlich | Käppchenmorcheln | 23 | 5 | 4 | 5 |
| Räumlich | Verpeln | 21 | 0 | – | – |

Das Regionalfenster verbessert die beobachtete Trefferabdeckung in diesen Tests nicht. Der Modellversuch läuft nur als reproduzierbare Rückprüfung und wird in der App nicht als Prognose angezeigt. Weitere Modellentwicklung ist zurückgestellt. Die Präsenzdaten enthalten weder systematische Suchstunden noch verlässlich dokumentierte Negativbeobachtungen. Aus ihnen lassen sich keine Fundwahrscheinlichkeit, Spezifität, Rückschlüsse auf ausgebliebene Fruchtkörper oder kausale Wetterschwellen ableiten. Höheneffekte, phänologische Effekte und Wetterregeln sind für Europa nicht validiert. Der kostenlose Open-Meteo-Archivabruf wurde in der Testumgebung am Netzwerk mit HTTP 403 blockiert. Die Live-Ansicht verwendet dieselbe Open-Meteo-Schnittstelle und denselben Cache wie die bestehende Anwendung. Es gibt keine neuen kostenpflichtigen Dienste.

Zum Reproduzieren die [Natural-Earth-Geometrie der dokumentierten Version](https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson/ne_50m_admin_0_countries.geojson) herunterladen und `python3 scripts/build-europe-forecast.py --boundaries <GeoJSON-Pfad>` ausführen. Die App lädt den erzeugten Datensatz in der vorhandenen Saisonansicht. Die Europa-Ansicht baut auf PR #50 auf und ist keine Voraussetzung für die Veröffentlichung des GBIF-Imports in PR #49.

Die verwendete Natural-Earth-Datei hat SHA-256 `3e458fc036ad0a66411f2c1e6cac49c5d7bfb81cb1123bc513b22511a2b7fdeb`. Im Chromium-Smoke-Test öffneten sich Radar und Saisonansicht für Deutschland, die Schweiz, Island und einen außereuropäischen Kontrollpunkt. Der Test blockierte externe Dienste. Wetterlogik und fehlende Werte wurden separat mit synthetischen Modellreihen geprüft.
