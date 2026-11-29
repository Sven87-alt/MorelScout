# Brandenburg-Kataster unter Windows

## Import starten

1. Entpacke den aktuellen MorelScout-Branch in einen beschreibbaren Ordner. Die vorhandene QGIS-LTR-Installation im Standardordner genügt. Plane mindestens **12 GiB** freien Speicher auf dem Laufwerk des Projektordners ein.
2. Doppelklicke auf **`Habitatkataster-Brandenburg-importieren.cmd`**. Die Datei startet die vorhandene Windows-Importkette mit der Region Brandenburg. Sie lädt Geofabrik-PBF und Prüfsumme, LfU-Biotopdaten und die BKG-Landesgrenze und validiert das daraus erzeugte Kachelpaket.
3. Öffne nach erfolgreichem Abschluss den neuesten Ordner `habitat-import-output/brandenburg-…`. Darin liegen `habitat-data-brandenburg`, `Pruefbericht.md` und `Pruefbericht.json`. Eine fehlgeschlagene Prüfung lässt frühere Pakete bestehen.
4. Kopiere den ganzen Ordner **`habitat-data-brandenburg`** in den Projektordner. Der bisherige Ordner `habitat-data` für Karlsruhe bleibt an seinem Platz. Das Radar kennt beide Pfade. Veröffentliche Manifest und Kacheln zusammen. Die Rohdownloads und Zwischenprodukte gehören nicht auf GitHub Pages.

Geofabrik listete beim Abruf rund **284 MB** für den PBF-Auszug Brandenburg mit Berlin. Das BKG-Verzeichnis listete rund **67 MB** für das deutschlandweite VG250-GeoPackage-Archiv. Der LfU-Download kommt hinzu. Seine tatsächliche Größe, die Größe der erzeugten Kacheln und den Speicherbedarf der Ausgabe dokumentiert der lokale Lauf. Die 12 GiB sind ein konservativer Planungswert. Für GitHub Pages gilt das Limit von 1 GB für die gesamte Website einschließlich beider Pakete und der vorhandenen Medien. [Geofabrik](https://download.geofabrik.de/europe/germany/brandenburg.html) · [BKG-Downloadverzeichnis](https://daten.gdz.bkg.bund.de/produkte/vg/vg250_ebenen_0101/aktuell/) · [GitHub Pages Limits](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits)

## Auswahl, Datenqualität und Nutzungsrechte

- **OSM / Geofabrik.** Explizit als Streuobst getaggte Polygone bilden eine eigene Kategorie. Andere `landuse=orchard`-Flächen erscheinen als sonstige Obstflächen. Nadelwald-Wiesen-Übergänge verwenden denselben 50-m-Suchabstand wie Karlsruhe. Explizite Überflutungshinweise aus dem OSM-Wald bleiben potenzielle Auwaldstandorte. ODbL 1.0 erlaubt auch kommerzielle Nutzung unter ihren Bedingungen. Namensnennung und die Weitergabepflichten für die abgeleitete Datenbank gelten bei Veröffentlichung. [OSM-Lizenz](https://www.openstreetmap.org/copyright)
- **LfU Brandenburg.** Amtliche Flächenbiotope mit 91E0 bzw. 91F0 werden übernommen. Die 91E0-Subtypen B/C/D bleiben erhalten, auch wenn der Subtyp als 1/2/3 getrennt gespeichert ist. Amtliche Obstbestände werden anhand der Biotoptypcodes 07170–07174 in Streuobst und sonstiges Obst getrennt. Vorhandene Benennungen, ausgewählte Standort- und Schutzattribute bleiben als Quellenangaben im Paket. Die Metadaten nennen **DL-DE-BY 2.0**, die kommerzielle Nutzung und Weiterveröffentlichung mit Namensnennung und Kennzeichnung von Änderungen zulässt. Das Paket nennt das Landesamt für Umwelt Brandenburg und verlinkt die Quelle. [Produktmetadaten](https://geobroker.geobasis-bb.de/gbss.php?MODE=GetProductInformation&PRODUCTID=A061BB02-70AC-4422-BB58-4A49F585D7F2) · [Biotoptypenliste](https://lfu.brandenburg.de/sixcms/media.php/9/Biotopliste-Brandenburg-2025.pdf) · [Lebensraumtypen](https://lfu.brandenburg.de/lfu/de/aufgaben/natur/biotopschutz/lebensraumtypen/) · [DL-DE-BY 2.0](https://www.govdata.de/dl-de/by-2-0)
- **Landesgrenze.** VG250 (BKG, Landesschlüssel 12) schneidet Berlin aus dem Geofabrik-Auszug heraus. Das Paket enthält die gemeinsame Abdeckung und die Quellenangabe für die aufbereitete Grenze. Der BKG-Vermerk und die Lizenz sind bei Weiterverwendung anzugeben. Die generalisierte VG250-Grenze eignet sich für die regionale Zuordnung und enthält keine parzellenscharfen Rechtsgrenzen. [BKG-Produkt und Lizenzvermerk](https://gdz.bkg.bund.de/index.php/default/open-data/verwaltungsgebiete-1-250-000-stand-01-01-vg250-01-01.html)

Der Importbericht unterscheidet reparierte, verworfene und fehlende Geometrien. Die JSON-Version nennt verworfene IDs. Quellen können dieselbe reale Fläche kartieren. Die Kategorienzahlen sind daher Objektzahlen je Quelle. Die Sichtbarkeit eines Habitats bestätigt weder Zugang noch Sammelerlaubnis. Fehlende Schutzangaben gelten als unbekannt. Kartierung und geprüfte räumliche Abdeckung sind getrennt. Die LfU-Kartierung ist örtlich selektiv. Bei grenzüberschreitenden Radien zeigt das Radar Katastertreffer als Teilabdeckung und verwendet seine bestehende Ergänzungssuche.

## Prüfung mit lokalen Originaldaten

Führe im Radar je eine Suche für **Lübbenau**, **Burg (Spreewald)**, **Letschin (Oderbruch)** und **Werder (Havel)** mit 5, 10 und 25 km durch. Die Ergebnisse und der ausgewiesene Abdeckungsstatus sollen sich beim Öffnen eines gespeicherten Umrisses nachvollziehen lassen. Prüfe anschließend eine Suche im Karlsruher Kataster. Mit Node.js lässt sich dieselbe Kachel- und Radiuslogik reproduzierbar ausführen:

```text
node scripts/verify-brandenburg-radar.mjs habitat-data-brandenburg
```

Der Lauf schreibt für jeden Referenzpunkt und Radius eine JSON-Zeile mit Abdeckung und Objektzahlen. Der normale Windows-Import benötigt Node.js nicht. Die echten Geofabrik-, LfU- und BKG-Downloads waren aus Codex Cloud per CONNECT 403 blockiert. Zahlen für Originaldaten werden erst durch den lokalen Lauf erzeugt.
