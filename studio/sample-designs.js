/* Design programs for sample mode. In live mode Claude writes a program like these from the design prompt; here a small
   set of layouts is filled with the approved words. They go through the same sandbox, checks, critique and exports, and
   a change comes back as a patch of WORDS, LOOK and art(), just as Claude's edits do. */
const SampleDesigns = (() => {
  // Every scene has its own words and drawing; the next one fades in over the last, so no frame is ever empty.
  const film = function draw(ctx, t, K) {
    var W = K.W,
      H = K.H,
      M = K.M,
      m = Math.round(M * 0.085),
      S = WORDS.scenes,
      wide = W / H >= 1.4,
      min = Math.max(18, M * 0.034),
      start = 0,
      bold = function (z) {
        return K.head(z);
      },
      plain = function (z) {
        return K.body(z, 400);
      };
    // Only the scene on screen is drawn, plus the one before it while the two change over.
    for (var i = 0; i < S.length; i++) {
      var on = i ? K.ease.inOut(K.at(start - 0.15, 0.4)) : 1,
        gone = i < S.length - 1 && t >= start + S[i].secs + 0.25;
      if (on > 0 && !gone) scene(i, start, on, i === S.length - 1);
      start += S[i].secs;
    }
    function scene(i, s0, on, last) {
      var T = tones(K, last || i % 2 === 0 ? LOOK.ground : LOOK.other),
        bits = S[i].text.split(/\n|\s\/\s|\|/),
        btn = last && WORDS.cta ? footButton(K, WORDS.cta, m, M * 0.042) : null,
        lh = btn ? btn.lh : M * 0.06,
        cw = wide ? (W - m * 2) * 0.48 : W - m * 2,
        head = K.fit(bits[0], bold, cw, 4, M * 0.12, M * 0.06),
        hh = (head.lines.length - 1) * head.z * 1.12 + head.z,
        sub = bits[1] ? K.fit(bits.slice(1).join(" "), plain, cw, 3, M * 0.05, min) : null,
        sh = sub ? (sub.lines.length - 1) * sub.z * 1.3 + sub.z + head.z * 0.5 : 0,
        y = wide ? (H - hh - sh) * 0.44 : m + M * 0.03,
        p = i ? K.ease.out(K.at(s0 + 0.1, 0.5)) : K.ease.out(K.at(0, 0.4));
      ctx.save();
      ctx.globalAlpha *= on;
      ctx.fillStyle = T.ground;
      ctx.fillRect(0, 0, W, H);
      K.logo(T.logo, W - m - K.logoW(T.logo, lh), H - m - lh, lh);
      if (btn) K.button(WORDS.cta, m, btn.y, btn.z, { fill: T.fill, ink: T.on });
      ctx.save();
      ctx.globalAlpha *= p;
      ctx.translate(0, (1 - p) * M * 0.03);
      setLines(ctx, head, m, y, bold(head.z), T.ink, 1.12);
      if (sub) setLines(ctx, sub, m, y + hh + head.z * 0.5, plain(sub.z), T.soft, 1.3);
      ctx.restore();
      var foot = Math.max(lh, btn ? H - m - btn.y : 0) + M * 0.08,
        top = y + hh + sh + M * 0.08,
        box = wide
          ? { x: m + cw + M * 0.1, y: m, w: W - m * 2 - cw - M * 0.1, h: H - m * 2 - foot }
          : { x: m, y: top, w: W - m * 2, h: H - m - foot - top };
      box.at = s0 + 0.35;
      art(K, box, T, i);
      ctx.restore();
    }
  };

  // The planning screen stays in its window for the whole film; only what happens inside it changes.
  const demo = function draw(ctx, t, K) {
    var W = K.W,
      H = K.H,
      M = K.M,
      m = Math.round(M * 0.085),
      S = WORDS.scenes,
      T = tones(K, LOOK.ground),
      i = 0,
      start = 0,
      bold = function (z) {
        return K.head(z);
      };
    while (i < S.length - 1 && t >= start + S[i].secs) start += S[i++].secs;
    ctx.fillStyle = T.ground;
    ctx.fillRect(0, 0, W, H);
    var last = i === S.length - 1,
      btn = WORDS.cta ? footButton(K, WORDS.cta, m, M * 0.04) : null,
      lh = btn ? btn.lh : M * 0.06,
      foot = btn ? Math.max(lh, H - m - btn.y) : lh,
      head = K.fit(S[i].text, bold, W - m * 2, 2, M * 0.085, M * 0.05),
      top = m + M * 0.09 * (W / H >= 1.4 ? 1 : 2.1) + M * 0.05,
      room = H - top - m - foot - M * 0.05,
      ww = Math.min(W - m * 2, room * 1.75),
      wh = Math.min(room, ww / 1.45),
      p = K.ease.out(K.at(start, 0.45));
    K.lib.sceneBrowser({
      x: (W - ww) / 2,
      y: top + (room - wh) / 2,
      w: ww,
      h: wh,
      step: Math.min(i, 2),
      progress: last ? 1 : K.at(start + 0.3, S[i].secs - 0.9),
      minText: Math.max(12, W * 0.022),
    });
    ctx.save();
    ctx.globalAlpha *= p;
    setLines(ctx, head, m, m, bold(head.z), T.ink, 1.12);
    ctx.restore();
    K.logo(T.logo, W - m - K.logoW(T.logo, lh), H - m - lh, lh);
    if (last && WORDS.cta) {
      ctx.save();
      ctx.globalAlpha *= K.ease.out(K.at(start + 0.4, 0.5));
      K.button(WORDS.cta, m, btn.y, btn.z, { fill: T.fill, ink: T.on });
      ctx.restore();
    }
  };

  // Thumbnail, title card and end screen. The end screen's right half is empty on purpose, for video tiles.
  const frames = function draw(ctx, t, K) {
    var W = K.W,
      H = K.H,
      M = K.M,
      m = Math.round(M * 0.085),
      i = K.frame,
      f = WORDS.frames[i],
      T = tones(K, i === 1 ? LOOK.other : LOOK.ground),
      lh = M * 0.06,
      cw = (W - m * 2) * (i === 2 ? 0.44 : 0.52),
      bold = function (z) {
        return K.head(z);
      },
      plain = function (z) {
        return K.body(z, 400);
      },
      head = K.fit(f.headline, bold, cw, 4, M * (i ? 0.125 : 0.2), M * 0.07),
      hh = (head.lines.length - 1) * head.z * 1.1 + head.z,
      sub = f.sub ? K.fit(f.sub, plain, cw, 2, M * 0.055, M * 0.036) : null,
      y = (H - hh - (sub ? sub.z * 2 : 0)) * 0.42;
    ctx.fillStyle = T.ground;
    ctx.fillRect(0, 0, W, H);
    setLines(ctx, head, m, y, bold(head.z), T.ink, 1.1);
    if (sub) setLines(ctx, sub, m, y + hh + sub.z * 0.9, plain(sub.z), T.soft, 1.3);
    if (i === 2) {
      K.logo(T.logo, m, H - m - lh, lh);
      return;
    }
    K.logo(T.logo, W - m - K.logoW(T.logo, lh), H - m - lh, lh);
    art(K, { x: m + cw + M * 0.09, y: m, w: W - m * 2 - cw - M * 0.09, h: H - m * 2 - lh - M * 0.08, at: 0 }, T, i);
  };

  // Numbered parts on one line: down the page when it is tall, across it when it is wide.
  const infographic = function draw(ctx, t, K) {
    var W = K.W,
      H = K.H,
      M = K.M,
      m = Math.round(M * 0.08),
      T = tones(K, LOOK.ground),
      P = WORDS.points,
      n = P.length,
      wide = W / H >= 1.4,
      min = Math.max(16, W * 0.023, M * 0.028),
      bold = function (z) {
        return K.head(z);
      },
      plain = function (z) {
        return K.body(z, 400);
      },
      strong = function (z) {
        return K.body(z, 700);
      },
      btn = WORDS.cta ? footButton(K, WORDS.cta, m, Math.max(min * 1.05, M * 0.034)) : null,
      lh = btn ? btn.lh : M * 0.06;
    ctx.fillStyle = T.ground;
    ctx.fillRect(0, 0, W, H);
    var head = K.fit(WORDS.headline, bold, W - m * 2, 2, M * (wide ? 0.095 : 0.088), M * 0.05),
      y = setLines(ctx, head, m, m, bold(head.z), T.ink, 1.12);
    if (WORDS.sub) {
      var sub = K.fit(WORDS.sub, plain, W - m * 2, 2, M * 0.042, min);
      y = setLines(ctx, sub, m, y + Math.max(head.z * 0.42, sub.z * 0.75), plain(sub.z), T.soft, 1.3);
    }
    var foot = btn ? Math.max(lh, H - m - btn.y) : lh,
      top = y + M * 0.065,
      room = H - m - foot - M * 0.06 - top;
    var disc = function (cx, cy, r, i) {
      ctx.fillStyle = i === n - 1 ? K.C.apricot : T.dark ? K.C.fern : K.C.pine;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.font = strong(Math.max(min, r * 0.95));
      ctx.fillStyle = i === n - 1 || T.dark ? K.C.forest : K.C.white;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(String(i + 1), cx, cy + r * 0.05);
      ctx.textAlign = "left";
    };
    var i, f, r;
    if (wide) {
      var gap = M * 0.03,
        cw = (W - m * 2 - gap * (n - 1)) / n;
      for (i = 0; i < n; i++) {
        var x = m + i * (cw + gap);
        ctx.fillStyle = T.card;
        ctx.beginPath();
        ctx.roundRect(x, top, cw, room, M * 0.025);
        ctx.fill();
        r = Math.min(cw * 0.15, room * 0.13);
        disc(x + cw / 2, top + r * 1.7, r, i);
        f = K.fit(P[i], strong, cw * 0.88, 2, M * 0.045, min);
        ctx.textAlign = "center";
        setLines(ctx, f, x + cw / 2, top + r * 3.2, strong(f.z), T.ink, 1.2);
        ctx.textAlign = "left";
        var py = top + r * 3.2 + f.z * 2.9;
        if (top + room - py > M * 0.12)
          art(K, { x: x + cw * 0.14, y: py, w: cw * 0.72, h: top + room - py - M * 0.04, at: 0 }, T, i);
      }
    } else {
      var g = room * 0.026,
        rh = (room - g * (n - 1)) / n,
        pw = Math.min(W * 0.27, rh * 1.9);
      r = Math.min(rh * 0.27, M * 0.055);
      ctx.fillStyle = T.dark ? K.C.fern : K.C.leaf;
      ctx.fillRect(m + M * 0.05 + r - M * 0.003, top + rh / 2, M * 0.006, (rh + g) * (n - 1));
      for (i = 0; i < n; i++) {
        var yy = top + i * (rh + g);
        ctx.fillStyle = T.card;
        ctx.beginPath();
        ctx.roundRect(m, yy, W - m * 2, rh, M * 0.025);
        ctx.fill();
        disc(m + M * 0.05 + r, yy + rh / 2, r, i);
        f = K.fit(P[i], bold, W - m * 2 - M * 0.17 - r * 2 - pw, 2, Math.min(M * 0.062, rh * 0.42), min);
        setLines(ctx, f, m + M * 0.09 + r * 2, yy + (rh - f.z * (1 + (f.lines.length - 1) * 1.15)) / 2, bold(f.z), T.ink, 1.15);
        art(K, { x: W - m - M * 0.04 - pw, y: yy + rh * 0.16, w: pw, h: rh * 0.68, at: 0 }, T, i);
      }
    }
    if (btn) K.button(WORDS.cta, m, btn.y, btn.z, { fill: T.fill, ink: T.on });
    K.logo(T.logo, W - m - K.logoW(T.logo, lh), H - m - lh, lh);
  };

  // The one-speaker frame: hook, camera, captions, end card. Clips with a recognised layout use clips.js instead.
  const clip = function draw(ctx, t, K) {
    var W = K.W,
      H = K.H,
      M = K.M,
      m = Math.round(M * 0.08),
      T = tones(K, LOOK.ground),
      q = K.clip,
      end = K.ease.inOut(K.at(q.intro + q.dur, 0.5)),
      wide = W / H >= 1.4,
      bold = function (z) {
        return K.head(z);
      },
      strong = function (z) {
        return K.body(z, 700);
      },
      lh = M * 0.06;
    ctx.fillStyle = T.ground;
    ctx.fillRect(0, 0, W, H);
    var head = K.fit(WORDS.headline, bold, W - m * 2, 3, M * 0.095, M * 0.055),
      y = setLines(ctx, head, m, m, bold(head.z), T.ink, 1.12) + M * 0.05,
      h = Math.min(((W - m * 2) * 9) / 16, H - y - m - M * 0.3),
      w = wide ? (h * 16) / 9 : W - m * 2,
      // In a tall frame the camera sits in the middle of the room that's left, not hard under the hook.
      drop = Math.max(0, (H - m - lh - y - h - M * 0.22) / 2);
    y += drop;
    ctx.fillStyle = K.C.forest;
    ctx.beginPath();
    ctx.roundRect(m, y, w, h, M * 0.03);
    ctx.fill();
    if (K.video) K.cover(K.video, m, y, w, h, M * 0.03);
    if (K.cue && end < 1) {
      var c = K.fit(K.cue, strong, W - m * 2, 2, M * 0.055, M * 0.035);
      setLines(ctx, c, m, y + h + M * 0.05, strong(c.z), T.ink, 1.25);
    }
    if (end > 0) {
      ctx.save();
      ctx.globalAlpha *= end;
      ctx.fillStyle = T.ground;
      ctx.fillRect(0, 0, W, H);
      var e = K.fit(WORDS.sub || WORDS.headline, bold, W - m * 2, 4, M * 0.11, M * 0.06),
        b = setLines(ctx, e, m, H * 0.34, bold(e.z), T.ink, 1.12);
      if (WORDS.cta) K.button(WORDS.cta, m, b + M * 0.07, M * 0.045, { fill: T.fill, ink: T.on });
      ctx.restore();
    }
    K.logo(T.logo, W - m - K.logoW(T.logo, lh), H - m - lh, lh);
  };

  // A picture inside a document or on a slide: no brand, no headline, only the drawing.
  const figure = function draw(ctx, t, K) {
    var T = tones(K, LOOK.ground),
      m = K.M * LOOK.pad;
    ctx.fillStyle = T.ground;
    ctx.fillRect(0, 0, K.W, K.H);
    art(K, { x: m, y: m, w: K.W - m * 2, h: K.H - m * 2, at: 0 }, T, 0);
  };

  const part = (name, o) => `function art(K, o, T) {
  K.lib.${name}(Object.assign(${JSON.stringify(o)}, { x: o.x, y: o.y, w: o.w, h: o.h, dark: T.dark, bg: T.ground }));
}`;

  // Two or three different designs for each angle. The first one whose idea the team hasn't seen lately is used.
  const IDEAS = {
    monday: [
      { art: "week", ground: "pine", idea: "The week board fills up before the week begins" },
      { art: "route", ground: "chalk", idea: "One line visits every stop and ends on the apricot one" },
      { art: "map", ground: "pine", idea: "A route draws itself across a small map" },
    ],
    window: [
      { art: "dial", ground: "pine", idea: "A lit clock in a dark frame, with two hours picked out" },
      { art: "shop", ground: "pine", idea: "A shop front that keeps its promises" },
      { art: "dial", ground: "chalk", idea: "Two hours filled in on a clock face" },
    ],
    result: [
      { art: "parcels", ground: "pine", idea: "Fourteen parcels above five, counted one for one" },
      { art: "parcels", ground: "chalk", idea: "The parcel count again, on a light ground" },
    ],
  };
  // Formats with several pictures vary by ground and order instead.
  const SETS = {
    carousel: [
      { ground: "chalk", ends: "pine", idea: "A week that fills up as you swipe" },
      { ground: "pine", ends: "chalk", idea: "The same swipe by night, with light first and last slides" },
    ],
    infographic: [
      { ground: "chalk", idea: "Five steps on one line, each with its own small drawing" },
      { ground: "pine", idea: "One order followed down a lit line, step by step" },
    ],
    demo: [
      { ground: "pine", idea: "One window, one cursor: a list becomes a week, then a route" },
      { ground: "lilac", idea: "The planning window on a quiet ground, with every click shown" },
    ],
    video: [
      { ground: "pine", idea: "One line and one drawing a scene, swapping dark and light" },
      { ground: "chalk", idea: "Light scenes first, with a drawing for every line" },
    ],
    frames: [
      { ground: "pine", idea: "Big words on the left, the drawing on the right" },
      { ground: "chalk", idea: "The same frames on a light ground" },
    ],
  };
  const angleOf = (job) =>
    Object.keys(SampleCopy.ANGLES).find((k) => SampleCopy.ANGLES[k] === SampleCopy.pick(job.req)) || "monday";

  const lookIn = (code) => parseJSON((String(code || "").match(/^const LOOK = (.*);$/m) || [])[1] || "");

  function choose(job, g) {
    const first = job.groups[job.primary];
    if (g !== job.primary && lookIn(first?.code)) return { ...lookIn(first.code), idea: first.concept };
    const f = FMT[job.fmt],
      list = SETS[f.key] || SETS[f.kind] || IDEAS[angleOf(job)],
      seen = (x) => (job.recent || []).filter((c) => String(c).startsWith(x.idea)).length,
      least = Math.min(...list.map(seen)),
      pick = { ...list.find((x) => seen(x) === least) };
    if (job.brief.photo != null) pick.art = "photo";
    return pick;
  }

  // The words each kind of program draws, in the shape its WORDS line has.
  function words(job, g) {
    if (job.house) return houseWords(job);
    const f = FMT[job.fmt],
      w = drawWords(job, g),
      s = (x) => (typeof x === "string" ? x : "");
    if (f.kind === "carousel")
      return {
        eyebrow: s(w.eyebrow),
        cta: s(w.cta),
        slides: (w.slides || []).map((x) => ({ kind: s(x.kind), headline: s(x.headline), sub: s(x.sub) })),
      };
    if (f.kind === "video")
      return {
        cta: job.fmt === "tvspot" ? "" : s(w.cta),
        scenes: (w.scenes || []).map((x) => ({ secs: Number(x.secs) || 3, text: s(x.text) })),
      };
    if (f.kind === "frames")
      return {
        frames: f.frames.map(([name], i) => ({ name, headline: s(w.frames?.[i]?.headline), sub: s(w.frames?.[i]?.sub) })),
      };
    if (f.key === "infographic")
      return { headline: s(w.headline), sub: s(w.sub), cta: s(w.cta), points: (w.points || []).map(pointText) };
    return {
      headline: s(w.headline),
      sub: s(w.sub),
      eyebrow: s(w.eyebrow),
      cta: s(w.cta),
      ...(w.quote?.text ? { quote: { text: s(w.quote.text), by: s(w.quote.by) } } : {}),
    };
  }

  const PICS = {
    tvspot: ["dial", "week", "map", "route"],
    monday: ["route", "list", "map", "dial", "week"],
    window: ["dial", "map", "list", "shop", "dial"],
    result: ["parcels", "list", "week", "parcels", "route"],
    parts: ["list", "map", "route", "dial", "week"],
  };

  function figureCode(job, g) {
    const n = g.startsWith("fig") ? Number(g.slice(3)) : -1,
      desc = job.fig || job.figs[n]?.desc || "",
      slot = job.fmt === "deck" ? deckSlot(job, n).p : null,
      f = SampleCopy.figure(desc),
      pic = f.pic === "week" ? part("weekBoard", { labels: false }) : f.part ? part(f.part, f.o) : ART[f.pic];
    return LAYOUT.program({
      concept: `Figure: ${desc.slice(0, 80).replace(/\s+/g, " ")}`,
      words: {},
      look: { ground: slot ? slot.panel : "white", pad: slot ? 0.09 : 0.06 },
      art: pic,
      layout: figure,
    });
  }

  function code(job, g) {
    if (job.fig || g.startsWith("fig")) return figureCode(job, g);
    const f = FMT[job.fmt],
      angle = angleOf(job),
      { idea, ...look } = choose(job, g),
      w = words(job, g),
      secs = { ad: 8, clip: 1 }[f.kind] || 3;
    if (f.kind === "carousel") {
      const n = w.slides.length,
        pics = SampleCopy.ANGLES[angle].pics;
      return LAYOUT.program({
        concept: idea,
        words: w,
        after: "const SLIDES = WORDS.slides.length;\n",
        look: { ends: look.ends, ground: look.ground, pics: Array.from({ length: n }, (_, i) => pics[i % pics.length]) },
        art: ART.slides,
        layout: LAYOUT.carousel,
      });
    }
    if (f.key === "infographic")
      return LAYOUT.program({
        concept: idea,
        words: w,
        look: { ground: look.ground, pics: PICS.parts },
        art: ART.slides,
        layout: infographic,
      });
    if (f.kind === "video")
      return LAYOUT.program({
        concept: idea,
        secs: w.scenes.reduce((a, s) => a + s.secs, 0) || job.req.len,
        words: w,
        look: { ground: look.ground, other: look.ground === "chalk" ? "pine" : "chalk", pics: PICS[job.fmt] || PICS[angle] },
        art: job.fmt === "demo" ? "" : ART.slides,
        layout: job.fmt === "demo" ? demo : film,
      });
    if (f.kind === "frames")
      return LAYOUT.program({
        concept: idea,
        words: w,
        look: { ground: look.ground, other: look.ground === "chalk" ? "pine" : "chalk", pics: [IDEAS[angle][0].art, "route"] },
        art: ART.slides,
        layout: frames,
      });
    if (f.kind === "clip")
      return LAYOUT.program({
        concept: "The speaker in a plain frame, with the hook above",
        secs: Math.ceil(job.req.clipDur + 4.8),
        words: w,
        look: { ground: "pine" },
        art: "",
        layout: clip,
      });
    return LAYOUT.program({ concept: idea, secs, words: w, look, art: ART[look.art] || ART.route, layout: LAYOUT.still });
  }

  // What a plain-language note can change offline: the ground and the drawing.
  const GROUND_WORDS = [
    [/\b(plum|purple)\b/i, "plum"],
    [/\blilac|pink\b/i, "lilac"],
    [/\b(light green|fern)\b/i, "fern"],
    [/\b(light|lighter|white|pale|chalk|brighter)\b/i, "chalk"],
    [/\b(dark|darker|pine|green)\b/i, "pine"],
  ];
  const ART_WORDS = [
    [/\b(clock|dial|window)\b/i, "dial"],
    [/\b(map|street|road)\b/i, "map"],
    [/\b(parcels?|boxes|count)\b/i, "parcels"],
    [/\b(week|calendar|board|days?)\b/i, "week"],
    [/\b(shop|store)\b/i, "shop"],
    [/\b(route|line|path|stops?)\b/i, "route"],
    [/\b(photo|picture library)\b/i, "photo"],
  ];
  const find = (list, text) => (list.find(([re]) => re.test(text)) || [])[1] || null;
  const change = (text) => ({ ground: find(GROUND_WORDS, text), art: find(ART_WORDS, text) });

  function patch(job, g, text, now) {
    const out = [],
      look = lookIn(now) || {},
      c = change(text || "");
    if (/^const WORDS = /m.test(now) && !job.fig && !g.startsWith("fig"))
      out.push(`const WORDS = ${JSON.stringify(words(job, g))};`);
    if (c.ground) look.ground = c.ground;
    if (c.art && look.pics) look.pics = look.pics.map((p, i) => (i === 0 || i === look.pics.length - 1 ? c.art : p));
    else if (c.art && ART[c.art]) look.art = c.art;
    if (Object.keys(look).length) out.push(`const LOOK = ${JSON.stringify(look)};`);
    if (c.art && !look.pics && ART[c.art]) out.push(ART[c.art]);
    return out.join("\n");
  }

  return { code, patch, words, change, lookIn };
})();
