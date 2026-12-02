# MorelScout 0.7.0 Beta – Pre-Release-Audit

**Entscheidung am 2. Dezember 2026: NO-GO.** Die öffentliche Beta bleibt gesperrt. Es bestehen offene Datenschutz-, Integritäts- und Lizenzfragen. Die Freigabe erfordert zusätzlich einen vollständigen Abnahmetest der Kernfunktionen in einer isolierten Instanz.

## Ausgangszustand und Rückkehrpunkt

Der Audit-Branch `audit/beta-0.7.0` basiert auf `main` bei `08d61460db718d9be5c5baa1440787bdb6bcef28`. Die GitHub-Pages-API meldete genau diesen Commit als erfolgreich gebaut. Pages veröffentlicht aus dem Stammverzeichnis von `main`. Das ist der dokumentierte Rückkehrpunkt für den statischen Webstand. Ein Wiederherstellungstest für die produktive Supabase-Instanz steht aus.

MorelScout ist eine statische PWA mit lokalem Fundbuch, Leaflet-Karten und Supabase für Konten, Forum und freiwillige Kartenveröffentlichungen. Der Audit hat die bestehende visuelle Kartendarstellung erhalten. Produktionsdaten wurden ausschließlich lesend auf Schema-, Richtlinien- und Funktionsmetadaten geprüft. Es gab keine Produktivmigrationen, Testkonten oder Schreibzugriffe auf Nutzerdaten. Es wurde kein 0.7.0-Tag erstellt.

## Befunde und Freigabeprioritäten

| Priorität | Befund | Status |
| --- | --- | --- |
| P0 | In den durchgeführten Prüfungen wurde kein kritischer Vorfall nachgewiesen. Die Isolation privater Daten zwischen Konten und Rollen wurde nicht vollständig getestet. | Ungeprüfte Bereiche bleiben offen |
| P1 | Das bisherige Fundbuch war browserweit lesbar, sobald irgendein Mitglied angemeldet war. | Auf dem Audit-Branch behoben. Kontobezogener lokaler Speicher, Bereinigung von Ansichten und Entwürfen beim Kontowechsel sowie Tests mit zwei synthetischen Konten. |
| P1 | Der produktive Stand der Supabase-Anbindung ist anhand dieses Repositories nicht reproduzierbar. Die vier vorhandenen Migrationen decken die beobachteten Tabellen, Forum-, Profil- und Moderationsfunktionen sowie die bereitgestellte Edge Function nicht vollständig ab. | Offen. Schema, Grants, Storage-Regeln und Funktionscode versionieren, auf isolierter Instanz bereitstellen und mit Gast, Mitglied A, Mitglied B und Moderator abnehmen. |
| P1 | Die veröffentlichte Abzeichenauswahl wird aus dem lokalen Fundbuch berechnet. Das produktive Backend schützt die Zuordnung zum Konto, besitzt nach der vorliegenden Prüfung aber keinen serverseitigen Beleg für die Erfüllung der Kriterien. | Offen. Öffentliche Selbstauskünfte von serverseitig bestätigten Abzeichen unterscheiden und letzteres serverseitig ableiten. |
| P1 | Die produktiven Community-Feeds veröffentlichen getrennt gerasterte Funde und freiwillig präzise Habitatpunkte. RLS auf der Ursprungstabelle und eine eingeschränkte RPC-Projektion sind vorhanden. In den Feed-Definitionen ist kein Freigabe- oder Prüfstatus erkennbar. Plausibilitätsprüfung, Moderation, Missbrauchsgrenzen und Widerruf wurden nicht von der Meldung bis zur Karte nachgewiesen. | Offen. Aufnahme, Prüfung, öffentliches Raster, freiwillige Präzision, Widerruf und Rollenabgrenzung durchgängig belegen. |
| P1 | Moderatoren können Konten über die Edge Function löschen. Ein eigener Löschablauf für Mitglieder sowie der Umgang mit Profilbildern, Forumsfotos, Beiträgen, Sitzungen und lokalen Daten sind bislang nicht durchgängig belegt. | Offen. Lösch- und Aufbewahrungskonzept umsetzen und an synthetischen Konten testen. |
| P1 | Im Projekt wurden kein vollständiges Betreiberimpressum, keine vollständige Datenschutzerklärung und keine verbindlichen Community-Nutzungsbedingungen gefunden. Die App kennzeichnet die Lizenzprüfung der BfN-Landschaftsdaten bereits als offen. Für Esri und einige Bildbestände fehlen abschließend belegte Freigaben für die beabsichtigte öffentliche Nutzung. | Offen. Betreiberangaben, Datenschutztexte und Daten- und Bildrechte klären. |
| P1 | Installierbare Browserhülle konnte offline nicht vollständig starten, weil mehrere benötigte Skripte und ein Import mit Versionsparameter im Service-Worker-Cache fehlten. | Behoben. Cache und Tests aktualisiert, Offline-Neustart in Chromium geprüft. |
| P2 | Karte und Bestandszähler lasen historische CSV-Daten unterschiedlich. Der Kartenparser hängte Kandidaten mit abweichenden Spalten an die veröffentlichte Datei an. Die Import-Action schrieb ungeprüfte Kandidaten automatisch ins Repository. | Behoben für den CSV-Feed. Karte und Zähler teilen Parser und Abruf. Die Action liefert Kandidaten als Prüfarbeitsartefakt. Vorhandene Kandidatendateien wurden nicht gelöscht. |
| P2 | Die Bestandszähler sind weiterhin Annäherungen. Der Fundzähler umfasst den geprüften CSV-Eingang und die öffentliche RPC-Zahl, aber noch keine quellübergreifend deduplizierte Vereinigung mit dem gekachelten GBIF-Bestand. Der Habitatzähler berücksichtigt bundesweite und Birken-Manifeste plus Community, aber keine exakte Vereinigung aller regionalen und öffentlichen Quellen. | Teilweise behoben. Einheitlichen veröffentlichten Datenindex und gemeinsame Identitäten für Karten und Zähler einführen. |
| P2 | Forum und RPC-Feeds verwenden feste Obergrenzen. Die beobachteten RPCs begrenzen die Ergebnisse auf 200. Der Abgleich über mehrere Seiten und die Wirkung bei parallelen Zugriffen sind offen. Supabase meldete acht Fremdschlüssel ohne passenden Index. | Offen. Pagination und Ausführungspläne unter repräsentativer Testlast prüfen. |
| P3 | Französischer Artentext bezeichnete Erlen als Algen. Teile der Regressionstests bezogen sich auf ersetzte Kataloge und ältere Redaktion bzw. Saisonparameter. | Behoben. Übersetzung korrigiert, ältere regionale Daten weiterhin explizit geprüft. Die neuen GBIF-Saisonreferenzen werden mit aktuellen erwarteten Ergebnissen geprüft. |

## Sicherheit und Datenschutz

- In allen 14 beobachteten öffentlichen Anwendungstabellen war RLS aktiviert. Der anonyme Rollen-Grants-Check für `community_map_reports` zeigte keinen Tabellenzugriff. Authentifizierte Lese- und Einfügevorgänge sind an den Eigentümer gebunden. Der öffentliche Fundfeed gibt Raster, Art und Jahr aus. Die freiwillige öffentliche Habitatprojektion enthält gegebenenfalls präzise Koordinaten. Die inspizierten Projektionen enthalten weder Eigentümerkennung noch Freitextnotizen.
- Supabase Advisory meldete vier für anonyme Clients ausführbare `SECURITY DEFINER`-Funktionen. Die öffentlichen Lese-RPCs wurden statisch geprüft. Sie verwenden einen leeren Suchpfad und feste Projektionen. Verifikation mit isolierten Daten und produktionsgleichen Rollen steht aus. Die Tabelle `historical_occurrences` hat RLS ohne Richtlinien, was den Standardzugriff verweigert und für die verwendeten statischen Kartenfiles keine funktionierende Datenbankanbindung belegt. [Supabase-Hinweis zu öffentlichen Definer-Funktionen](https://supabase.com/docs/guides/database/database-linter?lint=0028_anon_security_definer_function_executable)
- `member-admin` v3 ist in Supabase aktiv. Die Gateway-JWT-Prüfung ist deaktiviert, der Funktionscode prüft den Token mit `auth.getUser` und verlangt einen Treffer in `forum_moderators`, bevor Verwaltungsaktionen möglich sind. Eine isolierte Rollenabnahme für Sperren und Kontolöschung steht aus.
- Die statische Prüfung umfasste Authentifizierungs- und Sitzungspfade, Datenfreigabe, DOM-Einfügepunkte und Zugriff auf Konto-, Foto- und Forenfunktionen. Der Musterscan im Arbeitsstand lieferte keinen Treffer auf bekannte Supabase-Secret-, GitHub-Token- oder Private-Key-Formate. Die Frontend-Konfiguration verwendet öffentliche Schlüssel. Das Repository-Secret-Inventar war über den Connector nicht lesbar. Ein vollständiger Verlaufsscan, serverseitige Abuse-Konfiguration, Test der Foto-Metadaten bei sämtlichen Upload-Pfaden und die Ende-zu-Ende-Prüfung von Eingabevalidierung und Zugriffsschutz bleiben offen.

## Datenqualität und Automatisierung

- Historischer CSV-Rohstand: 10.604 Zeilen, davon 10.603 GBIF und eine SwissFungi-Zeile. 2.995 Zeilen hatten keine Angabe zur Unsicherheit. Der einheitliche Parser akzeptiert 4.701 Datensätze, davon 375 ohne verwertbare Genauigkeit. Er filtert u. a. fehlende CC-BY-Urheberangaben, ungültige Koordinaten, markierte Länderabweichungen, Kandidaten und Duplikate. Fehlende, nicht positive oder ungültige Genauigkeit behandelt die Karte als unbekannt. Für die geografische und taxonomische Vollprüfung ist ein Referenzabgleich erforderlich. Der zusätzliche deutsche GBIF-Katalog weist 1.551 indexierte Nachweise im Manifest aus. Das ist eine Inventarzahl vor den zusätzlichen Kartenfiltern.
- iNaturalist: 115 vorhandene Kandidaten mit unterschiedlichen Ländern und CC0/CC BY. Das Importprogramm kennzeichnet Länderzuordnung nach Begrenzungsrahmen und ausstehende GBIF-Dublettenprüfung. Der Workflow behält seine tägliche, zweimal wöchentliche und monatliche saisonale Taktung und den manuellen Start. Der automatische Commit des Kandidatenbestands entfällt. Der Live-Abruf von der iNaturalist-API war aus der Ausführungsumgebung gesperrt.
- SwissFungi: Die individuelle Kandidaten-CSV war leer. Die Karte lädt separat aggregierte Regionen, die nicht als Einzelmeldungen gezählt werden. Die Lizenz- und Duplikatprüfung zwischen GBIF und den regionalen Aggregaten bleibt offen. Der SwissFungi-Workflow hat manuelle und pfadbezogene Auslöser. Historische Daten wurden im Audit nicht neu importiert.
- Die bundesweite Habitatdatei umfasst rund 371 MiB in 837 Kacheln. Die regionalen Pakete behalten ihre getrennte Metadaten- und Geometrieprüfung. Die GitHub-Action für die Habitatübersicht reagiert auf Änderungen am Generator, an bundesweiten und an Birken-Daten. Ein manueller Lauf der Import- oder Deployment-Workflows auf `main` wurde nicht ausgelöst.

## Tests und Performance

| Prüfung | Ergebnis |
| --- | --- |
| Node-Testlauf auf Ausgangscommit | 47 bestanden, 11 fehlgeschlagen |
| Node-Testlauf im Audit-Branch | 60 bestanden. Ergänzt um Offline-Modulgraph und historische CSV-Datenqualität. Regionale Katalogtests prüfen weiterhin reale lokale Dateien bei ausgefallenem Overpass. |
| JavaScript-Syntax und `git diff --check` | Bestanden |
| GDAL/Python | Habitat-Import- und Habitat-Reparatur-Smoke-Test mit temporären Eingabedaten bestanden |
| Chromium bei 1.366 × 900 und 390 × 844 | Acht Routen ohne horizontalen Seitenüberlauf geprüft: Start, Radar, Artenführer, Wissen, Fundbuch-Gastansicht, Community, Profil und Über MorelScout. Leaflet-Radar initialisiert, Radiusoptionen 5/10/25/50 km vorhanden. Bestandszähler rendern bei blockierten externen Diensten anhand lokaler Daten. |
| Sprache und Offline | Wechsel zwischen Deutsch, Englisch und Französisch geprüft. Nach Abschaltung des Netzwerks starteten Navigation, Module und lokales Leaflet-Radar vollständig. Externe Kacheln und Live-Backend waren dabei bewusst blockiert. Native Installation, plattformübergreifendes Update und eine inhaltlich vollständige Übersetzungsprüfung stehen aus. |
| Wetter, Boden und Gelände | Über vorhandene Anbieteradapter am öffentlichen Prüfpunkt 38 Tage und 912 Stunden Modellwerte einschließlich Boden bei 0 und 6 cm, plausibles Höhenprofil und SoilGrids-pH 5,6 erhalten. Archivwetter endete im Test mit HTTP 403. |
| Statische Dateien und Fotos | Zwölf relative HTML-Asset-Referenzen vorhanden. Geprüfte Bildzuordnungen und WebP-Varianten bestanden die Repository-Tests. Die 21 Originale bleiben im Repository. Eine visuelle Einzelbild- und Lizenzprüfung sämtlicher ergänzender Bildbestände fehlt. |
| GitHub Pages | GitHub-API meldet bestehenden Build erfolgreich. Ein direkter HTTP-Abruf der öffentlichen URL wurde aus der Ausführungsumgebung mit 403 blockiert. Ein Browser-Funktionstest der öffentlichen URL fehlt. |
| Offene End-to-End-Abnahme | Android/iOS/Desktop-Installation, GPS-Berechtigungen auf Geräten, manuelle Suche und externe Navigation, alle drei Karten mit Zoom und Gruppen, Echtbetrieb des öffentlichen Forums, Konto- und Profilabläufe, Fundbuch mit Fotos und Import/Export, Veröffentlichungen samt Plausibilität, automatische Regionserkennung, Rollenprüfung, Missbrauchsschutz, Abzeichen und Löschung. |

Die Karte lädt Geometrien kachelweise. Größere Einzelressourcen sind die BfN-Landschaftsgeometrien mit 12,8 MB, die Habitatübersicht mit 5,2 MB und das Ortsverzeichnis mit 3,6 MB. Karte und Über-Seite teilen sich jetzt den historischen CSV-Abruf und dessen Parser. Auf der Datenbank bleiben Pagination, passende Indizes und Lastmessungen mit repräsentativen Verbindungen offen. Es wurden keine Kennzahlen für produktive Start- oder Zoomlatenz abgeleitet. [Supabase-Hinweis zu Fremdschlüsselindizes](https://supabase.com/docs/guides/database/database-linter?lint=0001_unindexed_foreign_keys)

## Quellen und Lizenzstand

| Quelle | Geprüfter Stand und offene Punkte |
| --- | --- |
| OpenStreetMap, Geofabrik, Overpass, Nominatim | ODbL 1.0 ist angegeben, Kartenattribution vorhanden. Betriebsvorgaben für öffentliche Kacheln, Suche und Abfragen sowie die Weitergabe abgeleiteter Kataloge separat prüfen. [OSM-Lizenz](https://www.openstreetmap.org/copyright) · [Kachelrichtlinie](https://operations.osmfoundation.org/policies/tiles/) · [Nominatim-Richtlinie](https://operations.osmfoundation.org/policies/nominatim/) |
| FVA Baden-Württemberg, LfU Brandenburg | Regionale Datengrundlagen und DL-DE-BY 2.0 sind in den Importmanifesten vermerkt. Vollständigkeit der Einzelattribution bei überlappenden Quellen prüfen. [FVA Open Data](https://www.fva-bw.de/daten-tools/geodaten/open-data) |
| BfN-Landschaftsdaten, Geodaten für Orts- und Regionensuche | BfN-Lizenz in der App ausdrücklich offen. Herkunft, Nutzungsrecht, erforderliche Urheberangaben und genaue Version der jeweiligen Datenpakete für die Freigabe einzeln belegen. |
| GBIF, iNaturalist, SwissFungi | CC0/CC BY auf Datensatz- bzw. Einzelebene berücksichtigen. Historische Fotos werden durch eine Lizenz der Beobachtungsdaten nicht automatisch freigegeben. SwissFungi-Aggregate separat behandeln. [GBIF-Nutzungsbedingungen](https://www.gbif.org/terms) · [SwissFungi-Daten](https://doi.org/10.16904/envidat.136) |
| Open-Meteo, Copernicus DEM, SoilGrids | Wetterdaten, Bodenmodell und Höhenmodell sind in der App zugeordnet. Open-Meteo-Betriebsbedingungen und API-Tarif getrennt von der Datenlizenz prüfen. Copernicus- und SoilGrids-Attribution für die verwendeten Produkte ergänzen bzw. abgleichen. [Open-Meteo-Tarife](https://open-meteo.com/en/pricing) · [Copernicus DEM](https://dataspace.copernicus.eu/explore-data/data-collections/copernicus-contributing-missions/collections-description/COP-DEM) · [SoilGrids](https://soilgrids.org/) |
| Esri World Imagery und Google Maps | Satellitenebene enthält Anbieterattribution. Berechtigung und dynamische Quellenangaben für öffentliche Einbettung prüfen. Wegbeschreibung wird über externe Google-Maps-Links geöffnet. [Esri-Attributionen](https://www.esri.com/en-us/legal/terms/data-attributions) |
| Leaflet | Gebündelter Lizenztext unter `vendor/leaflet/LICENSE`, BSD-2-Clause. |
| Original-, Wikimedia- und weitere Artenbilder, Illustrationen, Gründerfotos | Bildbezogene Zuordnungen sind in Katalogen und redaktionellen Dateien vorhanden. Betreiberbestätigung einer Artzuordnung hat keine Aussagekraft über fremde Bildrechte. Freigabebelege und erforderliche Namensnennung pro Bild abschließend prüfen. |
| GitHub Pages und Supabase | Beide Dienste werden im Quellenbereich genannt. Betreiberangaben, Zwecke, Übermittlungen, Aufbewahrung und Rechte der Betroffenen müssen in die öffentlichen Rechtstexte aufgenommen werden. |

Der vorhandene Sicherheitshinweis zur Pilzbestimmung ist im Seitenfuß zugänglich. Die Wissens- und Arteninhalte wurden im Audit auf vorhandene Quellenverweise und Assets geprüft. Eine unabhängige mykologische Fachabnahme wurde nicht durchgeführt.

## Geänderte Dateien und nächste Freigabeprüfung

- `sw.js` und `tests/service-worker.test.mjs`: vollständiger Cache für den Startmodulgraphen und Offline-Regressionstest.
- `historical-finds.js`, `app.js`, `index.html`, `tests/historical-imports.test.mjs` und `.github/workflows/stage-inaturalist.yml`: gemeinsame CSV-Datenbasis für Karte und Zähler, sichere Behandlung unbekannter Genauigkeit, erneuter Manifestabruf nach Fehler, vorbereitete Kandidaten nur als Workflow-Artefakt und Quellenhinweis dazu.
- `locales/fr.js`: Erlenbeschreibung korrigiert.
- `.github/workflows/tests.yml` und bestehende Tests für regionale Kataloge, Bilder, Veröffentlichung, Saisonmodell und Artenfilter: Prüfung bei Pull Requests und Anpassung der Erwartungen an bereits veröffentlichte Produktänderungen.
- Datenbankänderungen: keine.

Vor einem erneuten GO/NO-GO müssen die offenen P1-Befunde geschlossen und der vollständige Geräte- und Rollentest auf einer isolierten, produktionsgleichen Instanz erfolgreich sein. Anschließend den Veröffentlichungsworkflow mit Version 0.7.0, Cache-Version, Tag, Release Notes, Pages-Deployment und Produktions-Smoke-Test durchführen. Der aktuelle Prüfstand rechtfertigt diese Produktionsschritte noch nicht.


## Nachtrag zum Fundbuch und zu öffentlichen Analysen

- Private Fundbücher verwenden nun getrennte lokale Schlüssel pro Konto. Der Kontowechsel leert die zuvor angezeigten Einträge, Kartenmarker, Entwürfe und Fotoansichten. Asynchrone Importe und Speichervorgänge prüfen vor dem Schreiben, ob das Konto noch dasselbe ist. Browser-Speicher bleibt lokal und bietet keinen Schutz gegen direkten Zugriff auf das Browserprofil.
- Alte Browserdaten bleiben im Speicher. Ein Eintrag mit gespeicherter Konto-Zuordnung bleibt für dieses Konto verfügbar. Einträge ohne Zuordnung werden keinem Konto automatisch zugewiesen. Vorhandene JSON-Sicherungen können nach Anmeldung ins gewünschte Fundbuch importiert werden.
- Öffentliche Funde bleiben in der Community-Karte. Das Radar ergänzt eine Jahresauswertung im Suchradius auf Grundlage des öffentlichen Raster-Feeds. Eine Rasterzelle und Morchelgruppe zählt pro Jahr einmal. Die Auswertung weist auf unbestätigte Meldungen und eine mögliche Abfragebegrenzung hin. Das Wochenmodell nutzt weiterhin nur Funde mit hinreichend genauem Datum und erhält keine aus Jahresangaben abgeleiteten Ersatztermine. Die öffentliche Auswertung verarbeitet weder Kontokennung noch Namen, Fotos, Notizen oder private Koordinaten.
- Im Chromium-Test mit simuliertem Backend wurden Gastzugriff, Wechsel zwischen zwei Konten, Abmelden, Ausblenden unzugeordneter Altdaten sowie öffentliche Jahreswerte ohne Verfasserangaben geprüft. Die Supabase-Produktion und die übrigen Freigabeblocker ändern sich durch diesen Patch nicht.

## Veröffentlichungsentscheidung des Betreibers

Der Betreiber hat am 2. Dezember 2026 ausdrücklich entschieden, die Version 0.7.0 Beta trotz der offenen Befunde zu veröffentlichen. Die technische NO-GO-Bewertung dokumentiert weiterhin die ausstehende Backend-, Geräte- und Lizenzabnahme. Als Rückkehrpunkt für GitHub Pages dient der zuvor veröffentlichte Commit `08d61460db718d9be5c5baa1440787bdb6bcef28`.
