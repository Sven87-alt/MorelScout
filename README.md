# MorelScout 0.7.0 Beta

Statische Progressive Web App für die Erkundung von Morchel-Lebensräumen und ein lokales Fundbuch. Sie benötigt keinen Build und keine Paketinstallation.

## Versionshinweise

- Private Fundbücher sind lokal nach Konto getrennt. Bestehende JSON-Sicherungen können ins gewünschte Konto importiert werden.
- Im Radar fließen öffentlich gemeldete Morchelfunde als Jahresübersicht nach grober Rasterzelle und Morchelgruppe ein. Die Übersicht enthält keine Angaben zum meldenden Konto.
- Die PWA lädt ihre Startmodule offline. Historische Importe werden vor der Kartenanzeige validiert. Neue iNaturalist-Kandidaten stehen zur Prüfung als Workflow-Artefakt bereit.
- Dieser Versionsstand ist zur Prüfung vorbereitet. Der [Freigabeaudit](RELEASE_AUDIT_0.7.md) dokumentiert die offenen Voraussetzungen für die öffentliche Beta.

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

### Experimentelle regionale Morchelsaison

Der Jahresbalken zeigt je Monat die Abschnitte 1–7, 8–14, 15–21 und 22–Monatsende, getrennt für Spitz- und Speisemorcheln. Der Kalender verwendet Europe/Berlin. Das deutschlandweite Grundfenster ist Februar (gering), März (mäßig), April (gut) und Mai (mäßig). Juni ist im Monatsüberblick sehr gering. Vom 1. bis 7. Juni bleibt die Stufe auf „sehr gering“ begrenzt, ab dem 8. Juni und von Juli bis Januar auf „außerhalb“. Die Begrenzung gilt unabhängig vom Wetter. Der Jahresbalken verwendet historische Wochenwerte und kennzeichnet zusätzlich die Wetterstufe des ersten verfügbaren Tages im jeweiligen Abschnitt. Die Karten darunter zeigen heute und jeden der nächsten sieben Tage separat.

| Lokal gespeicherter Fundhinweis | Verwendung und Grenzen |
| --- | --- |
| Westmecklenburg. Die [Wanderung 2024](https://www.steinpilz-wismar.de/cms/?cat=1688) beschreibt Mitte April bis Mitte Mai als typische Zeit. Der [Aprilbericht 2025](https://www.steinpilz-wismar.de/cms/?cat=1814) meldet am 21. April Speisemorcheln aus Wiligrad und Spitzmorcheln aus Rostock auf Rindenmulch. Der [Aprilbericht 2026](https://www.steinpilz-wismar.de/cms/?cat=1872) dokumentiert erneut Speisemorcheln in der zweiten Aprilhälfte. | Im Umkreis von 95 km um den groben Raumanker Wismar ist der frühe April für Speisemorcheln eine Stufe niedriger, der frühe Mai eine höher. Einzelne Spitzmorcheln auf Rindenmulch erlauben keine belastbare Anpassung für die gesamte Gruppe. |
| Niederbayern. Der [Pilzticker vom März 2024](https://www.passion-pilze-sammeln.com/pilzticker_bayern_136.html) beschreibt einen frühen Verlauf. Die [Folgeausgabe](https://www.passion-pilze-sammeln.com/pilzticker_bayern_137.html) dokumentiert Spitzmorcheln am 23. März im Landkreis Passau und Speisemorcheln am 1. April in den Innauen. [BUND Naturschutz](https://dingolfing-landau.bund-naturschutz.de/pilze-in-unserem-landkreis/pilz-presseartikel/spitzmorchel) beschreibt Funde beider Gruppen im April und Mai. Ein [Artensteckbrief](https://123pilzsuche.de/daten/details/Spitzmorchel.htm) nennt Mitte Mai als häufiges Ende für Spitzmorcheln in Bayern. | Im Umkreis von 105 km um den groben Raumanker Niederbayern steigt die Spitzmorchelstufe ab 22. März um eins, ab 22. Mai sinkt sie um eins. Der frühe Speisemorchelfund im Inn bestätigt die Aprilorientierung. |
| Deutschland und Höhenlagen. Das [BfR](https://www.bfr.bund.de/cm/350/risiko_pilze.pdf) nennt April und Mai für Speisemorcheln. Ein [Pilzführer](https://groenning.de/download/Fuehrer_fuer_Pilzfreunde.pdf) beschreibt späteres Erscheinen im Gebirge und seltene Funde Anfang Juni. | Außerhalb der beiden Pilotprofile gilt die deutschlandweite Ausgangsbewertung. Kein Fundbericht wird als regionale Vollerfassung oder Fundwahrscheinlichkeit verstanden. |

MorelScout speichert ausschließlich eigene, grobe Zusammenfassungen der Quellen und Modellregeln. Fotos, Originaltexte, Einzelfundkoordinaten und fremde Statistiken werden nicht übernommen. Die [GBIF-Fundmeldungen](https://www.gbif.org/taxon/5V59) und die [DGfM-Kartierung](https://www.dgfm-ev.de/de/naturschutz/pilze-deutschlands) wurden als Quellen geprüft. Die GBIF-API war aus der Cloud mit HTTP 403 blockiert. Für spätere Importe sind die jeweilige CC-Lizenz je GBIF-Datensatz, Quellenattribution, Deduplikation, Datumsgenauigkeit, räumliche Auflösung und Taxonomie separat zu prüfen. Soweit für Fundberichte keine Weiterveröffentlichungslizenz ausgewiesen ist, dienen sie nur als verlinkte Quelle der qualitativen Zusammenfassung.

- **Klimapilot:** DWD-CDC-Stationsmittel für März und April 1991–2020, entnommen dem [Wetteratlas](https://wetteratlas.de/daten-und-methodik). Die nächste der sechs Referenzen innerhalb von 40 km kann einen späten März oder frühen April im Pilotprofil ohne spezifische Fundregel um eine Stufe absenken, wenn ihr Zweimonatsmittel unter 7,5 °C liegt. Ab 650 m modellierter Geländehöhe reduziert das Pilotprofil die Einstufung vom 15. März bis 14. April um eine Stufe. Klimareferenzen und Raumanker sind in [seasonal-outlook.js](seasonal-outlook.js) hinterlegt.
- **Lokale Funde:** Die Modellfunktion akzeptiert zeitlich und räumlich zuordenbare, normalisierte Fundmeldungen. Drei verschiedene frühere Kalenderjahre mit positiven Funden derselben Gruppe im selben Wochenabschnitt und aktuellen Suchradius erhöhen die historische Stufe um eins. Nullfunde und unklare Arten zählen dafür nicht. Derzeit gehen nur private Fundbucheinträge ein. Der Modelleingang kann später mit einer validierten und freigegebenen Community-Stichprobe gespeist werden.
- **Wetter:** Die bestehende [Open-Meteo-Forecast-API](https://open-meteo.com/en/docs) liefert 30 vergangene Tage, heute und sieben Folgetage. Daten werden mit dem Wetterpanel geteilt und pro Punkt für 15 Minuten zwischengespeichert. Außerhalb des relevanten Zeitraums fordert die Saisonansicht keine Wetterdaten an. Berücksichtigt werden Bodentemperatur in 6 cm Tiefe, Vergleich der letzten zwei Dreitagesmittel am Mittag, Luftmittel der letzten drei Tage, Niederschlag der letzten 7, 14 und 30 Tage, Frost unter 0 °C und aufeinanderfolgende Tage mit weniger als 1 mm Regen. Für den Ausblick werden entsprechende Vorhersagewerte verwendet.
- **Wetterregeln Februar bis Mai:** Höchstens eine Stufe Abwertung bei Boden unter 6 °C (Spitzmorcheln) bzw. 8 °C (Speisemorcheln), Luftmittel unter 5 °C, Frost, Bodenabkühlung über 1,5 °C oder Trockenheit. Letztere setzt weniger als 4 mm in sieben Tagen und zusätzlich mindestens sieben trockene Tage in Folge, unter 9 mm in 14 Tagen oder unter 18 mm in 30 Tagen voraus. Eine Aufwertung setzt vollständige Daten, keine ungünstigen Signale, Luftmittel ab 7 °C, ausreichend warmen Boden, einen Trend ab −0,5 °C und mindestens 7/12/20 mm Regen in den drei Fenstern voraus. Fehlende Modellwerte werden angezeigt und führen zu keiner Aufwertung.
- **Junigrenze:** Ein spezifischer Hinweis auf mögliche späte Funde erscheint bei kühler Klimareferenz oder ab 650 m und vollständigen relevanten Wetterdaten mit frostfreien, nicht trockenen Bedingungen, Boden über der artspezifischen Schwelle, Luftmittel 7–16 °C und mindestens 7 mm Regen in sieben Tagen. Das ist eine experimentelle Regel und ändert die rote Stufe nicht.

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

Im Radar einen Ort oder GPS und einen Radius von 5, 10, 25 oder 50 km wählen. Die Karte zeigt gespeicherte Umrisse in drei Farben für Streuobstwiesen und andere Obstflächen, Auwaldstandorte sowie Nadelwald-Wiesen-Übergänge. Amtliche Auwald-Biotope und potenzielle Standorte sind im Detail als solche bezeichnet. Weitere kartierte Flächen aus der bisherigen Live-Suche erscheinen bei Bedarf in Grau. Gestrichelte Punkte aus der Live-Suche laden ihren kartierten Umriss bei Auswahl nach. Die Ergebnisse sind nach Entfernung sortiert.

Die Fläche lässt sich als privates Suchziel lokal speichern. Die Detailansicht bietet Suchhinweise je Lebensraum, die Entfernung zum Suchpunkt und die Datenquelle. Wetter und Saison stehen in eigenen Bereichen bereit.

### Datenquellen und Grenzen

- **OpenStreetMap / Overpass.** Die App sendet formularcodierte POST-Anfragen mit `Accept: application/json` an `overpass-api.de` und bei Bedarf an `overpass.private.coffee`. Die Vorschau lädt Tags und Mittelpunkte von bis zu 325 Objekten je Kategorie. Wald, Gehölz-Feuchtgebiete und kartierte Rodungsflächen bilden die zweite Kategorie. Erst bei Auswahl wird die Geometrie des einzelnen OSM-Objekts abgerufen. Die Gewässerabfrage sucht bis 250 m und die Wegeabfrage bis 80 m rund um das OSM-Objekt, jeweils mit bis zu 500 Wegen. Die Bewertung verwendet weiterhin die bestehenden Abstände von 250 m zu Gewässern, 120 m zu Gräben und 80 m zu Wegen. Die App kennzeichnet gekürzte oder fehlgeschlagene Teilergebnisse. Vollständige Antworten werden 20 Minuten direkt wiederverwendet und auf demselben Gerät über einen Seitenneustart hinweg in Cache Storage vorgehalten. Bei einem fehlgeschlagenen Abruf können gültige gespeicherte Antworten bis zu sieben Tage alt sein. Die Oberfläche kennzeichnet sie mit dem Abrufdatum. Der Cache speichert bis zu 100 Einträge à 512 KiB und lässt sich über die Website-Daten des Browsers löschen. Pro Tab läuft höchstens eine Overpass-Anfrage gleichzeitig. Pro Teilabfrage wird jeder Host höchstens einmal versucht. Nach HTTP 403, 406 oder 429 pausiert die App Anfragen an den betreffenden Host mindestens eine Minute und berücksichtigt, soweit im Browser verfügbar, `Retry-After`. [Overpass-Dokumentation](https://wiki.openstreetmap.org/wiki/Overpass_API)
- **Open-Meteo / Copernicus.** Die Wetter- und Geländebereiche verwenden den gewählten Suchpunkt. [Open-Meteo-Dokumentation](https://open-meteo.com/en/docs)

### Live-Versuche aus Codex Cloud am 29. November 2026

Nominatim lieferte alle vier Suchpunkte. Die Prüfung sendete die Vorschauabfragen des Radars für beide Flächengruppen mit Formular-POST, `Accept: application/json` und GitHub-Pages-Origin. Das Zeitlimit dieser Messreihe betrug acht Sekunden pro Anfrage. Beim Ersatzserver `overpass.private.coffee` lehnte der Proxy alle 24 CONNECT-Versuche mit HTTP 403 ab.

| Ort und Suchpunkt | Radius | `overpass-api.de` Obst / Wald |
| --- | --- | --- |
| Flehingen (49.0872196, 8.7806978) | 5 km | HTTP 406 / HTTP 503 |
| Flehingen | 10 km | HTTP 503 / HTTP 406 |
| Flehingen | 25 km | HTTP 503 / HTTP 406 |
| Oberderdingen (49.0626654, 8.8021324) | 5 km | HTTP 406 / HTTP 503 |
| Oberderdingen | 10 km | HTTP 406 / HTTP 503 |
| Oberderdingen | 25 km | HTTP 406 / Zeitlimit |
| Kürnbach (49.0775127, 8.8456259) | 5 km | Zeitlimit / Zeitlimit |
| Kürnbach | 10 km | Zeitlimit / HTTP 503 |
| Kürnbach | 25 km | Zeitlimit / Zeitlimit |
| Bretten (49.0434861, 8.7029697) | 5 km | Zeitlimit / HTTP 503 |
| Bretten | 10 km | HTTP 503 / Zeitlimit |
| Bretten | 25 km | HTTP 406 / HTTP 503 |

Die Cloud-Allowlist enthielt `overpass-api.de` und den früheren Ersatzhost `overpass.kumi.systems`. Der frühere Host lieferte für die kleine Zählabfrage innerhalb von 15 Sekunden keine Antwort. Der aktuelle Ersatzhost `overpass.private.coffee` war außerhalb der Allowlist. Beim Hauptserver kam der CONNECT-Tunnel zustande. Eine kleine Zählabfrage im Radius von 1 km lieferte sowohl mit URL-kodiertem GET als auch mit Formular-POST `HTTP 406`, `Content-Type: text/html` und eine generische nginx-Fehlerseite. Der GET auf `/api/status` und ein GET auf `/api/interpreter` ohne Abfrage lieferten dieselbe Seite. Das spricht gegen einen Fehler des Abfrageformats oder der Abfragegröße. Welche Regel auf dem Netzwerkpfad oder am Server den 406 ausgelöst hat, ließ sich aus der Antwort nicht bestimmen.

In keiner der zwölf Orts-/Radiuskombinationen kam verwertbares Live-JSON von Overpass zurück. Das vom Betreiber beobachtete Teilergebnis für Flehingen mit 56 Hinweisen bei 5 km stammt aus einem separaten Live-Test. Der konkrete Umriss der Langen Löhre konnte unabhängig von Overpass per Nominatim geprüft werden.

### Simulation und Funktionstest auf GitHub Pages

`node --test tests/*.test.mjs` verwendet simulierte Overpass-Antworten für die gestaffelte Anzeige, Serverwechsel, Teilantworten, Abbruch, Cache und HTTP 429. Ein zusätzlicher Chromium-Test mit simulierten Antworten prüfte die Karte bei 412 Pixeln Breite, Zwischenstände bei verzögerten Antworten und die Anzeige bei Ausfall der Gewässerabfrage und SoilGrids.

1. Nach der Bereitstellung die [MorelScout-Pages-Version](https://sven87-alt.github.io/MorelScout/#radar) in einem frischen Browserprofil aus dem regulären Netz öffnen. In den Entwicklertools **Netzwerk** öffnen, das Protokoll behalten und nach `interpreter` filtern.
2. **Flehingen**, **Oberderdingen**, **Kürnbach** und **Bretten** einzeln auswählen. Pro Ort je einen Scan mit **5, 10 und 25 km** vollständig durchlaufen lassen. Pro Scan Status, Anzahl der sichtbaren Treffer, Fortschritt und HTTP-Antwort je Teilabfrage festhalten. Ein Live-Erfolg erfordert parsebares Overpass-JSON mit einem `elements`-Array. Ein leeres Array ohne `remark` ist eine gültige Antwort für eine leere Kategorie.
3. Vor der ersten Flächenauswahl prüfen, dass die reguläre Suche zwei nacheinander ausgeführte Vorschauabfragen mit `out tags center` sendet. Sobald eine Kategorie Treffer zurückgibt, erscheinen ihre Punkte. Zum Sichtprüfen des Zwischenstands kann die Browser-Netzwerkdrosselung verwendet werden.
4. Einen Punkt auswählen. Der verlinkte Eintrag bei OpenStreetMap muss dieselbe OSM-ID haben wie die Detailanfrage. Der Umriss muss vor den ergänzenden Standortdaten erscheinen. Im Netzwerkprotokoll prüfen, dass nur der ausgewählte Umriss sowie die lokalen Gewässer- und Wegeabfragen folgen. Bei Teilfehlern bleiben geladene Flächen und belegte Hinweise sichtbar.
5. Dieselbe Suche nach einem Neuladen wiederholen und prüfen, dass für frische gespeicherte Antworten keine Overpass-Anfrage erneut gesendet wird. Bei einem Ausfall HTTP-Status, Antworttyp, Host und sichtbaren Status festhalten. Eine fehlende Antwort oder abgelaufene Anfrage als blockiert erfassen.

### Frühere Prüfungen zur Standortanalyse in Baden-Württemberg

Für „Lange Löhre“ bei Zaisenhausen (OSM-Way `48252415`) lieferte Nominatim am 29. November 2026 live HTTP 200, CORS-Freigabe und ein Polygon mit 61 Koordinaten einschließlich Ringschluss. Die Einzelabfrage dient als Ersatz, wenn beim Öffnen einer Fläche kein nutzbarer Overpass-Umriss vorliegt. Sie fragt ausschließlich die bereits bekannte OSM-ID ab. Der Radar-Scan selbst löst keine Nominatim-Abfragen aus. Orts- und Umrissabfragen laufen pro Tab nacheinander mit mindestens einer Sekunde Abstand, erfolgreiche Umrisse sind 24 Stunden frisch und werden bei verfügbarer Cache Storage bis zu sieben Tage für Ausfälle vorgehalten. OSM-Daten © OpenStreetMap contributors, ODbL. Der öffentliche Dienst ist für moderate, manuell ausgelöste Nutzung gedacht. Sein Limit gilt anwendungsweit über alle Nutzer. Bei höherem Verkehrsaufkommen ist ein eigener oder vertraglich geeigneter Dienst erforderlich. Die Basis-URL lässt sich in `config.js` ändern oder deaktivieren. [Nominatim-Nutzungsregeln](https://operations.osmfoundation.org/policies/nominatim/) · [OSM-Objekt](https://www.openstreetmap.org/way/48252415)

Das Flächendetail verlinkt die amtliche **Bodenkarte BK50** und **Geologische Grundkarte GK50**. Die jeweilige 1 : 50 000-Karte liefert regionale Kartiereinheiten. Die BK50 beschreibt Bodengesellschaften und unter anderem die Bodenart vorherrschender Böden. Die GK50 beschreibt Einheiten an der Oberfläche und kartiert Überlagerungen separat. Daraus lassen sich weder der Kalkgehalt des Oberbodens am Fundpunkt noch aktuelle Bodenfeuchte, Bestandsalter oder Waldrandstruktur ableiten. Beide Produkte erlauben kommerzielle Nutzung mit Namensnennung. Datenquelle: Regierungspräsidium Freiburg - LGRB, [www.lgrb-bw.de](https://www.lgrb-bw.de/). [BK50](https://geoportal.lgrb-bw.de/produkt/lgrb_geola_bod) · [GK50](https://geoportal.lgrb-bw.de/produkt/lgrb_geola_geo) · [DL-DE-BY 2.0](https://www.govdata.de/dl-de/by-2-0)

Die Cloud verweigerte bei den amtlichen WMS-Endpunkten und bei beiden Karlsruher GeoPackage-Downloads den CONNECT-Tunnel (403). Daher sind die browserseitige CORS-Freigabe, die Antwortfelder von `GetFeatureInfo` und die kartierten Werte an der Langen Löhre noch offen. Für die fachliche Integration zuerst an den Karten bzw. Vektordaten prüfen, welche BK50- und GK50-Einheiten einen bestätigten Punkt im OSM-Polygon schneiden. Die Kartiereinheit, den Maßstab und gegebenenfalls die Überlagerung getrennt darstellen. Bei einem Treffer nahe einer Kartengrenze mehrere Stichpunkte oder Flächenüberlagerung prüfen. Den Habitatindex erst nach einer Auswertung bekannter Funde und dokumentierter Suchgänge ohne Fund ändern.

**Statische Bereitstellung.** Der LGRB veröffentlicht lizenzierte GeoPackages je Landkreis. Sie kommen für einen auf den Kraichgau zugeschnittenen, versionierten Auszug auf GitHub Pages infrage. Ein solcher Auszug kann im selben Origin ohne CORS und ohne laufende API-Kosten bereitgestellt werden. Beim Import müssen die geprüfte Kartengrenze, Geologie und Überlagerungen, Boden-Kartiereinheit, Maßstab, Datum, Transformationshinweise und Lizenzangaben erhalten bleiben. Für eine statische OSM-Grundlage eignet sich ein lizenzkonformer regionaler OSM-Extrakt mit aktualisierbarem Build und gepackten Teilflächen. Die Bezirksdaten konnten hier weder heruntergeladen noch gegen die Quelle geprüft werden. Es ist deshalb kein amtliches oder OSM-Pilotpaket gebündelt. [BK50-Vektordaten](https://geoportal.lgrb-bw.de/produkt/dbk50) · [GK50-Vektordaten](https://geoportal.lgrb-bw.de/produkt/dgk50) · [OSM-Lizenz](https://www.openstreetmap.org/copyright)

**Live geprüft am OSM-Stichpunkt der Langen Löhre.** Die Wetter- und Höhenadapter von Open-Meteo lieferten HTTP 200 mit parsebaren Daten. SoilGrids antwortete mit HTTP 500, der Boden-pH blieb unbekannt. Die Standortansicht kennzeichnet Höhe, Hangneigung und Himmelsrichtung als Ableitungen aus Copernicus GLO-90 (ca. 90 m Raster, fünf Stichpunkte mit 180 m Messabstand). Sie zeigt modellierten Niederschlag, die mittlere Lufttemperatur und die Tage mit modelliertem Luftfrost über sieben abgeschlossene Ortstage. Der Frostwert ergänzt die Anzeige ohne neue Bewertungsregel. [Open-Meteo Höhen-API](https://open-meteo.com/en/docs/elevation-api) · [Open-Meteo Wetter-API](https://open-meteo.com/en/docs)

| Weitere Quelle | Kandidat und offene Prüfung |
| --- | --- |
| LUBW | Fernerkundete Streuobstbestände und Biotopkartierung als getrennte Datenebenen prüfen. Aktualität, Erfassungsgrenzen, Nutzungsrecht und Dienste je konkretem Datensatz bestätigen. [LUBW-Streuobstdaten](https://udo.lubw.baden-wuerttemberg.de/public-hilfe/download/nais/Streuobsterhebung_Fernerkundung.html) |
| LGL | Das DGM1 mit 1 m Rasterweite als Quelle für Hangneigung, Exposition und Senken prüfen. Dafür sind Höhenwerte erforderlich. Die Schummerung eignet sich zur Ansicht. Lizenz und Abrufweg des konkreten DGM-Produkts prüfen. [Digitale Geländemodelle](https://www.lgl-bw.de/Produkte/3D-Produkte/Digitale-Gelaendemodelle/index.html) |
| Copernicus | Waldtyp und Landbedeckung als Vegetationshinweise prüfen. Produktjahr, Rasterweite, Lizenz und Verfügbarkeit je ausgewähltem Produkt erfassen. [Copernicus Land Monitoring Service](https://land.copernicus.eu/) |
| Open-Meteo | Bodentemperatur, Bodenfeuchte und Niederschlag sind bereits als Modellwerte im Radar verfügbar, wenn die Flächengeometrie und die Modellantwort vorliegen. Für kommerzielle Nutzung muss der API-Zugang entsprechend umgestellt werden. [Open-Meteo](https://open-meteo.com/) |
| DWD | Stationsbeobachtungen der Phänologie nach beobachteter Art, Phase, Datum und Entfernung zur Fläche auswerten. Stationsabdeckung, Meldeverzug und Lizenz des ausgewählten CDC-Datensatzes gesondert prüfen. [DWD-Beobachtungskriterien](https://opendata.dwd.de/climate_environment/CDC/help/PH_Beobachtungskriterien_VuB_17_Handbuch.pdf) |

### Frühere Auswertung des Auwaldprofils für Speisemorcheln

Das Radar zeigt bei kartierten Gehölzen mit Gewässernähe oder Überflutungshinweis sowie bei kartiertem Sumpfwald ein mögliches Auwaldprofil. Kartierte Eschen und Eichen sind positive Hinweise. Das Streuobstwiesenprofil bleibt separat. Kalkgehalt, Staunässe, Bodenbewuchs, Blätterdach und Bärlauchblüte werden ohne Vor-Ort-Prüfung als unbekannt behandelt. Im Flächendetail lassen sich diese Feldmerkmale für die aktuelle Ansicht ergänzen. Die grundsätzliche Habitateignung und die Feldzeichen zum Ende der Hauptsaison erscheinen getrennt von den Wetterwerten. Boden-pH aus SoilGrids bestätigt keinen Kalkgehalt.


### Habitatdetails und Navigation

Die Auswahl einer Habitatfläche öffnet ein separates, nicht modales Fenster und hebt die Fläche auf der Karte hervor. Bei einem Live-Treffer ohne Umriss kann der einzelne Umriss nachgeladen werden und erscheint in der Hervorhebung. Kartenposition, Zoom, Suchradius und vorhandene Ergebnisse bleiben beim Auswählen und Schließen erhalten.

„Mein Standort“ im Detailfenster ermittelt auf Wunsch die Luftlinie zum Habitat. Die Standortabfrage verschiebt den Suchpunkt nicht. „Zum Habitat navigieren“ öffnet das Ziel in Google Maps und übergibt nur die Zielkoordinaten. Liegt ein bereits gespeicherter, ausdrücklich für Fußverkehr freigegebener Weg nahe am Rand, verwendet die App einen kartierten Punkt auf diesem Weg. Die derzeit veröffentlichten Habitatkataloge liefern selbst keine Zugangspunkte. Ohne geeignete Wegdaten wird der ungefähre Habitatstandort angezeigt. Die örtlichen Zugangs- und Schutzregeln gelten weiterhin.

Der Browser-Regressionstest läuft mit Node.js und Chromium über CDP. Für eine lokale Testinstanz `python3 -m http.server 3023 --bind 127.0.0.1` und Chromium mit einem separaten Profil und `--remote-debugging-port=9231` starten, dann `node scripts/verify-habitat-navigation.mjs` ausführen. `MORELSCOUT_URL` und `CHROMIUM_CDP` können die beiden Standardadressen überschreiben. Der Test verwendet reale Katalogdaten für Lübbenau und simulierte Overpass- und GPS-Antworten.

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

## Habitatkataster

Für den lokalen Karlsruhe-Import mit Originaldaten gibt es eine [Windows-Startdatei mit Schritt-für-Schritt-Anleitung](WINDOWS-HABITATIMPORT.md).

Der Kataster trennt stabile Suchflächen von aktuellen Modellwerten. Ist der gesamte Suchradius durch einen bereitgestellten Kataster abgedeckt, fragt das Radar ausschließlich die überlappenden Katasterkacheln ab. Der Filter prüft die Entfernung zum Polygon einschließlich seiner Löcher. Flächen über Kachelgrenzen hinweg erscheinen einmal. Beim Auswählen nutzt das Radar den gespeicherten Umriss und lädt die aktuellen Wetter- und Geländedaten separat. Bei teilweise abgedecktem Radius zeigt das Radar zuerst die Katastertreffer und ergänzt sie, soweit möglich, über Overpass. Fehlt ein erreichbares Paket für das Suchgebiet, verwendet das Radar den bisherigen Abruf.

| Kategorie | Eingangsdaten und Interpretation |
| --- | --- |
| Streuobstwiese | Amtliche Streuobsterfassung oder ausdrücklich als Streuobst kartierte OSM-Fläche. Allgemeine Obstplantagen gehören weiterhin zur bestehenden Overpass-Suche. |
| Kartierter Auwald | Fachlich bestätigte Polygonlayer, beispielsweise ein entsprechend selektierter amtlicher Lebensraumtypen-Datensatz. |
| Potenzieller Auwaldstandort | Separater, fachlich begründeter Eingangslayer. Gewässernähe wird durch den Import nicht als Auwald klassifiziert. |
| Nadelwald/Wiese | Schnitt aus kartiertem Nadelwald und einem standardmäßig 50 m breiten Suchabstand zur Grenze einer offenen Wiesenfläche. Der Abstand ist eine Aufbereitungsentscheidung und ein Suchhinweis. Die vorhandenen Punktregeln bleiben unverändert. |

### Ein Paket vorbereiten und bereitstellen

1. Vollständige Polygonlayer für das deklarierte Rechteck beschaffen, beim Wiesenlayer einschließlich Randpuffer. Pro Layer ein einzelnes GeoJSON, GeoPackage oder Shapefile mit CRS und einem dauerhaft eindeutigen Feld `source_id` exportieren. OSM-IDs als Text mit Objekttyp übernehmen. Koniferen- und Wiesenflächen getrennt selektieren. Detailliertere Quellen, beispielsweise LGRB und LUBW, separat lizenzieren und fachlich normalisieren. Eine fehlende Eingangsdatenquelle darf nicht durch einen leeren Ersatzlayer als erfasste Region ausgegeben werden.
2. Eine JSON-Importspezifikation anlegen. Sie enthält `version` (neuer eindeutiger Bezeichner), `coverage` als `[West, Süd, Ost, Nord]` in WGS84 und `layers`. Jeder Eintrag enthält `kind` (`orchard`, `floodplain`, optional `potentialFloodplain`, `conifer` oder `meadow`), den zur Spezifikation relativen `path`, die Quellenkennung `source`, `attribution`, `license`, den Datenstand `date` als ISO-Datum sowie die HTTPS-`url` zur Quelle. Optionale OSM-Attribute wie `leaf_type`, `orchard`, `species` und `genus` werden übernommen. `meadowDistanceMetres` ändert bei Bedarf den Suchabstand.
3. Mit GDAL einschließlich Python-Bindings und GEOS aus dem Repo `python3 scripts/build-habitat-catalog.py PFAD_ZUR_SPEZIFIKATION habitat-data` ausführen. Der Import erzeugt `habitat-data/manifest.json` und unveränderliche 0,25°-Kacheln im Versionsordner. Er meldet Flächenzahlen, Kachelzahl sowie Gesamt- und Maximalgröße in Byte. Für Aktualisierungen eine neue Version erzeugen und zuerst deren Kacheln hochladen. Danach das Manifest austauschen.
4. Das Ausgabeverzeichnis mit der App auf demselben Origin bereitstellen und `habitatCatalogUrl` in `config.js` auf `./habitat-data/manifest.json` setzen. Mit ausgeschaltetem Overpass an Innen- und Randpunkten testen. Bei einem teilweise abgedeckten Suchradius bleiben Katastertreffer auch bei einem Overpass-Ausfall sichtbar. Die Abdeckung eines Rechtecks beschreibt die geprüfte Reichweite der Eingangsdaten. Sie garantiert keine lückenlose Kartierung innerhalb dieser Reichweite.

### Quellen und Größen

Geofabrik listet rund 4,6 GB für den Deutschland-PBF, 622 MB für Baden-Württemberg und 148 MB für den Regierungsbezirk Karlsruhe als Größen der Rohdatenauszüge zum Prüfzeitpunkt. Diese Rohpakete gehören in die Aufbereitung außerhalb des Browsers. Die tatsächliche Größe des abgeleiteten Katasters ist mit dem Pilotimport zu messen. GitHub Pages begrenzt die veröffentlichte Site auf 1 GB. Bei Bedarf kann dieselbe Kachelstruktur auf einem separaten App-Hosting mit gleicher Origin und größerem Speicherbudget bereitgestellt werden. [Geofabrik Deutschland](https://download.geofabrik.de/europe/germany/) · [Geofabrik Baden-Württemberg](https://download.geofabrik.de/europe/germany/baden-wuerttemberg.html) · [GitHub Pages Limits](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits)

OSM-Daten erfordern Namensnennung und unterliegen der ODbL. Bei öffentlicher Nutzung einer daraus abgeleiteten Datenbank gelten die Weitergabepflichten der ODbL. Amtliche Datensätze benötigen eine eigene Lizenzprüfung. Quellprodukte und Rechte vor einer Zusammenführung prüfen, insbesondere für den aus zwei Quellen abgeleiteten Nadelwald-Wiesen-Übergang. Die App zeigt die aus dem Paket übernommene Attribution, das Datum, die Lizenz und den Quellenlink. [OSM Copyright und Lizenz](https://www.openstreetmap.org/copyright) · [ODbL](https://opendatacommons.org/licenses/odbl/1-0/)

### Aktives Paket für Karlsruhe

Das unveränderte Datenpaket `karlsruhe-20261129-135949` aus dem lokalen Import ist unter `habitat-data/` aktiviert. Es enthält 2.767 Streuobstflächen, 895 amtlich kartierte Biotope mit Auwald-LRT und 53 Nadelwald-Wiesen-Übergänge in 29 Kacheln. Für die Kategorie potenzieller Auwaldstandorte enthält der Import null Objekte. Manifest und Kacheln belegen 8.826.574 Byte. Der Paketvalidator prüfte Quellenverweise, gültige Polygongeometrien, Kachelindex und Dubletten. Alle eindeutigen Flächen schneiden das im Manifest hinterlegte Ausschnittspolygon. Die ZIP-Prüfsumme (SHA-256) lautet `3d3b0ed338217c9ddbbc3b26ae882b6d92e37e9bc9809aa7448a953c1182d443`.

Die Geometrien und Attribute aus OSM werden als herunterladbare JSON-Daten unter ODbL bereitgestellt. Die FVA-Flächen bleiben separat über ihre Quellenkennung nachvollziehbar und stehen unter DL-DE-BY 2.0. Die ausgewählten FVA-Biotopgrenzen können über den Auwald-Lebensraumtyp hinausreichen. [Prüfbericht mit Quellen und Lizenzen](docs/karlsruhe-import/Pruefbericht.md) · [Maschinenlesbarer Prüfbericht](docs/karlsruhe-import/Pruefbericht.json)

Die Tabelle zeigt die Katastertreffer der Referenzsuchpunkte ohne Arten- oder Eignungsfilter. In allen Fällen war Overpass im Test gesperrt. Bei Teilabdeckung bleibt der nicht im Kataster abgedeckte Teil ohne Live-Ergänzung. „Voll“ gibt die Abdeckung des Suchkreises durch den Ausschnitt an. Kartierungslücken innerhalb des Ausschnitts sind weiterhin möglich.

| Suchpunkt | 5 km | 10 km | 25 km | 50 km |
| --- | --- | --- | --- | --- |
| Oberderdingen | 38 · voll | 198 · teilweise | 1.515 · teilweise | 2.865 · teilweise |
| Flehingen | 107 · voll | 210 · teilweise | 1.580 · teilweise | 2.890 · teilweise |
| Kürnbach | 38 · teilweise | 172 · teilweise | 1.386 · teilweise | 2.761 · teilweise |
| Bretten | 33 · voll | 260 · voll | 1.646 · teilweise | 3.083 · teilweise |

Der Chromium-Test prüfte bei Oberderdingen die Darstellung gespeicherter Umrisse und das Öffnen eines Flächendetails ohne Overpass oder Nominatim. Bei 10 km blieben die gespeicherten Treffer trotz blockierter Live-Ergänzung sichtbar.
