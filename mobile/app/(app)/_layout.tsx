// Signed-in area: gate on a completed profile, then make sure today's feed exists.
import { Redirect, Stack } from "expo-router";
import { useEffect } from "react";
import { useStore } from "@/lib/store";
import { useTheme } from "@m/theme";
import { Loading } from "@m/ui/core";
import { useSessionTimer } from "@m/ui/session";

export default function AppLayout() {
  const { c } = useTheme();
  const ready = useStore((s) => s.ready);
  const user = useStore((s) => s.user);
  const authenticated = useStore((s) => s.authenticated);
  const ensureFeed = useStore((s) => s.ensureFeed);
  useSessionTimer();
  useEffect(() => {
    if (user) void ensureFeed();
  }, [user?.handle, ensureFeed]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!ready) return <Loading />;
  if (!user) return <Redirect href={authenticated ? "/onboarding" : "/login"} />;
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.paper }, animation: "slide_from_right" }}>
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="sparks/[id]" options={{ animation: "fade", presentation: "fullScreenModal" }} />
    </Stack>
  );
}
