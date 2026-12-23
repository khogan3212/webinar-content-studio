/* The invented webinar everything in sample mode is made from. Northwind, Tidewater Cycles, Lark and Fern Homeware,
   both speakers and every number here are made up. samples/webinar.vtt is the matching transcript. */
const SAMPLE_WEBINAR = {
  id: "sample-monday",
  title: "Plan Monday, deliver all week",
  speakers: "Ines Calder (Head of Customer Education, Northwind), Rafi Osei (Owner, Tidewater Cycles)",
  audience: "Owners of independent shops that run one or two vans",
  persona: "Shop owner",
  thesis: "A delivery day is decided days before the van leaves, so plan the week in one sitting.",
  summary:
    "Ines and Rafi walk through a five-step Monday routine: list every order, group stops by area, build each route, confirm each window and leave one gap. Rafi shares what changed at Tidewater Cycles after eight weeks.",
  cta: "Watch the recording",
  ctaUrl: "https://northwind.example/webinars/plan-monday",
  url: "https://northwind.example/webinars/plan-monday",
  syncedAt: 1,
  themes: [
    {
      id: "monday",
      title: "One sitting on Monday",
      type: "How-to",
      hook: "The van isn't late. The plan was.",
      quote: { text: "A delivery day is decided days before the van leaves.", speaker: "Ines Calder", timestamp: "2:10" },
      dataPoint: "Shops on Northwind plan 31 stops in an average week (Northwind customer survey, 212 shops).",
      caseStudy: "",
      visualHook: "Five day columns filling up from one list",
    },
    {
      id: "window",
      title: "Promise a window you can keep",
      type: "Point of view",
      hook: "A clear two hours beats a vague whole day.",
      quote: { text: "The day we started giving a window, the phone went quiet.", speaker: "Rafi Osei", timestamp: "14:26" },
      dataPoint: "",
      caseStudy: "",
      visualHook: "A clock face with two hours filled in",
    },
    {
      id: "result",
      title: "From 14 missed deliveries to 5",
      type: "Customer result",
      hook: "Eight weeks of Mondays.",
      quote: { text: "Eight weeks later we were down to five.", speaker: "Rafi Osei", timestamp: "4:14" },
      dataPoint: "",
      caseStudy: "Tidewater Cycles went from 14 missed deliveries a week to 5 after eight weeks of planning on Mondays.",
      visualHook: "Fourteen parcels above five parcels",
    },
  ],
  moments: [
    {
      title: "What changed at Tidewater",
      hook: "Fourteen missed deliveries. Then five.",
      speaker: "Rafi Osei",
      start: "4:02",
      end: "4:18",
    },
    {
      title: "Why two hours beats all day",
      hook: "A clear two hours beats a vague whole day.",
      speaker: "Ines Calder",
      start: "14:20",
      end: "14:32",
    },
  ],
};

// The captions of the sample recording: the first moment above, with its clock reset to zero.
const SAMPLE_CAPTIONS = [
  [0.4, 3.4, "Rafi Osei", "We used to plan each morning, standing next to the van."],
  [3.6, 6.2, "Rafi Osei", "Fourteen missed deliveries a week, on average."],
  [6.4, 7.8, "Ines Calder", "And what did you change?"],
  [8, 9.6, "Rafi Osei", "One sitting on Monday."],
  [9.7, 12.7, "Rafi Osei", "List every order, group the stops, confirm each window."],
  [12.9, 15.6, "Rafi Osei", "Eight weeks later we were down to five."],
];

const SAMPLE_VIDEO = { name: "sample-recording.webm", secs: 16, w: 1280, h: 720 };

const SAMPLE_VTT =
  "WEBVTT\n\n" +
  SAMPLE_CAPTIONS.map(([a, b, who, text]) => {
    const s = (t) => `00:00:${t.toFixed(3).padStart(6, "0")}`;
    return `${s(a)} --> ${s(b)}\n<v ${who}>${text}`;
  }).join("\n\n") +
  "\n";

const SAMPLE_BEATS = [
  { at: 9.7, text: "List every order" },
  { at: 10.8, text: "Group the stops" },
  { at: 11.8, text: "Confirm each window" },
];

// What the template previews on the Components page play.
const CLIP_SAMPLE = {
  dur: SAMPLE_VIDEO.secs,
  hook: "Fourteen missed deliveries. Then five.",
  title: "What changed at Tidewater",
  speaker: "Rafi Osei",
  campaign: SAMPLE_WEBINAR.title,
  cta: "Watch the recording",
  beats: SAMPLE_BEATS,
  cues: SAMPLE_CAPTIONS.map(([a, b, , text]) => ({ a, b, text })),
};
