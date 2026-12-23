/* Branded speaker clips: one recording in, one framed video out, in 9:16, 1:1 and 16:9.
   draw(ctx, o) paints a single frame of a template; record(o) plays the source video through it in real time and
   returns a file with the original sound. Templates only position things: faces come from o.face / o.scene, words from
   o.phrases (edited captions), o.beats (key points) and o.cues (raw captions). Exposes window.Clips. */
(() => {
  const HF = (z) => `700 ${z}px ${BRAND.fonts.head}`;

  const { pine: CLIP_PINE, forest: CLIP_FOREST, fern: CLIP_FERN, leaf: CLIP_LEAF, apricot: CLIP_APRICOT } = BRAND.colors;

  const ease = (p) => {
    p = Math.max(0, Math.min(1, p));
    return p * p * (3 - 2 * p);
  };

  const CTA = "Watch the recording";

  const logoPaths = new Map();

  function drawLogo0(x, kind, X, Y, h) {
    const L = LOGO_ENV[kind === "white" ? "white" : "color"],
      s = h / L.vb[3];
    x.save();
    x.translate(X, Y);
    x.scale(s, s);
    for (const p of L.paths) {
      if (!logoPaths.has(p.d)) logoPaths.set(p.d, new Path2D(p.d));
      x.fillStyle = p.fill;
      x.fill(logoPaths.get(p.d), p.rule);
    }
    x.restore();
    return L.vb[2] * s;
  }

  const VW = (v) => (!v ? 0 : v.videoWidth || v.naturalWidth || (v.tagName === "VIDEO" ? 0 : v.width) || 0);

  const VH = (v) => (!v ? 0 : v.videoHeight || v.naturalHeight || (v.tagName === "VIDEO" ? 0 : v.height) || 0);

  const CLIP_FORMATS = { "9:16": [1080, 1920], "1:1": [1080, 1080], "16:9": [1920, 1080] };

  function cuesFromSegments(segments, startSec, endSec) {
    const st = +startSec || 0,
      en = +endSec || 0,
      off = en > st ? st : 0;
    const segs = (segments || [])
      .filter((s) => String(s.text || "").trim())
      .filter((s) => !(en > st) || (s.end_ms / 1000 > st && s.start_ms / 1000 < en));
    const cues = [];
    for (const s of segs) {
      const a = Math.max(0, s.start_ms / 1000 - off),
        b = Math.max(a + 0.4, (s.end_ms || s.start_ms + 3000) / 1000 - off),
        words = String(s.text).trim().split(/\s+/);

      for (let k = 0, n = Math.ceil(words.length / 7); k < n; k++) {
        const ws = words.slice(k * 7, k * 7 + 7);
        cues.push({ a: a + ((b - a) * k) / n, b: a + ((b - a) * (k + 1)) / n, text: ws.join(" ") });
      }
    }
    return cues;
  }

  function beatsPrompt(cues, title) {
    if (!cues || cues.length < 6) return null;
    const lines = cues.map((q) => `${q.a.toFixed(1)} ${q.text}`).join("\n");
    return `This is the transcript of a short webinar clip titled "${title}", one caption per line with its start time in seconds.
If the speaker walks through a short list (steps, questions to ask, things to check), return up to 4 of those points as labels of 2 to 5 words each, in the speaker's own words where possible, with the time each one is first said. If there is no such list, return an empty list. Never add points the speaker didn't make.
Return JSON: {"beats":[{"at":seconds,"text":"label"}]}

${lines}`;
  }

  const asJson = (v) => {
    if (typeof v !== "string") return v;
    const m = v.match(/\{[\s\S]*\}/);
    try {
      return JSON.parse(m ? m[0] : v);
    } catch {
      return null;
    }
  };

  function parseBeats(v) {
    v = asJson(v);
    return ((v && v.beats) || [])
      .filter((b) => typeof b.at === "number" && b.text)
      .slice(0, 4)
      .map((b) => ({ at: Math.max(0, b.at), text: String(b.text).slice(0, 40) }))
      .sort((a, b) => a.at - b.at);
  }

  async function beats(cues, title, ask) {
    const p = beatsPrompt(cues, title);
    if (!p || !ask) return [];
    try {
      return parseBeats(await ask(p));
    } catch {
      return [];
    }
  }

  const captionWords = (cues) => {
    const words = [];
    (cues || []).forEach((q) => {
      const t = String(q.text || "")
          .replace(/\.\.\.|…/g, " ")
          .split(/\s+/)
          .filter(Boolean),
        n = t.length || 1;
      t.forEach((w, i) => words.push({ a: q.a + ((q.b - q.a) * i) / n, b: q.a + ((q.b - q.a) * (i + 1)) / n, w }));
    });
    return words;
  };

  function captionsPrompt(cues) {
    const words = captionWords(cues);
    if (words.length < 4) return null;
    return {
      words,
      prompt: `Edit social-video captions. Below is a spoken transcript, one word per line as "index word".
Group the words into caption phrases, in order. Rules:
- Each phrase is 2 to 5 words and reads as a complete small thought or a clean chunk of one. Never end on a dangling small word (a, the, to, of, and, or, in, your, is) unless the phrase is a whole thought.
- Use only the speaker's words, in their order. Drop filler (um, uh, like, you know, kind of, sort of, I mean, right?, so, really, just), stutters, repeated words and false starts. Never add, paraphrase or reorder words. Skip stretches that are only filler.
- Sentence case: capitalize only the first word of a new sentence and proper nouns or acronyms. No trailing periods or commas; keep "?" on questions.
- key: the single most meaningful word in the phrase (a noun, verb, number or acronym, exactly as written in text), or "" if none deserves emphasis.
Return JSON: {"phrases":[{"from":first word index used,"to":last word index used,"text":"...","key":"..."}]}

${words.map((x, i) => i + " " + x.w).join("\n")}`,
    };
  }

  function parseCaptions(v, words) {
    v = asJson(v);
    const out = ((v && v.phrases) || [])
      .filter(
        (p) =>
          Number.isInteger(p.from) && Number.isInteger(p.to) && p.from >= 0 && p.to < words.length && p.to >= p.from && p.text,
      )
      .map((p) => ({
        a: +words[p.from].a.toFixed(2),
        b: +words[p.to].b.toFixed(2),
        text: String(p.text).slice(0, 60),
        key: String(p.key || ""),
      }))
      .sort((a, b) => a.a - b.a);
    for (let i = 1; i < out.length; i++) if (out[i].a < out[i - 1].b) out[i].a = out[i - 1].b;
    return out.length ? out : null;
  }

  async function editCaptions(cues, ask) {
    const q = captionsPrompt(cues);
    if (!q || !ask) return null;
    try {
      return parseCaptions(await ask(q.prompt), q.words);
    } catch {
      return null;
    }
  }

  const CLIP_TEMPLATES = {
    feature: "Feature",
    framed: "Framed page",
    split: "Split statement",
    lowerthird: "Lower third",
    audiogram: "Audiogram",
    duo: "Two speakers",
    panel: "Panel",
    slidecam: "Slides and speaker",
    fullrec: "Whole recording",
  };

  const CLIP_GROUNDS = {
    fern: {
      label: "Light fern",
      ground: "#D9EBDF",
      ink: CLIP_PINE,
      sub: "#22302B",
      logo: "color",
      chip: CLIP_PINE,
      chipInk: "#FFFFFF",
      btn: CLIP_APRICOT,
      btnInk: CLIP_PINE,
      line: CLIP_FERN,
      bar: CLIP_PINE,
    },
    lilac: {
      label: "Lilac",
      ground: "#E7C8DD",
      ink: CLIP_PINE,
      sub: CLIP_PINE,
      logo: "color",
      under: "#FFFFFF",
      chip: CLIP_PINE,
      chipInk: "#FFFFFF",
      btn: CLIP_APRICOT,
      btnInk: CLIP_PINE,
      line: CLIP_PINE,
      bar: CLIP_PINE,
    },
    chalk: {
      label: "Chalk",
      ground: "#F3F6F1",
      ink: CLIP_PINE,
      sub: "#22302B",
      logo: "color",
      chip: CLIP_PINE,
      chipInk: "#FFFFFF",
      btn: CLIP_PINE,
      btnInk: "#FFFFFF",
      line: CLIP_FERN,
      bar: CLIP_PINE,
    },
    pine: {
      label: "Pine",
      ground: CLIP_PINE,
      ink: "#FFFFFF",
      sub: "#DDE6E0",
      logo: "white",
      chip: "#FFFFFF",
      chipInk: CLIP_PINE,
      btn: CLIP_APRICOT,
      btnInk: CLIP_PINE,
      line: CLIP_FERN,
      bar: CLIP_FOREST,
    },
  };

  const CLIP_FACE = { cx: 0.5, ey: 0.53, h: 0.36 };

  const CLIP_STOP = new Set(
    "a an the to of and or but so in on at for with from by as into about is are was were be been being am it its it's this that these those there their they them you your you're we we're our i i'm my me he she his her if then than just really very kind sort like um uh gonna going do does did done have has had not no yes right okay ok well also can could would should will what who how why when where which because get got make one some any all more most much many lot little before after".split(
      " ",
    ),
  );

  function clipSafe(fmt, W, H) {
    return fmt === "9:16"
      ? { x: 60, y: 250, r: 900, b: 1540 }
      : { x: Math.round(W * 0.05), y: Math.round(H * 0.06), r: Math.round(W * 0.95), b: Math.round(H * 0.85) };
  }

  function clipNorm(w) {
    return String(w)
      .toLowerCase()
      .replace(/[^a-z0-9']/g, "");
  }

  function clipFaceCam(x, o, w, h, ex, ey, fh) {
    const v = o.video;
    if (!VW(v)) {
      x.fillStyle = "#2C5F4E";
      x.fillRect(0, 0, w, h);
      return;
    }
    const c = o.crop || { x: 0, y: 0, w: 1, h: 1 },
      F = o.face || CLIP_FACE,
      vw = VW(v),
      vh = VH(v),
      cx0 = c.x * vw,
      cy0 = c.y * vh,
      cw = c.w * vw,
      ch = c.h * vh;
    const push = 1 + 0.035 * Math.min(1, Math.max(0, (o.vt || 0) / Math.max(1, o.dur || 1)));
    const k = Math.max(fh / (F.h * ch), w / cw, h / ch) * push,
      sw = w / k,
      sh = h / k;
    const sx = Math.min(Math.max(cx0 + F.cx * cw - ex / k, cx0), cx0 + cw - sw),
      sy = Math.min(Math.max(cy0 + F.ey * ch - ey / k, cy0), cy0 + ch - sh);
    x.drawImage(v, sx, sy, sw, sh, 0, 0, w, h);
  }

  const clipPhraseCache = new WeakMap();

  function clipPhrases(cues) {
    if (!cues || !cues.length) return [];
    let P = clipPhraseCache.get(cues);
    if (P) return P;
    const words = [];
    cues.forEach((q) => {
      const toks = String(q.text || "")
          .replace(/\.\.\.|…/g, " ")
          .split(/\s+/)
          .filter(Boolean),
        n = toks.length || 1;
      toks.forEach((tk, i) => {
        const nw = clipNorm(tk),
          a = q.a + ((q.b - q.a) * i) / n,
          b = q.a + ((q.b - q.a) * (i + 1)) / n;
        if (!nw || /^(um+|uh+|uhm|erm|hmm+)$/.test(nw)) return;
        const prev = words[words.length - 1];
        if (prev && clipNorm(prev.t) === nw && a - prev.b < 0.6) {
          prev.b = b;
          prev.t = tk;
          return;
        }
        words.push({ t: tk, a, b });
      });
    });
    const stop = (w) => CLIP_STOP.has(clipNorm(w.t)),
      raw = [];
    let cur = [];
    const flush = () => {
      if (cur.length) raw.push(cur);
      cur = [];
    };
    words.forEach((w, i) => {
      const nx = words[i + 1];
      if (cur.length && w.a - cur[cur.length - 1].b > 0.7) flush();
      cur.push(w);
      const n = cur.length;
      if (!nx) {
        flush();
        return;
      }
      if (
        n >= 4 ||
        (n >= 2 && /[.?!]$/.test(w.t)) ||
        (n >= 2 && /[,;:]$/.test(w.t) && !stop(w)) ||
        (n >= 3 && !stop(w) && stop(nx))
      )
        flush();
    });
    const out = [];
    raw.forEach((ph) => {
      const last = out[out.length - 1];
      if (ph.length === 1 && last && last.length < 4 && ph[0].a - last[last.length - 1].b < 0.5) last.push(ph[0]);
      else out.push(ph);
    });
    P = out.map((ws) => {
      const words2 = ws.map((w) => w.t.replace(/[,;:]+$/, "").replace(/(?<!\.)\.$/, ""));
      let key = -1,
        best = 3;
      ws.forEach((w, i) => {
        const n = clipNorm(w.t);
        if (!CLIP_STOP.has(n) && n.length > best) {
          best = n.length;
          key = i;
        }
      });
      return { a: ws[0].a, b: ws[ws.length - 1].b, words: words2, key };
    });
    P.forEach((p, i) => {
      const nx = P[i + 1];
      p.end = nx ? Math.min(nx.a, p.b + 0.9) : p.b + 0.9;
    });
    clipPhraseCache.set(cues, P);
    return P;
  }

  function clipEdited(list) {
    let P = clipPhraseCache.get(list);
    if (P) return P;
    P = list
      .filter((q) => q && q.text)
      .map((q) => {
        const words = String(q.text).split(/\s+/).filter(Boolean),
          k = clipNorm(q.key || "");
        const key = k ? words.findIndex((w) => clipNorm(w) === k) : -1;
        return { a: +q.a, b: +q.b, words, key };
      });
    P.forEach((p, i) => {
      const nx = P[i + 1];
      p.end = nx ? Math.min(nx.a, p.b + 0.9) : p.b + 0.9;
    });
    clipPhraseCache.set(list, P);
    return P;
  }

  function clipKeyWord(text, acronym) {
    const ws = String(text).split(/\s+/);
    if (acronym) {
      const i = ws.findIndex((w) => /^[A-Z]{2,}/.test(w));
      if (i >= 0) return i;
    }
    for (let i = ws.length - 1; i >= 0; i--) {
      const n = clipNorm(ws[i]);
      if (n.length >= 4 && !CLIP_STOP.has(n)) return i;
    }
    return ws.length - 1;
  }

  function clipHeadline(x, text, X, Y, maxW, maxH, z0, ink, p, opts) {
    opts = opts || {};
    const words = String(text).split(/\s+/).filter(Boolean),
      key = clipKeyWord(text, opts.acronym),
      maxLines = opts.lines || 3;
    let z = z0,
      lines;
    for (;;) {
      x.font = HF(z);
      const sp = x.measureText(" ").width;
      lines = [[]];
      let lw = 0;
      words.forEach((w, i) => {
        const ww = x.measureText(w).width;
        if (lines[lines.length - 1].length && lw + sp + ww > maxW) {
          lines.push([]);
          lw = 0;
        }
        lines[lines.length - 1].push({ w, i, ww });
        lw += (lines[lines.length - 1].length > 1 ? sp : 0) + ww;
      });
      if ((lines.length <= maxLines && lines.length * z * 1.1 <= maxH) || z <= z0 * 0.5) break;
      z = Math.round(z * 0.94);
    }
    const lh = z * 1.1;
    x.save();
    x.textBaseline = "top";
    x.font = HF(z);
    const sp = x.measureText(" ").width;
    lines.forEach((ln, j) => {
      const q = Math.max(0, Math.min(1, p * 1.25 - j * 0.12)),
        lp = ease(q);
      let xx = X;
      const yy = Y + j * lh + (1 - lp) * z * 0.35;
      x.save();
      x.globalAlpha *= lp;
      x.fillStyle = ink;
      ln.forEach(({ w, i, ww }) => {
        x.fillText(w, xx, yy);
        if (i === key) {
          const up = ease(Math.max(0, p * 1.6 - 0.75));
          x.strokeStyle = opts.under || CLIP_APRICOT;
          x.lineWidth = Math.max(4, z * 0.075);
          x.lineCap = "round";
          x.beginPath();
          x.moveTo(xx, yy + z * 1.0);
          x.quadraticCurveTo(xx + ww * up * 0.5, yy + z * 1.1, xx + ww * up, yy + z * 0.98);
          if (up > 0) x.stroke();
        }
        xx += ww + sp;
      });
      x.restore();
    });
    x.restore();
    return lines.length * lh;
  }

  function clipSlotDraw(x, o, s, X, Y, z, P, maxW, dry) {
    const name = o.speaker || "",
      role = o.role || "Northwind webinars";
    x.save();
    x.textBaseline = "middle";
    let parts;
    if (s.kind === "id")
      parts = [
        [name, 700, P.chipInk],
        [role, 400, P.chipInk],
      ];
    else if (s.kind === "tag")
      parts = [
        [`${s.i + 1}/${s.n}`, 700, P.chipInk],
        [s.text, 700, P.chipInk],
      ];
    else parts = [[(o.cta || CTA) + "  →", 700, P.btnInk]];
    if (s.kind === "cta") z *= 1.15;
    const gap = z * 0.55,
      padX = z * 0.85,
      h = z * 2.05;
    let zz = z,
      ws;
    for (;;) {
      ws = parts.map(([t2, wt]) => {
        x.font = `${wt} ${zz}px ${BRAND.fonts.body}`;
        return x.measureText(t2).width;
      });
      const w = ws.reduce((a, b) => a + b, 0) + gap * (parts.length - 1) + padX * 2;
      if (w <= maxW || zz < z * 0.7) break;
      zz *= 0.95;
    }
    const w = ws.reduce((a, b) => a + b, 0) + gap * (parts.length - 1) + padX * 2;
    if (!dry) {
      const e = ease((o.t - s.at) / 0.3) * (1 - ease((o.t - (s.until - 0.3)) / 0.3));
      x.globalAlpha *= e;
      x.translate(0, (1 - e) * z * 0.3);
      x.fillStyle = s.kind === "cta" ? P.btn : P.chip;
      x.beginPath();
      x.roundRect(X, Y, w, h, h / 2);
      x.fill();
      let xx = X + padX;
      parts.forEach(([t2, wt, col, al], i) => {
        x.font = `${wt} ${zz}px ${BRAND.fonts.body}`;
        x.fillStyle = col;
        x.globalAlpha *= al || 1;
        x.fillText(t2, xx, Y + h / 2 + zz * 0.04);
        if (al) x.globalAlpha /= al;
        xx += ws[i] + gap;
      });
    }
    x.restore();
    return { w, h };
  }

  let clipPortraits = new WeakMap();

  function clipPortrait(o) {
    if (o.noPortrait) return null;
    const v = o.video;
    if (!VW(v)) return null;
    let c = clipPortraits.get(v);
    if (!c && o.vt > o.dur * 0.2 && o.vt < o.dur * 0.7) {
      c = document.createElement("canvas");
      c.width = c.height = 480;
      const x = c.getContext("2d");
      clipFaceCam(x, { ...o, vt: 0 }, 480, 480, 240, 210, 300);
      clipPortraits.set(v, c);
    }
    return c || null;
  }

  function resetPortrait(video) {
    if (video) clipPortraits.delete(video);
    else clipPortraits = new WeakMap();
  }

  function clipEndCard(x, o, P, p) {
    const { W, H, fmt, t, intro, dur } = o,
      endT = intro + dur,
      M = Math.min(W, H),
      S = clipSafe(fmt, W, H),
      e = (s2, d) => ease((t - s2) / d);
    if (p <= 0) return;
    const wide = fmt === "16:9",
      tall = fmt === "9:16",
      lh = Math.round(M * 0.045),
      por = clipPortrait(o);
    if (!o.feature) {
      x.save();
      x.globalAlpha = e(endT + 0.2, 0.4);
      drawLogo0(x, P.logo, S.x, S.y, lh);
      x.restore();
    }
    const title =
      o.endTitle ||
      String(o.campaign || "Watch the full webinar")
        .split(":")
        .pop()
        .trim();
    const d = Math.round(M * (tall ? 0.36 : wide ? 0.4 : 0.24)),
      z0 = Math.round(M * (tall ? 0.1 : wide ? 0.085 : 0.08)),
      bz = Math.round(M * 0.04);
    const colX = wide && por ? S.x + d + M * 0.09 : S.x,
      maxW = wide ? S.r - colX : S.r - S.x,
      bt = clipSlotDraw(x, o, { kind: "cta" }, 0, 0, bz, P, maxW, true);

    x.save();
    x.globalAlpha = 0;
    const th = clipHeadline(x, title, 0, 0, maxW, M * 0.5, z0, P.ink, 1, { acronym: true, lines: 3 });
    x.restore();
    const textH = th + M * 0.06 + bt.h,
      blockH = wide ? Math.max(d, textH) : (por ? d + M * 0.07 : 0) + textH,
      top = S.y + lh + (S.b - S.y - lh - blockH) / 2;
    if (por) {
      const pp = o.feature ? e(endT + 0.45, 0.4) : e(endT + 0.15, 0.6),
        cx = S.x,
        cy = wide ? top + (blockH - d) / 2 : top;
      x.save();
      x.globalAlpha = pp;
      x.translate(0, (1 - pp) * M * 0.03);
      x.fillStyle = CLIP_APRICOT;
      x.beginPath();
      x.arc(cx + d / 2 + M * 0.012, cy + d / 2 + M * 0.012, d / 2, 0, Math.PI * 2);
      x.fill();
      x.beginPath();
      x.arc(cx + d / 2, cy + d / 2, d / 2, 0, Math.PI * 2);
      x.clip();
      x.drawImage(por, cx, cy, d, d);
      x.restore();
    }
    const ty = wide ? top + (blockH - textH) / 2 : top + (por ? d + M * 0.07 : 0);
    clipHeadline(x, title, colX, ty, maxW, M * 0.5, z0, P.ink, e(endT + 0.35, 0.9), {
      acronym: true,
      lines: 3,
      under: P.under || CLIP_APRICOT,
    });
    const by = ty + th + M * 0.06;
    clipSlotDraw(x, { ...o, t }, { kind: "cta", at: endT + (o.feature ? 0 : 0.8), until: 1e9 }, colX, by, bz, P, maxW, false);
    // a short route with three stops, drawn under the button
    const lp = e(endT + 0.5, 1.2),
      ly = by + bt.h + M * 0.07,
      len = Math.min(W - colX - M * 0.08, M * 0.5);
    if (lp > 0.02) {
      x.save();
      x.strokeStyle = x.fillStyle = P.line;
      x.lineWidth = Math.max(3, M * 0.004);
      x.beginPath();
      x.moveTo(colX, ly);
      x.lineTo(colX + len * lp, ly);
      x.stroke();
      for (const stop of [0.02, 0.5, 1])
        if (lp >= stop) {
          x.beginPath();
          x.arc(colX + len * stop, ly, M * 0.009, 0, Math.PI * 2);
          x.fill();
        }
      x.restore();
    }
  }

  const CLIP_FEAT = {
    "9:16": {
      vid: "tall",
      logo: [64, 236, 44],
      title: [64, 312, 830, 300, 70, 3],
      by: 32,
      byGap: 22,
      cap: [472, 1440, 56, 816],
      list: null,
      btn: [0, 30, 42, "block"],
    },
    "1:1": {
      vid: "square",
      logo: [56, 58, 38],
      title: [56, 138, 720, 120, 52, 2],
      by: 28,
      byGap: 14,
      cap: [540, 950, 46, 960],
      list: null,
      btn: [0, 20, 30, "block"],
      vidShift: 70,
    },
    "16:9": {
      vid: "side",
      video: { x: 700, y: 0, w: 1220, h: 1080 },
      logo: [96, 84, 44],
      title: [96, 200, 540, 300, 64, 3],
      by: 30,
      byGap: 30,
      cap: [1310, 900, 46, 1060],
      list: [96, 0, 31, 540],
      btn: [96, 860, 38],
    },
  };

  function clipRGB(hex) {
    const n = parseInt(String(hex).slice(1), 16);
    return `${(n >> 16) & 255},${(n >> 8) & 255},${n & 255}`;
  }

  function clipCaptionPill(x, o, cx, Y, z, maxW) {
    const all = o.phrases && o.phrases.length ? clipEdited(o.phrases) : clipPhrases(o.cues),
      pi = all.findIndex((p) => o.vt >= p.a - 0.05 && o.vt < p.end),
      ph = all[pi];
    if (!ph) return;
    const prev = all[pi - 1],
      joined = prev && ph.a - prev.end < 0.15;
    const font = (zz) => `700 ${zz}px ${BRAND.fonts.body}`;
    let zz = z,
      ws,
      sp,
      tw;
    for (;;) {
      x.font = font(zz);
      ws = ph.words.map((w) => x.measureText(w).width);
      sp = x.measureText(" ").width;
      tw = ws.reduce((a, b) => a + b, 0) + sp * (ws.length - 1);
      if (tw + zz * 1.1 <= maxW || zz <= z * 0.7) break;
      zz = Math.round(zz * 0.94);
    }
    const pad = zz * 0.55,
      bw = tw + pad * 2,
      bh = zz * 1.6,
      bx = cx - bw / 2,
      p = joined ? 1 : ease((o.vt - ph.a + 0.05) / 0.12),
      yy = Y + (1 - p) * zz * 0.12;
    x.save();
    x.globalAlpha *= p;
    x.fillStyle = "rgba(18,51,42,.92)";
    x.beginPath();
    x.roundRect(bx, yy, bw, bh, zz * 0.32);
    x.fill();
    x.font = font(zz);
    x.textBaseline = "top";
    let xx = bx + pad;
    ph.words.forEach((w, i) => {
      x.fillStyle = i === ph.key ? CLIP_APRICOT : "#FFFFFF";
      x.fillText(w, xx, yy + zz * 0.3);
      xx += ws[i] + sp;
    });
    x.restore();
  }

  function clipButton(x, o, X, Y, z) {
    const label = (o.cta || CTA) + "  →";
    x.save();
    x.font = `700 ${z}px ${BRAND.fonts.body}`;
    const w = x.measureText(label).width + z * 1.6,
      h = z * 2.1;
    x.fillStyle = CLIP_APRICOT;
    x.beginPath();
    x.roundRect(X, Y, w, h, h / 2);
    x.fill();
    x.fillStyle = CLIP_PINE;
    x.textBaseline = "middle";
    x.fillText(label, X + z * 0.8, Y + h / 2 + z * 0.04);
    x.restore();
    return { w, h };
  }

  function clipChecklist(x, o, P, X, Y, z, maxW) {
    const items = (o.beats || []).slice(0, 4);
    if (!items.length) return 0;
    const { t, intro } = o;
    let cur = -1;
    items.forEach((b, i) => {
      if (t >= intro + b.at) cur = i;
    });
    const a0 = x.globalAlpha;
    x.save();
    x.font = `700 ${z}px ${BRAND.fonts.body}`;
    const longest = Math.max(...items.map((b) => x.measureText(b.text).width));
    if (longest + z * 1.6 > maxW) z = Math.max(z * 0.75, (z * (maxW - z * 1.6)) / longest);
    const rh = z * 1.75,
      r = z * 0.5;
    x.textBaseline = "middle";
    items.forEach((b, i) => {
      const cy = Y + i * rh + rh / 2,
        cx = X + r,
        on = i <= cur ? ease((t - (intro + b.at)) / 0.3) : 0,
        done = i < cur;
      x.strokeStyle = P.ink;
      x.globalAlpha = a0 * (0.7 * (1 - on) + on);
      x.lineWidth = z * 0.09;
      x.beginPath();
      x.arc(cx, cy, r * 0.92, 0, Math.PI * 2);
      x.stroke();
      x.globalAlpha = a0;
      if (done) {
        x.fillStyle = P.ink;
        x.beginPath();
        x.arc(cx, cy, r, 0, Math.PI * 2);
        x.fill();
        x.strokeStyle = P.ground;
        x.lineWidth = z * 0.12;
        x.lineCap = "round";
        x.lineJoin = "round";
        x.beginPath();
        x.moveTo(cx - r * 0.45, cy + r * 0.02);
        x.lineTo(cx - r * 0.1, cy + r * 0.38);
        x.lineTo(cx + r * 0.5, cy - r * 0.35);
        x.stroke();
      } else if (i === cur) {
        x.save();
        x.globalAlpha = a0 * on;
        x.fillStyle = CLIP_APRICOT;
        x.beginPath();
        x.arc(cx, cy, r * (0.6 + 0.4 * on), 0, Math.PI * 2);
        x.fill();
        x.strokeStyle = P.ink;
        x.lineWidth = z * 0.1;
        x.stroke();
        x.restore();
      }
      x.font = `${i === cur ? 700 : 600} ${z}px ${BRAND.fonts.body}`;
      x.fillStyle = P.ink;
      x.globalAlpha = a0 * (i === cur ? 1 : done ? 0.88 : 0.74);
      x.fillText(b.text, X + r * 2 + z * 0.55, cy + z * 0.04);
      x.globalAlpha = a0;
    });
    x.restore();
    return items.length * rh;
  }

  function clipSpeakerBand(x, o, W, dy, dh) {
    const v = o.video,
      vw = v && (v.videoWidth || v.width),
      vh = v && (v.videoHeight || v.height);
    if (!vw) {
      x.fillStyle = "#2C5F4E";
      x.fillRect(0, dy, W, dh);
      return;
    }
    const c = o.crop || { x: 0, y: 0, w: 1, h: 1 },
      sx = c.x * vw,
      sy = c.y * vh,
      sw = c.w * vw,
      sh = c.h * vh;
    let h = dh,
      w = (h * sw) / sh;
    if (w < W) {
      w = W;
      h = (w * sh) / sw;
    }
    x.drawImage(v, sx, sy, sw, sh, (W - w) / 2, dy + (dh - h) / 2, w, h);
  }

  function drawClipFeature(x, o) {
    const { W, H, fmt, t, intro, dur } = o,
      L = CLIP_FEAT[fmt] || CLIP_FEAT["1:1"],
      P = CLIP_GROUNDS[o.ground] || CLIP_GROUNDS.pine,
      endT = intro + dur;
    const e = (s2, d) => ease((t - s2) / d),
      fin = e(endT, 0.6),
      rgb = clipRGB(P.ground);
    const topFade = (y0, y1) => {
      const g = x.createLinearGradient(0, y0, 0, y1);
      g.addColorStop(0, `rgba(${rgb},1)`);
      g.addColorStop(0.5, `rgba(${rgb},.82)`);
      g.addColorStop(1, `rgba(${rgb},0)`);
      x.fillStyle = g;
      x.fillRect(0, y0, W, y1 - y0);
    };
    const vfade = (y0, y1, a0, a1) => {
      const g = x.createLinearGradient(0, y0, 0, y1);
      g.addColorStop(0, `rgba(${rgb},${a0})`);
      g.addColorStop(1, `rgba(${rgb},${a1})`);
      x.fillStyle = g;
      x.fillRect(0, Math.min(y0, y1), W, Math.abs(y1 - y0));
    };
    clipPortrait(o);
    x.save();
    x.textBaseline = "top";
    x.fillStyle = P.ground;
    x.fillRect(0, 0, W, H);
    if (L.vid === "tall") {
      const dy = 250,
        dh = 1440;
      x.save();
      x.beginPath();
      x.rect(0, dy, W, dh);
      x.clip();
      clipSpeakerBand(x, o, W, dy, dh);
      x.restore();
      topFade(dy, dy + 520);
      vfade(1420, dy + dh, 0, 1);
    } else if (L.vid === "square") {
      const v = o.video,
        c = o.crop || { w: 1, h: 1 },
        ar = v && (v.videoWidth || v.width) ? (c.h * (v.videoHeight || v.height)) / (c.w * (v.videoWidth || v.width)) : 0.9,
        dh = Math.max(W * ar, H * 0.85);
      x.save();
      x.beginPath();
      x.rect(0, 0, W, H);
      x.clip();
      clipSpeakerBand(x, o, W, H - dh + 60 + (L.vidShift || 0), dh);
      x.restore();
      topFade(0, 470);
      vfade(780, H, 0, 0.8);
    } else {
      const R = L.video;
      x.save();
      x.beginPath();
      x.rect(R.x, R.y, R.w, R.h);
      x.clip();
      x.translate(R.x, R.y);
      clipFaceCam(x, o, R.w, R.h, R.w / 2, 0, 1);
      x.restore();
      const g = x.createLinearGradient(R.x, 0, R.x + 170, 0);
      g.addColorStop(0, `rgba(${rgb},1)`);
      g.addColorStop(1, `rgba(${rgb},0)`);
      x.fillStyle = g;
      x.fillRect(R.x, 0, 170, H);
      const g2 = x.createLinearGradient(0, 760, 0, H);
      g2.addColorStop(0, "rgba(18,51,42,0)");
      g2.addColorStop(1, "rgba(18,51,42,.55)");
      x.fillStyle = g2;
      x.fillRect(R.x, 760, R.w, H - 760);
    }
    if (fin < 1) {
      x.save();
      const [tx, ty, tw0, th, tz, tl] = L.title,
        head = o.hook || o.title || "",
        sents = head.split(/(?<=[?.!])\s+/);
      let tw = tw0;
      x.save();
      x.font = HF(tz);
      const spw = x.measureText(" ").width,
        wds = head
          .split(/\s+/)
          .filter(Boolean)
          .map((w) => x.measureText(w).width);
      const nLines = (w) => {
        let n = 1,
          lw = 0;
        wds.forEach((ww, i) => {
          if (i && lw + spw + ww > w) {
            n++;
            lw = ww;
          } else lw += (i ? spw : 0) + ww;
        });
        return n;
      };
      if (sents.length === 2 && tl >= 2) {
        const need = Math.max(...sents.map((q) => x.measureText(q).width)) + tz * 0.3;
        if (need <= tw0) tw = need;
      } else {
        const n0 = nLines(tw0);
        if (n0 > 1 && n0 <= tl) {
          let lo = tw0 * 0.4,
            hi = tw0;
          for (let k = 0; k < 18; k++) {
            const mid = (lo + hi) / 2;
            if (nLines(mid) > n0) lo = mid;
            else hi = mid;
          }
          tw = hi + 2;
        }
      }
      x.restore();
      const hh = clipHeadline(x, head, tx, ty, tw, th, tz, P.ink, Math.max(0.999, e(0, 0.3)), { lines: tl });
      let by = ty + hh;
      if (L.by && o.speaker) {
        x.save();
        x.fillStyle = P.sub;
        x.globalAlpha *= 0.92;
        x.font = `600 ${L.by}px ${BRAND.fonts.body}`;
        x.fillText(`${o.speaker} · ${o.role || "Northwind webinars"}`, tx, by + L.byGap);
        x.restore();
        by += L.byGap + L.by * 1.4;
      }
      if (L.list) {
        x.save();
        clipChecklist(x, o, P, L.list[0], L.list[1] || by + L.list[2] * 1.6, L.list[2], L.list[3]);
        x.restore();
      }
      if (t >= intro && t < endT + 0.6) clipCaptionPill(x, o, L.cap[0], L.cap[1], L.cap[2], L.cap[3]);
      if (t < endT) {
        x.save();
        let bx = L.btn[0],
          bty = L.btn[1];
        if (L.btn[3] === "block") {
          bx = tx;
          bty = by + L.btn[1];
        }
        if (L.btn[3] === "right") {
          x.save();
          x.font = `700 ${L.btn[2]}px ${BRAND.fonts.body}`;
          bx -= x.measureText((o.cta || CTA) + "  →").width + L.btn[2] * 1.6;
          x.restore();
        }
        clipButton(x, o, bx, bty, L.btn[2]);
        x.restore();
      }
      x.restore();
    }
    x.restore();
    if (fin > 0) {
      x.save();
      x.globalAlpha = fin;
      x.fillStyle = P.ground;
      x.fillRect(0, 0, W, H);
      x.restore();
    }
    {
      const [lx, ly, lh] = L.logo;
      drawLogo0(x, P.logo, lx, ly, lh);
    }
    clipEndCard(x, { ...o, feature: true }, { ...P, btn: CLIP_APRICOT, btnInk: CLIP_PINE }, fin);
  }

  function cover(ctx, o) {
    const r = withDefaults(o),
      vt = r.vt != null ? r.vt : r.dur * 0.35,
      f = { ...r, vt, t: r.intro + vt, cues: [], phrases: [] };

    if (r.template === "audiogram" && r.hook) {
      const ws = String(r.hook).split(/\s+/);
      f.phrases = [{ a: -1, b: 1e9, text: r.hook, key: ws.length - 1 }];
      f.hook =
        String(r.campaign || "")
          .split(":")
          .pop()
          .trim() ||
        r.title ||
        "";
    }
    return draw(ctx, f);
  }

  function withDefaults(o) {
    const fmt = o.fmt || "9:16",
      wh = CLIP_FORMATS[fmt] || CLIP_FORMATS["9:16"];
    const r = { intro: 0, dur: 0, vt: 0, cues: [], beats: [], cta: CTA, ...o, fmt };
    if (!r.W || !r.H) {
      r.W = wh[0];
      r.H = wh[1];
    }
    if (r.t == null) r.t = r.intro + r.vt;
    return r;
  }

  var TPL_C = {
    pine: CLIP_PINE,
    forest: CLIP_FOREST,
    chalk: "#F3F6F1",
    fern: CLIP_FERN,
    mist: "#F7F9F6",
    blue: CLIP_LEAF,
    apricot: CLIP_APRICOT,
    lilac: "#E7C8DD",
    ink: "#22302B",
    white: "#FFFFFF",
  };

  var TPL_F = (w, z) => `${w} ${z}px ${BRAND.fonts.body}`;

  function tplWrap(x, text, maxW) {
    const ws = String(text).split(/\s+/).filter(Boolean),
      out = [];
    let line = "";
    for (const w of ws) {
      const t = line ? line + " " + w : w;
      if (line && x.measureText(t).width > maxW) {
        out.push(line);
        line = w;
      } else line = t;
    }
    if (line) out.push(line);
    return out;
  }

  function tplText(x, text, X, Y, maxW, font, lh, color, maxLines, align) {
    x.save();
    x.font = font;
    x.fillStyle = color;
    x.textBaseline = "top";
    x.textAlign = align || "left";
    let ls = tplWrap(x, text, maxW);
    if (maxLines && ls.length > maxLines) ls = ls.slice(0, maxLines);
    ls.forEach((l, i) => x.fillText(l, X, Y + i * lh));
    x.restore();
    return ls.length * lh;
  }

  function tplPath(x, shape, X, Y, w, h, r) {
    x.beginPath();
    if (shape === "circle") x.arc(X + w / 2, Y + h / 2, Math.min(w, h) / 2, 0, Math.PI * 2);
    else if (shape === "arch") {
      const rr = w / 2;
      x.moveTo(X, Y + h);
      x.lineTo(X, Y + rr);
      x.arc(X + rr, Y + rr, rr, Math.PI, 0);
      x.lineTo(X + w, Y + h);
      x.closePath();
    } else x.roundRect(X, Y, w, h, r || 0);
  }

  function tplSpk(x, o, X, Y, w, h, shape, r, bias) {
    const v = o.video,
      vw = v && (v.videoWidth || v.width),
      vh = v && (v.videoHeight || v.height);
    x.save();
    tplPath(x, shape, X, Y, w, h, r);
    x.clip();
    if (!vw) {
      x.fillStyle = "#2C5F4E";
      x.fillRect(X, Y, w, h);
      x.restore();
      return;
    }
    const c = o.crop || { x: 0, y: 0, w: 1, h: 1 },
      sx = c.x * vw,
      sy = c.y * vh,
      sw = c.w * vw,
      sh = c.h * vh,
      k = Math.max(w / sw, h / sh),
      dw = sw * k,
      dh = sh * k;
    x.drawImage(v, sx, sy, sw, sh, X + (w - dw) / 2, Y + (h - dh) * (bias == null ? 0.3 : bias), dw, dh);
    x.restore();
  }

  function tplFaceCard(x, o, X, Y, w, h, r, capY) {
    const v = o.video,
      vw = VW(v),
      vh = VH(v);
    x.save();
    tplPath(x, "rect", X, Y, w, h, r);
    x.clip();
    if (!vw) {
      x.fillStyle = "#2C5F4E";
      x.fillRect(X, Y, w, h);
      x.restore();
      return capY;
    }
    const c = o.crop || { x: 0, y: 0, w: 1, h: 1 },
      F = o.face || CLIP_FACE,
      sx = c.x * vw,
      sy = c.y * vh,
      sw = c.w * vw,
      sh = c.h * vh,
      chin = Math.min(1, F.ey + F.h * 0.58),
      k0 = Math.max(w / sw, h / sh),
      lim = capY - 18 - Y;
    let k = k0,
      dh,
      dy;
    for (; ; k += k0 * 0.03) {
      dh = sh * k;
      dy = Math.max(h - dh, Math.min((h - dh) * 0.3, lim - chin * dh));
      if (
        dy + chin * dh <= lim ||
        k >= k0 * 1.4 ||
        F.h * dh > h * 0.62 ||
        (o.face && F.w * sw * (k + k0 * 0.03) > FACE_MAX(o.fmt) * Math.min(o.W, o.H))
      )
        break;
    }
    const dw = sw * k,
      dx = Math.min(0, Math.max(w - dw, w / 2 - F.cx * dw));
    x.drawImage(v, sx, sy, sw, sh, X + dx, Y + dy, dw, dh);
    x.restore();
    return Math.max(capY, Y + dy + chin * dh + 18);
  }

  const FACE_MAX = (fmt) => (fmt === "16:9" ? 0.46 : 0.42);

  function camBox(o) {
    const v = o.video,
      c = o.crop || { x: 0, y: 0, w: 1, h: 1 },
      vw = VW(v),
      vh = VH(v);
    return { v, F: o.face || CLIP_FACE, sx: c.x * vw, sy: c.y * vh, sw: c.w * vw, sh: c.h * vh };
  }

  function tplClose(o) {
    const { F, sw, sh } = camBox(o),
      L = CLIP_FEAT[o.fmt];
    if (!sw || !L || !(o.face && F.w)) return false;
    const { W, H } = o,
      R = L.video,
      big = (k) => F.w * sw * k > FACE_MAX(o.fmt) * Math.min(W, H) * 1.01;
    if (R) {
      const k = Math.max(R.w / sw, R.h / sh);
      return big(k * 1.035) || (F.ey + F.h * 0.54) * sh * k > L.cap[1] + 8;
    }
    const tall = L.vid === "tall",
      dh = tall ? 1440 : Math.max((W * sh) / sw, H * 0.85),
      dy = tall ? 250 : H - dh + 60 + (L.vidShift || 0),
      k = Math.max(W / sw, dh / sh);
    if (big(k)) return true;
    const cx = W / 2 + (F.cx - 0.5) * sw * k,
      half = (F.w * sw * k) / 2,
      top = dy + dh / 2 + (F.ey - F.h * 0.46 - 0.5) * sh * k,
      chin = top + F.h * sh * k;
    return cx - half < W * 0.02 || cx + half > W * 0.98 || chin > L.cap[1] + 8 || top < (tall ? 600 : 400);
  }

  function tplCloseCard(x, o, X, Y, w, h, r, capH, usual) {
    const { v, F, sx, sy, sw, sh } = camBox(o);
    if (!sw || !(o.face && F.w)) return 0;
    const max = FACE_MAX(o.fmt) * Math.min(o.W, o.H),
      fw = F.w * sw,
      fh = F.h * sh;
    if (fw * Math.max(w / sw, (usual || h) / sh) <= max) return 0;
    const gap = 24,
      H = h - capH - gap,
      s = Math.min(max / fw, (w * 0.7) / fw, (H * 0.82) / fh),
      cw = Math.min(w, sw * s),
      ch = Math.min(H, sh * s),
      cx = X + (w - cw) / 2,
      cy = usual ? Y : Y + (H - ch) / 2,
      dw = sw * s,
      dh = sh * s,
      lim = (a, lo, hi) => Math.max(lo, Math.min(hi, a));
    x.save();
    tplPath(x, "rect", cx, cy, cw, ch, r);
    x.clip();
    x.drawImage(
      v,
      sx,
      sy,
      sw,
      sh,
      lim(cx + cw / 2 - F.cx * dw, cx + cw - dw, cx),
      lim(cy + Math.min((ch - fh * s) * 0.45, ch * 0.16) - (F.ey - F.h * 0.46) * dh, cy + ch - dh, cy),
      dw,
      dh,
    );
    x.restore();
    return cy + ch + gap;
  }

  function tplBleed(x, o, bias) {
    const { W, H, fmt } = o;
    if (fmt === "9:16") {
      x.fillStyle = TPL_C.forest;
      x.fillRect(0, 0, W, H);
      tplSpk(x, o, 0, 250, W, 1440, "rect", 0, bias);
      tplFade(x, 0, 250, W, 360, TPL_C.forest, 1, 0);
      tplFade(x, 0, 1420, W, 270, TPL_C.forest, 0, 1);
      return W / 2;
    }
    const X0 = Math.round(W * (fmt === "16:9" ? 0.34 : 0.22));
    x.fillStyle = TPL_C.forest;
    x.fillRect(0, 0, W, H);
    tplSpk(x, o, X0, 0, W - X0, H, "rect", 0, bias);
    const g = x.createLinearGradient(X0, 0, X0 + 220, 0);
    g.addColorStop(0, tplRGBA(TPL_C.forest, 1));
    g.addColorStop(1, tplRGBA(TPL_C.forest, 0));
    x.fillStyle = g;
    x.fillRect(X0, 0, 220, H);
    return X0 + (W - X0) / 2 + 40;
  }

  function tplRGBA(hex, a) {
    const n = parseInt(hex.slice(1), 16);
    return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
  }

  function tplFade(x, X, Y, w, h, hex, a0, a1, horiz) {
    const g = horiz ? x.createLinearGradient(X, 0, X + w, 0) : x.createLinearGradient(0, Y, 0, Y + h);
    g.addColorStop(0, tplRGBA(hex, a0));
    g.addColorStop(1, tplRGBA(hex, a1));
    x.fillStyle = g;
    x.fillRect(X, Y, w, h);
  }

  function tplTop(x, W, h) {
    const g = x.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, tplRGBA(TPL_C.forest, 1));
    g.addColorStop(0.6, tplRGBA(TPL_C.forest, 0.86));
    g.addColorStop(1, tplRGBA(TPL_C.forest, 0));
    x.fillStyle = g;
    x.fillRect(0, 0, W, h);
  }

  function tplPhrase(o) {
    const all = o.phrases && o.phrases.length ? clipEdited(o.phrases) : clipPhrases(o.cues || []);
    return all.find((p) => o.vt >= p.a - 0.05 && o.vt < p.end);
  }

  function tplBeats(o) {
    const items = (o.beats || []).slice(0, 4).map((b, i) => (typeof b === "string" ? { at: i * 4, text: b } : b));
    let cur = -1;
    items.forEach((b, i) => {
      if (o.t >= (o.intro || 0) + b.at) cur = i;
    });
    return { items, cur: Math.max(0, cur) };
  }

  function tplCapBox(x, o, cx, Y, z, maxW, bg, fg, keyFg) {
    const ph = tplPhrase(o);
    if (!ph) return 0;
    x.save();
    x.font = TPL_F(700, z);
    x.textBaseline = "top";
    const ws = ph.words.map((w) => x.measureText(w).width),
      sp = x.measureText(" ").width;
    let tw = ws.reduce((a, b) => a + b, 0) + sp * (ws.length - 1);
    const k = Math.min(1, (maxW - z) / tw);
    if (k < 1) {
      z = Math.floor(z * k);
      x.font = TPL_F(700, z);
      tw *= k;
    }
    const pad = z * 0.55,
      bw = tw + pad * 2,
      bh = z * 1.6,
      bx = cx - bw / 2;
    if (bg) {
      x.fillStyle = bg;
      x.beginPath();
      x.roundRect(bx, Y, bw, bh, z * 0.32);
      x.fill();
    }
    let xx = bx + pad;
    ph.words.forEach((w, i) => {
      x.fillStyle = i === ph.key ? keyFg : fg;
      if (!bg) {
        x.shadowColor = "rgba(0,0,0,.55)";
        x.shadowBlur = z * 0.35;
      }
      x.fillText(w, xx, Y + z * 0.3);
      xx += x.measureText(w).width + x.measureText(" ").width;
    });
    x.restore();
    return bh;
  }

  function tplBtn(x, o, X, Y, z) {
    if (o.t >= (o.intro || 0) + (o.dur || 1e9)) return { w: 0, h: z * 2.1 };
    return clipButton(x, o, X, Y, z);
  }

  function tplLogo(x, kind, X, Y, h) {
    drawLogo0(x, kind, X, Y, h);
  }

  function tplByline(x, o, X, Y, z, color, maxW) {
    x.save();
    x.font = TPL_F(600, z);
    x.fillStyle = color;
    x.textBaseline = "top";
    const a = o.speaker || "Speaker",
      b = o.role || "Northwind webinars",
      one = `${a} · ${b}`,
      ls = maxW && x.measureText(one).width > maxW ? [a, b] : [one];
    ls.forEach((l, i) => {
      if (maxW && x.measureText(l).width > maxW) x.font = TPL_F(600, Math.floor((z * maxW) / x.measureText(l).width));
      x.fillText(l, X, Y + i * z * 1.35);
      x.font = TPL_F(600, z);
    });
    x.restore();
    return z * 1.4 + (ls.length - 1) * z * 1.35;
  }

  function tplTitle(x, o, X, Y, w, s, colors) {
    const { logo, ink, sub, under } = colors;
    tplLogo(x, logo, X, Y, s.logo);
    let y = Y + s.logo + s.gap;
    y += clipHeadline(x, o.hook, X, y, w, s.hz * s.lines * 1.25, s.hz, ink, 1, { lines: s.lines, under }) + s.gap * 0.6;
    if (s.by) y += tplByline(x, o, X, y, s.by, sub, w) + s.gap * 0.7;
    if (s.btn) {
      const b = tplBtn(x, o, X, y, s.btn);
      y += b.h;
    }
    return y;
  }

  function tplChapter(x, o, X, Y, s, numC, txtC, w) {
    const { items, cur } = tplBeats(o);
    if (!items.length) return 0;
    x.save();
    x.textBaseline = "top";
    x.font = HF(s * 1.5);
    x.fillStyle = numC;
    const num = String(cur + 1).padStart(2, "0");
    x.fillText(num, X, Y);
    const nw = x.measureText(num).width;
    x.font = TPL_F(600, s * 0.55);
    x.fillStyle = tplRGBA(txtC === "#FFFFFF" ? "#FFFFFF" : txtC, 0.7);
    x.fillText(`/ ${String(items.length).padStart(2, "0")}`, X + nw + s * 0.25, Y + s * 0.2);
    let tz = Math.min(s * 0.7, 40);
    for (; tz > 20; tz -= 2) {
      x.font = TPL_F(700, tz);
      const ls = tplWrap(x, items[cur].text, w - nw - s * 0.3);
      if (ls.length <= 3 && ls.every((l) => x.measureText(l).width <= w - nw - s * 0.3)) break;
    }
    const h = tplText(x, items[cur].text, X + nw + s * 0.3, Y + s * 0.75, w - nw - s * 0.3, TPL_F(700, tz), tz * 1.2, txtC, 3);
    x.restore();
    return Math.max(s * 1.6, s * 0.85 + h);
  }

  var TPLS = {};

  TPLS.feature = {
    name: "Feature",
    note: "Full-bleed speaker, words on pine fades and the button beside the title. The default.",
    draw: (x, o) => drawClipFeature(x, { ...o, ground: "pine", template: "feature" }),
  };

  TPLS.framed = {
    name: "Framed page",
    note: "Chalk page with a framed speaker card. Each key point arrives as a large numbered heading.",
    draw: (x, o) => {
      const { W, H, fmt } = o,
        tall = fmt === "9:16",
        wide = fmt === "16:9",
        C = TPL_C,
        G = CLIP_GROUNDS[o.ground] || CLIP_GROUNDS.chalk,
        dark = G.logo === "white",
        num = dark || (o.ground || "chalk") === "chalk" ? C.fern : C.pine;
      x.fillStyle = G.ground;
      x.fillRect(0, 0, W, H);
      const cols = { logo: G.logo, ink: G.ink, sub: G.sub, under: G.under };
      if (tall) {
        let y = tplTitle(x, o, 64, 236, 830, { logo: 42, gap: 28, hz: 64, lines: 2, by: 30, btn: 38 }, cols);
        y += 40;
        y += tplChapter(x, o, 64, y, 84, num, G.ink, 830) + 30;
        const near = tplCloseCard(x, o, 64, y, 952, 1600 - y, 40, 80, 1760 - y),
          cy = near || tplFaceCard(x, o, 64, y, 952, 1760 - y, 40, 1470);
        tplCapBox(x, o, 540, Math.min(cy, 1660), 50, 820, dark ? C.forest : C.pine, "#FFF", C.apricot);
      } else {
        const fx = wide ? 880 : 470,
          pw = W - fx - 56,
          px = o.flip ? 56 : fx,
          pad = (wide ? 96 : 56) + (o.flip ? W - fx - (wide ? 40 : 16) : 0),
          tw = fx - (wide ? 96 : 56) - 48;
        const near = tplCloseCard(x, o, px, 56, pw, H - 112, 36, wide ? 64 : 58),
          cy = near || tplFaceCard(x, o, px, 56, pw, H - 112, 36, H - (wide ? 200 : 170));
        let y = tplTitle(
          x,
          o,
          pad,
          wide ? 84 : 64,
          tw,
          { logo: wide ? 40 : 34, gap: wide ? 26 : 18, hz: wide ? 58 : 40, lines: 3, by: wide ? 26 : 22, btn: wide ? 34 : 26 },
          cols,
        );
        tplChapter(x, o, pad, y + (wide ? 50 : 30), wide ? 100 : 70, num, G.ink, tw);
        tplCapBox(
          x,
          o,
          px + pw / 2,
          near || Math.min(cy, H - (wide ? 134 : 126)),
          wide ? 40 : 36,
          W - fx - 120,
          dark ? C.forest : C.pine,
          "#FFF",
          C.apricot,
        );
      }
    },
  };

  TPLS.split = {
    name: "Split statement",
    note: "Speaker on one side, a pine panel on the other where each key point lands as a big statement. Good when the speaker walks through a list.",
    draw: (x, o) => {
      const { W, H, fmt } = o,
        tall = fmt === "9:16",
        C = TPL_C,
        { items, cur } = tplBeats(o);
      x.fillStyle = C.pine;
      x.fillRect(0, 0, W, H);
      if (tall) {
        tplSpk(x, o, 0, 450, W, 590, "rect", 0, 0.25);
        tplFade(x, 0, 449, W, 90, C.pine, 1, 0);
        tplFade(x, 0, 860, W, 181, C.pine, 0, 1);
        tplLogo(x, "white", 64, 236, 42);
        tplText(x, o.hook, 64, 302, 820, HF(52), 62, "#FFF", 2);
        tplCapBox(x, o, 472, 880, 48, 816, "rgba(18,51,42,.92)", "#FFF", C.apricot);
        x.fillStyle = C.fern;
        x.fillRect(64, 1100, 6, 260);
        let y = 1100;
        x.save();
        x.font = TPL_F(700, 30);
        x.fillStyle = C.fern;
        x.textBaseline = "top";
        x.fillText(`POINT ${cur + 1} OF ${items.length}`, 96, y);
        x.restore();
        y += 56;
        y += tplText(x, items[cur]?.text || "", 96, y, 800, HF(76), 86, "#FFF", 3);
        tplBtn(x, o, 96, Math.max(y + 40, 1400), 40);
      } else {
        const sw = fmt === "16:9" ? 1060 : 540;
        tplSpk(x, o, 0, 0, sw, H, "rect", 0, 0.3);
        tplFade(x, sw - 140, 0, 140, H, C.pine, 0, 1, true);
        const px = sw + (fmt === "16:9" ? 40 : 10),
          pw = W - px - 56,
          s = fmt === "16:9" ? 1 : 0.72;
        tplLogo(x, "white", px, 64, 38 * s + 4);
        tplText(x, o.hook, px, 64 + 70 * s, pw, HF(40 * s), 50 * s, tplRGBA("#FFFFFF", 0.85), 3);
        x.fillStyle = C.fern;
        x.fillRect(px, H * 0.42, 6, 220 * s);
        x.save();
        x.font = TPL_F(700, 26 * s);
        x.fillStyle = C.fern;
        x.textBaseline = "top";
        x.fillText(`POINT ${cur + 1} OF ${items.length}`, px + 30, H * 0.42);
        x.restore();
        const h = tplText(x, items[cur]?.text || "", px + 30, H * 0.42 + 50 * s, pw - 30, HF(70 * s), 80 * s, "#FFF", 3);
        tplBtn(x, o, px + 30, H * 0.42 + 80 * s + h, 34 * s + 2);
        tplCapBox(x, o, sw / 2, H - 160 * s - 20, 44 * s + 4, sw - 80, "rgba(18,51,42,.92)", "#FFF", C.apricot);
      }
    },
  };

  TPLS.lowerthird = {
    name: "Lower third",
    note: "Full-bleed speaker with a name bar and the current point as a tag above it.",
    draw: (x, o) => {
      const { W, H, fmt } = o,
        tall = fmt === "9:16",
        wide = fmt === "16:9",
        C = TPL_C,
        { items, cur } = tplBeats(o),
        s = tall ? 1 : wide ? 0.95 : 0.8;
      const SC = tplBleed(x, o, 0.32);
      tplTop(x, W, tall ? 760 : 240);
      const X = tall ? 64 : 56;
      tplTitle(
        x,
        o,
        X,
        tall ? 236 : 52,
        tall ? 830 : W * (fmt === "16:9" ? 0.3 : 0.5),
        { logo: 40 * s, gap: 22 * s, hz: 56 * s, lines: 3, by: 0, btn: 34 * s },
        { logo: "white", ink: "#FFF", sub: "#FFF" },
      );
      const ly = tall ? 1270 : H * 0.62,
        lw = tall ? 640 : W * (fmt === "16:9" ? 0.3 : 0.36);
      x.save();
      x.fillStyle = "#FFF";
      x.beginPath();
      x.roundRect(X, ly, lw, 112 * s, 14 * s);
      x.fill();
      x.fillStyle = C.fern;
      x.fillRect(X, ly, 12 * s, 112 * s);
      x.textBaseline = "top";
      x.font = TPL_F(800, 38 * s);
      x.fillStyle = C.pine;
      x.fillText(o.speaker || "", X + 36 * s, ly + 18 * s);
      x.font = TPL_F(600, 26 * s);
      x.fillStyle = C.ink;
      x.fillText(o.role || "Northwind webinars", X + 36 * s, ly + 66 * s);
      if (items.length) {
        x.font = TPL_F(700, 28 * s);
        const t = `${cur + 1}/${items.length}  ${items[cur].text}`,
          tw = x.measureText(t).width + 40 * s;
        x.fillStyle = C.pine;
        x.beginPath();
        x.roundRect(X, ly - 62 * s, tw, 52 * s, 10 * s);
        x.fill();
        x.fillStyle = "#FFF";
        x.fillText(t, X + 20 * s, ly - 50 * s);
      }
      x.restore();
      tplCapBox(
        x,
        o,
        tall ? 472 : SC,
        tall ? 1440 : H - 150 * s,
        52 * s,
        tall ? 816 : W * 0.5,
        "rgba(18,51,42,.92)",
        "#FFF",
        C.apricot,
      );
    },
  };

  TPLS.audiogram = {
    name: "Audiogram",
    note: "A round portrait with sound rings and the words in large type. Best for one strong quote, or when the picture is poor.",
    draw: (x, o) => {
      const { W, H, fmt } = o,
        tall = fmt === "9:16",
        C = TPL_C,
        { items, cur } = tplBeats(o);
      x.fillStyle = C.pine;
      x.fillRect(0, 0, W, H);
      const cx = tall ? W / 2 : fmt === "16:9" ? 520 : 300,
        cy = tall ? 960 : H / 2 + 30,
        d = tall ? 720 : fmt === "16:9" ? 600 : 400,
        ph = (o.t || 0) * 1.6;
      x.save();
      x.strokeStyle = tplRGBA(C.fern, 0.35);
      for (let i = 1; i <= 3; i++) {
        x.lineWidth = 3;
        x.globalAlpha = 0.9 - i * 0.22;
        x.beginPath();
        x.arc(cx, cy, d / 2 + i * 34 + Math.sin(ph + i) * 6, 0, Math.PI * 2);
        x.stroke();
      }
      x.restore();
      tplSpk(x, o, cx - d / 2, cy - d / 2, d, d, "circle", 0, 0.3);
      x.save();
      x.strokeStyle = C.fern;
      x.lineWidth = 8;
      x.beginPath();
      x.arc(cx, cy, d / 2, 0, Math.PI * 2);
      x.stroke();
      x.restore();
      const ph2 = tplPhrase(o),
        words = ph2 ? ph2.words : [],
        key = ph2 ? ph2.key : -1;
      if (tall) {
        tplTitle(
          x,
          o,
          64,
          236,
          830,
          { logo: 40, gap: 22, hz: 50, lines: 2, by: 0, btn: 34 },
          { logo: "white", ink: "#FFF", sub: "#FFF" },
        );
        x.save();
        x.textAlign = "center";
        x.font = TPL_F(800, 76);
        x.textBaseline = "top";
        const ls = tplWrap(x, words.join(" "), 820);
        let i0 = 0;
        ls.forEach((l, li) => {
          const ws = l.split(" ");
          let tot = x.measureText(l).width,
            xx = 472 - tot / 2;
          x.textAlign = "left";
          ws.forEach((w) => {
            x.fillStyle = i0 === key ? C.apricot : "#FFF";
            x.fillText(w, xx, 1410 + li * 90);
            xx += x.measureText(w + " ").width;
            i0++;
          });
        });
        x.restore();
      } else {
        const tx = cx + d / 2 + (fmt === "16:9" ? 110 : 60),
          tw = W - tx - 56,
          s = fmt === "16:9" ? 1 : 0.7;
        tplTitle(
          x,
          o,
          tx,
          64,
          tw,
          { logo: 38 * s + 4, gap: 20 * s, hz: 46 * s, lines: 2, by: 0, btn: 32 * s },
          { logo: "white", ink: "#FFF", sub: "#FFF" },
        );
        x.save();
        x.font = TPL_F(800, 72 * s);
        x.textBaseline = "top";
        const ls = tplWrap(x, words.join(" "), tw);
        let i0 = 0;
        ls.forEach((l, li) => {
          let xx = tx;
          l.split(" ").forEach((w) => {
            x.fillStyle = i0 === key ? C.apricot : "#FFF";
            x.fillText(w, xx, H * 0.5 + li * 86 * s);
            xx += x.measureText(w + " ").width;
            i0++;
          });
        });
        x.restore();
        if (items.length) {
          x.save();
          x.font = TPL_F(700, 26 * s);
          x.fillStyle = C.fern;
          x.textBaseline = "top";
          x.fillText(items[cur].text.toUpperCase(), tx, H * 0.5 - 50 * s);
          x.restore();
        }
      }
    },
  };

  const CLIP_SETLOOKS = [
    { ground: "pine" },
    { ground: "chalk", card: true, flip: true },
    { ground: "fern", card: true },
    { ground: "lilac", card: true, flip: true },
    { ground: "pine", card: true, flip: true },
    { ground: "chalk", card: true },
    { ground: "lilac", card: true },
  ];

  const clipLook = (i) => {
    const l = CLIP_SETLOOKS[(Number(i) || 0) % CLIP_SETLOOKS.length];
    return { ground: l.ground, card: !!l.card, flip: !!l.flip };
  };

  const clipPal = (o) => CLIP_GROUNDS[o.ground] || CLIP_GROUNDS.pine;

  const whLight = (o) => clipPal(o).logo !== "white";

  const CLIP_WHOLE = {
    duo: {
      name: "Two speakers",
      note: "Two people in conversation, both large, with the caption between or under them. The one talking gets a fern outline.",
    },
    panel: {
      name: "Panel",
      note: "Three or more speakers in a full-width grid, each centred on their face. The one talking gets a fern outline.",
    },
    slidecam: {
      name: "Slides and speaker",
      note: "The slide at full width so it can be read, with the person presenting it in their own picture.",
    },
    fullrec: {
      name: "Whole recording",
      note: "The full recording, uncropped. For screen shares, one room camera, or a clip that switches between views.",
    },
  };

  const whPeople = (o, max) => {
    const P = o.scene?.people || [],
      T = P.filter((p) => p.talks),
      L =
        o.template === "panel"
          ? P
          : o.template === "duo" && T.length < 2
            ? [...T, ...P.filter((p) => !p.talks)].slice(0, 2).sort((m, n) => P.indexOf(m) - P.indexOf(n))
            : T.length
              ? T
              : P;
    return L.slice(0, max);
  };

  function whFit(x, text, w, z, min, weight) {
    for (;;) {
      x.font = TPL_F(weight, z);
      if (x.measureText(text).width <= w || z <= min) return z;
      z -= 1;
    }
  }

  function whTitle(x, o, X, Y, w, s, dry) {
    x.save();
    if (dry) x.globalAlpha = 0;
    let y = Y;
    const pal = clipPal(o);
    tplLogo(x, pal.logo, X, y, s.logo);
    y += s.logo + s.gap;
    const hl = (ww) =>
        clipHeadline(x, o.hook || o.title || "", X, y, ww, s.hz * s.lines * 1.12, s.hz, pal.ink, 1, {
          lines: s.lines,
          under: pal.under,
        }),
      ga = x.globalAlpha;
    x.globalAlpha = 0;
    let hw = w;
    const full = hl(w);
    for (let t = w * 0.96; t > w * 0.55 && Math.abs(hl(t) - full) < 1; t -= w * 0.04) hw = t;
    x.globalAlpha = ga;
    y += hl(hw) + s.gap * 0.6;
    const names = (o.scene?.people || []).length
        ? whPeople(o, 9)
            .map((p) => p.name)
            .filter(Boolean)
        : [],
      who =
        names.length > 3
          ? ""
          : names.length > 1
            ? names.slice(0, -1).join(", ") + " and " + names[names.length - 1]
            : names[0] || (o.template === "fullrec" ? "" : o.speaker || "");
    const role = o.role || "Northwind webinars",
      one = [who, role].filter(Boolean).join(" · ");
    x.font = TPL_F(600, s.by);
    const rows = who && x.measureText(one).width > w ? [who, role] : [one];
    x.textBaseline = "top";
    x.fillStyle = pal.sub;
    rows.forEach((r) => {
      const z = whFit(x, r, w, s.by, s.by * 0.75, 600);
      x.fillText(r, X, y);
      y += z * 1.35;
    });
    y += s.gap * 0.55;
    y += dry ? s.btn * 2.1 : tplBtn(x, o, X, y, s.btn).h;
    x.restore();
    return y;
  }

  function whPerson(x, o, p, X, Y, w, h, r, fy, tag) {
    const v = o.video,
      vw = v && (v.videoWidth || v.width),
      vh = v && (v.videoHeight || v.height);
    x.save();
    x.beginPath();
    x.roundRect(X, Y, w, h, r || 0);
    x.clip();
    if (!vw) {
      x.fillStyle = "#2C5F4E";
      x.fillRect(X, Y, w, h);
    } else {
      const b = p.box,
        f = p.face || { x: b.x + b.w * 0.35, y: b.y + b.h * 0.2, w: b.w * 0.3, h: b.h * 0.5 },
        sw = b.w * vw,
        sh = b.h * vh,
        base = Math.max(w / sw, h / sh),
        k = Math.max(base, Math.min(base * 1.4, (w * 0.3) / (f.w * vw), (h * 0.62) / (f.h * vh))),
        dw = sw * k,
        dh = sh * k,
        fx = (f.x + f.w / 2 - b.x) * vw * k,
        fc = (f.y + f.h / 2 - b.y) * vh * k,
        dx = Math.min(0, Math.max(w - dw, w / 2 - fx)),
        dy = Math.min(0, Math.max(h - dh, Math.max(fy, Math.min(h * 0.6, (f.h * vh * k) / 2 + h * 0.04)) - fc));
      x.drawImage(v, b.x * vw, b.y * vh, sw, sh, X + dx, Y + dy, dw, dh);
      if (p.label && p.name) {
        const l = p.label,
          lx = Math.max(0, dx + (l.x - b.x) * vw * k - 4),
          ly = dy + (l.y - b.y) * vh * k - 4,
          lr = dx + (l.x + l.w - b.x) * vw * k + 4,
          lh = l.h * vh * k + 8;
        if (lr > 8 && ly < h) {
          x.fillStyle = TPL_C.pine;
          const z = whFit(x, p.name, Math.max(1, lr - lx) * 0.82, Math.min(lh * 0.55, Math.min(o.W, o.H) * 0.032), 17, 700);
          x.font = TPL_F(700, z);
          const tw = x.measureText(p.name).width + z * 1.2;
          x.beginPath();
          x.roundRect(X + lx, Y + ly, Math.max(lr - lx, tw), Math.min(lh, h - ly), [0, z * 0.35, z * 0.35, 0]);
          x.fill();
          x.fillStyle = "#FFFFFF";
          x.textBaseline = "middle";
          x.fillText(p.name, X + lx + z * 0.6, Y + ly + Math.min(lh, h - ly) / 2 + z * 0.04);
        }
      }
    }
    x.restore();
    const n = (o.scene?.people || []).indexOf(p),
      now = (o.off0 || 0) + (o.vt || 0),
      S = (o.scene?.talk || []).filter((q) => q.p === n),
      on = (o.scene?.people || []).length > 1 && S.some((q) => now >= q.a - 0.15 && now < q.b + 0.35);
    if (on) {
      const lw = Math.max(6, Math.min(o.W, o.H) * 0.008);
      x.save();
      x.strokeStyle = TPL_C.blue;
      x.lineWidth = lw;
      x.beginPath();
      x.roundRect(X + lw / 2, Y + lw / 2, w - lw, h - lw, Math.max(0, (r || 0) - lw / 2));
      x.stroke();
      x.restore();
    }
    if (tag && p.name && !p.label) {
      x.save();
      const z = whFit(x, p.name, w - tag * 2.6, tag, tag * 0.7, 700),
        tw = x.measureText(p.name).width,
        pad = z * 0.6,
        th = z * 1.7,
        tx = X + z * 0.8,
        ty = Y + h - th - z * 0.8;
      x.fillStyle = TPL_C.pine;
      x.beginPath();
      x.roundRect(tx, ty, tw + pad * 2, th, z * 0.35);
      x.fill();
      x.fillStyle = "#FFFFFF";
      x.textBaseline = "middle";
      x.fillText(p.name, tx + pad, ty + th / 2 + z * 0.04);
      x.restore();
    }
  }

  function whPicture(x, o, b, X, Y, w, h, r) {
    const v = o.video,
      vw = (v && (v.videoWidth || v.width)) || 1920,
      vh = (v && (v.videoHeight || v.height)) || 1080;
    b = b || { x: 0, y: 0, w: 1, h: 1 };
    const k = Math.min(w / (b.w * vw), h / (b.h * vh)),
      dw = b.w * vw * k,
      dh = b.h * vh * k,
      dx = X + (w - dw) / 2;
    x.save();
    x.beginPath();
    x.roundRect(dx, Y, dw, dh, r || 0);
    x.clip();
    if (v && (v.videoWidth || v.width)) x.drawImage(v, b.x * vw, b.y * vh, b.w * vw, b.h * vh, dx, Y, dw, dh);
    else {
      x.fillStyle = "#2C5F4E";
      x.fillRect(dx, Y, dw, dh);
    }
    x.restore();
    return { x: dx, y: Y, w: dw, h: dh };
  }

  const whCamH = (o, P, w, max) =>
    P.some((p) => p.label) ? Math.min(max, ...P.map((p) => Math.max(whH(o, p.box, w, max), w * 0.62))) : max;

  const whH = (o, b, w, max) => {
    const v = o.video,
      vw = (v && (v.videoWidth || v.width)) || 1920,
      vh = (v && (v.videoHeight || v.height)) || 1080;
    b = b || { w: 1, h: 1 };
    return Math.min(max, (w * (b.h * vh)) / (b.w * vw));
  };

  const whCap = (x, o, cx, Y, z, w) => {
    if (!(o.scene?.burned && o.template === "fullrec"))
      tplCapBox(x, o, cx, Y, z, w, whLight(o) ? TPL_C.pine : TPL_C.forest, "#FFFFFF", TPL_C.apricot);
  };

  const WH_T = {
    tall: { logo: 44, gap: 26, hz: 62, lines: 2, by: 30, btn: 36 },
    sq: { logo: 38, gap: 18, hz: 46, lines: 2, by: 25, btn: 27 },
    wide: { logo: 44, gap: 30, hz: 62, lines: 4, by: 28, btn: 34 },
  };

  function whSide(x, o, X, w, s) {
    const b = whTitle(x, o, X, 0, w, s, true);
    whTitle(x, o, X, Math.max(64, (o.H - b) / 2), w, s);
  }

  function whGrid(x, o, P, X, Y, w, h, cols, g, tag, fy, r = 0) {
    const rows = [],
      first = P.length % cols;
    let i = 0;
    if (first) {
      rows.push(P.slice(0, first));
      i = first;
    }
    for (; i < P.length; i += cols) rows.push(P.slice(i, i + cols));
    const rh = (h - g * (rows.length - 1)) / rows.length;
    rows.forEach((R, j) => {
      const cw = (w - g * (R.length - 1)) / R.length;
      R.forEach((p, k) => whPerson(x, o, p, X + k * (cw + g), Y + j * (rh + g), cw, rh, r, rh * fy, tag));
    });
  }

  const whBg = (x, o) => {
    x.fillStyle = clipPal(o).ground;
    x.fillRect(0, 0, o.W, o.H);
  };

  const whCols = (o, m, tw) => {
    const X0 = tw + 150;
    return o.flip ? { tx: o.W - 70 - tw, px: m, pw: o.W - X0 - m } : { tx: 80, px: X0, pw: o.W - X0 - m };
  };

  CLIP_WHOLE.duo.draw = (x, o) => {
    const { W, H, fmt } = o,
      P = whPeople(o, 2),
      C = o.card,
      r = C ? 28 : 0,
      g = C ? 20 : 8;
    whBg(x, o);
    const v = o.video,
      near = P.every(
        (p) => (p.box.w * (v?.videoWidth || v?.width || 1920)) / (p.box.h * (v?.videoHeight || v?.height || 1080)) < 1.35,
      );

    if (fmt === "9:16" && near) {
      const m = C ? 40 : 0,
        t = whTitle(x, o, 64, 236, 836, WH_T.tall) + 26,
        w = (W - m * 2 - g) / 2,
        y = t + 112,
        b = 1720;
      whCap(x, o, W / 2, t, 52, 900);
      P.forEach((p, i) => whPerson(x, o, p, m + i * (w + g), y, w, b - y, r, (1720 - y) * 0.42, 28));
    } else if (fmt === "9:16") {
      const m = C ? 40 : 0,
        w = W - m * 2,
        t = whTitle(x, o, 64, 236, 836, WH_T.tall) + 34,
        cap = 122,
        h1 = Math.round((W * 1.72 - t - cap) * 0.5);
      whPerson(x, o, P[0], m, t, w, h1, r, h1 * 0.46, 30);
      whCap(x, o, W / 2, t + h1 + 19, 52, 900);
      const y2 = t + h1 + cap,
        h2 = H - y2 - m;
      if (P[1]) whPerson(x, o, P[1], m, y2, w, h2, r, Math.min(h2 * 0.44, 1570 - y2 - 150), 30);
    } else if (fmt === "16:9") {
      const m = C ? 40 : 0,
        k = whCols(o, m, 500),
        w = (k.pw - g) / 2;
      whSide(x, o, k.tx, 500, WH_T.wide);
      P.forEach((p, i) => whPerson(x, o, p, k.px + i * (w + g), m, w, 924 - m, r, 400 - m / 2, 30));
      whCap(x, o, k.px + k.pw / 2, 954, 50, k.pw - 60);
    } else {
      const m = C ? 40 : 0,
        w = (W - m * 2 - g) / 2,
        th = whTitle(x, o, 56, 0, 968, WH_T.sq, true),
        up = o.flip,
        y = up ? m : whTitle(x, o, 56, 52, 968, WH_T.sq) + 24,
        b = up ? H - 48 - th - 100 : 946;
      P.forEach((p, i) => whPerson(x, o, p, m + i * (w + g), y, w, b - y, r, (b - y) * 0.46, 26));
      whCap(x, o, W / 2, up ? b + 12 : 970, up ? 44 : 48, 980);
      if (up) whTitle(x, o, 56, H - 48 - th, 968, WH_T.sq);
    }
  };

  CLIP_WHOLE.panel.draw = (x, o) => {
    const { W, H, fmt } = o,
      P = whPeople(o, 9),
      n = P.length,
      C = o.card,
      r = C ? 24 : 0,
      g = C ? 18 : 8,
      m = C ? 40 : 0;
    whBg(x, o);
    if (fmt === "9:16") {
      const t = whTitle(x, o, 64, 236, 836, WH_T.tall) + 26;
      whCap(x, o, W / 2, t, 52, 900);
      const y = t + 110;
      whGrid(x, o, P, m, y, W - m * 2, (n > 4 ? 1580 : H - m) - y, n > 6 ? 3 : 2, g, 26, n > 4 ? 0.46 : 0.4, r);
    } else if (fmt === "16:9") {
      const k = whCols(o, m, 500);
      whSide(x, o, k.tx, 500, WH_T.wide);
      whGrid(x, o, P, k.px, m, k.pw, 924 - m, n > 4 ? 3 : 2, g + 2, 26, 0.46, r);
      whCap(x, o, k.px + k.pw / 2, 954, 50, k.pw - 60);
    } else {
      const th = whTitle(x, o, 56, 0, 968, WH_T.sq, true),
        up = o.flip,
        y = up ? m : whTitle(x, o, 56, 52, 968, WH_T.sq) + 24,
        b = up ? H - 48 - th - 100 : 946;
      whGrid(x, o, P, m, y, W - m * 2, b - y, n > 4 ? 3 : 2, g, 22, 0.46, r);
      whCap(x, o, W / 2, up ? b + 12 : 970, up ? 44 : 48, 980);
      if (up) whTitle(x, o, 56, H - 48 - th, 968, WH_T.sq);
    }
  };

  CLIP_WHOLE.slidecam.draw = (x, o) => {
    const { W, H, fmt } = o,
      sl = o.scene?.slide,
      C = o.card;
    whBg(x, o);
    if (fmt === "9:16") {
      const m = C ? 40 : 0,
        P = whPeople(o, 3),
        t = whTitle(x, o, 64, 236, 836, { ...WH_T.tall, hz: 54, gap: 22, btn: 34 }) + 30,
        sh = whH(o, sl, W - m * 2, 620);
      whPicture(x, o, sl, m, t, W - m * 2, sh, C ? 24 : 0);
      whCap(x, o, W / 2, t + sh + 20, 52, 900);
      const y = t + sh + 124,
        n = P.length,
        lab = P.some((p) => p.label),
        w = n === 1 ? (lab ? 900 : C ? W - m * 2 : 640) : (952 - 12 * (n - 1)) / n,
        X0 = (W - (w * n + 12 * (n - 1))) / 2,
        ch = whCamH(o, P, w, n === 1 ? H + 30 - y : Math.min(H + 30 - y, w * 1.2));
      P.forEach((p, i) =>
        whPerson(x, o, p, X0 + i * (w + 12), y, w, ch, 28, n === 1 ? Math.min(ch * 0.45, 1570 - y - 120) : ch * 0.45, 0),
      );
    } else if (fmt === "16:9") {
      const P = whPeople(o, 2),
        sw = 1260,
        sh = whH(o, sl, sw, 740),
        y0 = (H - sh - 118) / 2,
        w = 484,
        sx = o.flip ? W - 64 - sw : 64,
        X = o.flip ? 64 : 1372,
        n = P.length,
        stack = n > 1 && P.some((p) => p.label),
        pw = stack ? w : (w - 10 * (n - 1)) / n,
        ch = stack ? 238 : whCamH(o, P, pw, 372),
        ph = stack ? ch * n + 10 * (n - 1) : ch,
        s = { ...WH_T.wide, hz: 50, lines: 3, gap: 24, by: 25, btn: 31 };
      whPicture(x, o, sl, sx, y0, sw, sh, 16);
      whCap(x, o, sx + sw / 2, y0 + sh + 30, 50, sw);
      const b = whTitle(x, o, X, 0, w, s, true),
        top = Math.max(48, (H - ph - 34 - b) / 2);
      P.forEach((p, i) =>
        whPerson(
          x,
          o,
          p,
          X + (stack ? 0 : i * (pw + 10)),
          top + (stack ? i * (ch + 10) : 0),
          pw,
          ch,
          16,
          ch * 0.46,
          n > 1 ? 22 : 0,
        ),
      );
      whTitle(x, o, X, top + ph + 34, w, s);
    } else {
      const m = C ? 40 : 0,
        P = whPeople(o, 2),
        n = P.length,
        w = n > 1 || P.some((p) => p.label) ? 420 : 320,
        t = whTitle(x, o, o.flip ? 56 + w + 40 : 56, 52, W - w - 56 - 56 - 32, WH_T.sq),
        bt = Math.max(t, 330),
        pw = (w - 8 * (n - 1)) / n,
        ch = whCamH(o, P, pw, bt - 52),
        cx = o.flip ? 56 : W - 56 - w;
      P.forEach((p, i) => whPerson(x, o, p, cx + i * (pw + 8), 52 + (bt - 52 - ch) / 2, pw, ch, 16, ch * 0.46, 0));
      const y = bt + 24,
        sh = whH(o, sl, W - m * 2, 950 - y);
      whPicture(x, o, sl, m, y, W - m * 2, sh, C ? 20 : 0);
      whCap(x, o, W / 2, Math.min(972, y + sh + 22), 48, 980);
    }
  };

  CLIP_WHOLE.fullrec.draw = (x, o) => {
    const { W, H, fmt } = o,
      C = o.card,
      r = C ? 24 : 0,
      m = C ? 40 : 0,
      src = o.scene?.type === "slides" && !(o.scene.people || []).length ? o.scene.slide : null;
    whBg(x, o);
    if (fmt === "9:16") {
      const s = { ...WH_T.tall, hz: 76, lines: 3, gap: 30, by: 32, btn: 40 },
        sh = whH(o, src, W - m * 2, 720),
        th = whTitle(x, o, 64, 0, 836, s, true),
        y = 236 + Math.max(0, (1334 - th - 44 - sh - 130) / 2);
      if (o.flip) {
        whPicture(x, o, src, m, y, W - m * 2, sh, r);
        whCap(x, o, W / 2, y + sh + 30, 58, 900);
        whTitle(x, o, 64, y + sh + 168, 836, s);
      } else {
        const t = whTitle(x, o, 64, y, 836, s) + 44;
        whPicture(x, o, src, m, t, W - m * 2, sh, r);
        whCap(x, o, W / 2, t + sh + 34, 58, 900);
      }
    } else if (fmt === "16:9") {
      const w = 1296,
        sh = whH(o, src, w, 760),
        y = (H - sh - 118) / 2,
        X = o.flip ? 64 : W - 64 - w;
      whSide(x, o, o.flip ? W - 72 - 440 : 72, 440, { ...WH_T.wide, hz: 54 });
      whPicture(x, o, src, X, y, w, sh, 16);
      whCap(x, o, X + w / 2, y + sh + 30, 50, w);
    } else {
      const th = whTitle(x, o, 56, 0, 968, WH_T.sq, true),
        up = o.flip,
        t = up ? m : whTitle(x, o, 56, 52, 968, WH_T.sq) + 24,
        sh = whH(o, src, W - m * 2, (up ? H - 48 - th - 100 : 950) - t);
      whPicture(x, o, src, m, t, W - m * 2, sh, r);
      whCap(x, o, W / 2, up ? t + sh + 14 : Math.min(972, t + sh + 22), 48, 980);
      if (up) whTitle(x, o, 56, H - 48 - th, 968, WH_T.sq);
    }
  };

  Object.assign(TPLS, CLIP_WHOLE);

  function tplDraw(name, x, o) {
    o = { intro: 0, dur: 0, ...o };
    const T = TPLS[name] || TPLS.feature;
    if (T === TPLS.feature) return T.draw(x, o);
    const endT = o.intro + o.dur,
      fin = o.dur ? Math.max(0, Math.min(1, (o.t - endT) / 0.6)) : 0,
      f = fin * fin * (3 - 2 * fin),
      P = CLIP_WHOLE[name] || name === "framed" ? clipPal(o) : CLIP_GROUNDS.pine;
    if (f < 1) {
      x.save();
      x.textBaseline = "top";
      try {
        T.draw(x, o);
      } finally {
        x.restore();
      }
    }
    if (f > 0) {
      x.save();
      x.globalAlpha = f;
      x.fillStyle = P.ground;
      x.fillRect(0, 0, o.W, o.H);
      x.restore();
      {
        const L = (CLIP_FEAT[o.fmt] || CLIP_FEAT["1:1"]).logo;
        x.save();
        x.globalAlpha = f;
        drawLogo0(x, P.logo, L[0], L[1], L[2]);
        x.restore();
      }
      clipEndCard(x, { ...o, feature: true }, { ...P, btn: TPL_C.apricot, btnInk: TPL_C.pine }, f);
    }
  }

  var TPL_LIST = Object.keys(TPLS);

  function draw(ctx, o) {
    o = withDefaults(o || {});
    if (o.template && o.template !== "feature" && TPLS[o.template]) return tplDraw(o.template, ctx, o);
    if ((!o.template || o.template === "feature") && tplClose(o))
      return tplDraw("framed", ctx, { ...o, ground: o.ground || "pine" });
    return drawClipFeature(ctx, o);
  }

  const CLIP_COLORS = {
    feature: ["pine"],
    framed: ["chalk", "fern", "lilac", "pine"],
    split: ["pine"],
    lowerthird: ["pine"],
    audiogram: ["pine"],
    duo: ["pine", "chalk", "fern", "lilac"],
    panel: ["pine", "chalk", "fern", "lilac"],
    slidecam: ["pine", "chalk", "fern", "lilac"],
    fullrec: ["pine", "chalk", "fern", "lilac"],
  };

  let tickW = null,
    tickQ = [];

  const tick = () => {
    if (!tickW) {
      try {
        tickW = new Worker(URL.createObjectURL(new Blob(["setInterval(()=>postMessage(0),33)"], { type: "text/javascript" })));
        tickW.onmessage = () => {
          const q = tickQ;
          tickQ = [];
          q.forEach((f) => f());
        };
      } catch {
        return new Promise((r) => setTimeout(r, 33));
      }
    }
    return new Promise((r) => tickQ.push(r));
  };

  const audioSrc = new WeakMap();

  async function loadVideo(src) {
    let video,
      made = false;
    if (typeof HTMLVideoElement !== "undefined" && src instanceof HTMLVideoElement) video = src;
    else {
      made = true;
      video = document.createElement("video");
      const remote = typeof src === "string" && !/^(blob|data):/.test(src);
      if (remote) video.crossOrigin = "anonymous";
      video.playsInline = true;
      video.preload = "auto";
      video.src = typeof src === "string" ? src : URL.createObjectURL(src);
    }
    if (video.readyState < 4)
      await new Promise((res, rej) => {
        video.addEventListener("canplaythrough", res, { once: true });
        video.addEventListener("error", () => rej(new Error("The clip file wouldn't load in this page.")), { once: true });
        setTimeout(() => rej(new Error("The clip took too long to load.")), 60000);
      });
    return { video, made };
  }

  const CLIP_WINDUP = /^(?:one other thing|another thing|so|and|i think|um+|uh+|you know|well|okay|ok|right|yeah)\b[,.]?\s*/i;

  async function record(opts) {
    opts = opts || {};
    const multi = Array.isArray(opts.fmt),
      fmts = (multi ? opts.fmt : [opts.fmt || "9:16"]).filter((f) => CLIP_FORMATS[f]);
    if (!fmts.length) throw new Error("No known format to record (use 9:16, 1:1 or 16:9).");

    if (fmts.includes("9:16") && fmts.length > 1) {
      const rest = fmts.filter((f) => f !== "9:16"),
        a = await record({ ...opts, fmt: ["9:16"] }),
        b = await record({ ...opts, fmt: rest });
      return { ...a, ...b };
    }
    const vert = fmts[0] === "9:16";
    if (typeof MediaRecorder === "undefined") throw new Error("This browser can't record video.");
    const note = (phase, sec, total) => {
      try {
        opts.onProgress && opts.onProgress({ phase, sec, total });
      } catch (e) {
        console.warn("Couldn't show the recording's progress:", e);
      }
    };
    note("loading", 0, 0);
    const { video, made } = await loadVideo(opts.video);
    let ac = opts.audioContext || null;
    try {
      let start = +opts.start || 0,
        cues = opts.cues || [],
        phrasesIn = opts.phrases,
        beatsIn = opts.beats;
      const endIn = opts.end != null ? +opts.end : video.duration,
        maxDur = opts.maxDur || 180,
        span = endIn - start;
      let dur = Math.min(isFinite(span) && span > 0 ? span : maxDur, maxDur);

      const wm = opts.trimWindUp !== false && cues[0] && cues[0].a < 1.5 && String(cues[0].text).match(CLIP_WINDUP);
      if (wm) {
        const ws = cues[0].text.split(/\s+/),
          drop = wm[0].trim().split(/\s+/).length,
          rest = cues[0].text.slice(wm[0].length);
        const trim = drop < ws.length ? cues[0].a + ((cues[0].b - cues[0].a) * drop) / ws.length : cues[0].b;
        cues = cues
          .map((q, k) => ({
            ...q,
            a: Math.max(0, q.a - trim),
            b: q.b - trim,
            text: k ? q.text : rest.charAt(0).toUpperCase() + rest.slice(1),
          }))
          .filter((q) => q.b > 0.2 && q.text.trim());
        const sh = (l) => l && l.map((q) => ({ ...q, a: q.a - trim, b: q.b - trim })).filter((q) => q.b > 0.05);
        phrasesIn = sh(phrasesIn);
        beatsIn = beatsIn && beatsIn.map((b) => ({ ...b, at: Math.max(0, b.at - trim) }));
        start += trim;
        dur = Math.max(1, dur - trim);
      }

      let outro = opts.outro != null ? opts.outro : 3.4;
      if (vert) {
        const cap = 58 - 2.4;
        if (dur > cap) {
          const fit = cues.filter((q) => q.b <= cap),
            sent = [...fit].reverse().find((q) => /[.!?]["”')]?$/.test(String(q.text).trim()));
          dur = (sent || fit[fit.length - 1])?.b || cap;
          cues = cues.filter((q) => q.a < dur);
          if (phrasesIn) phrasesIn = phrasesIn.filter((q) => q.a < dur);
        }
        outro = Math.min(opts.outro != null ? opts.outro : 2.4, 58 - dur);
      }
      const intro = opts.intro != null ? opts.intro : 0,
        total = intro + dur + outro;
      let audio = null,
        audioOk = false,
        gain = null;
      try {
        ac ||= new AudioContext();
        await Promise.race([ac.resume(), new Promise((r) => setTimeout(r, 800))]);
        if (ac.state !== "running") throw 0;
        let srcN = audioSrc.get(video);
        if (!srcN || srcN.context !== ac) {
          srcN = ac.createMediaElementSource(video);
          audioSrc.set(video, srcN);
        }
        try {
          srcN.disconnect();
        } catch {
          // It wasn't connected yet.
        }
        audio = ac.createMediaStreamDestination();
        gain = ac.createGain();
        srcN.connect(gain);
        gain.connect(audio);
        audioOk = true;
      } catch (e) {
        console.warn("Recording without sound:", e); // The caller says so too, from withAudio on the result.
      }
      const type = [
        "video/mp4;codecs=avc1,mp4a.40.2",
        "video/mp4;codecs=avc1",
        "video/mp4",
        "video/webm;codecs=vp9,opus",
        "video/webm",
      ].find((tp) => MediaRecorder.isTypeSupported(tp));
      const bps = opts.bps || (vert ? 16e6 : 12e6);
      const outs = fmts.map((f) => {
        const [W0w, H0h] = CLIP_FORMATS[f],
          W = !multi && opts.W ? opts.W : W0w,
          H = !multi && opts.H ? opts.H : H0h,
          cv = document.createElement("canvas");
        cv.width = W;
        cv.height = H;
        const x = cv.getContext("2d");
        const st = cv.captureStream(30);
        if (audio) audio.stream.getAudioTracks().forEach((tr) => st.addTrack(tr.clone()));
        const rec = new MediaRecorder(st, { mimeType: type, videoBitsPerSecond: bps, audioBitsPerSecond: 128000 }),
          chunks = [];
        rec.ondataavailable = (ev) => {
          if (ev.data.size) chunks.push(ev.data);
        };
        return {
          f,
          W,
          H,
          x,
          rec,
          chunks,
          stopped: new Promise((r) => {
            rec.onstop = r;
          }),
        };
      });

      const chk = Object.assign(document.createElement("canvas"), { width: 2, height: 2 }).getContext("2d");
      chk.drawImage(video, 0, 0, 2, 2);
      try {
        chk.getImageData(0, 0, 1, 1);
      } catch {
        throw new Error(
          "The browser won't let this page record a video from another site. Download the file and attach it instead.",
        );
      }
      let bts = beatsIn,
        phrases = phrasesIn;
      if (opts.ask && (bts == null || phrases == null)) {
        const [b2, p2] = await Promise.all([
          bts == null ? beats(cues, opts.title || "", opts.ask) : bts,
          phrases == null ? editCaptions(cues, opts.ask) : phrases,
        ]);
        bts = b2;
        phrases = p2;
      }
      const o = {
        intro,
        dur,
        video,
        cues,
        beats: bts || [],
        phrases: phrases || null,
        crop: opts.crop || null,
        face: opts.face || null,
        template: opts.template || "feature",
        ground: opts.ground,
        look: opts.look,
        hook: opts.hook || opts.title,
        title: opts.title,
        speaker: opts.speaker,
        role: opts.role,
        campaign: opts.campaign,
        endTitle: opts.endTitle,
        cta: opts.cta || CTA,
        scene: opts.scene || null,
        off0: start,
        noPortrait: !!opts.noPortrait,
        card: !!opts.card,
        flip: !!opts.flip,
      };
      resetPortrait(video);
      if (Math.abs(video.currentTime - start) > 0.01) {
        video.currentTime = start;
        await new Promise((r) => {
          video.onseeked = r;
          setTimeout(r, 3000);
        });
      }
      outs.forEach((q) => q.rec.start(500));
      const t0 = performance.now();
      let playing = false,
        endAt = null,
        lastNote = -1,
        faded = false;
      for (;;) {
        if (opts.signal && opts.signal.aborted) {
          outs.forEach((q) => {
            try {
              q.rec.stop();
            } catch {
              // This one had already stopped.
            }
          });
          video.pause();
          throw new Error("Recording stopped.");
        }
        const t = (performance.now() - t0) / 1000;
        if (!playing && t >= intro) {
          playing = true;
          try {
            await video.play();
          } catch {
            video.muted = true;
            audioOk = false;
            await video.play().catch(() => {});
          }
        }
        if (playing && endAt == null && (video.ended || video.currentTime - start >= dur)) {
          endAt = t;
          video.pause();
        }
        const vt = playing ? Math.max(0, Math.min(video.currentTime - start, dur)) : 0,
          ft = endAt != null ? intro + dur + (t - endAt) : playing ? intro + vt : t;
        if (gain && playing && !faded && vt >= dur - 0.3) {
          faded = true;
          const now = ac.currentTime;
          gain.gain.setValueAtTime(gain.gain.value, now);
          gain.gain.linearRampToValueAtTime(0, now + Math.max(0.05, dur - vt));
        }
        outs.forEach((q) => draw(q.x, { ...o, W: q.W, H: q.H, fmt: q.f, t: ft, vt }));
        const sec = Math.floor(t);
        if (sec !== lastNote) {
          lastNote = sec;
          note("recording", sec, Math.round(total));
        }
        if ((endAt != null && t - endAt >= outro) || t > total + 30) break;
        await tick();
      }
      outs.forEach((q) => q.rec.stop());
      await Promise.all(outs.map((q) => q.stopped));
      video.pause();
      const res = {};
      for (const q of outs) {
        const blob = new Blob(q.chunks, { type: type.split(";")[0] });
        blob.ext = blob.type.includes("mp4") ? "mp4" : "webm";
        blob.withAudio = audioOk;
        res[q.f] = blob;
      }
      note("done", Math.round(total), Math.round(total));
      return multi ? res : res[fmts[0]];
    } finally {
      video.pause();
      if (made && /^blob:/.test(video.src) && !(typeof opts.video === "string")) URL.revokeObjectURL(video.src);
    }
  }

  window.Clips = {
    FORMATS: CLIP_FORMATS,
    TEMPLATES: CLIP_TEMPLATES,
    GROUNDS: CLIP_GROUNDS,
    COLORS: CLIP_COLORS,
    LIBRARY: TPL_LIST,
    WHOLE: Object.keys(CLIP_WHOLE),
    SETLOOKS: CLIP_SETLOOKS,
    setLook: clipLook,
    NOTES: Object.fromEntries(TPL_LIST.map((k) => [k, TPLS[k].note])),
    draw,
    cover,
    record,
    resetPortrait,
    phrases: clipPhrases,
    keyWord: clipKeyWord,
    cuesFromSegments,
    beatsPrompt,
    parseBeats,
    captionsPrompt,
    parseCaptions,
  };
})();
