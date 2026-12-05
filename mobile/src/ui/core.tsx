// Compound's base components for React Native.
import * as Haptics from "expo-haptics";
import { forwardRef, type ReactNode } from "react";
import {
  ActivityIndicator,
  Pressable,
  Text as RNText,
  TextInput,
  View,
  type PressableProps,
  type StyleProp,
  type TextInputInstance,
  type TextInputProps,
  type TextProps,
  type TextStyle,
  type ViewStyle,
} from "react-native";
import type { AvatarTone } from "@/lib/types";
import { initials } from "@/lib/utils";
import { avatarColors, fonts, toneColors, useTheme, type Tone } from "../theme";

type Variant = "body" | "small" | "tiny" | "display" | "title" | "heading" | "serif" | "mono" | "eyebrow" | "label";

export function T({
  v = "body",
  color,
  weight,
  style,
  center,
  ...props
}: TextProps & { v?: Variant; color?: string; weight?: "medium" | "semi" | "bold"; center?: boolean }) {
  const { c } = useTheme();
  const base: Record<Variant, TextStyle> = {
    body: { fontFamily: fonts.sans, fontSize: 15, lineHeight: 23, color: c.body },
    small: { fontFamily: fonts.sans, fontSize: 13, lineHeight: 19, color: c.body },
    tiny: { fontFamily: fonts.sans, fontSize: 11.5, lineHeight: 16, color: c.muted },
    display: { fontFamily: fonts.display, fontSize: 34, lineHeight: 37, letterSpacing: -1, color: c.ink },
    title: { fontFamily: fonts.display, fontSize: 24, lineHeight: 28, letterSpacing: -0.6, color: c.ink },
    heading: { fontFamily: fonts.display, fontSize: 18, lineHeight: 23, letterSpacing: -0.3, color: c.ink },
    serif: { fontFamily: fonts.serif, fontSize: 18, lineHeight: 27, color: c.ink },
    mono: { fontFamily: fonts.mono, fontSize: 12, lineHeight: 17, color: c.muted },
    eyebrow: { fontFamily: fonts.mono, fontSize: 10.5, letterSpacing: 1.4, textTransform: "uppercase", color: c.muted },
    label: { fontFamily: fonts.sansSemi, fontSize: 13.5, lineHeight: 18, color: c.ink },
  };
  const w =
    weight === "bold" ? fonts.sansBold : weight === "semi" ? fonts.sansSemi : weight === "medium" ? fonts.sansMedium : undefined;
  return (
    <RNText
      {...props}
      style={[base[v], w && { fontFamily: w }, color ? { color } : null, center && { textAlign: "center" }, style]}
    />
  );
}

type ButtonVariant = "primary" | "accent" | "outline" | "ghost" | "danger" | "soft";

export function Button({
  title,
  onPress,
  variant = "primary",
  size = "md",
  icon,
  iconRight,
  disabled,
  loading,
  style,
  full,
  haptic = true,
}: {
  title?: string;
  onPress?: () => void;
  variant?: ButtonVariant;
  size?: "sm" | "md" | "lg";
  icon?: ReactNode;
  iconRight?: ReactNode;
  disabled?: boolean;
  loading?: boolean;
  style?: StyleProp<ViewStyle>;
  full?: boolean;
  haptic?: boolean;
}) {
  const { c } = useTheme();
  const palette: Record<ButtonVariant, { bg: string; fg: string; border?: string }> = {
    primary: { bg: c.ink, fg: c.paper },
    accent: { bg: c.value, fg: c.onInk },
    outline: { bg: "transparent", fg: c.ink, border: c.line2 },
    ghost: { bg: "transparent", fg: c.body },
    danger: { bg: "transparent", fg: c.ember, border: c.ember + "66" },
    soft: { bg: c.valueSoft, fg: c.value },
  };
  const p = palette[variant];
  const h = size === "sm" ? 34 : size === "lg" ? 52 : 44;
  const px = size === "sm" ? 12 : size === "lg" ? 22 : 16;
  const fs = size === "sm" ? 13 : size === "lg" ? 15.5 : 14.5;
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled || loading}
      onPress={() => {
        if (haptic) Haptics.selectionAsync().catch(() => {});
        onPress?.();
      }}
      style={({ pressed }) => [
        {
          height: h,
          paddingHorizontal: px,
          borderRadius: size === "sm" ? 10 : 14,
          backgroundColor: p.bg,
          borderWidth: p.border ? 1 : 0,
          borderColor: p.border,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "center",
          gap: 8,
          opacity: disabled ? 0.4 : pressed ? 0.85 : 1,
          transform: [{ scale: pressed ? 0.98 : 1 }],
          alignSelf: full ? "stretch" : "auto",
        },
        style,
      ]}
    >
      {loading ? <ActivityIndicator size="small" color={p.fg} /> : icon}
      {title ? (
        <RNText style={{ color: p.fg, fontFamily: fonts.sansSemi, fontSize: fs }} numberOfLines={1}>
          {title}
        </RNText>
      ) : null}
      {iconRight}
    </Pressable>
  );
}

export function Chip({ tone = "muted", children, style }: { tone?: Tone; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const { c } = useTheme();
  const t = toneColors(c, tone);
  return (
    <View
      style={[
        { flexDirection: "row", alignItems: "center", gap: 4, alignSelf: "flex-start", borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3, backgroundColor: t.bg },
        style,
      ]}
    >
      {typeof children === "string" || typeof children === "number" ? (
        <RNText style={{ fontFamily: fonts.monoMedium, fontSize: 10, letterSpacing: 0.8, textTransform: "uppercase", color: t.fg }}>{children}</RNText>
      ) : (
        children
      )}
    </View>
  );
}

export function Avatar({ name, tone = "ink", size = 32 }: { name: string; tone?: AvatarTone; size?: number }) {
  const { c } = useTheme();
  const a = avatarColors(c, tone);
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: a.bg, alignItems: "center", justifyContent: "center" }}>
      <RNText style={{ color: a.fg, fontFamily: fonts.display, fontSize: Math.max(10, size * 0.38) }}>{initials(name)}</RNText>
    </View>
  );
}

export function Card({ children, style, onPress, padded = true }: { children: ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void; padded?: boolean }) {
  const { c } = useTheme();
  const base: ViewStyle = { backgroundColor: c.card, borderRadius: 20, borderWidth: 1, borderColor: c.line, padding: padded ? 16 : 0 };
  if (!onPress) return <View style={[base, style]}>{children}</View>;
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [base, { opacity: pressed ? 0.9 : 1, transform: [{ scale: pressed ? 0.99 : 1 }] }, style]}>
      {children}
    </Pressable>
  );
}

export function Row({ children, gap = 8, style, wrap, center = true }: { children: ReactNode; gap?: number; style?: StyleProp<ViewStyle>; wrap?: boolean; center?: boolean }) {
  return <View style={[{ flexDirection: "row", alignItems: center ? "center" : "flex-start", gap, flexWrap: wrap ? "wrap" : "nowrap" }, style]}>{children}</View>;
}

export function Divider({ style }: { style?: StyleProp<ViewStyle> }) {
  const { c } = useTheme();
  return <View style={[{ height: 1, backgroundColor: c.line }, style]} />;
}

export function Meter({ value, tone = "value", height = 6 }: { value: number; tone?: "value" | "ember" | "ochre" | "ink"; height?: number }) {
  const { c } = useTheme();
  const color = { value: c.value, ember: c.ember, ochre: c.ochre, ink: c.ink }[tone];
  return (
    <View style={{ height, borderRadius: height, backgroundColor: c.paper2, overflow: "hidden" }}>
      <View style={{ height, width: `${Math.max(0, Math.min(100, Math.round(value * 100)))}%`, backgroundColor: color, borderRadius: height }} />
    </View>
  );
}

export function Stat({ label, value, sub, accent }: { label: string; value: ReactNode; sub?: ReactNode; accent?: boolean }) {
  const { c } = useTheme();
  return (
    <View style={{ gap: 6, flex: 1 }}>
      <T v="eyebrow">{label}</T>
      <RNText style={{ fontFamily: fonts.display, fontSize: 28, lineHeight: 30, letterSpacing: -0.6, color: accent ? c.value : c.ink }}>{value}</RNText>
      {sub ? <T v="tiny">{sub}</T> : null}
    </View>
  );
}

export const Input = forwardRef<TextInputInstance, TextInputProps & { label?: string; hint?: string; multiline?: boolean }>(function Input(
  { label, hint, style, multiline, ...props },
  ref,
) {
  const { c } = useTheme();
  return (
    <View style={{ gap: 6 }}>
      {label ? <T v="label">{label}</T> : null}
      <TextInput
        ref={ref}
        placeholderTextColor={c.muted}
        multiline={multiline}
        {...props}
        style={[
          {
            borderWidth: 1,
            borderColor: c.line2,
            backgroundColor: c.card,
            borderRadius: 14,
            paddingHorizontal: 14,
            paddingVertical: multiline ? 12 : 0,
            minHeight: multiline ? 110 : 48,
            textAlignVertical: multiline ? "top" : "center",
            color: c.ink,
            fontFamily: fonts.sans,
            fontSize: 16,
          },
          style,
        ]}
      />
      {hint ? <T v="tiny">{hint}</T> : null}
    </View>
  );
});

export function Segmented<V extends string | number>({
  options,
  value,
  onChange,
}: {
  options: { value: V; label: string }[];
  value: V;
  onChange: (v: V) => void;
}) {
  const { c } = useTheme();
  return (
    <View style={{ flexDirection: "row", backgroundColor: c.paper2, borderRadius: 14, padding: 4, gap: 4 }}>
      {options.map((o) => {
        const active = o.value === value;
        return (
          <Pressable
            key={String(o.value)}
            onPress={() => {
              Haptics.selectionAsync().catch(() => {});
              onChange(o.value);
            }}
            style={{ flex: 1, height: 38, borderRadius: 10, alignItems: "center", justifyContent: "center", backgroundColor: active ? c.card : "transparent", borderWidth: active ? 1 : 0, borderColor: c.line }}
          >
            <RNText style={{ fontFamily: active ? fonts.sansSemi : fonts.sansMedium, fontSize: 13.5, color: active ? c.ink : c.muted }}>{o.label}</RNText>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Pill({ label, active, onPress, icon }: { label: string; active?: boolean; onPress?: () => void; icon?: ReactNode }) {
  const { c } = useTheme();
  return (
    <Pressable
      onPress={() => {
        Haptics.selectionAsync().catch(() => {});
        onPress?.();
      }}
      style={({ pressed }) => ({
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
        height: 36,
        paddingHorizontal: 14,
        borderRadius: 999,
        borderWidth: 1,
        borderColor: active ? c.ink : c.line2,
        backgroundColor: active ? c.ink : pressed ? c.paper2 : c.card,
      })}
    >
      {icon}
      <RNText style={{ fontFamily: fonts.sansMedium, fontSize: 13, color: active ? c.paper : c.body }}>{label}</RNText>
    </Pressable>
  );
}

export function IconButton({ onPress, children, label, style, badge }: { onPress?: () => void; children: ReactNode; label: string; style?: StyleProp<ViewStyle>; badge?: boolean } & Pick<PressableProps, "hitSlop">) {
  const { c } = useTheme();
  return (
    <Pressable
      accessibilityLabel={label}
      accessibilityRole="button"
      onPress={onPress}
      hitSlop={8}
      style={({ pressed }) => [{ width: 40, height: 40, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: pressed ? c.paper2 : "transparent" }, style]}
    >
      {children}
      {badge ? <View style={{ position: "absolute", top: 9, right: 9, width: 8, height: 8, borderRadius: 4, backgroundColor: c.value }} /> : null}
    </Pressable>
  );
}

export function Empty({ title, body, action }: { title: string; body?: string; action?: ReactNode }) {
  const { c } = useTheme();
  return (
    <View style={{ alignItems: "center", paddingVertical: 40, paddingHorizontal: 24, gap: 8, borderWidth: 1, borderStyle: "dashed", borderColor: c.line2, borderRadius: 20 }}>
      <T v="heading" center>
        {title}
      </T>
      {body ? (
        <T v="small" center color={c.muted}>
          {body}
        </T>
      ) : null}
      {action ? <View style={{ marginTop: 8 }}>{action}</View> : null}
    </View>
  );
}

export function Loading({ label }: { label?: string }) {
  const { c } = useTheme();
  return (
    <View style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 12, padding: 40 }}>
      <ActivityIndicator color={c.value} />
      {label ? <T v="small" color={c.muted}>{label}</T> : null}
    </View>
  );
}
