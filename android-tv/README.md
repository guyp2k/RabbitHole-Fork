# Rabbit Hole for Android TV

A small Android TV app (NVIDIA Shield, Google TV, Android TV boxes) that opens
Rabbit Hole's `/tv` page full screen and passes the remote's keys to it. The
music still comes from your Rabbit Hole server; the app is only the screen.
While music plays it keeps the screen on, so the TV's screensaver does not
cover it; paused or stopped, the TV's own timeout applies again. See the
[TV guide](../docs/tv.md) for what the page does.

## Install

1. Download the `rabbithole-tv-debug-apk` artifact from the latest
   **Android TV app** run in GitHub Actions and unzip it.
2. On the TV, turn on **Developer options** and **USB debugging** (network
   debugging on a Shield), then from a computer on the same network:

   ```
   adb connect <tv-address>
   adb install -r rabbithole-tv-<version>-<commit>-debug.apk
   ```

3. Open **Rabbit Hole** from the TV's apps row.

## First start

Enter the address of your Rabbit Hole server, the same one you open in a
browser, for example `http://192.168.1.10:3777`. The app remembers it. Press
**Menu** on the remote at any time to change it. If the server does not answer,
the app goes back to this screen and says so.

## Remote

| Key | Does |
|-----|------|
| D-pad | Moves between controls |
| OK | Presses the focused control |
| Play/pause, next, previous, stop, fast forward, rewind | Control the zone or player on screen |
| Arrows and OK on an HQPlayer page | Move and press the pointer; volume controls do not respond |
| Back | Closes an HQPlayer page or a menu, leaves a folder, returns from Browse to Now Playing, then leaves the app |
| Menu | Changes the server address |

## Build

`gradle testDebugUnitTest assembleDebug` in this folder, with JDK 17, Gradle
8.11 and the Android SDK (platform 35). CI does the same in
`.github/workflows/android-tv.yml`.

CI signs the debug APK with one shared key (the `RH_TV_DEBUG_KEYSTORE_B64`
secret) and checks the signer against `RH_TV_DEBUG_CERT_SHA256`, so a newer APK
installs over the old one with `adb install -r` and keeps the server address.
Builds from 0.1.1 or earlier used a throwaway key: uninstall those once with
`adb uninstall io.github.guyp2k.rabbitholetv` before installing 0.1.2 or later.
A local build without `RH_TV_DEBUG_KEYSTORE` set uses your own debug key.
