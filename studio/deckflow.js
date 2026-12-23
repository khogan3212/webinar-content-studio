/* The deck pipeline: slide text to a plan, pictures for the slides that need one, and a check of every finished slide. */

function docCopy(job) {
  let n = 0;
  return String(job.copy || "")
    .split("\n")
    .map((l) => {
      const m = l.match(/^\s*(?:\*\*)?VISUAL:(?:\*\*)?\s*(.+)$/i);
      return m ? `[FIGURE ${++n}: ${m[1].trim()}]` : l;
    })
    .join("\n");
}

const deckPlain = (t) =>
  String(t)
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/\*\*|__|`/g, "")
    .replace(/(^|\s)[*_](\S[^*_]*)[*_](?=\W|$)/g, "$1$2")
    .trim();

function deckSlides(job) {
  const out = [];
  let s = null,
    inNotes = false,
    fig = 0;
  const plain = deckPlain;
  for (const l of String(job.copy || "").split("\n")) {
    let m = l.match(/^#{1,4}\s+(?:\*\*)?Slide\s+\d+\s*[:.\-–]?\s*(.*)$/i);
    if (m) {
      s = { title: plain(m[1]), items: [], notes: [], fig: -1 };
      out.push(s);
      inNotes = false;
      continue;
    }
    if ((m = l.match(/^\s*(?:\*\*)?VISUAL:(?:\*\*)?\s*(.+)$/i))) {
      if (s && s.fig < 0) s.fig = fig;
      fig++;
      inNotes = false;
      continue;
    }
    if (!s) continue;
    if ((m = l.match(/^\s*(?:\*\*)?Speaker notes?:(?:\*\*)?\s*(.*)$/i))) {
      inNotes = true;
      if (m[1].trim()) s.notes.push(plain(m[1]));
      continue;
    }
    if (!l.trim() || /^\s*(---+|\*\*\*+)\s*$/.test(l)) continue;
    if (inNotes) {
      s.notes.push(plain(l));
      continue;
    }
    const t = plain(
      l
        .replace(/^\s*(?:[-*•]|\d+[.)])\s+/, "")
        .replace(/^#{1,4}\s+/, "")
        .replace(/^>\s*/, ""),
    );
    if (t) s.items.push(t);
  }
  const url = /^https?:\/\//.test(job.req?.url || "") ? job.req.url : "",
    plan = deckPlanOf(job);
  return out.map((s, i) => {
    const end = i === out.length - 1 && i > 0;
    let cta = end ? String(job.brief?.cta || job.req?.cta || "").trim() : "",
      link = end ? url : "";
    if (end) {
      const k = s.items.findIndex((t) => /^[^:]{0,40}:?\s*https?:\/\/\S+$/.test(t));
      if (k >= 0) {
        link = s.items[k].match(/https?:\/\/\S+$/)[0];
        cta = s.items[k].slice(0, -link.length).replace(/[\s:]+$/, "") || cta;
        s.items.splice(k, 1);
      }
    }
    return { ...s, n: i + 1, notes: s.notes.join("\n"), dark: i === 0 || end, cta, url: link, plan: plan[i] || null };
  });
}

const deckChunks = (md) => {
  const L = String(md || "")
    .replace(/\r/g, "")
    .split(/^(?=#{2,4}\s+Slide\s*\d)/m);
  return /^#{2,4}\s+Slide/.test(L[0]) ? ["", ...L] : L;
};

const deckEdge = (L, i) => i === 0 || (i === L.length - 1 && i > 0);

const deckKey = (job, s, edge) =>
  hashStr(
    [wordKey([s.title, ...s.items, s.cta].join(" ")), s.fig >= 0 ? job.figs[s.fig]?.desc || "" : "", edge ? "edge" : ""].join(
      "\n",
    ),
  );

function deckPlanFix(s, p, i, n, edge) {
  const q = { ...(p || {}) },
    len = s.items.join(" ").length,
    stat = String(q.number || "").trim(),
    K = deckCols(s.items),
    said = ` ${wordKey([s.title, ...s.items].join(" "))} `;
  if (!DECK_LAY[q.layout]) q.layout = "side";
  if (q.layout === "number" && !(stat && stat.length <= 9 && /\d/.test(stat) && `${s.title} ${s.items.join(" ")}`.includes(stat)))
    q.layout = "side";
  if (
    q.layout === "columns" &&
    (s.cta || K.cols.length < 2 || K.cols.length > 4 || K.cols.some((x) => (x.name + x.rest).length > 95) || K.sub.length > 95)
  )
    q.layout = "side";
  if (q.layout === "band" && (s.cta || s.items.length > 2 || len > 150)) q.layout = "side";
  if (s.cta && q.layout === "number") q.layout = "side";
  q.ground = edge ? "pine" : DECK_GROUND[q.ground] && q.ground !== "pine" ? q.ground : "white";
  q.panel = edge || !["side", "flip", "number"].includes(q.layout) ? q.ground : DECK_GROUND[q.panel] ? q.panel : "chalk";
  q.accent =
    q.accent && s.title.toLowerCase().includes(String(q.accent).toLowerCase()) && String(q.accent).split(/\s+/).length <= 3
      ? String(q.accent)
      : "";
  q.number = q.layout === "number" ? stat : "";
  q.caption =
    q.layout === "number" &&
    wordKey(q.caption || "") &&
    said.includes(` ${wordKey(q.caption)} `) &&
    String(q.caption).length <= 70
      ? String(q.caption).trim()
      : "";
  q.picture = String(q.picture || "").slice(0, 700);
  return {
    layout: q.layout,
    ground: q.ground,
    panel: q.panel,
    accent: q.accent,
    number: q.number,
    caption: q.caption,
    picture: q.picture,
  };
}

const deckPlanOf = (job) => job.deckPlan?.slides || [];

const deckPlanSet = (job, i, p) => {
  job.deckPlan = { slides: deckPlanOf(job).map((x, j) => (j === i ? p : x)), at: Date.now() };
};

const deckSig = (p) =>
  p && DECK_LAY[p.layout] ? [DECK_LAY[p.layout].size, p.layout === "flip" ? "flip" : "", p.panel].join("|") : "";

function deckSlot(job, i) {
  const L = deckSlides(job),
    at = L.findIndex((s) => s.fig === i);
  return { at, n: L.length, s: L[at], p: at < 0 ? null : L[at].plan };
}

const deckPicSize = (job, i) => DECK_LAY[deckSlot(job, i).p?.layout]?.size || DECK_PIC_SIZE;

function deckPicOk(job, i) {
  const G = job.groups["fig" + i],
    p = deckSlot(job, i).p;
  return (
    !p || !!(G?.prog && G.slideFor === deckSig(p) && G.figDesc === job.figs[i]?.desc && G.sizes?.[0] === DECK_LAY[p.layout].size)
  );
}

function deckBrief(job, i) {
  const { at, n, s, p } = deckSlot(job, i);
  if (!p)
    return `- THE GROUND FOR THIS SLIDE: ${at === 0 || (at > 0 && at === n - 1) ? `${DECK_GROUND.pine}, because the whole slide is that pine` : DECK_GROUND.white}.`;
  const [, , bw, bh] = DECK_LAY[p.layout].box,
    [W] = DECK_LAY[p.layout].size.split("x").map(Number),
    k = W / bw,
    cols = p.layout === "columns" ? deckCols(s.items).cols : null;
  const where = {
    side: "It fills the right side of the slide, from top to bottom and out to the right edge.",
    flip: "It fills the left side of the slide, from top to bottom and out to the left edge.",
    number: `It sits under a very big "${p.number}" that is already on the slide, so never draw that number. It runs off the right and bottom edges of the slide.`,
    band: "It runs across the whole width of the slide and down to the bottom edge, under the title.",
    columns:
      cols &&
      `It runs across the whole width of the slide between the title and ${cols.length} columns of text. Draw ${cols.length} equal parts of one picture, joined so they read as one thing from left to right. The parts are centred at ${
        cols.map((_, k2) => Math.round((44 + ((632 - 24 * (cols.length - 1)) / cols.length) * (k2 + 0.5) + 24 * k2) / 7.2) + "%").join(", ")
      } of the width, and part by part they show: ${cols.map((x) => x.name || x.rest).join("; ")}. No words at all in this picture: the words are real text right under each part.`,
  }[p.layout];
  const edges = {
    side: "the top, right and bottom are the slide's own edges; the left is where the words start.",
    flip: "the top, left and bottom are the slide's own edges; the right is where the words start.",
    number: "the right and bottom are the slide's own edges; the top is under the big number and the left is the panel's edge.",
    band: "the left, right and bottom are the slide's own edges; the top is only the edge of the picture's box, under the title.",
    columns: "the left and right are the slide's own edges; the top and bottom are only the edges of the picture's box.",
  }[p.layout];
  return `- WHERE THIS PICTURE GOES: slide ${at + 1} of ${n}, "${s.title}". ${where} On the slide it is ${bw} by ${bh} points, drawn here at ${k} pixels to the point.
- THE GROUND FOR THIS SLIDE: ${DECK_GROUND[p.panel]}, to every edge.${
  p.panel === p.ground
    ? " The slide around it is the same colour, so there is no visible edge: never draw a frame or a card behind it."
    : ""
}
- LABELS: ${
  p.layout === "columns"
    ? "none"
    : `${Math.round(14 * k)} to ${Math.round(20 * k)} pixels tall. The labels quoted in the direction are the only ones allowed, in their exact wording even where the plan words them differently. Use the ones the picture needs, four at most, and leave the rest out${
      p.number
        ? `. Never the number ${p.number}: it is already on the slide`
        : ""
    }`
}.
- EDGES: ${edges} Anything cut off at another edge looks sliced in mid air, so keep it clear of those. No safe margin is needed at the slide's own edges.
${p.picture ? `- THE PLAN FOR THIS PICTURE: ${p.picture}\n` : ""}- THE OTHER SLIDES, so this one belongs with them and doesn't repeat them: ${deckPlanOf(
    job,
  )
    .map((x, j) => (j === at ? "" : `${j + 1}. ${String(x.picture || "").slice(0, 220) || x.layout}`))
    .filter(Boolean)
    .join(" / ")}`;
}

const deckJson = (t) => {
  const jf = lastFence(t, ["json", ""]);
  return parseJSON(jf ? jf.body : t) || parseJSON((String(t).match(/\{[\s\S]*\}/) || [""])[0]);
};

function remapFigs(job, was) {
  const used = new Set(),
    from = job.figs.map((x) => {
      const k = was.findIndex((y, n) => !used.has(n) && y.desc === x.desc);
      if (k >= 0) used.add(k);
      return k;
    });
  const re = (o) =>
    o &&
    Object.fromEntries(
      Object.entries(o).flatMap(([q, v]) => {
        const m = q.match(/^fig(\d+)\|(.*)$/);
        if (!m) return [[q, v]];
        const j = from.indexOf(Number(m[1]));
        return j < 0 ? [] : [[`fig${j}|${m[2]}`, v]];
      }),
    );
  const G0 = job.groups,
    out = Object.fromEntries(Object.entries(G0).filter(([g]) => !g.startsWith("fig")));
  from.forEach((k, j) => {
    const G = k >= 0 && G0["fig" + k];
    if (!G) return;
    if (k !== j) {
      G.imgs = re(G.imgs);
      G.his = re(G.his);
    }
    out["fig" + j] = G;
  });
  for (const [g, G] of Object.entries(G0)) if (g.startsWith("fig") && !Object.values(out).includes(G)) G.prog?.kill?.();
  for (const f of ["blobs", "urls", "lo", "his"]) if (job[f]) job[f] = re(job[f]);
  job.groups = out;
}

async function deckPrep(job, redo) {
  let D = deckSlides(job);
  const n = D.length;
  if (!n) return;
  const edge = (i) => deckEdge(D, i),
    old = deckPlanOf(job),
    keep = D.map((s, i) => (redo ? null : old.find((p) => p.for === deckKey(job, s, edge(i))) || null)),
    need = D.map((s, i) => i).filter((i) => !keep[i] || D[i].fig < 0);
  let next = keep.slice();
  const plain = (s, i) => ({
    layout:
      deckCols(s.items).cols.every((x) => x.name) && s.items.length > 1
        ? "columns"
        : deckStat(s) && !edge(i)
          ? "number"
          : i % 3 === 2
            ? "flip"
            : "side",
    number: deckStat(s),
    ground: "white",
    panel: ["chalk", "pine", "white"][i % 3],
  });
  if (need.length && sample) {
    job.chartNow = "Planning the whole deck";
    paint();
    const f = FMT[job.fmt],
      lessons = lessonsList(f),
      prompt = `You are Northwind's presentation designer. Plan the slides of one deck so that it looks designed as a whole: each slide laid out for its own idea, one thing that stands out on each, and pictures that show the point at a glance from the back of a room.
${lessons ? `# LESSONS THE TEAM HAS TAUGHT THE STUDIO\n${lessons}\n` : ""}# BRAND VISUAL IDENTITY
${String(BRAND.visual || "").slice(0, 1600)}
${SLIDE_LOOK}
# LAYOUTS
${Object.entries(DECK_LAY)
  .map(([k, v]) => `- ${k}: ${v.use}`)
  .join("\n")}
Pick each layout for what the slide says: steps, stages, options and "good, better, best" go in columns; a slide that turns on one number gets "number"; a progression or a wide scene gets "band". Never the same layout three times in a row, and use at least three layouts in a deck of five slides or more when the copy allows it. A slide with a button uses side or flip.
# THE SLIDES (the words are approved: never change them)
${JSON.stringify(
  D.map((s, i) => ({
    n: i + 1,
    title: s.title,
    points: s.items,
    ...(s.cta ? { button: s.cta } : {}),
    notes: s.notes.slice(0, 500),
    picture_direction: s.fig >= 0 ? job.figs[s.fig]?.desc || "" : "(none yet: write one)",
    ...(keep[i] || (old[i] && !redo)
      ? { plan_now: (({ layout, ground, panel, picture }) => ({ layout, ground, panel, picture }))(keep[i] || old[i]) }
      : {}),
  })),
  null,
  1,
)}
${
  need.length < n
    ? `Plan only slide${need.length > 1 ? "s" : ""} ${need.map((i) => i + 1).join(", ")}; the others are done and stay as they are. Keep plan_now for a slide unless its new words need something else.`
    : redo && old.length ? `The team wants a different look from the last plan: ${old.map((p, i) => `${i + 1} ${p.layout}: ${String(p.picture || "").slice(0, 90)}`).join(" / ")}.` : ""
}
# FOR EACH SLIDE
- layout: one of ${Object.keys(DECK_LAY).join(", ")}.
- ground: the slide's own colour, "white" or "chalk" (the first and last slides are pine, picture included, whatever you say, so nothing in those two pictures is pine). panel: the colour behind the picture, "white", "chalk" or "pine" (band and columns always use the slide's ground). Give the deck a rhythm of light and dark.
- accent: on a pine slide, one to three words copied from the title that turn apricot, or "".
- number and caption: only for "number". number is copied exactly from the slide's words; caption sits on its own under the number and says what it measures: up to nine words copied in a row from the slide's title or points that make sense there ("orders on the plan"), or "".
- picture: what to draw, in under 70 words. Follow picture_direction and stage it for this layout: the few big shapes, what is large, what runs off an edge, where the one apricot thing is. Amounts to scale, only numbers from the slide. Say no colour that would vanish on its panel. For labels use words quoted in picture_direction or visual exactly as they are written there, four at most. A columns picture has no words in it at all: the names are real text under each part. Each slide's picture is a different kind of thing from its neighbours'.
- visual: only where picture_direction is "(none yet: write one)": that direction in one or two sentences, with any label inside the picture in quotes (up to four, one to three words each, words from the slide). Otherwise "".
Answer with JSON only: {"slides":[{"n":1,"layout":"","ground":"","panel":"","accent":"","number":"","caption":"","picture":"","visual":""}]}`;
    let v = null;
    try {
      v = deckJson(await askTwice(prompt, { task: "deckplan", data: { slides: D } }, (t) => !!deckJson(t)?.slides));
    } catch (e) {
      if (e?.code === "not_granted") throw e;
    }
    const got = (i) => (v?.slides || []).find((x) => Number(x.n) === i + 1) || null;

    const lines = {};
    D.forEach((s, i) => {
      const t = String(got(i)?.visual || got(i)?.picture || "")
        .replace(/\s+/g, " ")
        .replace(/\|/g, "/")
        .trim();
      if (s.fig < 0 && t) lines[i] = t;
    });
    if (Object.keys(lines).length) {
      const copy = deckChunks(job.copy)
          .map((t, k) => (lines[k - 1] ? `${t.trimEnd()}\n\nVISUAL: ${lines[k - 1]}\n\n` : t))
          .join(""),
        was = job.figs;
      const J = { ...job, copy, figs: figsOf(copy) };
      if (deckSlides(J).length === n) {
        job.copy = copy;
        job.figs = J.figs;
        remapFigs(job, was);
        D = deckSlides(job);
      }
    }
    next = D.map((s, i) =>
      keep[i] ? keep[i] : deckPlanFix(s, got(i) || (old[i] && !redo ? old[i] : plain(s, i)), i, n, edge(i)),
    );
    if (!redo)
      next.forEach((p, i) => {
        if (
          i > 1 &&
          !keep[i] &&
          ["side", "flip"].includes(p.layout) &&
          next[i - 1].layout === p.layout &&
          next[i - 2].layout === p.layout
        )
          p.layout = p.layout === "side" ? "flip" : "side";
      });
  } else next = D.map((s, i) => keep[i] || deckPlanFix(s, old[i] || plain(s, i), i, n, edge(i)));
  const slides = next.map((p, i) => ({ ...p, for: deckKey(job, D[i], edge(i)) }));
  if (JSON.stringify(slides) !== JSON.stringify(old)) job.deckPlan = { slides, at: Date.now() };
}

async function deckRedraw(job, i, fresh, note) {
  for (const k of ["urls", "blobs", "his"]) job[k] ||= {};
  const g = "fig" + i,
    f = FMT[job.fmt],
    J = { ...job, brief: { ...job.brief, headline: "", sub: "", cta: "", points: [] }, fig: job.figs[i].desc, figN: i };
  J.groups = job.groups;
  J.steps = job.steps;
  try {
    if (fresh || !job.groups[g]?.code) {
      job.groups[g]?.prog?.kill?.();
      job.groups[g] = { sizes: [deckPicSize(job, i)], figDesc: job.figs[i].desc };
      if (!(await design(J, g, null))) return false;
      await critique(J, g);
      await holdWords(J, g);
    } else {
      const G = job.groups[g],
        shot = await shotOf(job, g),
        s = step(job, `Fixing the picture on slide ${deckSlot(job, i).at + 1}`);
      let code = null;
      const prompt = `${
        designPrompt(f, job.req, J, g, null, true).replace(/# MAKE IT NEW[\s\S]*?(?=# HOW YOU DRAW)/, "")
      }\n\n# THE CURRENT PROGRAM (attached: its render)\n\`\`\`js\n${G.code}\n\`\`\`\n\n# CHANGE FROM THE CHECK OF THE FINISHED SLIDE\n${note}\nKeep everything it doesn't ask to change.\n\n# ANSWER AS A PATCH\nDon't repeat the whole program. Answer with one \`\`\`js block holding only the top-level functions and consts you change or add, each one complete from its first line (\`function name(\` or \`const NAME =\` at the start of the line) to its end. Anything you leave out stays as it is. Start the block with an updated // CONCEPT: line if the idea changed.`;
      for (let n = 0; n < 2 && !code; n++)
        try {
          const out = await ask(prompt, {
              images: shot ? [shot] : [],
              tier: "default",
              task: "patch",
              data: { job: J, g, text: note, code: G.code },
            }),
            pf = lastFence(out, ["js", "javascript", ""]),
            nx = pf && applyPatch(G.code, pf.body);
          if (nx) {
            await loadProg(nx).then((p) => p.kill?.());
            code = nx;
          }
        } catch (e) {
          if (STOP_CODES.includes(e?.code)) throw e;
        }
      if (!code) {
        done(s, "fail", `The picture on slide ${deckSlot(job, i).at + 1} couldn't be fixed, so it stays`);
        return false;
      }
      const p = await loadProg(code);
      G.prog?.kill();
      Object.assign(G, { prog: p, code, concept: (code.match(/CONCEPT:\s*(.+)/) || [])[1]?.trim() || G.concept, crit: null });
      await renderGroup(J, g, true);
      done(s, "done", `Fixed the picture on slide ${deckSlot(job, i).at + 1}`);
    }
    job.groups[g].slideFor = deckSig(deckSlot(job, i).p);
    return true;
  } catch (e) {
    if (STOP_CODES.includes(e?.code)) throw e;
    return false;
  }
}

async function deckBack(job, at, kept) {
  deckPlanSet(job, at, kept.plan);
  for (const k of ["urls", "blobs", "his"]) job[k] ||= {};
  const g = "fig" + kept.fig,
    G = (job.groups[g] ||= {});
  Object.assign(G, { sizes: kept.sizes, figDesc: kept.figDesc, slideFor: kept.slideFor, crit: kept.crit });
  const J = { ...job, fig: kept.figDesc, figN: kept.fig };
  await keepDesign(J, g, { code: kept.code, concept: kept.concept });
}

const deckBlob = async (job, s) => {
  if (s.fig < 0) return null;
  const it = job.groups["fig" + s.fig]?.prog && itemsOf(job, "fig" + s.fig)[0];
  return it ? await blobOf(job, key(it)) : null;
};

async function deckReview(job, logos) {
  if (!sample || !canImages) return { checked: false };
  let scores = null,
    seen = null,
    before = {};
  for (let round = 0; round < 3; round++) {
    job.chartNow = round ? "Checking the fixes" : "Checking every finished slide";
    paint();
    const D = deckSlides(job),
      n = D.length,
      idx = seen || D.map((_, i) => i),
      pf = [];
    for (const i of idx) pf.push(await deckProof(D[i], i, await deckBlob(job, D[i]), logos));
    let v = null;
    try {
      v = deckJson(
        await ask(
          `You are a senior presentation designer checking a finished Northwind deck before it is presented. Attached: the finished slides, four to a sheet, left to right then top to bottom: slide${idx.length > 1 ? "s" : ""} ${idx.map((i) => i + 1).join(", ")} of ${n}. Each is 16:9 and will be shown full screen.
${SLIDE_LOOK}
# THE SLIDES
${JSON.stringify(
  idx.map((i, k) => ({
    n: i + 1,
    title: D[i].title,
    points: D[i].items,
    layout: D[i].plan?.layout,
    picture_plan: D[i].plan?.picture || "",
    ...(pf[k].warn ? { measured_problem: pf[k].warn } : {}),
    ...(before[i] ? { just_changed: before[i].ask } : {}),
  })),
  null,
  1,
)}
Judge each whole slide, words and picture together: does it say its point at a glance, does one thing stand out, does the picture fill its place and match the slide's colour, is it drawn to scale, are labels readable, is anything cut off, touching, repeated or empty, and does the deck vary from slide to slide? The words are approved and can't change.
For a slide under 8, give one fix: "picture" (what to change in the picture, as an instruction to its designer) or "layout" (one of ${Object.keys(DECK_LAY).join(", ")}, only when the layout is the problem). Leave both empty when it is good.
Answer with a \`\`\`json block only: {"slides":[{"n":1,"score":<1-10>,"issues":["short"],"picture":"","layout":""}]}`,
          { images: await deckSheets(pf.map((p) => p.cv)), task: "deckreview" },
        ),
      );
    } catch (e) {
      if (e?.code === "cancelled") throw e;
      console.warn("The slide check didn't come back:", e);
    }
    if (!v?.slides) break;
    scores ||= {};
    const back = [];
    for (const i of idx) {
      const r = v.slides.find((x) => Number(x.n) === i + 1);
      if (!r) continue;
      const sc = Number(r.score) || 0;
      if (before[i] && sc < before[i].score) back.push(i);
      else scores[i] = { score: sc, issues: (r.issues || []).map(String).slice(0, 4) };
    }
    for (const i of back) await deckBack(job, i, before[i]);
    if (round === 2) break;
    const fix = idx
      .filter((i) => !back.includes(i) && scores[i]?.score < 8 && D[i].fig >= 0)
      .map((i) => ({ i, r: v.slides.find((x) => Number(x.n) === i + 1) }))
      .filter((x) => String(x.r?.picture || "").trim() || (DECK_LAY[x.r?.layout] && x.r.layout !== D[x.i].plan?.layout));
    if (!fix.length) break;
    before = {};
    let made = 0;
    job.chartNow = `Fixing ${fix.length} slide${fix.length > 1 ? "s" : ""}`;
    paint();
    await pool(fix, 2, async ({ i, r }) => {
      const s = D[i],
        want = String(r.picture || "").trim(),
        lay =
          DECK_LAY[r.layout] && r.layout !== s.plan?.layout
            ? deckPlanFix(s, { ...s.plan, layout: r.layout, number: s.plan?.number || deckStat(s) }, i, n, deckEdge(D, i))
            : null,
        moved = !!lay && lay.layout !== s.plan?.layout;
      if (!moved && !want) return;
      const G = job.groups["fig" + s.fig] || {};
      const kept = {
        score: scores[i].score,
        plan: s.plan,
        fig: s.fig,
        figDesc: G.figDesc || job.figs[s.fig]?.desc || "",
        sizes: G.sizes,
        code: G.code,
        concept: G.concept,
        crit: G.crit || null,
        slideFor: G.slideFor,
        ask: want || `layout ${r.layout}`,
      };
      if (moved)
        deckPlanSet(job, i, { ...lay, for: s.plan.for, picture: [lay.picture, want].filter(Boolean).join(" ").slice(0, 700) });
      if (await deckRedraw(job, s.fig, moved, want)) before[i] = kept;
      else if (kept.code) await deckBack(job, i, kept);
      else deckPlanSet(job, i, kept.plan);
      job.chartNow = `Fixing ${fix.length} slide${fix.length > 1 ? "s" : ""}, ${++made} done`;
      paint();
    });
    seen = Object.keys(before).map(Number);
    if (!seen.length) break;
  }
  return { scores, checked: !!scores };
}

const deckWords = (t) =>
    String(t)
      .split(/\s+/)
      .filter((w) => /[\p{L}\p{N}]/u.test(w)).length,
  deckLine = (l) => /^\s*[-*]\s+\S/.test(l) && !/https?:\/\//.test(l);

const deckBullets = (t) => {
  const at = t.search(/^[#\s*]*(?:Speaker )?notes?\s*:?\**\s*:?/im);
  return (at < 0 ? t : t.slice(0, at))
    .split("\n")
    .filter(deckLine)
    .map((l) => l.replace(/^\s*[-*]\s+/, "").trim());
};

const deckTitle = (t) => (t.match(/^#{2,4}\s+Slide\s*\d+\s*[:.–-]?\s*(.*)$/m) || ["", ""])[1].replace(/\*/g, "").trim();

const deckOver = (t) => {
  const b = deckBullets(t);
  return b.length > 4 || b.some((x) => deckWords(deckPlain(x)) > 10) || deckWords(deckTitle(t)) > 9;
};

const deckSaid = (t) => hashStr([deckTitle(t), ...deckBullets(t)].join("|")),
  deckAsks = (job, t) => deckOver(t) && !(job.longOk || []).includes(deckSaid(t));

const deckLong = (job) =>
  job.fmt === "deck" &&
  deckChunks(job.copy)
    .slice(1)
    .some((t) => deckAsks(job, t));

const deckAsk = (job) => {
  const t = job.fmt === "deck" && job.tighten;
  return t && t.of === hashStr(job.copy || "") && t.slides?.length ? t : null;
};

function deckPut(chunk, v) {
  const L = chunk.split("\n"),
    at = L.findIndex((l) => /^[#\s*]*(?:Speaker )?notes?\s*:?\**\s*:?/i.test(l)),
    end = at < 0 ? L.length : at,
    out = [];
  let put = false;
  L.forEach((l, k) => {
    if (/^#{2,4}\s+Slide\s*\d/.test(l) && v.title)
      l = l.replace(/^(#{2,4}\s+Slide\s*\d+\s*[:.–-]?\s*).*$/, (_, a) => a + v.title);
    if (k < end && deckLine(l)) {
      if (!put) {
        put = true;
        out.push(...v.bullets.map((b) => "- " + b));
      }
      return;
    }
    out.push(l);
  });
  if (v.notes && at >= 0) {
    let q = out.findIndex((l) => /^[#\s*]*(?:Speaker )?notes?\s*:?\**\s*:?/i.test(l)),
      z = q;
    for (let k = q + 1; k < out.length && !/^\W*(VISUAL|VIDEO|AUDIO)\b|^#/.test(out[k]); k++) if (out[k].trim()) z = k;
    out[z] = `${out[z].trimEnd()} ${v.notes}`;
  }
  return out.join("\n");
}

async function deckTighten(job) {
  const body = job.copy,
    P = deckChunks(body),
    need = P.map((t, k) => k).filter((k) => k && deckAsks(job, P[k]));
  if (!need.length) return false;
  const nums = (t) => (String(t).match(/\d[\d,.]*/g) || []).map((x) => x.replace(/[.,]+$/, "")),
    q = (fix) =>
      askTwice(
        `You are Northwind's presentation writer.
${kitText(FMT[job.fmt], false, job.req)}
# TASK: these slides have too many words to read from the back of a room. Shorten what is on the slide; the speaker says the rest.
${need
  .map(
    (k) =>
      `## Slide ${k}\nTitle: ${deckTitle(P[k])}\nBullets:\n${deckBullets(P[k])
        .map((b) => "- " + b)
        .join(
          "\n",
        )}\nSpeaker notes: ${P[k].match(/^[#\s*]*(?:Speaker )?notes?\s*:?\**\s*:?\s*([\s\S]*?)(?=^\W*VISUAL\b|(?![\s\S]))/im)?.[1]?.trim() || ""}`,
  )
  .join("\n\n")}
# RULES
- Two or three bullets, each at most 9 words, in the slide's own words wherever they work. Up to four only when they are steps or options.
- Steps, stages or options start with their one or two word name and a colon ("Monday: put every order on the plan"), so they can sit side by side.
- Keep the title unless it is over 8 words. Keep every number that is the point of the slide, exactly as written. Add no fact, number, name or claim that isn't on that slide.
- notes: one or two sentences for the speaker with any fact you took off the slide that the speaker notes don't already say, or "".
- No em dashes.${fix}
Answer with JSON only: {"slides":[{"n":<slide number>,"title":"","bullets":["",""],"notes":""}]}`,
        { task: "tighten" },
        (t) => !!deckJson(t)?.slides,
      );
  const read = (v) => {
    const bad = [],
      slides = need.map((k) => {
        const r = (v?.slides || []).find((x) => Number(x.n) === k);
        if (!r) {
          bad.push(`slide ${k} is missing`);
          return null;
        }
        const clean = (t) =>
            String(t || "")
              .replace(/\s+/g, " ")
              .replace(/\s*—\s*/g, ", ")
              .replace(/^[-*]\s+/, "")
              .trim(),
          o = {
            n: k,
            no: Number((P[k].match(/^#{2,4}\s+Slide\s*(\d+)/m) || [0, k])[1]),
            title: clean(r.title) || deckTitle(P[k]),
            bullets: (r.bullets || []).map(clean).filter(Boolean).slice(0, 4),
            notes: clean(r.notes),
          };
        if (!o.bullets.length) bad.push(`slide ${k} has no bullets`);
        o.bullets.forEach((b) => {
          if (deckWords(b) > 11) bad.push(`slide ${k}: "${b}" is over 9 words`);
        });
        const have = nums(P[k]);
        nums([o.title, ...o.bullets, o.notes].join(" ")).forEach((x) => {
          if (!have.includes(x)) bad.push(`slide ${k}: ${x} isn't on that slide`);
        });
        return o;
      });
    return { slides: slides.filter(Boolean), bad };
  };
  let r = read(deckJson(await q("")));
  if (r.bad.length) r = read(deckJson(await q(`\nYOUR LAST ANSWER HAD PROBLEMS, fix them: ${r.bad.slice(0, 10).join("; ")}.`)));
  if (r.bad.length)
    throw ownErr(
      "Couldn't shorten the slides without losing something. Try again, or shorten the long bullets yourself",
      "revise",
    );
  job.tighten = {
    of: hashStr(body),
    at: Date.now(),
    slides: r.slides.map((o) => ({ ...o, was: { title: deckTitle(P[o.n]), bullets: deckBullets(P[o.n]).map(deckPlain) } })),
  };
  await persist(job);
  return true;
}

async function deckAnswer(job, yes) {
  const t = deckAsk(job);
  if (!t || job.busy) return paint();
  if (yes) {
    const was = job.figs;
    job.copy = deckChunks(job.copy)
      .map((x, k) => {
        const v = t.slides.find((o) => o.n === k);
        return v ? deckPut(x, v) : x;
      })
      .join("");
    job.figs = figsOf(job.copy);
    remapFigs(job, was);
    snapshot(job, "Shorter words on the slides");
  } else job.longOk = [...(job.longOk || []), ...t.slides.map((o) => deckSaid(deckChunks(job.copy)[o.n]))].slice(-60);
  job.tighten = null;
  paint();
  await persist(job);
  await deckDownload(job);
}

const deckAskHtml = (t) =>
  `<div class="note col decktight"><div class="row"><b style="flex:1;min-width:220px">Some slides have too many words. Use this shorter copy?</b><button class="btn go" data-act="deckyes">Use it and build</button><button class="btn ghost" data-act="deckno">Keep my words and build</button></div><div class="dktable">${
    t.slides.map((o) => `<div class="dkrow"><span class="dkn">Slide ${Number(o.no || o.n)}</span><div class="dkold">${
      o.was.title !== o.title
        ? `<p><b>${esc(o.was.title)}</b></p>`
        : ""
    }<ul>${o.was.bullets.map((b) => `<li>${esc(b)}</li>`).join("")}</ul></div><div><p><b>${esc(o.title)}</b></p><ul>${o.bullets.map((b) => `<li>${esc(b)}</li>`).join("")}</ul>${
      o.notes
        ? `<p class="dkadd">Added to the speaker notes: ${esc(o.notes)}</p>`
        : ""
    }</div></div>`).join("")
  }</div></div>`;

function deckLogoDraw(x, kind, X, Y, height) {
  const L = LOGO_ENV[kind],
    k = height / L.vb[3];
  x.save();
  x.translate(X, Y);
  x.scale(k, k);
  x.translate(-L.vb[0], -L.vb[1]);
  for (const p of L.paths) {
    x.fillStyle = p.fill;
    x.fill(new Path2D(p.d), p.rule);
  }
  x.restore();
  return L.vb[2] * k;
}

const deckLogos = async () => ({ white: await deckLogo("white", deckLogoDraw), color: await deckLogo("color", deckLogoDraw) });

async function deckFor(job, logos) {
  const L = deckSlides(job);
  if (!L.length) throw new Error("this copy has no slides to lay out yet");
  const blobs = [];
  for (const [i, s] of L.entries()) {
    if (s.fig < 0) {
      blobs.push(null);
      continue;
    }
    const b = await deckBlob(job, s);
    if (!b) throw new Error(`the picture for slide ${i + 1} isn't ready`);
    blobs.push({
      blob: b,
      alt: String(job.figs[s.fig]?.desc || "")
        .replace(/["“”]/g, "")
        .slice(0, 280),
    });
  }
  return deckFile(L, blobs, logos || (await deckLogos()), job.title || "Slides", 30e6);
}

// True when every picture is drawn for the slide it's on, so the file can be put together as it is.
const deckReady = async (job) => {
  if (deckAsk(job) || chartsLeft(job) || job.figs.some((_, i) => !deckPicOk(job, i))) return false;
  for (const s of deckSlides(job)) if (s.fig >= 0 && !(await deckBlob(job, s))) return false;
  return true;
};

// Draws and checks whatever the slides still need, then puts the file together. Answers with {file, checked}, {wait: true}
// when the page has a question for the person first, or {why} when it couldn't be made.
async function deckMake(job) {
  const phase = (text) => {
    job.busy = !!text;
    job.busyAt = text ? Date.now() : 0;
    job.chartNow = text;
    paint();
  };
  if (job.busy) return { wait: true };
  try {
    if (deckAsk(job)) {
      toast("Choose which words to use on the slides first.");
      return { wait: true };
    }
    if (sample && !sample.offline && deckLong(job)) {
      phase("Shortening the words on the slides");
      if (await deckTighten(job)) return { wait: true };
    }
    phase("Planning the slides");
    await deckPrep(job);
    phase("");
    await designFigures(job, true);
    const left = job.figs.filter((_, i) => !job.groups["fig" + i]?.prog || !deckPicOk(job, i)).length;
    if (left)
      return {
        why: `${left} of its ${job.figs.length} pictures ${left > 1 ? "aren't" : "isn't"} made yet${job.figErr ? ` (${job.figErr.replace(/\.$/, "")})` : ""}`,
      };
    phase("Putting the slides together");
    const logos = await deckLogos();
    let checked = { checked: false };
    try {
      checked = await deckReview(job, logos);
    } catch (e) {
      if (e?.code === "cancelled") throw e;
      console.warn("The finished slides weren't checked:", e);
    }
    phase("Putting the slides together");
    const file = await deckFor(job, logos);
    job.deckCheck = {
      at: Date.now(),
      of: hashStr(job.copy || ""),
      checked: !!checked.checked,
      scores: checked.scores ? deckSlides(job).map((_, i) => checked.scores[i]?.score || 0) : null,
    };
    snapshot(job, checked.checked ? "Checked every slide" : "Built the slides");
    await persist(job);
    return { file, checked: !!checked.checked };
  } catch (e) {
    return { why: String(e?.message || sampleErr(e)).replace(/\.$/, "").slice(0, 140) };
  } finally {
    phase("");
  }
}

async function deckDownload(job) {
  const { file, checked, why } = await deckMake(job);
  if (why) return toast(`Couldn't make the slides: ${why}.`);
  if (!file) return;
  await save(`${slug(job.title)}.pptx`, file);
  if (checked) return;
  toast(
    sample.offline
      ? "The slides are downloaded. Look through them before you present: checking finished slides needs Claude."
      : "The slides are downloaded, but the finished slides couldn't be checked this time. Look through them, or download again to check again.",
  );
}
