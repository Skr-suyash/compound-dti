import { useEvent } from "expo";
import { File, Paths } from "expo-file-system";
import { useVideoPlayer, VideoView, type VideoSource } from "expo-video";
import { Pause, Play } from "lucide-react-native";
import { useEffect, useRef, useState } from "react";
import { Pressable, View } from "react-native";
import { localApi } from "../runtime/bridge";
import { useTheme } from "../theme";
import { T } from "./core";
import { markActivity } from "./session";

// Metro resolves bundled video assets statically.
const bundledClips: Record<string, number> = {
  "/clips/compound-interest.mp4": require("../../assets/clips/compound-interest.mp4"),
  "/clips/git-small-commits.mp4": require("../../assets/clips/git-small-commits.mp4"),
  "/clips/recall-practice.mp4": require("../../assets/clips/recall-practice.mp4"),
  "/clips/local-preview/01-jupiter.mp4": require("../../assets/clips/01-jupiter.mp4"),
  "/clips/local-preview/02-arctic.mp4": require("../../assets/clips/02-arctic.mp4"),
  "/clips/local-preview/03-orion.mp4": require("../../assets/clips/03-orion.mp4"),
  "/clips/local-preview/04-flares.mp4": require("../../assets/clips/04-flares.mp4"),
  "/clips/local-preview/05-hurricane.mp4": require("../../assets/clips/05-hurricane.mp4"),
  "/clips/local-preview/06-eclipse.mp4": require("../../assets/clips/06-eclipse.mp4"),
  "/clips/local-preview/07-cassini.mp4": require("../../assets/clips/07-cassini.mp4"),
  "/clips/local-preview/08-airglow.mp4": require("../../assets/clips/08-airglow.mp4"),
  "/clips/local-preview/09-lunar-impacts.mp4": require("../../assets/clips/09-lunar-impacts.mp4"),
  "/clips/local-preview/10-hurricane-orbit.mp4": require("../../assets/clips/10-hurricane-orbit.mp4"),
};

const uploadedClipPath = /^\/api\/v1\/media\/[0-9a-f-]{36}$/i;

export function canPlayClip(src: string) {
  return Object.hasOwn(bundledClips, src) || uploadedClipPath.test(src);
}

function Player({ source, title, onOpen }: { source: VideoSource; title: string; onOpen: () => void }) {
  const { c } = useTheme();
  const opened = useRef(false);
  const indicatorTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [showIndicator, setShowIndicator] = useState(false);
  const player = useVideoPlayer(source, (video) => {
    video.loop = false;
    video.staysActiveInBackground = false;
    video.timeUpdateEventInterval = 5;
  });
  const { isPlaying } = useEvent(player, "playingChange", { isPlaying: player.playing });
  const { status } = useEvent(player, "statusChange", { status: player.status });
  useEffect(() => {
    if (!isPlaying) return;
    markActivity();
    if (!opened.current) {
      opened.current = true;
      onOpen();
    }
    const sub = player.addListener("timeUpdate", markActivity);
    return () => sub.remove();
  }, [isPlaying, player, onOpen]);

  useEffect(() => () => {
    if (indicatorTimer.current) clearTimeout(indicatorTimer.current);
  }, []);

  return (
    <View style={{ flex: 1, backgroundColor: "#101d18" }}>
      <View pointerEvents="none" style={{ position: "absolute", top: 0, right: 0, bottom: 0, left: 0 }}>
        <VideoView
          accessibilityLabel={title}
          player={player}
          style={{ width: "100%", height: "100%" }}
          nativeControls={false}
          fullscreenOptions={{ enable: false }}
          allowsPictureInPicture={false}
          contentFit="cover"
        />
      </View>
      {status === "error" ? (
        <View pointerEvents="none" style={{ position: "absolute", left: 14, right: 14, bottom: 16 }}>
          <T v="small" color="#ffffff">This clip could not play.</T>
        </View>
      ) : (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={isPlaying ? "Pause video" : "Play video"}
          disabled={status !== "readyToPlay"}
          onPress={() => {
            markActivity();
            if (player.playing) player.pause();
            else if (player.duration > 0 && player.currentTime >= player.duration - 0.1) player.replay();
            else player.play();
            setShowIndicator(true);
            if (indicatorTimer.current) clearTimeout(indicatorTimer.current);
            indicatorTimer.current = setTimeout(() => setShowIndicator(false), 650);
          }}
          style={{ position: "absolute", top: 0, right: 0, bottom: 0, left: 0, alignItems: "center", justifyContent: "center" }}
        >
          {(!isPlaying || showIndicator) && (
            <View pointerEvents="none" style={{ width: 66, height: 66, borderRadius: 33, alignItems: "center", justifyContent: "center", backgroundColor: "#101d18bb" }}>
              {isPlaying ? <Pause size={30} color={c.paper} fill={c.paper} /> : <Play size={30} color={c.paper} fill={c.paper} />}
            </View>
          )}
        </Pressable>
      )}
    </View>
  );
}

export function ClipVideo({ src, title, onOpen }: { src: string; title: string; onOpen: () => void }) {
  const bundled = bundledClips[src];
  const [localUri, setLocalUri] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (bundled || !uploadedClipPath.test(src)) return;
    const file = new File(Paths.cache, `compound-clip-${crypto.randomUUID()}.mp4`);
    let live = true;
    let writing = false;
    const remove = () => {
      try {
        if (file.exists) file.delete();
      } catch {
        // The OS may already have cleared this temporary cache file.
      }
    };
    void (async () => {
      try {
        const response = await localApi(src);
        if (!response.ok || response.headers.get("content-type") !== "video/mp4") throw new Error("Clip unavailable");
        const data = await response.arrayBuffer();
        if (!live) return;
        writing = true;
        await file.write(data);
        if (live) setLocalUri(file.uri);
      } catch {
        if (live) setFailed(true);
      } finally {
        writing = false;
        if (!live) remove();
      }
    })();
    return () => {
      live = false;
      if (!writing) remove();
    };
  }, [src, bundled]);
  const source = bundled ?? localUri;
  if (source) return <Player source={source} title={title} onOpen={onOpen} />;
  return (
    <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: 20, backgroundColor: "#101d18" }}>
      <T v="small" color="#ffffff">{failed ? "This clip couldn’t load." : "Loading clip…"}</T>
    </View>
  );
}
