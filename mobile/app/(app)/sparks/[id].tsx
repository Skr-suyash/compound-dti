// Spark player: manual, scene-by-scene. Plays the session's planned Sparks in order when this one is among them.
import { router, useLocalSearchParams } from "expo-router";
import { useStore } from "@/lib/store";
import { SparkPlayer } from "@m/ui/spark";

export default function SparkScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const feed = useStore((s) => s.feed);
  const session = useStore((s) => s.session);
  const planned = session?.plan.map((p) => p.postId).filter((postId) => feed?.sparks.includes(postId)) ?? [];
  const ids = planned.includes(id) ? planned : [id];
  return <SparkPlayer ids={ids} startId={id} onClose={() => (router.canGoBack() ? router.back() : router.replace("/feed"))} />;
}
