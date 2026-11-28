# MorelScout 0.5 – Habitat & Wissen

Statische Progressive Web App für die Erkundung von Morchel-Lebensräumen und ein lokales Fundbuch. Sie benötigt keinen Build und keine Paketinstallation.

## Entwickeln

Im Checkout `python3 -m http.server 8000 --bind 127.0.0.1` ausführen. Die App im Browser über Loopback öffnen. GPS und Service Worker benötigen einen sicheren Kontext (Loopback oder HTTPS). Nach dem ersten erfolgreichen Laden sind Oberfläche, Lexikonfotos und Fundbuch auch offline verfügbar. Live-Daten benötigen Internet. Der Entwicklungsbranch ist für die Prüfung vorgesehen. GitHub Pages weiterhin vom bisherigen produktiven Branch aus betreiben.

## Habitatradar und Datenquellen

| Dienst | Einsatz und Grenzen |
| --- | --- |
| [OSM / Overpass](https://wiki.openstreetmap.org/wiki/Overpass_API) | Kartierte Obstflächen, Wälder, Gewässer, vereinzelt Blatt- und Baumarten. OSM-Daten unter ODbL mit Attribution. Overpass-Instanzen haben Lastgrenzen und keine garantierte Verfügbarkeit. Die App fragt auf Knopfdruck bis 25 km Radius ab, begrenzt auf 400 Objekte und zeigt maximal 24 begründete Hinweise. Für dauerhaft hohe Last einen geeigneten Anbieter oder eigenen Dienst vorsehen. |
| [OSM-Kacheln](https://operations.osmfoundation.org/policies/tiles/) und [Nominatim](https://operations.osmfoundation.org/policies/nominatim/) | Öffentliche Dienste mit separaten Nutzungsregeln. Keine automatische Vervollständigung und kein Kachel-Prefetch. Für einen breiten öffentlichen oder kommerziellen Einsatz einen geeigneten Anbieter samt Limits und Attribution auswählen. |
| [ISRIC SoilGrids](https://docs.isric.org/globaldata/soilgrids/) | Modellierter pH in Wasser (0–5 cm) am Suchpunkt, ca. 250 m Auflösung. Dataset-Lizenz CC BY 4.0. REST-API experimentell und ggf. nicht verfügbar. pH allein belegt weder Kalk noch die Bodenverhältnisse an einzelnen Kartenmarkierungen. |
| [Open-Meteo](https://open-meteo.com/en/terms) | 14 vergangene Tage und 7 Prognosetage einschließlich heute. Tagesmittel der Lufttemperatur und Tagessumme Niederschlag, Bodenmodellwerte um 12 Uhr Ortszeit (Temperatur 0 cm, Feuchte 0–1 cm). Raster und Modellwahl variieren regional. Kostenfreier öffentlicher Endpunkt für nichtkommerzielle Nutzung gemäß Anbieterbedingungen. Vor Werbung oder Pro-Tarif Angebot und Datenlizenz prüfen. |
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
- 21 Originalbilder per HTTP geprüft. Service Worker speicherte die 36 Dateien der App-Shell. Offline-Neustart erfolgreich.
- GPS-Übernahme, Ortssuche, Habitat-Hinweise samt pH und 21 Wetterzeilen mit simulierten Browser- und API-Antworten geprüft.
- Live-Zugriffe auf alle sechs Dienste in dieser Cloud durch HTTP 403 am Proxy blockiert. Produktive GPS-Berechtigung und Supabase-Regeln benötigen zusätzlich eine geeignete Testumgebung.

## Sprachen und fachliche Freigabe

Im Profil kann zwischen automatischer Erkennung, Deutsch und Englisch gewählt werden. Automatisch verwendet die App die erste unterstützte Sprache in der Prioritätenliste des Browsers und fällt andernfalls auf Deutsch zurück. Eine manuelle Wahl bleibt in diesem Browser gespeichert. Der Wechsel lädt die Ansicht neu und fragt bei ungespeicherten Fundänderungen nach. Bereits gespeicherte Inhalte bleiben erhalten.

`locales/de.js` ist der Referenzkatalog, `locales/en.js` enthält den vollständigen englischen Katalog. Übersetzbare HTML-Knoten und Attribute referenzieren stabile Schlüssel. Arten und Wissen liegen unter `species.*` und `knowledge.*`, während wissenschaftliche Namen und Fotopfade gemeinsam in `species.js` gepflegt werden. Freitext in Funden und von Diensten gelieferte Namen bleiben Originaldaten. Die Ortssuche bittet den Anbieter um Namen in der gewählten Sprache und behält die Suche in Deutschland bei.

Französisch, Italienisch, Polnisch, Tschechisch und Spanisch sind in `i18n.js` registriert. Sie erscheinen erst mit vollständigen Katalogen in der Sprachauswahl. Für eine neue Sprache alle Referenzschlüssel und Platzhalter übernehmen, sprachspezifische Pluralformen ergänzen und den Katalog ins Offline-Manifest in `sw.js` aufnehmen. Danach die Cache-Version erhöhen und Sprachauswahl, Fallback und Offline-Neustart prüfen.

**Veröffentlichungssperre für sicherheitsrelevante Texte:** Der englische Katalog ist eine Entwicklungsfassung ohne dokumentierte fachliche Freigabe. Vor der Veröffentlichung muss eine qualifizierte mykologische Fachperson die Warnungen, Giftigkeits- und Verwechslungsbeschreibungen, Aussagen zur Bestimmung und zum Verzehr sowie die Hinweise bei Vergiftungsverdacht je Sprachfassung gegenlesen. Die Rechts-, Sammel- und Notrufhinweise zusätzlich für das ausdrücklich genannte Land prüfen. Die Freigabe mit Sprache, Datum, Prüfperson und geprüftem Commit dokumentieren. Den Entwicklungsstand vorher weder in den veröffentlichten Branch übernehmen noch über Pages ausrollen. Diese Prüfung gilt erneut bei inhaltlichen Änderungen und für jede weitere Sprache.

Sprachprüfung in Chromium: automatische Erkennung, manuelle Wahl und Speicherung, Abbruch bei ungespeichertem Fund, lokalisierte GPS- und Suchfehler sowie Offline-Wechsel zwischen Deutsch und Englisch. Beide Kataloge wurden auf identische Schlüssel und Platzhalter geprüft.
