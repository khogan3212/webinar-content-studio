/* House styles: finished design programs that take new words. A house style is source text with one line that reads
   const WORDS = {...}; which the studio replaces, so the same layout can carry any campaign (see houseCode in
   pipeline.js). The two layouts here are also what sample mode draws with (sample-designs.js). */
const LAYOUT = (() => {
  // Shared by every layout. These run inside a design program, where WORDS, LOOK and art() are its own constants.
  const tones = function tones(K, ground) {
    var C = K.C,
      dark = ground === "pine" || ground === "forest" || ground === "plum";
    return {
      ground: C[ground] || C.pine,
      dark: dark,
      ink: dark ? C.white : C.pine,
      soft: dark ? C.mist : C.stone,
      logo: dark ? "white" : "color",
      fill: dark ? C.apricot : C.pine,
      on: dark ? C.forest : C.white,
      draw: ground === "fern" ? C.pine : dark ? C.fern : C.leaf,
      card: dark ? "rgba(111,185,143,.18)" : "rgba(46,139,106,.14)",
      line: dark ? C.mist : C.pine,
    };
  };

  const setLines = function setLines(ctx, f, x, y, font, color, lead) {
    ctx.font = font;
    ctx.fillStyle = color;
    ctx.textBaseline = "top";
    f.lines.forEach(function (l, i) {
      ctx.fillText(l, x, y + i * f.z * lead);
    });
    return y + (f.lines.length - 1) * f.z * lead + f.z;
  };

  // A button beside the logo in the bottom row. A long label makes both a little smaller; past that it gets its own row.
  const footButton = function footButton(K, label, m, z) {
    var least = Math.max(14, K.M * 0.029, K.W * 0.0225),
      lh = K.M * 0.06,
      s = K.button(label, 0, 0, z, { dry: true }),
      over = function () {
        return s.w > K.W - m * 2 - K.logoW("white", lh) - K.M * 0.04;
      };
    while (over() && z > least) {
      z = Math.max(least, z - 1);
      s = K.button(label, 0, 0, z, { dry: true });
    }
    while (over() && lh > K.M * 0.047) lh -= 1;
    return { z: z, h: s.h, lh: lh, y: K.H - m - s.h - (over() ? lh + K.M * 0.04 : 0) };
  };

  // One message at any size: banners in a row, landscape in two columns, everything else stacked.
  const still = function draw(ctx, t, K) {
    var W = K.W,
      H = K.H,
      M = K.M,
      w = WORDS,
      T = tones(K, LOOK.ground),
      r = W / H,
      thin = r >= 3 || r <= 1 / 3 || M < 120,
      m = Math.round(Math.max(thin ? 4 : 8, M * (thin ? 0.1 : 0.08))),
      small = W <= 350 || H <= 120,
      min = small ? 11 : M < 400 ? 13 : Math.max(14, W * 0.022, M * 0.027),
      quote = w.quote && w.quote.text ? w.quote : null,
      headText = quote ? "\u201c" + quote.text + "\u201d" : w.headline || "",
      subText = quote ? quote.by || "" : w.sub || "",
      bold = function (z) {
        return K.head(z);
      },
      plain = function (z) {
        return K.body(z, 400);
      },
      strong = function (z) {
        return K.body(z, 700);
      };
    var enter = function (s, fn) {
      var p = K.ease.out(K.at(s, 0.5));
      if (p <= 0) return;
      ctx.save();
      ctx.globalAlpha *= p;
      ctx.translate(0, (1 - p) * M * 0.04);
      fn();
      ctx.restore();
    };
    ctx.fillStyle = T.ground;
    ctx.fillRect(0, 0, W, H);

    var btnZ = Math.max(small ? 11 : 13, Math.min(M * 0.044, W * 0.034, 40)),
      btn = w.cta ? K.button(w.cta, 0, 0, btnZ, { dry: true }) : { w: 0, h: 0 };

    if (r >= 2.9) {
      var lh = Math.min(M > 300 ? M * 0.06 : H * 0.24, (W * 0.19) / K.logoW("white", 1)),
        lw = K.logoW("white", lh),
        gap = Math.max(8, H * 0.12),
        big = H >= 150,
        right = W - m;
      enter(0, function () {
        if (big) K.logo(T.logo, w.cta ? right - lw : m, w.cta ? m : H - m - lh, lh);
        else K.logo(T.logo, m, (H - lh) / 2, lh);
      });
      if (w.cta)
        enter(1, function () {
          K.button(w.cta, right - btn.w, big ? H - m - btn.h : (H - btn.h) / 2, btnZ, { fill: T.fill, ink: T.on });
        });
      var x0 = big ? m : m + lw + gap,
        x1 = right - (w.cta ? Math.max(btn.w, big ? lw : 0) + gap : 0),
        artW = big ? Math.min((x1 - x0) * 0.4, H * 1.5) : 0,
        cw = x1 - x0 - (artW ? artW + gap : 0),
        top = m,
        room = H - m * 2 - (big && !w.cta ? lh + gap * 0.5 : 0),
        hf = K.fit(headText, bold, cw, 2, Math.min(room * 0.42, H * 0.36), Math.max(10, H * 0.13));
      if (/\u2026$/.test(hf.lines[hf.lines.length - 1])) hf = K.fit(headText, bold, cw, 3, room * 0.28, Math.max(10, H * 0.09));
      var hh = (hf.lines.length - 1) * hf.z * 1.1 + hf.z,
        sf = subText ? K.fit(subText, plain, cw, 2, Math.max(min, hf.z * 0.5), min) : null,
        sh = sf ? (sf.lines.length - 1) * sf.z * 1.25 + sf.z + Math.max(4, hf.z * 0.45) : 0;
      if (sf && (/\u2026$/.test(sf.lines[sf.lines.length - 1]) || hh + sh > room || H < 80)) {
        sf = null;
        sh = 0;
      }
      var y = top + (room - hh - sh) / 2;
      enter(0.2, function () {
        setLines(ctx, hf, x0, y, bold(hf.z), T.ink, 1.1);
      });
      if (sf)
        enter(0.6, function () {
          setLines(ctx, sf, x0, y + hh + Math.max(4, hf.z * 0.45), plain(sf.z), T.soft, 1.25);
        });
      if (artW) art(K, { x: x0 + cw + gap, y: m, w: artW, h: H - m * 2, at: 0.8 }, T);
      return;
    }

    var wide = r >= 1.4,
      lh2 = M > 300 ? M * 0.06 : Math.max(9, Math.min(M * 0.07, (W * 0.42) / K.logoW("white", 1))),
      lw2 = K.logoW("white", lh2),
      stack = !!w.cta && btn.w + lw2 + m > W - m * 2,
      foot = Math.max(btn.h, lh2),
      top2 = m + (stack ? lh2 + M * 0.09 : 0),
      bottom = H - m - (stack ? btn.h : foot) - Math.max(M * 0.05, 8),
      cw2 = wide ? (W - m * 2) * 0.54 : W - m * 2,
      room2 = (bottom - top2) * (wide || LOOK.art === "none" ? 1 : quote ? 0.7 : r < 0.4 ? 0.56 : 0.6),
      chipZ = w.eyebrow && M >= 250 ? min : 0,
      head,
      sub,
      hH = 0,
      sH = 0,
      k = 1;
    for (; k > 0.4; k -= 0.05) {
      head = K.fit(
        headText,
        bold,
        cw2,
        quote ? 6 : r < 0.4 ? 5 : 4,
        Math.min(M * (quote ? 0.075 : wide ? 0.135 : 0.115), W * 0.15) * k,
        Math.max(12, min * 1.15),
      );
      hH = (head.lines.length - 1) * head.z * 1.12 + head.z;
      sub = subText ? K.fit(subText, quote ? strong : plain, cw2, 4, Math.max(min, head.z * 0.46), min) : null;
      sH = sub ? (sub.lines.length - 1) * sub.z * 1.3 + sub.z + Math.max(head.z * 0.5, sub.z * 0.7) : 0;
      if (hH + sH + chipZ * 3 <= room2) break;
    }
    if (sub && M < 400 && (hH + sH + chipZ * 3 > room2 * 1.08 || /\u2026$/.test(sub.lines[sub.lines.length - 1]))) {
      sub = null;
      sH = 0;
    }
    var used = hH + sH + (chipZ ? chipZ * 3 : 0),
      y2 = wide ? top2 + Math.max(0, (bottom - top2 - used) * 0.42) : top2;
    if (stack)
      enter(0, function () {
        K.logo(T.logo, m, m, lh2);
      });
    else
      enter(0, function () {
        K.logo(T.logo, W - m - lw2, H - m - lh2, lh2);
      });
    if (chipZ) {
      enter(0.1, function () {
        setLines(
          ctx,
          { z: chipZ, lines: [w.eyebrow] },
          m,
          y2,
          strong(chipZ),
          T.draw === K.C.pine ? T.ink : T.dark ? K.C.fern : K.C.leaf,
          1,
        );
      });
      y2 += chipZ * 2.2;
    }
    enter(0.2, function () {
      setLines(ctx, head, m, y2, bold(head.z), T.ink, 1.12);
    });
    y2 += hH;
    if (sub) {
      var sy = y2 + Math.max(head.z * 0.5, sub.z * 0.7);
      enter(0.6, function () {
        setLines(ctx, sub, m, sy, (quote ? strong : plain)(sub.z), T.soft, 1.3);
      });
      y2 = sy + sH - Math.max(head.z * 0.5, sub.z * 0.7);
    }
    if (w.cta)
      enter(1.1, function () {
        K.button(w.cta, m, H - m - btn.h, btnZ, { fill: T.fill, ink: T.on });
      });
    if (LOOK.art === "none") return;
    var g2 = M * 0.06,
      box = wide
        ? { x: m + cw2 + M * 0.08, y: m, w: W - m * 2 - cw2 - M * 0.08, h: H - m * 2 - lh2 - M * 0.07 }
        : { x: m, y: y2 + g2, w: W - m * 2, h: bottom - y2 - g2 };
    if (box.h > M * 0.13 && box.h > 34) {
      box.at = K.dur > 4 ? 0.9 : 0.2;
      art(K, box, T);
    }
  };

  // A swipe: one thought per slide, with one line running through the whole strip behind it.
  const carousel = function draw(ctx, t, K) {
    var W = K.W,
      H = K.H,
      M = K.M,
      m = Math.round(M * 0.08),
      i = K.slide,
      S = WORDS.slides,
      s = S[i] || { headline: "", sub: "" },
      first = i === 0,
      last = i === S.length - 1,
      T = tones(K, first || last ? LOOK.ends : LOOK.ground),
      min = Math.max(14, M * 0.03),
      bold = function (z) {
        return K.head(z);
      },
      plain = function (z) {
        return K.body(z, 400);
      },
      strong = function (z) {
        return K.body(z, 700);
      };
    ctx.fillStyle = T.ground;
    ctx.fillRect(0, 0, W, H);

    var q = last && WORDS.cta ? footButton(K, WORDS.cta, m, M * 0.042) : null,
      lh = q ? q.lh : M * 0.06,
      lw = K.logoW("white", lh),
      bottom = H - m - lh - M * 0.07,
      count = i + 1 + "/" + S.length;
    ctx.textBaseline = "top";
    if (WORDS.eyebrow) setLines(ctx, { z: min, lines: [WORDS.eyebrow] }, m, m, strong(min), T.dark ? K.C.fern : K.C.leaf, 1);
    ctx.font = strong(min);
    ctx.fillStyle = T.soft;
    ctx.textAlign = "right";
    ctx.fillText(count, W - m, m);
    ctx.textAlign = "left";
    K.logo(T.logo, W - m - lw, H - m - lh, lh);

    var stat = s.kind === "stat",
      y = m + min * 3.2,
      f = K.fit(s.headline, bold, W - m * 2, 5, stat ? M * 0.3 : first ? M * 0.115 : M * 0.09, M * 0.055);
    y = setLines(ctx, f, m, y, bold(f.z), T.ink, stat ? 1 : 1.12);
    if (s.sub) {
      var g = K.fit(s.sub, plain, W - m * 2, 4, M * 0.05, min);
      y = setLines(ctx, g, m, y + Math.max(f.z * (stat ? 0.25 : 0.5), g.z * 0.8), plain(g.z), T.soft, 1.32);
    }
    if (q) {
      K.button(WORDS.cta, m, q.y, q.z, { fill: T.fill, ink: T.on });
      bottom = q.y - M * 0.06;
    }
    var gap = M * 0.07,
      box = { x: m, y: y + gap, w: W - m * 2, h: bottom - y - gap };
    if (box.h > M * 0.16) art(K, box, T, i, s);
  };

  const src = (fns) => fns.map((f) => f.toString()).join("\n");
  const program = ({ concept, secs = 3, after = "", words, look, art, layout }) =>
    `// CONCEPT: ${concept}
const DURATION = ${secs};
const WORDS = ${JSON.stringify(words)};
${after}const LOOK = ${JSON.stringify(look)};
${art}
${src([tones, setLines, footButton, layout])}`;

  return { still, carousel, program };
})();

const ART = {
  route: `function art(K, o, T) {
  K.lib.routeLine({ x: o.x, y: o.y, w: o.w, h: o.h, at: o.at, stops: LOOK.stops || 5, seed: LOOK.seed || 7, line: T.draw, dot: T.draw, track: T.card, off: T.draw, core: T.ground, hi: K.C.apricot });
}`,
  week: `function art(K, o, T) {
  K.lib.weekBoard({ x: o.x, y: o.y, w: o.w, h: o.h, at: o.at, day: LOOK.day || 0, ink: T.soft, card: T.card, fill: T.draw, hi: K.C.apricot, minLabel: Math.max(12, K.W * 0.022, K.M * 0.027) });
}`,
  dial: `function art(K, o, T) {
  K.lib.windowDial({ x: o.x, y: o.y, w: o.w, h: o.h, at: o.at, rim: T.draw, ink: K.C.pine, hi: K.C.apricot });
}`,
  parcels: `function art(K, o, T) {
  K.lib.compareBars({ x: o.x, y: o.y, w: o.w, h: o.h, at: o.at, a: 14, b: 5, base: T.draw, hi: K.C.apricot });
}`,
  map: `function art(K, o, T) {
  K.lib.sceneRoute({ x: o.x, y: o.y, w: o.w, h: o.h, at: o.at, seed: LOOK.seed || 5, land: T.dark ? "#2A5F4D" : "#DCE9E1", road: T.dark ? "#1E4B3C" : K.C.white, park: T.dark ? "#376F5B" : "#BFDCC9", line: T.dark ? K.C.fern : K.C.pine, dot: T.dark ? K.C.fern : K.C.leaf });
}`,
  shop: `function art(K, o) {
  K.lib.shopFront({ x: o.x, y: o.y, w: o.w, h: o.h, at: o.at });
}`,
  photo: `function art(K, o, T) {
  K.lib.photoFrame({ x: o.x, y: o.y, w: o.w, h: o.h, at: o.at });
}`,
  // A different picture on each slide, chosen by what the slide is.
  slides: `function art(K, o, T, i, s) {
  var kind = LOOK.pics[i] || "route",
    c = { x: o.x, y: o.y, w: o.w, h: o.h, ink: T.soft, card: T.card, fill: T.draw, hi: K.C.apricot };
  if (kind === "week") K.lib.weekBoard(Object.assign(c, { minLabel: K.M * 0.03, day: LOOK.day || 0 }));
  else if (kind === "dial") K.lib.windowDial(Object.assign(c, { rim: T.draw, ink: K.C.pine }));
  else if (kind === "parcels") K.lib.compareBars(Object.assign(c, { base: T.draw }));
  else if (kind === "list") K.lib.transcriptStrip(Object.assign(c, { lines: 5, pick: [1, 2], ink: K.C.pine }));
  else if (kind === "shop") K.lib.shopFront(c);
  else if (kind === "map") K.lib.sceneRoute(Object.assign(c, { land: T.dark ? "#2A5F4D" : "#DCE9E1", road: T.dark ? "#1E4B3C" : K.C.white, park: T.dark ? "#376F5B" : "#BFDCC9", line: T.dark ? K.C.fern : K.C.pine }));
  else K.lib.routeLine(Object.assign(c, { line: T.draw, dot: T.draw, track: T.card, core: T.ground, seed: i + 3 }));
}`,
};

window.House = [
  {
    key: "routecard",
    name: "Route card",
    desc: "Pine ground, the route line as the picture and one apricot stop.",
    for: ["ad", "static", "social"],
    code: LAYOUT.program({
      concept: "One route, five stops, the last one picked out",
      secs: 8,
      words: {
        headline: "Plan the week on Monday",
        sub: "Every order and every van on one screen.",
        eyebrow: "",
        cta: "See a plan",
        points: [],
      },
      look: { ground: "pine", art: "route", seed: 7 },
      art: ART.route,
      layout: LAYOUT.still,
    }),
  },
  {
    key: "weekswipe",
    name: "Week swipe",
    desc: "Chalk slides between two pine ones, with a new small picture on each.",
    for: ["carousel"],
    code: LAYOUT.program({
      concept: "A week that fills up as you swipe",
      after: "const SLIDES = WORDS.slides.length;\n",
      words: {
        eyebrow: "Monday plan",
        cta: "See a plan",
        slides: [
          { kind: "cover", headline: "Plan the week in one sitting", sub: "" },
          { kind: "step", headline: "List every order", sub: "One place, before you think about streets." },
          { kind: "step", headline: "Group stops by area", sub: "Two stops on one street belong on one day." },
          { kind: "stat", headline: "14 to 5", sub: "Missed deliveries a week at Tidewater Cycles." },
          { kind: "cta", headline: "Start on Monday", sub: "" },
        ],
      },
      look: { ends: "pine", ground: "chalk", pics: ["week", "list", "map", "parcels", "route", "dial", "week", "shop"] },
      art: ART.slides,
      layout: LAYOUT.carousel,
    }),
  },
];
