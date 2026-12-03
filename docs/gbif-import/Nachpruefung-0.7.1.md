# GBIF-Import · Nachprüfung für MorelScout 0.7.1

Grundlage: der aus dem lokalen Windows-Import übernommene [Prüfbericht](Pruefbericht.json), die Daten aus PR #49 und dessen Filtercode. Das ursprüngliche ZIP und die ausgeschlossenen Rohzeilen waren in der Prüfumgebung nicht verfügbar. Die Nachprüfung hat keine Rohdaten übertragen und keine neuen Meldungen aufgenommen.

## Ausschlüsse

| Zuerst greifender Filter | Meldungen | Anteil der 34.912 | Eignung als Regionalnachweis |
| --- | ---: | ---: | --- |
| Archivlizenz nicht im zulässigen Einzellizenzsatz (CC0 1.0, CC BY 4.0) | 33.888 | 97,067 % | Regionale Darstellung ändert die Lizenzbedingungen nicht. Nur mit einem je Meldung belegten zulässigen Lizenzstand erneut prüfen. |
| Standort verschleiert, geschützt oder Offenheit nicht hinreichend belegt | 926 | 2,652 % | Ausgeschlossen. Die Umwandlung in ein Raster gilt nicht als Freigabe. |
| Archiv-Datenqualität | 79 | 0,226 % | Sammelkategorie für fehlende Beobachtungs-ID, Quelle, Status, Archiv-Qualitätsflag, Land oder Koordinaten. Mit dem aggregierten Bericht lässt sich die Teilmenge nicht aufschlüsseln. Nur anhand der Originalzeile und belastbarer amtlicher oder quellenseitiger Ortsangaben erneut prüfen. |
| Taxonomie in Archiv und Originalquelle widersprüchlich | 18 | 0,052 % | Offen bis zur Auflösung des konkreten Widerspruchs anhand taxonomischer Referenzen. |
| Koordinaten in Archiv und Originalquelle stimmen nicht überein | 1 | 0,003 % | Offen bis zur verifizierten Erklärung der Abweichung und erneuter Standortprüfung. |
| **Summe** | **34.912** | **100,000 %** | **Keine zusätzlichen Regionalmeldungen nachgewiesen.** |

Die Filter werden der Reihe nach angewandt. Die Tabelle zählt den ersten Ausschluss pro Meldung und erlaubt keine Aussagen über Überschneidungen. 39.625 Zielmeldungen entsprechen 34.912 Ausschlüssen, 730 Duplikaten gegenüber dem Bestand, 40 Duplikaten im Archiv und 3.943 neuen Meldungen. 228 weitere Scanner-Treffer lagen außerhalb der geprüften Zielsystematik und sind in dieser Bilanz nicht enthalten.

Bei bereits freigegebenen MorelScout-Meldungen mit größerer oder unbekannter Unsicherheit greift die regionale Darstellung. Von den 1.925 neuen Morchel-, Verpel- und Morchelbecherlingmeldungen erscheinen 1.304 als Einzelpunkt und 621 ausschließlich regional. Separat gespeicherte 2.018 Lorcheln bleiben aus Karte, öffentlichen Fundzahlen und Prognose. Für das deutsche Prognosemodell enthält der erzeugte Import keine zusätzlichen Meldungen.

Eine erneute granulare Prüfung kann vor Ort den bestehenden Kandidatenauszug und den ursprünglichen Verifikationscache über `scripts/import_gbif_morels.py … --audit-only` verwenden. Der Modus zählt Archivlizenzcodes und zuerst greifende Qualitätsgründe getrennt, übernimmt die unveränderten Filter und erzeugt keine App-Daten. Mit einer synthetischen Datei wurden zwei unterschiedliche Ausschlussgründe sowie das Ausbleiben von App-Ausgaben verifiziert.

## Browserabnahme des kombinierten Arbeitsstands

- Chromium hat acht Artenfilter mit realen importierten Kartenmeldungen geprüft. Rot erschien bei Speise- und Käppchenmorcheln, Verpeln und Morchelbecherlingen, Blau bei Spitzmorcheln und Violett bei unbestimmten Morcheln. Ein gemischtes Gebiet erschien ebenfalls violett.
- Regionale Darstellung war nicht interaktiv. Der 25-m-Genauigkeitsfilter reduzierte die Fundzahl im geprüften Ausschnitt. Bei Auswahl eines präzisen gelben Funds erschien die Unsicherheitsanzeige.
- Cluster führten von Zoom 12 über 14 zu Einzelmarkern ab Zoom 15. Bei einem Direktaufruf des Radars behielt Leaflet zunächst eine interne Kartengröße von null. Ein ResizeObserver aktualisiert jetzt die Kartenmaße, sobald der Container sichtbar wird. Die Gestaltung der Marker und Kartenflächen bleibt erhalten.
- Acht lokale Stichproben auf vorbereiteter Seite lagen zwischen 12 und 179 ms vom Wechsel des Kartenausschnitts und Filters bis zur Darstellung. Die App nutzte lokale statische Dateien. Externe Kacheln und Live-APIs waren blockiert. Die Werte sagen nichts über öffentliche Ladezeiten auf Mobilverbindungen aus.
- Der öffentliche historische Zähler zeigte rund 6.600+ bei deaktivierten Online-Community-Daten. Geprüft wurde die vorgesehene Summe aus 4.701 akzeptierten CSV-Einträgen und 1.925 Importmeldungen. Der bereits bekannte Abgleich des separat gekachelten Altbestands sowie der Community-Livezahl bleibt Teil der weiteren Zählerprüfung.
- Gegenüber dem deutschen GBIF-Katalog und dem historischen CSV-Bestand wurde keine erneut verwendete GBIF- oder iNaturalist-Beobachtungs-ID gefunden. Der lokale Chromium-Test für Kontaktformular und Kontowechsel wurde im kombinierten Stand ebenfalls bestanden. `node --test tests/*.test.mjs`: **72 bestanden**.

Der Browsercheck kann mit einer lokalen statischen App und einem separaten Chromium-Profil wiederholt werden. `node scripts/check-import-browser.mjs <lokale-app-url> <chromium-cdp-port>`

## Integration und Freigabe

Der Integrationsbranch verbindet PR #49 mit PR #48 aus Issue #47. Der einzige Git-Konflikt lag im Service Worker. Die gemeinsame Cache-Liste enthält die neuen Rechts-, Kontakt- und Prognosemodule. Die veröffentlichten Versionsangaben bleiben bis zur Freigabe auf 0.7.0 Beta. Vor Auslieferung von 0.7.1 gelten die offenen Staging-, Geräte- und Lizenzpunkte im [Abnahmebericht](../../RELEASE_AUDIT_0.7.1.md). Der Import- und Integrationsstand kann im Entwurfs-PR geprüft werden. Der produktive Stand, Backend und Nutzerdaten werden durch diesen Entwurf nicht verändert.
