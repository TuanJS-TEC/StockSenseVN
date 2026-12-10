# Android APK for testers (EAS Build) — short design

**Intent.** Let Android users download and try the existing Expo app (`mobile/`) before it is on CH Play.
An SDK was the first idea; it does not reach end users, so it is set aside (the two API clients stay as they are).

**Goals.** One installable APK, built on Expo's cloud (EAS), that talks to production `https://stocksense.id.vn`.
**Non-goals.** iOS build, CH Play/App Store release, the shared SDK, finishing the placeholder tabs
(Watchlist, Portfolio, Trade Plan, Journal, Chat), in-app registration.
**Anti-goals.** An APK that points at a developer machine; a signing key that lives only on one laptop.

**Approaches.**
1. EAS Build `preview` profile → APK (picked): no Android SDK on this machine, EAS keeps the signing key.
   Trade-off: source is uploaded to Expo; free plan has a monthly build quota.
2. Local `expo prebuild` + Gradle: no upload, but needs the Android SDK installed and a keystore we must guard.

**Decided.**
- `mobile/eas.json` with profile `preview`: `distribution: internal`, `android.buildType: apk`,
  `env.EXPO_PUBLIC_API_URL=https://stocksense.id.vn`.
- Signing key generated and stored by EAS (so every later APK installs over the earlier one).
- The owner logs in once with `npx eas login` (free Expo account); `eas init` links the project.

**Left to the builder.** Version code handling (EAS remote auto-increment), verifying the bundle builds
locally (`npm run check:bundle`) before spending a cloud build.
