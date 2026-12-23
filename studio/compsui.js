/* The Components page: live previews, one component's page, the clip templates and changes asked for in words. */

const KINDS = {
  scene: "Scene",
  vector: "Illustration",
  type: "Type",
  layout: "Layout",
  ui: "Planning screens",
  chart: "Charts",
  diagram: "Diagrams",
  background: "Backgrounds",
  texture: "Textures",
  motif: "Motifs",
  illustration: "Illustration",
  motion: "Motion",
};

const CLIP_FMT_H = { "9:16": 420, "1:1": 300, "16:9": 236 };

let clipPrev = null;

const clipWork = {};

function stopClipPrev() {
  if (clipPrev) {
    clipPrev.stop = true;
    clipPrev = null;
  }
}

function clipFrame(cv, t) {
  const C = Clips,
    f = cv.dataset.f,
    k = cv.dataset.k,
    [W, H] = C.FORMATS[f],
    shot = Stage.preview(k, t),
    w = (clipWork[f] ||= Object.assign(document.createElement("canvas"), { width: W, height: H })),
    x = w.getContext("2d");
  x.setTransform(1, 0, 0, 1, 0, 0);
  x.clearRect(0, 0, W, H);
  C.resetPortrait?.();
  C.draw(x, {
    ...CLIP_SAMPLE,
    intro: 0,
    W,
    H,
    fmt: f,
    template: k,
    ...(C.WHOLE?.includes(k) ? C.setLook({ "9:16": 0, "1:1": 1, "16:9": 3 }[f] || 0) : { ground: C.COLORS[k]?.[0] || "pine" }),
    t,
    vt: Math.min(t, CLIP_SAMPLE.dur),
    video: shot.canvas,
    ...(C.WHOLE?.includes(k) ? { noPortrait: true, off0: 0, scene: shot.scene } : { face: shot.face }),
  });
  cv.getContext("2d").drawImage(w, 0, 0, cv.width, cv.height);
}

function clipPrevStart() {
  stopClipPrev();
  const cvs = [...document.querySelectorAll("#comps canvas.ctplcv")];
  if (!cvs.length || !window.Clips) return;
  const me = (clipPrev = { stop: false });
  for (const cv of cvs)
    try {
      clipFrame(cv, 5);
    } catch (e) {
      console.warn("clip template preview", cv.dataset.k, e);
    }
  const L = CLIP_SAMPLE.dur + 3.4,
    t0 = performance.now();
  const tick = () => {
    if (me.stop || !cvs[0].isConnected) return;
    const t = ((performance.now() - t0) / 1000) % L;
    for (const cv of cvs)
      if (cv.dataset.live === "1" || cv.closest(".ctpl")?.matches(":hover, :focus-visible"))
        try {
          clipFrame(cv, t);
        } catch (e) {
          console.warn("A template preview stopped:", e);
          me.stop = true;
        }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

function clipTplSection() {
  const C = window.Clips;
  if (!C?.LIBRARY) return "";
  return `<h3 class="kindh">Video clip templates</h3><p class="hint" style="margin:14px 0 0">The ${C.LIBRARY.length} branded clip templates, each in 9:16, 1:1 and 16:9. The studio looks at each recording and picks one that shows everyone it should. Hover a card to play it, open it to see every size.</p><div class="cards">${
    C.LIBRARY.map((k) => `<button type="button" class="card cbtn ctpl" data-act="cliptpl" data-k="${esc(k)}"><canvas class="ctplcv" data-k="${esc(k)}" data-f="9:16" width="270" height="480" style="height:300px;width:auto;align-self:center;border-radius:10px;background:#1E4B3C" aria-hidden="true"></canvas><span class="hint">${
      k === "feature"
        ? "Video clip · used first"
        : "Video clip template"
    }</span><h3>${esc(C.TEMPLATES[k] || k)}</h3><span class="hint">${esc(C.NOTES?.[k] || "")}</span></button>`).join("")
  }</div>`;
}

function drawClipTpl(el) {
  const C = Clips,
    ks = C.LIBRARY,
    k = st.clipTpl,
    i = ks.indexOf(k),
    pv = ks[(i - 1 + ks.length) % ks.length],
    nx = ks[(i + 1) % ks.length],
    nm = C.TEMPLATES[k] || k;
  el.innerHTML = `<button class="btn sm ghost" data-act="cliptplback">← All components</button>
  <div class="chead"><div><span class="hint">Video clip template · ${i + 1} of ${ks.length}${k === "feature" ? " · used first" : ""}</span><h2>${esc(nm)}</h2><p>${esc(C.NOTES?.[k] || "")}</p></div></div>
  <div style="display:flex;gap:18px;align-items:flex-end;flex-wrap:wrap;margin-top:16px">${["9:16", "1:1", "16:9"]
    .map((f) => {
      const [W, H] = C.FORMATS[f];
      return `<figure style="margin:0"><canvas class="ctplcv" data-k="${esc(k)}" data-f="${f}" data-live="1" width="${W / 3}" height="${H / 3}" style="height:${CLIP_FMT_H[f]}px;width:auto;display:block;border-radius:10px;background:#1E4B3C"></canvas><figcaption class="hint" style="margin-top:6px">${f} · ${W}x${H}</figcaption></figure>`;
    })
    .join("")}</div>
  <p class="hint" style="margin-top:14px">Playing a drawn stand-in for a recording. Every template keeps faces and slides clear of captions, carries one button and ends on the same end card.${
    C.WHOLE?.includes(k) || k === "framed"
      ? " It comes in pine, chalk, light fern and lilac, and clips from one webinar each get a different one."
      : ""
  }</p>
  <h3 style="margin-top:22px">Use it</h3>
  <p>In the Webinar Studio, ask for a Speaker clip${
    C.WHOLE?.includes(k)
      ? " and attach the video. This layout is chosen for you when the recording needs it. To switch, open \u201cChange the layout, background, link or cover\u201d"
      : `, attach the video and pick ${esc(nm)} under \u201cChange the layout, background, link or cover\u201d`
  }. In code, <code>Clips.draw(ctx, {template:"${esc(k)}", …})</code> from clips.js.</p>
  <div class="row" style="margin-top:14px"><button class="btn sm ghost" data-act="cliptpl" data-k="${esc(pv)}">← ${esc(C.TEMPLATES[pv] || pv)}</button><button class="btn sm ghost" data-act="cliptpl" data-k="${esc(nx)}">${esc(C.TEMPLATES[nx] || nx)} →</button></div>`;
}

const COMP_SECTIONS = [
  {
    key: "data",
    title: "Charts and diagrams",
    note: "Numbers and how ideas connect. Charts only ever use numbers said word for word.",
    kinds: ["chart", "diagram"],
  },
  { key: "product", title: "Planning screens", note: "Simple windows and boards for showing a plan.", kinds: ["ui"] },
  {
    key: "scenes",
    title: "Animated scenes",
    note: "Little stories that play out: a route being driven, a week filling up.",
    kinds: ["scene"],
  },
  {
    key: "illos",
    title: "Illustrations",
    note: "Flat brand drawings to sit beside a headline.",
    kinds: ["vector", "illustration"],
  },
  { key: "type", title: "Type and layout", note: "Headlines, steps, comparisons and photo frames.", kinds: ["type", "layout"] },
  { key: "motion", title: "Motion", note: "Cursors, wipes and moving pieces that bring a design to life.", kinds: ["motion"] },
  {
    key: "bg",
    title: "Backgrounds and textures",
    note: "What sits behind everything else.",
    kinds: ["background", "texture", "motif"],
  },
];

const COMP_FIRST = ["dataChart", "diagram", "weekBoard"];

const secOf = (c) => COMP_SECTIONS.find((x) => x.kinds.includes(c.kind || "other"))?.key || "other";

const NAME_ACR = {
  Tv: "TV",
  Ui: "UI",
  Kpi: "KPI",
  Cta: "CTA",
};

function niceName(n) {
  const w = String(n)
      .replace(/^(scene|bg|v)(?=[A-Z0-9])/, "")
      .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
      .replace(/([A-Z])([A-Z][a-z])/g, "$1 $2")
      .split(/\s+/)
      .filter(Boolean)
      .map((x) => NAME_ACR[x[0].toUpperCase() + x.slice(1).toLowerCase()] || x.toLowerCase()),
    out = w.join(" ");
  return out ? out[0].toUpperCase() + out.slice(1) : String(n);
}

function compCard(c) {
  const q = `${niceName(c.name)} ${c.name} ${c.desc || ""} ${KINDS[c.kind] || c.kind || ""}`.toLowerCase();
  return `<button type="button" class="card cbtn ccard" data-act="comp" data-n="${esc(c.name)}" data-q="${esc(q)}"><span class="cthumb" aria-hidden="true"><img alt="" hidden></span>
    <span class="hint">${esc(KINDS[c.kind] || c.kind || "Part")} · ${
      c.seed
        ? "shared library"
        : `new, from ${esc(c.from || "a design")}`
    }${c.versions?.length > 1 ? ` · v${c.versions.length}` : ""}</span>
    <h3>${esc(niceName(c.name))}</h3><span class="hint cdesc">${esc(c.desc || "")}</span>${c.uses ? `<span class="hint">Used ${c.uses} time${c.uses === 1 ? "" : "s"}</span>` : ""}</button>`;
}

function drawComps() {
  const el = $("#comps");
  if (!el) return;
  if (st.clipTpl && window.Clips?.LIBRARY?.includes(st.clipTpl)) {
    stopCompPrev();
    drawClipTpl(el);
    queueMicrotask(clipPrevStart);
    return;
  }
  queueMicrotask(clipPrevStart);
  if (st.comp && allComps().some((c) => c.name === st.comp)) return drawComp(el);
  stopCompPrev();
  const all = allComps(),
    order = (c) => {
      const i = COMP_FIRST.indexOf(c.name);
      return i < 0 ? 99 : i;
    };
  const secs = [...COMP_SECTIONS, { key: "other", title: "Other parts", note: "", kinds: [] }]
    .map((x) => ({
      ...x,
      cs: all
        .filter((c) => secOf(c) === x.key)
        .sort(
          (a, b) =>
            order(a) - order(b) ||
            (a.seed ? 1 : 0) - (b.seed ? 1 : 0) ||
            (b.uses || 0) - (a.uses || 0) ||
            niceName(a.name).localeCompare(niceName(b.name)),
        ),
    }))
    .filter((x) => x.cs.length);
  const clips = window.Clips?.LIBRARY?.length || 0;
  if (!["all", "clips", ...secs.map((x) => x.key)].includes(st.kind)) st.kind = "all";
  const shown = st.kind === "all" ? secs : secs.filter((x) => x.key === st.kind);
  el.innerHTML = `<h2>Component library</h2><p class="hint" style="margin:6px 0 0">The parts every design builds from: ${all.filter((c) => c.seed).length} that come with the studio${
    all.some((c) => !c.seed)
      ? `, ${all.filter((c) => !c.seed).length} added since`
      : ""
  }. A new design varies them and can add what was missing. Hover a card to play it; open it to change it.</p>
  <div class="ctools"><input type="search" id="compq" class="csearch" placeholder="Search parts: chart, route, phone…" aria-label="Search the component library" value="${esc(st.compQ || "")}"><button class="btn sm" data-act="compnew">Build a new component</button></div>
  <div class="kinds" role="group" aria-label="Sections"><button class="chip sm" data-act="kind" data-v="all" aria-pressed="${st.kind === "all"}">All <span>${all.length + clips}</span></button>${
    secs.map((x) => `<button class="chip sm" data-act="kind" data-v="${x.key}" aria-pressed="${st.kind === x.key}">${esc(x.title)} <span>${x.cs.length}</span></button>`).join("")
  }${clips ? `<button class="chip sm" data-act="kind" data-v="clips" aria-pressed="${st.kind === "clips"}">Video clip templates <span>${clips}</span></button>` : ""}</div>
  ${
    st.kind === "clips"
      ? ""
      : shown.map((x) => `<section class="csec" data-sec="${x.key}"><h3 class="kindh">${esc(x.title)} <span>${x.cs.length}</span></h3>${
        x.note
          ? `<p class="hint secnote">${esc(x.note)}</p>`
          : ""
      }<div class="cards">${x.cs.map(compCard).join("")}</div></section>`).join("")
  }
  ${st.kind === "all" || st.kind === "clips" ? `<section class="csec" data-sec="clips">${clipTplSection()}</section>` : ""}
  <p class="hint cnone" hidden>No parts match that. Try a shorter word, or ask in the chat to build it.</p>`;
  const q = $("#compq");
  q.addEventListener("input", () => {
    st.compQ = q.value;
    filterComps();
  });
  filterComps();
  thumbsWatch(el);
}

function filterComps() {
  const el = $("#comps"),
    terms = String(st.compQ || "")
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean);
  if (!el) return;
  let any = false;
  el.querySelectorAll(".csec").forEach((sec) => {
    let n = 0;
    sec.querySelectorAll(".ccard, .ctpl").forEach((cd) => {
      const hay = cd.dataset.q || cd.textContent.toLowerCase(),
        ok = terms.every((t) => hay.includes(t));
      cd.hidden = !ok;
      if (ok) n++;
    });
    sec.hidden = !n;
    if (n) any = true;
    const ct = sec.querySelector(".kindh span");
    if (ct) ct.textContent = n;
  });
  const none = el.querySelector(".cnone");
  if (none) none.hidden = any;
}

const TW = 480,
  TH = 300,
  thumbs = new Map(),
  TQ = { prog: null, sig: "", want: [], later: [], hover: null, wake: null, running: false, obs: null };

function thumbInk(x, [r, g, b] = [30, 75, 60]) {
  const d = x.getImageData(0, 0, TW, TH).data;
  let n = 0,
    all = 0;
  for (let y = 2; y < TH; y += 6)
    for (let i = (y * TW + 2) * 4, e = (y * TW + TW) * 4; i < e; i += 24) {
      all++;
      if (Math.abs(d[i] - r) + Math.abs(d[i + 1] - g) + Math.abs(d[i + 2] - b) > 30) n++;
    }
  return n / all;
}

const h32 = (s) => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0).toString(36);
};

const thumbKey = (c) => c.name + "@" + h32(String(c.code) + "|" + (c.sample || ""));

function thumbCode(comps, withSamples) {
  const S = withSamples
    ? comps
        .filter((c) => c.sample)
        .map((c) => `${JSON.stringify(c.name)}:function(K, ink){ return (${c.sample}); }`)
        .join(",\n")
    : "";
  return `const DURATION = 4;\nconst SAMPLES = {${S}};\nfunction draw(ctx, t, K){ var lite = K.frame === 1, ink = lite ? K.C.pine : K.C.white; ctx.fillStyle = lite ? K.C.paper : K.C.pine; ctx.fillRect(0, 0, K.W, K.H); var n = K.frameName, f = SAMPLES[n]; if (K.lib[n]) K.lib[n](f ? f(K, ink) : {}); }`;
}

async function thumbProg() {
  if (TQ.sigFor !== st.comps) {
    TQ.sigFor = st.comps;
    TQ.sig1 = h32(allComps().map(thumbKey).join("|"));
  }
  const comps = allComps(),
    sig = TQ.sig1;
  if (TQ.prog && !TQ.prog.dead && TQ.sig === sig) return TQ.prog;
  TQ.prog?.kill?.();
  TQ.prog = null;
  TQ.sig = sig;
  try {
    TQ.prog = await loadProg(thumbCode(comps, true), comps);
  } catch {
    try {
      TQ.prog = await loadProg(thumbCode(comps, false), comps);
    } catch {
      TQ.prog = null;
    }
  }
  return TQ.prog;
}

function showThumb(card, url) {
  const box = card.querySelector(".cthumb"),
    img = box?.querySelector("img");
  if (!img) return;
  if (url) {
    img.src = url;
    img.hidden = false;
    box.classList.add("done");
    return;
  }
  const c = allComps().find((x) => x.name === card.dataset.n);
  box.dataset.msg = /K\.photo\(/.test(c?.code || "") ? "Shows the photo you attach" : "Open it to see it at full size";
  box.classList.add("done", "none");
}

function thumbsWatch(el) {
  if (!el.__thumbs) {
    el.__thumbs = true;
    const go = (e) => {
      const cd = e.target.closest?.(".ccard");
      if (!cd || TQ.hover?.card === cd || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      TQ.hover?.card.querySelector(".cthumb canvas")?.remove();
      TQ.hover = { card: cd, t0: performance.now() };
      TQ.wake?.();
      thumbLoop();
    };
    el.addEventListener("pointerover", go);
    el.addEventListener("focusin", go);
  }
  TQ.obs?.disconnect();
  TQ.want = [];
  TQ.later = [];
  TQ.obs = new IntersectionObserver(
    (es) => {
      for (const e of es)
        if (e.isIntersecting) {
          TQ.obs.unobserve(e.target);
          TQ.want.push(e.target);
        }
      TQ.wake?.();
      thumbLoop();
    },
    { rootMargin: "500px 0px" },
  );
  el.querySelectorAll(".ccard").forEach((cd) => {
    const c = allComps().find((x) => x.name === cd.dataset.n),
      k = c && thumbKey(c);
    if (k && thumbs.has(k)) {
      if (thumbs.has(k + "#lite")) cd.dataset.lite = "1";
      showThumb(cd, thumbs.get(k));
    } else {
      TQ.obs.observe(cd);
      TQ.later.push(cd);
    }
  });
  TQ.wake?.();
  thumbLoop();
}

async function thumbLoop() {
  if (TQ.running) return;
  TQ.running = true;
  try {
    for (;;) {
      const h = TQ.hover;
      TQ.turn = !TQ.turn;
      if (h && (TQ.turn || !TQ.want.length)) {
        const box = h.card.querySelector(".cthumb");
        if (!h.card.isConnected || !h.card.matches(":hover, :focus-visible") || !box) {
          box?.querySelector("canvas")?.remove();
          TQ.hover = null;
          continue;
        }
        const p = await thumbProg();
        if (!p) {
          TQ.hover = null;
          continue;
        }
        const cv =
          box.querySelector("canvas") ||
          box.appendChild(Object.assign(document.createElement("canvas"), { width: TW, height: TH }));
        try {
          const r = await p.render(TW, TH, {
            as: "bitmap",
            t: Math.min(4, ((performance.now() - h.t0) / 1000) % 5.2),
            extra: { frameName: h.card.dataset.n, frame: h.card.dataset.lite ? 1 : 0 },
            ms: 6000,
          });
          if (r.bitmap) {
            cv.getContext("2d").drawImage(r.bitmap, 0, 0, TW, TH);
            r.bitmap.close?.();
          }
        } catch {
          cv.remove();
          TQ.hover = null;
        }
        continue;
      }
      const cd = TQ.want.shift() || TQ.later.shift();
      if (!cd) {
        await new Promise((r) => {
          TQ.wake = r;
        });
        TQ.wake = null;
        continue;
      }
      if (!cd.isConnected) continue;
      const c = allComps().find((x) => x.name === cd.dataset.n);
      if (!c) continue;
      const k = thumbKey(c);
      if (thumbs.has(k)) {
        showThumb(cd, thumbs.get(k));
        continue;
      }
      const p = await thumbProg();
      let url = "";

      if (p) {
        const w = (TQ.enc ||= Object.assign(document.createElement("canvas"), { width: TW, height: TH })),
          wx = w.getContext("2d", { willReadFrequently: true });
        let best = null;
        for (const lite of [0, 1])
          try {
            const r = await p.render(TW, TH, { as: "bitmap", t: 4, extra: { frameName: c.name, frame: lite }, ms: 6000 });
            if (!r.bitmap) break;
            wx.drawImage(r.bitmap, 0, 0, TW, TH);
            r.bitmap.close?.();
            const ink = thumbInk(wx, lite ? [243, 246, 241] : [30, 75, 60]);
            if (!best || ink > best.ink * 1.5)
              best = { lite, ink, blob: await new Promise((res) => w.toBlob(res, "image/webp", 0.86)) };
            if (ink >= 0.012) break;
          } catch {
            break;
          }
        if (best?.blob && best.ink > 0.0004) {
          url = URL.createObjectURL(best.blob);
          if (best.lite) cd.dataset.lite = "1";
          else delete cd.dataset.lite;
        }
      }
      thumbs.set(k, url);
      if (cd.dataset.lite) thumbs.set(k + "#lite", 1);
      showThumb(cd, url);
    }
  } finally {
    TQ.running = false;
  }
}

const PREV = ["540x540", "800x418", "300x250"],
  BGS = { pine: "Pine", white: "White", chalk: "Chalk" };

function compVersions(c) {
  return c.versions?.length
    ? c.versions
    : [
        {
          code: c.code,
          desc: c.desc,
          opts: c.opts,
          note: c.seed ? "Comes with the studio" : `First version, from ${c.from || "a design"}`,
          at: c.at || 0,
          by: c.by || null,
        },
      ];
}

function drawComp(el) {
  const c = allComps().find((x) => x.name === st.comp),
    vs = compVersions(c),
    busy = !!st.compBusy;
  el.innerHTML = `<button class="btn sm ghost" data-act="compback">← All components</button>
  <div class="chead"><div><span class="hint">${esc(KINDS[c.kind] || c.kind || "Part")} · ${
    c.seed
      ? "comes with the studio"
      : `from ${esc(c.from || "a design")}`
  } · version ${vs.length}</span><h2>${esc(niceName(c.name))}</h2><p>${esc(c.desc || "")}</p></div></div>
  <div class="cprev">${PREV.map((z) => {
    const [W, H] = z.split("x").map(Number);
    return `<figure><canvas data-z="${z}" width="${W}" height="${H}" style="aspect-ratio:${W}/${H}"></canvas><figcaption>${
      z === "540x540"
        ? "Square"
        : z === "800x418" ? "Wide" : "300x250"
    }</figcaption></figure>`;
  }).join("")}</div>
  <div class="row"><span class="hint">Background</span>${Object.entries(BGS)
    .map(([k, l]) => `<button class="chip sm" data-act="compbg" data-v="${k}" aria-pressed="${st.compBg === k}">${l}</button>`)
    .join("")}<button class="btn sm ghost" data-act="compreplay">Replay</button></div>
  <p class="hint"><b>Options:</b> ${esc(c.opts || "none")}. Designs call it as <code>K.lib.${esc(c.name)}({...})</code>; the preview shows ${c.sample ? "sample options" : "the defaults"}.</p>
  ${st.compErr ? `<div class="note bad">${esc(st.compErr)}</div>` : ""}
  ${busy ? `<div class="steps"><div class="run"><i></i><span>${esc(st.compBusy)}</span></div></div>` : ""}
  <section class="cbox"><h3>Change it with Claude</h3><p class="hint">Describe what to change. Claude rewrites it, checks it renders at every size, and saves it as a new version. Designs that use it pick up the new version next time they're made or revised.</p>
    <textarea id="compask" rows="3" placeholder="e.g. Make the bars rounder and let them grow one at a time" ${busy ? "disabled" : ""}></textarea>
    <div class="row"><button class="btn sm" data-act="compask" ${busy ? "disabled" : ""}>Make a new version</button></div></section>
  <section class="cbox"><h3>Versions</h3><ol class="cvers">${
    vs.map((v, i) => `<li><b>v${i + 1}</b> <span>${esc(v.note || "")}</span> <span class="hint">${
      v.at
        ? new Date(v.at).toLocaleDateString(undefined, { month: "short", day: "numeric" })
        : ""
    }${v.by ? ` · ${esc(st.names[v.by] || "a teammate")}` : ""}</span>${
      i === vs.length - 1
        ? `<span class="hint"> · current</span>`
        : `<button class="btn sm ghost" data-act="compuse" data-i="${i}" ${busy ? "disabled" : ""}>Use this version</button>`
    }</li>`).join("")
  }</ol></section>
  <details class="cbox"><summary>Edit the code</summary><p class="hint">A function of (ctx, K, o). Saving tests it at three sizes first; a version that doesn't draw cleanly isn't saved.</p>
    <textarea id="compcode" class="code" rows="18" spellcheck="false" ${busy ? "disabled" : ""}>${esc(c.code)}</textarea>
    <div class="row"><button class="btn sm" data-act="compsave" ${busy ? "disabled" : ""}>Test and save as a new version</button><button class="btn sm ghost" data-act="compcopy">Copy the code</button></div></details>`;
  previewComp(c);
}

let compPrev = null;

function stopCompPrev() {
  stopClipPrev();
  if (compPrev) {
    compPrev.stop = true;
    compPrev.prog?.kill?.();
    compPrev = null;
  }
}

async function previewComp(c, code) {
  stopCompPrev();
  const me = (compPrev = { stop: false });
  const prog = `const DURATION = 4;\nfunction draw(ctx, t, K){ ctx.fillStyle = K.C[${JSON.stringify(st.compBg)}] || "#1E4B3C"; ctx.fillRect(0, 0, K.W, K.H); const ink = ${JSON.stringify(st.compBg)} === "pine" ? K.C.white : K.C.pine; K.lib[${JSON.stringify(c.name)}](${c.sample ? `(${c.sample})` : "{}"}); }`;
  try {
    me.prog = await loadProg(prog, [...allComps().filter((x) => x.name !== c.name), { name: c.name, code: code || c.code }]);
  } catch (e) {
    if (!me.stop) {
      st.compErr = "This version doesn't draw: " + String(e.message || e).slice(0, 160);
      const n = document.querySelector("#comps .cprev");
      if (n) n.insertAdjacentHTML("afterend", `<div class="note bad">${esc(st.compErr)}</div>`);
      st.compErr = "";
    }
    return;
  }
  const t0 = performance.now(),
    cvs = [...document.querySelectorAll("#comps canvas[data-z]")];
  while (!me.stop) {
    const t = Math.min(4, ((performance.now() - t0) / 1000) % 5.5);
    for (const cv of cvs) {
      if (me.stop || !cv.isConnected) {
        me.stop = true;
        break;
      }
      const [W, H] = cv.dataset.z.split("x").map(Number);
      try {
        const r = await me.prog.render(W, H, { as: "bitmap", t });
        if (r.bitmap) {
          if (!me.stop) cv.getContext("2d").drawImage(r.bitmap, 0, 0, W, H);
          r.bitmap.close?.();
        }
      } catch {
        me.stop = true;
      }
    }
    await new Promise((r) => setTimeout(r, 40));
  }
  me.prog?.kill?.();
}

async function compShots() {
  return (
    await Promise.all(
      [...document.querySelectorAll("#comps canvas[data-z]")].map((cv) => new Promise((r) => cv.toBlob(r, "image/png"))),
    )
  ).filter(Boolean);
}

async function saveCompVersion(c, next) {
  const versions = [
    ...compVersions(c),
    {
      code: next.code,
      desc: next.desc,
      opts: next.opts,
      note: String(next.note || "Edited").slice(0, 160),
      at: Date.now(),
      by: uid || null,
    },
  ].slice(-20);
  const data = {
    code: next.code,
    desc: String(next.desc || "").slice(0, 300),
    opts: String(next.opts || "").slice(0, 300),
    versions,
    editedAt: Date.now(),
    editedBy: uid || null,
  };
  if (c.id) {
    try {
      await db.doc(`components/${c.id}`).update(data);
      return;
    } catch {
      // It was deleted elsewhere, so it's added again below.
    }
  }
  await db.collection("components").add({
    name: c.name,
    kind: c.kind || "part",
    uses: c.uses || 0,
    by: uid || null,
    from: c.from || (c.seed ? "the studio's own library" : "a design"),
    at: Date.now(),
    ...data,
  });
}

async function changeComp(how, arg) {
  const c = allComps().find((x) => x.name === st.comp);
  if (!c) return;
  if (!db) {
    toast("The component library isn't available in this browser.");
    return;
  }
  st.compErr = "";
  st.compBusy = how === "ask" ? "Claude is rewriting it" : "Testing your version";
  drawComps();
  try {
    let next;
    if (how === "code") next = { code: arg, desc: c.desc, opts: c.opts, note: "Edited the code by hand" };
    else if (how === "use") {
      const v = compVersions(c)[arg];
      next = { code: v.code, desc: v.desc, opts: v.opts, note: `Back to v${arg + 1}` };
    } else {
      if (!sample) throw { message: "The studio is still starting. Try again in a moment." };
      const shots = await compShots();
      const out = await ask(
        `You keep Northwind's Webinar Studio component library: reusable, animated canvas parts that designs call as K.lib.name(o).
A teammate wants this component changed: "${arg}"

# THE COMPONENT: ${c.name} (${c.kind || "part"})
What it does: ${c.desc}
Options: ${c.opts}
Code:
${c.code}

Attached: how it looks now with default options on ${st.compBg}, at square, wide and 300x250.

${kitDoc()}

# RULES
Keep the name and the function(ctx, K, o) shape. Keep every existing option working (designs already call it), add options rather than renaming them. It stays inside its box, saves and restores ctx state, animates with K.at, K.ease and K.t, uses brand colours from K.C as defaults, and stays readable from 300x250 up. Never draw animals or mascots.

Answer with one \`\`\`json block: {"code":"function(ctx, K, o){ ... }","desc":"one sentence: what it draws and when to use it","opts":"its options with defaults, short","note":"a few words for the version list, e.g. 'Rounder bars that grow one by one'"}`,
        { tier: "default", images: shots, task: "component" },
      );
      const jf = lastFence(out, ["json"]);
      next = (jf && parseJSON(jf.body)) || {};
      next.desc ||= c.desc;
      next.opts ||= c.opts;
    }
    if (!/^\s*function\s*\(/.test(next.code || ""))
      throw { message: "That isn't a component function: it has to start with function(ctx, K, o)." };
    st.compBusy = "Checking it draws at every size";
    drawComps();
    if (!(await testComp({ name: c.name, code: next.code })))
      throw {
        message: "That version threw an error at one of the test sizes, so it wasn't saved. The current version is unchanged.",
      };
    st.compBusy = "Saving";
    await saveCompVersion(c, next);
    toast(`Saved ${c.name} v${compVersions(c).length + 1}.`);
  } catch (e) {
    st.compErr = e?.message || sampleErr(e);
  }
  st.compBusy = "";
  drawComps();
}
