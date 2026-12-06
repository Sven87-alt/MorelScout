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
- Android-Zurück schließt zuerst den HTML-Vollbildmodus oder einen offenen Webdialog wie die Radar-Vollbildkarte. Anschließend folgt der WebView dem Seitenverlauf. Externe HTTPS-Links öffnen sich nach Benutzerinteraktion über Android. Das Kontaktformular übergibt den Entwurf an eine installierte E-Mail-App.
- Cookies, DOM Storage und Service-Worker-Cache gehören zum WebView-Profil. Der in Chrome bzw. der TWA vorhandene Login und lokal gespeicherte Funde liegen in einem anderen Profil. Vor einem Update das Fundbuch in der TWA exportieren, danach in der WebView importieren und sich erneut anmelden. Der erste Start samt Installation des Service Workers braucht Internet. WebView-Daten bleiben vom Android-Systembackup und der automatischen Geräteübertragung ausgenommen.
- Geräteabnahme mit den Testfällen im technischen Prüfbericht durchführen. Für schreibende Konto- und Community-Tests eine getrennte Testumgebung verwenden.

## Praktische Abnahme mit der Test-APK

`app-debug.apk` heißt **MorelScout WebView Test** und trägt die Application-ID `app.morelscout.android.webviewtest`. Sie kann parallel zur TWA installiert werden. Der Debug-Build enthält einen lokalen Stand der bestehenden Web-Oberfläche, keine Internetberechtigung und keine produktiven Backend-Schlüssel. Externe Links bleiben in diesem Build geschlossen. Live-Kacheln und Live-Radar-Dienste stehen in der Offline-Abnahme nicht zur Verfügung.

Für Konto, Fundbuch und Community stehen im Testgerät lokale Testdaten bereit. Das feste Testkonto lautet `abnahme@morelscout.invalid`, das Testpasswort `MorelScout-Test-36`. Die Sitzung, Fundbuch-Synchronisierung und Bild-Uploads werden lokal nachgebildet. Eine Test-Registrierung mit E-Mail-Versand gibt es nicht. Foto- und Funddaten bleiben im Testprofil des Geräts. Für die Abnahme synthetische Fotos und Koordinaten verwenden.

Der CI-interne Buildtyp `productionSmoke` prüft die produktive Pages-Site lesend auf einem frischen Emulator. Er wird separat von der Test-APK gebaut und gehört nicht zu den zur Installation vorgesehenen Artefakten. Das Release-AAB lädt weiterhin GitHub Pages und behält die produktive ID.


