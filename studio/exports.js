/* Everything that leaves the studio: PNG, SVG, video recordings, HTML5 ad zips, documents and the zip of all of it. */

// One self-contained HTML ad: the design program, the kit it draws with and the components it uses.
function adDoc(job, g, W, H) {
  const G = job.groups[g],
    b = job.brief,
    comps = compClosure(G.code);
  const url = job.req.url && /^https?:\/\//.test(job.req.url) ? job.req.url : BRAND.site;
  const pick = b.photo,
    ph = pick != null && /K\.(photo|cover)\(/.test(G.code + comps.map((c) => c.code).join("")) ? job.photoData?.[pick] : null;
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="ad.size" content="width=${W},height=${H}"><title>${esc(b.headline || BRAND.name)}</title>
<script>var clickTag = ${JSON.stringify(url).replace(/</g, "\\u003c")};<\/script>
<style>html,body{margin:0;padding:0;background:#fff}#ad{position:relative;width:${W}px;height:${H}px;overflow:hidden;cursor:pointer}canvas{display:block;width:${W}px;height:${H}px}</style></head>
<body><div id="ad" role="link" tabindex="0" aria-label="${esc((b.headline || "") + ". " + (b.cta || ""))}"><canvas id="c" width="${W * 2}" height="${H * 2}"></canvas></div>
${comps.length ? libScripts(comps) : ""}<script>${KIT_SRC}
var ENV=${envJson([])};
var PROG=(function(){
${safeCode(G.code)}
;return {draw:draw,dur:typeof DURATION==="number"&&DURATION>0?DURATION:5};})();
(function(){var W=${W},H=${H},cv=document.getElementById("c"),ctx=cv.getContext("2d"),make=KIT(ENV),photos=[],D=Math.min(15,PROG.dur),ad=document.getElementById("ad");
function go(){window.open(window.clickTag,"_blank");}
ad.addEventListener("click",go);ad.addEventListener("keydown",function(e){if(e.key==="Enter")go();});
function frame(t){ctx.setTransform(2,0,0,2,0,0);PROG.draw(ctx,t,make(ctx,W,H,t,PROG.dur,{photos:photos,pick:${ph ? 0 : "null"}}));}
function start(){if(window.matchMedia&&matchMedia("(prefers-reduced-motion: reduce)").matches)return frame(PROG.dur);var t0=performance.now();(function f(){var t=Math.min(D,(performance.now()-t0)/1000);frame(t>=D?PROG.dur:t);if(t<D)requestAnimationFrame(f);})();}
${ph ? `var im=new Image();im.src=${JSON.stringify(ph)};im.decode().then(function(){photos[0]=im;}).catch(function(){}).then(start);` : "start();"}
})();
<\/script></body></html>`;
}

async function photoDataFor(job) {
  const p = job.brief.photo;
  if (p == null || job.photoData?.[p]) return;
  const bm = photoBitmaps[p];
  if (!bm) return;
  const s = Math.min(1, 1400 / Math.max(bm.width, bm.height)),
    c = document.createElement("canvas");
  c.width = Math.round(bm.width * s);
  c.height = Math.round(bm.height * s);
  c.getContext("2d").drawImage(bm, 0, 0, c.width, c.height);
  (job.photoData ||= {})[p] = c.toDataURL("image/jpeg", 0.8);
}

async function html5Zip(job, g, z) {
  await photoDataFor(job);
  const [W, H] = sizeWH(z),
    html = adDoc(job, g, W, H),
    backup = job.blobs?.[`${g}|${z}|0`];
  const files = [{ name: "index.html", data: html }];
  if (backup) files.push({ name: "backup.png", data: new Uint8Array(await backup.arrayBuffer()) });
  return makeZip(files);
}

async function exportSvg(job, it, quiet) {
  const G = job.groups[it.g],
    [W, H] = sizeWH(it.z);
  try {
    const r = await G.prog.render(W, H, { as: "svg", extra: extrasFor(job, it.g, it.z, it.i) });
    return new Blob([r.svg], { type: "image/svg+xml" });
  } catch (e) {
    if (!quiet) toast("This design uses canvas features the SVG writer can't copy. Use the PNG.");
    return null;
  }
}

async function exportPng2x(job, it) {
  const G = job.groups[it.g],
    [W, H] = sizeWH(it.z);
  const r = await G.prog.render(W, H, { as: "png", scale: 2, extra: extrasFor(job, it.g, it.z, it.i) });
  return r.blob;
}

const REC_TYPE = () =>
  ["video/mp4;codecs=avc1.640028", "video/mp4;codecs=avc1", "video/mp4", "video/webm;codecs=vp9", "video/webm"].find(
    (t) => window.MediaRecorder && MediaRecorder.isTypeSupported(t),
  );

let playing = null;

function stopAll() {
  if (playing) {
    playing.stop = true;
    playing = null;
  }
}

async function play(job, it, cv, record) {
  const G = job.groups[it.g],
    [W, H] = sizeWH(it.z),
    kind = FMT[job.fmt].kind,
    isVideo = kind === "video" || kind === "clip";
  stopAll();
  const me = (playing = { stop: false });
  cv.width = W;
  cv.height = H;
  const x = cv.getContext("2d");
  let rec = null,
    broke = "",
    silent = false,
    chunks = [],
    type = REC_TYPE(),
    video = null,
    ac = null;

  const total =
    kind === "clip" ? clipTiming(job).intro + clipTiming(job).dur + clipTiming(job).outro : G.prog.dur + (isVideo ? 0 : 1.2);
  if (kind === "clip") {
    video = document.createElement("video");
    video.src = st.clip.url;
    video.playsInline = true;
    video.muted = !record;
    await new Promise((r) => {
      video.onloadeddata = r;
      setTimeout(r, 6000);
    });
    video.currentTime = job.req.clipIn || 0;
    await new Promise((r) => {
      video.onseeked = r;
      setTimeout(r, 3000);
    });
  }
  if (record) {
    if (!type) return toast("This browser can't record video. Try Chrome.");
    const stream = cv.captureStream(30);
    if (video) {
      try {
        ac = new AudioContext();
        await ac.resume();
        const src = ac.createMediaElementSource(video),
          dest = ac.createMediaStreamDestination();
        src.connect(dest);
        dest.stream.getAudioTracks().forEach((t) => stream.addTrack(t));
      } catch {
        silent = true;
      }
    }
    rec = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: Math.min(16e6, W * H * 7) });
    rec.ondataavailable = (e) => {
      if (e.data.size) chunks.push(e.data);
    };
  }
  const T = kind === "clip" ? clipTiming(job) : null,
    X0 = extrasFor(job, it.g, it.z, it.i);
  const draw1 = async (t) => {
    const X = { ...X0 };
    if (video) {
      const vt = Math.max(0, Math.min(T.dur, t - T.intro));
      X.vt = vt;
      X.cue = cueAt(job, vt);
      if (t >= T.intro && t <= T.intro + T.dur && video.readyState >= 2) X.video = await createImageBitmap(video);
    }
    const r = await G.prog.render(W, H, { as: "bitmap", t: Math.min(t, G.prog.dur), extra: X });
    x.drawImage(r.bitmap, 0, 0);
    r.bitmap.close();
  };
  await draw1(0);
  if (rec) rec.start(250);
  const t0 = performance.now();
  let started = false;
  for (;;) {
    if (me.stop) break;
    const t = (performance.now() - t0) / 1000;
    if (video && !started && t >= T.intro) {
      started = true;
      try {
        await video.play();
      } catch {
        if (!me.stop) broke = "the speaker video wouldn't play";
        break;
      }
    }
    if (video && started && video.currentTime >= (job.req.clipIn || 0) + T.dur) video.pause();
    try {
      await draw1(Math.min(t, total));
    } catch (e) {
      broke = String(e.message || e).slice(0, 100);
      break;
    }
    if (t >= total) break;
    await new Promise((r) => requestAnimationFrame(r));
  }
  if (video) video.pause();
  if (ac) ac.close().catch(() => {});
  if (rec) {
    const stopped = new Promise((r) => {
      rec.onstop = r;
    });
    rec.stop();
    await stopped;
    if (playing === me) playing = null;
    // Half a recording looks like a finished file, so only a full one is handed over.
    if (me.stop || broke) {
      toast(`The recording stopped early${broke ? ` (${broke})` : ""}, so no video was saved. Record it again when you're ready.`);
      return null;
    }
    if (silent) toast("The browser blocked the sound, so this video is silent.");
    return new Blob(chunks, { type: type.split(";")[0] });
  }
  if (playing === me) playing = null;
  if (broke) toast(`Playback stopped: ${broke}`);
  return null;
}

const docKind = (job) =>
  (window.Docs && { ebook: "ebook", onepager: "onepager", deck: "deck", infographic: "infographic" }[job?.fmt]) || null;

// How many of a piece's VISUAL figures still have no picture that matches the copy.
const chartsLeft = (job) =>
  docKind(job)
    ? job.figs.filter((x, i) => {
        const G = job.groups["fig" + i];
        return !G?.code || (G.figDesc && G.figDesc !== x.desc);
      }).length
    : 0;

const docSig = (job) => {
  let h = 0;
  const t = String(job.copy || "");
  for (let i = 0; i < t.length; i++) h = (h * 31 + t.charCodeAt(i)) | 0;
  return h;
};

async function docFigure(job, n) {
  const g = "fig" + (n - 1);
  if (!job.groups[g]) return null;
  const it = itemsOf(job, g)[0],
    b = it && (await blobOf(job, key(it)));
  if (!b) return null;
  return new Promise((res) => {
    const im = new Image();
    im.onload = () => res(im);
    im.onerror = () => res(null);
    im.src = URL.createObjectURL(b);
  });
}

// The ebook and one-pager may trim the copy to fit their pages, so their layout is read as it comes back.
async function docSpec(job, prompt, kind, c) {
  for (let n = 0; n < 2; n++) {
    const out = await ask(prompt, { tier: "complex", task: "layout", data: { job, kind, c } }),
      jf = lastFence(out, ["json"]),
      v = parseJSON(jf ? jf.body : out.slice(out.indexOf("{"), out.lastIndexOf("}") + 1));
    if (kind === "ebook" ? v?.chapters?.length : v?.headline) return v;
  }
  throw new Error("the layout came back unreadable; build it again");
}

// An infographic says the approved copy word for word, so anything the layout reworded is dropped or asked for again.
async function saidInfo(job, prompt, c) {
  const hay = plainCopy(docCopy(job));
  let best = null,
    fix =
      "\n\nCHOOSE, NEVER REWRITE: every text value is a title, label or whole sentence copied exactly from the copy. Leave a sentence out rather than change it.";
  for (let n = 0; n < 2; n++) {
    const bad = [],
      k = (t) =>
        String(t || "")
          .split(/(?<=[.?!]["”’]?)\s+/)
          .filter((x) => {
            const ok = inCopy(hay, x.replace(/\*\*/g, ""));
            if (!ok) bad.push(x);
            return x && ok;
          })
          .join(" ");
    const out = await ask(prompt + fix, { tier: "complex", task: "layout", data: { job, kind: "infographic", c } }),
      jf = lastFence(out, ["json"]),
      v = parseJSON(jf ? jf.body : out.slice(out.indexOf("{"), out.lastIndexOf("}") + 1));
    if (!v) continue;
    const spec = {
      ...v,
      eyebrow: "Infographic",
      title: k(v.title),
      sub: k(v.sub),
      source: k(v.source),
      cta: { line: k(v.cta?.line), button: v.cta?.button ? c.cta : "" },
      sections: (Array.isArray(v.sections) ? v.sections : [])
        .map((x) => ({
          heading: k(x.heading),
          text: k(x.text),
          stat: x.stat?.value && k(x.stat.value) ? { value: x.stat.value, label: k(x.stat.label) } : null,
        }))
        .filter((x) => x.heading || x.text),
      compare: v.compare?.rows?.length
        ? {
            leftTitle: k(v.compare.leftTitle),
            rightTitle: k(v.compare.rightTitle),
            rows: v.compare.rows.map((x) => x.slice(0, 2).map(k)).filter((x) => x.length === 2 && x.every(Boolean)),
          }
        : null,
    };
    if (!best || bad.length < best.bad.length) best = { spec, bad };
    if (!bad.length) break;
    fix = `\n\nYOUR LAST ANSWER CHANGED APPROVED WORDS. These are not in the copy as written: ${bad
      .slice(0, 10)
      .map((x) => JSON.stringify(x))
      .join("; ")}. Copy titles and whole sentences exactly, or leave them out.`;
  }
  if (!best?.spec.title || (!best.spec.sections.length && !best.spec.compare?.rows.length))
    throw new Error("it didn't hold the approved copy word for word, so nothing was replaced. Try again");
  return best.spec;
}

async function buildDoc(job, note) {
  const kind = docKind(job),
    D = window.Docs;
  if (!kind || !D || !job.copy) return false;
  if (chartsLeft(job)) {
    const was = job.busy;
    job.busy = false;
    try {
      await designFigures(job, true);
    } finally {
      job.busy = was;
    }
  }
  if (kind === "deck") return true;
  const label = D.KINDS[kind].label,
    s = step(job, `Building the finished ${label}`);
  try {
    s.text = `Laying out the ${label}: the reader version`;
    paint();
    const c = {
      title: job.title,
      cta: job.brief?.cta || job.req.cta || "",
      url: job.req.url || "",
      from: job.from || "",
      figure: (n) => docFigure(job, n),

      tighten: async (p) => {
        const o = await ask(p, { tier: "default", task: "tighten" }),
          f2 = lastFence(o, ["json"]);
        return parseJSON(f2 ? f2.body : o.slice(o.indexOf("{"), o.lastIndexOf("}") + 1));
      },
    };
    const last =
      note && job.doc?.spec
        ? `\n\n# THE LAST LAYOUT (start from this layout and change only what the feedback asks for)\n\`\`\`json\n${JSON.stringify(job.doc.spec).slice(0, 30000)}\n\`\`\`\nThe team's feedback: "${String(note).slice(0, 1200)}"\nKeep every section, order, structure, comparison and number that the feedback doesn't touch exactly as it was; where the copy changed, use the new words.`
        : "";
    const layout = D.prompt(kind, c, docCopy(job)) + last,
      spec = kind === "infographic" ? await saidInfo(job, layout, c) : await docSpec(job, layout, kind, c);
    s.text = `Drawing the ${label} pages`;
    paint();
    const res = await D[kind](spec, kind, c, (t) => {
        s.text = t;
        paint();
      }),
      pdf = await D.pdf(res),
      thumbs = [];
    for (const cv of res.pages) {
      const sc = Math.min(1, 900 / cv.width),
        t = document.createElement("canvas");
      t.width = Math.round(cv.width * sc);
      t.height = Math.round(cv.height * sc);
      t.getContext("2d").drawImage(cv, 0, 0, t.width, t.height);
      thumbs.push(await new Promise((r) => t.toBlob(r, "image/png")));
    }
    const png = kind === "ebook" ? null : await new Promise((r) => res.pages[0].toBlob(r, "image/png"));
    const doc = {
      kind,
      label,
      fname: slug(job.title).replace(new RegExp(`-?${D.KINDS[kind].file}$`), "") + "-" + D.KINDS[kind].file,
      pages: res.pages.length,
      builtAt: Date.now(),
      sig: docSig(job),
      pdfSize: pdf.size,
      spec,
    };
    job.docBlobs = { pdf, png, thumbs };
    job.docUrls = { thumbs: thumbs.map((b) => URL.createObjectURL(b)) };
    if (assets) {
      try {
        doc.pdf = (await assets.upload(pdf)).id;
        if (png) doc.png = (await assets.upload(png)).id;
        doc.thumbs = [];
        for (const b of thumbs.slice(0, 40)) doc.thumbs.push((await assets.upload(b)).id);
      } catch {
        delete doc.pdf;
        delete doc.png;
        delete doc.thumbs;
      }
    }
    job.doc = doc;
    done(
      s,
      "done",
      `Built the finished ${label}: ${res.pages.length} page${res.pages.length > 1 ? "s" : ""}, PDF${png ? " and PNG" : ""}`,
    );
    return true;
  } catch (e) {
    done(s, "fail", `Couldn't build the finished ${label}: ${String(e?.message || sampleErr(e)).slice(0, 140)}`);
    return false;
  }
}

async function docFile(job, what) {
  if (job.docBlobs?.[what]) return job.docBlobs[what];
  const id = job.doc?.[what];
  if (!id) return null;
  try {
    return await (await fetch(assets.url(id))).blob();
  } catch {
    return null;
  }
}

function docHtml(job) {
  const kind = docKind(job);
  if (!kind || !job.finished || !window.Docs) return "";
  if (kind === "deck") return "";
  const label = Docs.KINDS[kind].label,
    d = job.doc,
    fresh = d && d.sig === docSig(job);
  const urls = job.docUrls?.thumbs || (d?.thumbs || []).map((id) => assets.url(id));
  return urls.length
    ? `<section class="grp docrow"><header><h3>Finished ${esc(label)}</h3>${fresh ? "" : `<span class="hint">The copy changed since this was built.</span>`}</header>
    <div class="docthumbs" style="display:flex;gap:12px;overflow-x:auto;padding:4px 0 10px">${urls
      .slice(0, 40)
      .map(
        (u, i) =>
          `<img src="${esc(u)}" alt="Page ${i + 1}" loading="lazy" style="height:420px;width:auto;flex:none;border-radius:6px;box-shadow:0 1px 4px rgba(18,51,42,.18);background:#fff">`,
      )
      .join("")}</div></section>`
    : "";
}

// Everything a piece has, in one zip. Whatever couldn't go in is named in its README.txt and on the page.
async function downloadAll(job) {
  const files = [{ name: "copy.md", data: job.copy }],
    kind = FMT[job.fmt].kind,
    missing = [],
    bytes = async (b) => new Uint8Array(await b.arrayBuffer()),
    // Adds what `make` returns, or notes what's missing and why.
    put = async (name, what, make) => {
      try {
        const b = await make();
        if (!b) throw new Error("it couldn't be made");
        files.push({ name, data: typeof b === "string" ? b : await bytes(b) });
      } catch (e) {
        missing.push(`${what}: ${String(e?.message || sampleErr(e)).slice(0, 160)}`);
      }
    };
  if (job.fmt === "deck") {
    const deck = (await deckReady(job)) ? { file: await deckFor(job) } : await deckMake(job);
    if (deck.wait) return;
    await put(`${slug(job.title)}.pptx`, "The PowerPoint file", () => {
      if (deck.file) return deck.file;
      throw new Error(deck.why);
    });
  }
  const items = Object.keys(job.groups).flatMap((g) => itemsOf(job, g));
  for (const it of items) await put(`${fileBase(job, it)}.png`, `PNG, ${it.label}`, () => blobOf(job, key(it)));
  for (const it of items)
    if (job.groups[it.g].prog)
      await put(`vector/${fileBase(job, it)}.svg`, `SVG, ${it.label}`, async () => {
        const b = await exportSvg(job, it, true);
        if (!b) throw new Error("this design uses canvas features the SVG writer can't copy");
        return b.text();
      });
  if (job.doc) {
    await put(`${job.doc.fname}.pdf`, "The PDF", () => docFile(job, "pdf"));
    if (job.doc.png || job.docBlobs?.png) await put(`${job.doc.fname}.png`, "The PNG", () => docFile(job, "png"));
  } else if (docKind(job) && job.fmt !== "deck") missing.push("The PDF: it hasn't been built yet. Build it, then download again");
  if (kind === "ad")
    for (const g of Object.keys(job.groups))
      if (job.groups[g].prog)
        for (const z of job.groups[g].sizes)
          await put(`html5/${slug(job.title)}-${z}.zip`, `HTML5 ad, ${z}`, () => html5Zip(job, g, z));
  if (kind === "video")
    missing.push("The video: it records in real time, so it downloads on its own. Use MP4 video, in the \u22ef menu under the video");
  if (kind === "clip")
    missing.push("The video: it records in real time, so it downloads on its own. Use Make the branded post, under the clip");
  const lines = [
    "vector/  Editable SVGs: live text, vector shapes, line work and clipping. Photos are embedded images.",
    "*.png    Final renders.",
    kind === "ad" ? "html5/   HTML5 ad zips with clickTag and a backup image." : "",
    job.fmt === "deck" ? "*.pptx   The slides, editable in PowerPoint." : "",
    "copy.md  The copy.",
  ].filter(Boolean);
  if (missing.length) lines.push("", "NOT IN THIS DOWNLOAD", ...missing.map((x) => `- ${x}.`));
  files.push({ name: "README.txt", data: `${job.title}\n\n${lines.join("\n")}\n\nMade in the Webinar Studio.` });
  await save(`${slug(job.title)}.zip`, makeZip(files));
  if (missing.length)
    say("ai", `Your download is missing ${missing.length === 1 ? "one thing" : `${missing.length} things`}. ${missing.join(". ")}.`, job);
}

async function docExport(job) {
  const img = async (g, k) => {
    const b = await blobOf(job, k || `${g}|${job.groups[g]?.sizes?.[0]}|0`);
    if (!b) return "";
    return await new Promise((r) => {
      const fr = new FileReader();
      fr.onload = () => r(fr.result);
      fr.readAsDataURL(b);
    });
  };
  const lead = slideItems(job).find((it) => !it.g.startsWith("fig")),
    cover = lead ? await img(lead.g, key(lead)) : "",
    figs = [];
  for (let i = 0; i < job.figs.length; i++) figs.push(job.groups["fig" + i] ? await img("fig" + i) : "");
  const body = md(job.copy, (i, desc) =>
    figs[i] ? `<figure><img src="${figs[i]}" alt="${esc(desc)}"></figure>` : `<div class="vis">Visual: ${inline(desc)}</div>`,
  );
  const html = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(job.title)}</title>
<style>body{margin:0;background:#fff;color:#22302B;font:17px/1.65 ${BRAND.fonts.body}}main{max-width:760px;margin:0 auto;padding:40px 24px 80px}h1,h2,h3{font-family:${BRAND.fonts.head};font-weight:700;color:#1E4B3C;line-height:1.12}
h1{font-size:44px}h2{font-size:30px;margin-top:48px;border-top:3px solid #FFA552;padding-top:18px}h3{font-size:22px}img{max-width:100%;display:block;border-radius:6px}.cover{margin:0 0 32px}
blockquote{margin:20px 0;padding:8px 20px;border-left:4px solid #FFA552;font-family:${BRAND.fonts.head};font-size:21px;color:#1E4B3C}table{border-collapse:collapse;width:100%;margin:16px 0;font-size:15px}th,td{border:1px solid #DDE6E0;padding:8px 10px;text-align:left;vertical-align:top}th{background:#F3F6F1}
mark{background:#FFF0B3}.vis{border:1px dashed #7D8C85;padding:12px;border-radius:8px;color:#7D8C85}figure{margin:24px 0}@media print{h2{break-before:page}main{padding:0}}</style></head>
<body><main>${cover ? `<img class="cover" src="${cover}" alt="${esc(job.title)}">` : ""}${body}</main></body></html>`;
  await save(`${slug(job.title)}.html`, new Blob([html], { type: "text/html" }));
}
