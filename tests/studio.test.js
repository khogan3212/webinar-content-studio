const test = require("node:test"),
  assert = require("node:assert/strict");
const { studio, read } = require("./load.js");
const $ = studio();
// Values made inside the studio's scope have their own Array and Object, so compare plain copies.
const plain = (x) => JSON.parse(JSON.stringify(x)),
  same = (a, b) => assert.deepEqual(plain(a), b);

// A one-size static ad whose design drew the given words.
const ad = (said, over = {}) => ({
  fmt: "static",
  title: "Monday",
  req: { sizes: ["300x250"] },
  figs: [],
  copy: "| Headline | Plan the week on Monday | 23 |\n| CTA button | See a plan | 10 |",
  brief: { headline: "Plan the week on Monday", sub: "", cta: "See a plan", source: "" },
  groups: {
    square: {
      sizes: ["300x250"],
      code: said.map((x, i) => `const W${i} = ${JSON.stringify(x)};`).join("\n"),
      said: { "square|300x250": said },
    },
  },
  ...over,
});
const hard = (job) =>
  plain(
    $("wordWarn")(job, "square")
      .filter((x) => x.hard)
      .map((x) => x.t),
  );

test("copy check: the approved words pass", () => same(hard(ad(["Plan the week on Monday", "See a plan"])), []));

test("copy check: a headline split over two lines still counts", () =>
  same(hard(ad(["Plan the week", "on Monday", "See a plan"])), []));

test("copy check: a changed button is caught", () => {
  const w = hard(ad(["Plan the week on Monday", "Start now"]));
  assert.ok(
    w.some((t) => t.includes('the button must read exactly "See a plan"')),
    w.join("; "),
  );
});

test("copy check: a sentence nobody approved is caught", () => {
  const w = hard(ad(["Plan the week on Monday", "See a plan", "Trusted by every shop in the country"]));
  assert.ok(
    w.some((t) => t.includes("is not in the approved copy")),
    w.join("; "),
  );
});

test("copy check: words taken out of the copy may not come back", () => {
  const job = ad(["Plan the week on Monday", "See a plan", "Try it free"]);
  job.brief.gone = ["Try it free"];
  assert.ok(hard(job).some((t) => t.includes("was taken out")));
});

test("sizes: each lands in the layout group for its shape", () => {
  const g = $("groupOf");
  same(["728x90", "1200x627", "1080x1080", "1080x1920", "160x600", "970x250"].map(g), [
    "strip",
    "wide",
    "square",
    "portrait",
    "tall",
    "strip",
  ]);
});

test("sizes: a request keeps the ones it asked for and falls back to the format's own", () => {
  const norm = $("normReq");
  same(norm({ fmt: "static", sizes: ["300 x 250", "728×90", "300x250", "7x9"] }).sizes, ["300x250", "728x90"]);
  same(norm({ fmt: "carousel" }).sizes, plain($("FMT.carousel.sizes")));
  assert.equal(norm({ fmt: "tvspot", len: 400 }).len, $("FMT.tvspot.len"));
});

test("transcript: WebVTT voices and hours are read", () => {
  const segs = plain($("capSegs")(read("samples/webinar.vtt")));
  assert.equal(segs[0].a, 4);
  assert.equal(segs[0].who, "Ines Calder");
  assert.ok(!segs.some((s) => /<|>/.test(s.text)));
  assert.equal(segs.find((s) => s.text.startsWith("Fourteen missed")).a, 245.4);
});

test("transcript: SRT commas, short times and name prefixes are read", () => {
  const segs = plain(
    $("capSegs")("1\n00:01,500 --> 00:03,000\nInes Calder: One list.\n\n2\n00:03,000 --> 00:05,000\nInes Calder: Then a map."),
  );
  same(segs, [
    { a: 1.5, b: 3, who: "Ines Calder", text: "One list." },
    { a: 3, b: 5, who: "Ines Calder", text: "Then a map." },
  ]);
});

test("clips: captions are timed from the start of the clip", () => {
  const cues = plain($("parseCaps")(read("samples/webinar.vtt"), 242));
  const one = cues.find((c) => c.text.startsWith("We used to plan"));
  assert.equal(one.a, 0);
  assert.ok(Math.abs(one.b - 3.2) < 1e-9);
  const job = { cues, req: { clipDur: 16 } };
  assert.match($("cueAt")(job, 4), /^Fourteen missed/);
  assert.equal($("cueAt")(job, 15.95), "");
  same($("clipTiming")(job), { intro: 1.6, dur: 16, outro: 3.2 });
});

test("clips: phrases cover every word once, in order", () => {
  const words = "We used to plan each morning, standing next to the van.".split(" "),
    { phrases } = plain($("SampleMode.captionPhrases")(words.map((w, i) => `${i} ${w}`).join("\n")));
  assert.equal(phrases[0].from, 0);
  assert.equal(phrases.at(-1).to, words.length - 1);
  phrases.slice(1).forEach((p, i) => assert.equal(p.from, phrases[i].to + 1));
});

test("export names: title, part and size, safe for any disk", () => {
  const f = $("fileBase");
  assert.equal(
    f({ title: "The van isn't late. The plan was." }, { label: "Slide 1 · 1080x1350" }),
    "the-van-isnt-late-the-plan-was-slide-1-1080x1350",
  );
  assert.equal(f({ title: "../../x" }, { label: "300x250" }), "x-300x250");
  assert.equal($("slug")(""), "northwind");
  assert.ok(!/-$/.test($("slug")("a".repeat(47) + " long title")));
});

test("zip: names, contents and checksums survive", async () => {
  const buf = Buffer.from(
    await $("makeZip")([
      { name: "copy.md", data: "Plan it" },
      { name: "a/b.txt", data: "x" },
    ]).arrayBuffer(),
  );
  assert.equal(buf.readUInt32LE(0), 0x04034b50);
  assert.equal(buf.readUInt32LE(14), require("node:zlib").crc32("Plan it"));
  assert.equal(buf.readUInt16LE(buf.length - 12), 2);
});

test("patches: a named function is replaced and the rest is left alone", () => {
  const code =
      "// CONCEPT: one\nconst DURATION = 5;\nfunction box(a) {\n  return a;\n}\nfunction draw(ctx, t, K) {\n  box(1);\n}",
    out = $("applyPatch")(code, "function box(a) {\n  return a * 2;\n}");
  assert.match(out, /return a \* 2;/);
  assert.match(out, /function draw/);
  assert.equal(out.match(/function box/g).length, 1);
});

test("house styles: a dollar sign in the words is kept", () => {
  const job = { ...ad([]), brief: { headline: "Save $& $1 a week", sub: "", cta: "" } },
    code = $("houseCode")({ code: 'const WORDS = {"headline":"old"};\nfunction draw() {}' }, job);
  assert.ok(code.includes("Save $& $1 a week"));
});

test("sample mode: requests are read the way they were typed", () => {
  const keys = (t) => plain($("SampleMode.readFormats")(t).keys);
  same(keys("Make three things: an email banner, a quote card and a FAQ"), ["email", "quote", "faq"]);
  same(keys("a carousel about Monday"), ["carousel"]);
  same(keys('change the button to "Book a demo"'), []);
  const r = plain($("SampleMode.readRequest")('Static ads, 300x250 and 728x90, headline "Two hours, every time"', "static"));
  same(r.sizes, ["300x250", "728x90"]);
  assert.equal(r.head, "Two hours, every time");
});

test("sample mode: every format has copy that parses", () => {
  for (const f of plain($("FORMATS").map((x) => x.key))) {
    const text = $("SampleCopy.write")($("FMT")[f], $("normReq")({ fmt: f, brief: "plan the week on Monday" }));
    assert.ok(text.length > 60, f);
    for (const m of text.matchAll(/```json\n([\s\S]*?)```/g)) JSON.parse(m[1]);
    assert.ok(!/!(?!\[)|\u2014|\bsolutions?\b/i.test(text.replace(/```[\s\S]*?```/g, "")), `${f}: banned words or marks`);
  }
});

test("components: every one compiles", () => {
  for (const c of $("SEEDS")) assert.doesNotThrow(() => new Function(`return (${c.code})`), c.name);
});

test("three-way merge: edits to different lines both stay, and a clash is reported", () => {
  const merge = $("mergeEdits");
  assert.equal(merge("a\nb\nc", "A\nb\nc", "a\nb\nC"), "A\nb\nC");
  assert.equal(merge("a\nb\nc", "A\nB\nc", "a\nb\nC"), "A\nB\nC");
  assert.equal(merge("a\nb", "a\nb\nmine", "new\na\nb"), "new\na\nb\nmine");
  assert.equal(merge("a\nb", "a", "A\nb"), "A");
  assert.equal(merge("a\nb", "x\nb", "x\nb"), "x\nb");
  assert.equal(merge("a\nb", "x\nb", "y\nb"), null);
});

test("an edited line gives the phrase on it its new words", () => {
  const now = $("phraseNow"),
    was = "Slide 2: List every order. One place, early.";
  assert.equal(now(was, "Slide 2: Write every order. One place, early.", "List every order"), "Write every order");
  assert.equal(now(was, "Slide 2: Write every order. One place, early.", "One place, early."), "One place, early.");
  assert.equal(now(was, "Slide 2: List every single order. One place.", "List every order"), "List every single order");
  assert.equal(now(was, "Slide 2: List every order.", "not there"), null);
});

test("character counts follow an edited ad table", () => {
  const recount = $("recount"),
    table = "| Field | Copy | Chars |\n| --- | --- | --- |\n| CTA button | Book now | 10 |";
  assert.match(recount(table), /\| CTA button \| Book now \| 8 \|/);
  assert.equal(recount("| a | b | 3 |"), "| a | b | 3 |");
});

test("a picture whose copy moved on is reported as behind", () => {
  const job = ad(["Plan the week on Monday", "See a plan"], { ver: 0 });
  job.wordsSig = $("docSig")(job);
  job.versions = [{ copy: job.copy, wordsSig: job.wordsSig }];
  same($("wordGaps")(job), []);
  job.copy = job.copy.replace("See a plan", "Book a slot");
  same($("wordGaps")(job), ["square"]);
  same($("staleWords")(job), ["See a plan"]);
});

test("the first window ad is dark, so the README's light background shows", () =>
  assert.equal($("SampleDesigns") && /window: \[\s*\{ art: "\w+", ground: "(\w+)"/.exec(read("studio/sample-designs.js"))[1], "pine"));

test("designs run without network access", () => {
  const page = $("runnerDoc")("function draw() {}", []),
    csp = page.match(/Content-Security-Policy" content="([^"]+)"/)[1];
  assert.match(csp, /default-src 'none'/);
  assert.doesNotMatch(csp, /https?:|\*|connect-src/);
  assert.match(read("studio/index.html"), /content="frame-src 'none'"/);
});

test("no failure is swallowed without a word", () => {
  for (const f of require("node:fs").readdirSync(`${__dirname}/../studio`).filter((x) => x.endsWith(".js")))
    assert.doesNotMatch(read(`studio/${f}`), /catch (\(\w+\) )?\{\s*\}/, f);
});

test("copy tables keep a pipe in the words", () => {
  const table = (w) => `| Field | Copy | Chars |\n| --- | --- | --- |\n| Headline | ${w} | 99 |\n| CTA button | See a plan | 10 |`,
    head = "Plan Monday | Deliver all week";
  for (const w of ["Plan Monday \\| Deliver all week", head]) {
    const job = ad([], { copy: table(w) });
    $("tableWords")(job);
    assert.equal(job.brief.headline, head);
    assert.equal(job.brief.cta, "See a plan");
    assert.match($("recount")(job.copy), /\| Headline \| Plan Monday \\\| Deliver all week \| 30 \|/);
  }
  assert.match($("md")(table("A \\| B")), /<td>A \| B<\/td><td>99<\/td>/);
});

test("word swaps change whole words and never a table's field names", () => {
  const swap = (...a) => plain($("swapWords")(...a));
  const table = "| Field | Copy | Chars |\n| --- | --- | --- |\n| Headline | See a headline today | 20 |";
  assert.match(swap(table, "a", "one").text, /\| Headline \| See one headline today \|/);
  assert.match(swap(table, "headline", "plan").text, /\| Headline \| See a plan today \|/);
  assert.match(swap(table, "today", "now | later").text, /See a headline now \\\| later/);
  same(swap("Café a", "af", "x"), { text: "Café a", hit: "" });
  same(swap("Costs $5, not $50.", "$5", "$6"), { text: "Costs $6, not $50.", hit: "$5" });
});

test("sample mode: quoted copy is not a rule, but a rule can quote", async () => {
  const lesson = async (text) => {
    const out = await $("SampleMode.sampler")("", { task: "plan", data: { job: ad(["Plan the week on Monday"]), text } });
    return JSON.parse(out.text.match(/```json\n([\s\S]*?)```/)[1]).lesson.text;
  };
  assert.equal(await lesson('change the headline to "Always know when the van arrives"'), "");
  assert.equal(await lesson("headline: Never miss a delivery window again"), "");
  assert.equal(await lesson('always use "Book now" on the button'), 'Always use "Book now" on the button.');
});
