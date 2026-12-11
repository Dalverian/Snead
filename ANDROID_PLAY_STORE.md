# Migrating Rad-Con Scroller to Android & Google Play Store

This app is pre-configured with 100% offline bundled assets, multi-touch Android controls (virtual thumbstick, camera drag, two-finger pinch zoom), Android haptics, Screen Wake Lock, automatic app-switch pause, hardware/gesture Back button pause handling, safe-area inset layouts, and adaptive yellow-on-magenta trefoil icons.

You can build a signed Android App Bundle (`.aab`) for Google Play Console using either of the two standard paths below.

## Option A: Capacitor (100% Offline Standalone APK / AAB — Recommended)
Bundles `dist/` directly inside the Android app so it runs offline immediately from first launch without needing a hosted URL.

1. Install Capacitor Android tooling locally:
   ```bash
   npm install @capacitor/core @capacitor/cli @capacitor/android
   ```
2. Build the production bundle and add the Android project (uses `capacitor.config.ts`):
   ```bash
   npm run build
   npx cap add android
   npx cap sync android
   ```
3. Copy `public/pwa-maskable-512x512.png` and `public/pwa-512x512.png` into Android Studio's **Image Asset Studio** (`res/mipmap-*`) for the adaptive launcher icon, then build **Build > Generate Signed Bundle / APK > Android App Bundle (.aab)**.

## Option B: Bubblewrap / Trusted Web Activity (TWA)
Wraps your deployed HTTPS PWA in Chrome's fullscreen Trusted Web Activity.

1. Deploy `dist/` to an HTTPS domain and replace `REPLACE_WITH_YOUR_DEPLOYED_HTTPS_HOST` in `twa-manifest.json`.
2. Run Bubblewrap:
   ```bash
   npm install -g @bubblewrap/cli
   bubblewrap update
   bubblewrap build
   ```
3. Copy your Play App Signing SHA-256 fingerprint into `public/.well-known/assetlinks.json` and redeploy so Chrome removes the browser bar in fullscreen TWA mode.
4. Upload the generated `app-release-bundle.aab` in Google Play Console (use `public/pwa-512x512.png` for the 512×512 Play Store listing icon).
