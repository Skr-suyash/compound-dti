// Settings: profile, topics, appearance, prototype controls, sign out.
import { router } from "expo-router";
import { CalendarClock, Check, LogOut, Monitor, Moon, RotateCcw, Sun, Wrench } from "lucide-react-native";
import { useState, type ReactNode } from "react";
import { Alert, Pressable, Text, View } from "react-native";
import { TOPICS } from "@/lib/seed";
import { useStore } from "@/lib/store";
import type { CurrentUser, TopicId } from "@/lib/types";
import { fonts, useTheme } from "@m/theme";
import { Avatar, Button, Card, Input, T } from "@m/ui/core";
import { PageTitle, Screen, StackHeader } from "@m/ui/layout";
import { toast } from "@m/ui/toast";

function Block({ title, sub, children }: { title: string; sub: string; children: ReactNode }) {
  const { c } = useTheme();
  return (
    <View style={{ marginTop: 28 }}>
      <T v="heading" style={{ fontSize: 16 }}>{title}</T>
      <T v="small" color={c.muted} style={{ marginTop: 2, marginBottom: 12 }}>{sub}</T>
      {children}
    </View>
  );
}

export default function SettingsScreen() {
  const user = useStore((s) => s.user);
  if (!user) return null;
  return <SettingsForm user={user} />;
}

function SettingsForm({ user }: { user: CurrentUser }) {
  const { c, preference, setPreference } = useTheme();
  const demoTools = useStore((s) => s.demoTools);
  const { updateProfile, signOut, resetDemo, startNewDay } = useStore.getState();
  const [name, setName] = useState(user.name);
  const [bio, setBio] = useState(user.bio ?? "");
  const [topics, setTopics] = useState<TopicId[]>(user.topics);
  const [busy, setBusy] = useState<string | null>(null);
  const dirty = name !== user.name || bio !== (user.bio ?? "") || topics.join() !== user.topics.join();
  const run = async (key: string, fn: () => Promise<void>) => {
    setBusy(key);
    try {
      await fn();
    } finally {
      setBusy(null);
    }
  };
  return (
    <Screen header={<StackHeader title="Settings" />}>
      <PageTitle eyebrow="Settings" title="Your account" sub="Profile, topics, appearance and prototype controls." />

      <Block title="Profile" sub="How you appear on your posts and profile.">
        <View style={{ flexDirection: "row", alignItems: "center", gap: 14, marginBottom: 16 }}>
          <Avatar name={name || user.name} tone="value" size={56} />
          <View>
            <T v="heading">{name || user.name}</T>
            <T v="small" color={c.muted}>@{user.handle}</T>
          </View>
        </View>
        <View style={{ gap: 14 }}>
          <Input label="Name" value={name} onChangeText={setName} maxLength={60} />
          <Input label="Bio" value={bio} onChangeText={setBio} multiline maxLength={160} hint={`${bio.length}/160`} />
        </View>
      </Block>

      <Block title="Topics" sub="Your daily feed draws only from these. Pick up to four.">
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {TOPICS.map((t) => {
            const on = topics.includes(t.id);
            return (
              <Pressable
                key={t.id}
                onPress={() => setTopics((x) => (on ? x.filter((y) => y !== t.id) : x.length >= 4 ? x : [...x, t.id]))}
                style={{ flexDirection: "row", alignItems: "center", gap: 6, height: 40, borderRadius: 12, borderWidth: 1, borderColor: on ? c.ink : c.line, backgroundColor: on ? c.ink : "transparent", paddingHorizontal: 14 }}
              >
                {on ? <Check size={14} color={c.paper} /> : null}
                <Text style={{ fontFamily: fonts.sans, fontSize: 14, color: on ? c.paper : c.body }}>{t.name}</Text>
              </Pressable>
            );
          })}
        </View>
        <T v="tiny" color={c.muted} style={{ marginTop: 10 }}>Topic changes apply from your next daily feed.</T>
      </Block>

      <Button
        style={{ marginTop: 20 }}
        full
        title="Save changes"
        loading={busy === "save"}
        disabled={!dirty || !name.trim() || topics.length === 0}
        onPress={() =>
          run("save", async () => {
            await updateProfile({ name: name.trim(), bio: bio.trim(), topics });
            if (useStore.getState().syncError) return;
            toast({ title: "Saved", body: "Your profile has been updated.", tone: "ink" });
          })
        }
      />

      <Block title="Appearance" sub="Compound is designed for long, comfortable reading in both themes.">
        <View style={{ flexDirection: "row", gap: 10 }}>
          {(
            [
              ["light", "Paper", Sun],
              ["dark", "Ink", Moon],
              ["system", "System", Monitor],
            ] as const
          ).map(([t, label, Icon]) => {
            const on = preference === t;
            const bg = t === "light" ? "#f4f1ea" : t === "dark" ? "#0c141e" : c.paper2;
            const bar = t === "light" ? "#0f1b2a4d" : t === "dark" ? "#ede8dd4d" : c.muted + "66";
            const accent = t === "light" ? "#0b7a63" : t === "dark" ? "#3cc7a4" : c.value;
            return (
              <Pressable key={t} onPress={() => setPreference(t)} style={{ flex: 1, overflow: "hidden", borderRadius: 16, borderWidth: on ? 2 : 1, borderColor: on ? c.ink : c.line }}>
                <View style={{ height: 64, flexDirection: "row", alignItems: "flex-end", gap: 5, padding: 10, backgroundColor: bg }}>
                  {[10, 16, 22, 30].map((h, i) => (
                    <View key={h} style={{ width: 10, height: h, borderRadius: 2, backgroundColor: i === 3 ? accent : bar }} />
                  ))}
                </View>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 6, padding: 10, backgroundColor: c.card }}>
                  <Icon size={14} color={c.ink} />
                  <T v="small" color={c.ink} style={{ flex: 1 }}>{label}</T>
                  {on ? <Check size={14} color={c.value} /> : null}
                </View>
              </Pressable>
            );
          })}
        </View>
      </Block>

      {demoTools ? (
        <Block title="Prototype controls" sub="Helpers for demonstrating the product. Not part of the real app.">
          <Card style={{ gap: 18 }}>
            <View style={{ gap: 10 }}>
              <T v="body" weight="semi">Jump to tomorrow</T>
              <T v="small" color={c.muted}>Builds the next day’s feed from posts you haven’t seen.</T>
              <Button
                variant="outline"
                size="sm"
                style={{ alignSelf: "flex-start" }}
                title="New day"
                loading={busy === "day"}
                icon={<CalendarClock size={15} color={c.ink} />}
                onPress={() =>
                  run("day", async () => {
                    await startNewDay();
                    router.navigate("/feed");
                  })
                }
              />
            </View>
            <View style={{ gap: 10, borderTopWidth: 1, borderTopColor: c.line, paddingTop: 16 }}>
              <T v="body" weight="semi">Reset demo data</T>
              <T v="small" color={c.muted}>Resets your demo feed and private browsing history. Shared posts and ratings are preserved.</T>
              <Button
                variant="danger"
                size="sm"
                style={{ alignSelf: "flex-start" }}
                title="Reset"
                loading={busy === "reset"}
                icon={<RotateCcw size={15} color="#fff" />}
                onPress={() =>
                  Alert.alert("Reset demo data?", "Your demo feed and private browsing history will be reset.", [
                    { text: "Cancel", style: "cancel" },
                    {
                      text: "Reset",
                      style: "destructive",
                      onPress: () =>
                        void run("reset", async () => {
                          await resetDemo();
                          if (!useStore.getState().syncError) router.navigate("/feed");
                        }),
                    },
                  ])
                }
              />
            </View>
            <Pressable onPress={() => router.push("/probe")} style={{ flexDirection: "row", alignItems: "center", gap: 8, borderTopWidth: 1, borderTopColor: c.line, paddingTop: 16 }}>
              <Wrench size={15} color={c.muted} />
              <T v="small" color={c.muted}>Connection diagnostics</T>
            </Pressable>
          </Card>
        </Block>
      ) : null}

      <View style={{ marginTop: 32, gap: 10 }}>
        <T v="eyebrow">Session</T>
        <Button
          variant="outline"
          title="Sign out"
          loading={busy === "out"}
          icon={<LogOut size={16} color={c.ink} />}
          onPress={() =>
            run("out", async () => {
              await signOut();
              if (!useStore.getState().syncError) router.replace("/");
            })
          }
        />
      </View>
    </Screen>
  );
}
