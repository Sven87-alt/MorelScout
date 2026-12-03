# MorelScout 0.7.1 – Stabilisierung und Performance

Stand 3. Dezember 2026. Der Integrationsbranch `audit/stabilize-071` enthält den veröffentlichten GBIF-Import aus `main` und die gemeinsame Basis aus #50 und #51 für Issue #47. Die vereinfachte Europa-Ansicht zeigt historische Fundzeiten und verfügbare Wachstumsbedingungen. Die deutsche Prognose bleibt der deutsche Prognosepfad.

## Änderungen

- Der historische Layer lädt unabhängige Quellen parallel, verarbeitet GBIF-Kacheln nach sichtbarem Ausschnitt und verwirft veraltete Aktualisierungen vor der Darstellung. Gleiche GBIF-IDs werden quellenübergreifend als Zeichenketten verglichen. Habitate werden pro Kartenbewegung einmal aktualisiert. Gleichzeitige öffentliche Feed-Anfragen für denselben Ausschnitt teilen sich einen Abruf.
- Der Service Worker lädt die Europa-Übersicht bedarfsabhängig und hält sie nach dem ersten erfolgreich abgefangenen Abruf offline vor. Die Kartenmodule bleiben im Offline-Shell. Nach einer frischen Offline-Installation stehen regionale Europa-Daten erst nach einem erfolgreichen Online-Abruf zur Verfügung.
- Die historische Importzählung ergibt 7.812 eindeutige sichtbare bzw. regional darstellbare Meldungen, darunter 1.470 aus dem deutschen Altarchiv, 4.417 zusätzliche aus dem geprüften CSV-Bestand und 1.925 zusätzliche aus dem neuen GBIF-Import. Historischer Importzähler und Community-Feed werden getrennt geführt. SwissFungi-Raster sind regionale Nachweise ohne zählbare Einzelmeldungen. Lorcheln bleiben aus Karte und Morchelprognose ausgeschlossen. Die Habitatübersicht zeigt die freigegebenen Katalogsummen plus veröffentlichte Community-Flächen, soweit der Dienst verfügbar ist. Eine quellenübergreifende geometrische Entdoppelung der Habitatkataloge wurde nicht belegt.
- Das lokalisierte Kontaktformular sendet auch für Gäste über Supabase Edge an die hinterlegte GMX-Adresse. Die Funktion begrenzt Größe und Eingaben, überprüft Honeypot und Turnstile sowie Herkunft und Challenge-Aktion und hält die Sendelimits atomar in Postgres ein. Das Limit umfasst 3 Versuche je Absender und Stunde, insgesamt 6 je Minute und 40 je UTC-Tag. Die Quote speichert nur einen HMAC der Besucheradresse und löscht ältere Zählfenster bei späteren Anfragen. Resend erhält die feste technische Absenderadresse und die Besucheradresse als Reply-To. Die Erfolgsmeldung folgt einer bestätigten Annahme durch Resend.

## Vergleichsmessung

Chromium über CDP, lokaler statischer HTTP-Server, Basis #51 (`f3d013b`), Vergleich Integrationsstand nach den Kartenänderungen. Je Modus ein Messlauf. Der mobile Modus simuliert 390 px, 75 ms Latenz und 200.000 Byte/s bei kaltem Cache. HTTP-Anfragen und übertragene Bytes stammen aus dem Browser-Tab für den lokalen Ursprung. Externe Kacheln und Live-APIs sind gesperrt. Worker-eigene Transfers werden nicht vollständig erfasst. Warme Anfragen können ohne neue Transferbytes bedient werden. Die Heap-Stichprobe wurde ohne erzwungenen Garbage Collector erhoben.

| Messwert | Kalt vorher → nachher | Warm vorher → nachher | Mobil vorher → nachher |
| --- | ---: | ---: | ---: |
| App-Start, ms | 296 → 283 | 226 → 163 | 8169 → 8212 |
| Radar bereit, ms | 222 → 226 | 47 → 80 | 1662 → 1681 |
| Historischer Layer bereit, ms | 512 → 285 | 172 → 165 | 376 → 160 |
| Zoom, ms | 18 → 22 | 8 → 4 | 15 → 11 |
| Verschieben, ms | 9 → 9 | 9 → 13 | 11 → 9 |
| Basiskartenumschalter, ms | 9 → 15 | 12 → 16 | 6 → 5 |
| JS-Heap, MiB | 40.1 → 38.93 | 43.55 → 47.92 | 13.59 → 13.37 |
| Anfragen | 67 → 67 | 61 → 61 | 64 → 64 |
| Übertragene Bytes | 4417953 → 4884472 | 0 → 0 | 1859892 → 1871462 |

Der historische Layer wurde in kalten und mobilen Läufen früher bereit. Für App-Start, Zoom, Verschieben, Umschalten, Speicher und Gesamttransfer ist mit diesen Einzelmessungen kein durchgängiger Gewinn belegt. „Basiskartenumschalter“ misst die lokale Bedienreaktion, ohne externe Kacheln. Wiederholbar mit `node scripts/measure-radar.mjs <lokale-app-url> <chromium-cdp-port>`. Das vorhandene Kachelraster dient als räumlicher Index. Canvas und ein Umbau des Symbol- und Habitat-Renderers wurden wegen des fehlenden Nachweises für einen Engpass und der bestehenden Interaktion mit Symbolen und Flächen zurückgestellt.

## Prüfungen und Freigabe

- 78 automatisierte Node-Tests und die isolierten PostGIS-Migrations- und Rollentests bestanden. Die neue SQL-Prüfung deckt Zugriffsschutz sowie Absender- und Minutenlimits ab. Die Kontakt-Tests decken Annahme, Ablehnung, Honeypot, Header-Injection und Größenlimit ab.
- Die Chromium-Prüfungen prüfen Farben, Gruppen und Regionen, Wechsel zu Einzelmarkern ab Zoom 15, Standortunsicherheit und den Importzähler. Die Europa-Ansicht und der Radar wurden für Deutschland, Schweiz, Island und einen außereuropäischen Standort aufgerufen. Der Kontotest verwendet synthetische Konten und abgetrennte Testdaten. Der Gastversand im Browser verwendet einen simulierten Anbieter. Ein Chromium-Durchlauf bestätigte den Offline-Start und den Abruf zuvor geladener Europa-Daten (`scripts/check-offline-browser.mjs`). Live-Versand, Installation auf echten Mobilgeräten, externe Kartenkacheln und ein vollständiger Offline-Funktionsdurchlauf bleiben offen.
- Resend bietet einen kostenlosen tariflichen Einstieg. Die technische Absenderdomain muss per DNS verifiziert werden. Turnstile hat einen kostenlosen Tarif und benötigt konfigurierte Site- und Secret-Keys. GMX ist das Zielpostfach. Anbieterregistrierung und Datenschutzfreigabe sind Betreiberaufgaben. [Resend Tarife](https://resend.com/pricing) · [Resend Domainverifizierung](https://resend.com/docs/dashboard/domains/introduction) · [Turnstile Tarife](https://developers.cloudflare.com/turnstile/plans/)
- Für die Abnahme sind `CONTACT_ORIGINS`, `CONTACT_FROM`, `CONTACT_RESEND_KEY`, `CONTACT_TURNSTILE_SITE_KEY`, `CONTACT_TURNSTILE_SECRET` und ein zufälliges `CONTACT_QUOTA_SECRET` mit mindestens 32 Zeichen im freigegebenen Testprojekt erforderlich. Supabase stellt URL und Service-Role-Key serverseitig bereit. Erst nach Staging-Prüfung von Migration, Challenge, Gastversand, Zustellung und Reply-To in GMX ist der Versand freigabefähig. Betreiberangaben und externe Lizenzfreigaben aus Issue #47 bleiben offen, einschließlich der davon betroffenen Kartenangebote.
- Keine Produktionsmigration ausgeführt. Kein Tag und kein Deployment für Version 0.7.1 erstellt.
