/* The design standard: the numbers the renderer measures and the words the design prompts carry.
   Change a number here and both the check and the prompt follow. */
const DS = {
  margin: 0.08, // clear space on every side, as a share of the frame's shorter side
  bannerMargin: 0.1, // the same for banners under 120px tall or very narrow ones
  hold: 1.2, // seconds an animated ad stays still at the end
  adHeadlineBy: 2.5, // seconds until an ad's headline is fully readable
  logo: { size: 0.06, min: 0.045, max: 0.075 }, // logo height as a share of the shorter side
};

const pct = (n) => `${Math.round(n * 1000) / 10}%`;

const DESIGN_STANDARD = `# LAYOUT STANDARD (measured after every render)
- Keep ${pct(DS.margin)} of the shorter side clear on every edge (${pct(DS.bannerMargin)} on thin banners).
- Everything that starts on the left starts on the same line.
- One headline size and one supporting size. The headline is the largest text by at least half again.
- Leave at least half a line of space between blocks of different sizes.
- The logo is about ${pct(DS.logo.size)} of the shorter side, bottom right. When there is a button, their bottoms line up.
- An animated ad has its headline readable by ${DS.adHeadlineBy}s and holds still for its last ${DS.hold}s.`;

const BANNER_RULES = `One idea in two or three text blocks: headline, supporting line, button. At 100px tall or less, drop the supporting line and the drawing before shrinking the type. Every size says the same words.`;

const STD_FULL = new Set(["html5", "static", "social", "quote", "lp", "email", "image"]);

const STD_FEED = new Set(["social", "carousel", "quote", "infographic", "thought"]);

const CRAFT = `# QUALITY BAR
- The point is clear in one glance, before anything is read.
- One focal point. Decoration never competes with it and never sits behind text.
- Strong contrast between text and ground.
- Shapes meet cleanly: no stray gaps, no cropped labels, nothing touching the edge by accident.
- The apricot accent appears once.
- Only the approved words are drawn.`;

const FIG_LOOK = `# FIGURE RULES
A figure sits inside a page of text on a white ground. Draw only the chart or diagram: no headline, slogan, logo, button, card or border. Label parts directly instead of using a legend. Draw amounts to scale and only use numbers from the copy. At most two colours besides grey.`;

const SLIDE_LOOK = `# SLIDE PICTURE RULES
Each picture is one part of a slide whose words are real text beside it. Draw a few large shapes that show the slide's point from the back of a room. No headline, logo, button or frame. Fill the picture to the edges it shares with the slide. Labels are short, large and few.`;

const PHOTO_LOOK = `Crop the picture with intent and let it fill a third to a half of the frame. Keep words, tints and shapes off faces and off the subject.`;

const COPY_RULES = `# HOW TO WRITE IT
- Start from what the reader is dealing with, then the idea, then the next step.
- Specific beats general: name the day, the job, the number.
- Use only facts from the brand kit, the brief and the source. Anything else is [VERIFY: what to check].
- Quotes are word for word with the person's full name, title and company.
- One finished version, never a list of options.`;

const SPEAKER_RULE = `- Name a speaker only next to their exact words, with full name, title and company. Never write what someone "said" in your own words.`;

const GROUNDS = ["chalk", "white", "pine", "forest", "fern at a light tint", "lilac"];
const ACCENTS = ["apricot", "fern", "leaf", "plum"];
const COMPS = [
  "words low, drawing high",
  "drawing cropped by the right edge",
  "one object centred with space around it",
  "a horizon across the lower third",
  "a diagonal from bottom left to top right",
  "a tight grid with one cell different",
];
