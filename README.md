# Flap Rush — Android

Flap Rush is a neon one-tap arcade game for teens, wrapped as an offline
Android app. Tap to flap, dodge the pipes, clear 50 levels (5 pipes per
level), earn certificates at levels 10, 25 and 50, and invite friends with
a 6-character code. No ads, no account, no network: the whole game ships
inside the APK as a local file and runs fully offline.

## How the APK gets built

Every push to `main` triggers the `Build APK` workflow
(`.github/workflows/build-apk.yml`):

1. Checks out the repo on `ubuntu-latest`.
2. Sets up JDK 17 and the Android SDK.
3. Runs `./gradlew assembleDebug`.
4. Uploads the result as the `flap-rush-debug` artifact.

To get the APK: open the **Actions** tab, pick the latest successful
`Build APK` run, and download **flap-rush-debug** from the artifacts at
the bottom of the run page. The APK inside is `app-debug.apk`.

You can also build it on your own machine with Android Studio (open the
project folder and run the `app` configuration) or from a terminal with
`./gradlew assembleDebug` — the APK lands in
`app/build/outputs/apk/debug/app-debug.apk`.

## How to install the APK on a phone

1. Download `app-debug.apk` to the phone (or transfer it over USB).
2. Open the APK file. Android will ask to allow installs from that app —
   tap **Settings** and turn on **Allow from this source** (labelled
   "Install unknown apps" on some phones), then go back.
3. Tap **Install**. Flap Rush appears on the home screen / app drawer.

The app asks for no permissions and uses no network, so it works on a
phone with Wi-Fi and mobile data off, and in airplane mode.

## Project notes

- Single-activity WebView app (`MainActivity.java`). The game page is
  `app/src/main/assets/index.html` and is loaded from
  `file:///android_asset/index.html`.
- JavaScript and DOM storage are on: the game keeps its best score,
  unlocked levels, invite code and skins in `localStorage`, which only
  works with `setDomStorageEnabled(true)`.
- Fullscreen immersive play, portrait only, screen kept awake while
  playing, back button exits.
- The game page was stripped of its web-font links and now uses a system
  font stack, so nothing in the app ever reaches the network.
- Package `com.vikram.flaprush`, version 1.0 (versionCode 1), min SDK 24,
  target SDK 34.
