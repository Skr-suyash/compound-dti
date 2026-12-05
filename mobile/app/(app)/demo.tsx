// Guided demo: five chapters — intention, a little humor, a withheld payoff, a better draft, a deliberate exit.
import { router } from "expo-router";
import { ArrowLeft, ArrowRight, Check, CircleDot, FileText, Flag, Leaf, Loader2, Play, RefreshCw, ShieldCheck, Smile } from "lucide-react-native";
import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, Text, View } from "react-native";
import { api } from "@/lib/api";
import { INTENTIONS, type Intention } from "@/lib/intentions";
import type { LensJob, LensStatus } from "@/lib/lens-types";
import { SIGNAL_NAMES } from "@/lib/lens-types";
import { PRESENTATION_EXAMPLES, PRESENTATION_STEPS, type PresentationRun } from "@/lib/presentation";
import { flushSessionClock } from "@/lib/session-clock";
import { useStore } from "@/lib/store";
import { fonts, useTheme } from "@m/theme";
import { Button, Card, T } from "@m/ui/core";
import { Screen, StackHeader } from "@m/ui/layout";
import { CreatorCoach, Disclosure } from "@m/ui/review";
import { FinishSessionButton } from "@m/ui/session";

function Inspection({ job, onRetry }: { job: LensJob | null | undefined; onRetry: () => void }) {
  const { c } = useTheme();
  if (!job) return null;
  if (["running", "queued"].includes(job.status))
    return (
      <View accessibilityRole="progressbar" style={{ marginTop: 16, flexDirection: "row", alignItems: "center", gap: 10, borderRadius: 16, backgroundColor: c.paper2, padding: 14 }}>
        <ActivityIndicator size="small" color={c.value} />
        <T v="small" color={c.body} style={{ flex: 1 }}>{job.stage}. This is the actual job status.</T>
      </View>
    );
  if (job.status === "failed")
    return (
      <View style={{ marginTop: 16, borderRadius: 16, borderWidth: 1, borderColor: c.ember + "40", backgroundColor: c.emberSoft + "59", padding: 14, gap: 10 }}>
        <T v="small" color={c.ember}>{job.error}</T>
        <Button size="sm" variant="outline" title="Retry the check" icon={<RefreshCw size={14} color={c.ink} />} onPress={onRetry} style={{ alignSelf: "flex-start" }} />
        <T v="tiny" color={c.muted}>No result is substituted when a check fails.</T>
      </View>
    );
  const report = job.report;
  const q = report?.quality;
  if (!report || !q) return null;
  const tone = q.outcome === "flag" ? c.ember : q.outcome === "allow" ? c.value : c.ochre;
  const soft = q.outcome === "flag" ? c.emberSoft : q.outcome === "allow" ? c.valueSoft : c.ochreSoft;
  return (
    <View style={{ marginTop: 16, borderRadius: 18, borderWidth: 1, borderColor: tone + "40", backgroundColor: soft + "59", padding: 16 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        {q.outcome === "flag" ? <Flag size={16} color={tone} /> : <ShieldCheck size={16} color={tone} />}
        <T v="small" weight="semi" color={tone}>
          {q.outcome === "flag" ? "Attention tactic flagged" : q.outcome === "allow" ? "The supplied content passed review" : "More context needs a person"}
        </T>
      </View>
      <T v="small" color={c.body} style={{ marginTop: 8 }}>{q.reasons.join(" ")}</T>
      <Text style={{ fontFamily: fonts.mono, fontSize: 10.5, color: c.muted, marginTop: 10 }}>
        {report.cached ? "Earlier real model result reused" : "Live model result"} · {report.semantic.model} · {(report.semantic.durationMs / 1000).toFixed(1)}s model work
        {report.cached && report.cacheSourceAt ? ` · originally ${new Date(report.cacheSourceAt).toLocaleDateString()}` : ""}
      </Text>
      {report.semantic.evidence.length ? (
        <View style={{ gap: 8, marginTop: 12 }}>
          {report.semantic.evidence.map((e, i) => (
            <View key={i} style={{ borderLeftWidth: 3, borderLeftColor: tone, backgroundColor: c.card, borderRadius: 10, padding: 10 }}>
              <T v="tiny" weight="semi" color={tone}>{SIGNAL_NAMES[e.signal]}</T>
              <T v="serif" style={{ fontSize: 15, lineHeight: 21, marginTop: 4 }}>“{e.quote}”</T>
              <T v="tiny" color={c.body} style={{ marginTop: 4 }}>{e.explanation}</T>
            </View>
          ))}
        </View>
      ) : null}
      <View style={{ marginTop: 10 }}>
        <Disclosure label="Inspect the context decision">
          <T v="small" color={c.body}>{report.semantic.review?.explanation ?? "No strong candidate required an additional contextual pass."}</T>
          <T v="tiny" color={c.muted} style={{ marginTop: 6 }}>
            {report.semantic.engine} · {report.coverage}. A model decision is a prototype assessment.
          </T>
        </Disclosure>
      </View>
    </View>
  );
}

function Example({ title, body }: { title: string; body: string }) {
  const { c } = useTheme();
  return (
    <View style={{ marginTop: 16, borderRadius: 18, borderWidth: 1, borderColor: c.line, backgroundColor: c.card, padding: 16 }}>
      <Text style={{ fontFamily: fonts.mono, fontSize: 10, letterSpacing: 0.6, color: c.muted, textTransform: "uppercase" }}>Original illustrative script · actual model inspection</Text>
      <T v="heading" style={{ marginTop: 8, fontSize: 17 }}>{title}</T>
      <T v="small" color={c.body} style={{ marginTop: 6, lineHeight: 21 }}>{body}</T>
    </View>
  );
}

export default function DemoScreen() {
  const { c } = useTheme();
  const [run, setRun] = useState<PresentationRun | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [health, setHealth] = useState<LensStatus | null>(null);
  const [intention, setIntention] = useState<Intention>("relax");
  const session = useStore((s) => s.session);

  useEffect(() => {
    let stopped = false;
    api<{ run: PresentationRun | null }>("lens/presentations")
      .then((d) => !stopped && setRun(d.run))
      .catch((e: Error) => !stopped && setError(e.message))
      .finally(() => !stopped && setLoading(false));
    api<LensStatus>("lens/status")
      .then((d) => !stopped && setHealth(d))
      .catch(() => {});
    return () => {
      stopped = true;
    };
  }, []);

  const running = Boolean([run?.fun, run?.original, run?.revised].some((j) => j && ["running", "queued"].includes(j.status)));
  useEffect(() => {
    if (!run?.id || !running) return;
    let stopped = false;
    const id = run.id;
    const timer = setInterval(() => {
      api<{ run: PresentationRun }>(`lens/presentations/${id}`)
        .then((d) => !stopped && setRun(d.run))
        .catch((e: Error) => !stopped && setError(e.message));
    }, 1600);
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, [run?.id, running]);

  async function refresh() {
    if (!run) return;
    const data = await api<{ run: PresentationRun }>(`lens/presentations/${run.id}`);
    setRun(data.run);
  }
  async function act(action: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (e) {
      setError(e instanceof Error ? e.message : "This step could not finish.");
    } finally {
      setBusy(false);
    }
  }
  const start = () =>
    act(async () => {
      const d = await api<{ run: PresentationRun }>("lens/presentations", "POST", {});
      setRun(d.run);
    });
  const step = (value: number) =>
    run
      ? act(async () => {
          const d = await api<{ run: PresentationRun }>(`lens/presentations/${run.id}`, "PATCH", { step: value });
          setRun(d.run);
        })
      : Promise.resolve();
  const inspect = (example: "fun" | "bait") =>
    run
      ? act(async () => {
          const d = await api<{ run: PresentationRun }>(`lens/presentations/${run.id}/inspect`, "POST", { example });
          setRun(d.run);
        })
      : Promise.resolve();
  const chooseSession = () =>
    act(async () => {
      await flushSessionClock();
      if (session?.status === "ended") await useStore.getState().sessionAction("resume");
      await useStore.getState().setSessionPlan({ intention, budgetMinutes: 3, focusTopic: null });
      const syncError = useStore.getState().syncError;
      if (syncError) throw Error(syncError);
      if (run) {
        const d = await api<{ run: PresentationRun }>(`lens/presentations/${run.id}`, "PATCH", { step: 2 });
        setRun(d.run);
      }
    });
  const retryRevised = () =>
    run?.revised
      ? act(async () => {
          await api(`lens/jobs/${run.revised!.id}/retry`, "POST", {});
          await refresh();
        })
      : Promise.resolve();

  const current = run?.step ?? 1;
  const heading = (text: string) => <T v="display" style={{ fontSize: 28, lineHeight: 33, marginTop: 10 }}>{text}</T>;
  const lead = (text: string) => <T v="body" color={c.body} style={{ marginTop: 8 }}>{text}</T>;

  return (
    <Screen header={<StackHeader title="Guided demo" right={run ? <Button size="sm" variant="ghost" title="New" icon={<RefreshCw size={14} color={c.ink} />} onPress={() => void start()} disabled={busy} /> : undefined} />}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
        <CircleDot size={13} color={c.value} />
        <T v="eyebrow" color={c.value}>A guided prototype walkthrough</T>
      </View>
      <T v="display" style={{ marginTop: 8, fontSize: 30, lineHeight: 35 }}>
        A little value. A real ending<T v="display" color={c.value} style={{ fontSize: 30, lineHeight: 35 }}>.</T>
      </T>
      <T v="body" color={c.body} style={{ marginTop: 8 }}>See a creator add the missing payoff, then leave with your time in your own hands.</T>

      <View style={{ marginTop: 16, borderRadius: 14, backgroundColor: c.paper2, padding: 12, gap: 4 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <ShieldCheck size={13} color={c.value} />
          <T v="tiny" color={c.body}>Private presentation examples · never added to the public feed</T>
        </View>
        <T v="tiny" color={c.muted}>
          {!health ? "Checking services…" : health.analysisReady ? "Hosted reviewer available" : "Live reviewer unavailable; earlier real results may be reused"}
        </T>
      </View>

      {error ? (
        <View accessibilityRole="alert" style={{ marginTop: 12, borderRadius: 12, backgroundColor: c.emberSoft, padding: 12 }}>
          <T v="small" color={c.ember}>{error}</T>
        </View>
      ) : null}

      {loading ? (
        <View style={{ alignItems: "center", paddingVertical: 40, gap: 8 }}>
          <Loader2 size={20} color={c.muted} />
          <T v="small" color={c.muted}>Opening your workspace…</T>
        </View>
      ) : !run ? (
        <Card style={{ marginTop: 18, alignItems: "center", paddingVertical: 28 }}>
          <Leaf size={26} color={c.value} />
          <T v="title" center style={{ marginTop: 10, fontSize: 22 }}>Walk through the difference.</T>
          <T v="small" color={c.body} center style={{ marginTop: 8 }}>
            Five short chapters: your intention, a little humor, a withheld payoff, a better draft, and a deliberate exit. Every AI result comes from an actual analysis.
          </T>
          <Button title="Open the walkthrough" icon={<Play size={15} color={c.paper} />} onPress={() => void start()} loading={busy} style={{ marginTop: 18 }} />
          <T v="tiny" color={c.muted} center style={{ marginTop: 12 }}>You can pause or leave at any chapter. Starting again preserves your earlier workspace.</T>
        </Card>
      ) : (
        <View style={{ marginTop: 18 }}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }} accessibilityLabel="Walkthrough chapters">
            {PRESENTATION_STEPS.map((item, i) => {
              const on = current === i + 1;
              return (
                <Pressable
                  key={item.title}
                  onPress={() => void step(i + 1)}
                  disabled={busy}
                  accessibilityState={{ selected: on }}
                  style={{ width: 168, flexDirection: "row", gap: 10, borderRadius: 16, padding: 12, backgroundColor: on ? c.valueSoft : c.card, borderWidth: 1, borderColor: on ? c.value + "40" : c.line }}
                >
                  <View style={{ width: 24, height: 24, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: on ? c.ink : "transparent", borderWidth: on ? 0 : 1, borderColor: c.line2 }}>
                    <Text style={{ fontFamily: fonts.mono, fontSize: 10, color: on ? c.paper : c.muted }}>{i + 1}</Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <T v="tiny" weight="semi" color={c.ink}>{item.title}</T>
                    <T v="tiny" color={c.muted} numberOfLines={2} style={{ marginTop: 2 }}>{item.description}</T>
                  </View>
                </Pressable>
              );
            })}
          </ScrollView>

          <Card style={{ marginTop: 16 }}>
            <Text style={{ fontFamily: fonts.mono, fontSize: 10.5, color: c.muted }}>Chapter {current} of 5 · choose your own pace</Text>

            {current === 1 ? (
              <>
                {heading("What brings you here?")}
                {lead("Choose a purpose and three minutes. This uses your account’s actual session and today’s fixed selection.")}
                <View style={{ gap: 8, marginTop: 14 }}>
                  {(Object.keys(INTENTIONS) as Intention[]).map((id) => {
                    const on = intention === id;
                    return (
                      <Pressable key={id} onPress={() => setIntention(id)} accessibilityState={{ selected: on }} style={{ borderRadius: 16, borderWidth: 1, borderColor: on ? c.value : c.line, backgroundColor: on ? c.valueSoft + "80" : "transparent", padding: 14 }}>
                        <T v="small" weight="semi" color={c.ink}>{INTENTIONS[id].short}</T>
                        <T v="tiny" color={c.body} style={{ marginTop: 2 }}>{INTENTIONS[id].description}</T>
                      </Pressable>
                    );
                  })}
                </View>
                <Button
                  title={session?.status === "ended" ? "Resume the same selection · 3 minutes" : "Use a 3-minute session"}
                  iconRight={<ArrowRight size={15} color={c.paper} />}
                  onPress={() => void chooseSession()}
                  loading={busy}
                  full
                  style={{ marginTop: 16 }}
                />
              </>
            ) : null}

            {current === 2 ? (
              <>
                <View style={{ marginTop: 12 }}>
                  <Smile size={22} color={c.value} />
                </View>
                {heading("Fun belongs here.")}
                {lead("A silly joke can deliver its promise. Quality is about what the audience receives, not whether a post feels academic.")}
                <Example title={PRESENTATION_EXAMPLES.fun.title} body={PRESENTATION_EXAMPLES.fun.transcript} />
                {!run.fun ? <Button size="sm" title="Inspect this example" onPress={() => void inspect("fun")} loading={busy} style={{ marginTop: 14, alignSelf: "flex-start" }} /> : null}
                <Inspection job={run.fun} onRetry={() => void inspect("fun")} />
              </>
            ) : null}

            {current === 3 ? (
              <>
                <View style={{ marginTop: 12 }}>
                  <Flag size={22} color={c.ember} />
                </View>
                {heading("A promise without a payoff.")}
                {lead("This original demonstration script asks for engagement while withholding the promised steps. Inspect what the model actually finds.")}
                <Example title={PRESENTATION_EXAMPLES.bait.title} body={PRESENTATION_EXAMPLES.bait.transcript} />
                {!run.original ? <Button size="sm" title="Run the real quality check" onPress={() => void inspect("bait")} loading={busy} style={{ marginTop: 14, alignSelf: "flex-start" }} /> : null}
                <Inspection job={run.original} onRetry={() => void inspect("bait")} />
              </>
            ) : null}

            {current === 4 ? (
              <>
                <View style={{ marginTop: 12 }}>
                  <Leaf size={22} color={c.value} />
                </View>
                {heading("Give the creator a way forward.")}
                {lead("Add the actual steps. Keep the useful details. Then submit the revised content to the same quality gate.")}
                <View style={{ marginTop: 14 }}>
                  {run.original?.status === "complete" && ["flag", "review"].includes(run.original.report?.quality?.outcome ?? "") ? (
                    <CreatorCoach
                      presentationId={run.id}
                      resultRevision={run.revised?.id}
                      outcome={
                        run.revised
                          ? run.revised.status === "complete"
                            ? run.revised.report?.quality?.outcome
                            : run.revised.status === "failed"
                              ? "review"
                              : "pending"
                          : run.original.report?.quality?.outcome
                      }
                      onApplied={refresh}
                      sample={PRESENTATION_EXAMPLES.improved}
                    />
                  ) : (
                    <Button variant="outline" title="Inspect the original first" onPress={() => void step(3)} style={{ alignSelf: "flex-start" }} />
                  )}
                </View>
                <Inspection job={run.revised} onRetry={() => void retryRevised()} />
                {run.revised?.report?.quality?.outcome === "allow" ? (
                  <View style={{ marginTop: 12, flexDirection: "row", gap: 8, alignItems: "flex-start" }}>
                    <Check size={15} color={c.value} />
                    <T v="small" color={c.value} style={{ flex: 1 }}>The new draft passed an actual check. It stays in this private presentation workspace.</T>
                  </View>
                ) : null}
              </>
            ) : null}

            {current === 5 ? (
              <>
                <View style={{ marginTop: 12, width: 44, height: 44, borderRadius: 22, backgroundColor: c.valueSoft, alignItems: "center", justifyContent: "center" }}>
                  <Leaf size={20} color={c.value} />
                </View>
                {heading("You can leave with enough.")}
                {lead("You chose the purpose. A creator added value. Your session can end here—even with unfinished posts. The receipt records your actual session, not a fabricated completion score.")}
                <View style={{ marginTop: 16 }}>
                  <FinishSessionButton />
                </View>
                <View style={{ marginTop: 18, borderRadius: 16, backgroundColor: c.paper2, padding: 14 }}>
                  <T v="small" weight="semi" color={c.ink}>Take the prototype to real people</T>
                  <T v="tiny" color={c.body} style={{ marginTop: 4 }}>
                    A short observation sheet and a fresh-content evaluation template are ready. No participant feedback has been invented.
                  </T>
                  <View style={{ gap: 6, marginTop: 10 }}>
                    {["research-kit.md", "feedback-template.csv", "evaluation-template.json"].map((file) => (
                      <View key={file} style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                        <FileText size={13} color={c.muted} />
                        <Text style={{ fontFamily: fonts.mono, fontSize: 11, color: c.body }}>public/demo/{file}</Text>
                      </View>
                    ))}
                  </View>
                  <T v="tiny" color={c.muted} style={{ marginTop: 8 }}>These files ship with the web app; download them there.</T>
                </View>
              </>
            ) : null}

            <View style={{ marginTop: 22, paddingTop: 14, borderTopWidth: 1, borderTopColor: c.line, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
              <Pressable onPress={() => void step(Math.max(1, current - 1))} disabled={busy || current === 1} style={{ flexDirection: "row", alignItems: "center", gap: 4, opacity: busy || current === 1 ? 0.35 : 1 }}>
                <ArrowLeft size={15} color={c.body} />
                <T v="small" color={c.body}>Previous</T>
              </Pressable>
              {current < 5 ? (
                <Pressable onPress={() => void step(current + 1)} disabled={busy} style={{ flexDirection: "row", alignItems: "center", gap: 4, opacity: busy ? 0.5 : 1 }}>
                  <T v="small" weight="medium" color={c.value}>Next chapter</T>
                  <ArrowRight size={15} color={c.value} />
                </Pressable>
              ) : (
                <Pressable onPress={() => router.push("/session" as never)}>
                  <T v="small" weight="medium" color={c.value}>Your session receipt</T>
                </Pressable>
              )}
            </View>
          </Card>
        </View>
      )}
    </Screen>
  );
}
