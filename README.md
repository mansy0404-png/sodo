# sodo

Seven glowing pixel koi in a night pond. They drift on their own, then gather
into circles, double rings, spirals, figure eights, waves and wedges when the
pond hears music.

**Live:** https://mansy0404-png.github.io/sodo/

## What it does

- Seven original koi, each with its own colour and swim rhythm.
- Shapes change with the loudness of the song: loud passages shift the school
  quickly, quiet ones let a formation linger.
- Water, caustics, ripples and fireflies, drawn at low resolution and scaled
  with crisp pixels.
- Three sound sources:
  - the built-in demo loop;
  - an audio file from your device (mp3, m4a, ogg, wav);
  - device sound through the browser's share picker.
- Installable PWA with offline caching.
- No accounts, uploads or server. Audio stays on the device.

## Device sound (YouTube, Spotify, etc.)

This uses the browser's screen-share picker; a website cannot listen to another
tab on its own. On desktop Chrome, Edge or Brave:

1. Play the video or music in another tab.
2. In sodo, open **Music** → **Use device sound**.
3. Pick the tab that is playing.
4. Tick **Share tab audio** at the bottom of the picker (easy to miss).

The pond analyses the shared audio silently, so there is no echo. Phone
browsers cannot capture other apps' audio; use the Android app below instead.

## Android app

The Capacitor wrapper in `android/` uses Android 10+ `AudioPlaybackCapture`, so
the app can hear YouTube, Spotify and other players directly.

- **Download:** [sodo-0.1.0.apk](release/sodo-0.1.0.apk) (release-signed)
- **Checksum:** `2e18889f3e75a5cb1070b709555111d8640d7bf8078462ea37a1db22a15a88d2`
- **Install:** allow installs from your browser or file manager, then open the
  APK.
- **Listen:** start a video or player, open sodo, then **Music** → **Use device
  sound**. Android asks for microphone access and to cast/record the screen
  because those permissions unlock app audio. sodo never uses the microphone,
  records sound or shows the screen. Allow both prompts, then return to the
  player. A notification stays visible while the pond is listening.
- Some apps block playback capture. If the pond stays silent, try another
  player or play a song inside sodo.

Build it locally with JDK 21, Android SDK platform 37 and build-tools 37:

```bash
export JAVA_HOME=/path/to/jdk-21
export ANDROID_HOME=$HOME/Android/Sdk
pnpm build:android

# Debug build for testing
cd android && ./gradlew assembleDebug

# Release build (needs the local keystore, see below)
cd android && ./gradlew assembleRelease
```

The debug APK lands in `android/app/build/outputs/apk/debug/app-debug.apk`.
The release APK lands in `android/app/build/outputs/apk/release/`.

The release keystore lives in `android/keystore/` and is intentionally ignored
by git. Keep it backed up: Android only installs an update signed with the same
key. Without `android/keystore/keystore.properties`, `assembleRelease` still
builds an unsigned APK.

## Develop

```bash
pnpm install
pnpm dev
```

Local production build and preview:

```bash
pnpm build
pnpm preview
```

Build for this repository's GitHub Pages path:

```bash
VITE_BASE=/sodo/ pnpm build
```

The committed `dist/` is that Pages build, so the repository contains a
ready-to-serve copy of the app as well as the source.

## Deploy

```bash
pnpm deploy
```

That builds with the `/sodo/` base, writes `dist/.nojekyll`, and force-pushes a
temporary copy of the build to the `gh-pages` branch. GitHub Pages serves that
branch at https://mansy0404-png.github.io/sodo/. Pushing source changes alone
does not publish them; run `pnpm deploy` after a change.

## Controls

- Play / pause in the dock.
- Music button: choose the demo, a file or device sound.
- Dotted-ring button in the top bar: skip to the next formation.
- Tap or click the water to send ripples through the school.
- `Space` play/pause, `M` music, `S` settings.

## Stack

Vite, TypeScript, Canvas 2D, Web Audio API, vite-plugin-pwa, Silkscreen.

Made for slow evenings.
