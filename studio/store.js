/* Saving and loading: jobs, versions, files and styles, and picking up what another tab changed. */

const savedGroups = (job) =>
  Object.fromEntries(
    Object.entries(job.groups).map(([g, G]) => [
      g,
      {
        sizes: G.sizes,
        code: G.code || "",
        concept: G.concept || "",
        crit: G.crit || null,
        imgs: G.imgs || null,
        his: G.his || null,
        imgSig: G.imgSig || "",
        figDesc: G.figDesc || "",
        ...(G.slideFor ? { slideFor: G.slideFor } : {}),
      },
    ]),
  );

const REC_MAX = 250000,
  bytesOf = (o) => new Blob([JSON.stringify(o)]).size;

const codeHash = (t) => {
  let a = 5381,
    b = 52711;
  for (let i = 0; i < t.length; i++) {
    const c = t.charCodeAt(i);
    a = Math.imul(a, 33) ^ c;
    b = Math.imul(b, 31) ^ c;
  }
  return "c" + (a >>> 0).toString(36) + (b >>> 0).toString(36) + t.length.toString(36);
};

const DB_FINAL = [
  "invalid_argument",
  "quota_exceeded",
  "revoked",
  "not_granted",
  "capability_disabled",
  "capability_removed",
  "transform_error",
];

async function dbTry(fn) {
  for (let n = 0; ; n++) {
    try {
      return await fn();
    } catch (e) {
      if (n >= 3 || DB_FINAL.includes(e?.code)) throw e;
      await sleep(700 * 2 ** n + Math.random() * 400);
    }
  }
}

const saveErr = (e) =>
  e?.code === "invalid_argument"
    ? "the piece is too big for one library record"
    : e?.code === "quota_exceeded"
      ? `the team library is full (${String(e.message || "").slice(0, 80)}); delete old pieces to make room`
      : ["revoked", "not_granted", "capability_disabled", "capability_removed"].includes(e?.code)
        ? "the library isn't available in this browser"
        : `the library didn't answer (${String(e?.message || e?.code || "no reason given").slice(0, 80)})`;

const codeCache = new Map();

async function putCode(job, code) {
  const h = codeHash(code),
    saved = (job.codeSaved ||= new Map());
  if (saved.has(h)) return h;
  const parts = [];
  for (let i = 0; i < code.length;) {
    let n = 90000;
    while (n > 2000 && bytesOf({ code: code.slice(i, i + n) }) > 200000) n = Math.floor(n / 2);
    parts.push(code.slice(i, i + n));
    i += n;
  }
  for (let i = parts.length - 1; i >= 0; i--)
    await dbTry(() =>
      db.doc(`creations/${job.id}/code/${i ? `${h}.${i}` : h}`).set({ code: parts[i], parts: parts.length, at: Date.now() }),
    );
  saved.set(h, parts.length);
  codeCache.set(h, code);
  return h;
}

async function getCode(id, h) {
  if (codeCache.has(h)) return codeCache.get(h);
  const first = (await dbTry(() => db.doc(`creations/${id}/code/${h}`).get())).data?.();
  if (!first) throw new Error("this design's code is missing from the library");
  let code = String(first.code || "");
  for (let i = 1; i < (first.parts || 1); i++) {
    const p = (await dbTry(() => db.doc(`creations/${id}/code/${h}.${i}`).get())).data?.();
    if (!p) throw new Error("part of this design's code is missing from the library");
    code += p.code;
  }
  codeCache.set(h, code);
  return code;
}

async function groupsForDb(job) {
  const out = savedGroups(job);
  for (const [g, G] of Object.entries(out))
    if (G.code) {
      const c = G.code;
      G.codeAt = await putCode(job, c);
      G.codeParts = job.codeSaved.get(G.codeAt);
      G.code = "";
      if (g === job.primary) G.codeHead = c.slice(0, 7000);
    }
  return out;
}

async function persist(job) {
  if (!db) return;
  await storeImages(job);
  const thumb = leadPic(job.fmt, job.groups);
  const data = {
    thumb: thumb || job.clipThumb || job.doc?.thumbs?.[0] || null,
    house: job.house || null,
    fmt: job.fmt,
    title: job.title,
    req: { ...job.req, source: (job.req.source || "").slice(0, 20000) },
    copy: job.copy,
    brief: job.brief,
    groups: {},
    primary: job.primary,
    figs: job.figs,
    chat: job.chat.slice(-30),
    doc: job.doc?.pdf ? { ...job.doc } : null,
    toDesign: !!job.toDesign,
    gaps: job.gaps || [],
    wordsSig: job.wordsSig ?? null,
    from: job.from || "",
    ...(job.look != null
      ? {
          look: job.look,
          lookPick: job.lookPick || null,
          recSig: job.recSig || null,
          lookAuto: !!job.lookAuto,
          clipSet: job.clipSet || null,
        }
      : {}),
    versions: job.versions.slice(-12),
    concept: job.groups[job.primary]?.concept || "",
    ...(job.fmt === "deck"
      ? {
          deckPlan: job.deckPlan || null,
          tighten: job.tighten || null,
          longOk: job.longOk || [],
          deckCheck: job.deckCheck || null,
        }
      : {}),
    by: job.by || uid || null,
    at: job.at,
    updatedAt: Date.now(),
  };
  try {
    data.groups = await groupsForDb(job);
    data.versions = [];
    for (const v of job.versions) {
      const codes = {};
      for (const [g, c] of Object.entries(v.codes || {}))
        if (c.code) {
          const h = await putCode(job, c.code);
          codes[g] = { ...c, code: "", codeAt: h, codeParts: job.codeSaved.get(h) };
        } else codes[g] = { ...c };
      data.versions.push({ ...v, codes });
    }

    while (bytesOf(data) > REC_MAX && data.versions.length > 1) data.versions = data.versions.slice(1);
    if (bytesOf(data) > REC_MAX) {
      data.chat = data.chat.slice(-8).map((m) => ({ ...m, text: String(m.text || "").slice(0, 600) }));
      data.req = { ...data.req, source: String(data.req.source || "").slice(0, 4000) };
    }
    if (bytesOf(data) > REC_MAX) throw Object.assign(new Error("too big"), { code: "invalid_argument" });
    await dbTry(() => db.doc(`creations/${job.id}`).set(data));
    job.saved = true;
    const told = job.saveErr;
    job.saveErr = null;
    if (told) say("ai", "Saved to the team library now.", job);
    paint();

    const used = new Set(
      [...Object.values(data.groups), ...data.versions.flatMap((v) => Object.values(v.codes || {}))]
        .map((c) => c.codeAt)
        .filter(Boolean),
    );
    for (const [h, n] of [...(job.codeSaved || new Map())])
      if (!used.has(h)) {
        job.codeSaved.delete(h);
        for (let i = 0; i < n; i++)
          db.doc(`creations/${job.id}/code/${i ? `${h}.${i}` : h}`)
            .delete()
            .catch(() => {});
      }
    return true;
  } catch (e) {
    const why = saveErr(e);
    if (job.saveErr !== why)
      say(
        "ai",
        `This version isn't saved to the team library: ${why}. It's still open here, and I'll try again on the next save.`,
        job,
      );
    job.saveErr = why;
    paint();
    return false;
  }
}

async function openSaved(id) {
  const d0 = st.lib.find((x) => x.id === id);
  if (!d0) return;
  const d = thaw(d0);
  stopAll();
  setView("create");
  const job = (st.job = {
    id,
    fmt: d.fmt,
    req: d.req,
    title: d.title,
    copy: d.copy,
    brief: d.brief || {},
    groups: {},
    primary: d.primary,
    steps: [],
    versions: d.versions || [],
    chat: d.chat || [],
    at: d.at,
    by: d.by,
    figs: d.figs || [],
    saved: true,
    finished: true,
    busy: true,
    opening: true,
  });
  job.ver = job.versions.length - 1;
  job.house = d.house || null;
  job.doc = d.doc || null;
  job.from = d.from || "";
  job.toDesign = !!d.toDesign;
  job.gaps = (d.gaps || []).filter((g) => d.groups?.[g]);
  job.wordsSig = d.wordsSig ?? null;
  job.deckPlan = d.deckPlan || null;
  job.tighten = d.tighten || null;
  job.longOk = d.longOk || [];
  job.deckCheck = d.deckCheck || null;
  job.lookPick = d.lookPick || null;
  job.recSig = d.recSig || null;
  if (d.look != null) Object.assign(job, { look: d.look, lookAuto: !!d.lookAuto, clipSet: d.clipSet || null });
  st.jobs = st.jobs.filter((j) => j.id !== id);
  st.jobs.push(job);
  st.thread = [
    ...job.chat,
    {
      who: "ai",
      text: `Opened ${job.title || "this piece"}. Tell me what to change; I'll save it as a new version.`,
      at: Date.now(),
    },
  ];
  drawThread();
  paint();
  if (job.brief.photoUrl) {
    let i = allPhotos().findIndex((p) => p.url === job.brief.photoUrl);
    if (i < 0) {
      st.uploads.push({ desc: job.brief.photoDesc || "A photo the team uploaded", url: job.brief.photoUrl, kept: true });
      i = allPhotos().length - 1;
    }
    job.brief.photo = i;
  }
  await loadPhotos();
  job.codeSaved = new Map();
  for (const G0 of Object.values(d.groups || {}))
    if (G0.codeAt && !G0.code) {
      try {
        G0.code = await getCode(id, G0.codeAt);
      } catch (e) {
        G0.err = String(e.message || e);
      }
    }
  for (const v of d.versions || [])
    for (const c of Object.values(v.codes || {})) if (c.codeAt) job.codeSaved.set(c.codeAt, c.codeParts || 1);
  for (const G0 of Object.values(d.groups || {})) if (G0.codeAt) job.codeSaved.set(G0.codeAt, G0.codeParts || 1);
  for (const [g, G0] of Object.entries(d.groups || {})) {
    const G = (job.groups[g] = {
      sizes: G0.sizes,
      code: G0.code,
      concept: G0.concept,
      crit: G0.crit,
      figDesc: G0.figDesc || "",
      ...(G0.slideFor ? { slideFor: G0.slideFor } : {}),
      ...(G0.err ? { err: G0.err } : {}),
    });
    if (G0.code) {
      try {
        G.prog = await loadProg(G0.code);
        const items = itemsOf(job, g),
          stored =
            G0.imgs &&
            G0.imgSig === imgSig(job, g) &&
            items.every((it) => G0.imgs[key(it)] && (G0.his?.[key(it)] || Math.max(...sizeWH(it.z)) > 1200));
        if (stored) {
          G.imgs = G0.imgs;
          G.his = G0.his || null;
          G.imgSig = G0.imgSig;
          for (const it of items) {
            const k = key(it);
            (job.lo ||= {})[k] = assets.url(G0.imgs[k]);
            (job.urls ||= {})[k] = assets.url(G0.his?.[k] || G0.imgs[k]);
          }
          paint();
        } else await renderGroup(job, g, false);
      } catch (e) {
        G.err = String(e.message || e);
      }
    }
  }

  if (db && assets && Object.values(job.groups).some((G) => G.code && G.prog && (!G.imgs || !G.his))) {
    await storeImages(job);
    try {
      await dbTry(async () =>
        db.doc(`creations/${id}`).update({
          groups: await groupsForDb(job),
          thumb: leadPic(job.fmt, job.groups) || job.clipThumb || job.doc?.thumbs?.[0] || null,
        }),
      );
    } catch {}
  }
  job.busy = false;
  job.opening = false;
  paint();
}

const BUILD_ID = Math.random().toString(36).slice(2),
  BUILD_STALE = 75000;

st.builds = [];

const BUILD_OLD = 864e5,
  buildGone = new Set();

let buildSaving = Promise.resolve();

async function storedBuilds() {
  const q = await db.doc("builds/" + uid).get(),
    d = q.exists === false ? null : thaw(typeof q.data === "function" ? q.data() : q.data);
  return (d?.list || [])
    .filter((b) => b?.id && !buildGone.has(b.id) && Date.now() - (b.at || 0) < BUILD_OLD)
    .map((b) => ({ ...b, inst: b.inst || d.inst || "", beat: b.beat || d.beat || 0 }));
}

function saveBuilds() {
  if (!db || !uid) return Promise.resolve();
  saveBuilds.at = Date.now();
  return (buildSaving = buildSaving
    .then(async () => {
      const mine = new Set(st.builds.map((b) => b.id)),
        others = (await storedBuilds()).filter((b) => b.inst !== BUILD_ID && !mine.has(b.id));
      await db.doc("builds/" + uid).set({
        list: [...others, ...JSON.parse(JSON.stringify(st.builds)).map((b) => ({ ...b, inst: BUILD_ID, beat: Date.now() }))],
        at: Date.now(),
      });
    })
    .catch(() => {}));
}

saveBuilds.beat = () => {
  if (st.builds.length && Date.now() - (saveBuilds.at || 0) > 30000) saveBuilds();
};

function buildAdd(o) {
  const b = { id: "b" + uidOf(), tries: 0, at: Date.now(), ...o };
  st.builds.push(b);
  saveBuilds();
  return b;
}

function buildDone(b) {
  if (!b) return;
  st.builds = st.builds.filter((y) => y !== b);
  buildGone.add(b.id);
  saveBuilds();
  setTimeout(saveBuilds, 4000);
}

const canResume = (r) => r && FMT[r.fmt] && FMT[r.fmt].kind !== "clip";

async function resumeBuilds() {
  if (!db || !uid || !sample || resumeBuilds.ran) return;
  resumeBuilds.ran = true;
  let all = [];
  try {
    all = (await storedBuilds()).filter((b) => b.inst !== BUILD_ID && !st.builds.some((y) => y.id === b.id));
  } catch {}
  if (!all.length) return;
  const live = (b) => Date.now() - (b.beat || 0) < BUILD_STALE;
  if (all.some(live))
    setTimeout(() => {
      resumeBuilds.ran = false;
      resumeBuilds();
    }, BUILD_STALE);
  const left = all.filter((b) => !live(b));
  left.filter((b) => (b.tries || 0) >= 2).forEach((b) => buildGone.add(b.id));
  let list = left.filter((b) => (b.tries || 0) < 2).map((b) => ({ ...b, tries: (b.tries || 0) + 1 }));
  if (!list.length) {
    if (left.length) saveBuilds();
    return;
  }
  st.builds.push(...list);
  await saveBuilds();

  await new Promise((r) => setTimeout(r, resumeBuilds.settle ?? 2500));
  try {
    const own = new Map((await storedBuilds()).map((b) => [b.id, b.inst]));
    const lost = list.filter((b) => own.has(b.id) && own.get(b.id) !== BUILD_ID);
    if (lost.length) {
      st.builds = st.builds.filter((b) => !lost.includes(b));
      list = list.filter((b) => !lost.includes(b));
    }
  } catch {}
  if (!list.length) return;
  while (isBusy()) await new Promise((r) => setTimeout(r, 500));
  say("ai", `Picking up where you left off: ${list.length === 1 ? "1 piece" : `${list.length} pieces`} to finish.`);
  for (const b of list) {
    try {
      if (b.req) await create(b.req);
      else if (b.piece && st.lib.some((y) => y.id === b.piece)) {
        await openSaved(b.piece);
        await feedback(b.text);
      } else if (b.design && st.lib.some((y) => y.id === b.design)) {
        await openSaved(b.design);
        await designApproved(st.job, b);
      }
    } finally {
      buildDone(b);
    }
  }
  drawThread();
}
