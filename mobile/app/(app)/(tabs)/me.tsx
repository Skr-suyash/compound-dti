// You: your own profile.
import { useStore } from "@/lib/store";
import { Screen } from "@m/ui/layout";
import { ProfileView } from "@m/ui/profile";

export default function MeScreen() {
  const handle = useStore((s) => s.user?.handle);
  if (!handle) return null;
  return (
    <Screen padded={false} contentStyle={{ paddingTop: 0 }}>
      <ProfileView handle={handle} />
    </Screen>
  );
}
