/* The prompts for copy, design and critique, put together from the brand kit, the format and the standard. */

function copyShape(f, r = {}) {
  const base = `"title":"a short name for this piece","headline":"","sub":"","eyebrow":"","cta":"","points":[],"quote":{"text":"","by":""},"source":"","photo":<photo number or null>,"art":"one or two sentences: the picture and layout only, never the headline, line, button or label wording","flags":["anything a reviewer must check"]`;
  const extra =
    f.kind === "carousel"
      ? `,"slides":[{"kind":"cover|step|stat|quote|point|cta","headline":"","sub":""}]`
      : f.kind === "video"
        ? `,"scenes":[{"secs":0,"text":"words on screen","visual":"what happens"}]`
        : f.key === "thought"
          ? `,"promo":{"headline":"","sub":"","cta":"Read the article"}`
          : f.kind === "frames"
            ? `,"frames":[{"name":"","headline":"","sub":""}]`
            : "";
  return `{${base}${extra}}`;
}

function copyPrompt(f, r) {
  const photoRule =
    r.photo === "none"
      ? "Use no photo (photo: null)."
      : r.photo !== "auto"
        ? `The team chose photo ${r.photo} (${allPhotos()[r.photo]?.desc}). Set photo to ${r.photo}.`
        : f.key === "quote"
          ? "Use no photo (photo: null): a library photo beside a quote or a real person's name would read as that person."
          : `Pick a photo number from the library when a real photo makes this stronger, otherwise null. Never pick one for a piece that quotes or names a real person: the picture would read as theirs.`;
  return `You are Northwind's senior content marketer, working in the Webinar Studio. A teammate asked for one piece of content. Write it in full, ready to publish.

# BRAND KIT (follow it exactly)
${kitText(f, f.kind !== "doc", r)}

# THE REQUEST
${requestText(f, r)}

# TASK
${f.task.replace(/\{len\}/g, r.len)}

${COPY_RULES}${fitRules(f)}

${dateBlock()}

# PHOTO LIBRARY
${photoList()}
${photoRule}

${lessonsBlock(f, "the words must follow them")}
# OUTPUT
First the finished copy in GitHub-flavored Markdown (no preamble, no notes to me). Then, last, one fenced \`\`\`json block with the words for the visual:
${copyShape(f, r)}${
    COPY_TABS[f.key]?.ask
      ? `
SECTIONS: split the Markdown copy under two headings, each used once: "## ${COPY_TABS[f.key].image}" for every word that appears in the ${
  COPY_TABS[f.key].image === "Video copy"
    ? "video (script, on-screen words, narration)"
    : "images"
}, and "## ${COPY_TABS[f.key].promo}" for everything published alongside it. Use ### for parts inside them.`
      : ""
  }
- headline: the words the visual leads with (up to 7 words; a stat card: the number as written; a quote: verbatim). sub: up to 10 words, or "" when the headline is enough. eyebrow: up to 3 words or "". cta: up to 3 words${
  f.kind === "doc" || f.key === "email"
    ? ' or ""'
    : ""
}.
- points: short items the visual shows (steps, beats, parts), each up to 6 words, or [].
- The team approves the copy, and the visual says exactly that: wherever the copy spells out words for the visual (a headline, slide, scene, part, label or button), the JSON repeats them word for word. Never a shorter, longer or second version.`;
}

const kitDoc = () => `# HOW YOU DRAW
Write one JavaScript program for an HTML canvas. It defines:
  const DURATION = <seconds>;          // the frame at t = DURATION is the finished still
  function draw(ctx, t, K) { ... }     // paints one whole frame at time t (seconds)
Code rules:
- Paint the whole frame on every call, background first. The same t always gives the same frame: no Math.random (use K.rnd(seed)), Date, timers, async, DOM, fetch or outside images.
- Derive every size and position from K.W, K.H and K.M (the shorter side) and branch where a size needs a different layout.
- Set ctx.textBaseline = "top". Fit each block with K.fit(text, K.head or K.body, maxWidth, maxLines, bigPx, smallPx), which returns {z, lines}; set ctx.font to that size and draw the lines yourself. Never draw a line wider than its box.
- Keep the program under about 250 lines.
The kit K:
- K.W, K.H, K.M, K.t, K.dur.
- K.C, the only colours: ${Object.entries(BRAND.colors)
  .map(([k, v]) => `${k} ${v}`)
  .join(", ")}.
- K.head(px, weight) for headlines and K.body(px, weight) for everything else.
- K.lib.name({...options}): the component library listed above. Each part draws and animates itself inside its box. Build with them, vary their options and draw your own parts when the idea needs one.
- K.wrap(text, maxWidth) splits text into lines at the current ctx.font.
- K.logo(kind, x, y, height) draws the logo and returns its width: "white" on dark grounds, "color" on light ones. K.logoW(kind, height) measures it. Never draw your own.
- K.button(label, x, y, px, {fill, ink, dry}) draws the brand button and returns {w, h}; {dry: true} only measures.
- K.photo() returns the chosen picture or null, and the design must work without it. K.cover(img, x, y, w, h, radius, focusX, focusY) draws one cropped to a box.
- K.ease.out, .out4, .inOut, .in, .back (0-1), K.at(start, duration) gives 0-1 progress, K.lerp(a, b, p), K.clamp(v), K.rnd(seed) returns a seeded random function, K.P(d) makes a Path2D from SVG path data.
Motion: one entrance in reading order with short overlaps and ease-out curves, then at most one quiet movement. Nothing flashes, and the last frame is complete.`;

const figLook = (job) =>
  job.fmt === "deck" ? `${SLIDE_LOOK}\n${deckBrief(job, job.figN ?? job.figs.findIndex((x) => x.desc === job.fig))}` : FIG_LOOK;

function standardFor(f, job) {
  if (!f || f.kind === "clip" || job?.fig) return "";
  if (STD_FULL.has(f.key)) return `\n${DESIGN_STANDARD}\n${f.key === "static" ? `\n# DISPLAY BANNERS\n${BANNER_RULES}\n` : ""}`;
  const how =
    f.kind === "video"
      ? "Every scene and the end card follow the layout and type numbers. Scene timing follows the scene plan; the end card lands, then holds still for its last 3 seconds."
      : f.kind === "carousel"
        ? "Every slide follows the layout and type numbers, with one exact left edge shared across the set; the button and logo rules apply to the slides that carry them."
        : "It carries more than an ad (steps, points, a chart, a long title), so the one-idea limit doesn't apply.";
  return `\n${DESIGN_STANDARD}\nFOR THIS FORMAT (${f.label}): use the margins, the one left edge, the type sizes, the logo and the button exactly as above. ${how} Keep one headline size and one secondary size; labels inside charts, diagrams and product UI may use one smaller size of their own.\n`;
}

function checkOpts(job, W, H) {
  const f = FMT[job.fmt];
  if (!f || f.kind === "clip") return {};
  if (job.fig) return { minPx: W * 0.02 };
  const M = Math.min(W, H),
    o = { std: { margin: DS.margin, banner: DS.bannerMargin, house: !!job.house } };
  if (!job.house && f.kind !== "ad" && M > 300) o.logo = DS.logo;
  if (!job.house && f.key === "static") o.minPx = 11;
  if (!job.house && STD_FEED.has(f.key) && M >= 400) o.minPx = Math.max(12, W * 0.022, M * 0.026);
  return o;
}

function kindNotes(f, r) {
  return kindNotes0(f, r) + (MOVES(f) ? "" : STILL_NOTE);
}

function kindNotes0(f, r) {
  switch (f.kind) {
    case "ad":
      return `This is an HTML5 display ad, and the same program makes its backup image. DURATION is 6 to 9 seconds. The last frame shows the logo, the message and the button at every size. Act out the approved storyboard in pictures before it. K.lib has small scenes for that (sceneRoute, sceneBrowser, sceneChart); draw them inside K.lib.windowFrame or on their own.`;
    case "video":
      return `This is a ${r.len}-second video. Set DURATION = ${r.len}. Build it as scenes with K.at windows that follow the JSON scenes. The first words are readable by 1.2s, every scene stays long enough to read twice, and scenes change with a designed move, never a cut to an empty frame. The last 2.5 seconds are the end card: logo and call to action, holding still.${
        f.key === "demo"
          ? " Draw one believable planning window (a list of orders, a week board, a route) and a cursor that moves on eased paths and clicks. Point to the part that matters."
          : ""
      }`;
    case "carousel":
      return `This is a carousel. Set const SLIDES = <number of slides>. K.slide is the slide being drawn (0-based) and K.slides the count; each call paints one slide. Design the set as one swipe: carry shapes or a line across the right edge of slide k into the left edge of slide k+1 (draw in a shared strip with an x offset of -K.slide * K.W so they line up), keep a small series label and a k/n counter, cover first, CTA last.
Each slide shows its own words as a different picture. Repeat the palette, the type and one recurring object so the set still reads as one, and leave no slide empty.`;
    case "frames":
      return `This draws several frames: K.frame is the index and K.frameName the name (${
        f.frames.map((x, i) => `${i} ${x[0]} ${x[1]}`).join("; ")
      }). Each frame has its own job; they share one look.`;
    case "clip":
      return `This frames a talking-head video. K.video is the current video frame (an image to draw with ctx.drawImage or K.cover, or null before it starts), K.vt seconds into the clip, K.cue the caption text being spoken now (or ""), K.clip = {intro, dur, outro} in seconds (the video plays from K.clip.intro to K.clip.intro + K.clip.dur), K.speaker the name. Set const DURATION = ${((r.clipDur || 20) + 4.8).toFixed(1)}; (intro 1.6s, the video, outro 3.2s). Intro: the hook builds before the video starts. During the video: the speaker framed big in a card, captions in a band outside the video frame, the checklist ticking off over time, a name tag outside the face area. Outro (last 3s): the end card with the CTA. NEVER draw text, labels, notes or shapes over the speaker's face: keep overlays outside the video card.`;
    case "doc":
      return `This is the cover, header or promo image for a long-form piece: its headline as the hero, the logo small, no button unless the approved words give a CTA.`;
    default:
      return `This is a still image.`;
  }
}

function designPrompt(f, r, job, g, ref, lean) {
  const sizes = job.groups[g].sizes,
    used = job.recent || [];
  const nudge = NUDGES[Math.floor(Math.random() * NUDGES.length)],
    recipe = (job.recipe ||= makeRecipe());
  return `You are Northwind's senior art director and creative technologist. You design visuals as code.

# BRAND VISUAL IDENTITY
${BRAND.visual}

# THE PIECE
${f.label}${f.lens ? `, ${r.len} seconds` : ""}. ${f.hint}
This program draws these sizes: ${sizes.join(", ")} (${GROUP_NOTE[g] || "frames for this piece"}).
${
  job.fig
    ? `This is a figure inside the text. It shows: "${job.fig}". Ignore any colours, background or size that description names; follow the figure rules below.${STILL_NOTE}

${figLook(job)}`
    : kindNotes(f, r) + (f.look ? `\n\nTHE LOOK FOR THIS FORMAT\n${f.look}` : "")
}

# ${job.fig ? "WHAT THE FIGURE SHOWS (labels come from here and the copy; never draw the description itself)" : "APPROVED WORDS FOR THE VISUAL (word for word)"}
${JSON.stringify(drawWords(job, g), null, 1)}
${lockedText(job, g)}
# THE COPY IT GOES WITH (context only)
${job.fig ? figContext(job) : String(job.copy).slice(0, lean ? 1200 : 5000)}

# PHOTO
${job.fig ? "No photo: this is a drawn picture." : photoSection(f, job)}

${
  job.req.refs?.length && !ref
    ? `# REFERENCES FROM THE TEAM (attached images after any others)\nThe teammate shared these as references: ${
      job.req.refs.map((n) => allPhotos()[n]?.desc || "an image").join("; ")
    }. Take the cue they point to (mood, layout idea, subject), but keep Northwind's brand, palette and type.\n\n`
    : ""
}# THE COMPONENT LIBRARY (K.lib)
${compCatalog(lean ? usedComps(job.groups[g]?.code || "") : null)}

${
  ref
    ? `# ADAPT THIS DESIGN
The design below was made for ${ref.sizes.join(", ")}. Keep its concept, colours, type, components and motion, and recompose it properly for ${sizes.join(", ")}. Don't just scale it.
\`\`\`js
${ref.code}
\`\`\``
    : job.fig && job.fmt === "deck"
      ? `# THE FORM
Start from this slide's point and find the one picture that shows it at a glance, then draw it big and simple.`
      : job.fig
        ? `# THE FORM
Choose the chart or diagram form that makes this one point clearest, and draw it plainly and precisely on white. A library chart or diagram is fine if it follows the figure rules.`
        : `# MAKE IT NEW
This team doesn't want templates. Start from an idea taken from this message: a visual metaphor, a diagram of the mechanism, a small scene, a typographic move or a product moment. Invent the composition and the components (shapes, marks, line work, diagrams, UI, illustrations) for this piece. The art direction from the writer: ${job.brief.art || "(none)"}.
A nudge, use it only if it suits the message: ${nudge}.
This piece's variation recipe (so the library never repeats itself; follow it unless it fights the message): ground ${recipe.ground}; accent ${recipe.accent}; composition ${recipe.comp}; start from ${
  recipe.parts.map((n) => "K.lib." + n).join(" and ")
} and make them look new.${
  used.length
    ? `\nConcepts the team made recently (do something different): ${used.slice(0, 6).join("; ")}.`
    : ""
}${
            remix(job).length
              ? `\n\n# PAST DESIGNS YOU MAY REMIX\nThese shipped before for the same kind of piece. Borrow a technique or a part if it helps (better: it may already be in K.lib), but change the idea, the composition and the colours. Never copy one.\n${remix(
                  job,
                )
                  .map((d) => `// ${d.title}: ${d.concept}\n\`\`\`js\n${d.code}\n\`\`\``)
                  .join("\n")}`
              : ""
          }`
}

${kitDoc()}
${lessonsBlock(f, "the design must follow them")}
${job.fig ? figLook(job) : CRAFT}
${standardFor(f, job)}

Answer with the program only, in one \`\`\`js block. Its first line is a comment: // CONCEPT: <the idea in one line>`;
}

function makeRecipe() {
  const pick = (a) => a[Math.floor(Math.random() * a.length)],
    names = allComps()
      .map((c) => c.name)
      .filter((n) => !["headline", "body", "cta", "chip"].includes(n));
  const parts = [];
  while (parts.length < 2 && names.length) {
    const n = pick(names);
    if (!parts.includes(n)) parts.push(n);
  }
  return { ground: pick(GROUNDS), accent: pick(ACCENTS), comp: pick(COMPS), parts };
}

function remix(job) {
  if (job.fig) return [];
  const kind = FMT[job.fmt].kind,
    pool = st.lib.filter(
      (d) =>
        d.id !== job.id &&
        FMT[d.fmt]?.kind === kind &&
        (d.groups?.[d.primary]?.code || d.groups?.[d.primary]?.codeHead) &&
        d.groups[d.primary].crit?.verdict !== "revise",
    );
  const out = [];
  while (out.length < 2 && pool.length) {
    const d = pool.splice(Math.floor(Math.random() * pool.length), 1)[0],
      G = d.groups[d.primary];
    out.push({
      title: d.title || "untitled",
      concept: G.concept || d.concept || "",
      code: String(G.code || G.codeHead).slice(0, 7000),
    });
  }
  return out;
}

function photoSection(f, job) {
  const ph = allPhotos(),
    b = job.brief || {},
    main =
      b.photo != null && ph[b.photo]
        ? `K.photo() is: ${ph[b.photo].desc}. It was chosen for this piece: use it.\n${PHOTO_LOOK}`
        : "";
  const plan = JSON.stringify([b.scenes || [], b.slides || [], b.frames || []]),
    named = /\bphotos?\s*#?\d+/i.test(plan);
  if (!ph.length || (!named && !["carousel", "frames"].includes(f.kind)))
    return main || "No photo for this piece: K.photo() returns null. Draw everything.";
  return `${main}${main ? "\n" : ""}K.photo(n) returns photo n from the team's library, so ${f.kind === "carousel" ? "each slide can have its own picture" : "each frame can have its own picture"}.${
    named
      ? " The plan above names the photos to use: use exactly those numbers."
      : " Use them only where a photo helps the slide's idea."
  } Crop each with intent and keep text off faces.
${ph.map((p, i) => `${i}: ${p.desc}`).join("\n")}`;
}

function figContext(job) {
  const c = String(job.copy || ""),
    i = c.indexOf(job.fig);
  return i < 0 ? c.slice(0, 6000) : c.slice(Math.max(0, i - 6000), i + job.fig.length + 800);
}

function visualWords(job) {
  if (job.fig) return { figure: job.fig };
  const b = job.brief || {},
    o = { headline: b.headline, sub: b.sub, eyebrow: b.eyebrow, cta: b.cta };
  if (b.points?.length) o.points = b.points;
  if (b.quote?.text) o.quote = b.quote;
  if (b.source) o.source = b.source;
  if (b.slides?.length) o.slides = b.slides;
  if (b.scenes?.length) o.scenes = b.scenes;
  if (b.frames?.length) o.frames = b.frames;
  if (b.promo?.headline) o.promo = b.promo;
  return o;
}

function critiquePrompt(f, job, g, shots, warn) {
  return `You are a senior brand designer and motion designer reviewing ${
    job.fig
      ? `a figure inside a Northwind ${f.label}`
      : `a Northwind ${f.label}`
  } before it ships. Attached: ${shots.map((s) => s.label).join("; ")}.

# BRAND VISUAL IDENTITY
${BRAND.visual}

# ${job.fig ? "WHAT THE FIGURE SHOWS" : "APPROVED WORDS"}
${JSON.stringify(drawWords(job, g))}
${lockedText(job, g)}${job.fig ? `\n# THE COPY IT SITS IN (labels and numbers must match it)\n${String(job.copy).slice(0, 30000)}\n` : ""}
${
  job.fig
    ? figLook(job) + (job.fmt === "deck" ? "\n- If it has a headline, tagline, sentence, logo or button, or a card or border around it, the verdict is revise." : "\n- If it has a headline, tagline, logo, button, card or coloured background, the verdict is revise.")
    : CRAFT
}
${standardFor(f, job)}
${lessonsBlock(f, "flag and fix anything that breaks one")}
${
  job.house
    ? `# THIS IS A HOUSE STYLE\nThe team's tested house style "${styleOf(f, job.house)?.name || job.house}". Its layout, colours, components and motion are approved: fix only the measured problems below and plain mistakes in the words, with the smallest change. Never restyle or recompose it.\n\n`
    : ""
}# MEASURED PROBLEMS (from the renderer; each must be fixed)
${warn.length ? warn.map((w) => "- " + w).join("\n") : "(none found)"}

# THE PROGRAM THAT DREW THEM
\`\`\`js
${job.groups[g].code}
\`\`\`

${kitDoc()}

Review it honestly: legibility and contrast, hierarchy, colour, composition and freshness, text fit, small sizes, faces, motion (mid-animation frame), words matching the approved copy.${
  job.brief?.photo != null
    ? " This piece uses a photo the team or the brief chose: keep it, never suggest dropping it. Check the crop, and that no words or tint sit on it."
    : ""
}
Answer with a \`\`\`json block: {"verdict":"ship" or "revise","caught":["each real problem, short"],"fixed":["what you changed, short"]}
If the verdict is revise, follow it with the complete corrected program in one \`\`\`js block (keep the concept; fix the problems).`;
}
