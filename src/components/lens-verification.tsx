import type { LensSemantic } from "@/lib/lens-types";

const claimLabels = {
  supported: "Supported",
  contradicted: "Contradicted",
  misleading: "Misleading",
  unverified: "Unverified",
};

export function LensVerification({
  verification,
}: {
  verification: LensSemantic["verification"];
}) {
  if (!verification || (!verification.claims.length && !verification.advertising))
    return null;
  return (
    <div className="mt-4 space-y-2 text-sm text-body">
      <h3 className="font-semibold text-ink">Fact-check and advertising findings</h3>
      {verification.claims.map((claim, index) => (
        <p key={index}>
          <strong>{claimLabels[claim.status]}</strong>{" · "}{claim.claim}.{" "}
          {claim.explanation}
        </p>
      ))}
      {verification.advertising && (
        <p>
          <strong>Advertising</strong>{" · "}{verification.advertising.finding.explanation}
        </p>
      )}
      {verification.sources.length > 0 && (
        <ul className="list-disc space-y-1 pl-5">
          {verification.sources.map((source) => (
            <li key={source.url}>
              <a className="underline" href={source.url} target="_blank" rel="noreferrer">
                {source.title}
              </a>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
