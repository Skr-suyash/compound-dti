// Email sign-in with a six-digit code (port of src/app/login/page.tsx).
import { router } from "expo-router";
import { ArrowLeft, ArrowRight, Mail } from "lucide-react-native";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, TextInput, View, type TextInputInstance } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { api } from "@/lib/api";
import { useStore } from "@/lib/store";
import type { AppData } from "@/lib/types";
import { settings } from "@m/runtime/env";
import { fonts, useTheme } from "@m/theme";
import { Logo } from "@m/ui/brand";
import { Button, IconButton, T } from "@m/ui/core";

// Private builds only: OWNER_EMAIL in a personal (git-ignored) compound.env signs that account in
// without typing anything. Builds without it never take this path.
const OWNER_EMAIL = settings.OWNER_EMAIL;

export default function Login() {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const [step, setStep] = useState<"email" | "code">("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [challengeId, setChallengeId] = useState("");
  const [developmentCode, setDevelopmentCode] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const codeInput = useRef<TextInputInstance>(null);
  const [quick, setQuick] = useState(Boolean(OWNER_EMAIL));

  useEffect(() => {
    if (!OWNER_EMAIL) return;
    (async () => {
      try {
        const sent = await api<{ challengeId: string; developmentCode?: string }>("auth/code", "POST", { email: OWNER_EMAIL });
        if (!sent.developmentCode) throw new Error("Quick sign-in needs ALLOW_DEV_OTP in this build.");
        const response = await api<{ state: AppData }>("auth/verify", "POST", { challengeId: sent.challengeId, code: sent.developmentCode });
        useStore.setState({ ...response.state, ready: true, syncError: null });
        router.replace(response.state.user ? "/feed" : "/onboarding");
      } catch (e) {
        setError(e instanceof Error ? e.message : "Quick sign-in failed.");
        setQuick(false);
      }
    })();
  }, []);

  const proceed = async (digits: string) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const response = await api<{ state: AppData }>("auth/verify", "POST", { challengeId, code: digits });
      useStore.setState({ ...response.state, ready: true, syncError: null });
      router.replace(response.state.user ? "/feed" : "/onboarding");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Sign-in failed.");
      setCode("");
      codeInput.current?.focus();
    } finally {
      setBusy(false);
    }
  };
  const sendCode = async () => {
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setError("Enter a valid email address.");
    setBusy(true);
    setError(null);
    try {
      const response = await api<{ challengeId: string; developmentCode?: string }>("auth/code", "POST", { email: email.trim() });
      setChallengeId(response.challengeId);
      setDevelopmentCode(response.developmentCode ?? null);
      setCode("");
      setStep("code");
      setTimeout(() => codeInput.current?.focus(), 150);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not request a code.");
    } finally {
      setBusy(false);
    }
  };
  const onCode = (v: string) => {
    const digits = v.replace(/\D/g, "").slice(0, 6);
    setCode(digits);
    if (digits.length === 6) void proceed(digits);
  };

  if (quick)
    return (
      <View style={{ flex: 1, backgroundColor: c.paper, alignItems: "center", justifyContent: "center", gap: 18 }}>
        <Logo size={30} />
        <ActivityIndicator color={c.value} />
        <T v="small" color={c.muted}>Signing you in…</T>
      </View>
    );

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: c.paper }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <View style={{ paddingTop: insets.top, backgroundColor: c.paper }}>
        <View style={{ height: 58, flexDirection: "row", alignItems: "center", paddingLeft: 8, paddingRight: 20, gap: 2 }}>
          <IconButton label="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace("/"))}>
            <ArrowLeft size={21} color={c.ink} />
          </IconButton>
          <Logo />
        </View>
      </View>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ flexGrow: 1, paddingBottom: insets.bottom + 24, paddingHorizontal: 22 }}>
        <View style={{ flex: 1, justifyContent: "center", paddingTop: 12, paddingBottom: 32 }}>
          {step === "email" ? (
            <Animated.View key="email" entering={FadeInDown.duration(250)}>
              <T v="eyebrow" style={{ marginBottom: 14 }}>Welcome</T>
              <T v="display" style={{ fontSize: 38, lineHeight: 40 }}>Sign in to a feed that ends.</T>
              <T v="body" style={{ marginTop: 14 }}>New here? We’ll set up your account in under a minute.</T>
              <T v="label" style={{ marginTop: 36, marginBottom: 8 }}>College or personal email</T>
              <View style={{ flexDirection: "row", alignItems: "center", height: 52, borderRadius: 14, borderWidth: 1, borderColor: c.line2, backgroundColor: c.card, paddingHorizontal: 14, gap: 10 }}>
                <Mail size={17} color={c.muted} />
                <TextInput
                  value={email}
                  onChangeText={setEmail}
                  placeholder="you@college.edu"
                  placeholderTextColor={c.muted}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoComplete="email"
                  autoCorrect={false}
                  returnKeyType="send"
                  onSubmitEditing={() => void sendCode()}
                  style={{ flex: 1, fontFamily: fonts.sans, fontSize: 16, color: c.ink }}
                />
              </View>
              <Button size="lg" full style={{ marginTop: 12 }} title={busy ? "Sending…" : "Email me a sign-in code"} loading={busy} iconRight={busy ? undefined : <ArrowRight size={17} color={c.paper} />} onPress={() => void sendCode()} />
              <T v="tiny" style={{ marginTop: 28, lineHeight: 18 }}>
                By continuing you agree to our community rules: posting is free, reach is earned, and clickbait costs you posting privileges.
              </T>
            </Animated.View>
          ) : (
            <Animated.View key="code" entering={FadeInDown.duration(250)}>
              <Pressable onPress={() => setStep("email")} style={{ flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 28 }}>
                <ArrowLeft size={16} color={c.muted} />
                <T v="small" color={c.muted}>Use a different email</T>
              </Pressable>
              <T v="display" style={{ fontSize: 38, lineHeight: 40 }}>{developmentCode ? "Enter your code." : "Check your inbox."}</T>
              <T v="body" style={{ marginTop: 14 }}>
                {developmentCode ? "Demo sign-in for " : "We sent a 6-digit code to "}
                <T v="body" weight="medium" color={c.ink}>{email}</T>.
              </T>
              <Pressable onPress={() => codeInput.current?.focus()} style={{ flexDirection: "row", gap: 8, marginTop: 32 }}>
                {Array.from({ length: 6 }, (_, i) => (
                  <View key={i} style={{ flex: 1, height: 58, borderRadius: 14, borderWidth: 1, borderColor: code.length === i ? c.ink : c.line2, backgroundColor: c.card, alignItems: "center", justifyContent: "center" }}>
                    <T v="mono" color={c.ink} style={{ fontSize: 22, lineHeight: 28 }}>{code[i] ?? ""}</T>
                  </View>
                ))}
              </Pressable>
              <TextInput
                ref={codeInput}
                value={code}
                onChangeText={onCode}
                keyboardType="number-pad"
                autoComplete="one-time-code"
                textContentType="oneTimeCode"
                maxLength={6}
                editable={!busy}
                style={{ position: "absolute", opacity: 0, height: 1, width: 1 }}
                accessibilityLabel="Six-digit code"
              />
              {developmentCode ? (
                <Pressable onPress={() => onCode(developmentCode)} style={{ marginTop: 16, borderRadius: 14, backgroundColor: c.valueSoft, padding: 14 }}>
                  <T v="small" color={c.value}>
                    Demo code: <T v="mono" color={c.value} style={{ fontSize: 14 }}>{developmentCode}</T> · tap to fill. No email was sent.
                  </T>
                </Pressable>
              ) : (
                <T v="tiny" style={{ marginTop: 14 }}>Your code expires in 10 minutes and can be used once.</T>
              )}
              {busy ? <T v="small" color={c.value} style={{ marginTop: 20 }}>Signing you in…</T> : null}
            </Animated.View>
          )}
          {error ? <T v="small" color={c.ember} accessibilityRole="alert" style={{ marginTop: 18 }}>{error}</T> : null}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
