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

Öffentliche Sichtbarkeit im lokalen Formular ist ein Entwurf. Für Konten, Upload und Freigabe ist eine bereitgestellte Datenbank mit angeschlossenem Auth- und Veröffentlichungsablauf erforderlich. Im Repository liegen die Migration mit serverseitigen Regeln und ein optionaler öffentlicher Karten-Leseclient.

1. Ein Supabase-Testprojekt bereitstellen und die Migration in `supabase/migrations/` anwenden. Auth-Anbieter, HTTPS-Weiterleitungen und erlaubte Domains für die Bereitstellung konfigurieren.
2. Für den optionalen Kartenfeed Projekt-URL und den öffentlichen Publishable Key in `config.js` setzen. Service-Role-Schlüssel ausschließlich in vertrauenswürdiger Serverumgebung verwenden.
3. Betreiberrolle über Supabase Admin Auth in `app_metadata.morelscout_role = "operator"` setzen. Rollenänderungen greifen mit erneuertem JWT. Der vertrauliche Fotobucket erlaubt Uploads in den eigenen UUID-Ordner und Lesezugriff für Eigentümer und Betreiber.
4. Die App für Kontoregistrierung und Login, Upload von Fotobelegen, Schreiben und Bearbeiten von Meldungen sowie einen Moderationsablauf ergänzen. Ungeprüfte öffentliche Meldungen werden im Kartenfeed orange dargestellt. Der Betreiber prüft Fotos und bestätigt über `review_finding`. Eigene Funde älter als 30 Tage können über denselben RPC ausdrücklich als historisch und betreiberbestätigt freigegeben werden.
5. Vor Aktivierung mit zwei Testkonten und einer Betreiberrolle prüfen: Fremdzugriff auf private Datensätze abweisen, Fotopflicht erzwingen, Rolleneskalation abweisen, Änderungen bestätigen lassen, ungefähre Koordinaten nur gerundet ausgeben. Der öffentliche RPC liefert keine Notizen, Eigentümer-ID oder Fotos. Gerundete Koordinaten können zusammen mit anderen Informationen Rückschlüsse auf einen Fundort zulassen.

Die 21 Originalaufnahmen bleiben unter ihren bisherigen Pfaden erhalten. Für Käppchenmorchel, Frühjahrslorchel, Riesenlorchel und Böhmische Verpel fehlen weiterhin überprüfte und für kommerzielle Nutzung freigegebene Bestimmungsfotos. Bei Ergänzungen Urheber, konkrete Lizenz, Quellenlink und erforderliche Attribution pro Foto dokumentieren. Wissenschaftliche Quellen zur weiteren fachlichen Prüfung sind [DGfM](https://www.dgfm-ev.de/), [FloraWeb](https://www.floraweb.de/) und die [Bundesartenschutzverordnung](https://www.gesetze-im-internet.de/bartschv_2005/).

Werbung und Zahlungsabwicklung sind deaktiviert. Dienste sind separat konfigurierbar. Künftige Pro-Berechtigungen bei Bedarf serverseitig prüfen und einen kommerziell zulässigen Datenzugriff vor der Freigabe sicherstellen.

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
- Persönliche Einträge, Fotos und exakte Koordinaten bleiben lokal. Wetter-, Terrain- und Habitatabfragen erfolgen auf Anforderung für den Radar-Suchpunkt. Die Fundkarte lädt Kacheln erst nach Zustimmung für die Ansicht. Der Kachelausschnitt kann den ungefähren Aufenthalts- oder Fundbereich verraten. Lokale Sicherungen können exakte Koordinaten und Foto-Metadaten enthalten. Öffentliche Freigabe, Synchronisation, anonymisierte Statistiken und eine Bereinigung von EXIF-Daten vor späterer Veröffentlichung erfordern einen eigenen geprüften Ablauf.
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
