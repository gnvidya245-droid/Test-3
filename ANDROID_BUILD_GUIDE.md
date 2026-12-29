# Battle Royale: Last Survivor — Android APK Build Guide

This project is pre-configured as an offline-ready **Capacitor 7 Android** project (`android/`), locked for **landscape fullscreen** and optimized for Android phones.

- **App Name:** `Battle Royale: Last Survivor`
- **Package ID:** `com.lastsurvivor.battleroyale`
- **Offline Assets:** All 3D island geometry, character models, weapons, vehicles, procedural textures, Web Audio sound effects, and local save data bundle directly inside the APK with zero external runtime dependencies.
- **Mobile Optimizations:** Notch safe-area insets, hardware-accelerated WebGL2, adaptive DPR capping, quality presets (`High` / `Balanced` / `Eco`), multi-touch joystick + right-side look + thumb action buttons, and hardware Back button handling.

## Build the Release APK in Android Studio

1. Install **Android Studio** (with Android SDK & JDK 21).
2. In the project root, run:
   ```bash
   npm install
   npm run android:sync
   npm run android:open
   ```
3. Wait for Gradle sync to complete inside Android Studio.
4. Open **Build → Generate Signed App Bundle / APK → APK → Next**.
5. Create or select your keystore, pick **release**, and build.
6. Find your APK in `android/app/build/outputs/apk/release/`.

## Updating After Code Changes

Run `npm run android:sync` after any web build changes to push the updated `dist/` bundle into the Android project.
