import type { CapacitorConfig } from "@capacitor/cli";

/**
 * The iOS shell loads the deployed Next.js app in a WKWebView.
 * Override with CAPACITOR_SERVER_URL for local dev (e.g. http://localhost:3000).
 */
const serverUrl =
  process.env.CAPACITOR_SERVER_URL ?? "https://language-of-love.vercel.app";

const config: CapacitorConfig = {
  appId: "app.languageoflove",
  appName: "Language of Love",
  webDir: "public",
  server: {
    url: serverUrl,
    cleartext: serverUrl.startsWith("http://"),
  },
  ios: {
    contentInset: "automatic",
    allowsLinkPreview: false,
    scrollEnabled: false,
    backgroundColor: "#F7F7F8",
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 800,
      launchAutoHide: true,
      backgroundColor: "#F7F7F8",
      showSpinner: false,
    },
    StatusBar: {
      style: "LIGHT",
      backgroundColor: "#F7F7F8",
    },
  },
};

export default config;
