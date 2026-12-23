/* Changes to a finished piece: plan the edit, apply it to the words and the design, check it shows, save a version. */

function applyEdits(copy, edits) {
  let out = String(copy),
    n = 0;
  const miss = [];
  for (const e of edits || []) {
    if (!e || typeof e.find !== "string" || !e.find || typeof e.replace !== "string") continue;
    const at = out.indexOf(e.find);
    if (at < 0) {
      miss.push(e);
      continue;
    }
    out = out.slice(0, at) + e.replace + out.slice(at + e.find.length);
    n++;
  }
  return { out, n, miss };
}

async function copyEdits(job, f, note, why, copy = job.copy) {
  const out = await askTwice(
    `You are editing the copy of a Northwind ${f.label} for a teammate. Make only the change they ask for, as exact find-and-replace edits.

# THEIR NOTE
${String(note).slice(0, 2000)}

# ${why ? "WHY THIS ROUND" : ""}
${why || ""}

# THE COPY NOW
${String(copy).slice(0, 14000)}

# BRAND RULES
${BRAND.rules}${fitRules(f)}

Answer with one \`\`\`json block: {"edits":[{"find":"text copied exactly from THE COPY NOW, long enough to appear only once","replace":"what it becomes"}]}. Everything you don't edit stays word for word.`,
    { tier: "default", task: "edits" },
    (o) => {
      const jf = lastFence(o, ["json"]);
      return !!parseJSON(jf ? jf.body : String(o).slice(String(o).indexOf("{"), String(o).lastIndexOf("}") + 1));
    },
  );
  const jf = lastFence(out, ["json"]),
    o = parseJSON(jf ? jf.body : out.slice(out.indexOf("{"), out.lastIndexOf("}") + 1));
  return Array.isArray(o?.edits)
    ? o.edits.filter((e) => e && typeof e.find === "string" && e.find && typeof e.replace === "string")
    : [];
}

const START_OVER =
  /\b(?:start (?:it )?over|from scratch|redesign|re-design|completely (?:new|different)|brand[- ]new|(?:new|different|another|fresh) (?:design|image|picture|visual|look|direction|concept|layout))\b/i;

async function changeMade(what, before, after, note, images) {
  if (!images && String(before).trim() === String(after).trim()) return { made: false, missed: ["the edit came back unchanged"] };
  const out = await askTwice(
    `A teammate gave feedback on a Northwind ${what} and it was edited. Was every change the feedback asks for made?

# THE FEEDBACK
${String(note).slice(0, 2000)}

${
  images
    ? "# BEFORE AND AFTER\nThe first attached image is before the edit, the second is after it. Look closely at what the feedback names."
    : `# BEFORE\n${String(before).slice(0, 12000)}\n\n# AFTER\n${String(after).slice(0, 12000)}`
}

Judge only what the feedback asks for, not anything else about it. Answer with one \`\`\`json block: {"made":true or false,"missed":["each requested change that isn't made, short"]}`,
    { tier: "default", task: "made", ...(images ? { images } : {}) },
    (o) => /"made"\s*:/.test(String(o)),
  );
  const jf = lastFence(out, ["json"]),
    v = parseJSON(jf ? jf.body : out.slice(out.indexOf("{"), out.lastIndexOf("}") + 1));
  return v && typeof v.made === "boolean"
    ? { made: v.made || false, missed: (Array.isArray(v.missed) ? v.missed : []).map(String).filter(Boolean).slice(0, 6) }
    : { made: true, missed: [] };
}

async function feedback(text) {
  const job = st.job;
  if (!job || !text.trim() || job.busy) return;
  const f = FMT[job.fmt];
  job.busy = true;
  job.busyAt = Date.now();
  paint();
  const s = step(job, "Reading your feedback");
  try {
    const gkeys = Object.keys(job.groups).filter((g) => job.groups[g].code);
    const shots = [];
    for (const g of gkeys.slice(0, 3)) {
      const b = await shotOf(job, g);
      if (b) shots.push(b);
    }
    const planAsk = () =>
      ask(
        `You are Northwind's creative lead working with a teammate in the Webinar Studio. They gave feedback on a ${f.label}. Decide what to change.

# THE REQUEST
${requestText(f, job.req)}

# CURRENT COPY
${job.copy.slice(0, 12000)}

# CURRENT WORDS ON THE VISUAL
${JSON.stringify(visualWords(job))}

# DESIGN GROUPS (attached: one image of each, in this order)
${gkeys.map((g) => `- ${g}: ${job.groups[g].sizes.join(", ")}; concept: ${job.groups[g].concept || "?"}`).join("\n")}

# CONVERSATION SO FAR
${job.chat
  .slice(-10)
  .map((m) => `${m.who === "me" ? "Teammate" : "You"}: ${m.text}`)
  .join("\n")}

# BRAND RULES (copy must still follow them)
${BRAND.rules}${fitRules(f)}

${dateBlock()}

# LESSONS THE TEAM HAS ALREADY TAUGHT THE STUDIO (ids in brackets)
${lessonsList(f, true) || "(none yet)"}
${
  job.toDesign
    ? `
# THIS PIECE IS WAITING FOR COPY APPROVAL
Nothing is designed yet. Now they check the words; the design starts when they click "Approve copy and design". Change the copy as they ask and put every word that shows on the ad in "words" too, matching the copy exactly. If they say how it should look, put that in design.instructions and tell them you'll use it when it's designed. Set "approved" to true only when they plainly say the copy is approved or tell you to design it now. Never say you are redesigning anything.
`
    : ""
}${
          f.key === "demo"
            ? `
# THE DEMO'S SCENE PLAN
Edit the last scene plan, never write a new one: every scene keeps its screen, its click and its timing unless the change calls for another. Return words.scenes only when scenes change, with every scene and all of its fields, changing only what the note asks for. The design then edits the current program to match.
`
            : ""
        }${
          f.textOnly
            ? `
# THIS PIECE IS TEXT ONLY
It is a text document and never has images, charts or VISUAL lines. Leave design.change false.
`
            : ""
        }${
          docKind(job)
            ? `
# THE FINISHED ${Docs.KINDS[docKind(job)].label.toUpperCase()}
The studio lays the copy out as the finished ${Docs.KINDS[docKind(job)].label} (${
  job.fmt === "deck"
    ? "an editable PowerPoint file with a picture on each slide and the speaker notes; never promise a PDF of it"
    : "a PDF and page images"
}) and rebuilds it after every change. Its look follows the design standard and is fixed; the words, order, sections and VISUAL lines change through "copy".${
  f.noVisual
    ? " This piece has no separate image, so leave design.change false."
    : ""
}
`
            : ""
        }${
          f.kind === "clip" && sceneLayouts(job.scene).length > 1
            ? `
# THE CLIP'S LAYOUT
The recording's layout is now "${layoutOf(job)}". It can be: ${sceneLayouts(job.scene)
                .map((k) => `"${k}" (${layoutName(k)})`)
                .join(
                  ", ",
                )}. If they ask to show one person, both or all the people, the slide or the whole recording, return "layout" with the matching key. These layouts are fixed, so leave design.change false for that.
`
            : ""
        }${
          f.kind === "clip" && window.Clips
            ? `
# THE CLIP'S BACKGROUND
The branded post's background is now "${lookKey(tplOf(job))}". It can be: ${Object.entries(LOOK_NAMES)
                .map(([k, n]) => `"${k}" (${n})`)
                .join(
                  ", ",
                )}. If they ask for a different background or for a clip that looks different from the others, return "background" with a key that isn't the current one, and leave design.change false for that.
For a smaller change to the branded post's look, return "clipLook" with only what changes: "ground" (any of ${Object.entries(
                Clips.GROUNDS,
              )
                .map(([k, g]) => `"${k}" (${g.label})`)
                .join(
                  ", ",
                )}), "card" (true: the speaker in a rounded card; false: edge to edge) and "flip" (true: in 16:9 the words sit on the right). The post is ${JSON.stringify(lookOf(job))} now; everything you leave out stays as it is.
${
  wholeOf(job) || !Object.values(job.groups).some((G) => G.code)
    ? `The branded post is a fixed template: its background, card, side, layout, speaker and cover can change, nothing else. If they ask for something else (moving the caption or the title, other type sizes), make whatever of those options gets closest, and say plainly in "reply" what you changed and what the template can't do. Never say you made a change you didn't.`
    : `The clip also has its own designed version (the design groups above). A design note about it (the caption, the title, where things sit) goes in design.instructions with design.change true: that edits the current design and keeps everything else as it was.`
}
`
            : ""
        }
Answer with one \`\`\`json block:
{"reply":"one or two friendly sentences saying what you'll change (or a question if the feedback is unclear)",
 "edits":[{"find":"text copied exactly from CURRENT COPY, long enough to appear only once","replace":"what it becomes"}] for every copy change, or [] if the copy doesn't change. Change only what the feedback asks for; everything else stays word for word. Each find must match the current copy character for character (same punctuation, capitals and Markdown),
 "copy":"\\"\\" unless they ask to rewrite ALL of the copy: then the complete new copy in Markdown. One finished version: never title, headline or subject line options. Keep its section headings as they are",
 "words":{ ...only the visual words that change (the images say the copy word for word, so make the same change in "copy"): headline, sub, eyebrow, cta, points, slides, scenes, frames, promo (an article's LinkedIn promo image: headline, sub, cta; all three), photo (a photo number from the library or null) } or {},
 "design":{"change":true or false (type size, spacing, white space and placement are design changes even when the note says "text"),"groups":["group keys to redesign, or \\"all\\""],"instructions":"precise art direction for the change","fresh":true only if they want a completely different direction},
 "layout":"for a clip with a choice of layouts: the new layout's key, or \\"\\"",
 "background":"for a clip: the new background's key, or \\"\\"",
 "clipLook":{"ground":"","card":null,"flip":null} for a clip: only what changes, or {},
 "webinar":"yes" only if they now ask for this piece to mention or promote the webinar, "no" if they ask to take it out, else "",
 "approved":true or false (only for a piece waiting for copy approval),
 "sizes":{"add":["WxH sizes they asked to add${
   f.key === "static"
     ? " (display banner sizes only: an image for LinkedIn, Instagram, Meta or X is a social post, so offer to make one instead)"
     : f.group === "Social" ? " (social sizes only: display banners are a static ad set, so offer to make one instead)" : ""
 }"],"remove":["WxH sizes they asked to drop"]},
 "lesson":{"text":"the lasting rule this feedback teaches for FUTURE pieces, written as a short instruction a designer or writer can follow (e.g. 'Carousel slides each get their own image and a clear next cue'), or \"\" when it's a one-off edit about this piece's particular words, facts or a single element's position","scope":"format (this format only) or all (every format)","replaces":"the id of a lesson above that this refines or contradicts, or \"\""}}
Only write a lesson when the feedback reveals a preference or standard the team would want every time; never one already covered by a lesson above.
Photo library:
${photoList()}`,
        { images: shots, tier: "default", task: "plan", data: { job, text } },
      );
    const readPlan = async () => {
      let plan;
      try {
        plan = await planAsk();
      } catch (e) {
        if (STOP_CODES.includes(e?.code)) throw e;
        plan = await planAsk();
      }
      const jf = lastFence(plan, ["json"]),
        o = parseJSON(jf ? jf.body : plan.slice(plan.indexOf("{"), plan.lastIndexOf("}") + 1));
      return o && typeof o === "object" ? o : null;
    };
    const v = (await readPlan()) || (await readPlan());
    if (!v) {
      done(s, "fail", "Couldn't read the feedback");
      say(
        "ai",
        "I couldn't work out the change from that, so nothing changed. Try saying it another way, e.g. which part and what it should become.",
        job,
      );
      job.busy = false;
      paint();
      return;
    }
    const isVid = f.kind === "clip" || f.kind === "video",
      vid0 = isVid ? vidSig(job) : null;
    const bare = leavesNoSize(job, v.sizes);
    if (bare) {
      v.sizes = {};
      v.reply = "";
    }
    if (!bare) say("ai", String(v.reply || "On it."), job);
    else
      say(
        "ai",
        "I kept the sizes as they are: that would remove every one, and a piece needs at least one. Add the size you want first, or delete the piece from the Library.",
        job,
      );
    done(s, "done", "Planned the change");
    paint();
    learn(job, f, v.lesson, text);

    const sz0 = v.sizes || {},
      edits0 = Array.isArray(v.edits)
        ? v.edits.filter((e) => e && typeof e.find === "string" && e.find && typeof e.replace === "string")
        : [];
    if (
      !edits0.length &&
      !(v.copy && String(v.copy).trim().length > 20) &&
      !v.design?.change &&
      !(v.words && Object.keys(v.words).length) &&
      !(sz0.add || []).length &&
      !(sz0.remove || []).length &&
      !v.layout &&
      !v.background &&
      !(v.clipLook && Object.keys(v.clipLook).length) &&
      !v.webinar &&
      v.approved !== true
    ) {
      job.busy = false;
      paint();
      return;
    }
    if (f.kind === "clip" && Object.hasOwn(LOOK_KEYS, v.background || "")) {
      job.look = LOOK_KEYS[v.background];
      job.lookAuto = false;
      job.tpl = null;
      job.lookPick = null;
    }
    if (f.kind === "clip" && v.clipLook && typeof v.clipLook === "object" && window.Clips) {
      const c = v.clipLook,
        pick = {};
      if (Clips.GROUNDS[c.ground]) pick.ground = c.ground;
      if (typeof c.card === "boolean") pick.card = c.card;
      if (typeof c.flip === "boolean") pick.flip = c.flip;
      if (Object.keys(pick).length) {
        job.lookPick = { ...(job.lookPick || {}), ...pick };
        job.lookAuto = false;
        job.tpl = null;
      }
    }
    if (f.kind === "clip" && sceneLayouts(job.scene).includes(v.layout)) {
      job.layout = v.layout;
      if (job.coverAuto) job.coverP = null;
      job.tplFrame = null;
    }
    if (f.kind === "clip" && wholeOf(job)) await clipThumb(job);
    let copyMiss = null;
    if (edits0.length && !(v.copy && String(v.copy).trim().length > 20)) {
      const se = step(job, "Editing the copy");
      let r = applyEdits(job.copy, edits0);
      if (r.miss.length) {
        se.text = "Matching the edits to the copy";
        paint();
        const more = await copyEdits(
          job,
          f,
          text,
          `These finds don't match the current copy exactly, so they weren't applied:\n${
            r.miss.map((x) => "- " + JSON.stringify(x.find)).join("\n")
          }\nGive every edit again with finds copied character for character from the copy below.`,
        );
        if (more.length) r = applyEdits(job.copy, more);
      }
      if (r.out !== job.copy) {
        v.copy = r.out;
        done(se, "done", `Edited the copy (${r.n} change${r.n === 1 ? "" : "s"})`);
      } else {
        done(se, "fail", "The edits didn't match the copy");
        copyMiss = ["the edits didn't match the copy"];
        v.words = v.words && "photo" in v.words ? { photo: v.words.photo } : {};
      }
    }
    if (v.copy && String(v.copy).trim().length > 20) {
      const sc = step(job, "Checking the copy change was made");
      let ck = await changeMade(`${f.label}'s copy`, job.copy, String(v.copy).trim(), text);
      if (!ck.made) {
        sc.text = "Making the copy change that was missed";
        paint();
        const base = String(v.copy).trim(),
          more = await copyEdits(
            job,
            f,
            text,
            `The last edit missed part of the change:\n${ck.missed.map((x) => "- " + x).join("\n")}\nGive edits for what was missed only.`,
            base,
          ),
          r2 = applyEdits(base, more),
          c2 = r2.out;
        if (c2 !== base) {
          const ck2 = await changeMade(`${f.label}'s copy`, job.copy, c2, text);
          ck = ck2;
          if (ck2.made) {
            v.copy = c2;
            v.words = {};
          }
        }
      }
      if (!ck.made) {
        copyMiss = ck.missed;
        v.copy = "";
        if (v.words && "photo" in v.words) v.words = { photo: v.words.photo };
        else v.words = {};
        done(sc, "fail", "The copy change wasn't made, so the copy is unchanged");
      } else done(sc, "done", "Checked: the copy change is made");
    }
    if (copyMiss) {
      say(
        "ai",
        `Claude couldn't make that change to the copy (${copyMiss.join("; ") || "it didn't come through"}), so the copy is unchanged. Try saying it another way, e.g. which line and what it should say.`,
        job,
      );
      const sz = v.sizes || {},
        other =
          v.design?.change ||
          (sz.add || []).length ||
          (sz.remove || []).length ||
          v.layout ||
          v.background ||
          (v.clipLook && Object.keys(v.clipLook).length) ||
          (v.words && Object.keys(v.words).length) ||
          v.webinar ||
          v.approved;
      if (!other) {
        job.busy = false;
        paint();
        return;
      }
    }
    if (v.copy && String(v.copy).trim().length > 20) {
      job.copy = cleanCopy(job, String(v.copy).trim());
      job.figs = figsOf(job.copy);
    }
    if ((copyFirst(f) || LIFTS.has(f.key)) && !v.copy && v.words && typeof v.words === "object") {
      const swap = (was, n) => {
          if (typeof n === "string" && typeof was === "string" && wordKey(n) && wordKey(was) && n !== was)
            v.copy = swapWords(v.copy || job.copy, was, n, was).text;
        },
        b = job.brief;
      for (const k of ["headline", "sub", "eyebrow", "cta"]) swap(b[k], v.words[k]);
      for (const k of ["slides", "scenes", "frames"])
        if (Array.isArray(v.words[k]) && v.words[k].length === b[k]?.length)
          v.words[k].forEach((x, i) => {
            for (const q of ["headline", "sub", "text"]) swap(b[k][i]?.[q], x?.[q]);
          });
      if (Array.isArray(v.words.points) && v.words.points.length === b.points?.length)
        v.words.points.forEach((x, i) => swap(b.points[i], x));
      if (v.words.promo) for (const q of ["headline", "sub"]) swap(b.promo?.[q], v.words.promo[q]);
      if (v.copy) {
        job.copy = String(v.copy).trim();
        job.figs = figsOf(job.copy);
      }
    }
    if ((v.webinar === "yes" && job.req.alone) || (v.webinar === "no" && !job.req.alone && job.req.web)) {
      job.req.alone = v.webinar === "no";
      const w = webOf();
      if (w && !job.req.alone) {
        job.req.source = sourceText(false);
        job.req.cta = w.cta || "Watch the recording";
        job.req.url = w.ctaUrl || "";
      }
    }
    const waiting = !!job.toDesign,
      go = waiting && v.approved === true,
      wordy = v.words && Object.keys(v.words).length > 0,
      newCopy = !!v.copy && String(v.copy).trim().length > 20;
    if (newCopy && wordy) job.wordsSig = docSig(job);
    if (waiting && v.design?.instructions)
      job.brief.art = [job.brief.art, "They asked: " + String(v.design.instructions).slice(0, 600)].filter(Boolean).join(" ");
    if (v.words && typeof v.words === "object") {
      Object.assign(job.brief, v.words);
      if ("photo" in v.words && !(Number.isInteger(v.words.photo) && allPhotos()[v.words.photo])) job.brief.photo = null;
    }
    if (newCopy && tableWords(job)) job.wordsSig = docSig(job);
    let synced = false;
    if ((newCopy || v.design?.change) && !wordy && !waiting)
      try {
        synced = await syncWords(job);
      } catch (e) {
        if (e?.code === "cancelled") throw e;
        say("ai", `The copy is updated, but its new words aren't on the ${pieceNoun(job)} yet. ${sampleErr(e)}`, job);
      }

    const d = v.design || {},
      failed = [],
      before = {};
    if (!waiting && (d.change || synced || (v.words && Object.keys(v.words).length))) {
      const targets = wholeOf(job)
        ? []
        : synced || !d.groups || d.groups.includes("all")
          ? gkeys
          : d.groups.filter((g) => job.groups[g]);
      for (const g of targets) for (const it of itemsOf(job, g)) before[key(it)] = await blobOf(job, key(it));

      const startOver = START_OVER.test(text),
        wordsOnly = !d.change,
        instr = wordsOnly
          ? "Only the approved words changed. Put the new approved words on it, word for word, in the same places and sizes; change nothing else about the design."
          : (d.instructions || text) +
            (synced ? "\nThe approved copy changed: put the new approved words on it, word for word." : "");
      if (startOver && !f.noVisual && !wholeOf(job)) {
        job.recent = [...gkeys.map((g) => job.groups[g].concept).filter(Boolean), ...(job.recent || [])];
        await buildVisuals(job);
      } else {
        await pool(targets, 3, async (g) => {
          job.urls ||= {};
          job.blobs ||= {};
          job.his ||= {};
          const n0 = g.startsWith("fig") ? Number(g.slice(3)) : -1,
            J = job.figs[n0] ? { ...job, fig: job.figs[n0].desc } : job;
          if (J.fig) G0desc(job, g, n0);
          const G = job.groups[g],
            s2 = step(job, `${wordsOnly ? "Putting the new words on" : "Revising"} ${(GROUPS[g] || g).toLowerCase()}`),
            shot = await shotOf(job, g);
          try {
            const mkAsk = (ins) =>
              `${
                designPrompt(f, job.req, J, g, null, true).replace(/# MAKE IT NEW[\s\S]*?(?=# HOW YOU DRAW)/, "")
              }\n\n# THE CURRENT PROGRAM (attached: its render)\n\`\`\`js\n${G.code}\n\`\`\`\n\n# CHANGE REQUESTED BY THE TEAM\n${ins}\nTheir words: "${text.trim()}"\nKeep everything they didn't ask to change. Make the change fully: if they ask for different imagery per slide, every slide gets it.\n\n# ANSWER AS A PATCH\nDon't repeat the whole program. Answer with one \`\`\`js block holding only the top-level functions and consts you change or add, each one complete from its first line (\`function name(\` or \`const NAME =\` at the start of the line) to its end. Anything you leave out stays as it is. Start the block with an updated // CONCEPT: line if the idea changed.`;
            let code = null,
              firstErr = null,
              label = `${wordsOnly ? "Putting the new words on" : "Revising"} ${(GROUPS[g] || g).toLowerCase()}`,
              last = 0;

            const onText = ({ text }) => {
              const n = (String(text).match(/\n/g) || []).length,
                now = Date.now();
              if (now - last < 1200) return;
              last = now;
              s2.text =
                /^\s*Thinking/i.test(text) || !n
                  ? `${label}: thinking it through`
                  : `${label}: writing the change, ${n} lines so far`;
              paint();
            };
            const stop = STOP_CODES;

            if (!wordsOnly && !J.fig && G.code && wordWarn(J, g).some((x) => x.hard)) {
              s2.text = `Putting the approved words on ${(GROUPS[g] || g).toLowerCase()} first`;
              paint();
              const was0 = { code: G.code, concept: G.concept };
              let wcode = null;
              for (let n = 0; n < 2 && !wcode; n++) {
                try {
                  const out = await ask(
                    mkAsk(
                      "Only the approved words changed. Put the approved words on it, word for word, in the same places and sizes; change nothing else about the design.",
                    ),
                    { images: shot ? [shot] : [], tier: "default", task: "patch", data: { job: J, g, text: "", code: G.code } },
                  );
                  const pf = lastFence(out, ["js", "javascript", ""]);
                  const next = pf && applyPatch(G.code, pf.body);
                  if (next) {
                    await loadProg(next).then((p) => p.kill?.());
                    wcode = next;
                  }
                } catch (e) {
                  if (stop.includes(e?.code)) throw e;
                }
              }
              if (wcode) {
                const pw = await loadProg(wcode);
                G.prog?.kill();
                G.prog = pw;
                G.code = wcode;
                G.crit = null;
                await renderGroup(J, g, true);
                if (!(await holdWords(J, g))) {
                  await keepDesign(job, g, was0);
                  throw ownErr("the design couldn't be matched to the approved words first, so it's unchanged", "words");
                }
              }
              s2.text = label;
              paint();
            }
            const ask1 = mkAsk(instr);
            for (let n = 0; n < 2 && !code; n++) {
              if (n) {
                s2.text = `${label}: trying once more`;
                paint();
              }
              try {
                const out = await ask(ask1, {
                  images: shot ? [shot] : [],
                  onText,
                  tier: "default",
                  task: "patch",
                  data: { job: J, g, text: wordsOnly ? "" : text, code: G.code },
                });
                const pf = lastFence(out, ["js", "javascript", ""]);
                const next = pf && applyPatch(G.code, pf.body);
                if (next) {
                  await loadProg(next).then((p) => p.kill?.());
                  code = next;
                }
              } catch (e) {
                if (stop.includes(e?.code)) throw e;
                firstErr = e;
              }
            }
            if (!code && !startOver)
              throw ownErr(
                (wordsOnly
                  ? "the words couldn't be swapped on the current design, so it's unchanged"
                  : "the edit didn't come back, so the design is unchanged") +
                  (firstErr ? ` (${String(firstErr.message || firstErr.code || "no reason given").slice(0, 80)})` : ""),
                "notmade",
              );
            if (!code) {
              label = `Redesigning ${(GROUPS[g] || g).toLowerCase()} around your note`;
              s2.text = label;
              paint();
              const out = await ask(
                `${designPrompt(f, job.req, J, g, null)}\n\n# THE TEAM'S NOTE ON THE LAST VERSION (make this the heart of the new design)\n${instr}\nTheir words: "${text.trim()}"\nThe last version's idea was: ${G.concept || "?"}. Keep its approved words; change the design as they asked.`,
                { onText, images: await refBlobs(job), task: "design", data: { job: J, g } },
              );
              const ff = lastFence(out, ["js", "javascript", ""]);
              if (ff) code = ff.body;
            }
            if (!code) throw firstErr || new Error("No program came back.");
            const cf = { body: code },
              old = { code: G.code, concept: G.concept };
            const p = await loadProg(cf.body);
            G.prog?.kill();
            G.prog = p;
            G.code = cf.body;
            G.concept = (cf.body.match(/CONCEPT:\s*(.+)/) || [])[1]?.trim() || G.concept;
            G.crit = null;
            const warn = await renderGroup(J, g, true);
            if (warn.length) await critique(J, g);
            if (!(await holdWords(J, g)) && !J.fig) {
              await keepDesign(job, g, old);
              throw ownErr("the new design didn't keep the approved words, so the last design stays", "words");
            }

            if (shot && d.change && !synced) {
              s2.text = `Checking the change shows in ${(GROUPS[g] || g).toLowerCase()}`;
              paint();
              const it0 = itemsOf(job, g)[0],
                same = async () => {
                  const a = before[key(it0)],
                    b = it0 && (await blobOf(job, key(it0)));
                  return !!(a && b && a.size === b.size && (await sameBytes(a, b)));
                };
              let ck = (await same())
                ? { made: false, missed: ["the redraw came out identical"] }
                : await changeMade(`${f.label}'s design`, null, null, instr, [shot, await shotOf(job, g)]);
              if (!ck.made) {
                s2.text = `Making the design change that was missed`;
                paint();
                try {
                  const out = await ask(
                    `${ask1}\n\n# THE LAST EDIT MISSED THIS\n${ck.missed.map((x) => "- " + x).join("\n")}\nThe attached render is the current program's. Make exactly what was missed, and keep everything else.`
                      .split(old.code)
                      .join(G.code),
                    { images: [await shotOf(job, g)], tier: "default", task: "patch", data: { job: J, g, text, code: G.code } },
                  );
                  const pf = lastFence(out, ["js", "javascript", ""]),
                    next = pf && applyPatch(G.code, pf.body);
                  if (next) {
                    const p2 = await loadProg(next);
                    G.prog?.kill();
                    G.prog = p2;
                    G.code = next;
                    G.crit = null;
                    await renderGroup(J, g, true);
                    if (!(await holdWords(J, g)) && !J.fig) ck = { made: false, missed: ["the edit lost approved words"] };
                    else
                      ck = (await same())
                        ? { made: false, missed: ["the redraw came out identical"] }
                        : await changeMade(`${f.label}'s design`, null, null, instr, [shot, await shotOf(job, g)]);
                  }
                } catch (e) {
                  if (stop.includes(e?.code)) throw e;
                }
                if (!ck.made) {
                  await keepDesign(job, g, old);
                  throw ownErr(
                    `the change didn't show (${ck.missed.join("; ") || "Claude couldn't make it"}), so the last design stays. Try saying it another way`,
                    "notmade",
                  );
                }
              }
            }
            done(s2, "done", `Revised ${(GROUPS[g] || g).toLowerCase()}`);
          } catch (e) {
            const why = (OWN_ERR.includes(e?.code) ? String(e.message) : sampleErr(e)).slice(0, 200);
            failed.push({ g, why });
            done(s2, "fail", `Couldn't revise ${(GROUPS[g] || g).toLowerCase()}: ${why}`);
          }
        });
      }
    }
    await resize(job, v.sizes || {});
    for (const g of Object.keys(job.groups))
      if (!g.startsWith("fig") && job.groups[g].code && !(job.harvestedCodes || []).includes(job.groups[g].code)) {
        countUses(job.groups[g].code);
        await harvest(job, g);
      }
    if (failed.length) {
      const names = failed.map((x) => (GROUPS[x.g] || x.g).toLowerCase()).join(" and ");
      say(
        "ai",
        `I couldn't redraw the ${names} this time (${failed[0].why}), so the visuals are unchanged${v.copy ? " but the copy is updated" : ""}. Send your note again and I'll retry the design.`,
        job,
      );
    }

    if (docKind(job) && (!job.doc || job.doc.sig !== docSig(job) || Object.keys(before).length || d.change))
      await buildDoc(job, d.instructions ? `${d.instructions} (their words: ${text.trim()})` : text.trim());
    if (wordy && !waiting && newCopy) job.wordsSig = docSig(job);
    job.gaps = wordGaps(job);
    if (go && !newCopy && !wordy) {
      job.busy = false;
      return await designApproved(job);
    }
    snapshot(job, (failed.length ? "copy only: " : "") + text.trim().slice(0, 60));
    await persist(job);
    if (go) {
      job.busy = false;
      return await designApproved(job);
    }

    const ks = Object.keys(before);
    let changed = 0;
    for (const k of ks) {
      const a = before[k],
        b = job.blobs?.[k];
      if (!a || !b || a.size !== b.size || !(await sameBytes(a, b))) changed++;
    }
    const vn = `v${job.versions.length}${job.saveErr ? " in this tab only" : ""}`,
      copyNote = v.copy && String(v.copy).trim().length > 20 ? " and the copy" : "";
    if (failed.length) {
    } else if (isVid && !copyNote && vid0 === vidSig(job) && (d.change || v.clipLook || v.background || v.layout))
      say(
        "ai",
        f.kind === "clip"
          ? "That didn't change the video. From the message box a branded post can change its background color, the card, which side the speaker is on, the layout, and any design Claude drew on it; the captions follow the transcript, and the clip's start and end are set in the clip panel. Tell me which of those to change."
          : "That didn't change the video. From the message box a video can change its design, its scenes (what each one shows, the screen and what the cursor clicks), and the words on screen. Tell me which of those to change.",
        job,
      );
    else if (ks.length && !changed)
      say(
        "ai",
        `Done, but the redraw came out identical to before, so nothing visible changed (saved as ${vn}). Tell me again with a bit more detail, e.g. which slide and what should move, and I'll take another pass.`,
        job,
      );
    else if (ks.length)
      say(
        "ai",
        `Done. ${changed} of ${ks.length} image${ks.length > 1 ? "s" : ""}${copyNote} updated, saved as ${vn}. Have a look and tell me what to change next.`,
        job,
      );
    else
      say(
        "ai",
        `Done. ${copyNote ? "The copy is updated" : "Updated"}${
          job.doc && job.doc.sig === docSig(job)
            ? ` and the finished ${job.doc.label} is rebuilt`
            : ""
        }, saved as ${vn}.${waiting ? " Click \u201cApprove copy and design\u201d when it reads right." : ""}`,
        job,
      );
    if (isVid && vid0 !== vidSig(job)) {
      const make = f.kind === "clip" ? "Make the branded post" : "MP4 video, in the ⋯ menu under the video";
      if (f.kind === "clip" && !st.clip.file)
        say(
          "ai",
          "The change is saved, but the recording isn't open in this page, so it can't show on the video yet. Attach the speaker video again to see it and make the post.",
          job,
        );
      else if (job.recSig)
        say(
          "ai",
          `The video you made earlier still shows the old version. Click ${make} to make it again with this change.`,
          job,
        );
      else say("ai", `The change is saved for when you make the video (${make}).`, job);
    }
  } catch (e) {
    done(s, "fail", sampleErr(e));
    say("ai", "Something went wrong on my side: " + sampleErr(e), job);
  }
  job.busy = false;
  paint();
}

async function sameBytes(a, b) {
  try {
    const [x, y] = await Promise.all([a.arrayBuffer(), b.arrayBuffer()]);
    if (x.byteLength !== y.byteLength) return false;
    const p = new Uint8Array(x),
      q = new Uint8Array(y);
    for (let i = 0; i < p.length; i++) if (p[i] !== q[i]) return false;
    return true;
  } catch {
    return false;
  }
}

function normSize(z) {
  const m = String(z)
    .toLowerCase()
    .replace(/\s/g, "")
    .match(/^(\d{2,4})[x×*](\d{2,4})$/);
  return m ? `${Math.max(16, Math.min(4000, +m[1]))}x${Math.max(16, Math.min(4000, +m[2]))}` : null;
}

// True when taking away the sizes asked for, after adding any, would leave the piece with none.
function leavesNoSize(job, sz) {
  const cut = (sz?.remove || []).map(normSize),
    have = Object.entries(job.groups).flatMap(([g, G]) => (g.startsWith("fig") ? [] : G.sizes)),
    add = (sz?.add || []).map(normSize).filter((z) => z && !have.includes(z) && sizeFits(FMT[job.fmt], z));
  return have.some((z) => cut.includes(z)) && !add.length && have.every((z) => cut.includes(z));
}

async function resize(job, sz) {
  const f = FMT[job.fmt];
  if (f.kind === "frames") return;
  const have = new Set(Object.values(job.groups).flatMap((G) => G.sizes));
  const rem = (sz.remove || []).map(normSize).filter((z) => z && have.has(z)),
    add = (sz.add || [])
      .map(normSize)
      .filter((z) => z && !have.has(z) && sizeFits(f, z))
      .slice(0, 8);
  for (const z of rem)
    for (const [g, G] of Object.entries(job.groups)) {
      if (g.startsWith("fig")) continue;
      G.sizes = G.sizes.filter((x) => x !== z);
      if (!G.sizes.length && Object.keys(job.groups).filter((k) => !k.startsWith("fig")).length > 1) {
        G.prog?.kill();
        delete job.groups[g];
        if (job.primary === g) job.primary = Object.keys(job.groups).find((k) => !k.startsWith("fig"));
      }
    }
  const fresh = new Set();
  for (const z of add) {
    const g = f.kind === "carousel" ? "carousel" : job.groups.wide ? groupOf(z) : groupFor(f, z);
    if (job.groups[g]) job.groups[g].sizes.push(z);
    else {
      job.groups[g] = { sizes: [z] };
      fresh.add(g);
    }
  }
  job.req.sizes = Object.entries(job.groups)
    .filter(([g]) => !g.startsWith("fig"))
    .flatMap(([, G]) => G.sizes);
  if (job.toDesign) {
    paint();
    return;
  }
  for (const g of Object.keys(job.groups))
    if (!fresh.has(g) && !g.startsWith("fig") && job.groups[g].prog && add.some((z) => job.groups[g].sizes.includes(z)))
      await renderGroup(job, g, true);
  const P = job.groups[job.primary],
    ref = P?.prog ? { code: P.code, sizes: P.sizes, shot: await shotOf(job, job.primary) } : null;
  await pool([...fresh], 3, (g) => drawGroup(job, g, ref));
  paint();
}

async function restore(job, i) {
  const v = job.versions[i];
  if (!v || job.busy) return;
  job.busy = true;
  job.copy = v.copy;
  job.brief = JSON.parse(JSON.stringify(v.brief));
  job.ver = i;
  // Versions saved before sizes were kept have them only beside their designs.
  const coded = Object.entries(v.codes || {}).map(([g, c]) => [g, c.sizes]),
    sizes = v.sizes || (coded.length ? Object.fromEntries(coded) : null);
  if (sizes) {
    for (const [g, G] of Object.entries(job.groups))
      if (!g.startsWith("fig") && !sizes[g]) {
        G.prog?.kill();
        delete job.groups[g];
      }
    for (const [g, z] of Object.entries(sizes)) (job.groups[g] ||= {}).sizes = [...z];
    if (!job.groups[job.primary]) job.primary = Object.keys(sizes)[0];
    job.req.sizes = Object.entries(sizes)
      .filter(([g]) => !g.startsWith("fig"))
      .flatMap(([, z]) => z);
  }
  job.wordsSig = v.wordsSig ?? docSig(job);
  if (copyFirst(FMT[job.fmt])) {
    job.toDesign = !Object.keys(v.codes || {}).length;
    if (job.toDesign) {
      stopAll();
      for (const G of Object.values(job.groups)) {
        G.prog?.kill();
        Object.assign(G, {
          prog: null,
          code: "",
          concept: "",
          crit: null,
          warn: null,
          fallback: false,
          err: "",
          imgs: null,
          his: null,
          imgSig: "",
        });
      }
      job.urls = {};
      job.blobs = {};
      job.his = {};
      job.lo = {};
      job.house = null;
    }
  }
  paint();
  for (const [g, c] of Object.entries(v.codes)) {
    const G = (job.groups[g] ||= { sizes: [...c.sizes] });
    try {
      if (!c.code && c.codeAt) c.code = await getCode(job.id, c.codeAt);
      const p = await loadProg(c.code);
      G.prog?.kill();
      G.prog = p;
      G.code = c.code;
      G.concept = c.concept;
      await renderGroup(job, g, false);
    } catch (e) {
      if (G.prog) await renderGroup(job, g, false);
      toast(`The ${(GROUPS[g] || g).toLowerCase()} from this version couldn't be opened, so the current design stays: ${sampleErr(e)}`);
    }
  }
  job.gaps = wordGaps(job);
  job.busy = false;
  paint();
}

async function houseCheck(job, g) {
  const G = job.groups[g];
  if (!G?.prog) return;
  if (G.warn?.length) await critique(job, g);
  else G.crit = { verdict: "ship", caught: [], fixed: [], images: false, house: true };
  await holdWords(job, g);
}

async function switchStyle(job, k) {
  if (job.busy) return;
  const f = FMT[job.fmt];
  job.busy = true;
  job.busyAt = Date.now();
  paint();
  try {
    if (k === "fresh") {
      say("ai", "Designing something new for this one, from scratch.", job);
      job.house = null;
      const keep = job.req.style;
      job.req.style = "fresh";
      await buildVisuals(job);
      job.req.style = keep;
      job.gaps = wordGaps(job);
      if (job.kept?.includes(job.primary)) {
        say("ai", "The new design couldn't hold the approved words, so I kept the one you had. Try New design again.", job);
        return;
      }
      snapshot(job, "Fresh design");
    } else {
      const style = styleOf(f, k);
      if (!style) return;
      if (!(await applyStyle(job, style, `Switching to ${style.name}`))) {
        say("ai", `${style.name} didn't draw for this piece, so nothing changed.`, job);
        return;
      }
      await pool(
        Object.keys(job.groups).filter((g) => !g.startsWith("fig")),
        3,
        (g) => houseCheck(job, g),
      );
      job.gaps = wordGaps(job);
      snapshot(job, `Style: ${style.name}`);
    }
    await persist(job);
    say(
      "ai",
      `Done. ${k === "fresh" ? "A fresh design" : styleOf(f, k).name} is on every size, saved as v${job.versions.length}.`,
      job,
    );
  } finally {
    job.busy = false;
    paint();
  }
}

async function makeHouse(job) {
  const f = FMT[job.fmt],
    G = job.groups[job.primary];
  if (job.busy || !G?.code || !db) return;
  job.busy = true;
  job.busyAt = Date.now();
  paint();
  const s = step(job, "Turning this design into a house style");
  try {
    const sizes = [...new Set([...(f.sizes || []), ...(f.opts || [])])];
    const out = await ask(
      `You are Northwind's creative technologist. The team loves the design below and wants it as a HOUSE STYLE: a reusable template the studio applies to future campaigns by swapping in new words.

Rewrite the program so it looks exactly the same for these words, but every piece of text comes from one line that must read, on its own line near the top:
const WORDS = ${JSON.stringify(houseWords(job))};
${
  f.kind === "carousel"
    ? `Keys: eyebrow (the series label), cta (strings, may be ""), slides (an array of {kind, headline, sub}; kind is cover, step, stat, quote, point or cta; the first is the cover, the last the CTA). Set const SLIDES = WORDS.slides.length. Nothing else may be hard-coded text. It must still compose well for 4-10 slides, for every kind of slide, when words are longer or shorter, and at every one of these sizes`
    : `Keys: headline, sub, eyebrow, cta (strings, any may be ""), points (0-5 strings of up to 6 words). Nothing else may be hard-coded text. It must still compose well when words are longer or shorter, when points are missing or there are 2-5 of them, when cta is "" (then no button at all), and at every one of these sizes`
}: ${sizes.join(", ")}. Fit text with K.fit; drop secondary parts on tiny banners before shrinking text. Keep the second line "// HOUSE: <short key>" under the CONCEPT line.

${kitDoc()}

# THE DESIGN (attached: its render)
\`\`\`js
${G.code}
\`\`\`

Answer with a \`\`\`json block {"name":"2-3 word style name","desc":"one sentence on what it looks like"} and then one \`\`\`js block with the complete program.`,
      { images: [await shotOf(job, job.primary)].filter(Boolean), task: "component" },
    );
    const meta = JSON.parse((out.match(/```json\s*([\s\S]*?)```/) || [])[1] || "{}"),
      code = (out.match(/```js\s*([\s\S]*?)```/) || [])[1];
    if (!code || !/^const WORDS\s*=/m.test(code)) throw new Error("the template came back without its WORDS line");
    const p = await loadProg(code);
    for (const z of G.sizes.slice(0, 2)) {
      const [W, H] = sizeWH(z);
      await p.render(W, H, { as: "png" });
    }
    p.kill();
    const name = String(meta.name || G.concept || "House style").slice(0, 40);
    await db.collection("styles").add({
      name,
      desc: String(meta.desc || "").slice(0, 200),
      code,
      fmt: job.fmt,
      from: job.title || "",
      by: uid || null,
      at: Date.now(),
    });
    done(s, "done", `Saved ${name} as a house style`);
    say(
      "ai",
      `Saved "${name}" as a house style. New ${f.label.toLowerCase()}s can start from it, and it's in the Style row on every ${f.label.toLowerCase()}.`,
      job,
    );
  } catch (e) {
    done(s, "fail", "Couldn't make it a house style: " + sampleErr(e));
    say("ai", `I couldn't turn this into a house style. ${sampleErr(e)}`, job);
  } finally {
    job.busy = false;
    paint();
  }
}

const G0desc = (job, g, i) => {
  if (job.groups[g]) job.groups[g].figDesc = job.figs[i].desc;
};

async function designFigures(job, onlyChanged) {
  const todo = job.figs
    .map((x, i) => i)
    .filter((i) => {
      const G = job.groups["fig" + i];
      return (
        !onlyChanged || !G?.prog || (G.figDesc && G.figDesc !== job.figs[i].desc) || (job.fmt === "deck" && !deckPicOk(job, i))
      );
    });
  if (job.busy || !todo.length) return;
  job.busy = true;
  job.busyAt ||= Date.now();
  job.figErr = "";
  const n0 = job.steps.length;
  let made = job.figs.length - todo.length;
  const count = () => {
    if (docKind(job))
      job.chartNow = `Making ${job.fmt === "deck" ? "picture" : "chart"} ${Math.min(made + 1, job.figs.length)} of ${job.figs.length}`;
    paint();
  };
  count();
  // Shared by the copies of the job below, or pictures drawn side by side would each keep only their own.
  for (const k of ["urls", "blobs", "his"]) job[k] ||= {};
  await pool(todo, 2, async (i) => {
    try {
      const g = "fig" + i;
      job.groups[g]?.prog?.kill?.();
      job.groups[g] = { sizes: [job.fmt === "deck" ? deckPicSize(job, i) : "1600x900"], figDesc: job.figs[i].desc };
      const sub = { ...job, brief: { ...job.brief, headline: "", sub: "", cta: "", points: [] }, fig: job.figs[i].desc, figN: i };
      sub.groups = job.groups;
      sub.steps = job.steps;
      const ok = await design(sub, g, null);
      if (ok) {
        await critique(sub, g);
        await holdWords(sub, g);
        if (job.fmt === "deck") job.groups[g].slideFor = deckSig(deckSlot(job, i).p);
      }
    } catch (e) {
      job.figErr = sampleErr(e);
    }
    made++;
    count();
  });
  job.chartNow = "";
  for (const x of job.steps.slice(n0)) if (x.state === "run") done(x, "fail", x.text + ": didn't finish");
  snapshot(job, "Designed the visuals");
  job.busy = false;
  paint();
  await persist(job);
}
