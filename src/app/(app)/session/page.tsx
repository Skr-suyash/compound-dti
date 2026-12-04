"use client";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ReceiptCard } from "@/components/intentional-session";
import { useStore } from "@/lib/store";
import { Button } from "@/components/ui";
export default function SessionPage() {
  const router = useRouter();
  const session = useStore((s) => s.session),
    receipts = useStore((s) => s.receipts);
  const receipt = session?.receipt ?? receipts[0];
  return (
    <div className="mx-auto max-w-[780px] px-5 py-10 md:px-10">
      <p className="mb-5 text-[12px] text-muted">
        Your private session receipt
      </p>
      {receipt ? (
        <ReceiptCard receipt={receipt} />
      ) : (
        <div className="rounded-3xl border border-line bg-card p-8">
          <h1 className="font-display text-2xl font-semibold text-ink">
            Your session, your ending.
          </h1>
          <p className="mt-3 text-[14px] text-body">
            Use Done for now to finish, with an optional private reflection.
          </p>
          <Link
            href="/feed"
            className="mt-5 inline-block text-[13px] text-value"
          >
            Return to your selection
          </Link>
        </div>
      )}
      {session?.status === "ended" && (
        <details className="mt-6 rounded-2xl border border-line p-4">
          <summary className="cursor-pointer text-[12px] text-muted">
            Need to return to something unfinished?
          </summary>
          <p className="my-3 text-[12px] text-body">
            Resume the same daily pool. This does not create a fresh feed.
          </p>
          <Button
            size="sm"
            variant="outline"
            onClick={async () => {
              await useStore.getState().sessionAction("resume");
              if (!useStore.getState().syncError) router.push("/feed");
            }}
          >
            Resume my selection
          </Button>
        </details>
      )}
    </div>
  );
}
