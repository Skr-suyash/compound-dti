import { createHash } from "node:crypto";
import { database, transaction, lock } from "../db";
import { embedTexts, embeddingModel } from "./ollama";

/** Original, illustrative starter labels; these are not collected community votes. */
const useful = [
  "A session cookie is an unpredictable ticket. The browser sends it back and the server checks the account's permissions. Open developer tools to see a concrete example.",
  "Here is a silly story about a cat who holds meetings on my keyboard and pays me in cardboard boxes. The point is a short joke, not advice.",
  "A guitar player performs a short melody, explains the finger positions, and plays it slowly once more so a beginner can follow.",
  "This quick recipe uses chickpeas, lemon, and olive oil. Drain the chickpeas, blend the ingredients, then adjust salt and texture to taste.",
  "My game character walks into the same invisible wall three times. The final punchline is that I was holding the controller backwards.",
  "The title promises a paper airplane tutorial. The clip shows folding the page in half, aligning the wings, and testing a finished plane.",
  "The speaker criticizes a council decision, names the proposed change, explains the objection, and asks viewers to read the public proposal.",
  "A fast animated lesson shows that multiplying by ten shifts place value. Two worked examples demonstrate the rule before the clip ends.",
  "I felt unmotivated, so I set a five minute timer and wrote one paragraph. Here is the checklist I used; try it if it suits you.",
  "The speaker tells an obviously fictional story about a dragon applying for a desk job. It builds to a joke about fire safety training.",
  "A short video explains contrast ratios and shows a readable label beside an unreadable one. The viewer gets a practical design example.",
  "The title asks why the sky changes color. The explanation describes scattering, compares shorter and longer wavelengths, and shows an everyday analogy.",
  "A poem repeats a line for rhythm and gradually changes its meaning. The repetition serves an artistic purpose and the performance has a clear ending.",
  "The video presents three chess moves and explains why the final move wins a piece. An optional subscribe request comes after the complete explanation.",
  "A budget example divides a sample salary between expenses and saving. It states its assumptions and does not promise guaranteed investment returns.",
  "A creator shows a failed pottery bowl, explains what went wrong, then demonstrates a better technique in the next attempt.",
  "Friends reenact the awkward moment when everyone waves at somebody else. The scene is meant to be a harmless comic sketch.",
  "An energetic running coach demonstrates a warm-up and says the exercise can be adapted or skipped. There is no claim that everyone must do it.",
  "The headline promises one useful keyboard shortcut. The creator demonstrates the shortcut on screen and gives the exact keys to press.",
  "A nature clip shows birds feeding. The narration identifies the behavior and openly says that not every bird species behaves the same way.",
];
const manipulative = [
  "Only one percent know this life-changing secret. Wait to the end. Before I reveal it comment YES and follow for part two. The actual method will be in another video.",
  "You have ten seconds to share this or you will have bad luck. Every person who ignores this message regrets it. Forward it to everyone now.",
  "The title promises the complete method but the speaker repeats that a secret exists, demands likes, and ends without explaining a single step.",
  "They are hiding the truth from you. Everyone outside our group is stupid and dangerous. Reply with an insult so they know we are winning.",
  "This opportunity disappears in five minutes. Do not think or research it. Send a message immediately, because questioning the offer proves you are a loser.",
  "Watch this again and again until the hidden message appears. The same sentence repeats with no reveal, explanation, joke, or changing context.",
  "The thumbnail promises a free tutorial. The entire transcript says the tutorial is too powerful to reveal and asks viewers to follow several other accounts.",
  "A voice promises a guaranteed effortless transformation overnight. It provides no method and says only comments and shares will unlock the answer.",
  "Our opponents are all worthless. Get angry and flood their pages with replies. The clip offers no argument beyond encouraging a hostile pile-on.",
  "Do not scroll away. The next second will change your life. Keep watching. The creator repeats the same promise until the clip ends without a payoff.",
  "You must like this post to prove you care about your family. Anyone who does not share it immediately is a terrible person.",
  "The promised solution is replaced by a demand for a thousand comments. Each update moves the reveal to another future part.",
  "Doctors hate this unnamed trick and will never let you find it. No details or evidence are given; the speaker only asks for follows to reveal it later.",
  "There are supposedly two places left, then the count resets. The video pressures the viewer to act immediately and refuses to state what is actually offered.",
  "The title says three study tips. The transcript says you are special, repeats the title, and ends by asking for likes without giving any tips.",
  "The clip says viewers must comment a word or the creator will delete an alleged secret. It never delivers the promised explanation.",
  "Someone repeats an identical motivational slogan for a full minute while promising a practical plan in the title. There is no plan, story, or artistic progression.",
  "The speaker invents an urgent threat and says viewers can avoid it only by forwarding the video to ten people before midnight.",
  "A fake countdown says there is no time to verify the claims. The speaker insists that asking for proof means being an enemy.",
  "The creator advertises a punchline, interrupts every sentence to demand engagement, and sends viewers to another part without ever telling the joke.",
];

const digest = (text: string) =>
  createHash("sha256").update(text).digest("hex");
const sigmoid = (n: number) =>
  1 / (1 + Math.exp(-Math.max(-30, Math.min(30, n))));
export async function vectorFor(text: string, timeoutMs = 120000) {
  const key = digest(text);
  const found = (
    await database().query<{ vector: number[] }>(
      "SELECT vector FROM lens_embeddings WHERE content_hash=$1 AND model=$2",
      [key, embeddingModel()],
    )
  ).rows[0];
  if (found) return found.vector;
  const [vector] = await embedTexts([text], timeoutMs);
  await database().query(
    "INSERT INTO lens_embeddings(content_hash,model,vector) VALUES($1,$2,$3) ON CONFLICT DO NOTHING",
    [key, embeddingModel(), JSON.stringify(vector)],
  );
  return vector;
}

export async function classifierInfo() {
  return (
    (
      await database().query<{
        version: number;
        embedding_model: string;
        curated_count: number;
        reviewed_count: number;
      }>(
        "SELECT version,embedding_model,curated_count,reviewed_count FROM lens_models WHERE active",
      )
    ).rows[0] ?? null
  );
}

export async function predictClassifier(text: string, timeoutMs = 120000) {
  const model = (
    await database().query<{
      version: number;
      weights: number[];
      bias: number;
      embedding_model: string;
      curated_count: number;
      reviewed_count: number;
    }>("SELECT * FROM lens_models WHERE active")
  ).rows[0];
  if (!model || model.embedding_model !== embeddingModel()) return null;
  const vector = await vectorFor(text, timeoutMs);
  if (vector.length !== model.weights.length) return null;
  return {
    probability: sigmoid(
      model.weights.reduce((sum, w, i) => sum + w * vector[i], model.bias),
    ),
    version: model.version,
    curatedCount: model.curated_count,
    reviewedCount: model.reviewed_count,
  };
}

export async function trainClassifier(runId: string) {
  const progress = async (stage: string) =>
    database().query(
      "UPDATE lens_training_runs SET status='running',stage=$2,updated_at=now() WHERE id=$1",
      [runId, stage],
    );
  try {
    await progress("Collecting original starter labels and reviewed feedback");
    const reviewed = (
      await database().query<{
        title: string;
        transcript: { text: string }[];
        label: number;
      }>(`SELECT DISTINCT ON(f.content_hash) j.title,j.transcript,f.label FROM lens_feedback f JOIN lens_jobs j ON j.id=f.job_id
      WHERE f.reviewed AND f.label IS NOT NULL ORDER BY f.content_hash,f.updated_at DESC LIMIT 500`)
    ).rows;
    const samples = [
      ...useful.map((text) => ({ text, label: 0 })),
      ...manipulative.map((text) => ({ text, label: 1 })),
      ...reviewed.map((r) => ({
        text: `${r.title}\n${r.transcript.map((s) => s.text).join(" ")}`.slice(
          0,
          6000,
        ),
        label: r.label,
      })),
    ];
    const vectors: number[][] = [];
    for (let start = 0; start < samples.length; start += 8) {
      await progress(
        `Embedding labelled examples ${start + 1}–${Math.min(start + 8, samples.length)} of ${samples.length}`,
      );
      const batch = samples.slice(start, start + 8);
      const embedded = await embedTexts(batch.map((s) => s.text));
      vectors.push(...embedded);
      for (let i = 0; i < batch.length; i++)
        await database().query(
          "INSERT INTO lens_embeddings(content_hash,model,vector) VALUES($1,$2,$3) ON CONFLICT DO NOTHING",
          [
            digest(batch[i].text),
            embeddingModel(),
            JSON.stringify(embedded[i]),
          ],
        );
    }
    await progress(
      "Fitting the classifier head; base embedding model stays frozen",
    );
    const width = vectors[0].length;
    const weights = new Array<number>(width).fill(0);
    let bias = 0;
    for (let epoch = 0; epoch < 450; epoch++) {
      const gradient = new Array<number>(width).fill(0);
      let intercept = 0;
      for (let row = 0; row < vectors.length; row++) {
        const value =
          sigmoid(
            weights.reduce((total, w, i) => total + w * vectors[row][i], bias),
          ) - samples[row].label;
        intercept += value;
        for (let i = 0; i < width; i++) gradient[i] += value * vectors[row][i];
      }
      const step = 2 / Math.sqrt(1 + epoch / 80);
      for (let i = 0; i < width; i++)
        weights[i] -=
          step * (gradient[i] / samples.length + 0.008 * weights[i]);
      bias -= (step * intercept) / samples.length;
    }
    const model = await transaction(async (db) => {
      await lock(db, "lens-model");
      await db.query("UPDATE lens_models SET active=false WHERE active");
      return (
        await db.query<{ version: number }>(
          "INSERT INTO lens_models(embedding_model,weights,bias,curated_count,reviewed_count,dataset_hash,active) VALUES($1,$2,$3,$4,$5,$6,true) RETURNING version",
          [
            embeddingModel(),
            JSON.stringify(weights),
            bias,
            useful.length + manipulative.length,
            reviewed.length,
            digest(JSON.stringify(samples)),
          ],
        )
      ).rows[0];
    });
    const result = {
      version: model.version,
      curatedCount: useful.length + manipulative.length,
      reviewedCount: reviewed.length,
      dimensions: width,
      disclaimer:
        "Starter examples are original illustrative scripts. No real-world accuracy or calibration claim is made.",
    };
    await database().query(
      "UPDATE lens_training_runs SET status='complete',stage='Model saved',result=$2,updated_at=now() WHERE id=$1",
      [runId, JSON.stringify(result)],
    );
    return result;
  } catch (error) {
    await database().query(
      "UPDATE lens_training_runs SET status='failed',error=$2,updated_at=now() WHERE id=$1",
      [runId, error instanceof Error ? error.message : "Training failed"],
    );
    return null;
  }
}
