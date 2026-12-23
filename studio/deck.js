/* Slides as real PowerPoint. deckBoxes lays one slide out in points, deckPptx writes the file (text stays editable,
   notes included), and deckProof paints the same boxes to a canvas so a finished slide can be checked before download. */
const hex6 = (c) => c.replace("#", "").toUpperCase();

const DECK_INK = {
  pine: hex6(BRAND.colors.pine),
  chalk: hex6(BRAND.colors.chalk),
  white: hex6(BRAND.colors.white),
  ink: hex6(BRAND.colors.ink),
  apricot: hex6(BRAND.colors.apricot),
  fern: hex6(BRAND.colors.fern),
};
// Fonts every copy of PowerPoint, Keynote and Google Slides has or maps cleanly.
const DECK_SERIF = "Trebuchet MS",
  DECK_SANS = "Arial";

const DECK_LAY = {
  side: {
    box: [404, 0, 316, 405],
    size: "1264x1620",
    use: "title and points on the left, a tall picture filling the right side. For most ideas.",
  },
  flip: { box: [0, 0, 316, 405], size: "1264x1620", use: "the same with the picture on the left. Use it to change the rhythm." },
  number: {
    box: [404, 165, 316, 240],
    size: "1264x960",
    use: "one very big number from the copy at the top right, a picture that shows it to scale underneath, title and points on the left. Only for a slide whose point is a number.",
  },
  band: {
    box: [0, 165, 720, 240],
    size: "2160x720",
    use: "title and one or two short lines across the top, a wide picture across the whole slide below. For a line over time, a path, a crowd or a wide planning board. At most two short points.",
  },
  columns: {
    box: [0, 122, 720, 150],
    size: "2160x450",
    use: "title on top, one wide picture in two to four equal parts, and each point set under its own part. For steps, stages, options or a comparison. Needs two to four points.",
  },
};
const DECK_PIC_SIZE = DECK_LAY.side.size,
  DECK_GROUND = { white: "pure white #FFFFFF", chalk: "warm chalk #F3F6F1", pine: "deep pine #1E4B3C" };

let DECK_CTX = null;
const deckFont = (o, k = 1) =>
  `${o.bold ? 700 : 400} ${o.size * k}px "${o.font}", ${o.font === DECK_SERIF ? '"Segoe UI", ' : ""}sans-serif`;
// 3% of slack, because PowerPoint and the browser don't measure type identically.
const deckW = (t, o) => {
  DECK_CTX ||= document.createElement("canvas").getContext("2d");
  DECK_CTX.font = deckFont({ ...o, size: 100 });
  return ((DECK_CTX.measureText(t).width * o.size) / 100) * 1.03;
};

function deckWrap(runs, w) {
  const lines = [[]];
  let x = 0;
  for (const r of runs)
    for (const word of String(r.t).split(/(?<=\s)|(?<=[-–—])(?=\S)/)) {
      if (!word) continue;
      const bare = deckW(word.trimEnd(), r);
      if (x && x + bare > w) {
        lines.push([]);
        x = 0;
      }
      const L = lines[lines.length - 1],
        last = L[L.length - 1];
      if (last?.r === r) last.t += word;
      else L.push({ r, t: word, x });
      x += deckW(word, r);
    }
  return lines;
}
const deckRuns = (p, o) => (Array.isArray(p) ? p : [{ t: p }]).map((r) => ({ ...o, ...r }));
const DECK_LEAD = { [DECK_SERIF]: 1.16, [DECK_SANS]: 1.15 };
const deckTall = (list, o, w) =>
  list.reduce((a, p, k) => {
    const R = deckRuns(p, o),
      fs = Math.max(...R.map((r) => r.size)),
      fn = R[0].font;
    return a + (deckWrap(R, w - (o.bullet ? 16 : 0)).length * fs * DECK_LEAD[fn] * (o.lh || 100)) / 100 + (k ? o.gap || 0 : 0);
  }, 0);
const deckFit = (make, o, w, h, big, small) => {
  for (let fs = big; fs > small; fs -= fs > 24 ? 1 : 0.5) if (deckTall(make(fs), { ...o, size: fs }, w) <= h) return fs;
  return small;
};
const deckStat = (s) =>
  (`${s.title} ${s.items.join(" ")}`.match(/(?<![\w.])(?:[$€£]\s?)?\d[\d,.]*\s?(?:%|x\b|\+|[MBK]\b)/i) || [""])[0].trim();
const deckLabel = (t) => {
  const m = String(t).match(/^([^:.,]{2,24}):\s+(\S.*)$/);
  return m && !/^https?$/i.test(m[1]) ? { name: m[1].trim(), rest: m[2].trim() } : null;
};

function deckCols(items) {
  const L = items.map((t) => ({ t, l: deckLabel(t) })),
    named = L.filter((x) => x.l);
  return named.length >= 2 && L.length - named.length <= 1
    ? { cols: named.map((x) => x.l), sub: L.find((x) => !x.l)?.t || "" }
    : { cols: L.map((x) => ({ name: "", rest: x.t })), sub: "" };
}

function deckBoxes(s, i = 0) {
  const C = DECK_INK,
    p = s.plan || {},
    lay = DECK_LAY[p.layout] ? p.layout : "side",
    ground = p.ground || (s.dark ? "pine" : "white"),
    panel = p.panel || (s.dark ? "pine" : i % 2 ? "pine" : "chalk"),
    dark = ground === "pine";
  const ink = dark ? C.white : C.pine,
    soft = dark ? C.white : C.ink,
    out = [],
    add = (k, box, o) => out.push({ k, box, ...o }),
    text = (nm, box, list, o) => add("text", box, { nm, list, o });
  const serif = { font: DECK_SERIF, bold: 1, color: ink, lh: 95 },
    sans = { font: DECK_SANS, color: soft, lh: 105 },
    hold = C[panel];
  const at = p.accent && dark ? s.title.toLowerCase().indexOf(p.accent.toLowerCase()) : -1,
    title =
      at < 0
        ? [s.title]
        : [
            [
              { t: s.title.slice(0, at) },
              { t: s.title.slice(at, at + p.accent.length), color: C.apricot },
              { t: s.title.slice(at + p.accent.length) },
            ].filter((r) => r.t),
          ];
  const pic = (box) => (s.pic || s.hasPic ? add("pic", box, {}) : add("rings", box, { pine: panel === "pine" }));
  const setTitle = (x, y, w, h, big, small = 20) => {
    const fs = deckFit(() => title, serif, w, h, big, small),
      o = { ...serif, size: fs },
      th = deckTall(title, o, w);
    text("Title", [x, y, w, Math.ceil(th) + 2], title, o);
    return y + th;
  };
  let logo = [44, 356],
    warn = "";
  if (lay === "band" || lay === "columns") {
    const K = lay === "columns" ? deckCols(s.items) : null,
      sub = K ? (K.sub ? [K.sub] : []) : s.items,
      w = 632,
      L = DECK_LAY[lay].box;
    pic(L);
    const room = (K ? 114 : 150) - 36,
      so = { ...sans, gap: 3 },
      fs = sub.length ? deckFit(() => sub, so, w, K ? 24 : 50, 16, 12) : 0,
      sh = sub.length ? deckTall(sub, { ...so, size: fs }, w) + 8 : 0;
    const tw = K ? w : 540,
      b = setTitle(44, 36, tw, Math.max(28, room - sh), 32, 18);
    if (sub.length) text("Points", [44, b + 6, w, Math.ceil(sh)], sub, { ...so, size: fs });
    if (b + sh > (K ? 122 : 162)) warn = "the words at the top run into the picture";
    if (K) {
      const n = K.cols.length,
        gap = 24,
        cw = (w - gap * (n - 1)) / n,
        make = (fz) =>
          K.cols.map((q) =>
            [
              q.name ? [{ t: q.name, font: DECK_SERIF, bold: 1, size: Math.min(20, fz + 5), color: ink }] : null,
              [{ t: q.rest, bold: q.name ? 0 : 1 }],
            ].filter(Boolean),
          ),
        o = { ...sans, gap: 2 };
      let fz = 15;
      while (fz > 11 && make(fz).some((l) => deckTall(l, { ...o, size: fz }, cw) > 72)) fz -= 0.5;
      make(fz).forEach((l, k) => {
        if (deckTall(l, { ...o, size: fz }, cw) > 78) warn = "the words under the picture don't fit";
        text(`Point ${k + 1}`, [44 + k * (cw + gap), 278, cw, 74], l, { ...o, size: fz });
      });
      logo = [44, 366];
    } else logo = [0, 42, 676];
  } else {
    const flip = lay === "flip",
      x = flip ? 360 : 44,
      w = flip ? 316 : 338,
      base = s.cta ? 272 : 336,
      L = DECK_LAY[lay].box;
    logo = [x, 356];
    if (lay === "number") {
      add("fill", [404, 0, 316, 405], { color: hold, nm: "Panel" });
      pic(L);
      const on = panel === "pine",
        no = { font: DECK_SERIF, bold: 1, color: on ? C.white : C.pine, lh: 90 },
        fs = deckFit(() => [p.number], no, 268, 92, 76, 30);
      text("Number", [428, 28, 268, 90], [p.number], { ...no, size: fs });
      if (p.caption) {
        const co = { font: DECK_SANS, color: on ? C.white : C.ink, lh: 100 },
          cf = deckFit(() => [p.caption], co, 268, 42, 15, 11);
        text("Number label", [428, 119, 268, 42], [p.caption], { ...co, size: cf });
      }
    } else pic(L);
    const y = dark ? 60 : 44,
      b = setTitle(x, y, w, dark ? 150 : 128, dark ? 38 : 32),
      it = s.items,
      one = it.length === 1,
      by = b + (dark ? 14 : 18),
      o = { ...sans, gap: 10, bullet: !one && it.length > 0, bulletColor: dark ? C.apricot : C.fern };
    if (it.length) {
      const h = Math.max(30, base - by),
        bf = deckFit(() => it, o, w, h, 18, 11);
      if (deckTall(it, { ...o, size: bf }, w) > h + 2) warn = "the points don't fit";
      text("Points", [x, by, w, h], it, { ...o, size: bf });
    }
    if (s.cta) {
      const cw = Math.min(w, Math.max(120, deckW(s.cta, { font: DECK_SANS, bold: 1, size: 14 }) + 44));
      text("Button", [x, 288, cw, 38], [s.cta], {
        font: DECK_SANS,
        bold: 1,
        size: 14,
        color: C.pine,
        fill: C.apricot,
        geom: "roundRect",
        round: 50000,
        align: "ctr",
        anchor: "ctr",
        url: s.url,
      });
    }
  }
  add("logo", logo, { kind: dark ? "white" : "color" });
  return { ground: C[ground], boxes: out, warn };
}

function deckPptx(slides, logos, name) {
  const X = (s) =>
      String(s ?? "")
        .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;"),
    E = (n) => Math.round(n * 12700),
    files = [];
  const NS =
      'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"',
    H = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n',
    RT = "http://schemas.openxmlformats.org/officeDocument/2006/relationships/",
    CT = "application/vnd.openxmlformats-officedocument.presentationml.";
  const G = '<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/>',
    put = (nm, data) => files.push({ name: nm, data: typeof data === "string" ? H + data : data }),
    rels = (L) =>
      `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${
        L.map(([id, t, g, ext]) => `<Relationship Id="${id}" Type="${RT}${t}" Target="${X(g)}"${ext ? ' TargetMode="External"' : ""}/>`).join("")
      }</Relationships>`;
  const fill = (c) => `<a:solidFill><a:srgbClr val="${c}"/></a:solidFill>`,
    map =
      '<p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/>',
    over = "<p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr>";
  const theme = (nm) =>
    `<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="${nm}"><a:themeElements><a:clrScheme name="${BRAND.name}">${Object.entries(
      {
        dk1: DECK_INK.ink,
        lt1: DECK_INK.white,
        dk2: DECK_INK.pine,
        lt2: DECK_INK.chalk,
        accent1: DECK_INK.fern,
        accent2: DECK_INK.apricot,
        accent3: hex6(BRAND.colors.leaf),
        accent4: hex6(BRAND.colors.plum),
        accent5: hex6(BRAND.colors.grey),
        accent6: hex6(BRAND.colors.lilac),
        hlink: DECK_INK.pine,
        folHlink: DECK_INK.pine,
      },
    )
      .map(([k, v]) => `<a:${k}><a:srgbClr val="${v}"/></a:${k}>`)
      .join(
        "",
      )}</a:clrScheme><a:fontScheme name="${BRAND.name}"><a:majorFont><a:latin typeface="${DECK_SERIF}"/><a:ea typeface=""/><a:cs typeface=""/></a:majorFont><a:minorFont><a:latin typeface="${DECK_SANS}"/><a:ea typeface=""/><a:cs typeface=""/></a:minorFont></a:fontScheme><a:fmtScheme name="${BRAND.name}"><a:fillStyleLst>${
        '<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>'.repeat(3)
      }</a:fillStyleLst><a:lnStyleLst>${
        '<a:ln w="9525"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln>'.repeat(3)
      }</a:lnStyleLst><a:effectStyleLst>${"<a:effectStyle><a:effectLst/></a:effectStyle>".repeat(3)}</a:effectStyleLst><a:bgFillStyleLst>${
        '<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>'.repeat(3)
      }</a:bgFillStyleLst></a:fmtScheme></a:themeElements></a:theme>`;
  const xf = (x, y, w, h) => `<a:xfrm><a:off x="${E(x)}" y="${E(y)}"/><a:ext cx="${E(w)}" cy="${E(h)}"/></a:xfrm>`;
  const run = (t, o) =>
    `<a:r><a:rPr lang="en-US" sz="${Math.round(o.size * 100)}" b="${o.bold ? 1 : 0}" dirty="0">${fill(o.color)}<a:latin typeface="${o.font}"/>${o.rid ? `<a:hlinkClick r:id="${o.rid}"/>` : ""}</a:rPr><a:t>${X(t)}</a:t></a:r>`;
  const para = (t, o, k) =>
    `<a:p><a:pPr algn="${o.align || "l"}"${
      o.bullet
        ? ` marL="${E(16)}" indent="${E(-16)}"`
        : ' marL="0" indent="0"'
    }><a:lnSpc><a:spcPct val="${o.lh || 100}000"/></a:lnSpc><a:spcBef><a:spcPts val="${k ? Math.round((o.gap || 0) * 100) : 0}"/></a:spcBef>${
      o.bullet
        ? `<a:buClr><a:srgbClr val="${o.bulletColor || o.color}"/></a:buClr><a:buFont typeface="Arial"/><a:buChar char="•"/>`
        : "<a:buNone/>"
    }</a:pPr>${(Array.isArray(t) ? t : [{ t }]).map((r) => run(r.t, { ...o, ...r })).join("")}</a:p>`;
  const shape = (id, nm, [x, y, w, h], list, o = {}) =>
    `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="${nm}">${o.link ? `<a:hlinkClick r:id="${o.link}"/>` : ""}</p:cNvPr><p:cNvSpPr${o.fill ? "" : ' txBox="1"'}/><p:nvPr/></p:nvSpPr><p:spPr>${xf(x, y, w, h)}<a:prstGeom prst="${o.geom || "rect"}"><a:avLst>${
      o.round
        ? `<a:gd name="adj" fmla="val ${o.round}"/>`
        : ""
    }</a:avLst></a:prstGeom>${o.fill ? fill(o.fill) : "<a:noFill/>"}<a:ln><a:noFill/></a:ln></p:spPr><p:txBody><a:bodyPr wrap="square" lIns="0" tIns="0" rIns="0" bIns="0" anchor="${o.anchor || "t"}"><a:noAutofit/></a:bodyPr><a:lstStyle/>${
      list.length
        ? list.map((t, k) => para(t, o, k)).join("")
        : '<a:p><a:endParaRPr lang="en-US"/></a:p>'
    }</p:txBody></p:sp>`;
  const image = (id, nm, alt, rid, [x, y, w, h], crop = [0, 0]) =>
    `<p:pic><p:nvPicPr><p:cNvPr id="${id}" name="${nm}" descr="${X(alt)}"/><p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="${rid}"/><a:srcRect l="${crop[0]}" r="${crop[0]}" t="${crop[1]}" b="${crop[1]}"/><a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr>${xf(x, y, w, h)}<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic>`;
  const over2 = (p, t) => `<Override PartName="${p}" ContentType="${t}"/>`;
  put(
    "[Content_Types].xml",
    `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Default Extension="jpg" ContentType="image/jpeg"/>${
      over2("/ppt/presentation.xml", CT + "presentation.main+xml")
    }${
      over2("/ppt/slideMasters/slideMaster1.xml", CT + "slideMaster+xml")
    }${over2("/ppt/slideLayouts/slideLayout1.xml", CT + "slideLayout+xml")}${over2("/ppt/notesMasters/notesMaster1.xml", CT + "notesMaster+xml")}${
      [1, 2].map((k) => over2(`/ppt/theme/theme${k}.xml`, "application/vnd.openxmlformats-officedocument.theme+xml")).join("")
    }${over2("/docProps/core.xml", "application/vnd.openxmlformats-package.core-properties+xml")}${
      slides.map((s, i) => over2(`/ppt/slides/slide${i + 1}.xml`, CT + "slide+xml") + (s.notes ? over2(`/ppt/notesSlides/notesSlide${i + 1}.xml`, CT + "notesSlide+xml") : "")).join("")
    }</Types>`,
  );
  put(
    "_rels/.rels",
    `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${RT}officeDocument" Target="ppt/presentation.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>`,
  );
  put(
    "docProps/core.xml",
    `<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>${X(name)}</dc:title></cp:coreProperties>`,
  );
  put(
    "ppt/presentation.xml",
    `<p:presentation ${NS}><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:notesMasterIdLst><p:notesMasterId r:id="rId2"/></p:notesMasterIdLst><p:sldIdLst>${
      slides.map((_, i) => `<p:sldId id="${256 + i}" r:id="rId${i + 4}"/>`).join("")
    }</p:sldIdLst><p:sldSz cx="9144000" cy="5143500"/><p:notesSz cx="6858000" cy="9144000"/></p:presentation>`,
  );
  put(
    "ppt/_rels/presentation.xml.rels",
    rels([
      ["rId1", "slideMaster", "slideMasters/slideMaster1.xml"],
      ["rId2", "notesMaster", "notesMasters/notesMaster1.xml"],
      ["rId3", "theme", "theme/theme1.xml"],
      ...slides.map((_, i) => [`rId${i + 4}`, "slide", `slides/slide${i + 1}.xml`]),
    ]),
  );
  put("ppt/theme/theme1.xml", theme(BRAND.name));
  put("ppt/theme/theme2.xml", theme("Notes"));
  put(
    "ppt/slideMasters/slideMaster1.xml",
    `<p:sldMaster ${NS}><p:cSld><p:bg><p:bgPr>${fill("FFFFFF")}<a:effectLst/></p:bgPr></p:bg><p:spTree>${G}</p:spTree></p:cSld>${map}<p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst></p:sldMaster>`,
  );
  put(
    "ppt/slideMasters/_rels/slideMaster1.xml.rels",
    rels([
      ["rId1", "slideLayout", "../slideLayouts/slideLayout1.xml"],
      ["rId2", "theme", "../theme/theme1.xml"],
    ]),
  );
  put(
    "ppt/slideLayouts/slideLayout1.xml",
    `<p:sldLayout ${NS} type="blank"><p:cSld name="Blank"><p:spTree>${G}</p:spTree></p:cSld>${over}</p:sldLayout>`,
  );
  put("ppt/slideLayouts/_rels/slideLayout1.xml.rels", rels([["rId1", "slideMaster", "../slideMasters/slideMaster1.xml"]]));
  const holder = (id, nm, type, idx, body) =>
      `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="${nm}"/><p:cNvSpPr/><p:nvPr><p:ph type="${type}"${idx ? ` idx="${idx}"` : ""}/></p:nvPr></p:nvSpPr><p:spPr>${
        type === "body"
          ? `<a:xfrm><a:off x="685800" y="4343400"/><a:ext cx="5486400" cy="4114800"/></a:xfrm>`
          : `<a:xfrm><a:off x="381000" y="685800"/><a:ext cx="6096000" cy="3429000"/></a:xfrm>`
      }<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr>${body}</p:sp>`,
    blank = '<p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:endParaRPr lang="en-US"/></a:p></p:txBody>';
  put(
    "ppt/notesMasters/notesMaster1.xml",
    `<p:notesMaster ${NS}><p:cSld><p:bg><p:bgPr>${fill("FFFFFF")}<a:effectLst/></p:bgPr></p:bg><p:spTree>${G}${holder(2, "Slide", "sldImg", 2, "")}${holder(3, "Notes", "body", 1, blank)}</p:spTree></p:cSld>${map}</p:notesMaster>`,
  );
  put("ppt/notesMasters/_rels/notesMaster1.xml.rels", rels([["rId1", "theme", "../theme/theme2.xml"]]));
  for (const [k, l] of Object.entries(logos || {})) if (l) put(`ppt/media/logo-${k}.png`, l.data);
  slides.forEach((s, i) => {
    const no = i + 1,
      R = [["rId1", "slideLayout", "../slideLayouts/slideLayout1.xml"]],
      add = (t, g, ext) => {
        R.push([`rId${R.length + 1}`, t, g, ext]);
        return `rId${R.length}`;
      },
      out = [],
      D = deckBoxes(s, i);
    let id = 1;
    for (const b of D.boxes) {
      id++;
      if (b.k === "fill") out.push(shape(id, b.nm, b.box, [], { fill: b.color }));
      else if (b.k === "text")
        out.push(shape(id, b.nm, b.box, b.list, b.o.url ? { ...b.o, link: add("hyperlink", b.o.url, true) } : b.o));
      else if (b.k === "rings") {
        if (s.back) {
          put(`ppt/media/panel${no}.jpg`, s.back);
          out.push(image(id, "Panel", "", add("image", `../media/panel${no}.jpg`), b.box));
        }
      } else if (b.k === "pic") {
        const pic = s.pic,
          r = pic.w / pic.h,
          want = b.box[2] / b.box[3],
          crop = r > want ? [Math.round((1 - want / r) * 50000), 0] : [0, Math.round((1 - r / want) * 50000)];
        put(`ppt/media/image${no}.${pic.ext}`, pic.data);
        out.push(image(id, "Picture", pic.alt || "", add("image", `../media/image${no}.${pic.ext}`), b.box, crop));
      } else {
        const L = logos?.[b.kind],
          w = L && (15 * L.w) / L.h;
        if (L)
          out.push(
            image(id, `${BRAND.name} logo`, BRAND.name, add("image", `../media/logo-${b.kind}.png`), [
              b.box[2] ? b.box[2] - w : b.box[0],
              b.box[1],
              w,
              15,
            ]),
          );
      }
    }
    if (s.notes) add("notesSlide", `../notesSlides/notesSlide${no}.xml`);
    put(
      `ppt/slides/slide${no}.xml`,
      `<p:sld ${NS}><p:cSld><p:bg><p:bgPr>${fill(D.ground)}<a:effectLst/></p:bgPr></p:bg><p:spTree>${G}${out.join("")}</p:spTree></p:cSld>${over}</p:sld>`,
    );
    put(`ppt/slides/_rels/slide${no}.xml.rels`, rels(R));
    if (s.notes) {
      put(
        `ppt/notesSlides/notesSlide${no}.xml`,
        `<p:notes ${NS}><p:cSld><p:spTree>${G}${holder(2, "Slide", "sldImg", 0, "")}${holder(
          3,
          "Notes",
          "body",
          1,
          `<p:txBody><a:bodyPr/><a:lstStyle/>${String(s.notes)
            .split(/\n+/)
            .map((t) => `<a:p><a:r><a:rPr lang="en-US"/><a:t>${X(t)}</a:t></a:r></a:p>`)
            .join("")}</p:txBody>`,
        )}</p:spTree></p:cSld>${over}</p:notes>`,
      );
      put(
        `ppt/notesSlides/_rels/notesSlide${no}.xml.rels`,
        rels([
          ["rId1", "notesMaster", "../notesMasters/notesMaster1.xml"],
          ["rId2", "slide", `../slides/slide${no}.xml`],
        ]),
      );
    }
  });
  return new Blob([makeZip(files)], { type: "application/vnd.openxmlformats-officedocument.presentationml.presentation" });
}

async function deckPicture(blob, alt, scale = 3, jpg = false, box = DECK_LAY.side.box) {
  const im = await createImageBitmap(blob),
    k = Math.min(1, Math.max((box[2] * scale) / im.width, (box[3] * scale) / im.height)),
    cv = document.createElement("canvas");
  cv.width = Math.round(im.width * k);
  cv.height = Math.round(im.height * k);
  const x = cv.getContext("2d");
  if (jpg) {
    x.fillStyle = "#fff";
    x.fillRect(0, 0, cv.width, cv.height);
  }
  x.imageSmoothingQuality = "high";
  x.drawImage(im, 0, 0, cv.width, cv.height);
  const b = await new Promise((r) => cv.toBlob(r, jpg ? "image/jpeg" : "image/png", 0.88));
  return { data: new Uint8Array(await b.arrayBuffer()), ext: jpg ? "jpg" : "png", w: cv.width, h: cv.height, alt };
}
async function deckLogo(kind, draw) {
  const cv = document.createElement("canvas"),
    x = cv.getContext("2d");
  cv.width = 600;
  cv.height = 90;
  const w = Math.ceil(draw(x, kind, 0, 5, 80)) || 432;
  cv.width = w + 4;
  draw(x, kind, 0, 5, 80);
  const b = await new Promise((r) => cv.toBlob(r, "image/png"));
  return { data: new Uint8Array(await b.arrayBuffer()), w: cv.width, h: cv.height };
}

async function deckRings(pine, most = 1400) {
  const cv = document.createElement("canvas"),
    x = cv.getContext("2d");
  cv.width = 948;
  cv.height = 1215;
  x.fillStyle = "#" + (pine ? DECK_INK.pine : DECK_INK.chalk);
  x.fillRect(0, 0, 948, 1215);
  x.strokeStyle = pine ? "rgba(111,185,143,.3)" : "rgba(30,75,60,.16)";
  x.lineWidth = 4;
  for (let r = 170; r < most; r += 170) {
    x.beginPath();
    x.arc(948, 1215, r, 0, 7);
    x.stroke();
  }
  const b = await new Promise((r) => cv.toBlob(r, "image/jpeg", 0.92));
  return new Uint8Array(await b.arrayBuffer());
}

async function deckFile(slides, blobs, logos, name, limit) {
  let file = null;
  for (const [scale, jpg] of [
    [4, false],
    [3, true],
    [2, true],
    [1.5, true],
  ]) {
    const L = [];
    for (let i = 0; i < slides.length; i++)
      L.push({
        ...slides[i],
        back: blobs[i]
          ? null
          : await deckRings(
              deckBoxes(slides[i], i).boxes.some((b) => b.k === "rings" && b.pine),
              slides[i].dark ? 940 : 1400,
            ),
        pic: blobs[i] ? await deckPicture(blobs[i].blob, blobs[i].alt, scale, jpg, DECK_LAY[slides[i].plan?.layout]?.box) : null,
      });
    file = deckPptx(L, logos, name);
    if (file.size <= limit) break;
  }
  return file;
}

async function deckProof(s, i, blob, logos, k = 2) {
  const D = deckBoxes({ ...s, hasPic: !!blob }, i),
    cv = Object.assign(document.createElement("canvas"), { width: 720 * k, height: 405 * k }),
    x = cv.getContext("2d"),
    bmp = (d) => createImageBitmap(d instanceof Blob ? d : new Blob([d]));
  x.scale(k, k);
  x.fillStyle = "#" + D.ground;
  x.fillRect(0, 0, 720, 405);
  x.textBaseline = "alphabetic";
  for (const b of D.boxes) {
    const [bx, by, bw, bh] = b.box;
    if (b.k === "fill") {
      x.fillStyle = "#" + b.color;
      x.fillRect(bx, by, bw, bh);
    } else if (b.k === "rings") x.drawImage(await bmp(await deckRings(b.pine, s.dark ? 940 : 1400)), bx, by, bw, bh);
    else if (b.k === "pic") {
      const im = await bmp(blob),
        r = Math.max(bw / im.width, bh / im.height),
        sw = bw / r,
        sh = bh / r;
      x.drawImage(im, (im.width - sw) / 2, (im.height - sh) / 2, sw, sh, bx, by, bw, bh);
    } else if (b.k === "logo") {
      const L = logos?.[b.kind];
      if (L) {
        const w = (15 * L.w) / L.h;
        x.drawImage(await bmp(L.data), bw ? bw - w : bx, by, w, 15);
      }
    } else {
      const o = b.o;
      if (o.fill) {
        x.fillStyle = "#" + o.fill;
        x.beginPath();
        x.roundRect(bx, by, bw, bh, o.round ? bh / 2 : 0);
        x.fill();
      }
      let y = by + (o.anchor === "ctr" ? (bh - deckTall(b.list, o, bw)) / 2 : 0);
      const pad = o.bullet ? 16 : 0;
      b.list.forEach((p, n) => {
        if (n) y += o.gap || 0;
        const R = deckRuns(p, o),
          fs = Math.max(...R.map((r) => r.size)),
          lh = (fs * DECK_LEAD[R[0].font] * (o.lh || 100)) / 100;
        deckWrap(R, bw - pad).forEach((line, q) => {
          const base = y + lh * 0.79;
          if (!q && pad) {
            x.fillStyle = "#" + o.bulletColor;
            x.beginPath();
            x.arc(bx + 4, base - fs * 0.3, fs * 0.13, 0, 7);
            x.fill();
          }
          const total = line.reduce((a, g) => a + deckW(g.t, g.r), 0),
            left = bx + pad + (o.align === "ctr" ? (bw - total) / 2 : 0);
          for (const g of line) {
            x.font = deckFont(g.r);
            x.fillStyle = "#" + g.r.color;
            x.fillText(g.t, left + g.x, base);
          }
          y += lh;
        });
      });
    }
  }
  return { cv, warn: D.warn };
}
async function deckSheets(cvs) {
  const out = [];
  for (let a = 0; a < cvs.length; a += 4) {
    const L = cvs.slice(a, a + 4),
      rows = Math.ceil(L.length / 2),
      cv = Object.assign(document.createElement("canvas"), { width: L.length > 1 ? 1460 : 720, height: rows * 415 }),
      x = cv.getContext("2d");
    x.fillStyle = "#808080";
    x.fillRect(0, 0, cv.width, cv.height);
    L.forEach((q, j) => x.drawImage(q, (j % 2) * 740, (j >> 1) * 415, 720, 405));
    out.push(await new Promise((r) => cv.toBlob(r, "image/jpeg", 0.92)));
  }
  return out.slice(0, 5);
}
