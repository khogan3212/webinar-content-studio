/* Every click, form and key on the page, in one place. */

const itOfKey = (job, k) => {
  const [g, z, i] = k.split("|");
  return { g, z, i: Number(i), label: itemsOf(job, g).find((x) => key(x) === k)?.label || z };
};

// The copy may have changed (from the chat, say) while the edit box was open, so what was typed is merged with it. Null when
// both changed the same line: the box stays open, and saving again keeps what was typed.
function mergeTyped(job, typed, side) {
  const from = job.editFrom,
    now = side ? copyTabs(job).text[side] : job.copy;
  if (!from || now === from.base) return typed;
  const both = mergeEdits(from.base, typed, now);
  if (both != null) return both;
  from.base = now;
  toast("The copy changed on the same line while you were editing, so nothing is saved yet. Save again to keep your version, or Cancel to keep the other.");
  return null;
}

// What each button does, by its data-act. Handlers get the click's button, the open piece and, for buttons that act on one
// picture, that picture.
const CLICKS = {
  stop() {
    stopWork();
  },
  view({ job, el }) {
    if (el.dataset.v === "create" && st.job) {
      stopAll();
      st.job = null;
      st.thread = [];
      drawThread();
      paint();
    }
    return setView(el.dataset.v);
  },
  styles() {
    st.stylesOpen = !st.stylesOpen;
    paint();
  },
  async retry({ job }) {
    if (!job || isBusy()) return;
    const req = job.req,
      b = canResume(req) ? buildAdd({ req }) : null;
    st.jobs = st.jobs.filter((y) => y !== job);
    try {
      await create(req);
    } finally {
      buildDone(b);
    }
  },
  tracked({ job, el }) {
    const j = st.jobs.find((y) => y.id === el.dataset.id);
    if (j) {
      stopAll();
      st.job = j;
      st.thread = [...(j.chat || [])];
      setView("create");
      drawThread();
      paint();
    }
  },
  starter({ el }) {
    const t = $("#say");
    t.value = el.dataset.v;
    t.focus();
    t.setSelectionRange(t.value.length, t.value.length);
  },
  pick({ el }) {
    const n = el.dataset.n;
    if (st.picked.has(n)) st.picked.delete(n);
    else st.picked.set(n, el.dataset.v);
    paint();
    drawAttached();
    syncComposer();
  },
  unpick({ el }) {
    st.picked.delete(el.dataset.n);
    paint();
    drawAttached();
    syncComposer();
  },
  pickclear() {
    st.picked.clear();
    paint();
    drawAttached();
    syncComposer();
  },
  pickgo() {
    $("#say").focus();
  },
  wpopen() {
    st.wp = st.wp ? null : st.web ? { step: "web", id: st.web.id } : { step: "list" };
    drawWpick();
  },
  wpclose() {
    st.wp = null;
    drawWpick();
  },
  wpback() {
    st.wp = { step: "list" };
    drawWpick();
  },
  wpweb({ el }) {
    st.wp = { step: "web", id: el.dataset.id };
    drawWpick();
  },
  wpall() {
    setWeb({ id: st.wp.id, theme: null, moment: null });
  },
  wpsample() {
    setWeb({ id: st.wp.id, theme: null, moment: 0 });
    return attachSampleVideo();
  },
  wptheme({ el }) {
    setWeb({ id: st.wp.id, theme: el.dataset.t, moment: null });
  },
  wpmoment({ el }) {
    setWeb({ id: st.wp.id, theme: null, moment: Number(el.dataset.i) });
  },
  styledel({ el }) {
    st.styleDel = el.dataset.id;
    paint();
  },
  styledelno() {
    st.styleDel = null;
    paint();
  },
  async styledelyes({ el }) {
    try {
      await db.doc(`styles/${el.dataset.id}`).delete();
    } catch {
      toast("Couldn't remove the style.");
    }
    st.styleDel = null;
    paint();
  },
  ledit({ el }) {
    st.lessonEdit = el.dataset.id;
    st.lessonDel = null;
    drawLessons();
    $("#lessonedit")?.focus();
  },
  lcancel() {
    st.lessonEdit = null;
    drawLessons();
  },
  async lok({ el, act }) {
    const l = st.lessons.find((x) => x.id === el.dataset.id);
    if (!l || !db) return;
    el.disabled = true;
    try {
      await db
        .collection("lessonReviews")
        .add({ lesson: l.id, verdict: act === "lok" ? "added" : "denied", by: uid || null, at: Date.now() });
    } catch {
      toast("Couldn't save that. Try again.");
      el.disabled = false;
    }
  },
  async lsave({ el }) {
    const t = ($("#lessonedit")?.value || "").trim();
    if (t && db) {
      try {
        await db.doc(`lessons/${el.dataset.id}`).update({ text: t.slice(0, 280), updatedAt: Date.now() });
      } catch {
        toast("Couldn't save the lesson.");
      }
    }
    st.lessonEdit = null;
    drawLessons();
  },
  ldel({ el }) {
    st.lessonDel = el.dataset.id;
    drawLessons();
  },
  ldelno() {
    st.lessonDel = null;
    drawLessons();
  },
  async ldelyes({ el }) {
    try {
      await db.doc(`lessons/${el.dataset.id}`).delete();
    } catch {
      toast("Couldn't delete the lesson.");
    }
    st.lessonDel = null;
    drawLessons();
  },
  async ladd() {
    const t = ($("#lessonnew")?.value || "").trim();
    if (t.length < 6 || !db) return;
    try {
      await db
        .collection("lessons")
        .add({ text: t.slice(0, 280), scope: $("#lessonscope").value, by: uid || null, at: Date.now(), from: "", active: true });
    } catch {
      toast("Couldn't add the lesson.");
      return;
    }
    $("#lessonnew").value = "";
    $("#lessonnew").blur();
    drawLessons();
  },
  tpl({ job, el }) {
    if (job) {
      const u = ($("#tplurl")?.value || "").trim();
      if (isUrl(u)) job.req.url = u;
      job.tpl = { template: el.dataset.t, ground: el.dataset.g };
      paint();
    }
  },
  cliplook({ job, el, k }) {
    if (job && !job.busy) {
      const u = ($("#tplurl")?.value || "").trim();
      if (isUrl(u)) job.req.url = u;
      job.look = LOOK_KEYS[el.dataset.k] ?? 0;
      job.lookAuto = false;
      job.lookPick = null;
      paint();
      if (job.finished) clipThumb(job).then(() => persist(job));
    }
  },
  cliplayout({ job, el, act }) {
    if (job && !job.busy) {
      const u = ($("#tplurl")?.value || "").trim();
      if (isUrl(u)) job.req.url = u;
      if (act === "clipcam") job.cam = Number(el.dataset.i);
      else job.layout = el.dataset.v;
      if (job.coverAuto) job.coverP = null;
      job.tplFrame = null;
      paint();
    }
  },
  coverp({ job, el }) {
    if (job) {
      const u = ($("#tplurl")?.value || "").trim();
      if (isUrl(u)) job.req.url = u;
      job.coverP = Number(el.dataset.p);
      job.coverAuto = false;
      job.tplFrame = null;
      paint();
    }
  },
  tplrec({ job, el }) {
    if (!job) return;
    const u = ($("#tplurl")?.value || "").trim();
    if (!isUrl(u)) {
      $("#tplurl")?.focus();
      return toast("Add the recording's link first (https://...). The clip's button and post copy send people there.");
    }
    job.req.url = u;
    fillLink(job, u);
    if (/regist|sign-?up/i.test(u))
      toast("Heads up: that link looks like a registration page. Clips should send people to the recording.");
    recordTpl(job, el);
  },
  slidego({ job, el }) {
    if (job) {
      const its = slideItems(job);
      slideTo(job, slideIx(job, its) + Number(el.dataset.d));
    }
  },
  slidepick({ job, el }) {
    if (job) slideTo(job, Number(el.dataset.i));
  },
  async design({ job }) {
    if (isBusy()) return toast("One moment: your last message is still being handled.");
    if (job) {
      if (job.editCopy) return toast("Save or cancel your edit first.");
      await designApproved(job);
    }
  },
  async adfix({ job }) {
    if (job && !isBusy()) await updateAd(job);
  },
  async deckpptx({ job }) {
    if (job && !job.busy) await deckDownload(job);
  },
  async deckyes({ job, act }) {
    if (job && !job.busy) await deckAnswer(job, act === "deckyes");
  },
  async docbuild({ job }) {
    if (!job || job.busy) return;
    job.busy = true;
    paint();
    const ok = await buildDoc(job);
    job.busy = false;
    paint();
    if (ok) await persist(job);
  },
  async docpdf({ job, act }) {
    if (!job?.doc) return;
    const w = act === "docpdf" ? "pdf" : "png",
      b = await docFile(job, w);
    if (b) await save(`${job.doc.fname}.${w}`, b);
    else toast("Build it again to download it.");
  },
  unweb() {
    st.web = null;
    drawAttached();
    syncComposer();
  },
  kind({ el }) {
    st.kind = el.dataset.v;
    drawComps();
  },
  libby({ el }) {
    st.libBy = el.dataset.v;
    drawLib();
  },
  libfmt({ el }) {
    st.libFmt = el.dataset.v;
    drawLib();
  },
  comp({ el }) {
    st.comp = el.dataset.n;
    st.compErr = "";
    drawComps();
    window.scrollTo?.(0, 0);
    $("#comps")?.scrollIntoView?.({ block: "start" });
  },
  cliptpl({ el, k }) {
    st.clipTpl = el.dataset.k;
    drawComps();
    window.scrollTo?.(0, 0);
    $("#comps")?.scrollIntoView?.({ block: "start" });
  },
  cliptplback() {
    st.clipTpl = null;
    drawComps();
  },
  compback() {
    st.comp = null;
    st.compErr = "";
    drawComps();
  },
  compbg({ el }) {
    st.compBg = el.dataset.v;
    drawComps();
  },
  compreplay() {
    const c = allComps().find((x) => x.name === st.comp);
    if (c) previewComp(c);
  },
  compask() {
    const t = $("#compask").value.trim();
    if (!t) return $("#compask").focus();
    changeComp("ask", t);
  },
  compsave() {
    changeComp("code", $("#compcode").value);
  },
  compuse({ el }) {
    changeComp("use", Number(el.dataset.i));
  },
  async compcopy() {
    try {
      await navigator.clipboard.writeText($("#compcode").value);
      toast("Copied.");
    } catch {
      toast("Copy didn't work here; select the code instead.");
    }
  },
  compnew() {
    setView("create");
    const t = $("#say");
    t.value = "Build a component for ";
    t.focus();
    t.setSelectionRange(t.value.length, t.value.length);
  },
  unattach({ el }) {
    const f = st.pending.splice(Number(el.dataset.i), 1)[0];
    if (f?.thumb) URL.revokeObjectURL(f.thumb);
    drawThread();
  },
  job({ job, el }) {
    const j = st.jobs.find((x) => x.id === el.dataset.id);
    if (j) {
      stopAll();
      st.job = j;
      paint();
      drawThread();
    }
  },
  zclose() {
    $("#zoom").close();
  },
  open({ el }) {
    openSaved(el.dataset.id);
  },
  del({ el }) {
    st.confirm = el.dataset.id;
    return drawLib();
  },
  delno() {
    st.confirm = null;
    return drawLib();
  },
  async delyes({ el }) {
    const id = el.dataset.id;
    try {
      await dbTry(() => db.doc(`creations/${id}`).delete());
      db.collection(`creations/${id}/code`)
        .get()
        .then((q) =>
          q.docs.forEach((x) =>
            db
              .doc(`creations/${id}/code/${x.id}`)
              .delete()
              .catch(() => {}),
          ),
        )
        .catch(() => {});
    } catch (e) {
      toast("Couldn't delete it: " + saveErr(e));
    }
    st.confirm = null;
    return drawLib();
  },
  new({ job }) {
    stopAll();
    st.job = null;
    paint();
    drawThread();
    $("#say").focus();
  },
  zoom({ job, k, it }) {
    const d = $("#zoom");
    $("#zoomt").textContent = it.label;
    $("#zoomi").replaceChildren(Object.assign(document.createElement("img"), { src: job.urls[k], alt: it.label }));
    d.showModal();
  },
  async png({ job, k, base }) {
    const b = await blobOf(job, k);
    if (b) save(`${base}.png`, b);
  },
  async png2({ job, it, base }) {
    try {
      save(`${base}@2x.png`, await exportPng2x(job, it));
    } catch (er) {
      toast(String(er.message || er));
    }
  },
  async svg({ job, it, base }) {
    const b = await exportSvg(job, it);
    if (b) save(`${base}.svg`, b);
  },
  async h5({ job, it, base }) {
    try {
      save(`${base}-html5.zip`, await html5Zip(job, it.g, it.z));
    } catch (er) {
      toast("Couldn't build the HTML5 zip: " + String(er.message || er));
    }
  },
  async play({ job, el, act, k, it, G, base }) {
    if (!G?.prog) return;
    const host = document.getElementById("pf-" + k);
    if (!host) return;
    const img = host.querySelector("img"),
      cv = document.createElement("canvas");
    cv.style.width = (img?.width || host.clientWidth) + "px";
    cv.style.height = (img?.height || host.clientHeight) + "px";
    host.replaceChildren(cv);
    host.dataset.own = "";
    el.disabled = true;
    const old = el.textContent;
    el.textContent = act === "mp4" ? "Recording…" : "Playing…";
    try {
      const blob = await play(job, it, cv, act === "mp4");
      if (blob && act === "mp4") {
        job.recSig = vidSig(job);
        persist(job).catch((e) => toast(`The video is made, but the piece didn't save: ${sampleErr(e)}`));
      }
      if (blob) save(`${base}.${blob.type.includes("mp4") ? "mp4" : "webm"}`, blob);
    } catch (er) {
      toast("Couldn't play it: " + String(er.message || er).slice(0, 120));
    }
    delete host.dataset.own;
    el.disabled = false;
    el.textContent = old;
    if (!job.busy) paint();
  },
  all({ job }) {
    downloadAll(job);
  },
  docx({ job }) {
    docExport(job);
  },
  mdx({ job }) {
    save(`${slug(job.title)}.md`, new Blob([job.copy], { type: "text/markdown" }));
  },
  async copy({ job, el }) {
    const tb = el.closest("#copybox") && copyTabs(job);
    try {
      await navigator.clipboard.writeText(tb ? tb.text[tb.open] : job.copy);
      toast(tb ? `Copied the ${tb[tb.open].toLowerCase()}.` : "Copied.");
    } catch {
      toast("Copy didn't work here; select the text instead.");
    }
  },
  async gdoc({ job }) {
    toast(
      (await copyRich(job))
        ? "Copied. Paste it into a document and the headings come with it."
        : "Copy didn't work here. Use Download the text (HTML) in the \u22ef menu instead.",
    );
  },
  copytab({ job, el }) {
    job.copyTab = el.dataset.tab;
    paintCopy(job);
    $("#ctab-" + job.copyTab)?.focus();
  },
  copyedit({ job, el }) {
    const tabs = copyTabs(job),
      part = tabs && ["promo", "image"].includes(el.dataset.part) ? el.dataset.part : "",
      text = part ? tabs.text[part] : job.copy;
    job.editCopy = part || "all";
    job.editFrom = { id: Date.now(), text, base: text };
    paintCopy(job);
    $("#copyedit")?.focus();
  },
  copycancel({ job }) {
    job.editCopy = false;
    paintCopy(job);
  },
  async copysave({ job }) {
    const side = copyTabs(job) && ["promo", "image"].includes(job.editCopy) ? job.editCopy : "",
      promoOnly = side === "promo",
      same = job.wordsSig === docSig(job),
      was = job.copy,
      typed = mergeTyped(job, $("#copyedit").value, side);
    if (typed == null) return;
    if (side !== "image" || (typed.trim() && typed.trim() !== copyTabs(job).text.image))
      job.copy = recount(side ? setSide(job, typed, side) : typed);
    job.editCopy = false;
    const drawn = Object.keys(job.groups).some((g) => !g.startsWith("fig"));
    if (promoOnly) {
      if (same) job.wordsSig = docSig(job);
    } else if (!job.busy && (job.toDesign || (job.wordsSig && was !== job.copy && drawn))) {
      job.busy = true;
      job.busyAt = Date.now();
      paintCopy(job);
      paint();
      try {
        await syncWords(job, !job.toDesign);
        if (!job.toDesign && wholeOf(job)) await clipThumb(job);
      } catch (e) {
        const why = e?.code === "words" ? ` ${e.message}` : "";
        if (job.toDesign) toast(`Saved. I'll match the ad to your edits when you approve it.${why}`);
        else say("ai", `Your copy is saved, but the ${pieceNoun(job)} itself doesn't have your edits yet.${why || ` ${sampleErr(e)}`}`, job);
      }
      job.busy = false;
      if (!job.toDesign) job.gaps = wordGaps(job);
    }
    snapshot(job, "Edited the copy");
    paintCopy(job);
    paint();
    persist(job);
  },
  ver({ job, el }) {
    restore(job, Number(el.dataset.i));
  },
  style({ job, el }) {
    switchStyle(job, el.dataset.style);
  },
  mkhouse({ job }) {
    makeHouse(job);
  },
  figs({ job }) {
    designFigures(job);
  },
};
CLICKS.lno = CLICKS.lok;
CLICKS.clipcam = CLICKS.cliplayout;
CLICKS.deckno = CLICKS.deckyes;
CLICKS.docpng = CLICKS.docpdf;
CLICKS.mp4 = CLICKS.play;

// These act on the open piece, so without one there is nothing to do.
const NEEDS_JOB = new Set(["new", "zoom", "png", "png2", "svg", "h5", "play", "mp4", "all", "docx", "mdx", "copy", "gdoc", "copytab", "copyedit", "copycancel", "copysave", "ver", "style", "mkhouse", "figs"]);

document.addEventListener("click", (e) => {
  const el = e.target.closest("[data-act]");
  if (!el || el.tagName === "FORM") return;
  if (el.dataset.act !== "stop") stopReset();
  const act = el.dataset.act,
    job = st.job;
  if (!Object.hasOwn(CLICKS, act) || (!job && NEEDS_JOB.has(act))) return;
  const k = el.dataset.k,
    it = k && NEEDS_JOB.has(act) ? itOfKey(job, k) : null,
    G = it ? job.groups[it.g] : null,
    base = it ? fileBase(job, it) : slug(job?.title);
  return CLICKS[act]({ el, act, job, k, it, G, base });
});

document.addEventListener("submit", (e) => {
  e.preventDefault();
  if (e.target.id === "composer") {
    const t = $("#say"),
      v = t.value;
    if ($("#go").disabled || (!v.trim() && !st.pending.length && !st.picked.size && !webOf())) return;
    t.value = "";
    converse(v).catch((err) => {
      st.talking = false;
      if (st.job) st.job.busy = false;
      if (!t.value) t.value = v;
      drawThread();
      paint();
      say(
        "ai",
        `Something went wrong on my side (${err?.message || err}). Your message is back in the box; press Enter to try again.`,
      );
    });
  }
});

$("#say").addEventListener("keydown", (e) => {
  if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
    e.preventDefault();
    $("#composer").requestSubmit();
  }
});

let pressed = false;

const afterPress = (fn) => (pressed ? addEventListener("pointerup", () => setTimeout(fn, 0), { once: true }) : setTimeout(fn, 0));

addEventListener(
  "pointerdown",
  () => {
    pressed = true;
  },
  true,
);

for (const k of ["pointerup", "pointercancel", "dragend"])
  addEventListener(
    k,
    () => {
      pressed = false;
    },
    true,
  );

document.addEventListener("focusout", () =>
  afterPress(() => {
    if (paint.pending) paint();
  }),
);

document.addEventListener("input", (e) => {
  if (e.target.dataset?.word) growWord(e.target);
});

document.addEventListener("keydown", (e) => {
  const t = e.target;
  if (!t.dataset?.word || e.isComposing) return;
  if (e.key === "Enter" && !e.shiftKey) {
    e.preventDefault();
    t.blur();
  } else if (e.key === "Escape") {
    t.value = t.defaultValue;
    t.blur();
  }
});

document.addEventListener("change", (e) => {
  const t = e.target,
    job = st.job;
  if (!t.dataset?.word || !job) return;
  const saved = setWord(job, t.dataset.word, t.value),
    F = wordFields(job.brief).find((x) => x.at === t.dataset.word);
  t.value = t.defaultValue = F ? F.v : "";
  growWord(t);
  if (saved)
    afterPress(() => {
      paint();
      persist(job);
    });
});

$("#files").addEventListener("change", (e) => {
  attach([...e.target.files]);
  e.target.value = "";
});

$("#say").addEventListener("paste", (e) => {
  const fs = [...(e.clipboardData?.files || [])];
  if (fs.length) {
    e.preventDefault();
    attach(fs);
  }
});

const chatp = $("#chatp");

chatp.addEventListener("dragover", (e) => {
  if ([...e.dataTransfer.types].includes("Files")) {
    e.preventDefault();
    chatp.classList.add("drop");
  }
});

chatp.addEventListener("dragleave", (e) => {
  if (!chatp.contains(e.relatedTarget)) chatp.classList.remove("drop");
});

chatp.addEventListener("drop", (e) => {
  e.preventDefault();
  chatp.classList.remove("drop");
  attach([...e.dataTransfer.files]);
});

document.addEventListener("click", (e) =>
  document.querySelectorAll("details.dmenu[open]").forEach((d) => {
    if (!d.contains(e.target) || e.target.closest(".menu [data-act], .menu a")) d.open = false;
  }),
);

document.addEventListener("keydown", (e) => {
  const t = e.target.closest?.('.ctabs [role="tab"]');
  if (t && ["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) {
    e.preventDefault();
    (e.key === "Home"
      ? t.parentElement.firstElementChild
      : e.key === "End"
        ? t.parentElement.lastElementChild
        : t.nextElementSibling || t.previousElementSibling
    ).click();
  }
});

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape")
    document.querySelectorAll("details.dmenu[open]").forEach((d) => {
      d.open = false;
      d.firstElementChild.focus();
    });
});

document.addEventListener("change", (e) => {
  if (e.target.matches?.("[data-slide]") && st.job) return slideTo(st.job, Number(e.target.value));
  if (e.target.matches?.("[data-verpick]") && st.job) {
    const i = Number(e.target.value);
    e.target.blur();
    restore(st.job, i);
  }
});

$("#logo").innerHTML = logoSvg("white")
  .replace(/ width="\d+" height="\d+"/, "")
  .replace("<svg", `<svg class="logo" role="img" aria-label="${BRAND.name}"`);

drawThread();

paint();

(async () => {
  const use = (n) => Promise.resolve(Runtime.use(n)).catch(() => null);
  use("downloads").then((v) => {
    dl = v;
  });
  use("assets").then((v) => {
    assets = v;
  });
  use("user").then(async (v) => {
    user = v;
    if (v) {
      try {
        uid = await v.id();
      } catch (e) {
        console.warn("No user id, so unfinished pieces won't resume after a reload:", e);
      }
    }
  });
  use("db").then((v) => {
    db = v;
    if (!v) return;
    v.collection("creations")
      .orderBy("updatedAt", "desc")
      .limit(60)
      .onSnapshot(
        (q) => {
          st.lib = q.docs.map((d) => ({ id: d.id, ...thaw(d.data()) }));
          if (user) {
            const ids = [...new Set(st.lib.map((x) => x.by).filter(Boolean))];
            if (ids.length)
              user
                .profiles(ids)
                .then((ps) => {
                  ids.forEach((i) => {
                    st.names[i] = ps[i]?.name || "";
                  });
                  if (st.view === "library") drawLib();
                })
                .catch(() => {});
          }
          if (st.view === "library") drawLib();
          st.libRead = true;
          resumeBuilds();
        },
        () => {},
      );
    v.collection("components")
      .orderBy("at", "desc")
      .limit(300)
      .onSnapshot(
        (q) => {
          st.comps = q.docs.map((d) => ({ id: d.id, ...thaw(d.data()) }));
          if (st.view === "library") drawLib();
          if (st.view === "comps" && !st.compBusy && !$("#comps")?.contains(document.activeElement)) drawComps();
        },
        () => {},
      );
    v.collection("styles")
      .orderBy("at", "desc")
      .limit(60)
      .onSnapshot(
        (q) => {
          st.styles = q.docs.map((d) => ({ id: d.id, ...thaw(d.data()) }));
          paint();
        },
        () => {},
      );
    v.collection("lessonReviews")
      .orderBy("at", "desc")
      .limit(400)
      .onSnapshot(
        (q) => {
          st.lessonRevs = q.docs.map((d) => ({ id: d.id, ...thaw(d.data()) }));
          if (st.view === "lessons" && !st.lessonEdit) drawLessons();
        },
        () => {},
      );
    v.collection("lessons")
      .orderBy("at", "desc")
      .limit(300)
      .onSnapshot(
        (q) => {
          st.lessons = q.docs.map((d) => ({ id: d.id, ...thaw(d.data()) }));
          if (user) {
            const ids = [...new Set(st.lessons.map((x) => x.by).filter((b) => b && !(b in st.names)))];
            if (ids.length)
              user
                .profiles(ids)
                .then((ps) => {
                  ids.forEach((i) => {
                    st.names[i] = ps[i]?.name || "";
                  });
                  if (st.view === "lessons") drawLessons();
                })
                .catch(() => {});
          }
          if (
            st.view === "lessons" &&
            !st.lessonEdit &&
            !(
              document.activeElement?.tagName === "TEXTAREA" &&
              $("#lessons")?.contains(document.activeElement) &&
              document.activeElement.value
            )
          )
            drawLessons();
        },
        () => {},
      );
    v.collection("webinars").onSnapshot(
      (q) => {
        st.webs = q.docs.map((d) => ({ id: d.id, ...thaw(d.data()) })).sort((a, b) => (b.syncedAt || 0) - (a.syncedAt || 0));
        drawWpick();
        drawAttached();
      },
      () => {},
    );
    if (st.view === "library") drawLib();
  });
  $("#gohint").textContent = "Getting ready…";
  $("#go").disabled = true;
  sample = await use("sample");
  try {
    const lim = sample?.limits ? await sample.limits() : null;
    canImages = !!lim?.images;
  } catch (e) {
    console.warn("Couldn't read the model's limits, so pictures won't be sent for checking:", e);
  }
  drawThread();
  paint();
  for (let i = 0; i < 20 && !resumeBuilds.ran; i++) {
    if (st.libRead || i > 8) resumeBuilds();
    else await sleep(500);
  }
})();
