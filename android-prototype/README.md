# MorelScout Android-Prototyp

Isolierter Entwicklungsstand. Keine Produktions-App und keine Live-Werbung.

Node 20+, JDK 21 und kompatibles Android SDK/Android Studio bereitstellen. Im Ordner `android-prototype`: `npm install`, `npm run android:init`, `npx cap open android`. Danach `npm run android:sync` für weitere Asset-Updates.

Die Paket-ID dev.morelscout.prototype ist absichtlich nur für parallele Tests. Vor einem Store-Update echte Paket-ID, Signierung und versionCode ermitteln. Die Asset-Auswahl ist vorläufig; Datenvolumen, Lizenzen, externe Bildpfade, sensible Dateien und vollständige Offline-Funktion müssen geprüft werden. Der Build deaktiviert die PWA-Bootstrap-Einbindung nur in der generierten Kopie. Bestehende Browserdaten werden nicht automatisch migriert. AdMob/UMP noch nicht eingebunden. Keine Veröffentlichung.
