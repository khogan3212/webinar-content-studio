/* The brand kit. Everything the prompts, the renderer and the exports know about the brand is in this file,
   so pointing the studio at another company means editing this one. Northwind and all its facts are invented. */
const BRAND = {
  name: "Northwind",
  site: "https://northwind.example",
  colors: {
    pine: "#1E4B3C",
    forest: "#12332A",
    leaf: "#2E8B6A",
    fern: "#6FB98F",
    apricot: "#FFA552",
    plum: "#6B3E5E",
    lilac: "#E7C8DD",
    chalk: "#F3F6F1",
    stone: "#2B3A35",
    ink: "#22302B",
    grey: "#66756E",
    mist: "#DDE6E0",
    paper: "#F7F9F6",
    white: "#FFFFFF",
  },
  // System fonts only: nothing to license, embed or download.
  fonts: {
    head: '"Trebuchet MS", "Segoe UI", sans-serif',
    body: "Arial, Helvetica, sans-serif",
  },
  voice: `Northwind sounds like a colleague who has loaded the van before: calm, practical and specific. Use everyday words and short sentences. Say what to do, then why. Dry humour is fine; pressure and hype are not.`,
  positioning: `Northwind is delivery planning software for independent shops with one to ten vans. The idea: a delivery day is decided days before the van leaves. Shops that plan the week on one screen make fewer trips and fewer apologies.
Three things Northwind does: puts every order on one weekly plan, builds each day's route from that plan, and tells customers their delivery window.
It is not a courier, a marketplace or a tracking gadget.`,
  personas: {
    "Shop owner":
      "Runs an independent shop with a van or two. Plans deliveries at the end of a long day and wants evenings back.",
    "Operations lead": "Runs three to ten vans across a few shops. Wants fewer changes on the day and a plan everyone can see.",
    "Trade partner": "Advises or supplies small shops. Wants advice that works without a big project.",
  },
  proof: `- Tidewater Cycles went from 14 missed deliveries a week to 5 after eight weeks of planning on Mondays (Rafi Osei, owner).
- Lark and Fern Homeware plans its week in 25 minutes; it used to take three hours.
- Shops on Northwind plan 31 stops in an average week (Northwind customer survey, 212 shops).`,
  rules: `- Use only the approved proof points and facts from the brief or source. Mark anything else [VERIFY: what to check].
- No promises about money or time saved beyond the proof points.
- Sentence case everywhere. No exclamation marks and no em dashes.
- Say "delivery plan", not "solution" or "platform".
- One call to action per piece.`,
  platforms: {
    display:
      "Seen for a second beside something else. One thought, a plain benefit and a button. The same words go on every size.",
    linkedin: "Shop owners and operations people. Open with something they would say themselves. No tagging, no engagement bait.",
    graphics: "Readable on a phone at arm's length. One number, quote or structure per picture, with its source.",
    video: "Works on mute. Words on screen are the script. The point lands in the first three seconds.",
    tv: "Watched from a sofa: big shapes, few words, the name early and again at the end.",
    youtube: "Titles say what the viewer will be able to do. Descriptions open with the answer.",
    blog: "Useful before it is clever. Subheads that make sense on their own. Examples from real shop days.",
    leadmagnet: "Practical enough to print. Checklists, examples and a plan the reader can start on Monday.",
    enablement: "For a rep on a call. Short lines that can be said aloud.",
    web: "The headline says what it does and for whom. Buttons say what happens next.",
    email: "One message. The subject line matches the first sentence.",
  },
  visual: `Pine and chalk grounds with fern for drawing and apricot for the one thing to notice. Flat shapes, rounded corners, fine route lines and stops as the recurring motif. Headlines in Trebuchet bold, body in Arial. Plenty of empty space. No glassy gradients and no stock icons.`,
};

// The mark is a compass needle on a route, drawn for this project. The wordmark is outlined shapes, not type.
const MARK = {
  ring: "M40 4A36 36 0 1 1 40 76A36 36 0 1 1 40 4ZM40 12A28 28 0 1 0 40 68A28 28 0 1 0 40 12Z",
  needle: "M56 24L46 46L24 56L34 34Z",
};
const WORD =
  "M100 65V15H111.2L133.6 47V15H144.8V65H133.6L111.2 33V65ZM183.6 15A25.8 25 0 1 1 183.6 65A25.8 25 0 1 1 183.6 15ZM183.6 25A14.6 15 0 1 0 183.6 55A14.6 15 0 1 0 183.6 25ZM222.3 15H247A17.4 15.5 0 0 1 252.6 45L264.9 65H252L240.8 46H233.5V65H222.3ZM233.5 24V37.5H245.8A7.3 6.8 0 0 0 245.8 24ZM277.9 15H320.4V25H304.8V65H293.6V25H277.9ZM333.4 15H344.6V35H365.9V15H377.1V65H365.9V45H344.6V65H333.4ZM390.1 15H401.9L410.3 48L417 15H428.2L434.9 48L443.3 15H455.1L441.6 65H429.3L422.6 35L415.9 65H403.6ZM468.1 15H479.3V65H468.1ZM492.3 65V15H503.5L525.9 47V15H537.1V65H525.9L503.5 33V65ZM550.1 15H570.2A28 25 0 0 1 570.2 65H550.1ZM561.3 25V55H570.2A16.8 15 0 0 0 570.2 25Z";

// Two versions of one logo: "color" for light grounds and "white" for dark ones. kit.js draws them from these paths.
const LOGO_ENV = Object.fromEntries(
  Object.entries({ white: [BRAND.colors.white, BRAND.colors.apricot], color: [BRAND.colors.pine, BRAND.colors.leaf] }).map(
    ([kind, [main, accent]]) => [
      kind,
      {
        vb: [0, 0, 599, 80],
        paths: [
          { d: MARK.ring, fill: main, rule: "evenodd" },
          { d: MARK.needle, fill: accent, rule: "nonzero" },
          { d: WORD, fill: main, rule: "evenodd" },
        ],
      },
    ],
  ),
);

const logoSvg = (kind) => {
  const L = LOGO_ENV[kind === "white" ? "white" : "color"];
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${L.vb.join(" ")}" width="${L.vb[2] * 2}" height="${L.vb[3] * 2}">${
    L.paths.map((p) => `<path d="${p.d}" fill="${p.fill}" fill-rule="${p.rule}"/>`).join("")
  }</svg>`;
};
