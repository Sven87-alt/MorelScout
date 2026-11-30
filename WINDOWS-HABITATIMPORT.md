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

Für einen Deutschland-Import mit Downloads starte `Habitatkataster-importieren.cmd --region germany` in der Eingabeaufforderung. Verwende dafür dieselbe QGIS-LTR-Installation und plane mindestens 60 GiB freien Speicher ein. Die Verarbeitung lädt den Geofabrik-Deutschland-Auszug und die FVA-Waldbiotopkartierung. Sie erfasst Streuobst und weitere Obstflächen, kartierte Nadelwald-Wiesen-Übergänge sowie potenzielle Auwaldstandorte auf Grundlage kartierter Gewässer oder ausdrücklicher Überflutungshinweise. Der FVA-Datensatz steuert amtliche Bestätigungen aus Baden-Württemberg bei. Weitergehende amtliche Abdeckung aus dem bereits integrierten Brandenburger Paket bleibt separat verfügbar.

Der Import legt ein neues Verzeichnis unter `habitat-import-output/germany-…` an. Kopiere daraus ausschließlich **`habitat-data-deutschland`** in den Projektordner und setze `habitatCatalogGermanyUrl` in `config.js` auf `'./habitat-data-deutschland/manifest.json'`. Die vorhandenen Katalogordner bleiben bestehen. Das Radar verwendet zuerst eine regionale Abdeckung und ergänzt Teilabdeckung mit dem Deutschland-Paket, wenn es installiert ist. Im Browser werden weiterhin nur die Kacheln des Suchgebiets geladen.

Prüfe den lokalen Bericht und die Gesamtgröße der Website vor dem Veröffentlichen. Das 1-GB-Limit von GitHub Pages gilt für alle ausgelieferten Dateien zusammen. Die Rohdaten bleiben lokal. Die deutschlandweite Ausgabegröße und die Laufzeit wurden noch nicht mit Originaldaten gemessen. Stand heute wurden die bestehenden regionalen Pakete und der Importablauf mit Testdaten geprüft.

Der Importpfad wurde mit temporären OSM-, FVA- und Grenz-Testdaten unter Linux mit GDAL geprüft. In der Cloud waren beide echten Archivdownloads durch CONNECT 403 blockiert. Der letzte Schritt auf Windows mit Originaldaten steht daher noch aus.

Der getrennte Brandenburg-Import und die Aktivierung neben Karlsruhe sind in der [Windows-Anleitung Brandenburg](WINDOWS-BRANDENBURG-IMPORT.md) beschrieben.

## Vorhandenen Deutschland-Export reparieren

1. Suche im Projektordner `habitat-import-output` nach `habitat-data-deutschland`. Ein vollständiges Quellpaket enthält `manifest.json` und den im Manifest genannten Versionsordner mit den JSON-Kacheln. Aktiviere im Explorer gegebenenfalls **Ansicht → Anzeigen → Ausgeblendete Elemente**, wenn du nach einem verbliebenen temporären Ordner suchst.
2. Doppelklicke auf **`Habitatkataster-Deutschland-reparieren.cmd`**, wenn genau ein Deutschland-Paket unter `habitat-import-output` vorhanden ist. Bei mehreren Paketen oder einem anderen Speicherort ziehe den gewünschten Paketordner auf die CMD-Datei. Alternativ kannst du in der Eingabeaufforderung `Habitatkataster-Deutschland-reparieren.cmd "D:\Daten\habitat-data-deutschland"` ausführen.
3. Warte auf **„Reparatur und Validierung abgeschlossen“**. Der ausgegebene Ordner `habitat-data-deutschland-repariert` enthält die geprüfte Kopie. Plane freien Speicher ungefähr in Größe des bestehenden Pakets ein. Das Beispiel mit 386.268.425 Bytes belegt rund 386 MB.
4. Öffne `geometry-repair-report.json` in der Kopie. Der Bericht enthält IDs, GEOS-Meldungen, Reparaturen und Ausschlüsse sowie die aktualisierten Objektzahlen, Kachelzahl und Paketgrößen. Das Manifest verweist auf eine neue Kachelversion. Die Herkunfts- und Abdeckungsangaben werden aus dem Original übernommen. Verwende für die Integration nur die validierte Kopie.

Die Reparatur arbeitet ausschließlich auf lokalen Dateien und ändert das Quellpaket nicht. Sie prüft Objekte einmal je ID, erneuert die Kachelzuordnung reparierter Umrisse, entfernt ausgeschlossene Objekte aus allen Kacheln und validiert das gesamte neue Paket. Fehlende Kacheldateien oder widersprüchliche Kopien desselben Objekts brechen den Vorgang mit einer Fehlermeldung ab.

Der bisherige Importer exportierte zuerst in einen temporären Ordner, den Python auch nach einer fehlgeschlagenen Validierung automatisch löschte. Falls der alte Lauf diesen Ordner bereits entfernt hat und weder eine Kopie noch wiederherstellbare Kacheln vorliegen, kann die Reparatur das Paket nicht rekonstruieren. Künftige Läufe prüfen den exportierten Umriss vor der Kachelzuordnung. Scheitert die Abschlussprüfung dennoch, sichern sie die geschriebenen Kacheln unter `germany-…-zur-reparatur`.


## Deutschland-Import mit vorhandenen Rohdaten fortsetzen

1. **MorelScout-Deutschland-Offline-Import.zip** in deinen bestehenden MorelScout-Projektordner entpacken. Die darin enthaltenen Importdateien ersetzen, wenn Windows danach fragt. Den Ordner `habitat-import-output` beibehalten.
2. Prüfen, dass in `habitat-import-output\downloads` die Dateien `germany.osm.pbf`, `germany.poly` und `fva_wbk.zip` liegen. Vorhandene JSON-Metadaten und Prüfsummendateien daneben lassen.
3. **`Habitatkataster-Deutschland-importieren.cmd`** doppelklicken. Beim ersten Start erscheint die FVA-Lizenzabfrage. Mit `j` bestätigen, wenn du die Bedingungen akzeptierst. Der Import startet ausschließlich offline und sucht keine neueren Dumps.
4. Das Fenster zeigt sechs Verarbeitungsschritte mit Objektzahlen und Prozentwerten, wenn eine Gesamtzahl verfügbar ist. Nach einer Unterbrechung dieselbe CMD-Datei erneut starten. Abgeschlossene Schritte werden anhand von `habitat-import-output\germany-work\checkpoint.json` wiederverwendet. Der zuletzt unterbrochene Schritt beginnt neu in einem eigenen Arbeitsordner. Die bisherigen Dateien stehen weiterhin unter `germany-work`. Diesen Ordner erst nach erfolgreicher Sicherung des Ergebnisses entfernen.
5. Erst nach vollständiger Validierung erscheint **„Geprueftes Datenpaket“**. Unter `habitat-import-output\germany-…` liegen `habitat-data-deutschland` und `Pruefbericht.json`. Das Eingabeprotokoll steht unter `validation.quality.geometryIssues`. Der Katalog enthält zusätzlich `geometry-import-report.json`, wenn beim Erstellen der Umrisse Geometrien repariert oder ausgeschlossen wurden.

Liegt dein Ausgabeordner anderswo, starte in der Windows-Eingabeaufforderung `Habitatkataster-Deutschland-importieren.cmd --output-root "D:\MorelScout\habitat-import-output"`. Die QGIS-LTR-Installation wird vom vorhandenen Windows-Launcher gesucht.

Der Import prüft die PBF-Datei gegen die gespeicherte MD5, wenn sie vorliegt. Fehlt die Vergleichssumme, erfasst er den lokalen Hash und liest die Datei vollständig mit GDAL. Zusätzlich prüft er die Polygon-Grenze und die Integrität des FVA-ZIP. Bei fehlenden, geänderten oder defekten Rohdaten wird angehalten. Daten werden nicht automatisch heruntergeladen. Der erste Lauf muss die Kacheln erneut aus den Rohdaten berechnen, weil der frühere Kachelexport gelöscht wurde. Plane freien Speicher für GeoPackages und Kacheln ein. Bei wiederholten Abbrüchen können mehrere Versuche Platz belegen.

Für einen separaten Lauf mit neuen Rohdaten benenne den abgeschlossenen Ordner `germany-work` um, bevor du neu startest. Der bisherige Download-Modus bleibt über `Habitatkataster-importieren.cmd --region germany` verfügbar.
