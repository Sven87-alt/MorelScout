# Datenquellen, API-Betrieb und Bildrechte

Stand 2. Dezember 2026. Katalogangaben sind ein Nachweis des Repository-Stands. Die Freigabe hängt von den tatsächlichen Quellen, Vertragsbedingungen und Betreiberbelegen ab.

| Quelle | Status und Folgemaßnahme |
| --- | --- |
| OpenStreetMap / Geofabrik | ODbL ist in der UI und den Importmanifesten angegeben. Die Datenbankweitergabe und die Weitergabe abgeleiteter Kataloge je Quelle abgleichen. [OSM-Lizenz](https://www.openstreetmap.org/copyright) |
| OSM-Standardkacheln | Kachelrichtlinie geprüft. HTTPS, sichtbare Attribution und Browser-Referer beibehalten, HTTP-Cache respektieren und Kartenabrufe auf die Nutzung beschränken. Für die erwartete Last muss der Betreiber die Tragfähigkeit belegen oder einen geeigneten Dienst wählen. [Kachelrichtlinie](https://operations.osmfoundation.org/policies/tiles/) |
| Nominatim | Öffentliche Instanz erlaubt höchstens eine Anfrage pro Sekunde für den gesamten Dienstnutzer. Die aktuelle Warteschlange begrenzt nur je Browser-Kontext. Anwendungsweite Einhaltung oder alternativer Geocoder bleibt Freigabeblocker. [Nominatim-Richtlinie](https://operations.osmfoundation.org/policies/nominatim/) |
| Overpass / Private.coffee | Die öffentlichen Instanzen sind kapazitätsbegrenzt. Betreiber muss Verfügbarkeit, Nutzungslimits und den Betrieb bei erwarteter Last klären. [Overpass](https://overpass-api.de/) · [Private.coffee](https://overpass.private.coffee/) |
| Open-Meteo / Wetterarchiv und Copernicus DEM | Datenattribution und API-Nutzungsbedingungen sind getrennt zu prüfen. Nutzungskontext und erwartetes Volumen für den öffentlichen Betrieb sind nicht bestätigt. [Open-Meteo-Bedingungen](https://open-meteo.com/en/terms) · [DEM](https://dataspace.copernicus.eu/explore-data/data-collections/copernicus-contributing-missions/collections-description/COP-DEM) |
| ISRIC SoilGrids | Modellwerte stammen aus der öffentlichen REST-Schnittstelle. Produktattribution und tragfähigen Zugriff für die erwartete Last abgleichen. [ISRIC](https://docs.isric.org/globaldata/soilgrids/) |
| Esri World Imagery | Freigabe für diese Einbettung offen. Satellitenebene im Arbeitsstand deaktiviert. Straßenkarte und Bedienung bleiben verfügbar. [Esri](https://www.esri.com/en-us/legal/terms/data-attributions) |
| Google Maps | Weiterleitung an einen externen Dienst mit Zielkoordinaten. Im Datenschutztext ausweisen. [Google Maps-Richtlinien](https://www.google.com/help/terms_maps/) |
| BfN-Landschaftsdaten | Wiederverwendungsnachweis offen. Die App lädt BfN-Liste und Grenzen im Arbeitsstand nicht. Die verbleibende regionale Orts- und Namenssuche verwendet ihre bestehenden GN250-Daten. Die Quelldateien liegen weiter im Git-Repository. Die Sicherheitsmigration sperrt die öffentlichen Lesezugriffe auf die zugehörige Supabase-Tabelle und RPC. Die statische Auslieferung ist vor Freigabe separat zu klären. |
| GN250-Orte und -Regionen | Konkrete Ausgabe, Datenlizenz und erforderliche Attribution anhand des Betreiberimports bestätigen. |
| FVA Baden-Württemberg / LfU Brandenburg | DL-DE-BY 2.0 in Importmanifesten vermerkt. Vollständigkeit der Urheber- und Änderungsangaben anhand der konkret importierten Versionen prüfen. [FVA Open Data](https://www.fva-bw.de/daten-tools/geodaten/open-data) |
| GBIF / iNaturalist / SwissFungi | CC0/CC BY werden nach Quelle und Einzeldatensatz behandelt. Für SwissFungi-Aggregate und GBIF-Weitergabe den konkreten Datensatz belegen. Die Lizenz von Beobachtungen umfasst nicht automatisch Bilder. [GBIF](https://www.gbif.org/terms) · [SwissFungi](https://doi.org/10.16904/envidat.136) |
| Leaflet | BSD-2-Clause mit Lizenzdatei im Repository. |
| GitHub Pages / Supabase | Anbieterbedingungen, Datenschutzverträge, Datenregionen und Aufbewahrung durch Betreiber klären. |

Das [Bildinventar](bild-lizenzinventar.csv) erfasst jede im Git-Index geführte Bilddatei einschließlich Vorschauen und Markengrafiken. Die Einträge unterscheiden Katalogangaben von offenen Belegen. Paket- und Pflanzenbilder ohne dokumentierten Urheber oder Lizenz werden in Galerie und Wissensansicht ausgeblendet. Namens- und Plattformhinweise aus Dateinamen sind keine Lizenzfreigabe. Betreiberoriginale, Branding, weitere bereitgestellte Bilder und konkrete Commons-Bedingungen müssen anhand der ausgewiesenen Herkunft abgeglichen werden. Ungeklärte Dateien bleiben als Repository-Material erhalten. Ein freizugebendes Deployment muss fehlende Rechte belegen oder diese Dateien auch von der statischen Auslieferung ausschließen.

Inventar aktualisieren: `node scripts/inventory-images.mjs > docs/bild-lizenzinventar.csv`.
