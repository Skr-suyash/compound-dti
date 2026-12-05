import { useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";

export default function Probe() {
  const [log, setLog] = useState<string[]>([]);
  const add = (line: string) => setLog((l) => [...l, line]);
  async function run() {
    setLog([]);
    try {
      const t0 = Date.now();
      const h = await fetch("/api/v1/health").then((r) => r.json());
      add(`health ${JSON.stringify(h)} ${Date.now() - t0}ms`);
      const code = await fetch("/api/v1/auth/code", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Compound-Request": "1" },
        body: JSON.stringify({ email: "probe@compound.test" }),
      }).then((r) => r.json());
      add(`code ${JSON.stringify(code).slice(0, 200)}`);
      const v = await fetch("/api/v1/auth/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Compound-Request": "1" },
        body: JSON.stringify({ challengeId: code.challengeId, code: code.developmentCode }),
      }).then((r) => r.json());
      add(`verify ${JSON.stringify(v).slice(0, 300)}`);
      const s = await fetch("/api/v1/state").then((r) => r.json());
      add(`state user=${s?.state?.user?.email ?? "none"} posts=${s?.state?.posts?.length ?? 0}`);
    } catch (e) {
      add(`ERROR ${(e as Error).message}\n${(e as Error).stack?.slice(0, 600)}`);
    }
  }
  return (
    <View style={{ flex: 1, backgroundColor: "#0c141e", paddingTop: 60, paddingHorizontal: 16 }}>
      <Pressable onPress={run} style={{ backgroundColor: "#3cc7a4", padding: 14, borderRadius: 10 }}>
        <Text style={{ color: "#0c141e", fontWeight: "700", textAlign: "center" }}>Run database probe</Text>
      </Pressable>
      <ScrollView style={{ marginTop: 16 }}>
        {log.map((l, i) => (
          <Text key={i} selectable style={{ color: "#ede8dd", fontFamily: "monospace", fontSize: 12, marginBottom: 8 }}>{l}</Text>
        ))}
      </ScrollView>
    </View>
  );
}
