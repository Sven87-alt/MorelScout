# MorelScout-Habitatkataster unter Windows erstellen

Die Startdatei lädt die Daten für den **Regierungsbezirk Karlsruhe**, bereitet die Flächen lokal auf und schreibt ein geprüftes MorelScout-Paket. Du brauchst ein 64-Bit-Windows, Internetzugang und das kostenlose QGIS LTR. Es wird kein Konto oder API-Schlüssel benötigt.

## 1. Einmalig vorbereiten

1. Lade den **eigenständigen Windows-Installer für QGIS LTR (64 Bit)** herunter. Installiere QGIS im angebotenen Standardordner. Ein separates Python, GDAL oder eine Kommandozeile sind für den Karlsruhe-Import nicht erforderlich. [QGIS-Download](https://qgis.org/download/)
2. Lade das MorelScout-Repository auf GitHub auf dem Branch `feature/habitat-catalog` über **Code → Download ZIP** herunter. Nach dem Merge kannst du dafür den Hauptbranch verwenden. Entpacke das ZIP im Explorer über **Alle extrahieren** in einen beschreibbaren Ordner, z. B. unter **Dokumente**. [MorelScout](https://github.com/Sven87-alt/MorelScout/tree/feature/habitat-catalog)
3. Prüfe, dass auf dem Laufwerk dieses Ordners nach der QGIS-Installation mindestens **8 GiB** frei sind. Lies die Hinweise der FVA vor dem Start. [FVA Open Data und Downloadbedingungen](https://www.fva-bw.de/daten-tools/geodaten/open-data)

## 2. Karlsruhe importieren

1. Öffne den entpackten Ordner und doppelklicke auf **Habitatkataster-importieren.cmd**. Wenn der Explorer Dateiendungen ausblendet, heißt die Datei **Habitatkataster-importieren** und hat den Typ „Windows-Batchdatei“.
2. Lies den Lizenzhinweis im Fenster. Gib `j` ein und drücke die Eingabetaste, wenn du die FVA-Bedingungen akzeptierst. Danach lädt das Skript den Geofabrik-Extrakt, dessen Gebietsgrenze und das FVA-GeoPackage-Archiv herunter. Je nach Internetzugang und Rechner kann die Verarbeitung eine Weile dauern. Lass das Fenster geöffnet.
3. Sobald **„Import abgeschlossen“** erscheint, öffne im Explorer `habitat-import-output`. Der neueste Ordner beginnt mit `karlsruhe-`. Darin findest du **Pruefbericht.md**, **Pruefbericht.json** und **habitat-data**. Der Bericht zeigt Flächenzahlen getrennt nach Kategorie, die Datenquellen, Abrufdaten und Dateigrößen. Eine unterbrochene Verarbeitung erzeugt keinen neuen freigegebenen Export.
4. Wenn etwas fehlschlägt, lies die Meldung oberhalb des Pausenhinweises. Bei „QGIS wurde nicht gefunden“ prüfe den Standardinstallationsordner. Bei einem abgebrochenen Download starte die Datei erneut. Das Skript verwendet einen vollständig heruntergeladenen OSM-Auszug nur weiter, wenn Länge und aktuelle Geofabrik-MD5 passen. Der gespeicherte FVA-Download wird wiederverwendet. Für einen neuen WBK-Stand kannst du `fva_wbk.zip` im Unterordner `downloads` löschen und den Import erneut ausführen.

## 3. Geprüftes Paket im Radar verwenden

Kopiere aus dem Exportordner **nur den vollständigen Ordner** `habitat-data` in den MorelScout-Projektordner. Setze in **config.js** den Wert `habitatCatalogUrl` auf `'./habitat-data/manifest.json'`. Der Ordner `downloads` und die Zwischenprodukte bleiben auf deinem Rechner. Prüfe Quellenangaben und Größenbericht, bevor du das abgeleitete Paket veröffentlichst. Die Startdatei lädt keine Daten zu GitHub hoch.

Das Radar lädt bei vollständiger Abdeckung nur die relevanten Kacheln. Reicht der Suchradius über den Geofabrik-Ausschnitt hinaus, greift die bisherige Suche. Du kannst die technische Aktivierung auch gemeinsam mit dem Paket in einem späteren Commit vornehmen.

## Download- und Speicherbedarf

| Eingabe | Veröffentlichte Downloadgröße |
| --- | ---: |
| Geofabrik Regierungsbezirk Karlsruhe | rund 148 MB |
| FVA Waldbiotopkartierung Baden-Württemberg (GeoPackage-ZIP) | rund 169 MB |
| Geofabrik Deutschland als spätere Option | rund 4,6 GB |

Karlsruhe benötigt ausgehend von diesen Angaben **rund 317 MB Download**. Die Grenze und die Prüfsumme sind klein. Die Größen ändern sich mit dem Datenstand. Die 8 GiB für Karlsruhe und 60 GiB für den Deutschland-Modus sind konservative Planungswerte für Downloads, entpackte GeoPackages, temporäre GDAL-Daten und Ausgabe. Der Platz wird vor dem Download geprüft. Die tatsächliche Arbeits- und Paketgröße muss der erste reale Import zeigen. [Geofabrik Karlsruhe](https://download.geofabrik.de/europe/germany/baden-wuerttemberg/karlsruhe-regbez.html) · [Geofabrik Deutschland](https://download.geofabrik.de/europe/germany/) · [FVA Open Data](https://www.fva-bw.de/daten-tools/geodaten/open-data)

**GitHub Pages** begrenzt die veröffentlichte Website auf 1 GB. Der Prüfbericht misst das Paket und warnt ab 800 MB, damit Platz für App, Fotos und weitere Paketversionen berücksichtigt werden kann. Das Warnlimit ist eine Reserve. Vor der Veröffentlichung zählt die Summe aller ausgelieferten Dateien. Lade die PBF- und ZIP-Originale nicht zur Website hoch. [GitHub Pages Limits](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits)

## Einordnung und Lizenz

| Klasse | Auswahl |
| --- | --- |
| Kartiertes Streuobst | OSM-Polygone mit `landuse=orchard` und `orchard=meadow_orchard`. Allgemein kartierte Obstanlagen ohne den zweiten Tag bleiben außerhalb dieser Klasse. |
| Amtlich kartiertes Biotop mit Auwald-LRT | FVA-Waldbiotopkartierung mit `FFHT_CODE_NR` 91E0 oder 91F0, auch mit Stern als Suffix. Teile derselben Biotopnummer und desselben Codes werden zusammengeführt. Die Geometrie zeigt das kartierte Biotop, der LRT kann nur einen Teil davon einnehmen. |
| Potenzieller Auwaldstandort | OSM-Wald mit explizitem `flood_prone=yes`. Ein solcher Hinweis ist keine amtliche Bestätigung. Überschneidungen mit amtlichen Biotopen sind möglich. |
| Nadelwald an Wiese | Explizit als Nadelwald kartierte Fläche innerhalb des bestehenden 50-m-Suchabstands zu einer kartierten Wiesengrenze. Der Umriss bildet einen abgeleiteten Suchbereich. |

Die Flächen stammen aus den genannten Quellen. Fehlende Flächen und Attribute können Erfassungslücken sein. Die Sortierung verändert keine bisherigen Erfahrungs- oder Punktregeln. Das Skript prüft Polygonumrisse, Quellenverweise, Kachelabdeckung, mehrfache Einträge, Flächenzahlen und die Größen. Diese Prüfung ersetzt keine Geländekartierung.

OSM-Daten © OpenStreetMap-Mitwirkende, über Geofabrik, unter ODbL 1.0. Für die abgeleitete OSM-Datenbank gelten bei öffentlicher Nutzung die Weitergabepflichten der ODbL. FVA-Daten unter DL-DE-BY 2.0 mit der Angabe „Datengrundlage: FVA, www.fva-bw.de“ und Kennzeichnung der Auswahl und Zusammenführung. Der Importbericht dokumentiert beide Quellen getrennt. [OSM-Lizenz](https://www.openstreetmap.org/copyright) · [FVA-Felddokumentation](https://www.fva-bw.de/fileadmin/user_upload/Daten_und_Tools/Geodaten/Waldbiotopkartierung/Erlaeuterung_WBK_Geodaten.pdf) · [DL-DE-BY 2.0](https://www.govdata.de/dl-de/by-2-0)

## Später deutschlandweit verarbeiten

Öffne im Explorer den Projektordner, tippe `cmd` in die Adressleiste und drücke die Eingabetaste. Starte dort `Habitatkataster-importieren.cmd --region germany`. Der technische Download und die OSM-Auswertung nutzen dann den Deutschland-Extrakt. Die **amtlichen Bestätigungen bleiben auf die FVA-Quelle in Baden-Württemberg beschränkt**, bis geprüfte Quellen aus weiteren Ländern als eigene Layer aufgenommen werden. Der Deutschland-Lauf ist wegen Datenmenge, RAM-Bedarf und GitHub-Pages-Grenze zunächst für eine lokale Prüfung gedacht. Für den alltäglichen Einsatz sind kleinere, regional aufbereitete Pakete vorzuziehen.

Der Importpfad wurde mit temporären OSM-, FVA- und Grenz-Testdaten unter Linux mit GDAL geprüft. In der Cloud waren beide echten Archivdownloads durch CONNECT 403 blockiert. Der letzte Schritt auf Windows mit Originaldaten steht daher noch aus.

Der getrennte Brandenburg-Import und die Aktivierung neben Karlsruhe sind in der [Windows-Anleitung Brandenburg](WINDOWS-BRANDENBURG-IMPORT.md) beschrieben.
