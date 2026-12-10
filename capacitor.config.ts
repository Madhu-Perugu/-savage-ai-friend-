import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.savageaifriend.app",
  appName: "Savage AI Friend",
  webDir: "dist",
  backgroundColor: "#121110",
  server: {
    androidScheme: "https",
  },
  android: {
    backgroundColor: "#121110",
    allowMixedContent: false,
  },
};

export default config;
