# Android beta – isolated prototype
Package: app.morelscout.android (provisional until Play registration).
Trusted Web Activity uses the existing PWA, no duplicated application code.
Before release: publish Digital Asset Links at https://sven87-alt.github.io/.well-known/assetlinks.json (origin root, NOT /MorelScout/), using the Play app signing certificate SHA-256. Do not claim verification until tested. Without this, browser UI can appear.
Build requires JDK 17, Gradle 8.11.1, Android SDK 36. Copy the existing 512px app icon into app/src/main/res/drawable-nodpi/morelscout_icon.png before building.
Run gradle -p android :app:bundleRelease. The output is unsigned unless signing is configured. Keep upload keys outside Git; configure signing securely before Play upload. Verify current Play target SDK requirements, test GPS, auth redirects, external links, offline behavior and private journal storage on real devices. No production changes in this branch.
