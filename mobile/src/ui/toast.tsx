// Lightweight toasts, mirroring src/components/toast.tsx.
import { useEffect, useState } from "react";
import { Text, View } from "react-native";
import Animated, { FadeInDown, FadeOutDown } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { fonts, useTheme } from "../theme";

type Toast = { id: number; title: string; body?: string; tone?: "value" | "ember" | "ink" };
let listeners: ((t: Toast[]) => void)[] = [];
let toasts: Toast[] = [];
let next = 1;

export function toast(input: Omit<Toast, "id">) {
  const t = { id: next++, ...input };
  toasts = [...toasts, t].slice(-3);
  listeners.forEach((l) => l(toasts));
  setTimeout(() => {
    toasts = toasts.filter((x) => x.id !== t.id);
    listeners.forEach((l) => l(toasts));
  }, 3400);
}

export function Toaster() {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const [items, setItems] = useState<Toast[]>([]);
  useEffect(() => {
    listeners.push(setItems);
    return () => {
      listeners = listeners.filter((l) => l !== setItems);
    };
  }, []);
  return (
    <View pointerEvents="none" style={{ position: "absolute", left: 16, right: 16, bottom: insets.bottom + 92, gap: 8 }}>
      {items.map((t) => (
        <Animated.View
          key={t.id}
          entering={FadeInDown.springify().damping(18)}
          exiting={FadeOutDown}
          style={{ backgroundColor: c.ink, borderRadius: 16, paddingHorizontal: 16, paddingVertical: 12, borderLeftWidth: 4, borderLeftColor: t.tone === "ember" ? c.ember : c.value }}
        >
          <Text style={{ color: c.paper, fontFamily: fonts.sansSemi, fontSize: 14 }}>{t.title}</Text>
          {t.body ? <Text style={{ color: c.paper, opacity: 0.75, fontFamily: fonts.sans, fontSize: 12.5, marginTop: 2 }}>{t.body}</Text> : null}
        </Animated.View>
      ))}
    </View>
  );
}
