/**
 * Capacitor configuration for packaging Rad-Con Scroller as a native offline Android App Bundle (.aab)
 * for Google Play Store submission.
 *
 * Quick setup:
 *   npm install @capacitor/core @capacitor/cli @capacitor/android
 *   npm run build
 *   npx cap add android
 *   npx cap sync android
 *   npx cap open android
 */
const config = {
  appId: 'com.radcon.scroller3d',
  appName: 'Rad-Con Scroller',
  webDir: 'dist',
  bundledWebRuntime: false,
  android: {
    backgroundColor: '#0B1018',
    allowMixedContent: false,
    captureInput: true,
    webContentsDebuggingEnabled: false,
  },
  server: {
    androidScheme: 'https',
  },
};

export default config;
