// Screen scaffolding: safe areas, scrolling, headers.
import { router } from "expo-router";
import { ArrowLeft } from "lucide-react-native";
import type { ReactNode } from "react";
import { KeyboardAvoidingView, Platform, RefreshControl, ScrollView, View, type StyleProp, type ViewStyle } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useStore } from "@/lib/store";
import { useTheme } from "../theme";
import { IconButton, T } from "./core";

export function Screen({
  children,
  scroll = true,
  padded = true,
  refresh = true,
  header,
  footer,
  contentStyle,
  bottomInset = 24,
}: {
  children: ReactNode;
  scroll?: boolean;
  padded?: boolean;
  refresh?: boolean;
  header?: ReactNode;
  footer?: ReactNode;
  contentStyle?: StyleProp<ViewStyle>;
  bottomInset?: number;
}) {
  const { c } = useTheme();
  const pending = useStore((s) => s.pending);
  const reload = useStore((s) => s.refresh);
  const pad = padded ? 18 : 0;
  return (
    <View style={{ flex: 1, backgroundColor: c.paper }}>
      {header}
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        {scroll ? (
          <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={[{ paddingHorizontal: pad, paddingTop: 16, paddingBottom: bottomInset }, contentStyle]}
            refreshControl={refresh ? <RefreshControl refreshing={false} onRefresh={() => void reload()} tintColor={c.value} colors={[c.value]} progressBackgroundColor={c.card} /> : undefined}
          >
            {children}
          </ScrollView>
        ) : (
          <View style={[{ flex: 1, paddingHorizontal: pad }, contentStyle]}>{children}</View>
        )}
      </KeyboardAvoidingView>
      {footer}
      {pending > 0 ? <View pointerEvents="none" style={{ position: "absolute", top: 0, left: 0, right: 0, height: 2, backgroundColor: c.value, opacity: 0.6 }} /> : null}
    </View>
  );
}

export function StackHeader({ title, right, onBack }: { title?: string; right?: ReactNode; onBack?: () => void }) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View style={{ paddingTop: insets.top, backgroundColor: c.card, borderBottomWidth: 1, borderBottomColor: c.line }}>
      <View style={{ height: 54, flexDirection: "row", alignItems: "center", paddingHorizontal: 8, gap: 4 }}>
        <IconButton label="Back" onPress={onBack ?? (() => (router.canGoBack() ? router.back() : router.replace("/feed")))}>
          <ArrowLeft size={21} color={c.ink} />
        </IconButton>
        <T v="heading" numberOfLines={1} style={{ flex: 1, fontSize: 17 }}>
          {title ?? ""}
        </T>
        {right}
      </View>
    </View>
  );
}

export function PageTitle({ eyebrow, title, sub, right }: { eyebrow?: string; title: string; sub?: string; right?: ReactNode }) {
  const { c } = useTheme();
  return (
    <View style={{ marginBottom: 22, gap: 8 }}>
      <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 12 }}>
        <View style={{ flex: 1, gap: 8 }}>
          {eyebrow ? <T v="eyebrow">{eyebrow}</T> : null}
          <T v="display">{title}</T>
        </View>
        {right}
      </View>
      {sub ? <T v="body" color={c.body}>{sub}</T> : null}
    </View>
  );
}

export function Section({ title, children, right, style }: { title?: string; children: ReactNode; right?: ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[{ marginTop: 26, gap: 12 }, style]}>
      {title || right ? (
        <View style={{ flexDirection: "row", alignItems: "center" }}>
          {title ? <T v="eyebrow" style={{ flex: 1 }}>{title}</T> : <View style={{ flex: 1 }} />}
          {right}
        </View>
      ) : null}
      {children}
    </View>
  );
}
