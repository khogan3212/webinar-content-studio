/* The conversation: reads what was typed, asks the router what to do and starts, revises or answers. */

function catalog() {
  return FORMATS.map(
    (f) =>
      `- ${f.key}: ${f.label}. ${f.hint} Default sizes: ${
        f.kind === "frames"
          ? f.frames.map((x) => x.join(" ")).join(", ")
          : f.sizes.join(", ")
      }${f.lens ? `. Lengths: ${f.lens.join(", ")} seconds` : ""}`,
  ).join("\n");
}

function routerPrompt(fresh) {
  const job = st.job,
    ups = st.uploads.map((u, i) => `${BRAND.photos.length + i}: ${u.desc}`).join("\n");
  return `You are Claude inside Northwind's Webinar Studio. Teammates chat with you to get marketing content made: ads, social, video, long-form, web and email, or any image. Read the conversation and decide the next move.

# FORMATS YOU CAN MAKE (key: what it is)
${catalog()}

# AUDIENCES
${Object.keys(BRAND.personas).join("; ")}

# WHAT THEY'VE GIVEN YOU
Documents: ${st.docs.length ? st.docs.map((d) => `${d.name} (${d.text.length} characters, starts: "${d.text.slice(0, 600).replace(/\s+/g, " ")}")`).join("; ") : "none"}
Photo library (numbers): brand photos 0-${BRAND.photos.length - 1}${ups ? `; uploads:\n${ups}` : ""}
${fresh.length ? `New images attached to this message (in order): ${fresh.map((x) => `#${x.n} ${x.name}`).join(", ")}` : ""}
Webinar from the library: ${
  webOf()
    ? `${webLabel()} (its themes, quotes and proof are in the source material. Emails, ads, social posts and clips, YouTube videos and landing pages promote it: use its CTA "${webOf().cta || "Watch the recording"}" and URL ${webOf().ctaUrl || "[LINK]"} unless they say otherwise. Every other format stands on its own and never mentions it: leave cta and url empty unless they gave them, and write the brief about the strategy, not the webinar)`
    : "none"
}
Speaker video: ${st.clip.file ? `${st.clip.name || "attached"}, ${Math.round(st.clip.dur)} seconds${st.clip.capText ? ", with captions" : ""}` : "none"}

# THE PIECE ON SCREEN NOW
${
  job
    ? `${FMT[job.fmt].label} "${job.title}", sizes ${job.req.sizes.join(", ")}, headline "${job.brief.headline || ""}", CTA "${job.brief.cta || ""}" leading to ${job.req.url || "[no URL yet]"}${
      job.toDesign
        ? ". Only its copy is written: it waits for them to approve it, and nothing is designed yet"
        : ""
    }`
    : "nothing yet"
}

# CONVERSATION
${st.thread
  .slice(-14)
  .map((m) => `${m.who === "me" ? "Teammate" : "You"}: ${m.text}${m.files?.length ? ` [attached: ${m.files.join(", ")}]` : ""}`)
  .join("\n")}

# HOW TO DECIDE
- "create": they want a new piece (or the same idea in another format). Start as soon as you know what it's about; pick the format and sizes yourself from their words and the defaults, and keep any sizes, lengths, copy, URLs, audience and photos they named. Several pieces in one message: one request each (at most 6).
- "revise": they're reacting to the piece on screen (copy, design, sizes, photo, a new direction).
- A static ad set is display banners for web pages (300x250, 728x90 and so on), never a social size. An image for LinkedIn, Instagram, Meta or X, paid or not, is a social post. Posts, carousels, cards, clips and social videos get one post copy that works on every channel; never promise a version per channel.
- HTML5 display ads and static ad sets: you write the copy first and stop. The design starts only when they click "Approve copy and design" (or tell you the copy is approved, which is "revise"). So your reply says you'll write the copy for them to approve, never that you're designing it now.
- "ask": only when you can't start: the topic is unclear, or a speaker clip has no video. For ads, emails and landing pages that send people somewhere, if no destination URL has been given or asked for yet in this conversation, ask for it once (they can say "skip" and you'll mark it [LINK]). One short question, never a list.
- "component": they want a part added to the component library: either a new part they describe ("build a component for X", "we need a reusable Y") or parts lifted from the piece on screen ("save that chart to the library"). The studio also does this on its own after every design, so only use this when they ask.
- "chat": a question about the studio or anything else; just answer. (The studio fills gaps itself: designs draw new parts when the library lacks one, and after each design and each revision it saves the reusable new parts to the library automatically.)
- Every piece gets a new design of its own. House styles are saved, tested looks used only when the person names one or asks for a house or standard look. For ads, static and social: ${
    houseStyles(FMT.static)
      .map((x) => `${x.key} = ${x.name}`)
      .join("; ") || "none yet"
  }. For carousels: ${
    houseStyles(FMT.carousel)
      .map((x) => `${x.key} = ${x.name}`)
      .join("; ") || "none yet"
  }.
- Never invent facts, numbers, quotes, customers or events. Don't ask people to register or sign up for anything unless that is the brief.

Answer with one \`\`\`json block:
{"action":"create"|"revise"|"ask"|"chat"|"component",
 "component":{"desc":"for a component: what they want, in their words","fromPiece":true if it should come from the piece on screen},
 "reply":"one or two friendly sentences: what you're making (format and sizes) and what you'll write and design, or your one question, or your answer",
 "requests":[{"fmt":"format key","sizes":["WxH"],"len":seconds or 0,"brief":"the full brief in your words: topic, audience, goal, must-say points, tone, everything relevant they said","head":"their exact headline or \\"\\"","sub":"","cta":"","url":"https://... or \\"\\"","persona":"one audience above or \\"\\"","photo":"auto" or "none" or a photo number,"refs":[photo numbers they gave as style references],"speaker":"name and role or \\"\\"","clipIn":seconds,"clipOut":seconds,"webinar":"yes" only if their own words ask for this piece to mention or promote the webinar, or webinars are its topic; "no" if they said to leave it out; else "","style":"a house style key from the list only when they name one or ask for the house look, else \"\" (a new design)"}],
 "uploads":[{"n":photo number,"desc":"what the new image shows, for a designer (people, setting, where faces are)","role":"photo" or "reference"}]}`;
}

function sizeFits(f, z) {
  const [w, h] = sizeWH(z);
  return f.key === "static"
    ? AD.includes(z) || (!SOC.includes(z) && w <= 970 && h <= 600)
    : f.group === "Social"
      ? !AD.includes(z)
      : true;
}

function normReq(q) {
  const f = FMT[q.fmt] || FMT.other,
    str = (v) => (typeof v === "string" ? v.trim().slice(0, 300) : "");
  let sizes = [...new Set((Array.isArray(q.sizes) ? q.sizes : []).map(normSize).filter((z) => z && sizeFits(f, z)))].slice(0, 10);
  if (f.kind === "frames") sizes = f.frames.map((x) => x[1]);
  else if (f.noVisual) sizes = [];
  else if (!sizes.length) sizes = f.sizes.slice();
  if (f.key === "thought") {
    if (!sizes.some((z) => z !== "1200x627")) sizes.unshift("1920x1080");
    sizes = [...sizes.filter((z) => z !== "1200x627"), "1200x627"];
  }
  const L = Number(q.len),
    len = f.lens ? (L >= 5 && L <= 90 ? Math.round(L) : f.len) : 0;
  const photo = q.photo === "none" ? "none" : Number.isInteger(q.photo) && allPhotos()[q.photo] ? q.photo : "auto";
  const w = webOf(),
    say = String(q.webinar || ""),
    alone = (!!w || docsFromWeb()) && (say === "no" || (!WEB_PROMO.has(f.key) && say !== "yes"));

  if (alone && f.key !== "objections") {
    const own = str(q.url),
      webby = !own || own === w?.ctaUrl || own === w?.url || WATCHY.test(own);
    q = { ...q, cta: !q.cta || WATCHY.test(q.cta) ? "See how Northwind works" : q.cta, url: webby ? BRAND.site : own };
  } else if (alone) q = { ...q, cta: "", url: "" };
  return {
    fmt: f.key,
    web: w?.title || "",
    alone,
    brief: String(q.brief || "").slice(0, 6000),
    source: sourceText(alone),
    head: str(q.head),
    sub: str(q.sub),
    cta: str(q.cta).slice(0, 40),
    url: /^https?:\/\/\S+$/.test(str(q.url)) ? str(q.url) : "",
    persona: BRAND.personas[q.persona] ? q.persona : "",
    sizes,
    len,
    photo,
    speaker: str(q.speaker),
    refs: (Array.isArray(q.refs) ? q.refs : []).filter((n) => Number.isInteger(n) && allPhotos()[n]).slice(0, 4),
    clipIn: Number(q.clipIn) || 0,
    clipOut: Number(q.clipOut) || 0,
    style: str(q.style).slice(0, 60),
  };
}

async function converse(text, queuedFiles, fromQueue) {
  stopReset();
  text = text.trim();
  const files = queuedFiles || st.pending.splice(0);
  if (!fromQueue && st.picked.size) {
    const names = [...st.picked.keys()];
    st.picked.clear();
    paint();
    text =
      names.length === 1
        ? `${names[0]}: ${text || "pick a strong topic for Northwind"}`
        : `Make each of these, all on the same topic so they work as one campaign: ${names.join(", ")}. Topic and details: ${text || "pick a strong topic for Northwind"}`;
  }
  if (!text && !files.length && webOf()) text = `Make something from ${webLabel()}`;
  if (!text && !files.length) return;
  if (!sample) {
    toast("The studio is still starting. Try again in a moment.");
    st.pending.unshift(...files);
    return;
  }
  if (!fromQueue)
    say(
      "me",
      text || "(attached files)",
      st.job,
      files.map((f) => f.name),
    );
  if (isBusy()) {
    st.queue.push({ text, files });
    drawAttached();
    syncComposer(true);
    return;
  }
  st.talking = true;
  drawThread();
  let v = null;
  try {
    const fresh = await ingest(files);

    const out = await ask(routerPrompt(fresh), {
      tier: "default",
      images: fresh.map((x) => x.blob).slice(0, 6),
      task: "route",
      data: { text, fresh },
    });
    const jf = lastFence(out, ["json"]);
    v = jf ? parseJSON(jf.body) : parseJSON(out);
    if (!v) throw { message: "I didn't follow that. Could you say it another way?" };
    for (const u of v.uploads || []) {
      const i = u.n - BRAND.photos.length;
      if (st.uploads[i]) {
        if (u.desc) st.uploads[i].desc = String(u.desc).slice(0, 300);
        if (u.role) st.uploads[i].role = u.role;
      }
    }
  } catch (e) {
    st.talking = false;
    say("ai", sampleErr(e));
    return;
  }
  st.talking = false;
  const act = v.action,
    job = st.job;
  if (act === "component") {
    const c = v.component || {};
    say("ai", v.reply || "On it.");
    if (c.fromPiece && job?.finished) {
      job.busy = true;
      drawThread();
      let kept = [];
      for (const g of Object.keys(job.groups))
        if (job.groups[g].code) kept = kept.concat((await harvest(job, g, c.desc || text)) || []);
      job.busy = false;
      paint();
      say(
        "ai",
        kept.length
          ? `Added ${kept.map((k) => "K.lib." + k.name).join(", ")} to the component library.`
          : "I couldn't lift a clean, reusable part out of this one. Describe the part and I'll build it from scratch.",
        job,
      );
    } else await buildComponent(c.desc || text);
    drawThread();
    return;
  }
  if (act === "revise" && job && job.finished) {
    drawThread();
    const b = job.saved && !files.length ? buildAdd({ piece: job.id, text }) : null;
    try {
      await feedback(text || "Use the files I attached.");
    } finally {
      buildDone(b);
    }
    drawThread();
    return;
  }
  say("ai", v.reply || (act === "create" ? "On it." : "Could you tell me a little more?"), act === "create" ? null : job);
  if (act === "create") {
    const rs = (v.requests || []).slice(0, 6).map((q) => {
      const req = normReq(q);
      return { req, b: canResume(req) ? buildAdd({ req }) : null };
    });
    for (const { req, b } of rs)
      try {
        await create(req);
      } finally {
        buildDone(b);
      }
  }
  drawThread();
}
