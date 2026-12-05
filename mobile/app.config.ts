import type { ExpoConfig } from "expo/config";
import fs from "node:fs";
import path from "node:path";

// Server settings bundled into the app (database URL, Groq key, secret).
// They come from mobile/compound.env, which git ignores.
function readEnv(file: string): Record<string, string> {
  if (!fs.existsSync(file)) return {};
  const out: Record<string, string> = {};
  for (const line of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && m[2] !== "") out[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
  return out;
}

const compound = readEnv(path.join(__dirname, "compound.env"));

const config: ExpoConfig = {
  name: "Compound",
  slug: "compound",
  scheme: "compound",
  version: "1.0.0",
  orientation: "portrait",
  icon: "./assets/icon.png",
  userInterfaceStyle: "automatic",
  backgroundColor: "#0c141e",
  splash: { image: "./assets/splash-icon.png", resizeMode: "contain", backgroundColor: "#0c141e" },
  android: {
    package: "app.compound.mobile",
    adaptiveIcon: { foregroundImage: "./assets/android-icon-foreground.png", monochromeImage: "./assets/android-icon-monochrome.png", backgroundColor: "#0c141e" },
    softwareKeyboardLayoutMode: "resize",
  },
  plugins: [
    "expo-router",
    "expo-font",
    "expo-video",
    ["expo-splash-screen", { image: "./assets/splash-icon.png", imageWidth: 160, backgroundColor: "#0c141e", dark: { image: "./assets/splash-icon.png", backgroundColor: "#0c141e" } }],
    ["expo-image-picker", { photosPermission: "Compound uses your photos when you add an image to a post." }],
  ],
  experiments: { typedRoutes: false },
  extra: { compound },
};

export default config;
