# MorelScout – Monetarisierung und Android-Migration

Status: Vorprüfung, keine Werbeauslieferung, kein getesteter Android-Build.

## Befunde
- index.html: statische Weboberfläche mit ES-Modulen und restriktiver CSP (script-src und frame-src).
- manifest.json: standalone PWA, relative Start-URL.
- pwa-bootstrap.js: Service-Worker-Updates und Cache-Steuerung.
- Im Repository-Hauptverzeichnis keine Capacitor-Konfiguration oder Android-Projektstruktur festgestellt. Tatsächliches Play-Bundle separat prüfen.

## Umsetzung
1. Bestehende Play-Paket-ID, Signierung, versionCode und Wrapper ermitteln. Kein neues Store-Listing anlegen.
2. Separaten Capacitor-Prototyp mit kuratierter Web-Asset-Liste erstellen; keine Importdaten, Entwicklungsdateien oder Geheimnisse bündeln.
3. Service Worker im nativen Build gezielt behandeln; lokale Assets, GPS, Kamera, Supabase-Auth/Redirects, CORS, Zoom, Offline-Fundbuch und Datenmigration vom bisherigen Browser-Origin testen.
4. Native AdMob-Integration mit kompatiblem SDK/Plugin und UMP. Nur Testanzeigen. Keine Standort- oder Fundbuchdaten an Werbung übergeben.
5. Werbemodul standardmäßig deaktiviert; bei fehlender Konfiguration oder Einwilligungsstatus keine Anzeigenanforderung. Startseite und Lexikon als mögliche Platzierungen; Radar, Karte und Fundbuch werbefrei. Browser-Variante zunächst werbefrei.
6. Datenschutz, Play-Datensicherheit, Werbekennzeichnung, app-ads.txt und Publisher-Freigabe vor Live-Anzeigen prüfen.
7. Signiertes AAB mit unveränderter Paket-ID und erhöhtem versionCode im internen Test prüfen; Update über bisherige Installation testen. Keine Veröffentlichung oder Zusammenführung ohne Freigabe.

## Abnahmekriterien
Offline-Start, lokale Bilder, unveränderte Navigation und Zoom, Datenmigration ohne Verlust, Login und Logout, GPS/Kamera, keine Anzeigen vor zulässiger Freigabe, keine Anzeigen bei deaktiviertem Schalter, keine Layoutüberlagerungen. Größe des tatsächlichen AAB und installierten Pakets messen.
