// Three-step profile setup (port of src/app/onboarding/page.tsx).
import { Redirect, router } from "expo-router";
import { ArrowLeft, ArrowRight, Atom, Briefcase, Check, Code2, Coins, Palette, Smile } from "lucide-react-native";
import { useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from "react-native";
import Animated, { FadeInRight } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { TOPICS } from "@/lib/seed";
import { useStore } from "@/lib/store";
import type { TopicId } from "@/lib/types";
import { useTheme } from "@m/theme";
import { Logo } from "@m/ui/brand";
import { Avatar, Button, Input, T } from "@m/ui/core";

export const TOPIC_ICONS: Record<TopicId, typeof Code2> = { life: Smile, arts: Palette, coding: Code2, careers: Briefcase, design: Palette, science: Atom, finance: Coins };

const RULES = [
  { n: "01", t: "Your feed ends.", d: "Around twelve posts a day, chosen by what readers found worth their time. Then you're caught up." },
  { n: "02", t: "You judge with hindsight.", d: "After reading, tell us if it was worth it. Your rating helps good posts climb — and stops bait." },
  { n: "03", t: "Posting is free. Reach is earned.", d: "Every post gets a fair first audience. Clickbait loses posting privileges; low traction never does." },
];

export function TopicGrid({ topics, toggle }: { topics: TopicId[]; toggle: (id: TopicId) => void }) {
  const { c } = useTheme();
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
      {TOPICS.map((t) => {
        const Icon = TOPIC_ICONS[t.id];
        const on = topics.includes(t.id);
        return (
          <Pressable key={t.id} onPress={() => toggle(t.id)} style={{ width: "48%", minHeight: 140, borderRadius: 18, borderWidth: 1, borderColor: on ? c.ink : c.line, backgroundColor: on ? c.ink : c.card, padding: 14, justifyContent: "space-between" }}>
            <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
              <Icon size={22} color={on ? "#3CC7A4" : c.value} strokeWidth={1.7} />
              <View style={{ width: 22, height: 22, borderRadius: 11, borderWidth: 1, borderColor: on ? "#3CC7A4" : c.line2, backgroundColor: on ? "#3CC7A4" : "transparent", alignItems: "center", justifyContent: "center" }}>
                {on ? <Check size={13} color={c.ink} strokeWidth={3} /> : null}
              </View>
            </View>
            <View>
              <T v="label" color={on ? c.paper : c.ink} style={{ fontSize: 14.5 }}>{t.name}</T>
              <T v="tiny" color={on ? c.paper + "99" : c.muted} style={{ marginTop: 3 }}>{t.blurb}</T>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

export default function Onboarding() {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const complete = useStore((s) => s.completeOnboarding);
  const user = useStore((s) => s.user);
  const authenticated = useStore((s) => s.authenticated);
  const [step, setStep] = useState(0);
  const [name, setName] = useState("");
  const [handle, setHandle] = useState("");
  const [handleEdited, setHandleEdited] = useState(false);
  const [topics, setTopics] = useState<TopicId[]>([]);
  const [adult, setAdult] = useState(false);
  const [busy, setBusy] = useState(false);
  if (user) return <Redirect href="/feed" />;
  if (!authenticated) return <Redirect href="/login" />;
  const suggested = name.trim().toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "").slice(0, 18);
  const finalHandle = handleEdited ? handle : suggested;
  const handleOk = /^[a-z0-9_]{3,20}$/.test(finalHandle);
  const canNext = step === 0 ? name.trim().length >= 2 && handleOk : step === 1 ? topics.length >= 1 : adult;
  const next = async () => {
    if (!canNext || busy) return;
    if (step < 2) setStep(step + 1);
    else {
      setBusy(true);
      if (await complete({ name: name.trim(), handle: finalHandle, topics })) router.replace("/feed");
      setBusy(false);
    }
  };
  const toggle = (id: TopicId) => setTopics((t) => (t.includes(id) ? t.filter((x) => x !== id) : t.length >= 4 ? t : [...t, id]));
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: c.paper }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <View style={{ paddingTop: insets.top + 14, paddingHorizontal: 22 }}>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          <Logo />
          <T v="mono">Step {step + 1} of 3</T>
        </View>
        <View style={{ flexDirection: "row", gap: 6, marginTop: 16 }}>
          {[0, 1, 2].map((i) => (
            <View key={i} style={{ flex: 1, height: 4, borderRadius: 2, backgroundColor: i <= step ? c.value : c.paper2 }} />
          ))}
        </View>
      </View>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 22, paddingTop: 30 }}>
        <Animated.View key={step} entering={FadeInRight.duration(250)}>
          {step === 0 ? (
            <View style={{ gap: 16 }}>
              <T v="display">First, what should we call you?</T>
              <T v="body">Your name and handle appear on everything you post.</T>
              <Input label="Your name" value={name} onChangeText={setName} placeholder="Aarav Kumar" autoFocus autoCapitalize="words" />
              <Input
                label="Handle"
                value={finalHandle}
                autoCapitalize="none"
                autoCorrect={false}
                onChangeText={(v) => {
                  setHandleEdited(true);
                  setHandle(v.toLowerCase().replace(/[^a-z0-9_]/g, ""));
                }}
                placeholder="aarav_kumar"
              />
              <T v="tiny" color={finalHandle && !handleOk ? c.ember : c.muted}>3–20 characters: lowercase letters, numbers and underscores.</T>
              <View style={{ borderRadius: 20, borderWidth: 1, borderColor: c.line, backgroundColor: c.card, padding: 16 }}>
                <T v="eyebrow" style={{ marginBottom: 12 }}>Preview</T>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                  <Avatar name={name || "You"} tone="value" size={44} />
                  <View>
                    <T v="label">{name || "Your name"}</T>
                    <T v="mono">@{finalHandle || "handle"}</T>
                  </View>
                </View>
                <T v="heading" style={{ marginTop: 14 }}>Notes from my first hackathon: what I’d do differently</T>
                <T v="tiny" style={{ marginTop: 4 }}>5 min read · Careers</T>
              </View>
            </View>
          ) : step === 1 ? (
            <View style={{ gap: 16 }}>
              <T v="display">What do you want to get better at?</T>
              <T v="body">Pick up to four topics. Your daily feed draws from these — and nothing else is pushed at you.</T>
              <TopicGrid topics={topics} toggle={toggle} />
              <T v="mono">{topics.length}/4 selected</T>
            </View>
          ) : (
            <View style={{ gap: 14 }}>
              <T v="display">Three things that make Compound different.</T>
              {RULES.map((r) => (
                <View key={r.n} style={{ borderRadius: 20, borderWidth: 1, borderColor: c.line, backgroundColor: c.card, padding: 16, flexDirection: "row", gap: 14 }}>
                  <T v="mono" color={c.value} style={{ fontSize: 13 }}>{r.n}</T>
                  <View style={{ flex: 1 }}>
                    <T v="heading">{r.t}</T>
                    <T v="small" style={{ marginTop: 4 }}>{r.d}</T>
                  </View>
                </View>
              ))}
              <Pressable onPress={() => setAdult(!adult)} style={{ flexDirection: "row", alignItems: "center", gap: 12, marginTop: 6 }}>
                <View style={{ width: 22, height: 22, borderRadius: 6, borderWidth: 1, borderColor: adult ? c.value : c.line2, backgroundColor: adult ? c.value : c.card, alignItems: "center", justifyContent: "center" }}>
                  {adult ? <Check size={14} color={c.onInk} strokeWidth={3} /> : null}
                </View>
                <T v="small" color={c.ink} style={{ flex: 1 }}>I’m 18 or older and agree to the community rules.</T>
              </Pressable>
            </View>
          )}
        </Animated.View>
      </ScrollView>
      <View style={{ flexDirection: "row", justifyContent: "space-between", paddingHorizontal: 22, paddingTop: 10, paddingBottom: insets.bottom + 14, borderTopWidth: 1, borderTopColor: c.line, backgroundColor: c.paper }}>
        <Button variant="ghost" title="Back" icon={<ArrowLeft size={16} color={c.body} />} disabled={step === 0} onPress={() => setStep(Math.max(0, step - 1))} />
        <Button size="lg" title={step === 2 ? "Start my first day" : "Continue"} loading={busy} iconRight={<ArrowRight size={17} color={c.paper} />} disabled={!canNext || busy} onPress={() => void next()} />
      </View>
    </KeyboardAvoidingView>
  );
}
