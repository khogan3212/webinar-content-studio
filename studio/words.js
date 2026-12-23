/* Word checks: what a design must say, what it said, and what to do when they differ. */

const wordKey = (x) =>
  String(x || "")
    .toLowerCase()
    .replace(/[’']/g, "")
    .replace(/[^a-z0-9%$]+/g, " ")
    .trim();

function tableWords(job) {
  if (!copyFirst(FMT[job.fmt])) return false;
  const stat = job.fmt === "static";
  const out = {},
    plain = (x) =>
      String(x || "")
        .replace(/<br\s*\/?>/gi, " ")
        .replace(/\*\*|__|`/g, "")
        .replace(/\s+/g, " ")
        .trim();

  const parts = stat ? job.copy.split(/^\s*(?:\*\*)?PLATFORM:|^#{1,4}\s+Ad copy\b/im) : [job.copy];
  for (const l of wholeCells(parts.find((x) => /^\s*\|\s*\**\s*headline\b/im.test(x)) || "").split("\n")) {
    const cells = /^\s*\|/.test(l) ? mdCells(l) : [],
      m = (cells[0] || "").match(
        /^\**\s*(headline|body|supporting line|supporting text|cta|button|eyebrow)(?: button| text)?\s*\**$/i,
      );
    if (!m || cells.length < 2) continue;
    const k = {
        headline: "headline",
        body: "sub",
        "supporting line": "sub",
        "supporting text": "sub",
        cta: "cta",
        button: "cta",
        eyebrow: "eyebrow",
      }[m[1].toLowerCase()],
      v = plain(cells[1]);
    if (!(k in out)) out[k] = /^(none|n\/a|-+)?$/i.test(v) ? "" : v;
  }
  if (!out.headline) return false;
  Object.assign(job.brief, { sub: "", eyebrow: "", ...out }, stat ? { points: [] } : {});
  return true;
}

function drawWords(job, g) {
  const o = visualWords(job),
    P = o.promo;
  delete o.promo;
  if (!job.fig && g === "promo")
    return { headline: P?.headline || job.title || o.headline, sub: P?.sub || "", cta: P?.cta || "Read the article" };
  if (!job.fig && g === "cover") return { headline: o.headline, eyebrow: o.eyebrow || "" };
  if (!job.fig && FMT[job.fmt].kind === "ad") delete o.points;
  return o;
}

// A pipe typed into an ad table without its backslash splits the words over two cells. Put them back together.
function wholeCells(copy) {
  let head = null;
  return copy
    .split("\n")
    .map((l) => {
      if (!/^\s*\|/.test(l)) {
        head = null;
        return l;
      }
      const c = mdCells(l);
      if (!head) {
        head = c;
        return l;
      }
      if (!/^field$/i.test(head[0]) || head.length > 3 || isRule(l)) return l;
      const counted = /^chars$/i.test(head[2] || ""),
        count = counted && /^\d*$/.test(c.at(-1)) ? c.pop() : "0";
      if (c.length < 3) return l;
      return `| ${[c[0], c.slice(1).join(" | "), ...(counted ? [count] : [])].map(toCell).join(" | ")} |`;
    })
    .join("\n");
}

// Table rows that end with a character count get the right one.
const fixChars = (copy) =>
  copy.replace(
    /^(\s*\|[^|\n]+\|\s*)((?:\\\||[^|\\\n]|\\(?!\|))+?)(\s*\|\s*)\d+(\s*\|?\s*)$/gm,
    (_, a, words, b, c) => a + words + b + words.replace(/\\\|/g, "|").replace(/\*\*|__|`/g, "").length + c,
  );

const recount = (copy) => (/\|\s*Chars\s*\|/.test(copy) ? fixChars(wholeCells(copy)) : copy);

// Swaps whole words, wherever they are except a table's field names. The first match, in any case, says how the words are
// written; only that spelling is swapped. `hit` is that spelling, or "" when the words aren't there.
function swapWords(text, from, to, hit = "") {
  const edge = (c, look) => (/[\p{L}\p{N}]/u.test(c || "") ? `(?${look}[\\p{L}\\p{N}])` : ""),
    find = new RegExp(edge(from[0], "<!") + from.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&") + edge(from.at(-1), "!"), "giu"),
    swap = (x) =>
      x.replace(find, (w) => {
        hit ||= w;
        return w === hit ? to : w;
      });
  const out = String(text)
    .split(/^([ \t]*\|.*)$/m)
    .map((part, i) => {
      if (i % 2 === 0) return swap(part);
      const c = mdCells(part),
        now = /^field$/i.test(c[0]) ? c : c.map((x, k) => (k ? swap(x) : x));
      return now.every((x, k) => x === c[k]) ? part : `| ${now.map(toCell).join(" | ")} |`;
    });
  return { text: out.join(""), hit };
}

const flatWords = (x) => (x && typeof x === "object" ? Object.values(x).flatMap(flatWords) : [String(x ?? "")]);

const plainCopy = (t) =>
  wordKey(
    String(t || "")
      .replace(/<br\s*\/?>/gi, " ")
      .replace(/\*\*|__|`/g, ""),
  );

const inCopy = (hay, x) => {
  const k = wordKey(x);
  return !k || ` ${hay} `.includes(` ${k} `);
};

const sceneBits = (t) =>
  String(t || "")
    .replace(/\[[^\]]*\]|\([^)]*\)/g, " ")
    .split(/\n|\s\/\s|\||<br\s*\/?>/i)
    .filter(wordKey);

const pointText = (x) => String(x?.text || x?.label || (typeof x === "string" ? x : "") || "");

const holdsWords = (job) => FMT[job.fmt].kind !== "clip";

const lockedText = (job, g) => {
  if (job.fig || !holdsWords(job)) return "";
  const f = FMT[job.fmt],
    w = drawWords(job, g);
  const how =
    f.kind === "carousel"
      ? "- Every slide shows its own headline and its own text, both complete and word for word."
      : f.kind === "video"
        ? "- Every scene shows its own words, complete and word for word. Keep each line in one string constant in the code."
        : f.kind === "frames"
          ? "- Every frame shows its own headline and line, both complete and word for word."
          : `- The headline appears complete and word for word at every size, the smallest included. Wrap it, or make it smaller, until it fits. Keep it in one string constant in the code.
${
  w.sub && f.key === "static"
    ? "- The supporting line is word for word, or left out whole where it doesn't fit. Never paraphrase, trim or shorten it."
    : w.sub ? "- The supporting line is word for word. Where all of it doesn't fit, use only its first complete sentence; on thin banners leave it out. Never paraphrase or trim a sentence." : "- No supporting line."
}
${w.cta ? "- The button says exactly the button words." : "- No button."}${w.eyebrow ? "" : "\n- No pill or topic label: none was approved."}${
  f.key === "infographic"
    ? "\n- Every part in points appears, complete and word for word, in order."
    : w.quote ? "\n- The quote and who said it appear complete and word for word." : ""
}`;
  return `
THESE WORDS ARE FINAL. The team's copy says exactly this, so it overrides every rule about fitting, shortening or adding words:
${how}
- No other sentences, captions, taglines or step names. Only one- to three-word labels inside a pictured screen, chart or diagram.${
  f.kind === "ad"
    ? "\n- The motion idea and storyboard in the copy below are approved too: build that scene, in pictures."
    : w.points?.length && f.key !== "infographic" ? " The points may appear, word for word, where there's room." : ""
}
`;
};

function mustSay(job, g) {
  if (job.fig || g.startsWith("fig")) return [];
  const f = FMT[job.fmt],
    w = drawWords(job, g),
    out = [],
    add = (name, t) => {
      if (wordKey(t)) out.push({ name, t: String(t) });
    };
  if (f.kind === "carousel" && w.slides?.length)
    w.slides.forEach((x, i) => {
      add(`slide ${i + 1}'s headline`, x.headline);
      add(`slide ${i + 1}'s text`, x.sub);
    });
  else if (f.kind === "frames" && w.frames?.length)
    w.frames.forEach((x, i) => {
      add(`the ${x.name || "frame " + (i + 1)} headline`, x.headline);
      add(`the ${x.name || "frame " + (i + 1)} line`, x.sub);
    });
  else if (f.kind === "video" && w.scenes?.length)
    w.scenes.forEach((x, i) => sceneBits(x.text).forEach((t) => add(`scene ${i + 1}`, t)));
  else {
    add("the headline", w.headline);
    add("the button", w.cta);
    if (f.key === "infographic") (w.points || []).forEach((x, i) => add(`part ${i + 1}`, pointText(x)));
    if (w.quote?.text) {
      if (!inCopy(wordKey(w.headline), w.quote.text)) add("the quote", w.quote.text);
      add("who said it", w.quote.by);
    }
  }
  return out;
}

function codeWords(code) {
  const src = String(code || "")
    .replace(/\/\*[\s\S]*?\*\//g, " ")
    .replace(/(^|[^:"'`])\/\/[^\n]*/g, "$1 ");
  return [...src.matchAll(/"((?:\\.|[^"\\\n])*)"|'((?:\\.|[^'\\\n])*)'|`((?:\\.|[^`\\])*)`/g)].map((m) =>
    (m[1] ?? m[2] ?? m[3])
      .replace(/\\u([0-9a-f]{4})/gi, (_, x) => String.fromCharCode(parseInt(x, 16)))
      .replace(/\\n/g, " ")
      .replace(/\\(.)/g, "$1"),
  );
}

function wordWarn(job, g) {
  const f = FMT[job.fmt],
    G = job.groups[g];
  if (!holdsWords(job) || !G?.code) return [];
  const fig = job.fig || (g.startsWith("fig") ? job.figs[Number(g.slice(3))]?.desc || " " : ""),
    lits = codeWords(G.code),
    L = ` ${lits.map(wordKey).filter(Boolean).join(" ")} `,
    sq = (x) => x.replace(/ /g, ""),
    out = [],
    w = drawWords(job, g);
  const sets =
    f.kind === "video" || !G.said
      ? [["", null]]
      : f.kind === "carousel" || f.kind === "frames"
        ? [["", Object.values(G.said).flat()]]
        : Object.entries(G.said).map(([k, v]) => [k.split("|")[1] || "", v]);
  const put = (hard, t) => {
    if (!out.some((x) => x.t === t)) out.push(hard ? { hard, t } : { t });
  };
  const copy = plainCopy(job.copy),
    ok = [...flatWords(w), job.brief.source, fig, "Northwind"]
      .map(wordKey)
      .filter(Boolean)
      .map((x) => ` ${x} `);

  const now = flatWords(w).map(wordKey),
    B = job.brief,
    gone = fig
      ? []
      : (B.gone || []).filter((x) => {
          const k = wordKey(x);
          return k && !now.some((n) => ` ${n} `.includes(` ${k} `));
        }),
    typed = (x) => !fig && !!wordKey(x) && (B.typed || []).some((y) => wordKey(y) === wordKey(x));
  for (const [z, drawn] of sets) {
    const ks = (drawn || []).map(wordKey).filter(Boolean),
      D = ` ${ks.join(" ")} `,
      on = z && sets.length > 1 ? ` (${z})` : "";
    const says = (x) => {
      const k = wordKey(x);
      return drawn
        ? D.includes(` ${k} `) ||
            sq(D).includes(sq(k)) ||
            (L.includes(` ${k} `) && k.split(" ").every((q) => D.includes(` ${q} `)))
        : L.includes(` ${k} `) || sq(L).includes(sq(k));
    };
    for (const x of mustSay(job, g)) if (!says(x.t)) put(1, `${x.name} must read exactly "${x.t}"${on}`);
    for (const x of gone) {
      const k = wordKey(x),
        at = (drawn ? ks : lits.map(wordKey)).includes(k) || (k.includes(" ") && (drawn ? D : L).includes(` ${k} `));
      if (at) put(1, `"${x.slice(0, 120)}" was taken out of the approved words; remove it${on}`);
    }
    if (typed(w.eyebrow) && !says(w.eyebrow)) put(1, `the small label must read exactly "${w.eyebrow}"${on}`);
    if (w.sub && drawn && !["carousel", "frames", "video"].includes(f.kind) && !fig) {
      const one = w.sub.match(/^.+?[.?!](?=\s|$)/)?.[0] || w.sub;
      if (!says(w.sub) && !says(one)) {
        const part = ks.some(
          (k) => k.split(" ").length > 2 && ` ${wordKey(w.sub)} `.includes(` ${k} `) && !inCopy(wordKey(w.headline), k),
        );
        if (part || !/^(\d+)x(\d+)$/.test(z) || Math.min(...sizeWH(z)) >= 400)
          put(
            part || typed(w.sub),
            `the supporting line must read exactly "${w.sub}"${part ? ", or be left out whole" : ""}${on}`,
          );
      }
    }

    if (!job.house)
      for (const t of new Set(
        drawn || lits.filter((l) => /[a-z]{2,}\s+[a-z0-9]/i.test(l) && !/\d(px|em)|rgba?\(|#[0-9a-f]{3,6}\b/i.test(l)),
      )) {
        const k = wordKey(t),
          long = k.split(" ").length > 3;
        if (!k || ok.some((o) => o.includes(` ${k} `)) || inCopy(copy, t) || (drawn && !L.includes(` ${k} `))) continue;
        if (long) put(drawn && !fig ? 1 : 0, `"${t.slice(0, 90)}" is not in the approved copy; remove it`);
        else if (fig && /\d/.test(t) && /[%$]|\dx\b/i.test(t)) put(0, `"${t}" is not a number in the copy; remove it`);
      }
  }
  return out.sort((a, b) => (b.hard || 0) - (a.hard || 0)).slice(0, 12);
}

const groupName = (g) =>
  g.startsWith("fig")
    ? `visual ${Number(g.slice(3)) + 1}`
    : (GROUPS[g] || (g === "carousel" ? "the carousel" : g === "frames" ? "the frames" : g)).toLowerCase();

const pieceNoun = (job) => {
  const f = FMT[job.fmt];
  return f.kind === "ad" || f.key === "static"
    ? "ad"
    : f.kind === "video"
      ? "video"
      : f.kind === "carousel"
        ? "carousel"
        : f.kind === "frames" || f.key === "thought"
          ? "images"
          : "image";
};

const wordScore = (list) => list.reduce((a, x) => a + (x.hard ? 100 : 1), 0);

async function holdWords(job, g) {
  const G = job.groups[g];
  if (!holdsWords(job)) return true;
  if (!G?.prog) return false;
  const bad = wordWarn(job, g);
  if (!bad.length) return true;
  const s = step(job, `Putting the approved words on ${groupName(g)}`),
    was = { code: G.code, concept: G.concept };
  const out = await ask(
    `This program draws ${
      job.fig
        ? `a figure inside a Northwind ${FMT[job.fmt].label}`
        : `a Northwind ${FMT[job.fmt].label}`
    }, but its words don't match the approved copy. Fix only the words and refit the type; keep everything else.\n\n# PROBLEMS\n${bad.map((x) => "- " + x.t).join("\n")}\n\n# APPROVED WORDS\n${JSON.stringify(drawWords(job, g))}\n${lockedText(job, g)}\n${kitDoc()}\n\n# THE PROGRAM\n\`\`\`js\n${G.code}\n\`\`\`\n\nAnswer with the complete program in one \`\`\`js block.`,
    { tier: "default", task: "hold", data: { job, g, code: G.code } },
  );
  const cf = lastFence(out, ["js", "javascript", ""]);
  if (cf)
    try {
      const p = await loadProg(cf.body);
      G.prog.kill?.();
      G.prog = p;
      G.code = cf.body;
      await renderGroup(job, g, true);
      if (wordScore(wordWarn(job, g)) >= wordScore(bad)) await keepDesign(job, g, was);
    } catch {
      if (G.code !== was.code) await keepDesign(job, g, was);
    }
  const ok = !wordWarn(job, g).some((x) => x.hard);
  done(
    s,
    ok ? "done" : "fail",
    ok
      ? `The approved words are on ${groupName(g)}`
      : `${groupName(g)} didn't hold the approved words`.replace(/^./, (c) => c.toUpperCase()),
  );
  return ok;
}

function dropDesign(job, g) {
  const G = job.groups[g],
    ran = !!G.code;
  G.prog?.kill?.();
  for (const it of itemsOf(job, g)) for (const m of ["urls", "blobs", "his", "lo"]) if (job[m]) delete job[m][key(it)];
  Object.assign(G, {
    prog: null,
    code: "",
    concept: "",
    crit: null,
    warn: null,
    said: null,
    imgs: null,
    his: null,
    imgSig: "",
    fallback: false,
    err: ran ? "This design couldn't hold the approved words." : "This design didn't run.",
  });
}

async function keepDesign(job, g, was) {
  const G = job.groups[g];
  try {
    const p = await loadProg(was.code);
    G.prog?.kill?.();
    Object.assign(G, { prog: p, code: was.code, concept: was.concept, err: "", fallback: false });
    await renderGroup(job, g, true);
    return true;
  } catch {
    return false;
  }
}

async function drawGroup(job, g, ref) {
  const was = job.groups[g].code ? { code: job.groups[g].code, concept: job.groups[g].concept } : null;
  try {
    for (let n = 0; n < 2; n++) {
      if (!(await design(job, g, ref))) continue;
      await critique(job, g);
      if (await holdWords(job, g)) return true;
    }
  } catch (e) {
    if (was) await keepDesign(job, g, was);
    else dropDesign(job, g);
    throw e;
  }
  if (was && (await keepDesign(job, g, was))) {
    (job.kept ||= []).push(g);
    return false;
  }
  dropDesign(job, g);
  return false;
}

function wordGaps(job) {
  if (!holdsWords(job) || FMT[job.fmt].noVisual || job.toDesign) return [];
  const behind = wordsBehind(job);
  return Object.keys(job.groups).filter(
    (g) => !g.startsWith("fig") && (behind || !job.groups[g].code || wordWarn(job, g).some((x) => x.hard)),
  );
}

// The part of a piece's copy that goes on its picture, or all of it when the copy isn't split.
function imageCopy(job, copy) {
  const T = COPY_TABS[job.fmt];
  return (T && copyOf(copySegs(copy, T), "image", T.image)) || copy;
}

// The last copy the picture's words were read from.
function syncedCopy(job) {
  for (let i = job.ver ?? -1; i >= 0; i--) {
    const v = job.versions[i];
    if (v?.wordsSig != null && v.wordsSig === docSig(v)) return v.copy;
  }
  return null;
}

// True while an edit to the image copy hasn't reached the words the picture is checked against.
function wordsBehind(job) {
  if (!job.wordsSig || job.wordsSig === docSig(job)) return false;
  const was = syncedCopy(job);
  return was != null && imageCopy(job, was) !== imageCopy(job, job.copy);
}

// Words still waiting to be drawn that the edited copy no longer has.
function staleWords(job) {
  const was = syncedCopy(job);
  if (was == null) return [];
  const old = plainCopy(imageCopy(job, was)),
    now = plainCopy(imageCopy(job, job.copy));
  return flatWords(visualWords(job)).filter((x) => wordKey(x) && inCopy(old, x) && !inCopy(now, x));
}

const sizesIn = (job, gs) =>
  gs
    .flatMap((g) =>
      g === "cover" || g === "promo"
        ? ["the " + GROUPS[g].replace(/^C/, "c")]
        : g === "frames"
          ? ["the thumbnail, title card and end screen"]
          : job.groups[g].sizes,
    )
    .join(", ");

async function updateAd(job) {
  if (!job?.gaps?.length || job.busy || !job.finished) return;
  job.busy = true;
  job.busyAt = Date.now();
  paint();
  try {
    await loadPhotos();
    await syncWords(job);
    for (const g of wordGaps(job)) {
      const G = job.groups[g],
        was = G.code && G.prog ? { code: G.code, concept: G.concept } : null;
      if (was) {
        if (!(await holdWords(job, g))) await keepDesign(job, g, was);
      } else {
        const pg = Object.keys(job.groups).find((k) => !k.startsWith("fig") && job.groups[k].prog),
          P = job.groups[pg];
        await drawGroup(
          job,
          g,
          P && !["cover", "promo"].includes(g) ? { code: P.code, sizes: P.sizes, shot: await shotOf(job, pg) } : null,
        );
      }
    }
    job.gaps = wordGaps(job);
    snapshot(job, "Matched to the copy");
    await persist(job);
    say(
      "ai",
      job.gaps.length
        ? `I still couldn't fit the approved words on ${sizesIn(job, job.gaps)}. Try again, or shorten the copy.`
        : `Done. Every image in ${job.title} says the approved copy.`.replace(
            "Every image",
            FMT[job.fmt].kind === "video" ? "Every scene" : "Every image",
          ),
      job,
    );
  } catch (e) {
    job.gaps = wordGaps(job);
    say("ai", `The update didn't finish: ${sampleErr(e)}`, job);
  }
  job.busy = false;
  paint();
  drawThread();
}

const LIFTS = new Set(["carousel", "infographic", "socialvideo", "demo", "tvspot", "youtube", "lp", "slide", "thought", "ebook"]);

function strays(job) {
  const f = FMT[job.fmt],
    b = job.brief,
    r = job.req,
    T = COPY_TABS[f.key];
  if (!holdsWords(job) || f.noVisual || copyFirst(f)) return [];
  const src = LIFTS.has(f.key) ? job.copy : T ? copyOf(copySegs(job.copy, T), "image", T.image) : "";
  if (!wordKey(src)) return [];
  const hay = plainCopy(src),
    out = [],
    chk = (o, k, name, opt, bits = (x) => [x]) => {
      const t = o?.[k];
      if (
        typeof t !== "string" ||
        !wordKey(t) ||
        bits(t).every((x) => inCopy(hay, x)) ||
        [r.head, r.sub, r.cta, ...(b.typed || [])].some((x) => x && wordKey(x) === wordKey(t))
      )
        return;
      out.push({ o, k, t, name, opt, fits: (v) => bits(v).every((x) => inCopy(hay, x)) });
    };
  if (b.slides?.length)
    b.slides.forEach((x, i) => {
      chk(x, "headline", `slide ${i + 1} headline`);
      chk(x, "sub", `slide ${i + 1} text`, 1);
    });
  else if (b.scenes?.length) b.scenes.forEach((x, i) => chk(x, "text", `scene ${i + 1} on-screen words`, 0, sceneBits));
  else if (b.frames?.length)
    b.frames.forEach((x) => {
      chk(x, "headline", `${x.name || "frame"} headline`);
      chk(x, "sub", `${x.name || "frame"} line`, 1);
    });
  else {
    chk(b, "headline", f.key === "thought" ? "cover words (at most five)" : "headline");
    if (f.key !== "thought") {
      chk(b, "sub", "supporting line", 1);
      chk(b, "cta", "button", 1);
      (b.points || []).forEach((x, i) => chk(b.points, i, `part ${i + 1}`, f.key !== "infographic"));
    }
  }
  chk(b, "eyebrow", "label", 1);
  if (b.promo) {
    chk(b.promo, "headline", "promo headline (one claim, up to 12 words)");
    chk(b.promo, "sub", "promo supporting line", 1);
  }
  return out;
}

async function liftWords(job) {
  const bad = strays(job);
  if (!bad.length) return;
  const s = step(job, "Matching the image's words to the copy");
  let left = bad;
  try {
    const out = await ask(
      `The images in a Northwind ${FMT[job.fmt].label} may only use words from its approved copy. These lines aren't in it. Replace each with the copy's own words for that spot: a phrase or whole sentence copied exactly, word for word, short enough for its place. Use "" when the copy has nothing for it.\n\n# THE APPROVED COPY\n${job.copy.slice(0, 16000)}\n\n# LINES TO REPLACE\n${
        bad.map((x, i) => `${i}: (${x.name}) ${x.t}`).join("\n")
      }\n\nAnswer with one \`\`\`json block: {"<line number>":"<words copied from the copy>"}`,
      { tier: "default", task: "lines" },
    );
    const jf = lastFence(out, ["json"]),
      v = parseJSON(jf ? jf.body : out) || {};
    left = bad.filter((x, i) => {
      const n = typeof v[i] === "string" ? v[i].trim() : "";
      if (!n || !x.fits(n)) return true;
      x.o[x.k] = n;
      return false;
    });
  } catch (e) {
    if (e?.code === "cancelled") throw e;
    console.warn("Couldn't match every line on the image to the copy:", e); // What's left is dropped or flagged below.
  }
  for (const x of left) if (x.opt) x.o[x.k] = "";
  left = left.filter((x) => !x.opt);
  if (job.brief.points) job.brief.points = job.brief.points.filter((x) => x !== "");
  const flags = (job.brief.flags || []).filter((x) => !/isn't in the copy\.$/.test(x));
  if (left.length || flags.length)
    job.brief.flags = [...flags, ...left.slice(0, 4).map((x) => `The image says "${x.t}", which isn't in the copy.`)];
  done(
    s,
    left.length ? "fail" : "done",
    left.length ? "Some image words aren't in the copy" : "The images use the copy's own words",
  );
}
