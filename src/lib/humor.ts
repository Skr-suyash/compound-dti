import type { Media, TopicId } from "./types";

interface HumorPost {
  id: string;
  author: string;
  topic: TopicId;
  title: string;
  body: string;
  media?: Extract<Media, { kind: "spark" }>;
}

/** Original fictional sketches. These are content fixtures, not model verdicts. */
export const HUMOR_POSTS: readonly HumorPost[] = [
  {
    id: "spark-humor-group-project",
    author: "priya.s",
    topic: "life",
    title: "The group project distribution of labour",
    body: "Five people. One group project. One created the group, one renamed it Final Final, two sent a thumbs-up, and the fifth person accidentally became a full-stack developer. A fictional campus sketch.",
    media: {
      kind: "spark",
      theme: "ochre",
      scenes: [
        { kicker: "Campus comedy", text: "Five people. One group project." },
        { kicker: "Delegation", text: "One created the group. One renamed it Final Final." },
        { kicker: "Team spirit", text: "Two sent a thumbs-up.", sub: "Excellent stakeholder engagement." },
        { kicker: "The fifth person", text: "Accidentally became a full-stack developer.", sub: "A group project. Technically." },
      ],
    },
  },
  {
    id: "spark-humor-debugging",
    author: "dev.systems",
    topic: "coding",
    title: "The bug is scared of console.log",
    body: "The app only crashed during the demo. I added 47 console.log statements. The bug disappeared. I am now afraid to delete the logs. A fictional debugging comedy.",
    media: {
      kind: "spark",
      theme: "ink",
      scenes: [
        { kicker: "Developer comedy", text: "The app only crashed during the demo." },
        { kicker: "My investigation", text: "I added 47 console.log statements." },
        { kicker: "The result", text: "The bug disappeared.", sub: "No explanation. Just vibes." },
        { kicker: "Current architecture", text: "I am now afraid to delete the logs.", sub: "They are load-bearing." },
      ],
    },
  },
  {
    id: "spark-humor-upi-split",
    author: "rohan.money",
    topic: "finance",
    title: "One lime soda. Six accountants.",
    body: "We split dinner six ways. Then one friend remembered an extra lime soda. We opened a spreadsheet. The spreadsheet now has its own finance team. A fictional dinner-bill sketch, not financial advice.",
    media: {
      kind: "spark",
      theme: "value",
      scenes: [
        { kicker: "Dinner with friends", text: "Split the bill six ways. Easy." },
        { kicker: "A small complication", text: "One friend had an extra lime soda." },
        { kicker: "We stayed reasonable", text: "We opened a spreadsheet." },
        { kicker: "Forty minutes later", text: "The spreadsheet has its own finance team.", sub: "The waiter has gone home." },
      ],
    },
  },
  {
    id: "spark-humor-fridge",
    author: "sneha.reads",
    topic: "life",
    title: "The fridge has not received an update",
    body: "Opened the fridge. Nothing new. Closed it and thought about life. Opened it again. Still no new food. Excellent consistency from the fridge. A tiny fictional everyday comedy.",
    media: {
      kind: "spark",
      theme: "ember",
      scenes: [
        { kicker: "Kitchen, 11 pm", text: "Opened the fridge. Nothing new." },
        { kicker: "Strategic thinking", text: "Closed it. Thought about life." },
        { kicker: "A fresh approach", text: "Opened it again." },
        { kicker: "Quality assurance", text: "Still no new food.", sub: "Excellent consistency." },
      ],
    },
  },
  {
    id: "spark-humor-brain-tabs",
    author: "zoya.lab",
    topic: "science",
    title: "Brain, can we log off?",
    body: "Me at 2 am: time to sleep. My brain: quick question. Do pigeons know they are walking funny? Great. We are researching pigeons now. A fictional inner monologue, not a scientific explanation.",
    media: {
      kind: "spark",
      theme: "slate",
      scenes: [
        { kicker: "Me at 2 am", text: "Time to sleep." },
        { kicker: "My brain", text: "Quick question." },
        { kicker: "An urgent research proposal", text: "Do pigeons know they are walking funny?" },
        { kicker: "Me, apparently", text: "Great. We are researching pigeons now.", sub: "The pillow has lost the meeting." },
      ],
    },
  },
  {
    id: "spark-humor-design-feedback",
    author: "ananya.design",
    topic: "design",
    title: "Make it bigger, but more subtle",
    body: "Client: make the logo bigger. Me: done. Client: now make it more subtle. The logo is currently whispering in 72-point type. A fictional design-feedback sketch.",
    media: {
      kind: "spark",
      theme: "ochre",
      scenes: [
        { kicker: "Client feedback", text: "Make the logo bigger." },
        { kicker: "Me", text: "Done." },
        { kicker: "Client feedback, again", text: "Now make it more subtle." },
        { kicker: "Final artwork", text: "The logo is whispering in 72-point type.", sub: "Very quietly. Very large." },
      ],
    },
  },
  {
    id: "spark-humor-interview",
    author: "ishaan.notes",
    topic: "careers",
    title: "An example of working under pressure",
    body: "Interviewer: describe your strengths. Me: I am great under pressure. Interviewer: any example? Me: every answer I have given so far. A fictional interview sketch.",
    media: {
      kind: "spark",
      theme: "ember",
      scenes: [
        { kicker: "Interviewer", text: "Describe your strengths." },
        { kicker: "Me", text: "I am great under pressure." },
        { kicker: "Interviewer", text: "Any example?" },
        { kicker: "Me", text: "Every answer I have given so far.", sub: "Including this one." },
      ],
    },
  },
  {
    id: "spark-humor-pottery",
    author: "nisha.design",
    topic: "arts",
    title: "My bowl has architectural ambitions",
    body: "I made a perfectly round clay bowl. Then I opened my eyes. It had four corners. I am calling it an architectural collaboration. A fictional pottery sketch.",
    media: {
      kind: "spark",
      theme: "value",
      scenes: [
        { kicker: "Pottery afternoon", text: "I made a perfectly round clay bowl." },
        { kicker: "A small detail", text: "Then I opened my eyes." },
        { kicker: "The bowl", text: "It has four corners." },
        { kicker: "Artist statement", text: "An architectural collaboration.", sub: "The clay had other plans." },
      ],
    },
  },
  {
    id: "humor-note-hostel-alarm",
    author: "kabir.builds",
    topic: "life",
    title: "The hostel alarm union",
    body: "Roommate one sets an alarm for 6:00. Roommate two: 6:05. Mine: 6:10. Nobody gets up. We have not developed a morning routine. We have produced a collaborative ambient album.",
  },
  {
    id: "humor-note-chai-weather",
    author: "priya.s",
    topic: "life",
    title: "Weather forecast: chai",
    body: "Too sunny to go out. Too rainy to go out. Too cold to go out. My friends and I have reviewed all three weather conditions and concluded that the ideal outdoor activity is chai indoors.",
  },
  {
    id: "humor-note-final-final",
    author: "rahul.dev",
    topic: "coding",
    title: "final_final_really_final",
    body: "Named the file final. Then final2. Then final_final. It now lives inside a folder called please_use_this_one. Somewhere, a version-control system is quietly asking what it did to deserve this.",
  },
  {
    id: "humor-note-calculator",
    author: "aditya.k",
    topic: "science",
    title: "My calculator has stage fright",
    body: "At home, my calculator and I are a great team. In the exam hall, I type the same expression and it says Syntax Error. Apparently one of us forgot everything under pressure, and it has chosen to blame my brackets.",
  },
  {
    id: "humor-note-budget-celebration",
    author: "rohan.money",
    topic: "finance",
    title: "The savings celebration had a budget",
    body: "Saved Rs 600 by skipping takeaway this week. To celebrate my new financial discipline, I ordered a Rs 649 dinner. My spreadsheet has requested some time alone.",
  },
  {
    id: "humor-note-font-afternoon",
    author: "ananya.design",
    topic: "design",
    title: "I changed one font",
    body: "The poster needed one small font change. Forty-seven font previews later, I moved a rectangle two pixels to the left and called it a productive afternoon. The rectangle seems happier. I have decided not to ask further questions.",
  },
  {
    id: "humor-note-meeting",
    author: "tara.careers",
    topic: "careers",
    title: "A meeting about the meeting",
    body: "We booked a fifteen-minute meeting to decide whether the last meeting could have been an email. It took thirty minutes. Good discussion, though. We will finalise the email in next week's meeting.",
  },
  {
    id: "humor-note-missing-samosa",
    author: "nisha.design",
    topic: "arts",
    title: "Still life with a missing samosa",
    body: "Started sketching a cup of chai and a samosa. Halfway through, the samosa disappeared under suspicious circumstances. The artist is assisting the investigation, but has crumbs on her sleeve.",
  },
];

const humorIds = new Set([
  ...HUMOR_POSTS.map((post) => post.id),
  "social-plant-review",
]);

/** An explicit editorial collection, not an inferred quality or safety label. */
export const isHumorPost = (id: string) => humorIds.has(id);
