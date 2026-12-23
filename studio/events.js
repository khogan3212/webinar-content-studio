/* Every click, form and key on the page, in one place. */

const itOfKey = (job, k) => {
  const [g, z, i] = k.split("|");
  return { g, z, i: Number(i), label: itemsOf(job, g).find((x) => key(x) === k)?.label || z };
};

document.addEventListener("click", async (e) => {
  const el = e.target.closest("[data-act]");
  if (!el || el.tagName === "FORM") return;
  const act = el.dataset.act,
    job = st.job;
  if (act === "view") {
    if (el.dataset.v === "create" && st.job) {
      stopAll();
      st.job = null;
      st.thread = [];
      drawThread();
      paint();
    }
    return setView(el.dataset.v);
  }
  if (act === "styles") {
    st.stylesOpen = !st.stylesOpen;
    paint();
    return;
  }
  if (act === "retry") {
    if (!job || isBusy()) return;
    const req = job.req,
      b = canResume(req) ? buildAdd({ req }) : null;
    st.jobs = st.jobs.filter((y) => y !== job);
    try {
      await create(req);
    } finally {
      buildDone(b);
    }
    return;
  }
  if (act === "tracked") {
    const j = st.jobs.find((y) => y.id === el.dataset.id);
    if (j) {
      stopAll();
      st.job = j;
      st.thread = [...(j.chat || [])];
      setView("create");
      drawThread();
      paint();
    }
    return;
  }
  if (act === "starter") {
    const t = $("#say");
    t.value = el.dataset.v;
    t.focus();
    t.setSelectionRange(t.value.length, t.value.length);
    return;
  }
  if (act === "pick") {
    const n = el.dataset.n;
    if (st.picked.has(n)) st.picked.delete(n);
    else st.picked.set(n, el.dataset.v);
    paint();
    drawAttached();
    syncComposer();
    return;
  }
  if (act === "unpick") {
    st.picked.delete(el.dataset.n);
    paint();
    drawAttached();
    syncComposer();
    return;
  }
  if (act === "pickclear") {
    st.picked.clear();
    paint();
    drawAttached();
    syncComposer();
    return;
  }
  if (act === "pickgo") {
    $("#say").focus();
    return;
  }
  if (act === "wpopen") {
    st.wp = st.wp ? null : st.web ? { step: "web", id: st.web.id } : { step: "list" };
    drawWpick();
    return;
  }
  if (act === "wpclose") {
    st.wp = null;
    drawWpick();
    return;
  }
  if (act === "wpback") {
    st.wp = { step: "list" };
    drawWpick();
    return;
  }
  if (act === "wpweb") {
    st.wp = { step: "web", id: el.dataset.id };
    drawWpick();
    return;
  }
  if (act === "wpall") return setWeb({ id: st.wp.id, theme: null, moment: null });
  if (act === "wpsample") {
    setWeb({ id: st.wp.id, theme: null, moment: 0 });
    return attachSampleVideo();
  }
  if (act === "wptheme") return setWeb({ id: st.wp.id, theme: el.dataset.t, moment: null });
  if (act === "wpmoment") return setWeb({ id: st.wp.id, theme: null, moment: Number(el.dataset.i) });
  if (act === "styledel") {
    st.styleDel = el.dataset.id;
    paint();
    return;
  }
  if (act === "styledelno") {
    st.styleDel = null;
    paint();
    return;
  }
  if (act === "styledelyes") {
    try {
      await db.doc(`styles/${el.dataset.id}`).delete();
    } catch {
      toast("Couldn't remove the style.");
    }
    st.styleDel = null;
    paint();
    return;
  }
  if (act === "ledit") {
    st.lessonEdit = el.dataset.id;
    st.lessonDel = null;
    drawLessons();
    $("#lessonedit")?.focus();
    return;
  }
  if (act === "lcancel") {
    st.lessonEdit = null;
    drawLessons();
    return;
  }
  if (act === "lok" || act === "lno") {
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
    return;
  }
  if (act === "lsave") {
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
    return;
  }
  if (act === "ldel") {
    st.lessonDel = el.dataset.id;
    drawLessons();
    return;
  }
  if (act === "ldelno") {
    st.lessonDel = null;
    drawLessons();
    return;
  }
  if (act === "ldelyes") {
    try {
      await db.doc(`lessons/${el.dataset.id}`).delete();
    } catch {
      toast("Couldn't delete the lesson.");
    }
    st.lessonDel = null;
    drawLessons();
    return;
  }
  if (act === "ladd") {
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
    return;
  }
  if (act === "tpl") {
    if (job) {
      const u = ($("#tplurl")?.value || "").trim();
      if (isUrl(u)) job.req.url = u;
      job.tpl = { template: el.dataset.t, ground: el.dataset.g };
      paint();
    }
    return;
  }
  if (act === "cliplook") {
    if (job && !job.busy) {
      const u = ($("#tplurl")?.value || "").trim();
      if (isUrl(u)) job.req.url = u;
      job.look = LOOK_KEYS[el.dataset.k] ?? 0;
      job.lookAuto = false;
      job.lookPick = null;
      paint();
      if (job.finished) clipThumb(job).then(() => persist(job));
    }
    return;
  }
  if (act === "cliplayout" || act === "clipcam") {
    if (job && !job.busy) {
      const u = ($("#tplurl")?.value || "").trim();
      if (isUrl(u)) job.req.url = u;
      if (act === "clipcam") job.cam = Number(el.dataset.i);
      else job.layout = el.dataset.v;
      if (job.coverAuto) job.coverP = null;
      job.tplFrame = null;
      paint();
    }
    return;
  }
  if (act === "coverp") {
    if (job) {
      const u = ($("#tplurl")?.value || "").trim();
      if (isUrl(u)) job.req.url = u;
      job.coverP = Number(el.dataset.p);
      job.coverAuto = false;
      job.tplFrame = null;
      paint();
    }
    return;
  }
  if (act === "tplrec") {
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
    return;
  }
  if (act === "slidego") {
    if (job) {
      const its = slideItems(job);
      slideTo(job, slideIx(job, its) + Number(el.dataset.d));
    }
    return;
  }
  if (act === "slidepick") {
    if (job) slideTo(job, Number(el.dataset.i));
    return;
  }
  if (act === "design") {
    if (isBusy()) return toast("One moment: your last message is still being handled.");
    if (job) {
      if (job.editCopy) return toast("Save or cancel your edit first.");
      await designApproved(job);
    }
    return;
  }
  if (act === "adfix") {
    if (job && !isBusy()) await updateAd(job);
    return;
  }
  if (act === "deckpptx") {
    if (job && !job.busy) await deckDownload(job);
    return;
  }
  if (act === "deckyes" || act === "deckno") {
    if (job && !job.busy) await deckAnswer(job, act === "deckyes");
    return;
  }
  if (act === "docbuild") {
    if (!job || job.busy) return;
    job.busy = true;
    paint();
    const ok = await buildDoc(job);
    job.busy = false;
    paint();
    if (ok) await persist(job);
    return;
  }
  if (act === "docpdf" || act === "docpng") {
    if (!job?.doc) return;
    const w = act === "docpdf" ? "pdf" : "png",
      b = await docFile(job, w);
    if (b) await save(`${job.doc.fname}.${w}`, b);
    else toast("Build it again to download it.");
    return;
  }
  if (act === "unweb") {
    st.web = null;
    drawAttached();
    syncComposer();
    return;
  }
  if (act === "kind") {
    st.kind = el.dataset.v;
    drawComps();
    return;
  }
  if (act === "libby") {
    st.libBy = el.dataset.v;
    drawLib();
    return;
  }
  if (act === "libfmt") {
    st.libFmt = el.dataset.v;
    drawLib();
    return;
  }
  if (act === "comp") {
    st.comp = el.dataset.n;
    st.compErr = "";
    drawComps();
    window.scrollTo?.(0, 0);
    $("#comps")?.scrollIntoView?.({ block: "start" });
    return;
  }
  if (act === "cliptpl") {
    st.clipTpl = el.dataset.k;
    drawComps();
    window.scrollTo?.(0, 0);
    $("#comps")?.scrollIntoView?.({ block: "start" });
    return;
  }
  if (act === "cliptplback") {
    st.clipTpl = null;
    drawComps();
    return;
  }
  if (act === "compback") {
    st.comp = null;
    st.compErr = "";
    drawComps();
    return;
  }
  if (act === "compbg") {
    st.compBg = el.dataset.v;
    drawComps();
    return;
  }
  if (act === "compreplay") {
    const c = allComps().find((x) => x.name === st.comp);
    if (c) previewComp(c);
    return;
  }
  if (act === "compask") {
    const t = $("#compask").value.trim();
    if (!t) return $("#compask").focus();
    changeComp("ask", t);
    return;
  }
  if (act === "compsave") {
    changeComp("code", $("#compcode").value);
    return;
  }
  if (act === "compuse") {
    changeComp("use", Number(el.dataset.i));
    return;
  }
  if (act === "compcopy") {
    try {
      await navigator.clipboard.writeText($("#compcode").value);
      toast("Copied.");
    } catch {
      toast("Copy didn't work here; select the code instead.");
    }
    return;
  }
  if (act === "compnew") {
    setView("create");
    const t = $("#say");
    t.value = "Build a component for ";
    t.focus();
    t.setSelectionRange(t.value.length, t.value.length);
    return;
  }
  if (act === "unattach") {
    const f = st.pending.splice(Number(el.dataset.i), 1)[0];
    if (f?.thumb) URL.revokeObjectURL(f.thumb);
    drawThread();
    return;
  }
  if (act === "job") {
    const j = st.jobs.find((x) => x.id === el.dataset.id);
    if (j) {
      stopAll();
      st.job = j;
      paint();
      drawThread();
    }
    return;
  }
  if (act === "zclose") return $("#zoom").close();
  if (act === "open") return openSaved(el.dataset.id);
  if (act === "del") {
    st.confirm = el.dataset.id;
    return drawLib();
  }
  if (act === "delno") {
    st.confirm = null;
    return drawLib();
  }
  if (act === "delyes") {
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
  }
  if (!job) return;
  const k = el.dataset.k,
    it = k ? itOfKey(job, k) : null,
    G = it ? job.groups[it.g] : null;
  const base = it ? fileBase(job, it) : slug(job.title);
  switch (act) {
    case "new":
      stopAll();
      st.job = null;
      paint();
      drawThread();
      $("#say").focus();
      break;
    case "zoom": {
      const d = $("#zoom");
      $("#zoomt").textContent = it.label;
      $("#zoomi").replaceChildren(Object.assign(document.createElement("img"), { src: job.urls[k], alt: it.label }));
      d.showModal();
      break;
    }
    case "png": {
      const b = await blobOf(job, k);
      if (b) save(`${base}.png`, b);
      break;
    }
    case "png2":
      try {
        save(`${base}@2x.png`, await exportPng2x(job, it));
      } catch (er) {
        toast(String(er.message || er));
      }
      break;
    case "svg": {
      const b = await exportSvg(job, it);
      if (b) save(`${base}.svg`, b);
      break;
    }
    case "h5":
      try {
        save(`${base}-html5.zip`, await html5Zip(job, it.g, it.z));
      } catch (er) {
        toast("Couldn't build the HTML5 zip: " + String(er.message || er));
      }
      break;
    case "play":
    case "mp4": {
      if (!G?.prog) break;
      const host = document.getElementById("pf-" + k);
      if (!host) break;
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
          persist(job).catch(() => {});
        }
        if (blob) save(`${base}.${blob.type.includes("mp4") ? "mp4" : "webm"}`, blob);
      } catch (er) {
        toast("Couldn't play it: " + String(er.message || er).slice(0, 120));
      }
      delete host.dataset.own;
      el.disabled = false;
      el.textContent = old;
      if (!job.busy) paint();
      break;
    }
    case "all":
      downloadAll(job);
      break;
    case "docx":
      docExport(job);
      break;
    case "mdx":
      save(`${slug(job.title)}.md`, new Blob([job.copy], { type: "text/markdown" }));
      break;
    case "copy": {
      const tb = el.closest("#copybox") && copyTabs(job);
      try {
        await navigator.clipboard.writeText(tb ? tb.text[tb.open] : job.copy);
        toast(tb ? `Copied the ${tb[tb.open].toLowerCase()}.` : "Copied.");
      } catch {
        toast("Copy didn't work here; select the text instead.");
      }
      break;
    }
    case "gdoc":
      toast(
        (await copyRich(job))
          ? "Copied. Paste it into a document and the headings come with it."
          : "Copy didn't work here. Use Download the text (HTML) in the \u22ef menu instead.",
      );
      break;
    case "copytab":
      job.copyTab = el.dataset.tab;
      paintCopy(job);
      $("#ctab-" + job.copyTab)?.focus();
      break;
    case "copyedit":
      job.editCopy = el.dataset.part || "all";
      paintCopy(job);
      $("#copyedit")?.focus();
      break;
    case "copycancel":
      job.editCopy = false;
      paintCopy(job);
      break;
    case "copysave": {
      const side = copyTabs(job) && ["promo", "image"].includes(job.editCopy) ? job.editCopy : "",
        promoOnly = side === "promo",
        same = job.wordsSig === docSig(job),
        copy0 = job.copy;
      const typed = $("#copyedit").value;
      if (side !== "image" || (typed.trim() && typed.trim() !== copyTabs(job).text.image))
        job.copy = side ? setSide(job, typed, side) : typed;
      job.editCopy = false;
      const same0 = copy0 === job.copy;
      if (job.toDesign && !job.busy) {
        if (promoOnly) {
          if (same) job.wordsSig = docSig(job);
        } else {
          job.busy = true;
          job.busyAt = Date.now();
          paintCopy(job);
          paint();
          try {
            await syncWords(job);
          } catch {
            toast("Saved. I'll match the ad to your edits when you approve it.");
          }
          job.busy = false;
        }
      } else if (promoOnly) {
        if (same) job.wordsSig = docSig(job);
      } else if (!job.busy && job.wordsSig && !same0 && Object.keys(job.groups).some((g) => !g.startsWith("fig"))) {
        job.busy = true;
        job.busyAt = Date.now();
        paintCopy(job);
        paint();
        try {
          await syncWords(job, true);
          if (wholeOf(job)) await clipThumb(job);
        } catch {
          toast(`Saved. The ${pieceNoun(job)} itself doesn't have your edits yet.`);
        }
        job.busy = false;
        job.gaps = wordGaps(job);
      }
      snapshot(job, "Edited the copy");
      paintCopy(job);
      paint();
      persist(job);
      break;
    }
    case "ver":
      restore(job, Number(el.dataset.i));
      break;
    case "style":
      switchStyle(job, el.dataset.style);
      break;
    case "mkhouse":
      makeHouse(job);
      break;
    case "figs":
      designFigures(job);
      break;
  }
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
      } catch {}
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
  } catch {}
  drawThread();
  paint();
  for (let i = 0; i < 20 && !resumeBuilds.ran; i++) {
    await new Promise((r) => setTimeout(r, 500));
    if (st.lib.length || i > 8) resumeBuilds();
  }
})();
