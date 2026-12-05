// Compound's design tokens (from src/app/globals.css), light and dark.
import AsyncStorage from "@react-native-async-storage/async-storage";
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useColorScheme } from "react-native";
import type { AvatarTone } from "@/lib/types";

const light = {
  paper: "#f7f8f5",
  paper2: "#edf0e9",
  card: "#ffffff",
  ink: "#20372d",
  ink2: "#2e4338",
  body: "#58665d",
  muted: "#788179",
  line: "#e4e9e1",
  line2: "#cdd6ca",
  value: "#327451",
  value2: "#255c3f",
  valueSoft: "#e2efd9",
  ember: "#b84a1a",
  emberSoft: "#f7e0d3",
  ochre: "#a87a22",
  ochreSoft: "#f1e6cc",
  slate: "#3d5a80",
  slateSoft: "#dfe5ee",
  onInk: "#ffffff",
};

const dark: typeof light = {
  paper: "#0c141e",
  paper2: "#111c29",
  card: "#132030",
  ink: "#ede8dd",
  ink2: "#d9d3c6",
  body: "#b3bccb",
  muted: "#8592a3",
  line: "#22324a",
  line2: "#2d4060",
  value: "#3cc7a4",
  value2: "#6fdcc0",
  valueSoft: "#133a35",
  ember: "#f08a4b",
  emberSoft: "#3a2218",
  ochre: "#e0b45a",
  ochreSoft: "#3a3020",
  slate: "#8fb0d9",
  slateSoft: "#1c2c44",
  onInk: "#0c141e",
};

export type Colors = typeof light;
export type Tone = "value" | "ember" | "ochre" | "slate" | "muted" | "ink";

export const fonts = {
  display: "SpaceGrotesk_600SemiBold",
  displayBold: "SpaceGrotesk_700Bold",
  displayMedium: "SpaceGrotesk_500Medium",
  sans: "DMSans_400Regular",
  sansMedium: "DMSans_500Medium",
  sansSemi: "DMSans_600SemiBold",
  sansBold: "DMSans_700Bold",
  serif: "Newsreader_400Regular",
  serifItalic: "Newsreader_400Regular_Italic",
  serifMedium: "Newsreader_500Medium",
  mono: "JetBrainsMono_400Regular",
  monoMedium: "JetBrainsMono_500Medium",
};

export function toneColors(c: Colors, tone: Tone): { fg: string; bg: string } {
  switch (tone) {
    case "value":
      return { fg: c.value, bg: c.valueSoft };
    case "ember":
      return { fg: c.ember, bg: c.emberSoft };
    case "ochre":
      return { fg: c.ochre, bg: c.ochreSoft };
    case "slate":
      return { fg: c.slate, bg: c.slateSoft };
    case "ink":
      return { fg: c.paper, bg: c.ink };
    default:
      return { fg: c.muted, bg: c.paper2 };
  }
}

export function avatarColors(c: Colors, tone: AvatarTone = "ink"): { fg: string; bg: string } {
  switch (tone) {
    case "value":
      return { bg: c.value, fg: c.onInk };
    case "ember":
      return { bg: c.ember, fg: c.onInk };
    case "ochre":
      return { bg: c.ochre, fg: c.onInk };
    case "slate":
      return { bg: c.slate, fg: c.onInk };
    case "plum":
      return { bg: "#6d4c7d", fg: "#ffffff" };
    case "sky":
      return { bg: "#2f7fb0", fg: "#ffffff" };
    case "rose":
      return { bg: "#b8566b", fg: "#ffffff" };
    default:
      return { bg: c.ink, fg: c.paper };
  }
}

type Preference = "system" | "light" | "dark";
type ThemeValue = { c: Colors; dark: boolean; preference: Preference; setPreference: (p: Preference) => void };

const ThemeContext = createContext<ThemeValue>({ c: dark, dark: true, preference: "system", setPreference: () => {} });
const KEY = "compound.theme";

export function ThemeProvider({ children }: { children: ReactNode }) {
  const system = useColorScheme();
  const [preference, setPref] = useState<Preference>("system");
  useEffect(() => {
    AsyncStorage.getItem(KEY).then((v) => {
      if (v === "light" || v === "dark" || v === "system") setPref(v);
    });
  }, []);
  const isDark = preference === "system" ? system !== "light" : preference === "dark";
  const value = useMemo<ThemeValue>(
    () => ({
      c: isDark ? dark : light,
      dark: isDark,
      preference,
      setPreference: (p) => {
        setPref(p);
        AsyncStorage.setItem(KEY, p).catch(() => {});
      },
    }),
    [isDark, preference],
  );
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export const useTheme = () => useContext(ThemeContext);
