/* Prewritten copy for sample mode, one piece per format, in exactly the shape copyPrompt asks Claude for: Markdown, then a
   json block with the words for the picture. Three angles come from the sample webinar's themes. Everything a person
   supplied (headline, line, button, link) is used as given. SampleCopy.layout reads finished copy back into the
   structured layouts that docs.js draws, so edits to the copy show up in the rebuilt document. */
const SampleCopy = (() => {
  const INES = "Ines Calder, Head of Customer Education, Northwind",
    RAFI = "Rafi Osei, Owner, Tidewater Cycles",
    PROOF = "Tidewater Cycles went from 14 missed deliveries a week to 5 after eight weeks of planning on Mondays.",
    SURVEY = "Northwind customer survey, 212 shops";

  const ANGLES = {
    monday: {
      ad: ["Plan the week on Monday", "Every order and every van on one screen."],
      head: "Plan the week before it starts",
      sub: "One sitting on Monday settles every stop, route and window.",
      eyebrow: "Monday plan",
      points: ["List every order", "Group stops by area", "Confirm each window"],
      quote: { text: "A delivery day is decided days before the van leaves.", by: INES },
      motion: [
        "A route line leaves the shop.",
        "It reaches each stop in order.",
        "The last stop turns apricot as the button lands.",
      ],
      art: "week",
      ground: "pine",
      post: `The van isn't late. The plan was.

Most delivery trouble starts days before anyone picks up the keys. Orders sit in three places, stops get grouped by who rang last, and the driver works it out at the kerb.

One sitting on Monday fixes most of it:

- List every order in one place.
- Group stops by area, not by the order they came in.
- Confirm each customer's window before you build the route.
- Leave one gap, because something always needs it.`,
      tags: "#SmallBusiness #Delivery",
      video: [
        "Three questions before the van leaves",
        "Is every order on the list?",
        "Do nearby stops share a day?",
        "Does each customer have a window?",
        "Plan the week on Monday",
      ],
      slides: [
        ["cover", "The van isn't late. The plan was.", "A five-step Monday routine"],
        ["step", "List every order", "One place, before you think about streets."],
        ["step", "Group stops by area", "Two stops on one street belong on one day."],
        ["step", "Build each day's route", "Start with the stop that can't move."],
        ["step", "Confirm each window", "A clear two hours beats a vague whole day."],
        ["step", "Leave one gap", "Something will always need it."],
        ["cta", "Try it on Monday", ""],
      ],
      pics: ["week", "list", "map", "route", "dial", "week", "shop"],
    },
    window: {
      ad: ["Tell them when you'll arrive", "Give a window you know you can keep."],
      head: "Promise a window you can keep",
      sub: "A clear two hours beats a vague whole day.",
      eyebrow: "Delivery windows",
      points: ["Pick two hours", "Check the route", "Tell the customer"],
      quote: { text: "The day we started giving a window, the phone went quiet.", by: RAFI },
      motion: ["A clock face appears.", "Two hours fill in on the dial.", "The button lands beside it."],
      art: "dial",
      ground: "chalk",
      post: `"Some time on Thursday" is not a delivery window.

It asks a customer to give you a whole day, and it asks your team to answer the phone all through it.

A clear two hours beats a vague whole day. To give one you can keep:

- Build the route first, then read the windows off it.
- Offer two hours, not one. You will need the slack.
- Tell the customer when the plan is set, and again when the van leaves.`,
      tags: "#SmallBusiness #CustomerService",
      video: [
        "All day is not a promise",
        "Build the route first",
        "Read the windows off it",
        "Tell every customer",
        "Promise a window you can keep",
      ],
      slides: [
        ["cover", "All day is not a promise", "How to give a window you can keep"],
        ["step", "Build the route first", "The windows come from the plan, not from hope."],
        ["step", "Offer two hours", "A clear two hours beats a vague whole day."],
        ["quote", "The day we started giving a window, the phone went quiet.", RAFI],
        ["cta", "Give your first window", ""],
      ],
      pics: ["dial", "map", "dial", "shop", "route"],
    },
    result: {
      ad: ["Fewer missed deliveries", "14 a week became 5 at Tidewater Cycles."],
      head: "14 missed deliveries a week, now 5",
      sub: "Tidewater Cycles, after eight weeks of planning on Mondays.",
      eyebrow: "Tidewater Cycles",
      points: ["14 a week before", "One sitting on Monday", "5 a week after"],
      quote: { text: "Eight weeks later we were down to five.", by: RAFI },
      motion: ["Fourteen parcels stack up.", "Nine of them fade away.", "Five are left, in apricot, as the button lands."],
      art: "parcels",
      ground: "pine",
      post: `Tidewater Cycles used to miss 14 deliveries a week. After eight weeks of planning on Mondays, it misses 5.

Nothing about the vans changed. The planning did:

- Every order goes on one list before anyone thinks about streets.
- Stops are grouped by area, so two on one street share a day.
- Each customer gets a window before the route is final.

It takes one sitting, and the rest of the week runs on it.`,
      tags: "#SmallBusiness #Delivery",
      video: [
        "14 missed deliveries a week",
        "Then one change",
        "One sitting every Monday",
        "Eight weeks later, 5 a week",
        "Plan the week on Monday",
      ],
      slides: [
        ["cover", "What one sitting on Monday changed", "Tidewater Cycles, eight weeks on"],
        ["stat", "14", "Missed deliveries a week at Tidewater Cycles, before."],
        ["step", "One list, one sitting", "Every order, before anyone thinks about streets."],
        ["stat", "5", "Missed deliveries a week at Tidewater Cycles, after eight weeks."],
        ["cta", "Plan your own Monday", ""],
      ],
      pics: ["week", "parcels", "list", "parcels", "route"],
    },
  };

  const pick = (r) => {
    const t = `${r.brief} ${r.head}`;
    return ANGLES[
      /\b(14|fourteen|missed|result|stat|case study|customer story|tidewater)\b/i.test(t)
        ? "result"
        : /\b(windows?|promise|arrive|arrival|two hours|phone)\b/i.test(t)
          ? "window"
          : "monday"
    ];
  };

  const promo = (r) => !!r.web && !r.alone;
  const link = (r) => r.url || "[LINK]";
  const ctaOf = (r, short) => r.cta || (promo(r) ? (short ? "Watch now" : "Watch the recording") : "See a plan");
  const table = (head, rows) => [head, head.map(() => "---"), ...rows].map((x) => `| ${x.join(" | ")} |`).join("\n");
  const post = (A, r, body = A.post) => `${body}\n\n${ctaOf(r)}: ${link(r)}\n\n${A.tags}`;
  const time = (s) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`;

  // Share a length out over scenes by weight, in whole seconds that add up exactly.
  function split(len, weights) {
    const all = weights.reduce((a, b) => a + b, 0),
      out = weights.map((w) => Math.max(1, Math.floor((len * w) / all)));
    for (let i = out.length - 1, left = len - out.reduce((a, b) => a + b, 0); left > 0; left--, i = i ? i - 1 : out.length - 1)
      out[i]++;
    return out;
  }
  function script(scenes, narration) {
    let at = 0;
    return table(
      ["Time", "Visual", "On-screen text", ...(narration ? ["Narration"] : [])],
      scenes.map((s, i) => {
        const row = [`${time(at)}-${time(at + s.secs)}`, s.visual, s.text, ...(narration ? [narration[i]] : [])];
        at += s.secs;
        return row;
      }),
    );
  }

  const ARTICLE = (by) => `# The plan is the promise

A delivery day is decided days before the van leaves. Shops that treat planning as Monday's job, not Thursday's scramble, make fewer trips and fewer apologies.

By ${by}

Ask a shop owner why a delivery went wrong and you will hear about traffic, a wrong postcode or a customer who wasn't in. All true, and all late in the story. By the time the van is loaded, most of the day has already been settled: which stops go together, who was told what, and how much slack there is when something moves.

That is why the plan deserves more care than the drive.

## Mornings are the wrong time to plan

A plan made at the kerb can only use what is in front of you. The orders that are packed go in first. The customer who rang last gets the best slot. Two stops on one street end up on different days because nobody saw them side by side.

None of that is carelessness. It is what happens when a week of choices gets squeezed into ten minutes with the engine running.

## One sitting, five steps

The fix is a sitting, not a system. Pick one hour on Monday and settle the week in this order:

1. List every order that has to leave the shop.
2. Group the stops by area.
3. Build each day's route, starting with the stop that can't move.
4. Confirm a window with each customer.
5. Leave one gap.

VISUAL: a timeline of the five steps, labelled "List", "Group", "Route", "Confirm" and "Gap"

The order matters. Most shops start with the route, because the route feels like the real work. But a route built before the list is finished has to be built again, and so does every one after it.

## Windows come from the plan

Customers don't mind waiting nearly as much as they mind not knowing. A clear two hours beats a vague whole day, because people can plan around two hours.

You can only give a window you will keep if the route exists first. So the promise is not a separate job for whoever answers the phone. It is something you read off the plan.

> The day we started giving a window, the phone went quiet.
> ${RAFI}

## What changes in eight weeks

Tidewater Cycles sells and repairs bikes, and delivers both. It used to plan each morning beside the van.

VISUAL: a before and after chart of missed deliveries a week at Tidewater Cycles, 14 and 5

${PROOF} The vans are the same. So is the team. The difference is that the week is settled before it begins.

Lark and Fern Homeware found the same thing from the other side. It plans its week in 25 minutes; it used to take three hours. Nobody there types faster. They stopped planning the same week five times.

## Leave a gap on purpose

The last step is the one people skip. An empty slot looks like waste on a Monday. By Thursday it is the only reason a late order or a flat tyre stays small.

Put the gap in the plan and treat it like a stop. If nothing needs it, the driver gets home early. That is not waste either.

## Start with the list

You don't need new software to try this. On Monday, write down every order that has to leave the shop, before you think about a single street. Group them. Then look at how much of the week has already sorted itself out.

If you want the list, the routes and the windows in one place, that is what Northwind is for.`;

  const EBOOK = (r) => `# A calmer delivery week

The small shop's guide to planning once and driving less

**Who it's for:** owners of independent shops with one to ten vans who want to plan the week in one sitting.

## Summary

Most delivery problems are planning problems that show up late. This guide sets out a Monday routine any shop can run with a list and a map: gather every order, group the stops, build the routes, confirm the windows and leave a gap. Each chapter ends with one thing to do, and the last pages turn it into a two-week plan.

## Chapter 1: Why the day goes wrong before it starts

### The morning plan

When you plan beside the van, you plan with whatever is in front of you. The packed boxes go first. The loudest customer gets the best slot. Nobody notices that two stops on one street are on different days.

It works often enough that it feels normal. The cost hides in the extra miles, the second trips and the calls that start with "where are you".

### What the week looks like from above

Put the same orders on one page and the waste is easy to see. Stops cluster. Some days are full and others are nearly empty. The awkward delivery that spoils every Thursday is suddenly just one box on a board.

> A delivery day is decided days before the van leaves.
> ${INES}

**Try this:** write down every stop from your last full week, in the order you drove them. Circle any two that were on the same street on different days.

## Chapter 2: Start with the list

### One place for every order

A list only works if it is the only list. Orders from the till, the website, the phone and the repair bench all go in the same place, with the same few facts beside each one.

| What to write down | Why it matters |
| --- | --- |
| Address and postcode | It decides which group the stop joins |
| Size of the parcel | It decides which van can take it |
| When someone is in | It decides the window you can offer |
| Anything that can't move | It decides where the route starts |

### Resist the map

It is tempting to start drawing routes as soon as you have five orders. Don't. A route built before the list is finished has to be built again.

**Weekly list checklist**

- [ ] Website orders added
- [ ] Phone orders added
- [ ] Repairs and returns added
- [ ] Every address checked
- [ ] Big items marked

**Key takeaways**

- One list, not four.
- Finish it before you look at a map.
- Write down what can't move.

## Chapter 3: Group first, then route

### Group by area

Sort the list by where, not by when it arrived. Four or five groups are enough for most shops. Give each group a day, and give the biggest group the day with the most hands.

[[FIG1]]

### Build each day

Start each day with the stop that can't move, then add its neighbours. Keep going until the van or the driver is full, whichever comes first. If a stop doesn't fit any group, ask whether it can wait a week before you send a van across town for it.

1. Place the stop that can't move.
2. Add the stops nearest to it.
3. Check the size of the load.
4. Finish close to home.

Shops on Northwind plan 31 stops in an average week (${SURVEY}). At that size, one good grouping decision is worth more than any clever route.

## Chapter 4: Promise a window you can keep

### Two hours, not all day

People can plan around two hours. They can't plan around a day. Read the window off the route, add some slack, and tell the customer when the plan is set and again when the van leaves.

> The day we started giving a window, the phone went quiet.
> ${RAFI}

### When the plan slips

It will. Say so early and give a new window, not an apology and a shrug. A changed window is still a promise. Silence isn't.

**Try this:** read your last ten delivery messages. Count how many gave a time.

## Chapter 5: Keep it going

### Leave a gap

Hold one slot open on Thursday. Something will always need it, and then it isn't a crisis.

### Watch one number

Pick missed deliveries a week. Write it on the wall. ${PROOF}

[[FIG2]]

You don't need a report. You need one number, in one place, that everybody can see going the right way.

**Key takeaways**

- Leave one gap in the plan.
- Track missed deliveries a week.
- Keep the sitting short and on the same day.

## A two-week plan

### Week one

1. Pick your hour on Monday and tell the team.
2. Build the one list.
3. Group the stops, but drive the week as you normally would.
4. Note every stop the groups would have moved.

### Week two

1. Build the routes from the groups.
2. Give every customer a two-hour window.
3. Leave one gap on Thursday.
4. Count the missed deliveries and write the number down.

## Plan the next one on one screen

Northwind keeps the list, the routes and the windows together, so Monday's sitting stays short.

**Button:** ${ctaOf(r)}`;

  const ONEPAGER = (A, r) => `**Point of view**

# Plan the week, not the morning

Shops that settle deliveries on Monday spend less time fixing them.

## The problem

Most small shops plan deliveries beside the van. Orders sit in several places, stops are grouped by who rang last, and customers are told "some time on Thursday".

## Our view

A delivery day is decided days before the van leaves. Planning belongs in one short sitting, with every order and every van in view.

## How Northwind helps

### One weekly plan

Every order from every channel sits on one board, so nearby stops share a day.

### Routes that follow

Each day's route is built from the plan, starting with the stop that can't move.

### Windows customers trust

Customers hear their two-hour window when the plan is set and again when the van leaves.

## Proof

**14 to 5** Missed deliveries a week at Tidewater Cycles after eight weeks of planning on Mondays (${RAFI})

## Next step

Bring one week of orders and see it as a plan.

**Button:** ${ctaOf(r)}`;

  const FAQ = `# Planning a delivery route for the first time

Plan the week in one sitting, and the route mostly builds itself.

## Getting started

### How many deliveries do we need before planning is worth it?

If you have ever made two trips to the same street, it is already worth it. Planning is about grouping stops, and grouping helps from about five deliveries a week.

### When should we plan?

Pick one hour on Monday and keep it. The point is to see the whole week at once, before orders start arriving out of order. A fixed hour also tells the team when the plan is final.

### What do we need to have ready?

One list with every order that has to leave the shop. For each one, write the address, the size of the parcel, when someone is in and anything that can't move. That is enough to build the week.

## Building the plan

### Should we start with the map or the list?

Start with the list. A route built before the list is finished has to be built again. Once every order is written down, group the stops by area and give each group a day.

### How long a window should we offer?

Two hours works for most shops. It is short enough for a customer to plan around and long enough to absorb traffic. Read it off the route, so you only promise what the plan can do.

### What if an order comes in after the plan is set?

Use the gap. Leave one open slot in the week, ideally on Thursday, and late orders have somewhere to go. If the gap is already taken, offer the next day that visits that area.

## Using Northwind

### Does Northwind deliver for us?

No. Northwind is planning software for shops that run their own vans. It puts every order on one weekly plan, builds each day's route from that plan and tells customers their window.`;

  const OBJECTIONS = `# When a spreadsheet feels like enough

The idea to carry into every call: a delivery day is decided days before the van leaves.

## Objection 1: Our spreadsheet does the job

**Response:** A spreadsheet is a good list. It can't show you that two stops are on one street, or build the route once you have spotted it. That part is still on you.

**Proof:** ${PROOF}

**Ask back:** Who else can read the plan when you're out on a delivery?

## Objection 2: We only have one van

**Response:** One van is where a wasted trip hurts most, because there is no second one to cover it. Planning the week gives that van fewer miles and a fuller day.

**Ask back:** How often did the van go to the same area twice in your last full week?

## Objection 3: I don't have time to set something up

**Response:** The setup is one week of orders. After that it is a single sitting on Monday, which replaces the planning you already do in pieces every morning.

**Proof:** Lark and Fern Homeware plans its week in 25 minutes; it used to take three hours.

**Ask back:** How long does planning take if you add up all five mornings?

## Objection 4: Our orders change all the time

**Response:** That is the reason to plan with a gap in the week. Late orders have a place to go, and the rest of the plan stays where it is.

**Ask back:** What happens now when an order comes in on Wednesday afternoon?

## Objection 5: Drivers know the best way

**Response:** They do, and the plan should start from what they know. It gives them the right stops in the right order, then leaves the driving to them.

**Ask back:** What does your driver know that isn't written down anywhere?`;

  const DECK = (r) => `### Slide 1: Plan Monday, deliver all week

- A five-step routine for shops with vans
- One sitting, one plan, fewer surprises

VISUAL: a small shop front with a striped awning

Speaker notes: Welcome everyone and ask who drove a delivery themselves in the past few days. Most hands will go up. Say that this talk is for them. By the end they will have a routine they can try on Monday with a pen, a list and a map, and no new software.

### Slide 2: The day is decided early

- Plans made beside the van use what's in sight
- Nearby stops end up on different days

VISUAL: a map with one route wandering between stops

Speaker notes: Describe a typical morning. The packed boxes go in first and the customer who rang last gets the best slot. Nobody is careless. They are squeezing a week of choices into ten minutes. Ask the room where their own plan gets made, and by whom.

### Slide 3: Four steps, then leave a gap

- List: every order in one place
- Group: stops by area
- Route: start with the fixed stop
- Confirm: a window for each customer

VISUAL: four day columns filling up with stops

Speaker notes: Walk through the steps in order and stress the order. People want to start with the route because it feels like the real work. A route built before the list is finished has to be built again. The fifth step is to leave a gap, and it comes later in the talk.

### Slide 4: 14 missed deliveries became 5

- Tidewater Cycles, each week
- After eight weeks of planning on Mondays

VISUAL: fourteen parcels above five parcels, drawn one for one

Speaker notes: This is one shop with the same vans and the same team before and after. What changed is when the planning happened. Be clear that this is a single example and not a promise. Then ask the room whether they know their own number, because most shops have never counted it.

### Slide 5: Promise two hours, not all day

- Read the window off the route
- Tell people when the plan is set

VISUAL: a clock face with a two-hour window filled in

Speaker notes: Customers don't mind waiting as much as they mind not knowing. People can plan around two hours. They can't plan around a day. The window comes from the route, so the promise is only as good as the plan behind it. If the plan slips, give a new window early.

### Slide 6: Start with Monday's list

- Write down every order first
- Leave one gap on Thursday

VISUAL: a finished route with the last stop picked out

Speaker notes: Close with one job. On Monday, list every order before looking at a map. If they do nothing else, that alone will show them stops that belong together. Offer to look at a real week with anyone who wants to, and point them to the next step on the slide.`;

  // Figures are asked for in words. These are the ones the prewritten documents use, matched on their wording.
  const FIGS = [
    [
      /before and after|\b14 and 5\b/i,
      {
        part: "dataChart",
        o: {
          kind: "delta",
          items: [
            { label: "Before", value: 14, display: "14" },
            { label: "After eight weeks", value: 5, display: "5" },
          ],
        },
      },
    ],
    [/map|route/i, { pic: "map" }],
    [/four day columns/i, { part: "weekBoard", o: { labels: false, load: [4, 3, 4, 3] } }],
    [/day columns|week/i, { pic: "week" }],
    [/parcels/i, { pic: "parcels" }],
    [/clock|window/i, { pic: "dial" }],
    [/shop/i, { pic: "shop" }],
  ];

  function figure(desc) {
    const labels = [...String(desc).matchAll(/["“]([^"”]{1,24})["”]/g)].map((m) => m[1]);
    if (labels.length >= 3 && labels.length <= 6)
      return { part: "diagram", o: { kind: "timeline", nodes: labels.map((label) => ({ label })) } };
    return FIGS.find(([re]) => re.test(desc))?.[1] || { pic: "route" };
  }

  const FIG1 = 'VISUAL: a timeline of a planned day, labelled "Fixed stop", "Neighbours", "Load check" and "Home"',
    FIG2 = "VISUAL: a before and after chart of missed deliveries a week at Tidewater Cycles, 14 and 5";

  const SPLITS = { tvspot: [3, 3, 5, 4], socialvideo: [2, 2, 2, 2, 2], demo: [5, 6, 5, 4] };

  // Each writer returns [markdown, words for the picture].
  const WRITE = {
    ad(A, r, f) {
      const [h, s] = A.ad,
        head = r.head || h,
        sub = r.sub || s,
        cta = ctaOf(r, true),
        rows = [
          ["Headline", head, head.length],
          [f.key === "html5" ? "Body" : "Supporting line", sub, sub.length],
          [f.key === "html5" ? "CTA" : "CTA button", cta, cta.length],
        ];
      return [
        table(["Field", "Copy", "Chars"], rows) +
          (f.key === "html5" ? `\n\n**Motion:**\n\n${A.motion.map((m, i) => `${i + 1}. ${m}`).join("\n")}` : ""),
        { headline: head, sub, cta },
      ];
    },
    tvspot(A, r) {
      const secs = split(r.len, SPLITS.tvspot),
        text = [
          "The van isn't late.",
          "The plan was.",
          r.head || "Plan every stop on Monday",
          "Northwind / Search northwind delivery plan",
        ],
        visual = [
          "A van waits at a kerb while the clock runs",
          "The empty week board behind it",
          "Stops drop onto the week and become one route",
          "The finished route, the logo and the search term",
        ],
        scenes = text.map((t, i) => ({ secs: secs[i], text: t, visual: visual[i] })),
        say = [
          "The van isn't late.",
          "The plan was.",
          "Northwind puts every order on one weekly plan, so each route is ready before the doors open.",
          "Northwind. Plan Monday, deliver all week.",
        ];
      return [
        `${script(scenes, say)}\n\n### 6-second cut\n\n${script(
          [
            { secs: 3, text: "The van isn't late. The plan was.", visual: visual[0] },
            { secs: 3, text: text[3], visual: visual[3] },
          ],
          ["The van isn't late. The plan was.", "Northwind."],
        )}`,
        { headline: scenes[2].text, sub: "", cta: "", scenes },
      ];
    },
    social(A, r) {
      return [
        post(A, r),
        { headline: r.head || A.head, sub: r.sub || A.sub, cta: promo(r) || r.cta ? ctaOf(r) : "", points: [] },
      ];
    },
    carousel(A, r) {
      const cta = ctaOf(r),
        slides = A.slides.map(([kind, headline, sub], i) => ({
          kind,
          headline: i === 0 && r.head ? r.head : headline,
          sub: i === 0 && r.sub ? r.sub : sub,
        }));
      return [
        `## Image copy\n\nLabel: ${A.eyebrow}\n\n${slides.map((s, i) => `Slide ${i + 1}: ${s.headline}${/[.?!]$/.test(s.headline) ? "" : "."}${s.sub ? ` ${s.sub}` : ""}`).join("\n\n")}\n\nButton: ${cta}\n\n## Post copy\n\n${post(A, r)}`,
        { headline: slides[0].headline, sub: slides[0].sub, eyebrow: A.eyebrow, cta, slides },
      ];
    },
    quote(A, r) {
      if (A === ANGLES.result)
        return [
          `**${r.head || A.head}**\n\n${r.sub || A.sub}\n\nSource: ${RAFI}\n\n${post(A, r)}`,
          { headline: r.head || A.head, sub: r.sub || A.sub, cta: "", source: RAFI },
        ];
      return [
        `> ${A.quote.text}\n> ${A.quote.by}\n\n${post(A, r)}`,
        { headline: A.quote.text, sub: "", cta: "", quote: A.quote },
      ];
    },
    infographic(A, r) {
      const title = r.head || "How one order becomes one stop",
        sub = r.sub || "Five steps from the till to the doorstep, settled on Monday.",
        parts = [
          ["List it", "Every order goes on one list. The till, the website and the phone all feed it."],
          ["Group it", "Stops are sorted by area. Two on one street share a day."],
          ["Route it", "The day starts with the stop that can't move. Its neighbours follow."],
          ["Confirm it", "The customer hears a two-hour window. It comes straight off the route."],
          ["Leave a gap", "One slot stays open. Late orders have somewhere to go."],
        ],
        cta = ctaOf(r);
      return [
        `## Image copy\n\n### ${title}\n\n${sub}\n\n${parts.map(([h, t]) => `#### ${h}\n\n${t}`).join("\n\n")}\n\nTry it with your own orders.\n\nButton: ${cta}\n\n## Post copy\n\n${post(A, r)}`,
        { headline: title, sub, cta, points: parts.map((p) => p[0]) },
      ];
    },
    socialvideo(A, r) {
      const secs = split(r.len, SPLITS.socialvideo),
        shows = [
          "The route line sets off",
          "Orders drop onto one list",
          "Stops group on a map",
          "A window fills in on a clock",
          "The finished week and the logo",
        ],
        scenes = A.video.map((t, i) => ({
          secs: secs[i],
          text: i === A.video.length - 1 && r.head ? r.head : t,
          visual: shows[i],
        }));
      return [
        `## Video copy\n\n${script(scenes)}\n\nButton: ${ctaOf(r)}\n\n## Post copy\n\n${post(A, r)}`,
        { headline: scenes[scenes.length - 1].text, sub: "", cta: ctaOf(r), scenes },
      ];
    },
    demo(A, r) {
      const secs = split(r.len, SPLITS.demo),
        text = [
          "Every order in one list",
          "Drop each stop on a day",
          "Thursday's route is ready",
          r.head || "Plan the week on one screen",
        ],
        visual = [
          "Orders screen: the cursor moves down the list",
          "Week screen: the cursor drops each order onto a day",
          "Thursday screen: the route draws itself from stop to stop",
          "The finished window behind the logo",
        ],
        scenes = text.map((t, i) => ({ secs: secs[i], text: t, visual: visual[i] }));
      return [
        `## Video copy\n\n${script(scenes)}\n\nButton: ${ctaOf(r)}\n\n## Post copy\n\n${post(A, r)}`,
        { headline: text[3], sub: "", cta: ctaOf(r), scenes },
      ];
    },
    youtube(A, r) {
      const frames = [
        { name: "Thumbnail", headline: r.head || "Plan it on Monday", sub: "" },
        { name: "Title card", headline: "Plan a week of deliveries in one sitting", sub: "With Northwind" },
        { name: "End screen", headline: "Start with the list", sub: "" },
      ];
      return [
        `## Image copy\n\n${frames.map((x) => `### ${x.name}\n\n${x.headline}${x.sub ? `\n\n${x.sub}` : ""}`).join("\n\n")}\n\n## Title and description\n\n**Title:** Plan a week of shop deliveries in one sitting\n\n**Description:** Plan your deliveries on Monday and the rest of the week runs on it. Here is a five-step routine for shops with their own vans.\n\n${ctaOf(r)}: ${link(r)}\n\n**Chapters**\n\n- 0:00 Why the day is decided early\n- 2:10 Start with the list\n- 9:30 Group stops by area\n- 14:20 Give a window you can keep\n- 28:40 Leave one gap`,
        { headline: frames[0].headline, sub: "", cta: "", frames },
      ];
    },
    clip(A, r) {
      const own = st.clip.name && !/^sample-recording\./.test(st.clip.name),
        hook = r.head || (own ? "Plan the week before it starts" : CLIP_SAMPLE.hook),
        title = r.sub || (own ? st.clip.name.replace(/\.\w+$/, "").slice(0, 44) : CLIP_SAMPLE.title),
        points = own ? ANGLES.monday.points : SAMPLE_BEATS.map((b) => b.text);
      return [
        `## Video copy\n\n**Hook:** ${hook}\n\n**Title:** ${title}\n\n**Key points:**\n\n${points.map((p) => `- ${p}`).join("\n")}\n\nButton: ${ctaOf(r)}\n\n## Post copy\n\n${post(own ? A : ANGLES.result, r)}`,
        {
          title,
          headline: hook,
          sub: title,
          cta: ctaOf(r),
          points,
          flags: own ? ["Sample mode can't listen to your recording, so this hook and these key points are placeholders."] : [],
        },
      ];
    },
    thought(A, r) {
      return [
        ARTICLE(r.speaker || "Northwind"),
        {
          headline: "The plan is the promise",
          sub: "",
          eyebrow: "",
          cta: "",
          promo: { headline: "A delivery day is decided days before the van leaves", sub: "", cta: "Read the article" },
        },
      ];
    },
    ebook(A, r) {
      return [
        EBOOK(r).replace("[[FIG1]]", FIG1).replace("[[FIG2]]", FIG2),
        { headline: "A calmer delivery week", sub: "The small shop's guide to planning once and driving less", cta: ctaOf(r) },
      ];
    },
    onepager: (A, r) => [ONEPAGER(A, r), { headline: "Plan the week, not the morning", sub: "", cta: ctaOf(r) }],
    faq: () => [FAQ, { headline: "Planning a delivery route for the first time" }],
    objections: () => [OBJECTIONS, { headline: "When a spreadsheet feels like enough" }],
    deck: (A, r) => [DECK(r), { headline: "Plan Monday, deliver all week", cta: ctaOf(r) }],
    lp(A, r) {
      const head = r.head || A.head,
        sub = r.sub || A.sub;
      return [
        `# ${head}\n\n${sub}\n\n${A.points.map((p) => `- ${p}`).join("\n")}\n\n**Button:** ${ctaOf(r)}\n\n${PROOF}`,
        { headline: head, sub, cta: ctaOf(r), points: A.points },
      ];
    },
    email(A, r) {
      const head =
        r.head ||
        (A === ANGLES.window ? "Two hours, not all day" : A === ANGLES.result ? "Fewer missed deliveries" : "Plan it on Monday");
      return [
        `**Header:** ${head}\n\n**Subject:** The van isn't late. The plan was.\n\n**Preview:** One sitting on Monday settles the whole week.\n\nHello,\n\nIf your delivery plan gets made beside the van, it is being made with whatever is in sight. The packed boxes go first, and two stops on one street end up on different days.\n\nThere is a calmer way. Pick one hour on Monday. List every order that has to leave the shop, group the stops by area, build each day's route, then give every customer a two-hour window. Leave one gap for the order nobody saw coming.\n\n${PROOF} The vans are the same. The planning moved.\n\nTry it with a pen first. If you want the list, the routes and the windows on one screen, that part is ours.\n\n${ctaOf(r)}: ${link(r)}`,
        { headline: head, sub: "", cta: "" },
      ];
    },
    slide(A, r) {
      const head = r.head || "Plan Monday, deliver all week",
        sub = r.sub || "A five-step routine for shops with their own vans";
      return [
        `# ${head}\n\n${sub}\n\n${r.speaker ? `Speaker: ${r.speaker}\n\n` : ""}Speaker notes: Welcome everyone and ask who drove a delivery themselves in the past few days. Say that by the end they will have a routine to try on Monday with a pen, a list and a map.`,
        { headline: head, sub, cta: "" },
      ];
    },
    image(A, r) {
      const head = r.head || A.head;
      return [
        `**${head}**\n\nAlt text: ${head}, set beside a drawing of a delivery week.\n\nCaption: ${A.sub}`,
        { headline: head, sub: r.sub || "", cta: r.cta || "" },
      ];
    },
    other(A, r) {
      const head = r.head || "We deliver on Thursdays",
        sub = r.sub || "Ask us for a two-hour window.";
      return [
        `**${head}**\n\n${sub}\n\nWhere it goes: beside the till, at eye level. Change the day to match your own plan.`,
        { headline: head, sub, cta: r.cta || "" },
      ];
    },
  };

  function write(f, r) {
    const A = pick(r),
      [md, words] = (WRITE[f.key] || WRITE[f.kind] || WRITE.ad)(A, r, f),
      photo = Number.isInteger(r.photo) ? r.photo : null;
    const brief = {
      title: words.headline,
      headline: "",
      sub: "",
      eyebrow: "",
      cta: "",
      points: [],
      quote: { text: "", by: "" },
      source: "",
      photo,
      art: `A drawing of ${{ week: "the week board", dial: "a two-hour window on a clock", parcels: "fourteen parcels above five" }[A.art]}.`,
      flags: [],
      ...words,
    };
    return `${md}\n\n\`\`\`json\n${JSON.stringify(brief, null, 1)}\n\`\`\``;
  }

  // Finished copy back into the layouts docs.js draws.
  const bare = (t) =>
    String(t || "")
      .replace(/\*\*/g, "")
      .trim();
  const buttonIn = (md) => bare((md.match(/^\s*(?:\*\*)?Button:(?:\*\*)?\s*(.+)$/im) || [])[1]);
  const paras = (md) =>
    md
      .split(/\n\s*\n/)
      .map((p) => p.trim())
      .filter(Boolean);

  function blocks(md) {
    const out = [];
    let mode = null;
    for (const p of paras(md)) {
      let m;
      const L = p.split("\n").map((l) => l.trim());
      if ((m = p.match(/^\[FIGURE (\d+):/))) out.push({ t: "figure", n: Number(m[1]) });
      else if ((m = p.match(/^#{3,4}\s+(.+)$/))) out.push({ t: "h", text: bare(m[1]) });
      else if ((m = p.match(/^\*\*Try this:\*\*\s*([\s\S]+)$/i))) out.push({ t: "tip", text: m[1].replace(/\n/g, " ") });
      else if ((m = p.match(/^\*\*([^*]+)\*\*$/))) {
        mode = m[1];
        continue;
      } else if (L.every((l) => l.startsWith(">"))) {
        const q = L.map((l) => l.replace(/^>\s?/, ""));
        out.push({ t: "quote", text: q[0], who: q.slice(1).join(" ") });
      } else if (L[0].startsWith("|")) {
        const rows = L.filter((l) => !/^\|[\s:|-]+\|$/.test(l)).map((l) =>
          l
            .replace(/^\||\|$/g, "")
            .split("|")
            .map((c) => bare(c)),
        );
        out.push({ t: "table", head: rows[0], rows: rows.slice(1) });
      } else if (L.every((l) => /^\d+[.)]\s/.test(l)))
        out.push({ t: "steps", items: L.map((l) => l.replace(/^\d+[.)]\s+/, "")) });
      else if (L.every((l) => /^[-*]\s/.test(l))) {
        const items = L.map((l) => l.replace(/^[-*]\s+(\[.\]\s*)?/, ""));
        if (/takeaways/i.test(mode || "")) out.push({ t: "takeaways", items });
        else if (/\[[ x]\]/i.test(L[0])) out.push({ t: "check", title: mode || "Checklist", items });
        else out.push({ t: "bullets", items });
      } else if (!/^\*\*Button:/i.test(p)) out.push({ t: "p", text: (mode ? `**${mode}** ` : "") + p.replace(/\n/g, " ") });
      mode = null;
    }
    return out;
  }

  const sections = (md, re) => {
    const parts = String(md).split(re);
    return {
      intro: parts[0],
      list: parts.slice(1).map((s) => ({ title: bare(s.split("\n")[0]), body: s.split("\n").slice(1).join("\n").trim() })),
    };
  };

  const LAYOUTS = {
    ebook(md, c) {
      const { intro, list } = sections(md, /^##\s+/m),
        top = paras(intro),
        find = (re) => list.find((s) => re.test(s.title)),
        chapters = list.filter((s) => /^chapter\s+\d+/i.test(s.title)),
        after = list.slice(list.indexOf(chapters[chapters.length - 1]) + 1),
        close = after.length > 1 ? after[after.length - 1] : null;
      return {
        title: bare((intro.match(/^#\s+(.+)$/m) || [])[1]) || c.title,
        subtitle: bare(top.find((p) => !/^#|^\*\*/.test(p))),
        forWho: (() => {
          const w = bare(top.find((p) => /^\*\*Who/i.test(p)));
          return w.replace(/^Who it's for:\s*/i, "For ");
        })(),
        summary: find(/^summary$/i)?.body || "",
        chapters: chapters.map((s) => ({ title: s.title.replace(/^chapter\s+\d+\s*[:.]?\s*/i, ""), blocks: blocks(s.body) })),
        back: after.filter((s) => s !== close).map((s) => ({ title: s.title, blocks: blocks(s.body) })),
        cta: {
          headline: close?.title || "",
          line: bare(paras(close?.body || "").find((p) => !/^\*\*Button/i.test(p))),
          button: buttonIn(md) || c.cta,
        },
      };
    },
    onepager(md, c) {
      const { intro, list } = sections(md, /^##\s+/m),
        top = paras(intro),
        find = (re) => list.find((s) => re.test(s.title)),
        text = (s) =>
          bare(
            paras(s?.body || "")
              .filter((p) => !/^\*\*Button|^#/i.test(p))
              .join(" "),
          ),
        helps = sections(find(/helps/i)?.body || "", /^###\s+/m).list,
        proof = (find(/^proof/i)?.body || "").match(/\*\*([^*]+)\*\*\s*([^(]+)(?:\(([^)]+)\))?/),
        named = (re, fallback) => (find(re) ? { title: find(re).title || fallback, text: text(find(re)) } : null);
      return {
        eyebrow: bare(top.find((p) => /^\*\*/.test(p))) || "One page",
        headline: bare((intro.match(/^#\s+(.+)$/m) || [])[1]) || c.title,
        sub: bare(top.find((p) => !/^#|^\*\*/.test(p))),
        problem: named(/problem/i, "The problem"),
        pov: named(/view/i, "Our view"),
        points: helps.slice(0, 3).map((s) => ({ title: s.title, text: text(s) })),
        proof: proof ? [{ value: proof[1], label: proof[2].trim(), source: proof[3] || "" }] : [],
        quote: null,
        next: { headline: find(/next/i)?.title || "Next step", text: text(find(/next/i)), button: buttonIn(md) || c.cta },
      };
    },
    infographic(md, c) {
      const image = String(md)
          .split(/^##\s+Post copy/im)[0]
          .replace(/^##\s+Image copy\s*/im, ""),
        { intro, list } = sections(image, /^####\s+/m),
        last = list[list.length - 1],
        tail = paras(last?.body || "");
      return {
        title: bare((intro.match(/^###?\s+(.+)$/m) || [])[1]) || c.title,
        sub: bare(paras(intro).find((p) => !/^#/.test(p))),
        structure: "steps",
        sections: list.map((s) => ({ heading: s.title, text: bare(paras(s.body)[0]), stat: null })),
        compare: null,
        source: bare(tail.find((p) => /^source:/i.test(p))),
        cta: { line: bare(tail.slice(1).find((p) => !/^(\*\*)?(button|source):/i.test(p))), button: c.cta || buttonIn(image) },
      };
    },
  };

  return { write, layout: (kind, md, c) => LAYOUTS[kind](md, c), figure, pick, ANGLES, split };
})();
