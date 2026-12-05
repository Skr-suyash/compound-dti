// Your private session receipt.
import { router } from "expo-router";
import { useStore } from "@/lib/store";
import { useTheme } from "@m/theme";
import { Button, Card, T } from "@m/ui/core";
import { Screen, StackHeader } from "@m/ui/layout";
import { Disclosure } from "@m/ui/review";
import { ReceiptCard } from "@m/ui/session";

export default function SessionScreen() {
  const { c } = useTheme();
  const session = useStore((s) => s.session);
  const receipts = useStore((s) => s.receipts);
  const receipt = session?.receipt ?? receipts[0];
  return (
    <Screen header={<StackHeader title="Session receipt" />}>
      <T v="eyebrow" style={{ marginBottom: 14 }}>Your private session receipt</T>
      {receipt ? (
        <ReceiptCard receipt={receipt} />
      ) : (
        <Card>
          <T v="title">Your session, your ending.</T>
          <T v="body" color={c.body} style={{ marginTop: 8 }}>Use Done for now to finish, with an optional private reflection.</T>
          <Button style={{ marginTop: 16 }} variant="outline" size="sm" title="Return to your selection" onPress={() => router.navigate("/feed")} />
        </Card>
      )}
      {session?.status === "ended" ? (
        <Card style={{ marginTop: 18 }}>
          <Disclosure label="Need to return to something unfinished?">
            <T v="small" color={c.body}>Resume the same daily pool. This does not create a fresh feed.</T>
            <Button
              style={{ marginTop: 12, alignSelf: "flex-start" }}
              size="sm"
              variant="outline"
              title="Resume my selection"
              onPress={async () => {
                await useStore.getState().sessionAction("resume");
                if (!useStore.getState().syncError) router.navigate("/feed");
              }}
            />
          </Disclosure>
        </Card>
      ) : null}
    </Screen>
  );
}
