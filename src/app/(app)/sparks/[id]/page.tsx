"use client";

import { useParams, useRouter } from "next/navigation";
import { SparkPlayer } from "@/components/spark-player";
import { useStore } from "@/lib/store";

export default function SparkPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const feed = useStore((s) => s.feed);
  const session = useStore((s) => s.session);
  const planned =
    session?.plan
      .map((p) => p.postId)
      .filter((postId) => feed?.sparks.includes(postId)) ?? [];
  const ids = planned.includes(id) ? planned : [id];
  return (
    <SparkPlayer
      ids={ids}
      startId={id}
      onClose={() => {
        if (window.history.length > 1) router.back();
        else router.push("/feed");
      }}
    />
  );
}
