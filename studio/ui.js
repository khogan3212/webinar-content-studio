/* Painting the page from the state. */

async function copyRich(job) {
  const html = md(job.copy),
    text = job.copy;
  try {
    await navigator.clipboard.write([
      new ClipboardItem({
        "text/html": new Blob([html], { type: "text/html" }),
        "text/plain": new Blob([text], { type: "text/plain" }),
      }),
    ]);
    return true;
  } catch {
    // Some browsers only allow the older way, below.
  }
  let ok = false;
  const on = (e) => {
    e.preventDefault();
    e.clipboardData.setData("text/html", html);
    e.clipboardData.setData("text/plain", text);
    ok = true;
  };
  document.addEventListener("copy", on);
  try {
    document.execCommand("copy");
  } catch {
    ok = false;
  }
  document.removeEventListener("copy", on);
  return ok;
}

function mainAction(job) {
  const f = FMT[job.fmt],
    kind = docKind(job),
    b = (act, label) => `<button class="btn go" data-act="${act}">${label}</button>`;
  if (f.kind === "clip" && window.Clips) return "";
  if (job.toDesign) return "";
  if (!kind && job.gaps?.length) return b("adfix", gapName(job));
  if (kind === "deck") return deckAsk(job) ? "" : b("deckpptx", "Download the slides");
  if (kind)
    return job.doc && job.doc.sig === docSig(job)
      ? b("docpdf", "Download")
      : b("docbuild", job.doc ? "Rebuild with the new copy" : `Build the ${esc(Docs.KINDS[kind].label)}`);
  if (f.textOnly) return b("gdoc", "Copy with formatting");
  return b("all", "Download everything");
}

function moreMenu(job) {
  const f = FMT[job.fmt],
    kind = docKind(job),
    it = (act, label) => `<button data-act="${act}">${label}</button>`,
    figs = Object.keys(job.groups).some((g) => g.startsWith("fig"));
  const groups = [
    [
      kind || f.kind === "clip" || job.err || job.gaps?.length ? it("all", "Download everything") : "",
      it("copy", "Copy the text"),
      f.kind === "doc" && job.copy ? it("docx", "Download the text (HTML)") + it("mdx", "Download the text (Markdown)") : "",
      job.doc?.png || job.docBlobs?.png ? it("docpng", "Download PNG") : "",
      job.doc?.pdf ? it("docpdf", "Download PDF") : "",
    ],
    [
      kind && job.doc ? it("docbuild", "Build it again") : "",
      f.kind === "doc" && job.figs.length
        ? it("figs", `${figs ? "Redesign" : "Design"} the ${job.figs.length} visual${job.figs.length > 1 ? "s" : ""}`)
        : "",
      !job.house && HOUSE_FMTS(f) && job.groups[job.primary]?.code ? it("mkhouse", "Save as a house style") : "",
    ],
    [it("copyedit", "Edit the copy"), it("new", "Start something new")],
  ]
    .map((g) => g.filter(Boolean).join(""))
    .filter(Boolean);
  return `<details class="dmenu"><summary class="btn ghost dots" aria-label="More actions">⋯</summary><div class="menu">${groups.join("<hr>")}</div></details>`;
}

const gapName = (job) => `${job.gaps.every((g) => !job.groups[g]?.code) ? "Finish" : "Update"} the ${pieceNoun(job)}`;

function noticeHtml(job) {
  const ask = deckAsk(job);
  if (ask) return deckAskHtml(ask);
  if (job.gaps?.length) {
    const miss = job.gaps.every((g) => !job.groups[g]?.code);
    return `<div class="note row"><span style="flex:1;min-width:200px">${
      miss
        ? `Not designed yet: ${esc(sizesIn(job, job.gaps))}. The copy is safe.`
        : `The ${pieceNoun(job)} ${pieceNoun(job) === "images" ? "don't" : "doesn't"} say the latest copy yet.`
    }</span>${docKind(job) ? `<button class="btn sm" data-act="adfix">${gapName(job)}</button>` : ""}</div>`;
  }
  const left = job.err ? 0 : chartsLeft(job);
  if (left)
    return `<div class="note">${left} of ${job.figs.length} ${job.fmt === "deck" ? "picture" : "figure"}${job.figs.length > 1 ? "s" : ""} not made yet${
      job.figErr
        ? ` (${esc(job.figErr.replace(/\.$/, ""))})`
        : ""
    }. \u201c${
      job.fmt === "deck"
        ? "Download the slides"
        : "Build it again"
    }\u201d carries on from there.</div>`;
  if (job.fmt === "deck" && job.deckCheck && !job.deckCheck.checked && job.deckCheck.of === hashStr(job.copy || ""))
    return `<div class="note">${
      sample?.offline
        ? "Unchecked: looking over the finished slides needs Claude, so read through them before you present."
        : "Unchecked: the finished slides couldn't be looked over this time, so the last download wasn't checked. \u201cDownload the slides\u201d checks them again."
    }</div>`;
  return "";
}

const clockOf = (job) => {
  const s = job.busyAt ? Math.floor((Date.now() - job.busyAt) / 1000) : 0;
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

function progressOf(job) {
  const cur = [...job.steps].reverse().find((s) => s.state === "run"),
    text = job.chartNow || cur?.text || (job.finished ? "Working on your change" : "Getting started");
  if (job.finished) return { text, pct: 0 };
  const gs = Object.values(job.groups),
    total = job.toDesign ? 2 : 2 + gs.length * 2 + (docKind(job) ? 1 : 0),
    n =
      (job.copy && !job.streaming ? 1 : 0) + gs.reduce((a, G) => a + (G.prog ? 1 : 0) + (G.crit ? 1 : 0), 0) + (job.doc ? 1 : 0);
  return { text, pct: Math.max(4, Math.round((n / total) * 100)) };
}

function barHtml(p) {
  return `<div class="pbar${p.pct ? "" : " indet"}" role="progressbar" aria-label="Progress"${
    p.pct
      ? ` aria-valuenow="${p.pct}" aria-valuemin="0" aria-valuemax="100"`
      : ""
  }><b${p.pct ? ` style="width:${p.pct}%"` : ""}></b></div>`;
}

function progressHtml(job, open) {
  const p = progressOf(job);
  return `<section class="progress"><div class="row"><b role="status" style="flex:1">${esc(p.text)}</b><span class="hint pclock">${clockOf(job)}</span></div>${barHtml(p)}
    <p class="hint">${
      FMT[job.fmt].kind === "clip"
        ? "Keep this page open until it finishes."
        : "You can browse the studio or switch tabs. If you close this page it stops, then starts again when you're back."
    }</p>
    ${
      job.steps.length > 1
        ? `<details class="allsteps"${open ? " open" : ""}><summary>See each step</summary><div class="steps">${job.steps
            .slice(-12)
            .map((s) => `<div class="${s.state}"><i></i><span>${esc(s.text)}</span></div>`)
            .join("")}</div></details>`
        : ""
    }</section>`;
}

function paintTracker() {
  let el = $("#tracker");
  if (!el) {
    el = document.createElement("section");
    el.id = "tracker";
    el.setAttribute("aria-label", "Build progress");
    document.body.append(el);
  }
  const js = st.jobs.filter((j) => (j.busy || !j.finished) && !j.opening && !(st.view === "create" && st.job === j));
  document.querySelectorAll(".pclock").forEach((c) => {
    if (st.job) c.textContent = clockOf(st.job);
  });
  for (const j of js) j.busyAt ||= Date.now();
  const html = js
    .map((j) => {
      const p = progressOf(j);
      return `<button data-act="tracked" data-id="${esc(j.id)}"><span class="row"><b>${esc(j.title || FMT[j.fmt].label)}</b><span class="hint">${clockOf(j)}</span></span>${barHtml(p)}<span class="hint">${esc(p.text)}</span></button>`;
    })
    .join("");
  el.hidden = !html;
  if (el._h !== html) {
    el._h = html;
    paintHtml(el, html, "tracker");
  }
}

let trackerErr = false;
setInterval(() => {
  try {
    paintTracker();
    saveBuilds.beat();
  } catch (e) {
    if (!trackerErr) console.error("The progress panel stopped updating:", e);
    trackerErr = true;
  }
}, 1000);

addEventListener("beforeunload", (e) => {
  if (st.talking || st.jobs.some((j) => !j.opening && (j.busy || !j.finished))) {
    e.preventDefault();
    e.returnValue = "";
  }
});

const PATCH_KEYS = [
  "id",
  "data-id",
  "data-k",
  "data-slot",
  "data-v",
  "data-act",
  "data-more",
  "data-i",
  "data-n",
  "data-t",
  "data-g",
  "data-p",
  "data-d",
  "data-word",
  "data-tab",
  "type",
];

const attrSig = (n) => [...n.attributes].map((a) => a.name + "=" + a.value).join("|");

function nodeSig(n) {
  if (n.nodeType !== 1) return String(n.nodeType);
  const t = n.localName,
    g = (k) => n.getAttribute(k) || "";
  if (t === "img" || t === "video" || t === "audio" || t === "source") return t + "|" + g("src") + "|" + g("id");
  if (t === "iframe") return t + "|" + g("data-n") + "|" + g("srcdoc") + "|" + g("src");
  return t + "|" + g("class").split(" ")[0] + "|" + PATCH_KEYS.map(g).join("|");
}

function markDrawn(root) {
  root.querySelectorAll?.("canvas, details").forEach(markOne);
  if (root.nodeType === 1) markOne(root);
  return root;
}

function markOne(n) {
  if (n.localName === "canvas") n._drawn = attrSig(n);
  else if (n.localName === "details") n._open = n.hasAttribute("open");
}

function patchNode(o, n) {
  if (o.nodeType !== 1) {
    if (o.nodeValue !== n.nodeValue) {
      o.nodeValue = n.nodeValue;
      return 1;
    }
    return 0;
  }
  if (o.hasAttribute("data-own")) return 0;
  const t = o.localName;
  let ch = 0;
  if (t === "canvas") {
    const s = attrSig(n);
    if ((o._drawn ?? attrSig(o)) === s) return 0;
    const f = markDrawn(document.importNode(n, true));
    o.replaceWith(f);
    return 1;
  }
  const keepOpen = t === "details" && o._open === n.hasAttribute("open");
  for (const a of [...o.attributes])
    if (!n.hasAttribute(a.name) && !(keepOpen && a.name === "open")) {
      o.removeAttribute(a.name);
      ch++;
    }
  for (const a of n.attributes)
    if (o.getAttribute(a.name) !== a.value && !(keepOpen && a.name === "open")) {
      o.setAttribute(a.name, a.value);
      ch++;
    }
  if (t === "details") o._open = n.hasAttribute("open");
  if (t === "textarea") {
    const v = n.textContent;
    if (o.textContent !== v) o.textContent = v;
    if (o.value !== v) {
      o.value = v;
      ch++;
    }
    return ch;
  }
  ch += patchKids(o, n);
  if (t === "input") {
    if (o.type === "checkbox" || o.type === "radio") {
      const c = n.hasAttribute("checked");
      if (o.checked !== c) {
        o.checked = c;
        ch++;
      }
      o.indeterminate = false;
    } else if (o.type !== "file") {
      const v = n.getAttribute("value") || "";
      if (o.value !== v) {
        o.value = v;
        ch++;
      }
    }
  } else if (t === "select" && o.value !== n.value) {
    o.value = n.value;
    ch++;
  }
  return ch;
}

function patchKids(o, n) {
  const A = [...o.childNodes],
    B = [...n.childNodes],
    as = A.map(nodeSig),
    bs = B.map(nodeSig),
    to = new Array(B.length).fill(-1);
  let s = 0,
    ae = A.length,
    be = B.length;
  while (s < ae && s < be && as[s] === bs[s]) {
    to[s] = s;
    s++;
  }
  while (ae > s && be > s && as[ae - 1] === bs[be - 1]) to[--be] = --ae;
  const p = ae - s,
    q = be - s;
  if (p && q && p * q < 4e5) {
    const L = Array.from({ length: p + 1 }, () => new Uint16Array(q + 1));
    for (let i = p - 1; i >= 0; i--)
      for (let j = q - 1; j >= 0; j--)
        L[i][j] = as[s + i] === bs[s + j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
    for (let i = 0, j = 0; i < p && j < q;)
      if (as[s + i] === bs[s + j]) {
        to[s + j] = s + i;
        i++;
        j++;
      } else if (L[i + 1][j] >= L[i][j + 1]) i++;
      else j++;
  }
  const kept = new Set(to);
  let ch = 0,
    at = null;
  A.forEach((x, i) => {
    if (!kept.has(i)) {
      x.remove();
      ch++;
    }
  });
  for (let j = B.length - 1; j >= 0; j--) {
    let x = A[to[j]];
    if (x) {
      const before = x.previousSibling,
        c = patchNode(x, B[j]);
      ch += c;
      if (!x.parentNode) x = before ? before.nextSibling : o.firstChild;
    } else {
      x = markDrawn(document.importNode(B[j], true));
      o.insertBefore(x, at);
      ch++;
    }
    at = x;
  }
  return ch;
}

function paintHtml(el, html, key) {
  if (el._key !== key || !el.firstChild) {
    el._key = key;
    el.innerHTML = html;
    markDrawn(el);
    return 1;
  }
  const tp = document.createElement("template");
  tp.innerHTML = html;
  return patchKids(el, tp.content);
}

function paint() {
  syncComposer();
  const w = $("#work"),
    a = document.activeElement;
  if (a && w.contains(a) && a.matches("textarea,input")) {
    paint.pending = true;
    return;
  }
  paint.pending = false;
  const job = st.job;
  if (!job) {
    paintHtml(w, emptyHtml(), "empty");
    return;
  }
  const f = FMT[job.fmt];
  const tabs =
    st.jobs.length > 1
      ? `<div class="vers" role="group" aria-label="Pieces in this session"><span class="hint">This session</span>${
        st.jobs.map((j) => `<button class="chip sm" data-act="job" data-id="${esc(j.id)}" aria-pressed="${j === job}">${esc((j.title || FMT[j.fmt].label).slice(0, 34))}</button>`).join("")
      }</div>`
      : "";
  const working = !job.finished || job.busy,
    old = w.querySelector("details.allsteps")?.open;
  const copyBox = `<div class="copy" id="copybox" data-own></div>${
    !working && job.toDesign && !job.err
      ? `<div class="row" style="margin:16px 0 0;justify-content:flex-end"><button class="btn go" data-act="design">Approve copy and design</button></div>`
      : ""
  }`;
  paintHtml(
    w,
    tabs +
      `<div class="head"><div style="flex:1 1 320px"><h2>${esc(job.title || f.label)}</h2><div class="meta">${esc(f.label)}${job.saved ? " · Saved" : ""}${
        !working && job.versions.length > 1
          ? ` · <label class="sr" for="verpick">Version</label><select id="verpick" data-verpick>${
            job.versions.map((v, i) => `<option value="${i}"${i === job.ver ? " selected" : ""}>Version ${i + 1}: ${esc(v.note.slice(0, 40))}</option>`).join("")
          }</select>`
          : ""
      }${
        !working && HOUSE_FMTS(f) && !job.toDesign
          ? ` · <button class="linkish" data-act="styles" aria-expanded="${!!st.stylesOpen}">Style: ${
            esc(job.house ? houseStyles(f).find((s) => s.key === job.house)?.name || "House style" : "New design")
          }</button>`
          : ""
      }</div></div>
    ${working ? "" : `<div class="row">${job.err ? `<button class="btn go" data-act="retry">Try again</button>` : mainAction(job)}${moreMenu(job)}</div>`}</div>
  ${!working && HOUSE_FMTS(f) && !job.toDesign && st.stylesOpen ? styleRow(job) : ""}
  ${working ? progressHtml(job, old) : ""}
  ${job.err ? `<div class="note bad">${esc(job.err)}</div>` : ""}
  ${!working ? noticeHtml(job) : ""}
  ${f.kind === "doc" ? "" : copyBox}
  ${f.kind === "clip" && window.Clips ? tplHtml(job) : ""}
  ${groupsHtml(job)}
  ${docHtml(job)}
  ${f.kind === "doc" ? copyBox : ""}`,
    job.id,
  );
  paintCopy(job);
  slideChip();
  if (f.kind === "clip" && window.Clips) drawTpls(job);
}

// The start screen: every format under its group, straight from FORMATS.
const TILES = [...new Set(FORMATS.map((f) => f.group))].map((g) => [
  g,
  FORMATS.filter((f) => f.group === g).map((f) => [f.label, f.hint, f.ex]),
]);

function emptyHtml() {
  return `<div class="hero"><h2>Pick a format</h2><p>One or more, then describe the topic in the chat.</p>
    ${sample ? "" : `<div class="note bad" style="margin-top:16px">The studio is still starting.</div>`}</div>
  ${
    st.picked.size
      ? `<div class="pickbar" role="region" aria-label="Selected formats"><span><b>${st.picked.size} selected</b> ${esc([...st.picked.keys()].join(" · "))}</span><button class="btn sm ghost" data-act="pickclear">Clear</button><button class="btn sm go" data-act="pickgo">Describe the topic →</button></div>`
      : ""
  }
  <div class="gallery">${
    TILES.map(([h, ts]) => `<h3>${esc(h)}</h3>${
      ts.map(([b, d, ex]) => `<button type="button" class="tile" data-act="pick" data-n="${esc(b)}" data-v="${esc(ex)}" aria-pressed="${st.picked.has(b)}" title="${esc(d)}"><b>${esc(b)}</b><i class="tick" aria-hidden="true"></i></button>`).join("")
    }`).join("")
  }</div>`;
}

const slideItems = (job) =>
  shownFirst(
    job.fmt,
    Object.keys(job.groups).flatMap((g) => itemsOf(job, g)),
  );

const slideIx = (job, its) => {
  const at = its.findIndex((it) => key(it) === job.slide);
  return at >= 0
    ? at
    : Math.max(
        0,
        its.findIndex((it) => job.urls?.[key(it)]),
      );
};

function slideBar(its, at) {
  const n = its.length;
  if (n < 2) return "";
  const unit = its.every((it) => /^\d+x\d+$/.test(it.label))
    ? " size"
    : its.every((it) => /^Slide /.test(it.label))
      ? " slide"
      : "";
  const arw = (d, label, off) =>
    `<button type="button" class="arw lab${d < 0 ? " back" : ""}" data-act="slidego" data-d="${d}" aria-label="${label}${unit}" ${off ? "disabled" : ""}>${
      d < 0
        ? `<i></i><span>Previous</span>`
        : `<span>Next${unit}</span><i></i>`
    }</button>`;
  const chips = n <= 10 && its.every((it) => it.label.length <= 12);
  return `<div class="pslide">${arw(-1, "Previous", at === 0)}${
    chips
      ? `<div class="chips" role="group" aria-label="Size on show">${
        its.map((it, i) => `<button type="button" class="chip sm" data-act="slidepick" data-i="${i}" aria-pressed="${i === at}">${esc(it.label)}</button>`).join("")
      }</div>`
      : `<select data-slide aria-label="Choose what to show">${its.map((it, i) => `<option value="${i}"${i === at ? " selected" : ""}>${esc(it.label)} (${i + 1} of ${n})</option>`).join("")}</select>`
  }${arw(1, "Next", at === n - 1)}</div>`;
}

function slideTo(job, i) {
  const its = slideItems(job),
    box = $("#slides");
  if (!box || !its.length) return;
  i = Math.min(Math.max(0, i), its.length - 1);
  job.slide = key(its[i]);
  box.querySelectorAll(".proof").forEach((p, n) => {
    p.hidden = n !== i;
  });
  box.querySelectorAll("[data-g]").forEach((x) => {
    x.hidden = x.dataset.g !== its[i].g;
  });
  box.querySelectorAll("details.dmenu[open]").forEach((d) => {
    d.open = false;
  });
  box.querySelectorAll(".pslide .chip").forEach((c, n) => c.setAttribute("aria-pressed", n === i));
  const sel = box.querySelector(".pslide select");
  if (sel) sel.value = i;
  const prev = box.querySelector('.arw[data-d="-1"]'),
    next = box.querySelector('.arw[data-d="1"]');
  if (prev) prev.disabled = i === 0;
  if (next) next.disabled = i === its.length - 1;
  slideChip();
}

function slideChip() {
  const c = $('#slides .pslide .chip[aria-pressed="true"]'),
    r = c?.parentElement;
  if (r && r.scrollWidth > r.clientWidth) r.scrollLeft = c.offsetLeft - r.offsetLeft - (r.clientWidth - c.offsetWidth) / 2;
}

function groupsHtml(job) {
  if (job.toDesign) return "";
  const f = FMT[job.fmt],
    its = slideItems(job),
    at = slideIx(job, its),
    on = its[at];
  if (!its.length) return "";
  if (f.kind === "clip" && (wholeOf(job) || (job.finished && !Object.values(job.groups).some((G) => G.prog || G.err || G.code))))
    return "";
  const vid = ["video", "clip"].includes(f.kind);
  const proofs = its
    .map((it, i) => {
      const G = job.groups[it.g];
      return proofHtml(job, it, G, vid, !!G.prog && f.kind === "ad", MOVES(f) && !it.g.startsWith("fig"), i !== at);
    })
    .join("");
  const notes = Object.entries(job.groups)
    .map(
      ([g, G]) => `<div data-g="${esc(g)}"${on.g === g ? "" : " hidden"}>
    ${
      G.fallback
        ? `<div class="warn">Claude's design didn't run, so this is the standard layout. Give feedback to try again.</div>`
        : ""
    }${G.err && !G.fallback ? `<div class="warn">${esc(G.err)}</div>` : ""}${
      G.crit
        ? `<details class="crit"><summary>Design notes</summary>${G.concept ? `<p class="hint" style="margin:6px 0 0">${esc(G.concept)}</p>` : ""}<p class="hint" style="margin:6px 0 0">${
          G.crit.house
            ? "House style, checked with nothing to fix."
            : G.crit.caught.length ? `Checked: ${G.crit.caught.length} caught${G.crit.fixed.length ? `, ${G.crit.fixed.length} fixed` : ""}.` : "Checked, nothing to fix."
        }</p>
      ${G.crit.caught.length ? `<ul>${G.crit.caught.map((c) => `<li>${esc(c)}</li>`).join("")}</ul>` : ""}${
        G.crit.fixed.length
          ? `<div class="hint" style="margin-top:6px">Fixed: ${esc(G.crit.fixed.join("; "))}</div>`
          : ""
      }</details>`
        : ""
    }${G.warn?.length && !G.crit ? `<div class="warn" style="margin-top:8px">${G.warn.slice(0, 4).map(esc).join("<br>")}</div>` : ""}</div>`,
    )
    .join("");
  return `<div class="groups"><section class="grp" id="slides">${slideBar(its, at)}<div class="proofs one">${proofs}</div>${notes}</section></div>`;
}

function proofHtml(job, it, G, vid, canH5, moves, off) {
  const [W, H] = sizeWH(it.z),
    k = key(it),
    url = job.urls?.[k],
    maxW = Math.min(W, it.z === "728x90" || it.z === "970x250" ? 728 : 460),
    sc = Math.min(1, maxW / W, 520 / H);
  const dw = Math.round(W * sc),
    ok = !!G.prog;
  return `<div class="proof"${off ? " hidden" : ""} style="width:${Math.max(dw, 220)}px;max-width:100%"><div class="frame" style="width:${dw}px;max-width:100%;aspect-ratio:${W}/${H}" id="pf-${esc(k)}">${
    url
      ? `<img src="${url}" alt="${esc(it.label)}" width="${W}" height="${H}" data-act="zoom" data-k="${esc(k)}" style="cursor:zoom-in">`
      : `<span class="hint">${G.err ? "No render" : "Drawing…"}</span>`
  }</div>
   <div class="cap"><b>${esc(it.label)}</b>${ok && moves ? `<button class="btn sm ghost" data-act="play" data-k="${esc(k)}">Play</button>` : ""}${
     url && !job.busy
       ? `<details class="dmenu"><summary class="btn sm ghost">Download</summary><div class="menu"><button data-act="png" data-k="${esc(k)}">PNG</button>${
         ok
           ? `<button data-act="png2" data-k="${esc(k)}">PNG, double size</button><button data-act="svg" data-k="${esc(k)}">SVG, editable vector</button>${
             moves
               ? `<button data-act="mp4" data-k="${esc(k)}">MP4 video</button>`
               : ""
           }${canH5 ? `<button data-act="h5" data-k="${esc(k)}">HTML5 ad</button>` : ""}`
           : ""
       }</div></details>`
       : ""
   }</div></div>`;
}

const COPY_TABS = {
  social: { image: "Image copy", promo: "Post copy", home: "promo" },
  carousel: { image: "Image copy", promo: "Post copy", home: "image", ask: 1 },
  quote: { image: "Image copy", promo: "Post copy", home: "promo" },
  infographic: { image: "Image copy", promo: "Post copy", home: "image", ask: 1 },
  socialvideo: { image: "Video copy", promo: "Post copy", home: "image", ask: 1 },
  demo: { image: "Video copy", promo: "Post copy", home: "image", ask: 1 },
  clip: { image: "Video copy", promo: "Post copy", home: "image", ask: 1 },
  youtube: { image: "Image copy", promo: "Title and description", home: "promo", ask: 1 },
  email: { image: "Image copy", promo: "Email copy", home: "promo" },
  image: { image: "Image copy", promo: "Post copy", home: "promo" },
  other: { image: "Image copy", promo: "Post copy", home: "promo" },
};

const NET = "linkedin|instagram|facebook|meta|tiktok|threads|twitter|youtube(?: shorts)?|shorts|reels|social";

const PROMO_LABEL = new RegExp(
  `^(?:(?:${NET}|x)(?:\\s*(?:/|and|&|,)\\s*(?:${NET}|x))*(?:\\s*\\([^)]*\\))?|(?:(?:${NET}|x)\\s+)?(?:post|post copy|post text|caption|captions|post caption|captions? (?:for|to) .*|hashtags|promotional copy|promo copy|social copy|ad copy|email copy|title and description))$`,
  "i",
);

const IMAGE_LABEL =
  /^(?:slides?(?: copy| text| by slide)?|slide \d+\b.*|(?:image|video|card|graphic|header|thumbnail|infographic|on[- ](?:image|slide|screen|video))(?: image)? (?:copy|text|words)|thumbnail|script|storyboard|storyline|voice ?over(?: script)?)$/i;

const PROMO_HEAD = new RegExp(
  `\\bpost(?:ing)? (?:copy|text|caption)|\\b(?:${NET}|x) (?:post|caption|copy|version)|\\bcaptions? (?:for|to post)|\\bpromotional\\b`,
  "i",
);

const IMAGE_HEAD =
  /\b(?:slides?|on[- ](?:image|slide|screen|video)|thumbnail|title card|end screen|script|story ?(?:line|board)|voice ?over|captions? note)\b|\b(?:image|video|graphic|card|header) (?:copy|text|words|image)\b|\b(?:words|text) on\b/i;

const PROMO_HEAD2 = new RegExp(`\\bcaptions?\\b|\\bhashtags?\\b|\\b(?:${NET})\\b|\\bfirst comment\\b`, "i");

function copySide(label, level, home) {
  const t = label
    .replace(/[*_`]/g, "")
    .replace(/^\d+[.)]\s+/, "")
    .replace(/\s*:\s*$/, "")
    .trim();
  if (PROMO_LABEL.test(t)) return "promo";
  if (IMAGE_LABEL.test(t) || (home === "image" && /^sources?$/i.test(t))) return "image";
  if (level < 2 || level > 4) return "";
  return PROMO_HEAD.test(t) ? "promo" : IMAGE_HEAD.test(t) ? "image" : PROMO_HEAD2.test(t) ? "promo" : "";
}

function copySegs(src, T) {
  const home = T.home,
    segs = [],
    at = {};
  let side = home,
    fence = false,
    locked = false;
  const enter = (level, hit) => {
    for (let n = level; n < 7; n++) delete at[n];
    if (!hit) for (let n = level - 1; n > 0 && !hit; n--) hit = at[n];
    side = at[level] = hit || home;
  };
  String(src || "")
    .replace(/\r/g, "")
    .split("\n")
    .forEach((l) => {
      let m;
      if (/^```/.test(l)) fence = !fence;
      else if (!fence) {
        const own = (l.match(/^#{1,4}\s+(.+?)\s*$/) || [])[1]?.toLowerCase(),
          tab = own && ["image", "promo"].find((k) => isTab(own, T[k]));
        if (tab) {
          side = tab;
          locked = true;
        } else if (locked) {
        } else if ((m = l.match(/^(#{1,4})\s+(.+)$/))) enter(m[1].length, copySide(m[2], m[1].length, home));
        else if (/^\s*(?:\*\*)?PLATFORM:/i.test(l)) enter(2, "promo");
        else if (
          /^\s*(?:[-*]\s+)?(?:\*\*)?Slide\s+\d+\b[^:]{0,40}:/i.test(l) ||
          /^\s*\|\s*(?:\*\*)?(?:Slide|Scene|Time)\b/i.test(l)
        )
          enter(5, "image");
        else if (
          (m =
            l.match(/^\s*\*\*([^*]{1,60})\*\*\s*:?\s*$/) ||
            l.match(/^\s*\*\*([^*]{1,60}:)\*\*/) ||
            l.match(/^\s*\*\*([^*]{1,60})\*\*:/) ||
            l.match(/^([A-Z][^:.!?]{1,40}):\s*$/))
        ) {
          const hit = copySide(m[1], 5, home);
          if (hit) enter(5, hit);
        }
      }
      const last = segs[segs.length - 1];
      if (last && last.side === side) last.lines.push(l);
      else segs.push({ side, lines: [l] });
    });
  return segs
    .map((x) => ({
      side: x.side,
      text: x.lines
        .join("\n")
        .replace(/^(?:\s*\n|\s*-{3,}\s*(?:\n|$))+/, "")
        .replace(/(?:\n\s*-{3,}\s*|\s+)+$/, ""),
    }))
    .filter((x) => x.text);
}

function isTab(own, label) {
  own = own.toLowerCase();
  return own === label.toLowerCase() || (label === "Post copy" && own === "promotional copy");
}

const bareLabel = (text, label) => {
  const m = text.match(/^#{1,4}\s+(.+?)\s*(?:\n|$)/);
  return m && isTab(m[1], label) ? text.slice(m[0].length).trim() : text;
};

const copyOf = (segs, side, label) =>
  segs
    .filter((x) => x.side === side)
    .map((x) => bareLabel(x.text, label))
    .filter(Boolean)
    .join("\n\n");

function briefWords(b) {
  const out = [],
    put = (k, v) => {
      v = String(v || "").trim();
      if (v) out.push(`**${k}:** ${v}`);
    },
    pair = (x) =>
      [x.headline, x.sub]
        .map((v) => String(v || "").trim())
        .filter(Boolean)
        .join(". ")
        .replace(/([.!?])\. /g, "$1 ");
  if (b.slides?.length) b.slides.forEach((x, i) => put(`Slide ${i + 1}`, pair(x)));
  else if (b.scenes?.length) b.scenes.forEach((x, i) => put(`Scene ${i + 1}`, x.text));
  else if (b.frames?.length) b.frames.forEach((x) => put(x.name || "Frame", pair(x)));
  else {
    put("Label", b.eyebrow);
    put("Headline", b.headline);
    put("Supporting line", b.sub);
    if (b.quote?.text && b.quote.text.trim() !== String(b.headline || "").trim()) put("Quote", b.quote.text);
    put("Who said it", b.quote?.by);
    const pts = (b.points || []).map((x) => String(x?.text || x || "").trim()).filter(Boolean);
    if (pts.length) out.push(`**Points:**\n\n${pts.map((x) => "- " + x).join("\n")}`);
    put("Button", b.cta);
    put("Source", b.source);
  }
  return out.join("\n\n");
}

function copyTabs(job) {
  const T = COPY_TABS[job.fmt];
  if (!T || !job.copy || job.streaming) return null;
  const segs = copySegs(job.copy, T),
    promo = copyOf(segs, "promo", T.promo),
    b = job.brief || {},
    own = job.toDesign ? "" : copyOf(segs, "image", T.image);
  const image = own
    ? own +
      (b.frames || [])
        .filter((x) => x.name && !own.toLowerCase().includes(x.name.toLowerCase()))
        .map((x) => "\n\n" + briefWords({ frames: [x] }))
        .join("")
    : briefWords(b);
  return promo && image
    ? { ...T, segs, own: !!own, text: { image, promo }, open: job.copyTab === "promo" ? "promo" : "image" }
    : null;
}

function setSide(job, text, side) {
  const T = COPY_TABS[job.fmt],
    other = side === "image" ? "promo" : "image",
    segs = copySegs(job.copy, T),
    i = segs.findIndex((x) => x.side === side),
    first = segs[i].text,
    rest = copyOf(segs, other, T[other]);
  text = text.trim();
  const join = (fn) =>
      segs
        .map((x, n) => (n === i ? fn(x, n) : x.side === side ? "" : fn(x, n)))
        .filter(Boolean)
        .join("\n\n"),
    put = bareLabel(first, T[side]) !== first && text ? `## ${T[side]}\n\n${text}` : text;
  let out = join((x, n) => (n === i ? put : x.text));
  const back = copySegs(out, T);

  if (text && (copyOf(back, side, T[side]) !== text || (side === "image" && copyOf(back, other, T[other]) !== rest)))
    out = join((x, n) =>
      n === i
        ? `## ${T[side]}\n\n${text}`
        : (n === 0 || n === segs.findIndex((y, k) => k > i && y.side === other) ? `## ${T[other]}\n\n` : "") +
          bareLabel(x.text, T[other]),
    );
  return out;
}

function wordFields(b) {
  const out = [],
    t = (v) => String(v ?? "").trim(),
    add = (name, at, v, opt) => out.push({ name, at, v: t(v), opt: !!opt });
  if (b.slides?.length)
    b.slides.forEach((x, i) => {
      add(`Slide ${i + 1}`, `slides.${i}.headline`, x.headline);
      add(`Slide ${i + 1} text`, `slides.${i}.sub`, x.sub, 1);
    });
  else if (b.scenes?.length) b.scenes.forEach((x, i) => add(`Scene ${i + 1}`, `scenes.${i}.text`, x.text, 1));
  else if (b.frames?.length)
    b.frames.forEach((x, i) => {
      const n = x.name || `Frame ${i + 1}`;
      add(n, `frames.${i}.headline`, x.headline);
      add(`${n} line`, `frames.${i}.sub`, x.sub, 1);
    });
  else {
    if (t(b.eyebrow)) add("Label", "eyebrow", b.eyebrow, 1);
    add("Headline", "headline", b.headline);
    add("Supporting line", "sub", b.sub, 1);
    if (t(b.quote?.text) && t(b.quote.text) !== t(b.headline)) add("Quote", "quote.text", b.quote.text);
    if (t(b.quote?.by)) add("Who said it", "quote.by", b.quote.by, 1);
    (b.points || []).forEach((x, i) => {
      if (pointText(x).trim())
        add(
          `Point ${i + 1}`,
          x && typeof x === "object" ? `points.${i}.${x.text ? "text" : "label"}` : `points.${i}`,
          pointText(x),
          1,
        );
    });
    add("Button", "cta", b.cta, 1);
    if (t(b.source)) add("Source", "source", b.source, 1);
  }
  return out;
}

function setWord(job, at, text) {
  const b = job.brief,
    F = wordFields(b).find((x) => x.at === at);
  if (!F) return false;
  const v = at.startsWith("scenes.") ? String(text).trim() : String(text).replace(/\s+/g, " ").trim();
  if (v === F.v || (!v && !F.opt)) return false;
  const path = at.split("."),
    k = path.pop(),
    o = path.reduce((x, q) => x[q], b);
  if (at === "headline" && String(b.quote?.text || "").trim() === F.v && F.v) b.quote.text = v;
  o[k] = v;
  if (F.v) b.gone = [...(b.gone || []).filter((x) => x !== v && x !== F.v), F.v].slice(-12);
  if (v) b.typed = [...(b.typed || []).filter((x) => x !== v && x !== F.v), v].slice(-24);
  job.gaps = wordGaps(job);
  const last = job.versions[job.versions.length - 1],
    note = `Edited the ${COPY_TABS[job.fmt].image.toLowerCase()}`;
  if (last?.note === note && job.ver === job.versions.length - 1) job.versions.pop();
  snapshot(job, note);
  return true;
}

const fieldsHtml = (job, locked) =>
  `<div class="iwords">${wordFields(job.brief)
    .map(
      (x, i) =>
        `<label for="iw${i}">${esc(x.name)}</label><textarea id="iw${i}" rows="1" data-word="${esc(x.at)}" spellcheck="true"${locked ? " disabled" : ""}${
          x.opt
            ? ` placeholder="None. Click to add one"`
            : ""
        }>${esc(x.v)}</textarea>`,
    )
    .join("")}</div>`;

const growWord = (t) => {
  t.style.height = "auto";
  t.style.height = t.scrollHeight + 2 + "px";
};

function paintCopy(job) {
  const box = $("#copybox");
  if (!box || !job) return;
  const tabs = copyTabs(job);
  if (job.editCopy) {
    const part = tabs && ["promo", "image"].includes(job.editCopy) ? job.editCopy : "";
    const at = `edit|${part}|${job.editFrom?.id}`;
    if (box._key !== at || !$("#copyedit"))
      ((box._key = ""),
        paintHtml(
          box,
          `<div class="row" style="margin-bottom:10px"><h3 style="flex:1">${
            part
              ? `Edit the ${esc(tabs[part].toLowerCase())}`
              : "Edit the copy"
          }</h3><button class="btn sm" data-act="copysave">Save</button><button class="btn sm ghost" data-act="copycancel">Cancel</button></div><textarea id="copyedit" rows="20" aria-label="${part ? esc(tabs[part]) : "Copy"}">${
            esc(job.editFrom?.text ?? (part ? tabs.text[part] : job.copy))
          }</textarea>`,
          at,
        ));
    return;
  }
  const flags = (job.brief.flags || []).filter(Boolean),
    src = tabs ? tabs.text[tabs.open] : job.copy,
    fields = tabs?.open === "image" && !tabs.own;
  paintHtml(
    box,
    `<div class="row" style="margin-bottom:10px"><h3 style="flex:1">Copy</h3>${
      job.copy && !job.streaming
        ? `<button class="btn sm ghost" data-act="copy">Copy text</button>${fields ? "" : `<button class="btn sm ghost" data-act="copyedit"${tabs ? ` data-part="${tabs.open}"` : ""}>Edit</button>`}`
        : ""
    }</div>
    ${
      flags.length
        ? `<details class="crit" style="margin:0 0 12px"><summary>Check before publishing (${flags.length})</summary><ul>${flags.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></details>`
        : ""
    }
    ${
      tabs
        ? `<div class="ctabs" role="tablist" aria-label="Copy">${
          ["image", "promo"].map((k) => `<button role="tab" id="ctab-${k}" data-act="copytab" data-tab="${k}" aria-controls="copypane" aria-selected="${k === tabs.open}" tabindex="${k === tabs.open ? 0 : -1}">${esc(tabs[k])}</button>`).join("")
        }</div>`
        : ""
    }
    <div class="md"${tabs ? ` id="copypane" role="tabpanel" aria-labelledby="ctab-${tabs.open}" tabindex="0"` : ""}>${
      fields
        ? fieldsHtml(job, job.busy || !job.finished)
        : src
          ? md(src, (i, desc) => {
              const u = job.urls?.[`fig${i}|${job.groups["fig" + i]?.sizes?.[0] || "1600x900"}|0`];
              return `<div class="vis"><b>Visual:</b> ${inline(desc)}${u ? `<img src="${u}" alt="${esc(desc)}">` : ""}</div>`;
            })
          : `<p class="hint">The copy appears here as Claude writes it.</p>`
    }</div>`,
    `read|${tabs?.open || ""}`,
  );
  box.querySelectorAll("textarea[data-word]").forEach(growWord);
}

function say(who, text, job, files) {
  const m = { who, text: String(text || ""), at: Date.now(), ...(files?.length ? { files } : {}) };
  if (!job || job === st.job) st.thread.push(m);
  if (job && job.chat && job.chat[job.chat.length - 1] !== m) {
    if (!Object.isExtensible(job.chat)) job.chat = [...job.chat];
    job.chat.push(m);
  }
  drawThread();
  return m;
}

function drawThread() {
  const box = $("#thread");
  if (!box) return;
  const intro = `<div class="msg hello">What are we making today?<small>Describe it in a sentence. ${
    sample?.offline
      ? "Sample mode: prewritten copy and layouts stand in for Claude, and the checks, drawing and exports are real."
      : "Claude handles the format, sizes and visuals."
  }</small></div>`;
  paintHtml(
    box,
    intro +
      st.thread
        .map(
          (m) =>
            `<div class="msg ${m.who === "me" ? "me" : "ai"}">${esc(m.text)}${m.files?.length ? `<span class="files">${m.files.map((n) => `<span>${esc(n)}</span>`).join("")}</span>` : ""}</div>`,
        )
        .join("") +
      `<div id="working" role="status" aria-live="polite" data-own></div>`,
    "thread",
  );
  syncComposer(true);
  drawAttached();
}

function drawAttached() {
  paintHtml(
    $("#attached"),
    (webOf()
      ? `<span class="att web"><span title="${esc(webLabel())}">▶ ${esc(webChip())}</span><button type="button" data-act="unweb" aria-label="Stop using this webinar">×</button></span>`
      : "") +
      [...st.picked.keys()]
        .map(
          (n) =>
            `<span class="att fmt"><span>${esc(n)}</span><button type="button" data-act="unpick" data-n="${esc(n)}" aria-label="Remove ${esc(n)}">×</button></span>`,
        )
        .join("") +
      st.pending
        .map(
          (f, i) =>
            `<span class="att">${f.thumb ? `<img src="${f.thumb}" alt="">` : ""}<span>${esc(f.name)}</span><button type="button" data-act="unattach" data-i="${i}" aria-label="Remove ${esc(f.name)}">×</button></span>`,
        )
        .join(""),
    "attached",
  );
}

setInterval(() => {
  if (isBusy()) syncComposer();
}, 1000);

const isBusy = () => !!(st.talking || (st.job && (st.job.busy || !st.job.finished)));

function syncComposer(scroll) {
  const box = $("#thread"),
    w = $("#working");
  if (!box || !w) return;
  const busy = isBusy(),
    job = st.job;
  if (job) {
    if (busy && !job.busyAt) job.busyAt = Date.now();
    else if (!busy) job.busyAt = 0;
  }
  const cur = job && [...job.steps].reverse().find((s) => s.state === "run");
  const label = st.talking ? "Thinking" : busy ? (cur ? cur.text : "Working on it") : "";
  const since = job?.busyAt && busy && !st.talking ? Math.floor((Date.now() - job.busyAt) / 1000) : 0,
    clock = since >= 5 ? ` · ${Math.floor(since / 60)}:${String(since % 60).padStart(2, "0")}` : "";
  const html = busy
    ? `<div class="msg ai typing"><i></i><i></i><i></i><span>${esc(label)}…${clock}${st.queue.length ? ` · ${st.queue.length} more request${st.queue.length > 1 ? "s" : ""} queued` : ""}</span></div>`
    : "";
  if (w.dataset.h !== html) {
    w.dataset.h = html;
    const atEnd = box.scrollHeight - box.scrollTop - box.clientHeight < 80;
    paintHtml(w, html, "working");
    if (atEnd || scroll) box.scrollTop = box.scrollHeight;
  } else if (scroll) box.scrollTop = box.scrollHeight;
  const stop = $("#stop"),
    stopping = stopper.signal.aborted;
  if (stop) {
    stop.hidden = !busy;
    stop.disabled = stopping;
  }
  $("#go").disabled = !sample;
  $("#gohint").textContent = !sample
    ? "Starting up"
    : busy && stopping
      ? "Stopping"
      : busy
        ? "Working on it. Anything you send now is queued and runs next."
        : st.picked.size
          ? `Describe the topic for ${st.picked.size === 1 ? "it" : `all ${st.picked.size}`}, then press Enter`
          : "Enter to send · Shift+Enter for a new line";
  if (!busy && st.queue.length && !st.draining) {
    st.draining = true;
    const q = st.queue.shift();
    setTimeout(() => {
      st.draining = false;
      converse(q.text, q.files, true);
    }, 0);
  }
}

function setView(v) {
  st.view = v;
  $("#create").hidden = v !== "create";
  $("#library").hidden = v !== "library";
  $("#comps").hidden = v !== "comps";
  $("#lessons").hidden = v !== "lessons";
  if (v === "lessons") drawLessons();
  if (v === "comps") drawComps();
  else stopCompPrev();
  document.querySelectorAll("nav [data-act=view]").forEach((b) => b.setAttribute("aria-current", String(b.dataset.v === v)));
  if (v === "library") drawLib();
}

function drawLib() {
  const el = $("#library");
  if (!db) {
    el.innerHTML = `<h2>Library</h2><p class="note">The library isn't available in this browser.</p>`;
    return;
  }
  const who = (d) => d.by || "?",
    nameOf = (u) => (u === uid ? "Me" : st.names[u] || "Someone");
  const people = [...new Set(st.lib.map(who))].sort((a, b) => (b === uid) - (a === uid) || nameOf(a).localeCompare(nameOf(b)));
  const fmts = [...new Set(st.lib.map((d) => d.fmt))].sort((a, b) => (FMT[a]?.label || a).localeCompare(FMT[b]?.label || b));
  if (st.libBy !== "all" && !people.includes(st.libBy)) st.libBy = "all";
  if (st.libFmt !== "all" && !fmts.includes(st.libFmt)) st.libFmt = "all";
  const shown = st.lib.filter((d) => (st.libBy === "all" || who(d) === st.libBy) && (st.libFmt === "all" || d.fmt === st.libFmt));
  const count = (f) => st.lib.filter(f).length;
  paintHtml(
    el,
    `<h2>Library</h2><p class="hint" style="margin:6px 0 0">Everything made in this browser. Open one to keep iterating; your changes save as new versions.</p>
  ${
    st.lib.length
      ? `<div class="filters"><div class="kinds" role="group" aria-label="Filter by creator"><span class="hint">Made by</span><button class="chip sm" data-act="libby" data-v="all" aria-pressed="${st.libBy === "all"}">Everyone <span>${st.lib.length}</span></button>${
        people.map((u) => `<button class="chip sm" data-act="libby" data-v="${esc(u)}" aria-pressed="${st.libBy === u}">${esc(nameOf(u))} <span>${count((d) => who(d) === u)}</span></button>`).join("")
      }</div>
  <div class="kinds" role="group" aria-label="Filter by type"><span class="hint">Type</span><button class="chip sm" data-act="libfmt" data-v="all" aria-pressed="${st.libFmt === "all"}">All types</button>${
    fmts.map((f) => `<button class="chip sm" data-act="libfmt" data-v="${esc(f)}" aria-pressed="${st.libFmt === f}">${esc(FMT[f]?.label || f)} <span>${count((d) => d.fmt === f)}</span></button>`).join("")
  }</div></div>`
      : ""
  }
  <div class="cards">${
    shown.length
      ? shown
          .map((d) => [d, leadPic(d.fmt, d.groups) || d.thumb])
          .map(
            ([
              d,
              pic,
            ]) => `<div class="card">${
              pic
                ? `<button type="button" class="thumb" data-act="open" data-id="${esc(d.id)}" aria-label="Open ${esc(d.title || "this piece")}"><img src="${esc(assets?.url(pic) || "")}" alt="" loading="lazy"></button>`
                : ""
            }<span class="hint">${esc(FMT[d.fmt]?.label || d.fmt)}</span><h3>${esc(d.title || "Untitled")}</h3>
    <span class="hint">${d.toDesign ? "Copy waiting for approval" : esc(d.concept || "")}</span><span class="hint">${esc(st.names[d.by] || "Someone")} · ${
      new Date(d.updatedAt || d.at).toLocaleDateString(undefined, { month: "short", day: "numeric" })
    }</span>
    <div class="row"><button class="btn sm" data-act="open" data-id="${esc(d.id)}">Open</button>${
      d.by && d.by === uid
        ? (st.confirm === d.id ? `<button class="btn sm" data-act="delyes" data-id="${esc(d.id)}">Delete for good</button><button class="btn sm ghost" data-act="delno">Keep</button>` : `<button class="btn sm ghost" data-act="del" data-id="${esc(d.id)}">Delete</button>`)
        : ""
    }</div></div>`,
          )
          .join("")
      : st.lib.length
        ? `<p class="hint">Nothing matches these filters.</p>`
        : `<p class="hint">Nothing yet. Make the first piece.</p>`
  }</div>
`,
    "library",
  );
}
