# MorelScout für Android mit WebView

Der Branch enthält ein eigenständiges Android-Projekt für die produktive [MorelScout-Webanwendung](https://sven87-alt.github.io/MorelScout/). Karten, Konto, Fundbuch, Community, Lexikon und Wissensbereich laufen im WebView aus GitHub Pages. Webinhalte und Service Worker werden über die bestehende Pages-Veröffentlichung aktualisiert. Der Android-Code enthält keine Kopie der Webanwendung.

## Build und Update

Mit JDK 17 sowie Android-SDK-Plattform 36 und Build Tools 36.1.0 im Verzeichnis `android` ausführen.

```sh
./gradlew :app:assembleDebug :app:bundleRelease :app:lintRelease
```

Unter Windows `gradlew.bat` verwenden. Das unsignierte Release-Bundle entsteht unter `app/build/outputs/bundle/release/app-release.aab`. Paket `app.morelscout.android`, API 24–36 als automatisiert konfigurierte Mindest- und Zielwerte, VersionName `0.8.2`, VersionCode `3`. Der Code liegt über dem archivierten TWA-Bundle mit Code 2. Den höchsten bereits in Play Console vorhandenen Code aller Tracks vor Einreichung abgleichen. Mit `-PmorelScoutVersionCode=4` lässt sich der Build-Code beispielsweise erhöhen.

Die TWA verwendet ein extern signiertes Bundle. Die WebView nutzt dieselbe Struktur. Das fertige AAB mit dem vorhandenen Upload-Schlüssel und JDK-`jarsigner` signieren, anschließend Zertifikat gegen Play Console prüfen. Play App Signing verwendet weiterhin den zu dieser Application-ID gehörenden App-Signaturschlüssel. Ein Debug-APK hat eine eigene Signatur und eignet sich für eine Neuinstallation auf einem separaten Testgerät. Ein realer Update-Test benötigt eine Installation und ein Update mit demselben App-Signaturschlüssel.

## Verhalten auf dem Gerät

- Standortzugriff wird für den MorelScout-Ursprung bei Bedarf angefragt. Android kann ungefähren oder präzisen Standort gewähren. Die App fordert keine Hintergrundberechtigung an.
- Fotoeingaben bieten die System-Dateiauswahl und eine vorhandene Kamera-App. Der Kamera wird nur Schreib- und Lesezugriff auf die temporäre Aufnahmedatei gegeben. Fundbuch-Sicherungen werden über den Android-Dialog zum Speichern bzw. Öffnen von Dateien übertragen.
- Android-Zurück schließt zunächst den HTML-Vollbildmodus, dann folgt der WebView der Seitenhistorie einschließlich Hash-Routen und Fundbuch-Dialogen mit History-State. Externe HTTPS-Links öffnen sich nach Benutzerinteraktion über Android. Das Kontaktformular übergibt den Entwurf an eine installierte E-Mail-App.
- Cookies, DOM Storage und Service-Worker-Cache gehören zum WebView-Profil. Der in Chrome bzw. der TWA vorhandene Login und lokal gespeicherte Funde liegen in einem anderen Profil. Vor einem Update das Fundbuch in der TWA exportieren, danach in der WebView importieren und sich erneut anmelden. Der erste Start samt Installation des Service Workers braucht Internet. WebView-Daten bleiben vom Android-Systembackup und der automatischen Geräteübertragung ausgenommen.
- Geräteabnahme mit den Testfällen im technischen Prüfbericht durchführen. Für schreibende Konto- und Community-Tests eine getrennte Testumgebung verwenden.

Der Branch-Workflow baut Debug-APK und Release-AAB, führt Android Lint und Tests aus und stellt Build-Artefakte bereit.
