# GBIF-Import · eigenständige Freigabeprüfung

Dieser PR kann unabhängig von der europäischen Saisonansicht und den Supabase-Änderungen aus Issue #47 geprüft werden. Der Datensatz enthält 1.925 neue historische Kartenmeldungen und 2.018 separat abgelegte Lorchelmeldungen. Die geprüften Daten, die Lizenzfilter und der Standortschutz bleiben identisch mit dem ursprünglichen Import. Die deutsche Prognose erhält aus dem Import keine neuen Nachweise.

Im eigenständigen Importzweig bestanden 66 JavaScript-Tests. Chromium bestätigte alle acht Kartenfilter, die zugehörigen Farben, gemischte Regionen, den Genauigkeitsfilter, Cluster-Zoom 12 → 14 → 15 und den historischen Zähler (6.600+ bei abgeschalteter Live-Community). Verglichen wurden außerdem GBIF- und iNaturalist-IDs gegen den Bestand. Die Korrektur der Leaflet-Kartengröße und die Browserprüfung wurden aus dem vorherigen kombinierten Prüfstand übernommen.

Die [quantitative Ausschlussprüfung](https://github.com/Sven87-alt/MorelScout/blob/audit/0.7.1-integration/docs/gbif-import/Nachpruefung-0.7.1.md) und der [Importbericht](Pruefbericht.json) dokumentieren Datenrechte und Ausschlüsse. Die Abnahme dieses Datenimports ersetzt die umfassendere 0.7.1-Abnahme nicht.
