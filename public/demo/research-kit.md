# Compound: prototype observation kit

These are blank research materials. No interviews, participants, or evaluation results have been fabricated.

## Observe five people

Invite five students who are willing to try the prototype. Explain what you are recording and ask permission. Use participant codes, not names, emails, or sensitive personal information. Let them stop whenever they choose.

Give each person these tasks without explaining every control:

1. Choose an intention and a three-minute session.
2. Find a post they would enjoy or find useful; save it and find it again.
3. Start a draft, reload the page, and recover it.
4. Inspect the withheld-payoff example. Add supplied factual steps with Creator Coach and recheck the result.
5. Leave before consuming the full selection and open the private receipt.

Record where the person needed help, what they expected, and their actual words if they consent to quoting. The CSV observation sheet has no participant rows filled in.

Ask afterward:

- What did you come here to do? Did the session help?
- What made this feel like a social platform?
- What did the flag mean, and what could the creator do next?
- Did you feel any pressure to keep viewing posts?
- How would you explain the difference from your usual social app?

Turn observations into a small table: observation -> user need -> design change -> what happened after the change. Five convenient participants can guide iteration; they do not establish population-wide effects or prove prevention of addiction.

## Assess fresh content manually

Collect 20-30 English examples that were not used to adjust the rubric. Include manipulative teasers, completed explanations, entertainment, criticism quoting bait, and genuinely incomplete context. Use material you can appropriately inspect and retain. Keep personal information out of the dataset.

Before looking at model predictions, assign each example a humanLabel: allow, flag, or review. Define the expected tactic and payoff. A second human can help identify ambiguous labels. Do not reuse ml/quality-cases.json as independent evidence: those examples informed development.

Fill evaluation-template.json, then run from the project directory:

    npm run lens:study -- --input=.local/my-content-study.json

The runner sends content to the configured model, never the human labels. It spaces requests to reduce provider quota pressure, saves actual jobs, and writes .local/user-content-evaluation.json. The report includes the three-way routing table, failures, false flags on allowed examples, and flags that were missed or sent to review. Report agreement on this collection, not universal accuracy. Review is a separate outcome, not an invisible success.

## A three-minute presentation

Before judging, start PostgreSQL, Next.js, and optionally the local video worker. Verify that /lens shows the configured provider. Run:

    npm run demo:prepare

This computes or reuses actual results for the exact three presentation scripts. A reused result is labelled as an earlier real analysis. It is not a simulated model verdict.

Open /demo in an authenticated presentation account. Its examples stay private and do not become public feed posts. Starting a new walkthrough preserves earlier workspaces.

- Choose an intention and three minutes. This changes that account's actual session, reusing its daily pool.
- Inspect the humorous example to show that fun can deliver value.
- Inspect the withheld steps and show the quoted source evidence.
- Open Creator Coach, use the explicitly supplied demonstration facts, and apply the factual draft for a separate real check.
- End the session early and show the private receipt. The walkthrough does not invent reads, rewards, or completion statistics.

If the provider is unavailable, prepared matching results may still be reused and are labelled. An unmatched new input can fail or need review. Keep a screen recording of a genuine earlier walkthrough as a labelled recording if the local services themselves fail. Do not present fabricated responses as live results.
