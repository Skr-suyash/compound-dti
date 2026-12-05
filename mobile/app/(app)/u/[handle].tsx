// Someone's profile.
import { useLocalSearchParams } from "expo-router";
import { authorFor, useStore } from "@/lib/store";
import { Screen, StackHeader } from "@m/ui/layout";
import { ProfileView } from "@m/ui/profile";

export default function ProfileScreen() {
  const { handle } = useLocalSearchParams<{ handle: string }>();
  const user = useStore((s) => s.user);
  const decoded = decodeURIComponent(handle ?? "");
  return (
    <Screen padded={false} contentStyle={{ paddingTop: 0 }} header={<StackHeader title={authorFor(decoded, user).name} />}>
      <ProfileView handle={decoded} />
    </Screen>
  );
}
