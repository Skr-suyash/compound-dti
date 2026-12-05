// Side-effect imports first: Node polyfills, bundled env, then the in-process API bridge.
/* eslint-disable import/no-duplicates */
import "@m/runtime/polyfills";
import "@m/runtime/env";
import "@m/runtime/bridge";
import { DMSans_400Regular } from "@expo-google-fonts/dm-sans/400Regular";
import { DMSans_500Medium } from "@expo-google-fonts/dm-sans/500Medium";
import { DMSans_600SemiBold } from "@expo-google-fonts/dm-sans/600SemiBold";
import { DMSans_700Bold } from "@expo-google-fonts/dm-sans/700Bold";
import { JetBrainsMono_400Regular } from "@expo-google-fonts/jetbrains-mono/400Regular";
import { JetBrainsMono_500Medium } from "@expo-google-fonts/jetbrains-mono/500Medium";
import { Newsreader_400Regular } from "@expo-google-fonts/newsreader/400Regular";
import { Newsreader_400Regular_Italic } from "@expo-google-fonts/newsreader/400Regular_Italic";
import { Newsreader_500Medium } from "@expo-google-fonts/newsreader/500Medium";
import { SpaceGrotesk_500Medium } from "@expo-google-fonts/space-grotesk/500Medium";
import { SpaceGrotesk_600SemiBold } from "@expo-google-fonts/space-grotesk/600SemiBold";
import { SpaceGrotesk_700Bold } from "@expo-google-fonts/space-grotesk/700Bold";
import { useFonts } from "expo-font";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import * as SystemUI from "expo-system-ui";
import { X } from "lucide-react-native";
import { useEffect, useState } from "react";
import { AppState, Pressable, Text, View } from "react-native";
import { SafeAreaProvider, useSafeAreaInsets } from "react-native-safe-area-context";
import { useStore } from "@/lib/store";
import { prepareBridge } from "@m/runtime/bridge";
import { preloadLocalStorage } from "@m/runtime/polyfills";
/* eslint-enable import/no-duplicates */
import { fonts, ThemeProvider, useTheme } from "@m/theme";
import { markActivity } from "@m/ui/session";
import { Toaster } from "@m/ui/toast";

SplashScreen.preventAutoHideAsync().catch(() => {});

function SyncBanner() {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const error = useStore((s) => s.syncError);
  const refresh = useStore((s) => s.refresh);
  const clear = useStore((s) => s.clearError);
  if (!error) return null;
  return (
    <View accessibilityRole="alert" style={{ position: "absolute", left: 14, right: 14, bottom: insets.bottom + 84, flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 18, borderWidth: 1, borderColor: c.ember + "4d", backgroundColor: c.card, padding: 14, elevation: 8 }}>
      <Text style={{ flex: 1, fontFamily: fonts.sans, fontSize: 13, lineHeight: 18, color: c.ink }}>{error}</Text>
      <Pressable onPress={() => void refresh()} hitSlop={8}>
        <Text style={{ fontFamily: fonts.sansSemi, fontSize: 13, color: c.value }}>Retry</Text>
      </Pressable>
      <Pressable onPress={clear} hitSlop={8} accessibilityLabel="Dismiss error">
        <X size={16} color={c.muted} />
      </Pressable>
    </View>
  );
}

function Shell() {
  const { c, dark } = useTheme();
  const refresh = useStore((s) => s.refresh);
  useEffect(() => {
    SystemUI.setBackgroundColorAsync(c.paper).catch(() => {});
  }, [c.paper]);
  useEffect(() => {
    void refresh();
    const sub = AppState.addEventListener("change", (s) => s === "active" && void refresh());
    return () => sub.remove();
  }, [refresh]);
  return (
    <View style={{ flex: 1, backgroundColor: c.paper }} onTouchStart={markActivity}>
      <StatusBar style={dark ? "light" : "dark"} />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.paper }, animation: "slide_from_right" }} />
      <SyncBanner />
      <Toaster />
    </View>
  );
}

export default function Root() {
  const [loaded] = useFonts({
    SpaceGrotesk_500Medium,
    SpaceGrotesk_600SemiBold,
    SpaceGrotesk_700Bold,
    DMSans_400Regular,
    DMSans_500Medium,
    DMSans_600SemiBold,
    DMSans_700Bold,
    Newsreader_400Regular,
    Newsreader_400Regular_Italic,
    Newsreader_500Medium,
    JetBrainsMono_400Regular,
    JetBrainsMono_500Medium,
  });
  const [storage, setStorage] = useState(false);
  useEffect(() => {
    Promise.all([preloadLocalStorage(), prepareBridge()]).finally(() => setStorage(true));
  }, []);
  const ready = loaded && storage;
  useEffect(() => {
    if (ready) SplashScreen.hideAsync().catch(() => {});
  }, [ready]);
  if (!ready) return null;
  return (
    <View style={{ flex: 1 }}>
      <SafeAreaProvider>
        <ThemeProvider>
          <Shell />
        </ThemeProvider>
      </SafeAreaProvider>
    </View>
  );
}
