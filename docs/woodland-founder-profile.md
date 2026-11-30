# Gründerprofil der Woodland Edition

„Über MorelScout“ ist unter `#ueber-morelscout` direkt aufrufbar. Links am Ende der Startseite und der Community führen dorthin und setzen den Tastaturfokus auf die Überschrift. Das Gründerfoto wird im Originalseitenverhältnis über die volle Breite der Karte angezeigt. Der Abschnitt enthält die deutsche Vorstellung aus dem gelieferten Paket und eine englische Übersetzung im vorhandenen Sprachkatalog. Das gelieferte WebP wurde bytegleich übernommen. Es enthält keine EXIF-Daten. Der Service Worker speichert das Bild mit der App-Oberfläche, sodass das Profil nach einem erfolgreichen Online-Aufruf offline verfügbar ist.

## Prüfung

- Chromium bei 390 px auf Deutsch und 1440 px auf Englisch. Startseiten- und Community-Link, eigenständige Route, Entfernung aus dem Benutzerprofil, Foto, Alt-Text, Fokus, Darstellungsbreite und bestehende Navigation geprüft.
- Offline-Neustart direkt in „Über MorelScout“ mit bereits installiertem Service Worker. Foto und Text wurden geladen.
- Beide GDAL-Smoke-Tests für Habitatimport und Geometriereparatur erfolgreich.
- Die Node-Tests ergeben 48 bestandene und 8 fehlgeschlagene Tests. Auf dem unveränderten Ausgangsstand `098aba9` schlagen dieselben Tests zu Bildzuordnungen, Wissenskapiteln, Standortstatus, Saisonmodell und Zeigerpflanzen fehl.
