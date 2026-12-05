// The signed-out welcome screen: one screen, no scrolling. Brand, the promise, one way in.
import { router } from "expo-router";
import { ArrowRight, Moon, Sun } from "lucide-react-native";
import { Pressable, Text, View, useWindowDimensions } from "react-native";
import Animated, { FadeIn, FadeInDown } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { fonts, useTheme } from "../theme";
import { Logo } from "./brand";
import { Button, IconButton, T } from "./core";

const G = 24;
const go = () => router.push("/login");

export function Landing() {
  const { c, dark, setPreference } = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const size = Math.min(68, Math.round((width - G * 2) / 5.6));
  return (
    <View style={{ flex: 1, backgroundColor: c.paper, paddingTop: insets.top, paddingBottom: insets.bottom + 16, paddingHorizontal: G }}>
      <View style={{ height: 60, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        <Logo />
        <IconButton label={dark ? "Use the light theme" : "Use the dark theme"} onPress={() => setPreference(dark ? "light" : "dark")}>
          {dark ? <Sun size={19} color={c.ink} strokeWidth={1.8} /> : <Moon size={19} color={c.ink} strokeWidth={1.8} />}
        </IconButton>
      </View>

      <View style={{ flex: 1, justifyContent: "center" }}>
        {/* Today's twelve: the day fills up, then it's over. */}
        <View style={{ flexDirection: "row", gap: 4, marginBottom: 34 }} accessibilityLabel="Twelve posts a day">
          {Array.from({ length: 12 }, (_, i) => (
            <Animated.View key={i} entering={FadeIn.delay(250 + i * 70).duration(300)} style={{ flex: 1, height: 6, borderRadius: 3, backgroundColor: c.value }} />
          ))}
        </View>
        <Animated.View entering={FadeInDown.duration(550)}>
          <Text accessibilityRole="header" style={{ fontFamily: fonts.display, fontSize: size, lineHeight: size * 0.98, letterSpacing: -size * 0.045, color: c.ink }}>
            Your feed{"\n"}should <Text style={{ fontFamily: fonts.serifItalic, letterSpacing: -size * 0.03, color: c.value }}>end.</Text>
          </Text>
        </Animated.View>
        <Animated.View entering={FadeInDown.delay(120).duration(550)}>
          <T v="body" style={{ fontSize: 17, lineHeight: 26, marginTop: 20, maxWidth: 340 }}>
            Twelve posts a day, picked because readers found them{" "}
            <Text style={{ fontFamily: fonts.serifItalic, fontSize: 18, color: c.ink }}>worth their time</Text>. Then you’re done.
          </T>
        </Animated.View>
      </View>

      <Animated.View entering={FadeInDown.delay(240).duration(550)} style={{ gap: 6 }}>
        <Button size="lg" full title="Get started" iconRight={<ArrowRight size={17} color={c.paper} />} onPress={go} />
        <Pressable accessibilityRole="button" onPress={go} hitSlop={8} style={{ height: 48, alignItems: "center", justifyContent: "center" }}>
          <T v="body" color={c.body}>
            Have an account? <T v="body" weight="semi" color={c.value}>Sign in</T>
          </T>
        </Pressable>
      </Animated.View>
    </View>
  );
}
