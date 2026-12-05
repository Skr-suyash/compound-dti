// Composer helpers: an on-device draft that survives leaving the screen, image picking with resize, and the Spark slide builder.
import AsyncStorage from "@react-native-async-storage/async-storage";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import * as ImagePicker from "expo-image-picker";
import { ChevronLeft, ChevronRight, Plus, Trash2 } from "lucide-react-native";
import { useEffect, useRef, useState } from "react";
import { Pressable, ScrollView, Text, TextInput, View } from "react-native";
import type { SparkScene, SparkTheme, SparkVisual } from "@/lib/types";
import { fonts, useTheme } from "../theme";
import { T } from "./core";
import { SPARK_THEMES, SparkBackdrop } from "./media";
import { SceneView } from "./spark";

/* ------------------------------ Drafts ------------------------------ */

type Saved<S> = { state: S; savedAt: number };

export function useComposerDraft<S extends object>(account: string, state: S, hasContent: (s: S) => boolean) {
  const key = `compound:composer-draft:${account}`;
  const [ready, setReady] = useState(false);
  const [recovery, setRecovery] = useState<Saved<S> | null>(null);
  const [saving, setSaving] = useState(false);
  const [savedAt, setSavedAt] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const skipNext = useRef(true);

  useEffect(() => {
    let cancelled = false;
    AsyncStorage.getItem(key)
      .then((raw) => {
        if (cancelled) return;
        if (raw) {
          const saved = JSON.parse(raw) as Saved<S>;
          if (saved?.state && hasContent(saved.state)) setRecovery(saved);
        }
      })
      .catch(() => !cancelled && setError("Drafts couldn’t be opened on this device. You can still publish."))
      .finally(() => !cancelled && setReady(true));
    return () => {
      cancelled = true;
    };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  const serialized = JSON.stringify(state);
  useEffect(() => {
    if (!ready || recovery) return;
    if (skipNext.current) {
      skipNext.current = false;
      return;
    }
    const timer = setTimeout(async () => {
      setSaving(true);
      try {
        if (hasContent(state)) {
          const at = Date.now();
          await AsyncStorage.setItem(key, JSON.stringify({ state, savedAt: at }));
          setSavedAt(at);
        } else await AsyncStorage.removeItem(key);
        setError(null);
      } catch {
        setError("This draft is too large to keep on the device. Publish or remove the image to save it.");
      } finally {
        setSaving(false);
      }
    }, 700);
    return () => clearTimeout(timer);
  }, [serialized, ready, recovery, key]); // eslint-disable-line react-hooks/exhaustive-deps

  return {
    ready,
    recovery,
    saving,
    savedAt,
    error,
    restored: () => {
      skipNext.current = true;
      setRecovery(null);
    },
    discard: async () => {
      await AsyncStorage.removeItem(key).catch(() => {});
      skipNext.current = true;
      setRecovery(null);
    },
    clear: () => AsyncStorage.removeItem(key),
  };
}

/* ------------------------------ Images ------------------------------ */

/** Pick a photo and return it resized (≤1400px wide) as a JPEG data URL. */
export async function pickImage(): Promise<string | null> {
  const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 1 });
  if (result.canceled || !result.assets[0]) return null;
  const asset = result.assets[0];
  const context = ImageManipulator.manipulate(asset.uri);
  if (asset.width > 1400) context.resize({ width: 1400 });
  const image = await context.renderAsync();
  const saved = await image.saveAsync({ base64: true, compress: 0.82, format: SaveFormat.JPEG });
  return saved.base64 ? `data:image/jpeg;base64,${saved.base64}` : null;
}

/* --------------------------- Spark builder --------------------------- */

const VISUALS: { id: SparkVisual; label: string }[] = [
  { id: "none", label: "Text only" },
  { id: "bars", label: "Bars" },
  { id: "steps", label: "Steps" },
  { id: "checklist", label: "Checklist" },
  { id: "curves", label: "Curves" },
  { id: "waves", label: "Waves" },
  { id: "lever", label: "Lever" },
  { id: "swatches", label: "Contrast" },
];

export function SparkBuilder({ theme, setTheme, scenes, setScenes }: { theme: SparkTheme; setTheme: (t: SparkTheme) => void; scenes: SparkScene[]; setScenes: (s: SparkScene[]) => void }) {
  const { c } = useTheme();
  const [active, setActive] = useState(0);
  const scene = scenes[active] ?? scenes[0]!;
  const update = (patch: Partial<SparkScene>) => setScenes(scenes.map((s, i) => (i === active ? { ...s, ...patch } : s)));
  const field = { borderRadius: 12, borderWidth: 1, borderColor: c.line, backgroundColor: c.paper, paddingHorizontal: 12, paddingVertical: 10, fontFamily: fonts.sans, fontSize: 15, color: c.ink } as const;
  const label = (text: string, extra?: string) => (
    <View style={{ flexDirection: "row", marginBottom: 6 }}>
      <T v="tiny" weight="medium" color={c.body} style={{ flex: 1 }}>{text}</T>
      {extra ? <Text style={{ fontFamily: fonts.mono, fontSize: 10.5, color: c.muted }}>{extra}</Text> : null}
    </View>
  );
  return (
    <View style={{ gap: 16 }}>
      <View>
        <View style={{ flexDirection: "row", alignItems: "center", marginBottom: 8 }}>
          <T v="eyebrow" style={{ flex: 1 }}>Slides</T>
          <Text style={{ fontFamily: fonts.mono, fontSize: 11, color: c.muted }}>{scenes.length}/6</Text>
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
          {scenes.map((s, i) => (
            <Pressable key={i} onPress={() => setActive(i)} style={{ height: 36, minWidth: 36, borderRadius: 12, borderWidth: 1, borderStyle: i !== active && !s.text.trim() ? "dashed" : "solid", borderColor: i === active ? c.ink : c.line2, backgroundColor: i === active ? c.ink : "transparent", alignItems: "center", justifyContent: "center", paddingHorizontal: 10 }}>
              <Text style={{ fontFamily: fonts.mono, fontSize: 12, color: i === active ? c.paper : s.text.trim() ? c.ink : c.muted }}>{i + 1}</Text>
            </Pressable>
          ))}
          {scenes.length < 6 ? (
            <Pressable
              onPress={() => {
                setScenes([...scenes, { kicker: "", text: "", visual: "none" }]);
                setActive(scenes.length);
              }}
              style={{ height: 36, flexDirection: "row", alignItems: "center", gap: 4, borderRadius: 12, paddingHorizontal: 10 }}
            >
              <Plus size={14} color={c.value} />
              <T v="small" color={c.value}>Slide</T>
            </Pressable>
          ) : null}
        </ScrollView>
      </View>

      <View style={{ aspectRatio: 4 / 5, borderRadius: 22, overflow: "hidden", backgroundColor: SPARK_THEMES[theme].bg }}>
        <SparkBackdrop theme={theme} />
        <View style={{ position: "absolute", top: 12, left: 14, right: 14, flexDirection: "row", gap: 4 }}>
          {scenes.map((_, i) => (
            <View key={i} style={{ flex: 1, height: 3, borderRadius: 2, backgroundColor: i <= active ? "#fff" : "rgba(255,255,255,0.3)" }} />
          ))}
        </View>
        <SceneView key={`${active}-${scene.visual}-${theme}`} scene={scene.text ? scene : { ...scene, text: "Your main line appears here" }} theme={theme} scale={0.85} />
        <View style={{ position: "absolute", bottom: 12, right: 12, flexDirection: "row", gap: 8 }}>
          <Pressable onPress={() => setActive(Math.max(0, active - 1))} accessibilityLabel="Previous slide" style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: "rgba(255,255,255,0.15)", alignItems: "center", justifyContent: "center" }}>
            <ChevronLeft size={18} color="#fff" />
          </Pressable>
          <Pressable onPress={() => setActive(Math.min(scenes.length - 1, active + 1))} accessibilityLabel="Next slide" style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: "rgba(255,255,255,0.15)", alignItems: "center", justifyContent: "center" }}>
            <ChevronRight size={18} color="#fff" />
          </Pressable>
        </View>
      </View>

      <View>
        {label("Kicker")}
        <TextInput value={scene.kicker ?? ""} onChangeText={(t) => update({ kicker: t.slice(0, 30) })} placeholder="e.g. Physics in 30s" placeholderTextColor={c.muted} style={field} />
      </View>
      <View>
        {label("Main line", `${scene.text.length}/90`)}
        <TextInput value={scene.text} onChangeText={(t) => update({ text: t.slice(0, 90) })} multiline placeholder="One idea per slide. Short and true." placeholderTextColor={c.muted} style={[field, { minHeight: 64, textAlignVertical: "top" }]} />
      </View>
      <View>
        {label("Supporting line (optional)")}
        <TextInput value={scene.sub ?? ""} onChangeText={(t) => update({ sub: t.slice(0, 60) || undefined })} placeholder="e.g. distance × force × angle" placeholderTextColor={c.muted} style={field} />
      </View>
      <View>
        {label("Animated visual")}
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
          {VISUALS.map((v) => {
            const on = (scene.visual ?? "none") === v.id;
            return (
              <Pressable key={v.id} onPress={() => update({ visual: v.id })} style={{ height: 32, borderRadius: 999, borderWidth: 1, borderColor: on ? c.ink : c.line, backgroundColor: on ? c.ink : "transparent", paddingHorizontal: 12, justifyContent: "center" }}>
                <Text style={{ fontFamily: fonts.sans, fontSize: 12.5, color: on ? c.paper : c.body }}>{v.label}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>
      <View style={{ flexDirection: "row", alignItems: "center" }}>
        <View style={{ flex: 1, flexDirection: "row", gap: 10 }}>
          {(Object.keys(SPARK_THEMES) as SparkTheme[]).map((t) => (
            <Pressable key={t} onPress={() => setTheme(t)} accessibilityLabel={`${t} theme`} style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: SPARK_THEMES[t].bg, borderWidth: theme === t ? 3 : 0, borderColor: c.ink }} />
          ))}
        </View>
        {scenes.length > 2 ? (
          <Pressable
            onPress={() => {
              setScenes(scenes.filter((_, i) => i !== active));
              setActive(Math.max(0, active - 1));
            }}
            style={{ flexDirection: "row", alignItems: "center", gap: 4 }}
          >
            <Trash2 size={14} color={c.ember} />
            <T v="small" color={c.ember}>Remove slide</T>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}
