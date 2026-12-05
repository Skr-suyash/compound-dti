import { Text, View } from "react-native";
import Svg, { Rect } from "react-native-svg";
import { fonts, useTheme } from "../theme";

/** Four ascending steps (the reach ladder) with the top step lit. */
export function LadderMark({ size = 26, tint }: { size?: number; tint?: string }) {
  const { c } = useTheme();
  const step = tint ?? c.ink;
  return (
    <Svg width={size} height={size} viewBox="0 0 32 32">
      <Rect x={2} y={21} width={5.5} height={9} rx={1.6} fill={step} opacity={0.28} />
      <Rect x={9.5} y={15} width={5.5} height={15} rx={1.6} fill={step} opacity={0.5} />
      <Rect x={17} y={8.5} width={5.5} height={21.5} rx={1.6} fill={step} opacity={0.78} />
      <Rect x={24.5} y={2} width={5.5} height={28} rx={1.6} fill={tint ?? c.value} />
    </Svg>
  );
}

export function Logo({ compact, size = 24 }: { compact?: boolean; size?: number }) {
  const { c } = useTheme();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 9 }}>
      <LadderMark size={size} />
      {!compact && (
        <Text style={{ fontFamily: fonts.display, fontSize: size * 0.76, letterSpacing: -0.6, color: c.ink }}>
          compound<Text style={{ color: c.value }}>.</Text>
        </Text>
      )}
    </View>
  );
}
