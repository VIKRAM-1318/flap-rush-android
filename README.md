# Flap Rush — Android

Flap Rush is an offline neon arcade game for Android. Tap to flap through 50 levels (5 pipes per level, 250 pipes total), unlock skins and environments with earned coins, complete local daily and weekly objectives, earn milestone certificates, and share 6-character friend invite codes.

## Features

- **50-Level Campaign**: 5 pipes per level with fair obstacle spacing and Easy, Normal (default), and Rush difficulty modes.
- **Combo & Near-Miss System**: Consecutive pipe streaks, score multipliers, and near-miss bonuses.
- **Cosmetics & Environments**: 14 character skins (including Neon Blue, Cyber Pink, Toxic Green, Purple Pulse, Golden Rush, Pixel Ghost, Electric Orange, Midnight, Ice, Legendary Prism, Violet Storm, and secret skins) plus 6 unlockable visual environments.
- **Local Progression & Challenges**: Device-local daily and weekly challenges, secret rewards, lifetime statistics, and local save persistence.
- **Certificates & Friend Codes**: Local achievement certificates at Levels 10, 25, and 50 with image preview and native Android sharing, plus checksummed 6-character invite codes.
- **Audio & Accessibility**: Synthesized Web Audio sound effects and optional arcade music, volume sliders, haptic feedback toggle, reduced-motion mode, high-contrast mode, and a skippable first-time tutorial.

## Technology

- **Android Host**: Java 17, `AppCompatActivity`, `WebView` with `WebViewAssetLoader`, `FileProvider`, `AudioManager` focus handling, portrait orientation, immersive fullscreen.
- **Game Engine & UI**: HTML5 Canvas, CSS3, ES5-compatible JavaScript (`requestAnimationFrame` loop, Web Audio API).
- **SDK Targets**: `minSdk 24`, `targetSdk 34`, `compileSdk 34`.

## Repository Structure

```text
.
├── .github/workflows/build-apk.yml
├── docs/
│   ├── index.html
│   ├── styles.css
│   ├── landing.js
│   ├── qr.js
│   └── flap-rush.apk
├── app/
│   ├── build.gradle
│   ├── proguard-rules.pro
│   └── src/main/
│       ├── AndroidManifest.xml
│       ├── assets/
│       │   ├── index.html
│       │   ├── styles.css
│       │   └── js/
│       │       ├── game-data.js
│       │       ├── storage.js
│       │       ├── audio.js
│       │       ├── progression.js
│       │       ├── engine.js
│       │       └── app.js
│       ├── java/com/vikram/flaprush/MainActivity.java
│       └── res/
├── tests/run-tests.js
├── build.gradle
└── settings.gradle
```

## Command-Line Build Instructions

Prerequisites: JDK 17 and Android SDK command-line tools (`compileSdk 34` / `build-tools 34.0.0`). No IDE is required.

Run JS tests:
```bash
node tests/run-tests.js
```

Build the debug APK:

- **Windows (PowerShell / CMD)**:
  ```powershell
  .\gradlew.bat assembleDebug
  ```
- **Linux / macOS**:
  ```bash
  ./gradlew assembleDebug
  ```

APK output location:
```text
app/build/outputs/apk/debug/app-debug.apk
```

Unsigned release APK:
```bash
./gradlew assembleRelease
```
Output: `app/build/outputs/apk/release/app-release-unsigned.apk`

## GitHub Actions Download Instructions

1. Open the repository **Actions** tab on GitHub.
2. Select the latest successful **Build APK** workflow run.
3. Download the **flap-rush-debug** artifact from the bottom of the run summary.
4. Extract `app-debug.apk`.

## Installation Instructions

1. Transfer `app-debug.apk` to your Android device (Android 7.0 / API 24 or higher).
2. Open the APK file and allow installation from that source when prompted.
3. Tap **Install** and launch **Flap Rush**.

## Privacy Information

- **Zero Permissions**: Declares no `INTERNET`, storage, camera, location, or vibration permissions.
- **Fully Offline**: Contains no remote fonts, remote scripts, ads, analytics SDKs, or backend servers.
- **Local Storage Only**: Progress, settings, challenges, and certificates stay on the device via WebView `localStorage`.

## Known Limitations

- Scores, challenges, and certificates are stored locally on the device and are not synced across devices or externally verified.
- Release builds generated in CI are unsigned (`app-release-unsigned.apk`) unless signed locally with a release keystore.
- Automated Node.js tests verify game data, physics, progression, storage, and static security rules; Android WebView runtime rendering and device share-sheet behavior should be verified on a physical device or emulator.
