# Verbindliche Anforderungen MorelScout 1.1

- Bestehende UI, Zoom, Navigation und alle Funktionen erhalten; Regressionstest gegen main.
- Lexikon, Bilder, Fachwissen und App-Shell lokal bündeln; Offline-Erststart testen.
- Supabase Auth, Community, Moderation, Admin-Funktionen und serverseitige Berechtigungen erhalten; keine privilegierten Schlüssel im Paket. CORS, Redirects und RLS testen.
- Fundbuch und bestehende lokale Daten verlustfrei migrieren; Updatepfad mit echter Paket-ID und Signierung prüfen.
- AdMob nativ, UMP-Einwilligung, Testanzeigen, Remote-Kill-Switch; Radar und Fundbuch werbefrei. Keine Live-Anzeigen vor Freigabe.
- Google Play Billing für digitale Premium-Funktionen; serverseitige Kaufvalidierung, Wiederherstellung und Widerruf, keine clientseitig vertrauenswürdigen Premium-Flags.
- Versionierte Inhaltsupdates mit Integritätsprüfung, atomarer Installation, Offline-Fallback und Rollback; kein dynamischer Download ausführbaren Codes.
- Aktuelle Online-Daten und Community weiter synchronisieren; lokale Inhalte unabhängig von Internet verfügbar.
- APK/AAB-Größe, Ladezeiten, Offlinebetrieb, Login, Adminrechte, Käufe und Werbeeinwilligung tatsächlich testen.
- Keine Veröffentlichung oder Änderung an main während der Entwicklung.

Status: Anforderungen dokumentiert, nicht als implementiert oder getestet zu verstehen.
