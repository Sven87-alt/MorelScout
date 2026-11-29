# MorelScout 0.5.1 – Habitat & Wissen

Statische Progressive Web App für die Erkundung von Morchel-Lebensräumen und ein lokales Fundbuch. Sie benötigt keinen Build und keine Paketinstallation.

## Entwickeln

Im Checkout `python3 -m http.server 8000 --bind 127.0.0.1` ausführen. Die App im Browser über Loopback öffnen. GPS und Service Worker benötigen einen sicheren Kontext (Loopback oder HTTPS). Nach dem ersten erfolgreichen Laden sind Oberfläche, Lexikonfotos und Fundbuch auch offline verfügbar. Live-Daten benötigen Internet. Der Entwicklungsbranch ist für die Prüfung vorgesehen. GitHub Pages weiterhin vom bisherigen produktiven Branch aus betreiben.

## Habitatradar und Datenquellen

| Dienst | Einsatz und Grenzen |
| --- | --- |
| [OSM / Overpass](https://wiki.openstreetmap.org/wiki/Overpass_API) | Kartierte Obstflächen, Wälder, Gewässer, vereinzelt Blatt- und Baumarten. OSM-Daten unter ODbL mit Attribution. Overpass-Instanzen haben Lastgrenzen und keine garantierte Verfügbarkeit. Die App fragt auf Knopfdruck bis 25 km Radius ab, begrenzt auf 400 Objekte und zeigt maximal 24 begründete Hinweise. Für dauerhaft hohe Last einen geeigneten Anbieter oder eigenen Dienst vorsehen. |
| [OSM-Kacheln](https://operations.osmfoundation.org/policies/tiles/) und [Nominatim](https://operations.osmfoundation.org/policies/nominatim/) | Öffentliche Dienste mit separaten Nutzungsregeln. Keine automatische Vervollständigung und kein Kachel-Prefetch. Für einen breiten öffentlichen oder kommerziellen Einsatz einen geeigneten Anbieter samt Limits und Attribution auswählen. |
| [ISRIC SoilGrids](https://docs.isric.org/globaldata/soilgrids/) | Modellierter pH in Wasser (0–5 cm) am Suchpunkt, ca. 250 m Auflösung. Dataset-Lizenz CC BY 4.0. REST-API experimentell und ggf. nicht verfügbar. pH allein belegt weder Kalk noch die Bodenverhältnisse an einzelnen Kartenmarkierungen. |
| [Open-Meteo](https://open-meteo.com/en/terms) | 30 vergangene Tage und 7 Prognosetage einschließlich heute. Tagesmittel der Lufttemperatur und Tagessumme Niederschlag, Bodenmodellwerte um 12 Uhr Ortszeit (Temperatur 0 cm, Feuchte 0–1 cm). Raster und Modellwahl variieren regional. Kostenfreier öffentlicher Endpunkt für nichtkommerzielle Nutzung gemäß Anbieterbedingungen. Vor Werbung oder Pro-Tarif Angebot und Datenlizenz prüfen. |
| [BGR](https://www.bgr.bund.de/) | Kandidat für deutsche Boden- und Geodaten. Kartenwerke unterscheiden sich in Maßstab, Abdeckung, Attributen und Lizenz. Vor Integration ein konkretes Produkt samt maschinenlesbarem Zugriff und Nutzungsrechten auswählen. |
| [Copernicus Land Monitoring](https://land.copernicus.eu/en) | Kandidat für flächenhafte Wald- und Landbedeckung. Auflösung und Aktualität hängen vom Produkt ab. Abgeleitete Landbedeckung identifiziert keine einzelnen Bäume und liefert keinen Nachweis eines Pilzfundorts. |

Overpass-Mittelpunkte dienen als Näherung, auch beim Gewässerabstand. Obstflächen sind nicht zwangsläufig Streuobstwiesen. Die App bewertet kartierte Merkmale getrennt für Speise- und Spitzmorchelgruppen. Direkte Bestimmung von Kalk, Auwald, Waldrand und Baumart ist ohne passende Geodaten nur teilweise oder gar nicht möglich. Boden und Wetter werden separat am Suchpunkt ausgewiesen. Die Hinweise sind keine Fundwahrscheinlichkeiten.

Die Cloud benötigt für die Live-Funktionen HTTPS-Zugriff auf `unpkg.com`, `tile.openstreetmap.org`, `nominatim.openstreetmap.org`, `api.open-meteo.com`, `overpass-api.de` und `rest.isric.org`.

## Fundbuch, Fotos und Veröffentlichung

Funde sind standardmäßig privat. Die App übernimmt ältere Funde aus dem lokalen Speicher desselben Web-Ursprungs. Ein anderer Browser, eine andere Domain oder ein anderer Port verfügt über einen eigenen Speicher. „Fundbuch sichern“ exportiert alle Einträge einschließlich Fotos und exakter Koordinaten als JSON. Sicherungen vertraulich aufbewahren. Beim Import werden gleiche IDs ersetzt, andere Funde bleiben erhalten. Bei vielen Fotos kann das Speicherlimit des Browsers erreicht werden.

### Community einrichten

1. Ein Supabase-Projekt bereitstellen. Die Migrationen in `supabase/migrations/` der Reihe nach auf einem Testprojekt anwenden und anschließend über den üblichen Migrationsprozess ausrollen. Bei einer bestehenden Installation zuerst die neue Migration anwenden, damit auch ältere App-Versionen den bisherigen öffentlichen RPC nicht mehr aufrufen können.
2. Unter **Authentication** E-Mail und Passwort aktivieren. Zum Start Konten im Supabase-Dashboard anlegen und bestätigte E-Mail-Adressen verwenden. Die App bietet Anmeldung für bestehende Konten. Offene Registrierung und Passwort-Zurücksetzen sind noch nicht in die App integriert.
3. In `config.js` die HTTPS-Projekt-URL und den öffentlichen Publishable Key setzen. Keinen Service-Role-Schlüssel eintragen. Beim Deployment die statische Anwendung über HTTPS öffnen. Ohne die beiden Einstellungen bleibt die Community deaktiviert. Das lokale Fundbuch funktioniert unabhängig davon.
4. In zwei unabhängigen Browserprofilen prüfen. Als Kontoinhaber im **Profil** anmelden, im **Fundbuch** einen Testfund speichern, eine Art auswählen und explizit freigeben. In der zweiten Sitzung anonym **Öffentliche Meldungen aktualisieren** wählen. Beide Karten verwenden denselben zentralen Feed. Zum Widerruf im Profil **Freigabe zurückziehen** wählen. Beim Löschen eines zuvor mit dem aktuellen Gerät geteilten Fundes zieht die App die Meldung zuerst zurück.

Die App sendet beim Freigeben nur einen kontogebundenen Meldeschlüssel, den Wert aus einer Artenliste und zwei ganzzahlige Rasterindizes. Das feste Raster misst 0,1° × 0,1° (in Mitteleuropa ungefähr 7–8 km × 11 km). Der Marker und seine Regionsangabe stammen aus der Rastermitte. Auch Bereichsabfragen werden vor dem Senden vergröbert. Der öffentliche RPC enthält die deutschen und wissenschaftlichen Artnamen und das Raster. Er enthält keine Benutzeridentität, keinen Meldeschlüssel, kein Funddatum, keine Menge, kein Gewicht, keine Notizen, keine Fotos und keine exakten Koordinaten. Der Datenbankzugriff auf die Meldetabelle ist für Browserrollen gesperrt. Veröffentlichungen und Widerrufe sind durch Supabase Auth kontogebunden. Pro Rasterzelle und Art wird eine gemeinsame Markierung ausgegeben, ohne Anzahl der Meldungen. Meldungen sind fachlich ungeprüft. Unterstützt sind zunächst Speisemorchel-Gruppe, Spitzmorchel-Gruppe und Käppchenmorchel.

Die frühere Tabelle `findings`, private Fotos sowie alle lokalen Funde und Freigabeentwürfe werden bei der Migration erhalten. Der alte öffentliche Feed entfällt. Altmeldungen werden nicht automatisch erneut veröffentlicht. Die privaten Fundbuchdetails synchronisieren sich weiterhin nicht. Sign-in-Daten bleiben nur für die geöffnete Seite im Arbeitsspeicher.

### Community-Erfahrungsberichte

Die Ansicht **Community** liest Erfahrungsberichte und Antworten zentral aus Supabase. Sie verwendet die Kontoanmeldung unter **Profil**. Kostenloser und anonymer Lesezugriff ist möglich. Schreibzugriff erfordert den vom Betreiber serverseitig gesetzten App-Metadatenwert `morelscout_pro: true` (JSON-Boolean). Für die Moderation gilt `morelscout_role: "operator"`. Die Migration liest beide Werte beim jeweiligen Aufruf aus dem aktuellen Auth-Konto. Der Betreiber vergibt sie über die Supabase-Verwaltung beziehungsweise eine vertrauenswürdige Admin-Integration. Die App enthält keine Zahlungs- oder Tarifverwaltung.

Für die Freigabe die neue Migration `202611290002_experiences.sql` nach den bisherigen Migrationen anwenden, Supabase in `config.js` konfigurieren und Testkonten für Pro, kostenlos und Betreiber bereitstellen. In **Community** kann der Betreiber gemeldete Inhalte aufrufen und Beiträge oder Antworten löschen. Eine Post-Löschung entfernt auch zugehörige Antworten, Fotos und Meldungen.

Fotos werden vor dem Versand als verkleinerte PNGs aus den Bildpixeln neu erzeugt. Der Datenbank-RPC entfernt zusätzliche PNG-Metadatenblöcke vor der Speicherung. Der Bericht sendet keine Fundbucheinträge oder Gerätekoordinaten mit. Die optionale Region und der Freitext werden ausdrücklich von der Person eingegeben und öffentlich angezeigt. Berichte und Antworten sind von den vorhandenen Rastermeldungen, dem Fachwissen und der Radar-Auswertung getrennt.

**Prüfung:** Zwei isolierte Chromium-Browserkontexte, darunter eine Mobilansicht mit Touch-Eingabe, wurden mit echtem PostgreSQL, Supabase Auth (GoTrue) und PostgREST lokal getestet. Geprüft wurden Klick, Antippen, Veröffentlichung, anonymes Abrufen, die drei Popup-Felder, Widerruf und Erhalt der privaten Daten. API-Tests bestätigten den gesperrten Zugriff auf die Tabellen, das Entfernen des alten RPC, die Kontotrennung beim Widerruf und die Ablehnung von Dezimalwerten als Rasterindizes. Zusätzlich bestätigte ein PostgreSQL-Rollentest den Schutz alter Funddetails und Fotopfade. Ein gehostetes Produktionsprojekt war für diesen Test nicht eingerichtet.

Die 21 Originalaufnahmen bleiben unter ihren bisherigen Pfaden erhalten. Für Käppchenmorchel, Frühjahrslorchel, Riesenlorchel und Böhmische Verpel fehlen weiterhin überprüfte und für kommerzielle Nutzung freigegebene Bestimmungsfotos. Bei Ergänzungen Urheber, konkrete Lizenz, Quellenlink und erforderliche Attribution pro Foto dokumentieren. Wissenschaftliche Quellen zur weiteren fachlichen Prüfung sind [DGfM](https://www.dgfm-ev.de/), [FloraWeb](https://www.floraweb.de/) und die [Bundesartenschutzverordnung](https://www.gesetze-im-internet.de/bartschv_2005/).

Werbung und Zahlungsabwicklung sind deaktiviert. Dienste sind separat konfigurierbar. Ein kommerziell zulässiger Datenzugriff ist vor der Freigabe sicherzustellen.

## Prüfstand

- Chromium bei 390, 768 und 1440 px: alle fünf Ansichten ohne horizontalen Seitenüberlauf geöffnet.
- Lokale Altdaten übernommen. Eintrag gespeichert, bearbeitet, JSON importiert und einen Eintrag gelöscht.
- 21 Originalbilder per HTTP geprüft. Service Worker speicherte die 38 Dateien der App-Shell. Offline-Neustart erfolgreich.
- GPS-Übernahme, Ortssuche, Habitat-Hinweise samt pH und 21 Wetterzeilen mit simulierten Browser- und API-Antworten geprüft.
- Live-Zugriffe auf alle sechs Dienste in dieser Cloud durch HTTP 403 am Proxy blockiert. Produktive GPS-Berechtigung und Supabase-Regeln benötigen zusätzlich eine geeignete Testumgebung.

## Sprachen und fachliche Freigabe

Im Profil kann zwischen automatischer Erkennung, Deutsch und Englisch gewählt werden. Automatisch verwendet die App die erste unterstützte Sprache in der Prioritätenliste des Browsers und fällt andernfalls auf Deutsch zurück. Eine manuelle Wahl bleibt in diesem Browser gespeichert. Der Wechsel lädt die Ansicht neu und fragt bei ungespeicherten Fundänderungen nach. Bereits gespeicherte Inhalte bleiben erhalten.

`locales/de.js` ist der Referenzkatalog, `locales/en.js` enthält den vollständigen englischen Katalog. Übersetzbare HTML-Knoten und Attribute referenzieren stabile Schlüssel. Arten und Wissen liegen unter `species.*` und `knowledge.*`, während wissenschaftliche Namen und Fotopfade gemeinsam in `species.js` gepflegt werden. Freitext in Funden und von Diensten gelieferte Namen bleiben Originaldaten. Die Ortssuche bittet den Anbieter um Namen in der gewählten Sprache und behält die Suche in Deutschland bei.

Französisch, Italienisch, Polnisch, Tschechisch und Spanisch sind in `i18n.js` registriert. Sie erscheinen erst mit vollständigen Katalogen in der Sprachauswahl. Für eine neue Sprache alle Referenzschlüssel und Platzhalter übernehmen, sprachspezifische Pluralformen ergänzen und den Katalog ins Offline-Manifest in `sw.js` aufnehmen. Danach die Cache-Version erhöhen und Sprachauswahl, Fallback und Offline-Neustart prüfen.

**Veröffentlichungssperre für sicherheitsrelevante Texte:** Der englische Katalog ist eine Entwicklungsfassung ohne dokumentierte fachliche Freigabe. Vor der Veröffentlichung muss eine qualifizierte mykologische Fachperson die Warnungen, Giftigkeits- und Verwechslungsbeschreibungen, Aussagen zur Bestimmung und zum Verzehr sowie die Hinweise bei Vergiftungsverdacht je Sprachfassung gegenlesen. Die Rechts-, Sammel- und Notrufhinweise zusätzlich für das ausdrücklich genannte Land prüfen. Die Freigabe mit Sprache, Datum, Prüfperson und geprüftem Commit dokumentieren. Den Entwicklungsstand vorher weder in den veröffentlichten Branch übernehmen noch über Pages ausrollen. Diese Prüfung gilt erneut bei inhaltlichen Änderungen und für jede weitere Sprache.

Sprachprüfung in Chromium: automatische Erkennung, manuelle Wahl und Speicherung, Abbruch bei ungespeichertem Fund, lokalisierte GPS- und Suchfehler sowie Offline-Wechsel zwischen Deutsch und Englisch. Beide Kataloge wurden auf identische Schlüssel und Platzhalter geprüft.

## Feldbeobachtungen und Umweltanalyse

### Architektur und Umsetzung

Die statische PWA, Leaflet, die bestehenden JSON-Sicherungen, lokale Speicherung und die vorbereitete Supabase-Migration bleiben die Grundlage. `observations.js` enthält vom Browser unabhängige Regeln und Eintragsfelder. `radar.js` kapselt die Anbieterzugriffe, `environment-view.js` stellt Modellwerte dar. Neue Einträge speichern Suchergebnis und optionale Beobachtungen zusammen mit den bisherigen Feldern. Alte Dateien vom Format 1 lassen sich weiterhin importieren. Ein altes explizites „Kein Fund“ mit Anzahl 0 gilt als Nullfund; andere Alteinträge mit Anzahl 0 bleiben unsicher.

1. **Grundlagen umgesetzt.** Das Fundbuch erfasst Funde, Nullfunde, Teilbegehungen, unsichere Fälle und geplante beziehungsweise nicht besuchte Standorte. Optionale Felder erfassen Phänologie samt Datum, Foto und Lage, Bestimmungssicherheit, Farbe, Größe, Zustand, Gewicht, Aufwand, Vegetation, Tieraktivität und Bewirtschaftung. GPS-Genauigkeit und Höhe werden nur übernommen, wenn das Gerät sie liefert. Koordinatenänderungen entfernen diese GPS-Messwerte. Über getrennte Begehungen lassen sich Zustände vor und nach Eingriffen dokumentieren.
2. **Umweltanalyse teilweise umgesetzt.** Open-Meteo liefert Tages- und Stundenfelder für 30 abgeschlossene Ortskalendertage und sieben Prognosetage einschließlich heute. Die Regensummen über 1, 3, 7, 14 und 30 Tage beziehen sich auf abgeschlossene Kalendertage, nicht auf rollierende Stundenfenster. Der Wert um 03:00 ist eine nächtliche Stichprobe; Boden und relative Luftfeuchte verwenden 12:00 Ortszeit. Frosttage im Wetterarchiv basieren auf dem modellierten Luftminimum. ET₀ ist Referenzverdunstung, keine Messung des Wasserverlusts am Standort. Lücken bleiben sichtbar. Die Trockenserie unter 1 mm ist eine reine Wetterbeschreibung ohne Einfluss auf die Saisonphase.
3. **Erklärbare Saison- und Standortansicht umgesetzt.** Nur bei ausdrücklich gewähltem Kraichgau wertet die App datierte eigene Ereignisse aus derselben Region im eingestellten Radius aus. Das jüngste Ereignis bis heute liefert den regionalen Erfahrungszustand. Bei Widersprüchen am jüngsten Tag, fehlenden oder mehr als 21 Tage alten Einträgen bleibt die Phase offen. Die 21 Tage sind eine technische Verfallsgrenze für den Prototyp, keine biologische Konstante. Die App zeigt lokale Suchergebnisse im Radius und gruppiert sie nach Jahr. Unbesuchte Standorte, Nullfunde und Teilbegehungen bleiben unterscheidbar. Diese Zählungen sind Stichproben ohne flächendeckende Erhebung.
4. **Erweiterungen erst mit geeigneten Daten.** Eine nächste Ausbaustufe benötigt regionale automatisierte Phänologie, geprüfte Boden- und Geologiedaten und ausreichend dokumentierte Suchgänge. Standort- und Saisontrennung bei der Validierung sowie unveränderliche Datenstände verhindern die Nutzung späterer Beobachtungen für frühere Prognosen. Hypothesen zur Färbung, Tieraktivität und Bewirtschaftung bleiben sichtbare Beobachtungen ohne Gewichtung. Ein Suchindex, trainiertes Modell, Benachrichtigungen, Synchronisation und Premiumfunktionen bleiben offen.

Die Hangdarstellung verwendet Open-Meteo / [Copernicus DEM GLO-90](https://dataspace.copernicus.eu/explore-data/data-collections/copernicus-contributing-missions/collections-description/COP-DEM). Aus dem Mittelpunkt sowie vier um 180 m versetzten Stichproben werden Gefälle und Gefällerichtung mit zentralen Differenzen angenähert. Unter 1° wird keine Richtung ausgegeben. Die Werte beschreiben die Umgebung im Rastermaßstab. Für Verschattung, Einstrahlung, Geländeformen und Wind wären höher aufgelöste Geländeprofile und ein eigenes Modell erforderlich. Früh-südliche und spät-nördliche Lagen erscheinen als regionale Suchüberlegungen ohne automatische Auf- oder Abwertung.

### Anbieter, Datenschutz und offene Voraussetzungen

- Der [Open-Meteo-Prognoseendpunkt](https://open-meteo.com/en/docs) und die [Höhen-API](https://open-meteo.com/en/docs/elevation-api) antworteten mit den verwendeten Parametern im Live-Test. Das [Wetterarchiv](https://open-meteo.com/en/docs/historical-weather-api) nutzt Tageswerte von Februar bis Juni eines abgeschlossenen Jahres. Die Cloud blockierte den Archivhost. Adapter und Anzeige wurden mit kontrollierten Antworten geprüft. Abdeckung unterscheidet sich nach Modell und Jahr.
- [DWD-Phänologie](https://opendata.dwd.de/climate_environment/CDC/observations_germany/phenology/) wurde als Quelle für geografisch zugeordnete Beobachtungen identifiziert. Die Cloud blockierte den Zugriff. Eine automatische Übernahme braucht geprüfte Produktdateien, Stations- und Höhenzuordnung, Beobachtungs- und Aktualitätsprüfung sowie einen für Browser oder Backend geeigneten Abruf. Die App nutzt bis dahin persönliche Eingaben und zeigt fehlende oder alte Beobachtungen ausdrücklich an.
- Für Boden, Geologie und Schutzgebiete fehlen verifizierte, für die Anwendung geeignete Layer aus BGR, LGRB, LUBW oder Copernicus. Overpass und SoilGrids bleiben optionale Anbieter. Beide Hosts waren in der Cloud nicht erreichbar. Satellit, Geländeraster, Boden- und Geologiekarten, automatische Mulch- und Rodungsflächen sowie Sperrgebiete sind keine aktiven Ebenen. Die Habitatkarten unterscheiden kartierte Merkmale von Feldhypothesen. Fundbuch-Ebenen trennen erfolglose Suchgänge von anderen Beobachtungen.
- Persönliche Einträge, Fotos und exakte Koordinaten bleiben lokal. Wetter-, Terrain- und Habitatabfragen erfolgen auf Anforderung für den Radar-Suchpunkt. Die Fundkarte lädt Kacheln erst nach Zustimmung für die Ansicht. Der Kachelausschnitt kann den ungefähren Aufenthalts- oder Fundbereich verraten. Lokale Sicherungen können exakte Koordinaten und Foto-Metadaten enthalten. Die Community gibt ausschließlich Rasterzellen und Artangaben aus. Private Synchronisation und öffentliche Fotofreigaben sind kein Bestandteil dieses Ablaufs.
- Taxonomische Links verweisen auf die GBIF-Suche und ersetzen keine fachliche Prüfung der Steckbriefe. Die Kraichgau-Referenz 2026 ist qualitativ und enthält keine erfundenen Fundstellen. Alle 21 Originalfotos sind erhalten. Neue Steckbriefe ohne rechtmäßig belegte Fotos bleiben textbasiert. Vollständige Fachquellen pro Aussage und die fachliche Prüfung insbesondere der neu hinzugekommenen Sicherheitsangaben stehen aus.
- Deutsch und Englisch enthalten alle neuen Texte. Französisch, Italienisch und Spanisch bleiben neben Polnisch und Tschechisch vorbereitet, bis vollständige Übersetzungen vorliegen. Für jede Sprachversion gilt die dokumentierte fachliche Freigabe vor der Veröffentlichung.

### Prüfungen

`node --test tests/*.test.mjs` prüft Saisonregeln, Datenlücken, Geländegradienten, Fundbuch-Kompatibilität, Nullfunde, Kataloge, Anbieterparameter und Fehlerfälle. Chromium prüfte Nullfund und Ereigniserfassung, lokale Speicherung und Bearbeitung ohne API-Abfrage, die regionale Auswertung, mobiles Layout, Wetter- und Archivdarstellung mit Testantworten sowie den Offline-Neustart. Es gibt keinen Build-Schritt und keinen konfigurierten Linter. JavaScript kann mit `node --check` geprüft werden.

## GitHub Pages: Beta und Rückfall

Der Branch `feature/morelscout-0.5.1` enthält die redaktionelle Überarbeitung. Alle 21 Betreiberfotos stehen wieder in den Einträgen, denen sie im Rückfallbranch `rollback/morelscout-0.4` zugeordnet sind. Die ausführlichen, noch nicht geprüften Giftigkeits- und Verwechslungsbeschreibungen der Einzelporträts bleiben ausgeblendet. Der allgemeine Bestimmungshinweis und das Fachkapitel führen die Sicherheitsinformationen zusammen.

1. Den Pull Request auf GitHub prüfen und nach erfolgreicher Prüfung in `main` übernehmen.
2. Unter **Settings → Pages → Build and deployment** die aktuelle Quelle kontrollieren. Falls bereits **Deploy from a branch → main → /(root)** aktiv ist, löst die Übernahme die Bereitstellung aus. Falls eine andere Quelle aktiv ist, deren Bereitstellungsprozess prüfen, bevor die Einstellung geändert wird. Für die direkte statische Veröffentlichung aus dem Repo-Stamm `main` und `/(root)` wählen. Die App benötigt keinen Build.
3. Unter **Actions** den Pages-Lauf prüfen und die in **Settings → Pages** angezeigte URL öffnen. Den Titel „MorelScout 0.5.1 Beta“, die Fotozuordnungen, GPS, Wetter und das lokale Fundbuch testen. Eine zuvor installierte PWA nach dem Update vollständig schließen und erneut öffnen.
4. Für einen Rückfall bei Veröffentlichung aus einem Branch in **Settings → Pages** vorübergehend **`rollback/morelscout-0.4` → `/(root)`** wählen. Der Branch zeigt auf Commit `3283f6d`. Bei einer dauerhaften Rückkehr den Merge mit einem neuen Revert-Commit rückgängig machen. Keine Branch-Historie überschreiben. Vor der Rückkehr beta-eigene Funde exportieren, da 0.4 das erweiterte Beta-Fundbuch nicht anzeigt.

Der Wissensbereich enthält zwölf Kapitel auf Deutsch und Englisch in vier Themenblöcken. Radar und Inhaltsübersicht verlinken direkt auf die passenden Abschnitte. `knowledge.js` ordnet Literatur und Datenquellen den Kapiteln zu. Die Blühtabelle erklärt den lokalen Saisonverlauf. Das regionale Modell zeigt bei Birnenblüte eine späte Saisonphase. Ausführliche sicherheitsrelevante Texte und ihre Übersetzungen benötigen weiterhin eine dokumentierte fachliche Freigabe vor der Veröffentlichung.

Radar und Fundbuch teilen Suchpunkt, Ortsname, Kartenausschnitt, Zoom und Radius. Diese Angaben werden lokal gespeichert. „Mein Standort“ wählt den per GPS ermittelten Suchpunkt ausdrücklich aus. „GPS als Fundpunkt übernehmen“, Kartenklick und Koordinateneingabe im Fundbuch ändern nur den Fundentwurf. Für die Fundkarte gilt weiterhin die gesonderte Zustimmung zum Laden externer Basiskarten.

Chromium prüfte mit echtem Leaflet und simulierten Orts- und GPS-Antworten den Wechsel zwischen Lübbenau, Aachen und München, die Rückkehr per GPS, die lokale Wiederherstellung des Suchgebiets und die sofortige Aktualisierung beider Karten beim Anlegen, Bearbeiten und Löschen.

## Bildpaket

Die 40 zusätzlichen Webkopien liegen unter `bilder/`. `bildzuordnung.json` enthält die redaktionellen Zuordnungen. Die Art- und Pflanzenkarten sowie ausgewählte Wissensartikel nutzen denselben Katalog. Die Zuordnungen sind vorläufig. Die Maiglöckchen-Darstellung ist als KI-Illustration markiert und die Knospenzeichnung liegt im Archiv. Alle 21 bisherigen Originalfotos unter `photos/` bleiben erhalten.

Bei einem erneuten Import beide ZIP-Teile in dasselbe Verzeichnis entpacken. Mit Python und Pillow aus dem Repository `python3 scripts/import-images.py VERZEICHNIS` ausführen, wobei `VERZEICHNIS` den Ordner `bilder/` enthält. Der Import setzt alle 40 Dateien voraus und erstellt Webkopien mit maximal 1600 Pixeln an der längsten Seite ohne EXIF- und XMP-Daten. Bereits geladene Paketbilder bleiben im Offline-Cache verfügbar.

## Automatische Habitatsuche

Im Radar einen Ort oder GPS, einen Radius (5, 10, 25 oder 50 km), eine Art und die Mindesteignung wählen. Die Suche benötigt kein Konto. Overpass liefert OSM-Umrisse innerhalb der Radiusabfrage. Die App zeigt die kartierten Flächen als Polygone und Multipolygone einschließlich geschlossener Innenringe. Die Flächen werden nicht am Radius abgeschnitten. Ein Klick, Tippen oder Enter auf einer fokussierten Fläche öffnet Details. Suchziele werden auf dem Gerät gespeichert und sind in einem eigenen Abschnitt wieder aufrufbar.

### Datenquellen und Grenzen

- **OpenStreetMap / Overpass:** `overpass-api.de`, alternativ `overpass.kumi.systems`. Abgerufen werden Obstflächen (einschließlich ausdrücklich als Streuobst getaggter Flächen), Wald, Gehölz-Feuchtgebiete und kartierte Rodungsflächen. Gewässer, Gräben und Wege liefern Nähehinweise. Baumarten stammen aus vorhandenen Flächen-Tags. Waldgrenzen sind Geometrien; eine geeignete Waldrandstruktur, das Bestandsalter, Staunässe und Wegmaterial lassen sich daraus nicht ableiten. Abfragen sind auf 650 Flächen und 500 Kontextobjekte begrenzt; am Limit und bei nicht darstellbaren Geometrien weist die App auf Teilergebnisse hin. Erfolgreiche Antworten werden im Arbeitsspeicher 20 Minuten vorgehalten. [Overpass-Dokumentation](https://wiki.openstreetmap.org/wiki/Overpass_API)
- **Open-Meteo / Copernicus:** Wetter- und Höhendaten für den Stichpunkt der ausgewählten Fläche, nicht flächendeckend. Aus 5 Höhensamples werden Neigung und Ausrichtung angenähert. Das Modell beschreibt keine gemessene Besonnung oder das örtliche Mikroklima. Wetter wird 30 Minuten, Höhen- und Bodendaten 24 Stunden im Arbeitsspeicher zwischengespeichert.
- **SoilGrids:** Optionaler pH-Modellwert für 0–5 cm Tiefe am Flächenstichpunkt. Ein pH-Wert ist kein Kalknachweis und verändert den OSM-basierten Habitatindex nicht. Bei fehlender Antwort bleibt der pH unbekannt. [SoilGrids-Dokumentation](https://docs.isric.org/globaldata/soilgrids/)
- **Deutschland:** BGR und Landesdienste wie LGRB wurden als Quellen für Boden- und Geologiekarten geprüft. Die Cloud blockierte die Diensthosts. Ein verlässlicher, länderübergreifender Abruf von Geologie, Kalkgehalt und kleinräumigen Bodenübergängen ist noch nicht angeschlossen. [BGR-Geoviewer](https://geoviewer.bgr.de/) · [LGRB](https://lgrb-bw.de/)

Der **Habitatindex** addiert positive, kartierte Hinweise je Art. Die Stufen beginnen bei 1, 3 und 6 Punkten. Ohne positive Hinweise ist die Datenlage unzureichend. Im Modus „Alle“ bestimmt das am stärksten unterstützte Artenprofil die Flächenfarbe. Fehlende Merkmale ziehen keine Punkte ab. Die Profile nutzen unter anderem Obstflächen und Esche für die Speisemorchel, Birke und Wege für die Spitzmorchel sowie Pappel, Kirsche und Gräben für die Käppchenmorchel. Wetter und Jahreszeit ändern diese Standorteignung nicht.

Der **Wachstumsindex** zählt erfüllte Bedingungen unter den verfügbaren Werten. Vorläufige Schwellen: 6–18 °C Bodentemperatur bei 6 cm Tiefe, 0,15–0,40 m³/m³ Bodenfeuchte bei 0–1 cm und mindestens 5 mm Niederschlag über sieben vollständig abgeschlossene Ortstage. Als vierte Bedingung kann eine zeitnahe lokale Phänologiebeobachtung eine aktive Saisonphase anzeigen. Unter zwei verfügbaren Werten bleibt der Index unbekannt. Diese Schwellen und Habitatpunkte sind nicht wissenschaftlich kalibriert und keine Fundwahrscheinlichkeiten.

### Prüfung

| Region | Live-Abfrage aus der Cloud |
| --- | --- |
| Kürnbach | Beide Overpass-Hosts vom Cloud-Proxy gesperrt (403) |
| Oberderdingen | Beide Overpass-Hosts vom Cloud-Proxy gesperrt (403) |
| Bretten | Beide Overpass-Hosts vom Cloud-Proxy gesperrt (403) |
| Kraichgau | Beide Overpass-Hosts vom Cloud-Proxy gesperrt (403) |
| Lübbenau (Spreewald) | Beide Overpass-Hosts vom Cloud-Proxy gesperrt (403) |

Die Open-Meteo-Höhen- und Wetterabfragen für einen Kraichgau-Stichpunkt lieferten HTTP 200. SoilGrids, BGR und LGRB waren in der Cloud gesperrt. Zum Wiederholen der regionalen Live-Prüfung aus einem Netz mit Overpass-Zugriff nacheinander nach den fünf Ortsnamen suchen, zunächst 5 km wählen und die Treffer mit den verlinkten OSM-Objekten vergleichen. Kontrollierte Testdaten dienen nur der automatisierten Prüfung der Verarbeitung und sind nicht in der App hinterlegt.


### Auwaldprofil für Speisemorcheln

Das Radar zeigt bei kartierten Gehölzen mit Gewässernähe oder Überflutungshinweis sowie bei kartiertem Sumpfwald ein mögliches Auwaldprofil. Kartierte Eschen und Eichen sind positive Hinweise. Das Streuobstwiesenprofil bleibt separat. Kalkgehalt, Staunässe, Bodenbewuchs, Blätterdach und Bärlauchblüte werden ohne Vor-Ort-Prüfung als unbekannt behandelt. Im Flächendetail lassen sich diese Feldmerkmale für die aktuelle Ansicht ergänzen. Die grundsätzliche Habitateignung und die Feldzeichen zum Ende der Hauptsaison erscheinen getrennt von den Wetterwerten. Boden-pH aus SoilGrids bestätigt keinen Kalkgehalt.

## Mobile Ladezeitprüfung vom 29.11.2026

Der Vergleich verwendet die Radar-Startseite aus Commit `4ec8b70` und den Stand von `feature/pagespeed`. Die lokalen Werte sind Mediane aus je drei Kaltstarts mit Lighthouse 13.6.0, Chromium 156, dem mobilen Standardprofil (simuliert, 150 ms RTT, 1,6 Mbit/s, CPU-Faktor 4) und derselben lokalen gzip-fähigen HTTP-Konfiguration. Die OpenStreetMap-Kacheln wurden live abgerufen. Im Labor wurde die Zertifikatsprüfung für den Cloud-Proxy ausgesetzt. GitHub Pages antwortete aus der Messumgebung mit HTTP 403. Der Vergleich misst daher weder die produktive Bereitstellung noch die reale Cache-Header-Konfiguration von GitHub Pages.

| Kennzahl | Mobiler PageSpeed-Ausgangsbericht | Lokal vorher | Lokal nachher |
| --- | ---: | ---: | ---: |
| Performance | 84 | 84 | 97 |
| Barrierefreiheit | 100 | 100 | 100 |
| Best Practices | 96 | 92 | 96 |
| SEO | 91 | 91 | 100 |
| First Contentful Paint | 1,5 s | 1,47 s | 0,76 s |
| Largest Contentful Paint | 3,6 s | 4,09 s | 2,35 s |
| Total Blocking Time | 0 ms | 126 ms | 107 ms |
| Cumulative Layout Shift | 0,135 | 0,030 | 0,020 |
| Speed Index | 2,6 s | 1,67 s | 0,88 s |
| Geschätzte Einsparung bei Render-Blockern | 740 ms | 836 ms | 88 ms |

Leaflet bleibt bei Version 1.9.4 und wird lokal mit Lizenz ausgeliefert. Das Karten-Stylesheet wird erst bei Kartenbedarf geladen. Die anfänglich sichtbare zentrale Radar-Kachel erhält Ladepriorität. Lexikon und Wissensartikel werden beim ersten Aufruf ihrer Ansicht aufgebaut. Der Lighthouse-Hinweis zu ungenutztem JavaScript betrifft nach der Änderung vor allem Leaflet. Die Startseitenmessung deckt spätere Karteninteraktionen und Fundbuchfunktionen nur teilweise ab.

Die 61 Galeriequellen liegen in beiden Bildrichtungen bei mindestens 900 Pixeln. Die 210-Pixel-Vorschauserie hat zusammen 1,20 MB, die 420-Pixel-Serie 3,87 MB und die Originale 24,00 MB. Das sind Paketgrößen. Pro sichtbarem Foto lädt der Browser eine passende Vorschau. Die Vergrößerung öffnet weiterhin die unveränderte Quelldatei. Vorschauen lassen sich mit `python scripts/make-previews.py` und Pillow reproduzieren. Bei Änderung einer Quelldatei die Vorschauen neu erstellen und ihre Cache-Version aktualisieren. Lighthouse beanstandete auf der Radar-Seite die OpenStreetMap-Kacheln und den Leaflet-Markerschatten auf dem simulierten hochauflösenden Display. Für höhere Auflösung müssten mehr Kartendaten übertragen oder ein anderer Dienst eingesetzt werden. Die Kartenbilder bleiben im bisherigen Format.

Der Service Worker prüft Anwendungsdateien bei einer Navigation für die Online-Nutzung, aktualisiert den versionsgebundenen Cache und verwendet ihn offline. Gleichbleibende Vorschaubilder werden aus dem Browsercache bedient. Die 21 ursprünglichen Lexikonfotos werden ab 15 Sekunden nach Abschluss des Seitenladens im Hintergrund für die spätere Offline-Vergrößerung zwischengespeichert. GitHub Pages bietet für dieses Repository keine Konfiguration eigener Sicherheits- oder Cache-Header. Die HTML-CSP beschränkt Skripte und Formularziele auf die eigene Herkunft und sperrt Objekt-Einbettung sowie die Änderung der Basis-URL. Karten, Bilddaten und konfigurierbare API-Verbindungen funktionieren weiterhin. Lighthouse weist weiterhin auf eine HTTP-Header-CSP und Trusted Types hin.

Geprüft wurden JavaScript-Tests, Radar und Fundbuch im Browser, die bestehende Rasterfreigabe, Community mit lokalem Supabase-Backend, Galerie-Vorschau und Originalvergrößerung, direkte Wissenslinks sowie Offline-Zugriff und der Wechsel vom vorherigen Service Worker.
