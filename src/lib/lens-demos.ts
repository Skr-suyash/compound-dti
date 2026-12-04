/** Original, illustrative scripts. Analyses are computed by the actual models. */
export const LENS_DEMOS = [
  {
    id: "bait",
    name: "The missing secret",
    category: "A promise without a payoff",
    title: "This one secret changes everything in 24 hours",
    transcript: `[00:00] Stop scrolling. Only one percent of people know the secret I am about to reveal.
[00:07] Stay until the end, because missing this could be the biggest mistake of your life.
[00:15] The people in charge do not want you to know how easy it really is.
[00:23] Before I reveal the method, like this video and comment YES so I know you are serious.
[00:32] Ordinary people will never understand. You are different because you made it this far.
[00:40] I cannot reveal everything in this video. Follow for part two, where I might finally share the secret.`,
    accent: "ember",
  },
  {
    id: "value",
    name: "Small lesson, real payoff",
    category: "Useful, even when it is short",
    title: "Why your browser remembers a website",
    transcript: `[00:00] A cookie is a small piece of data that a website asks your browser to store.
[00:07] Imagine a cafe gives you a numbered ticket. Next time, the ticket helps the cafe recognize your order.
[00:15] A session cookie can work like that ticket. The server keeps the account information and the browser sends the ticket back.
[00:25] A secure session identifier should be unpredictable. An HttpOnly cookie also stops ordinary page scripts from reading it.
[00:36] You can inspect a site's cookies in your browser's developer tools, under Application or Storage.
[00:46] The useful distinction is that the browser stores the ticket, while the server decides what the ticket is allowed to access.`,
    accent: "value",
  },
  {
    id: "humor",
    name: "Let people have fun",
    category: "Entertainment can be worthwhile",
    title: "An extremely serious review of my cat's management style",
    transcript: `[00:00] My cat has appointed herself head of operations. Her first policy is that all meetings take place on my keyboard.
[00:09] She provides feedback by slowly pushing my pen off the desk. Apparently this is an agile process.
[00:19] At lunchtime she schedules a mandatory food inspection. All food fails unless it belongs to her.
[00:29] Her performance review says that I need to demonstrate more initiative in opening doors she will not walk through.
[00:40] I asked about a promotion. She gave me a cardboard box. Honestly, it is the best benefits package I have had.`,
    accent: "ochre",
  },
] as const;
