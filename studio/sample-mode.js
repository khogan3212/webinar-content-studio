/* Sample mode: what answers the studio's prompts when no model is connected. ask() in pipeline.js names the job and hands
   over its data, and each job below returns an answer in the exact shape its prompt asks for, so everything after the
   answer (parsing, word checks, drawing, layout, exports) is the same code that runs with Claude. It never looks at
   pictures and says so when a request needs a real model. */
const SampleMode = (() => {
  const json = (o) => "```json\n" + JSON.stringify(o) + "\n```",
    js = (s) => "```js\n" + s + "\n```";
  const LIVE = "That needs Claude. Sample mode only has prewritten answers; the README explains how to connect a model.";

  // First match wins, so the more specific names come first.
  const NAMED = [
    ["html5", /\bhtml5\b|\banimated (display )?(ads?|banners?)\b/i],
    ["image", /\b(profile|cover) (banner|image)\b|\bimage, any size\b/i],
    ["tvspot", /\btv (spot|ad)\b|\btelevision\b/i],
    ["socialvideo", /\bsocial video\b|\b(vertical|short|\d+-second) video\b|\breel\b/i],
    ["demo", /\bdemo\b/i],
    ["youtube", /\byoutube\b|\bthumbnail\b/i],
    ["clip", /\bclips?\b/i],
    ["carousel", /\bcarousel\b|\bswipe\b/i],
    ["quote", /\b(quote|stat)( or stat)? card\b|\bquote graphic\b/i],
    ["infographic", /\binfographic\b/i],
    ["ebook", /\be-?book\b/i],
    ["onepager", /\bone[- ]pager\b/i],
    ["faq", /\bfaq\b/i],
    ["objections", /\bobjections?\b/i],
    ["deck", /\b(slide )?deck\b|\bslides\b/i],
    ["slide", /\b(title|presentation|one|single) slide\b/i],
    ["thought", /\b(article|blog)\b/i],
    ["lp", /\blanding page( (banner|header))?\b/i],
    ["email", /\b(e-?mail|newsletter)( (banner|header))?\b/i],
    ["static", /\b(static|banner|display) ads?\b|\bbanners?\b|\bad set\b/i],
    ["social", /\b(social )?posts?\b|\blinkedin\b|\binstagram\b/i],
    ["other", /\bsomething else\b|\b(sign|poster|flyer|sticker)\b/i],
  ];
  const byLabel = new Map(FORMATS.map((f) => [f.label.toLowerCase(), f.key]));

  // Pull the formats and the topic out of what someone typed, or out of the picker's own wording.
  function readFormats(text) {
    const many = text.match(
      /^Make each of these, all on the same topic so they work as one campaign: (.+?)\. Topic and details: ([\s\S]*)$/,
    );
    if (many) {
      let rest = many[1].toLowerCase();
      const keys = [];
      for (const [label, k] of [...byLabel].sort((a, b) => b[0].length - a[0].length))
        if (rest.includes(label)) {
          keys.push([many[1].toLowerCase().indexOf(label), k]);
          rest = rest.replace(label, "");
        }
      return { keys: keys.sort((a, b) => a[0] - b[0]).map((x) => x[1]), topic: many[2].trim(), picked: true };
    }
    const one = text.match(/^([^:\n]{2,30}):\s*([\s\S]*)$/),
      k = one && byLabel.get(one[1].trim().toLowerCase());
    if (k) return { keys: [k], topic: one[2].trim(), picked: true };
    // Quoted words are copy, not a format: "Book a demo" on a button doesn't ask for a product demo.
    const plain = text.replace(/["“][^"”\n]*["”]/g, (q) => " ".repeat(q.length)),
      hit = NAMED.filter(([, re]) => re.test(plain)).map(([key, re]) => [plain.search(re), key]),
      found = [];
    let left = plain;
    for (const [key, re] of NAMED)
      if (re.test(left)) {
        found.push([hit.find((h) => h[1] === key)[0], key]);
        left = left.replace(new RegExp(re.source, "gi"), " ");
      }
    return {
      keys: found
        .sort((a, b) => a[0] - b[0])
        .map((x) => x[1])
        .slice(0, 6),
      topic: text,
      picked: false,
    };
  }

  const quoted = (text, name) =>
    ((text.match(new RegExp(`\\b(?:${name})\\b[^"“\\n]{0,24}["“]([^"”\\n]{2,120})["”]`, "i")) || [])[1] || "").trim();
  const clock = (s) => s.split(":").reduce((a, b) => a * 60 + Number(b), 0);

  function readRequest(text, key) {
    const f = FMT[key],
      len = Number((text.match(/\b(\d{1,2})[- ]?(?:s|secs?|seconds?)\b/i) || [])[1]) || 0,
      span = text.match(/(\d{1,2}:\d{2}(?::\d{2})?)\s*(?:to|-|–)\s*(\d{1,2}:\d{2}(?::\d{2})?)/),
      by = text.match(/\bby ([A-Z][\p{L}'-]+ [A-Z][\p{L}'-]+)/u),
      style = houseStyles(f).find((x) => text.toLowerCase().includes(x.name.toLowerCase())),
      wantsPhoto = /\b(?:photo|picture) of (?:a |an |the )?([a-z ]{3,30})/i.exec(text),
      photo = /\bno (photo|picture)s?\b/i.test(text)
        ? "none"
        : wantsPhoto
          ? allPhotos().findIndex((p) =>
              wantsPhoto[1]
                .toLowerCase()
                .split(" ")
                .some((w) => w.length > 2 && p.desc.toLowerCase().includes(w)),
            )
          : "auto",
      theme = st.web?.theme && (webOf()?.themes || []).find((t) => t.id === st.web.theme),
      moment = st.web?.moment != null && (webOf()?.moments || [])[st.web.moment];
    return {
      fmt: key,
      sizes: [...text.matchAll(/\b(\d{2,4})\s?[x×]\s?(\d{2,4})\b/g)].map((m) => `${m[1]}x${m[2]}`),
      len,
      brief: [theme ? theme.title : moment ? moment.title : "", text].filter(Boolean).join(". "),
      head: quoted(text, "headline|title"),
      sub: quoted(text, "supporting line|subhead|subtitle"),
      cta: quoted(text, "button|cta"),
      url: (text.match(/https:\/\/[^\s)"”]+/) || [""])[0].replace(/[.,]$/, ""),
      persona: Object.keys(BRAND.personas).find((p) => text.toLowerCase().includes(p.toLowerCase())) || "",
      photo: photo === -1 ? "auto" : photo,
      refs: [],
      speaker: by ? by[1] : "",
      clipIn: span ? clock(span[1]) : 0,
      clipOut: span ? clock(span[2]) : 0,
      webinar: /\b(promote|about|mention) the (webinar|recording)\b/i.test(text) ? "yes" : "",
      style: style ? style.key : "",
    };
  }

  function route({ text }) {
    const { keys, topic, picked } = readFormats(text),
      job = st.job,
      edit =
        /^\s*(please )?(change|make (the|it|its)|set|swap|replace|remove|drop|add|use|try|keep|always|never|remember|from now on|approve)\b/i.test(
          text,
        ),
      again = /\b(another|new|also|turn (this|it)|as an?|write|create|version of)\b/i.test(text);
    if (/\b(component|reusable part)\b/i.test(text) && !picked)
      return {
        action: "chat",
        reply: `Building a component from a description needs Claude. ${LIVE.split(". ").slice(1).join(". ")}`,
      };
    if (job?.finished && !picked && (edit || !keys.length || (keys.every((k) => k === job.fmt) && !again)))
      return { action: "revise", reply: "" };
    if (!keys.length) {
      if (webOf()) keys.push("social");
      else
        return {
          action: "ask",
          reply:
            "Which format should I make? Pick one or more on the right, or name one here: a carousel, banner ads, an article, a slide deck.",
        };
    }
    if (keys.includes("clip") && !st.clip.file)
      return {
        action: "ask",
        reply:
          "A speaker clip starts from a recording. Attach a video, or open the webinar picker and choose the sample recording.",
      };
    const about = job && /\b(this|it)\b/i.test(text) && !picked ? `${topic}. ${job.req.brief}` : topic,
      // "Static ad set" reads as "static ad set" mid-sentence, while HTML5, TV, FAQ and YouTube keep their capitals.
      names = keys.map((k) => FMT[k].label.replace(/^[A-Z](?=[a-z]+\b)(?!ouTube)/, (c) => c.toLowerCase())),
      list = names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}` : names[0];
    return {
      action: "create",
      reply: `Making ${names.length > 1 ? "these" : "one"}: ${list}. ${
        keys.some((k) => copyFirst(FMT[k]))
          ? "Ad copy comes first, for you to approve before anything is drawn."
          : "The words come first, then the design."
      }`,
      requests: keys.map((k) => readRequest(about, k)),
    };
  }

  // Someone edited the copy by hand: find the line each word sat on and read what it says now. `spot` is a pattern for
  // the line to prefer when the same words appear on several.
  function followEdit(was, now, value, spot) {
    if (!value) return value;
    const A = was.split("\n"),
      has = (l) => l.includes(value);
    let i = spot ? A.findIndex((l) => spot.test(l) && has(l)) : -1;
    if (i < 0) i = A.findIndex(has);
    const c = i >= 0 && lineChanges(was, now).find((x) => i >= x.at && i < x.end);
    if (!c) return value;
    const label = A[i].slice(0, A[i].indexOf(value)),
      line = c.items.length === c.end - c.at ? c.items[i - c.at] : label.trim() && c.items.find((l) => l.startsWith(label));
    return (line && phraseNow(A[i], line, value)?.replace(/\*\*/g, "")) ?? value;
  }
  const deep = (x, fn, at = []) =>
    typeof x === "string"
      ? fn(x, at)
      : Array.isArray(x)
        ? x.map((y, i) => deep(y, fn, [...at, i]))
        : x && typeof x === "object"
          ? Object.fromEntries(Object.entries(x).map(([k, v]) => [k, deep(v, fn, [...at, k])]))
          : x;

  function reword({ copy, words, job }) {
    const was = imageCopy(job, syncedCopy(job) ?? copy),
      now = imageCopy(job, copy),
      out = deep(words, (v, [list, i]) =>
        followEdit(was, now, v, list === "slides" ? new RegExp(`\\bslide ${i + 1}\\b`, "i") : null),
      );
    // A carousel's image copy is only the words on its slides, so every edited line has to have landed somewhere.
    if (words.slides) {
      const hay = plainCopy(flatWords(out).join(" ")),
        lost = lineChanges(was, now)
          .flatMap((c) => c.items)
          .flatMap((l) => l.replace(/^[^:]{0,24}:/, "").split(/(?<=[.?!])\s+/))
          .find((x) => !inCopy(hay, x));
      if (lost || imageLines(was) !== imageLines(now))
        throw ownErr(
          "Sample mode can change the words on a slide, but it can't add, remove or reorder slides. That needs Claude.",
          "words",
        );
    }
    return out;
  }
  const imageLines = (t) => t.split("\n").filter(wordKey).length;

  const escRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

  // The thinnest banners carry words only, so a new drawing can't show there.
  const drawsArt = (job, g) => g !== "strip" || job.req.sizes.some((z) => groupOf(z) === "strip" && sizeWH(z)[1] >= 150);

  function plan({ job, text }) {
    const f = FMT[job.fmt],
      b = job.brief,
      out = {
        reply: "",
        edits: [],
        copy: "",
        words: {},
        design: { change: false, groups: ["all"], instructions: "", fresh: false },
        layout: "",
        background: "",
        clipLook: {},
        webinar: "",
        approved: false,
        sizes: { add: [], remove: [] },
        lesson: { text: "", scope: "format", replaces: "" },
      },
      said = [];
    // Words on the picture aren't always in the copy (a social post's headline is only on the image), so look in both.
    const swap = (from, to) => {
      const text = swapWords(out.copy || job.copy, from, to),
        hit = text.hit || swapWords(flatWords(visualWords(job)).join("\n"), from, to).hit;
      if (!hit) return false;
      if (text.hit) out.copy = text.text;
      for (const k of ["headline", "sub", "eyebrow", "cta", "points", "quote", "slides", "scenes", "frames", "promo"]) {
        if (b[k] == null) continue;
        const v = deep(b[k], (s) => swapWords(s, from, to, hit).text);
        if (JSON.stringify(v) !== JSON.stringify(b[k])) out.words[k] = v;
      }
      return true;
    };

    if (job.toDesign && /\b(approved?|looks good|go ahead|design it)\b/i.test(text)) {
      out.approved = true;
      out.reply = "Approved. Drawing it now.";
      return out;
    }
    const m = text.match(/["“]([^"”]+)["”]\s*(?:to|with|into|→)\s*["“]([^"”]+)["”]/);
    if (m) {
      if (!swap(m[1], m[2]))
        return { ...out, reply: `I can't find “${m[1]}” in the copy. Copy the words exactly as they appear and I'll swap them.` };
      said.push(`changing “${m[1]}” to “${m[2]}”`);
    } else
      for (const [k, name, re] of [
        ["headline", "headline", "headline|title"],
        ["sub", "supporting line", "supporting line|subhead|body"],
        ["cta", "button", "button|cta"],
      ]) {
        const to = quoted(text, re) || (text.match(new RegExp(`^(?:${re})\\s*:\\s*(.+)$`, "im")) || [])[1]?.trim();
        if (to && b[k] && swap(b[k], to)) {
          out.words[k] = to;
          said.push(`the ${name} now says “${to}”`);
        }
      }

    const sizes = [...text.matchAll(/\b(\d{2,4})\s?[x×]\s?(\d{2,4})\b/g)].map((x) => `${x[1]}x${x[2]}`),
      cut = /\b(remove|drop|delete|without)\b/i.test(text);
    if (sizes.length && !f.noVisual && f.kind !== "frames") {
      out.sizes[cut ? "remove" : "add"] = sizes;
      said.push(`${cut ? "removing" : "adding"} ${sizes.join(", ")}`);
    }

    if (f.kind === "clip") {
      const bg = Object.keys(LOOK_KEYS).find((k) => new RegExp(`\\b${k === "pinecard" ? "pine cards?" : k}\\b`, "i").test(text)),
        L = sceneLayouts(job.scene),
        lay = [
          ["full", /\bwhole recording\b/i],
          ["duo", /\b(both|two) (people|speakers)\b/i],
          ["speaker", /\b(one|just|only)\b.*\b(speaker|person)\b/i],
        ].find(([, re]) => re.test(text)),
        to =
          lay &&
          L.find(
            (k) => k === lay[0] || (lay[0] === "full" && /full/.test(k)) || (lay[0] === "duo" && /duo|gallery|both|all/.test(k)),
          );
      if (bg) {
        out.background = bg;
        said.push(`a ${LOOK_NAMES[bg].toLowerCase()} background`);
      }
      if (to) {
        out.layout = to;
        said.push(`the ${layoutName(to).toLowerCase()} layout`);
      }
    } else if (!f.noVisual || job.groups.fig0) {
      const c = SampleDesigns.change(text.replace(/["“][^"”]*["”]/g, "")),
        fresh = START_OVER.test(text);
      const drawn = Object.entries(job.groups).filter(([g, G]) => G.code && !g.startsWith("fig")),
        already =
          c.ground && !c.art && !fresh && drawn.length && drawn.every(([, G]) => SampleDesigns.lookIn(G.code)?.ground === c.ground);
      if (already && !said.length) return { ...out, reply: `It's already on a ${c.ground} ground. Try another colour, or “new design”.` };
      if (!f.noVisual && (fresh || ((c.ground || c.art) && !said.length))) {
        out.design = {
          change: true,
          groups: Object.keys(job.groups).filter((g) => !g.startsWith("fig") && (c.ground || fresh || drawsArt(job, g))),
          instructions: text,
          fresh,
        };
        if (fresh) said.push("a new design from a different idea");
        else
          said.push(
            [c.ground && `a ${c.ground} ground`, c.art && `the ${{ dial: "clock", week: "week board" }[c.art] || c.art} drawing`]
              .filter(Boolean)
              .join(" and "),
          );
      }
    }

    // Copy someone quotes, or types after a field's name, can say "always" without being a rule.
    const quotes = /["“][^"”]*["”]|^(?:headline|title|supporting line|subhead|body|button|cta)\s*:.*$/gim,
      own = text.replace(quotes, (x) => "·".repeat(x.length)),
      at = own.match(/\b(always|never|from now on|remember)\b[^.!?\n]{8,160}/i),
      rule = at && text.slice(at.index, at.index + at[0].length);
    if (rule && at[0].replaceAll("·", "").trim().length > 16) {
      out.lesson.text = rule.replace(/^(from now on,?|remember( to)?)\s*/i, "").replace(/^./, (x) => x.toUpperCase()) + ".";
      if (!said.length) said.push("the rule goes to Lessons for your approval");
    }
    if (out.copy) out.copy = recount(out.copy);
    out.reply = said.length
      ? `On it: ${said.join(", ")}.`
      : `Sample mode can swap words (“old” to “new”), set the headline or button, add or remove sizes, and change a design's ground or drawing (“dark ground”, “use the map”, “new design”). ${LIVE}`;
    return out;
  }

  // The sample recording's layout is known; anything else can't be looked at without a model.
  function scene() {
    if (!/^sample-recording\./.test(st.clip.name || "")) return {};
    const { w, h } = SAMPLE_VIDEO,
      s = Stage.sceneFor("duo", w, h),
      box = (b) => [b.x, b.y, b.x + b.w, b.y + b.h];
    return {
      type: s.type,
      steady: true,
      people: s.people.map((p) => ({ name: p.name, box: box(p.box), face: box(p.face), label: p.label && box(p.label) })),
      slide: null,
      burned: false,
      voices: Object.fromEntries(s.people.map((p, i) => [p.name, i])),
      talking: null,
    };
  }

  const SMALL = /^(a|an|the|to|of|and|or|in|on|your|is|at|for|with|we|so|by|it|were)$/i,
    ends = (w) => /[.,?!;:]$/.test(w);
  function captionPhrases(prompt) {
    const words = [...prompt.matchAll(/^(\d+) (\S+)$/gm)].map((m) => ({ i: Number(m[1]), w: m[2] })),
      phrases = [];
    let cur = [];
    const flush = () => {
      if (!cur.length) return;
      const text = cur
          .map((x) => x.w)
          .join(" ")
          .replace(/[.,;:]+$/, ""),
        key =
          cur
            .map((x) => x.w.replace(/[^\w'-]/g, ""))
            .filter((w) => !SMALL.test(w))
            .sort((a, b) => b.length - a.length)[0] || "";
      phrases.push({ from: cur[0].i, to: cur[cur.length - 1].i, text, key });
      cur = [];
    };
    words.forEach((x, n) => {
      cur.push(x);
      const left = words.length - n - 1;
      if (ends(x.w) || (cur.length >= 4 && !SMALL.test(x.w) && left !== 1) || cur.length >= 6) flush();
    });
    flush();
    return { phrases };
  }
  function clipText({ prompt }) {
    if (/"beats"/.test(prompt)) {
      const own = SAMPLE_BEATS.filter((b) => prompt.includes(SAMPLE_CAPTIONS[4][3]) && b);
      if (!own.length) return { beats: [] };
      const t = Number((prompt.match(new RegExp(`^([\\d.]+) ${escRe(SAMPLE_CAPTIONS[4][3])}`, "m")) || [])[1]);
      return { beats: own.map((b) => ({ at: +(t + b.at - own[0].at).toFixed(1), text: b.text })) };
    }
    return captionPhrases(prompt);
  }

  const JOBS = {
    route: (d) => json(route(d)),
    copy: ({ f, r }) => SampleCopy.write(f, r),
    words: (d) => json(reword(d)),
    lines: () => json({}),
    design: ({ job, g }) => js(SampleDesigns.code(job, g)),
    critique: ({ warn }) => json({ verdict: "ship", caught: warn.slice(0, 10), fixed: [] }),
    hold: ({ job, g, code }) => js(applyPatch(code, SampleDesigns.patch(job, g, "", code)) || code),
    harvest: () => json({ components: [] }),
    component: () => {
      throw { code: "needs_claude", message: LIVE };
    },
    plan: (d) => json(plan(d)),
    edits: () => json({ edits: [] }),
    made: () => json({ made: true, missed: [] }),
    patch: ({ job, g, text, code }) => js(SampleDesigns.patch(job, g, text, code)),
    deckplan: () => json({ slides: [] }),
    tighten: () => json({}),
    layout: ({ job, kind, c }) => json(SampleCopy.layout(kind, docCopy(job), c)),
    scene: () => json(scene()),
    cliptext: (d, prompt) => json(clipText({ prompt })),
  };

  async function sampler(prompt, { task, data, onText } = {}) {
    if (!JOBS[task]) throw { code: "needs_claude", message: LIVE };
    await sleep(sampler.pause);
    const text = JOBS[task](data || {}, prompt);
    if (task === "copy" && onText)
      for (let i = 1; i < 6; i++) {
        onText({ text: text.slice(0, Math.round((text.length * i) / 6)) });
        await sleep(sampler.pause / 2);
      }
    return { text };
  }
  sampler.pause = 140;
  sampler.offline = true;
  sampler.limits = () => ({ images: false });

  return { sampler, readFormats, readRequest, route, plan, followEdit, captionPhrases, clipText };
})();
