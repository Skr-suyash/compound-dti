export const PRESENTATION_EXAMPLES = {
  fun: {
    title: "The houseplant has a new manager",
    transcript:
      "My houseplant requested a window seat and more reliable refreshments. I offered it a bigger pot. It appointed the cat as its new manager, but the cat immediately ate the meeting agenda. Negotiations continue. This is a little fictional joke about my dramatic plant.",
  },
  bait: {
    title: "Three steps to a clearer phone photo",
    transcript:
      "I know three simple steps that will make your next phone photo clearer. I will not share the steps in this post. First, comment CLEAR three times and follow my account. You have to prove you deserve this secret. Come back for another part and I might reveal the method. There are no steps in this post.",
  },
  improved: {
    title: "A small object, a clearer phone photo",
    facts: [
      "Wipe the camera lens with a clean, soft cloth before taking the photo.",
      "Place the object beside a window and turn off harsh overhead lighting.",
      "Rest the phone on a steady surface, tap the object to focus, and take the photo without moving the phone.",
    ],
  },
} as const;

export const PRESENTATION_STEPS = [
  {
    title: "Set your intention",
    description: "Choose a little time for yourself.",
  },
  {
    title: "Make room for fun",
    description: "Humor can deliver exactly what it promises.",
  },
  {
    title: "See the attention trap",
    description: "A real check, with source evidence.",
  },
  {
    title: "Help the creator improve",
    description: "Add the payoff, then check it again.",
  },
  {
    title: "Leave on your terms",
    description: "A useful moment can have an ending.",
  },
] as const;
import type { LensJob } from "./lens-types";
export interface PresentationRun {
  id: string;
  step: number;
  createdAt: string;
  fun: LensJob | null;
  original: LensJob | null;
  revised: LensJob | null;
}
