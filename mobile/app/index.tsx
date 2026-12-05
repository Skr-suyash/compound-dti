// Entry: signed-in readers go to their space; everyone else sees the welcome page.
import { Redirect } from "expo-router";
import { useStore } from "@/lib/store";
import { Loading } from "@m/ui/core";
import { Landing } from "@m/ui/landing";

export default function Welcome() {
  const ready = useStore((s) => s.ready);
  const user = useStore((s) => s.user);
  const authenticated = useStore((s) => s.authenticated);
  if (!ready) return <Loading />;
  if (user) return <Redirect href="/feed" />;
  if (authenticated) return <Redirect href="/onboarding" />;
  return <Landing />;
}
