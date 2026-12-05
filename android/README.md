# MorelScout Android

Bubblewrap 1.28.1, Trusted Web Activity, Android Browser Helper 2.8.0. The entry
point is https://sven87-alt.github.io/MorelScout/. The verified HTTPS App Link
is scoped to /MorelScout/. A supporting browser handles web features and
storage. Chrome must be installed and able to verify the app and origin for
fullscreen TWA behavior. An unverified install can open in a Custom Tab.

## Build

Use JDK 17, Android SDK platform 36 and build-tools 36.1.0. Set ANDROID_HOME
and use the checked-in wrapper. From this directory run:

    ./gradlew :app:assembleDebug :app:bundleRelease :app:lintRelease

On Windows use gradlew.bat with the same arguments. The GitHub Actions workflow
on android-beta also verifies package metadata, API level, the test APK
signature and the unsigned app bundle. The debug APK is for local installation.

## Updating

The version and origin are in twa-manifest.json. Update the version name and
increment the version code above the highest code ever uploaded to Play.
Regenerate the Gradle project using Bubblewrap 1.28.1 and
`bubblewrap update --skipVersionUpgrade`, then review the generated changes.
Preserve allowBackup=false and usesCleartextTraffic=false in AndroidManifest.xml,
the pinned Gradle distribution checksum, and the .gitignore exclusions.
Keep package ID app.morelscout.android.

## Signing and verification

Release signing is local. The workflow never receives the keystore or
passwords. Verify the SHA-256 of the private key's certificate against the
Play Console upload certificate before signing. With environment variables
injected locally and a path to the registered upload keystore, use JDK
jarsigner with -storepass:env and -keypass:env on the unsigned app bundle.
Verify the result with jarsigner -verify and keytool -printcert -jarfile.
Never commit files with private keys or passwords.

The origin-level file https://sven87-alt.github.io/.well-known/assetlinks.json
must match the certificate used to sign the APK users install. With Play App
Signing this is the Play app-signing certificate. The upload certificate,
Play certificate and debug certificate can differ. The debug APK cannot prove
verification of the Play-signed install. Install the Play-signed test build
to check the full launch and permissions flow, and inspect Android App Links
with adb shell pm get-app-links app.morelscout.android.
