# Brandenburg-Kataster – Diagnose zu Gewässern und Auwald

## Bestand und Fehlerursache

Der ausgelieferte Export `brandenburg-20261129-144505` enthält **7.817 amtliche Auwaldobjekte** vom LfU. Der Prüflauf bestätigte ihre Zuordnung zum richtigen Katastertyp, gültige WGS84-Polygone und die Kachelzuordnung. Der Importbericht nennt 76 Geometriereparaturen im gesamten Paket sowie null verworfene und null fehlende Geometrien. Die gespeicherten Auwaldobjekte verteilen sich auf **7.374 mit 91E0** und **443 mit 91F0**. Der gelieferte Export enthält keine separat codierten 91E0-Subtypen und keine Gewässer- oder Grabenmerkmale. Ob die Originalschicht zusätzliche Subtypfelder enthält, ist anhand dieses Exports nicht feststellbar. Die Abdeckung ist durch die amtliche Landesgrenze und den Geofabrik-Ausschnitt begrenzt. [Originalprüfbericht](Pruefbericht.md)

Ohne Art- oder Eignungsfilter erscheinen alle amtlichen Auwaldobjekte im jeweiligen Suchradius. In sämtlichen geprüften Radien bewertet der Brandenburger Export die amtlichen Auwaldtreffer mit dem bestehenden Auwaldhinweis für Speisemorcheln. Deshalb bleiben sie bei „Alle Morchelarten“ ab „Bedingt geeignet“ sichtbar. Bei „Alle Morchelarten“ ab „Gut geeignet“ sowie bei Käppchen- oder Spitzmorchel ab „Bedingt geeignet“ sinkt der sichtbare amtliche Auwaldtrefferbestand in diesen Suchläufen jeweils auf **0**. Die Suchoberfläche weist jetzt auf solche ausgeblendeten Auwaldtreffer hin. Die Filtergrenzen und Bewertungsregeln blieben erhalten.

## Test der ausgelieferten Daten ohne Overpass

Die Zahlen geben eindeutige Objekte im Suchkreis vor der Arten-/Eignungsfilterung an. Die Quellen sind in den Spalten angegeben. Der Zähler für potenzielle Auwaldstandorte und die Zahl der gespeicherten Gewässermerkmale waren in allen folgenden Zeilen null. „Teilweise“ bezeichnet eine Überschreitung der Regionsgrenze, unabhängig von Kartierungslücken innerhalb der Region.

| Prüfort | Radius | Abdeckung | Streuobst OSM | Sonstiges Obst OSM | Amtlicher Auwald LfU | Nadelwald/Wiese OSM |
| --- | ---: | --- | ---: | ---: | ---: | ---: |
| Lübbenau | 5 km | voll | 1 | 0 | 155 | 4 |
| Lübbenau | 10 km | voll | 10 | 3 | 360 | 34 |
| Lübbenau | 25 km | voll | 54 | 33 | 773 | 168 |
| Spreewald (Burg) | 5 km | voll | 11 | 4 | 44 | 4 |
| Spreewald (Burg) | 10 km | voll | 22 | 8 | 251 | 19 |
| Spreewald (Burg) | 25 km | voll | 46 | 38 | 595 | 146 |
| Schlepzig | 5 km | voll | 2 | 0 | 115 | 16 |
| Schlepzig | 10 km | voll | 4 | 0 | 132 | 74 |
| Schlepzig | 25 km | voll | 29 | 11 | 849 | 215 |
| Spree bei Lübben | 5 km | voll | 4 | 0 | 67 | 30 |
| Spree bei Lübben | 10 km | voll | 8 | 1 | 233 | 62 |
| Spree bei Lübben | 25 km | voll | 49 | 25 | 903 | 201 |
| Oder bei Frankfurt | 5 km | teilweise | 0 | 10 | 83 | 0 |
| Oder bei Frankfurt | 10 km | teilweise | 0 | 25 | 159 | 0 |
| Oder bei Frankfurt | 25 km | teilweise | 0 | 34 | 514 | 6 |
| Oderbruch (Letschin) | 5 km | voll | 0 | 1 | 2 | 0 |
| Oderbruch (Letschin) | 10 km | teilweise | 0 | 3 | 69 | 0 |
| Oderbruch (Letschin) | 25 km | teilweise | 0 | 26 | 361 | 1 |

Die Testpunkte sind im Skript festgelegt. Spree und Oder wurden an je einem Referenzpunkt bei Lübben und Frankfurt (Oder) geprüft. Das Ergebnis lässt sich mit `node scripts/verify-brandenburg-radar.mjs` reproduzieren. Das Skript liefert zusätzlich die konkreten Zahlen je Datenquelle und Filter. Chromium bestätigte für Lübbenau bei 5 km den Filterhinweis auf 155 ausgeblendete amtliche Auwaldobjekte. Nach Zurücksetzen der Filter zeigte das Radar erneut 160 Gesamttreffer. Der Karlsruher Bestand wurde nicht neu importiert.

## Nächster lokaler Windows-Import

`Habitatkataster-Brandenburg-importieren.cmd` übernimmt künftig die kartierten Wasserflächen und OSM-Wasserwege aus dem bestehenden Geofabrik-Auszug. Dazu gehören erfasste Flüsse, Bäche, Altarme, Kanäle, Gräben und Entwässerungsgräben. Das lokale GeoPackage `osm-water.gpkg` hält die ausgewerteten Originalobjekte für die Nachprüfung vor. Im Radar-Paket stehen nur die resultierenden Nähemerkmale an den Habitatflächen. Es wird keine zusätzliche Gewässerdatei pro Suche geladen.

Gewässernähe verwendet weiterhin die vorhandenen Abstände von 250 m für Gewässer und 120 m für Gräben. Amtlich kartierte Biotope bleiben eine eigene LfU-Kategorie. Nur ausdrücklich als Laub- oder Mischwald kartierte OSM-Polygone mit einem gespeicherten Gewässernachweis werden zusätzlich als **potenzielle Auwaldstandorte** erfasst. Die Originalwaldumrisse bleiben die Grundlage. Gewässerobjekte erhalten keine Habitatmarker. Ein OSM-Hinweis auf Überflutung bleibt als potenzielles Merkmal getrennt von amtlichen Nachweisen.

Der Geofabrik-Download war aus der Cloud weiterhin mit CONNECT 403 blockiert. Der erweiterte Import wurde deshalb mit temporären Testdaten geprüft. Er wurde noch nicht mit dem echten Brandenburg-Auszug ausgeführt. Die veröffentlichten Katasterkacheln wurden nicht verändert. Amtliche Überschwemmungsgebiete sind eine separate Quelle und in diesem Stand nicht eingespielt. [Amtliche Hochwasserdaten](https://umweltdaten.brandenburg.de/de/open-data/wasser)

Quellen und Lizenzpflichten: OSM/Geofabrik einschließlich Wassergeometrien und abgeleiteten Nähemerkmalen unter **ODbL 1.0** mit Namensnennung und Weitergabepflichten, LfU-Biotopdaten und BKG-Grenze unter **DL-DE-BY 2.0** mit den jeweiligen Quellenvermerken. [OSM-Lizenz](https://www.openstreetmap.org/copyright) · [Quellen des Brandenburg-Katasters](../../WINDOWS-BRANDENBURG-IMPORT.md)
