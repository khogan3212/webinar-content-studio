/* From a request to a finished piece: ask(), create(), draw, critique, check the words, build, save. */

const groupFor = (f, z) => (f.key === "thought" ? (z === "1200x627" ? "promo" : "cover") : groupOf(z));

function groupsFor(f, sizes) {
  if (f.kind === "carousel") return { carousel: { sizes } };
  if (f.kind === "frames") return { frames: { sizes: [...new Set(sizes)] } };
  const g = {};
  for (const z of sizes) {
    const k = groupFor(f, z);
    (g[k] ||= { sizes: [] }).sizes.push(z);
  }
  return g;
}

function newJob(r) {
  const f = FMT[r.fmt],
    gs = groupsFor(f, r.sizes);
  return {
    id: "c" + uidOf(),
    fmt: r.fmt,
    req: r,
    title: "",
    copy: "",
    brief: {},
    groups: gs,
    primary: Object.keys(gs)[0],
    steps: [],
    versions: [],
    chat: [],
    at: Date.now(),
    by: uid,
    figs: [],
    toDesign: copyFirst(f),
    recent: st.lib.map((x) => x.concept).filter(Boolean),
  };
}

function step(job, text, state = "run") {
  const s = { text, state };
  job.steps.push(s);
  paint();
  return s;
}

function done(s, state = "done", text) {
  s.state = state;
  if (text) s.text = text;
  paint();
}

async function ask(prompt, opt = {}) {
  if (!sample) throw { code: "not_granted" };
  const { signal } = stopper,
    o = { modelTier: opt.tier || "complex", cache: false, signal };
  if (signal.aborted) throw ownErr("Stopped.", "cancelled");
  if (opt.images?.length && canImages) o.images = opt.images;
  if (opt.onText) o.onText = opt.onText;
  if (sample.offline) Object.assign(o, { task: opt.task, data: opt.data || {} });
  let onStop;
  const stopped = new Promise((_, no) => {
    onStop = () => no(ownErr("Stopped.", "cancelled"));
    signal.addEventListener("abort", onStop);
  });
  try {
    const res = await Promise.race([sample(prompt, o), stopped]);
    return String(res?.text || "");
  } finally {
    signal.removeEventListener("abort", onStop);
  }
}

// Stop ends every model call in flight and refuses new ones until the work that was running has wound down.
let stopper = new AbortController();
const working = () => st.talking || st.jobs.some((j) => j.busy || !j.finished);

function stopWork() {
  st.queue = [];
  stopper.abort();
  syncComposer();
}

function stopReset() {
  if (stopper.signal.aborted && !working()) stopper = new AbortController();
}

const cleanCopy = (job, t) =>
  FMT[job.fmt]?.textOnly
    ? String(t)
        .split("\n")
        .filter((l) => !/^\s*(?:\*\*)?(?:VISUAL|VIDEO|IMAGE):/i.test(l))
        .join("\n")
        .replace(/\n{3,}/g, "\n\n")
        .trim()
    : t;

const copyFirst = (f) => f?.kind === "ad" || f?.key === "static";

async function syncWords(job, clipToo) {
  const f = FMT[job.fmt];
  if (copyFirst(f)) {
    const was = JSON.stringify(visualWords(job));
    if (tableWords(job)) {
      job.wordsSig = docSig(job);
      return JSON.stringify(visualWords(job)) !== was;
    }
  }
  if (!job.wordsSig || job.wordsSig === docSig(job)) return false;
  const b = job.brief,
    was = JSON.stringify(visualWords(job)),
    moved = () => JSON.stringify(visualWords(job)) !== was;
  if ((f.kind === "clip" && !clipToo) || f.noVisual) {
    job.wordsSig = docSig(job);
    return false;
  }
  const s = step(job, "Reading your edits to the copy"),
    o = {
      headline: b.headline || "",
      sub: b.sub || "",
      eyebrow: b.eyebrow || "",
      cta: b.cta || "",
      points: (b.points || []).map(pointText),
    };
  for (const k of ["quote", "slides", "scenes", "frames", "promo"])
    if (b[k] && (Array.isArray(b[k]) ? b[k].length : flatWords(b[k]).some(wordKey))) o[k] = b[k];
  try {
    const out = await ask(
      `A teammate edited and approved the copy of a Northwind ${f.label}. Update the words the designer will draw so they match it.\n\n# THE APPROVED COPY\n${job.copy.slice(0, 16000)}\n\n# THE WORDS BEFORE THE EDIT\n${JSON.stringify(o)}\n\nUse the approved copy's words exactly; never add, shorten or improve any. Keep a value as it is when the copy didn't change it. For a set with several platforms, take the words that go on the image. Keep every field of every item, and add or remove items only when the copy did.\n\nAnswer with one \`\`\`json block in the same shape, with the same keys.`,
      { tier: "default", task: "words", data: { copy: job.copy, words: o, job } },
    );
    const jf = lastFence(out, ["json"]),
      v = parseJSON(jf ? jf.body : out);
    if (!v || (b.headline && !v.headline)) throw new Error("the edited words came back unreadable");
    for (const k of ["headline", "sub", "eyebrow", "cta"]) if (typeof v[k] === "string") b[k] = v[k].trim();
    if (Array.isArray(v.points)) b.points = v.points.filter((x) => typeof x === "string");
    for (const k of ["slides", "scenes", "frames"])
      if (o[k] && Array.isArray(v[k]) && v[k].length && v[k].every((x) => x && typeof x === "object"))
        b[k] = v[k].map((x, i) => ({ ...(b[k][i] || {}), ...x }));
    for (const k of ["quote", "promo"]) if (o[k] && v[k] && typeof v[k] === "object") b[k] = { ...b[k], ...v[k] };
    await liftWords(job);
    const stale = staleWords(job);
    if (stale.length)
      throw ownErr(`I couldn't tell what \u201c${stale[0]}\u201d should say now. Tell me in the chat, for example: change \u201cold words\u201d to \u201cnew words\u201d.`, "words");
    job.wordsSig = docSig(job);
    done(s, "done", "Using your edited copy");
    return moved();
  } catch (e) {
    done(s, "fail", "Couldn't read your edits");
    throw e;
  }
}

async function designApproved(job, b0) {
  if (!job?.toDesign || job.busy || !job.finished) return;
  const b = b0 || (job.saved ? buildAdd({ design: job.id }) : null),
    from = job.steps.length;
  job.toDesign = false;
  job.finished = false;
  job.busyAt = Date.now();
  job.editCopy = false;
  paint();
  try {
    await loadPhotos();
    await syncWords(job);
    await buildVisuals(job);
    if (job.harvestable && job.groups[job.primary]?.code) {
      countUses(job.groups[job.primary].code);
      await harvest(job, job.primary);
    }
    job.gaps = wordGaps(job);
    snapshot(job, "First design");
    job.finished = true;
    paint();
    await persist(job);
    if (job.gaps.length)
      say(
        "ai",
        `${job.title.replace(/[.?!]+$/, "")} is designed, except ${sizesIn(job, job.gaps)}: those designs couldn't hold the approved words, so I left them out. Click \u201cFinish the ad\u201d to try them again.`,
        job,
      );
    else
      say(
        "ai",
        `${job.title.replace(/[.?!]+$/, "")} is designed: ${job.req.sizes.join(", ")}.${cutShort()} Tell me what to change, or ask for another piece.`,
        job,
      );
  } catch (e) {
    for (const x of job.steps.slice(from)) if (x.state === "run") x.state = "fail";
    job.toDesign = true;
    job.finished = true;
    say(
      "ai",
      `The design didn't finish: ${sampleErr(e)} Your copy is safe. Click \u201cApprove copy and design\u201d to try again.`,
      job,
    );
  } finally {
    buildDone(b);
    paint();
    drawThread();
  }
}

async function writeCopy(job) {
  const f = FMT[job.fmt],
    r = job.req,
    s = step(job, "Writing the copy");
  const text = await ask(copyPrompt(f, r), {
    tier: f.kind === "doc" ? "default" : "complex",
    task: "copy",
    data: { f, r },
    onText: ({ text }) => {
      job.copy = text.replace(/```json[\s\S]*$/, "");
      job.streaming = true;
      paintCopy(job);
    },
  });
  job.streaming = false;
  const fence = lastFence(text, ["json"]);
  let brief = fence ? parseJSON(fence.body) : null;
  job.copy = cleanCopy(job, (fence ? text.slice(0, fence.index) : text).trim());
  if (!brief) {
    brief = {
      headline:
        r.head ||
        [...job.copy.matchAll(/^#+\s*(.+)$/gm)]
          .map((m) => m[1].trim())
          .find((h) => !Object.values(COPY_TABS[f.key] || {}).includes(h)) ||
        r.brief.slice(0, 60),
      sub: r.sub,
      cta: r.cta || "Learn more",
      points: [],
    };
  }
  if (r.head) brief.headline = r.head;
  if (r.sub) brief.sub = r.sub;
  if (r.cta) brief.cta = r.cta;
  if (r.photo === "none") brief.photo = null;
  else if (r.photo !== "auto") brief.photo = Number(r.photo);
  else if (!Number.isInteger(brief.photo) || !allPhotos()[brief.photo]) brief.photo = null;
  if (brief.photo != null) {
    brief.photoUrl = allPhotos()[brief.photo].url;
    brief.photoDesc = allPhotos()[brief.photo].desc;
  }
  job.brief = brief;
  job.title = brief.title || brief.headline || f.label;
  job.figs = figsOf(job.copy);
  tableWords(job);
  done(s, "done", "Wrote the copy");
  await standAlone(job);
  await freshDates(job);
  await fitCopy(job);
  await liftWords(job);
  if (f.kind !== "clip") job.title = brief.title || brief.headline || f.label;
  job.wordsSig = docSig(job);
}

const TOP = /^(?:async\s+)?function\s+([\w$]+)|^(?:const|let|var)\s+([\w$]+)/;

function topBlocks(code) {
  const lines = String(code).split("\n"),
    out = [];
  let cur = null,
    head = [];
  lines.forEach((ln, i) => {
    const m = ln.match(TOP);
    if (m) {
      cur = { name: m[1] || m[2], lines: [ln] };
      out.push(cur);
    } else if (cur) cur.lines.push(ln);
    else head.push(ln);
  });
  return { head, blocks: out };
}

function applyPatch(code, patch) {
  const base = topBlocks(code),
    add = topBlocks(patch).blocks;
  if (!add.length) return null;
  const byName = new Map(base.blocks.map((b, i) => [b.name, i]));
  for (const b of add) {
    if (byName.has(b.name)) base.blocks[byName.get(b.name)] = b;
    else {
      byName.set(b.name, base.blocks.length);
      base.blocks.push(b);
    }
  }
  const concept = (patch.match(/\/\/\s*CONCEPT:.*$/m) || [])[0],
    head = concept ? base.head.map((l) => (/\/\/\s*CONCEPT:/.test(l) ? concept : l)) : base.head;
  return [...head, ...base.blocks.flatMap((b) => b.lines)].join("\n");
}

async function loadProg(code, comps) {
  const p = new Prog(code, comps),
    r = await p.ready;
  if (r.error) {
    p.kill();
    throw new Error(r.error);
  }
  return p;
}

function extrasFor(job, g, z, i) {
  const f = FMT[job.fmt],
    X = { pick: job.brief.photo };
  if (f.kind === "carousel") {
    X.slide = i;
    X.slides = job.groups[g].prog?.slides || job.brief.slides?.length || 1;
  }
  if (f.kind === "frames") {
    X.frame = i;
    X.frameName = f.frames[i][0];
  }
  if (f.kind === "clip") Object.assign(X, { clip: clipTiming(job), speaker: job.req.speaker, cue: "", vt: 0 });
  return X;
}

function itemsOf(job, g) {
  const f = FMT[job.fmt],
    G = job.groups[g];
  if (f.kind === "carousel") {
    const n = G.prog?.slides || job.brief.slides?.length || 6;
    return G.sizes.flatMap((z) => Array.from({ length: n }, (_, i) => ({ g, z, i, label: `Slide ${i + 1} · ${z}` })));
  }
  if (f.kind === "frames") return f.frames.map(([name, z], i) => ({ g, z, i, label: `${name} · ${z}` }));
  if (g.startsWith("fig")) return [{ g, z: G.sizes[0], i: 0, label: `Visual ${Number(g.slice(3)) + 1} · ${G.sizes[0]}` }];
  return G.sizes.map((z) => ({
    g,
    z,
    i: 0,
    label: g === "cover" ? `Cover · ${z}` : g === "promo" ? `LinkedIn promo · ${z}` : z,
  }));
}

const key = (it) => `${it.g}|${it.z}|${it.i}`;

const picBig = (z) => {
  const [w, h] = sizeWH(z),
    r = w / h;
  return (w * h || 0) * (r > 2.6 || r < 0.4 ? 0.5 : 1);
};

function shownFirst(fmt, its) {
  if (FMT[fmt]?.kind === "frames") return its;
  const tier = (g) => (g.startsWith("fig") ? 2 : g === "promo" ? 1 : 0);
  const lead = (z) => (String(z).split("#")[0] === "1200x627" ? 1 : 0);
  return its
    .map((it, n) => [it, n])
    .sort(
      ([a, n], [b, m]) =>
        tier(a.g) - tier(b.g) || (tier(a.g) === 2 ? 0 : lead(b.z) - lead(a.z) || picBig(b.z) - picBig(a.z)) || a.i - b.i || n - m,
    )
    .map((x) => x[0]);
}

function leadPic(fmt, groups) {
  const its = [];
  for (const [g, G] of Object.entries(groups || {}))
    if (!g.startsWith("fig"))
      for (const k of Object.keys(G?.imgs || G?.his || {})) {
        const [, z, i] = k.split("|");
        if (z) its.push({ g, z, i: Number(i) || 0, k });
      }
  if (FMT[fmt]?.kind === "frames") its.sort((a, b) => a.i - b.i);
  const it = shownFirst(fmt, its)[0],
    G = it && groups[it.g];
  return it ? G.his?.[it.k] || G.imgs?.[it.k] || null : null;
}

const hashStr = (s) => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
};

const imgSig = (job, g) => {
  const G = job.groups[g];
  return hashStr(`${G.code}|${(G.sizes || []).join(",")}|${job.brief?.photoUrl || ""}|${JSON.stringify(visualWords(job))}`);
};

async function blobOf(job, k) {
  if (job.blobs?.[k]) return job.blobs[k];
  const u = job.lo?.[k] || (job.his?.[k] ? null : job.urls?.[k]);
  if (!u) return null;
  try {
    const b = await (await fetch(u)).blob();
    (job.blobs ||= {})[k] = b;
    return b;
  } catch {
    return null;
  }
}

async function storeImages(job) {
  if (!assets) return;
  for (const [g, G] of Object.entries(job.groups)) {
    if (!G.code || !G.prog) continue;
    const sig = imgSig(job, g),
      items = itemsOf(job, g);
    if (G.imgSig === sig && items.every((it) => G.imgs?.[key(it)] && (G.his?.[key(it)] || !job.his?.[key(it)]))) continue;
    if (!items.every((it) => job.blobs?.[key(it)])) continue;
    try {
      const imgs = {},
        his = {};
      for (const it of items) {
        imgs[key(it)] = (await assets.upload(job.blobs[key(it)])).id;
        if (job.his?.[key(it)]) his[key(it)] = (await assets.upload(job.his[key(it)])).id;
      }
      G.imgs = imgs;
      G.his = Object.keys(his).length ? his : null;
      G.imgSig = sig;
    } catch (e) {
      console.warn("The pictures aren't stored, so they're drawn again next time:", e);
    }
  }
}

async function renderGroup(job, g, check) {
  const G = job.groups[g];
  if (!G.prog) return [];
  const warn = [];
  G.said = {};
  for (const it of itemsOf(job, g)) {
    const [W, H] = sizeWH(it.z),
      X = extrasFor(job, g, it.z, it.i);
    if (FMT[job.fmt].kind === "clip" && st.clip.file) {
      const fr = await clipFrameAt(0.45);
      if (fr) {
        X.video = fr.bm;
        X.vt = fr.vt;
      }
    }
    try {
      const t = FMT[job.fmt].kind === "clip" ? clipTiming(job).intro + clipTiming(job).dur * 0.45 : undefined;
      const r = await G.prog.render(W, H, { as: "png", check, extra: X, t, ...(check ? checkOpts(job, W, H) : {}) });

      let show = r.blob;
      if (Math.max(W, H) <= 1200) {
        try {
          show = (await G.prog.render(W, H, { as: "png", scale: 2, extra: X, t })).blob;
          (job.his ||= {})[key(it)] = show;
        } catch (e) {
          console.warn("No double-size preview:", e);
        }
      }
      const old = job.urls?.[key(it)];
      if (old?.startsWith("blob:")) URL.revokeObjectURL(old);
      (job.urls ||= {})[key(it)] = URL.createObjectURL(show);
      (job.blobs ||= {})[key(it)] = r.blob;
      if (job.lo) delete job.lo[key(it)];
      G.said[key(it)] = r.said || [];
      (r.warn || []).forEach((w) => warn.push(`${it.label}: ${w}`));
    } catch (e) {
      G.said[key(it)] = [];
      G.err = String(e.message || e);
      warn.push(`${it.label}: the program failed: ${G.err}`);
    }
    paint();
  }

  const f0 = FMT[job.fmt],
    it0 = itemsOf(job, g)[0];
  if (check && f0.kind === "ad" && it0 && G.prog.dur > 0.5)
    try {
      const [W, H] = sizeWH(it0.z),
        tm = await G.prog.timing(W, H, { hold: DS.hold, extra: extrasFor(job, g, it0.z, it0.i) }),
        r1 = (v) => Math.round(v * 10) / 10;
      if (tm.ready == null) warn.push(`${it0.label}: the headline never becomes fully readable`);
      else if (tm.ready > DS.adHeadlineBy)
        warn.push(
          `${it0.label}: the headline is only fully readable at ${r1(tm.ready)}s; it must be readable by ${DS.adHeadlineBy}s`,
        );
      if (tm.dur - tm.still < DS.hold - 0.01)
        warn.push(
          `${it0.label}: the end frame holds still for only ${r1(Math.max(0, tm.dur - tm.still))}s; finish every entrance by ${r1(tm.dur - DS.hold)}s and hold the last ${DS.hold}s (a tiny loop like a blinking cursor is fine; anything moving over 1% of the frame is not)`,
        );
    } catch (e) {
      console.warn("The animation's timing wasn't checked:", e);
    }

  if (check && job.fmt === "demo" && it0 && G.prog.dur > 1)
    try {
      const [W, H] = sizeWH(it0.z),
        tm = await G.prog.timing(W, H, { blank: true, extra: extrasFor(job, g, it0.z, it0.i) });
      if (tm?.blank?.length)
        warn.push(
          `${it0.label}: the picture goes blank at ${tm.blank.join("s, ")}s; when the scene changes, draw the last frame of the old scene and fade the new one in over it (about 0.5s), never an empty frame`,
        );
    } catch (e) {
      console.warn("The animation's timing wasn't checked:", e);
    }
  G.warn = warn;
  return warn;
}

async function design(job, g, ref) {
  const f = FMT[job.fmt],
    G = job.groups[g],
    label = g.startsWith("fig") ? `visual ${Number(g.slice(3)) + 1}` : (GROUPS[g] || "the frames").toLowerCase();
  const s = step(
    job,
    ref
      ? `Adapting the design to ${label} (${G.sizes.join(", ")})`
      : `Designing ${label} (${G.sizes.join(", ")}) from a new idea`,
  );
  let code = null,
    err = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    const prompt =
      attempt === 0
        ? designPrompt(f, job.req, job, g, ref)
        : `${designPrompt(f, job.req, job, g, ref)}\n\n# YOUR LAST ATTEMPT FAILED\nError: ${err}\n\`\`\`js\n${code || ""}\n\`\`\`\nFix it. Answer with the complete program in one \`\`\`js block.`;
    const text = await ask(prompt, {
      task: "design",
      data: { job, g },
      images: [...(ref?.shot ? [ref.shot] : []), ...(ref ? [] : await refBlobs(job))],
    });
    const fence = lastFence(text, ["js", "javascript", ""]);
    code = fence ? fence.body : text;
    try {
      G.prog?.kill();
      G.prog = await loadProg(code);
      G.code = code;
      G.concept = (code.match(/CONCEPT:\s*(.+)/) || [])[1]?.trim() || "";
      G.err = "";
      break;
    } catch (e) {
      err = String(e.message || e);
      G.prog = null;
    }
  }
  if (!G.prog) {
    done(s, "fail", `Couldn't get a working design for ${label}: ${err}`);
    G.err = err;
    return false;
  }
  done(s, "done", `${ref ? "Adapted" : "Designed"} ${label}${G.concept ? `: ${G.concept}` : ""}`);
  await renderGroup(job, g, true);
  return true;
}

async function slideSheets(job, items) {
  const out = [];
  for (const z of [...new Set(items.map((it) => it.z))].slice(0, 2)) {
    const row = items.filter((it) => it.z === z),
      per = Math.max(1, Math.ceil(row.length / 2)),
      [W, H] = sizeWH(z),
      w = 480,
      h = Math.round((w * H) / W),
      gap = 12;
    for (let a = 0; a < row.length; a += per) {
      const part = row.slice(a, a + per),
        cv = Object.assign(document.createElement("canvas"), { width: part.length * (w + gap) - gap, height: h }),
        x = cv.getContext("2d");
      x.fillStyle = "#FFFFFF";
      x.fillRect(0, 0, cv.width, h);
      let n = 0;
      for (const [k, it] of part.entries())
        try {
          const b = await blobOf(job, key(it));
          if (!b) continue;
          const bm = await createImageBitmap(b);
          x.drawImage(bm, k * (w + gap), 0, w, h);
          bm.close?.();
          n++;
        } catch (e) {
          console.warn("A slide is missing from the side-by-side check:", e);
        }
      if (n)
        out.push({
          blob: await new Promise((r) => cv.toBlob(r, "image/jpeg", 0.92)),
          label: `slides ${part[0].i + 1} to ${part[part.length - 1].i + 1} of ${row.length} at ${z}, side by side in swipe order (shrunk to fit)`,
        });
    }
  }
  return out;
}

async function critique(job, g) {
  const f = FMT[job.fmt],
    G = job.groups[g];
  if (!G.prog) return;
  const s = step(job, `Critiquing ${(GROUPS[g] || "the frames").toLowerCase()} against the brand and craft bar`);
  const items = itemsOf(job, g),
    shots = [];
  if (f.kind === "carousel") shots.push(...(await slideSheets(job, items)));
  else
    for (const it of items.slice(0, 4)) {
      const b = await blobOf(job, key(it));
      if (b) shots.push({ blob: b, label: `final frame, ${it.label}` });
    }
  if (MOVES(f) && G.prog.dur > 1.2 && items[0]) {
    try {
      const [W, H] = sizeWH(items[0].z),
        X = extrasFor(job, g, items[0].z, items[0].i);
      const r = await G.prog.render(W, H, { as: "png", t: G.prog.dur * 0.3, extra: X });
      shots.push({ blob: r.blob, label: `mid-animation frame at ${(G.prog.dur * 0.3).toFixed(1)}s, ${items[0].label}` });
    } catch (e) {
      console.warn("No mid-animation frame to check:", e);
    }
  }
  try {
    const text = await ask(critiquePrompt(f, job, g, shots, G.warn || []), {
      images: shots.map((x) => x.blob),
      task: "critique",
      data: { warn: G.warn || [] },
    });
    const jf = lastFence(text, ["json"]),
      v = jf ? parseJSON(jf.body) || {} : {},
      cf = lastFence(text, ["js", "javascript"]);
    G.crit = {
      verdict: v.verdict || "ship",
      caught: (v.caught || []).slice(0, 10),
      fixed: (v.fixed || []).slice(0, 10),
      images: canImages,
    };
    if (v.verdict === "revise" && cf) {
      try {
        const p = await loadProg(cf.body);
        G.prog.kill();
        G.prog = p;
        G.code = cf.body;
        G.concept = (cf.body.match(/CONCEPT:\s*(.+)/) || [])[1]?.trim() || G.concept;
        await renderGroup(job, g, true);
      } catch (e) {
        G.crit.fixed = [`(the fix didn't run, kept the earlier version: ${String(e.message || e).slice(0, 120)})`];
      }
    }
    if (g === job.primary && !job.fig) job.harvestable = true;
    done(
      s,
      "done",
      G.crit.caught.length
        ? `Critique caught ${G.crit.caught.length} thing${G.crit.caught.length > 1 ? "s" : ""}${G.crit.fixed.length ? " and fixed them" : ""}`
        : "Critique: ready to ship",
    );
  } catch (e) {
    done(s, "fail", "Critique didn't run: " + sampleErr(e));
  }
}

async function refBlobs(job) {
  const out = [];
  for (const n of job.req.refs || []) {
    const p = allPhotos()[n];
    if (!p) continue;
    try {
      out.push(p.blob || (await (await fetch(p.url)).blob()));
    } catch (e) {
      console.warn("A reference picture couldn't be read:", e);
    }
  }
  return out.slice(0, 4);
}

async function shotOf(job, g) {
  const it = itemsOf(job, g)[0];
  return it ? await blobOf(job, key(it)) : null;
}

const styleFor = (f, x) => !!f && (x.for || ["ad", "static"]).some((k) => k === f.kind || k === f.key);

const houseFamily = (f) =>
  !f ? "" : f.kind === "carousel" ? "carousel" : f.kind === "ad" || f.key === "static" || f.key === "social" ? "ad" : "";

const HOUSE_FMTS = (f) => (window.House || []).some((x) => styleFor(f, x));

function houseStyles(f) {
  if (!HOUSE_FMTS(f)) return [];
  const built = (window.House || []).filter((x) => styleFor(f, x)).map((x) => ({ ...x, built: true }));
  const team = st.styles
    .filter((x) => x.code && (x.fmt === f.key || houseFamily(FMT[x.fmt]) === houseFamily(f)))
    .map((x) => ({ key: "t:" + x.id, id: x.id, name: x.name, desc: x.desc, code: x.code, by: x.by }));
  return [...built, ...team];
}

const styleOf = (f, k) => houseStyles(f).find((x) => x.key === k);

function houseWords(job) {
  const w = visualWords(job),
    o = {
      headline: w.headline || "",
      sub: w.sub || "",
      eyebrow: w.eyebrow || "",
      cta: w.cta || "",
      points: (w.points || []).slice(0, 5),
    };
  if (copyFirst(FMT[job.fmt])) o.pic = true;
  if (FMT[job.fmt]?.kind === "carousel")
    o.slides = (w.slides || []).map((x) => ({ kind: x.kind || "", headline: x.headline || "", sub: x.sub || "" }));
  return o;
}

const houseCode = (style, job) =>
  style.code.replace(/^const WORDS\s*=.*$/m, () => `const WORDS = ${JSON.stringify(houseWords(job))};`);

function pickStyle(f, job) {
  const list = houseStyles(f);
  if (!list.length) return null;
  const want = job.req.style;
  if (want === "fresh") return null;

  return list.find((x) => x.key === want || x.name?.toLowerCase() === String(want || "").toLowerCase()) || null;
}

async function applyStyle(job, style, label) {
  const s = step(job, label || `Setting ${style.name} for ${job.req.sizes.join(", ")}`),
    code = houseCode(style, job);
  try {
    for (const [g, G] of Object.entries(job.groups)) {
      if (g.startsWith("fig")) continue;
      const p = await loadProg(code);
      G.prog?.kill();
      G.prog = p;
      G.code = code;
      G.concept = (code.match(/CONCEPT:\s*(.+)/) || [])[1]?.trim() || style.name;
      G.fallback = false;
      G.crit = null;
      await renderGroup(job, g, true);
    }
    job.house = style.key;
    done(s, "done", `${style.name}, laid out for every size`);
    return true;
  } catch (e) {
    done(s, "fail", `${style.name} didn't draw: ${String(e.message || e).slice(0, 120)}`);
    return false;
  }
}

async function buildVisuals(job) {
  const f = FMT[job.fmt],
    style = pickStyle(f, job);
  if (style && (await applyStyle(job, style))) {
    await pool(
      Object.keys(job.groups).filter((g) => !g.startsWith("fig")),
      3,
      (g) => houseCheck(job, g),
    );
    job.harvestable = false;
    return;
  }
  job.house = null;
  const keys = Object.keys(job.groups).filter((g) => !g.startsWith("fig")),
    prim = job.primary;
  job.kept = [];
  const ok = await drawGroup(job, prim, null);
  if (!ok && !job.groups[prim].prog && !copyFirst(f)) {
    for (const g of keys) if (!job.groups[g].code) dropDesign(job, g);
    return;
  }
  if (!ok && !job.groups[prim].prog)
    throw { code: "words", message: "Two designs couldn't hold the approved words. Shorten the headline or try again." };
  const ref = job.groups[prim].prog
    ? { code: job.groups[prim].code, sizes: job.groups[prim].sizes, shot: await shotOf(job, prim) }
    : null;
  await pool(
    keys.filter((g) => g !== prim),
    3,
    (g) => drawGroup(job, g, ref),
  );
}

function snapshot(job, note) {
  job.versions.push({
    id: uidOf(),
    at: Date.now(),
    note,
    copy: job.copy,
    ...(job.wordsSig != null ? { wordsSig: job.wordsSig } : {}),
    brief: JSON.parse(JSON.stringify(job.brief)),
    sizes: Object.fromEntries(Object.entries(job.groups).map(([g, G]) => [g, [...G.sizes]])),
    codes: Object.fromEntries(
      Object.entries(job.groups)
        .filter(([, G]) => G.code)
        .map(([g, G]) => [g, { code: G.code, concept: G.concept || "", sizes: [...G.sizes] }]),
    ),
  });
  if (job.versions.length > 12) job.versions.splice(1, 1);
  job.ver = job.versions.length - 1;
}

// What the "ready" message says about the files a piece comes with.
const cutShort = () => (stopper.signal.aborted ? " You stopped it before the last checks, so look it over first." : "");

function readyNote(job) {
  const f = FMT[job.fmt];
  if (job.fmt === "deck")
    return `. \u201cDownload the slides\u201d gives you an editable file with the pictures and speaker notes in it`;
  if (job.doc) return `, with the finished ${job.doc.label} as a PDF`;
  if (f.textOnly) return ". \u201cCopy with formatting\u201d puts it on your clipboard, headings included";
  if (f.key === "thought") return ", with a cover and an image to share it";
  return job.req.sizes.length ? `: ${job.req.sizes.join(", ")}` : "";
}

async function create(r) {
  const f = FMT[r.fmt];
  if (f.kind === "clip") {
    if (!st.clip.file) {
      say("ai", "To make a speaker clip I need the video. Attach it here and tell me which part to use.");
      return;
    }
    r.clipIn = Math.max(0, Number(r.clipIn) || 0);
    r.clipOut = Number(r.clipOut) > r.clipIn ? Number(r.clipOut) : Math.min(st.clip.dur || 30, r.clipIn + 30);
    r.clipDur = Math.max(3, Math.min(90, r.clipOut - r.clipIn));
  }
  stopAll();
  const job = (st.job = newJob(r));
  st.jobs.push(job);
  job.chat = st.thread.slice(-6);
  if (f.kind === "clip") setLook(job);
  if (f.kind === "clip") job.cues = st.clip.capText ? parseCaps(st.clip.capText, r.clipIn) : [];
  paint();
  if (matchMedia("(max-width: 900px)").matches) $("#work").scrollIntoView({ behavior: "smooth", block: "start" });
  try {
    await loadPhotos();
    const sc = f.kind === "clip" ? readScene(job) : null;
    await writeCopy(job);
    await sc;
    job.from = r.web && !r.alone ? `the webinar "${r.web}"` : "";
    if (job.toDesign) {
      snapshot(job, "The copy");
      job.finished = true;
      paint();
      await persist(job);
      say(
        "ai",
        `The copy for ${job.title} is ready to check. Change anything here or with Edit. When it's right, click \u201cApprove copy and design\u201d and I'll draw ${
          job.req.sizes.length > 1
            ? `all ${job.req.sizes.length} sizes`
            : "it"
        }.`,
        job,
      );
      return;
    }
    if (!f.noVisual && !wholeOf(job)) await buildVisuals(job);
    if (wholeOf(job)) await clipThumb(job);
    if (docKind(job)) await buildDoc(job);
    if (job.harvestable && job.groups[job.primary]?.code) {
      countUses(job.groups[job.primary].code);
      await harvest(job, job.primary);
    }
    job.gaps = wordGaps(job);
    snapshot(job, "First draft");
    job.finished = true;
    paint();
    await persist(job);
    if (job.gaps.length)
      say(
        "ai",
        `The copy for ${job.title} is ready, but I couldn't get a design for ${sizesIn(job, job.gaps)} that says it word for word, so nothing is shown there yet. Click \u201cFinish the ${pieceNoun(job)}\u201d to try again.`,
        job,
      );
    else
      say(
        "ai",
        `${job.title.replace(/[.?!]+$/, "")} is ready${readyNote(job)}.${cutShort()} Tell me what to change, or ask for another piece.`,
        job,
      );
  } catch (e) {
    job.err = sampleErr(e);
    job.finished = true;
    paint();
    say("ai", job.err, job);
  }
}
