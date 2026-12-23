/* Finished documents on canvas: ebook, one-pager and infographic. Each builder takes the structured JSON that docPrompt
   asks for, lays it out page by page, and docPdf writes the pages into a PDF with clickable links. Exposes window.Docs. */
(function (g) {
  const svgSrc = (s) => "data:image/svg+xml;charset=utf-8," + encodeURIComponent(s);
  const DOC_KINDS = {
    ebook: { label: "ebook", file: "ebook", W: 1275, H: 1650 },
    onepager: { label: "one-pager", file: "one-pager", W: 1275, H: 1650 },
    infographic: { label: "infographic", file: "infographic", W: 1080, H: 0 },
  };
  const DOC_C = { ...BRAND.colors, mute: BRAND.colors.grey, line: BRAND.colors.mist };
  const DOC_SERIF = BRAND.fonts.head,
    DOC_SANS = BRAND.fonts.body;

  const DOC_BLOCKS = `Blocks (array "blocks"), each one object:
{"t":"h","text":"subsection heading"} · {"t":"p","text":"paragraph; **bold** allowed"} · {"t":"bullets","items":["..."]} · {"t":"steps","items":["..."]}
{"t":"quote","text":"verbatim quote","who":"Name, role"} · {"t":"tip","text":"tip text"} · {"t":"check","title":"Checklist title","items":["..."]}
{"t":"table","head":["..",".."],"rows":[["..",".."]]} · {"t":"takeaways","items":["..."]} · {"t":"figure","n":1,"caption":"..."} · {"t":"stat","value":"31","label":"what it measures","source":"who said it"}`;
  function docPrompt(kind, c, copy) {
    const base = `You are laying out a finished Northwind ${DOC_KINDS[kind].label} from its approved copy. Return ONLY JSON.
Keep the copy's words (you may trim to fit); never invent facts, numbers, quotes or customers. Drop everything that is not for the reader: alternative title options (pick the first), notes to reps or designers, character counts, form/gate copy, SEO fields, [VERIFY] notes stay visible as written. No em dashes.
Piece: ${c.title}.${c.from ? ` Source: ${c.from}.` : ""} Call to action: ${c.cta || "Learn more"}${c.url ? " at " + c.url : ""}.
Figures appear in the copy as [FIGURE n: ...]; place each with a figure block using the same n, near the text it supports.`;
    if (kind === "ebook")
      return `${base}
Shape: {"title":"","subtitle":"","forWho":"one line: who it's for and what they'll be able to do","summary":"the executive summary paragraph",
"chapters":[{"title":"chapter title without 'Chapter N'","blocks":[...]}], "back":[{"title":"Putting it into practice" etc,"blocks":[...]}],
"cta":{"headline":"","line":"","button":""}}
Every chapter keeps its substance, pull quote, tip, tool (checklist/table/steps), takeaways and figure.
${DOC_BLOCKS}

COPY:
${copy}`;
    if (kind === "onepager")
      return `${base}
It must fit ONE letter page at full type size, so condense the copy to these hard budgets (count the words; tighten sentences, keep the meaning and every approved number): about 230 words in total.
Shape: {"eyebrow":"2-4 words","headline":"under 60 characters","sub":"one sentence, max 14 words","problem":{"title":"","text":"max 40 words"},"pov":{"title":"","text":"max 40 words"},
"points":[{"title":"max 6 words","text":"max 22 words"} x3],"proof":[{"value":"approved number","label":"","source":"customer or source"}] (0-3, only approved numbers in the copy),
"quote":{"text":"max 25 words","who":""} or null,"next":{"headline":"max 8 words","text":"max 16 words","button":""}}

COPY:
${copy}`;
    return `${base}
It is one tall graphic people read top to bottom in a feed or a PDF: 5-8 sections, each short.
Shape: {"eyebrow":"2-4 words","title":"under 60 characters","sub":"one sentence","structure":"steps|list|compare|timeline",
"sections":[{"heading":"max 6 words","text":"max 20 words","stat":{"value":"","label":""} or null}],"compare":{"leftTitle":"","rightTitle":"","rows":[["left","right"]]} or null,
"source":"source line for every number used","cta":{"line":"","button":""}}

COPY:
${copy}`;
  }

  function docRuns(text) {
    const out = [];
    String(text || "")
      .replace(/\s+/g, " ")
      .split(/(\*\*[^*]+\*\*)/)
      .forEach((p) => {
        if (!p) return;
        const b = /^\*\*[^*]+\*\*$/.test(p);
        (b ? p.slice(2, -2) : p).split(/(\s+)/).forEach((w) => {
          if (w) out.push({ w, b });
        });
      });
    return out;
  }
  function docWrap(x, text, maxW, size, weight = 400, family = DOC_SANS) {
    const runs = docRuns(text),
      lines = [];
    let line = [],
      w = 0;
    const f = (b) => `${b ? Math.max(weight, 700) : weight} ${size}px ${family}`;
    for (const r of runs) {
      x.font = f(r.b);
      const rw = x.measureText(r.w).width;
      if (/^\s+$/.test(r.w)) {
        if (line.length) {
          line.push({ ...r, rw });
          w += rw;
        }
        continue;
      }
      if (w + rw > maxW && line.length) {
        while (line.length && /^\s+$/.test(line[line.length - 1].w)) line.pop();
        lines.push(line);
        line = [];
        w = 0;
      }
      line.push({ ...r, rw });
      w += rw;
    }
    while (line.length && /^\s+$/.test(line[line.length - 1].w)) line.pop();
    if (line.length) lines.push(line);
    return {
      lines,
      draw(X, Y, lh, color, boldColor, ls = lines, g = x) {
        (ls || lines).forEach((ln, i) => {
          let cx = X;
          ln.forEach((r) => {
            g.font = f(r.b);
            g.fillStyle = r.b && boldColor ? boldColor : color;
            g.fillText(r.w, cx, Y + i * lh);
            cx += r.rw;
          });
        });
      },
    };
  }
  function docBal(x, text, maxW, size, weight, family) {
    let t = docWrap(x, text, maxW, size, weight, family);
    if (t.lines.length < 2) return t;
    for (let w = maxW - 20; w > maxW * 0.6; w -= 20) {
      const last = t.lines[t.lines.length - 1].filter((r) => !/^\s+$/.test(r.w)).length;
      if (last >= 2) break;
      const n = docWrap(x, text, w, size, weight, family);
      if (n.lines.length > t.lines.length) break;
      t = n;
    }
    return t;
  }
  function docRR(x, X, Y, w, h, r, fill, stroke, lw = 2) {
    x.beginPath();
    x.roundRect(X, Y, w, h, r);
    if (fill) {
      x.fillStyle = fill;
      x.fill();
    }
    if (stroke) {
      x.strokeStyle = stroke;
      x.lineWidth = lw;
      x.stroke();
    }
  }
  function docRings(x, W, H, color, alpha, cx = W * 1.02, cy = H * 1.02, n = 7, s = Math.min(W, H) * 0.16) {
    x.save();
    x.globalAlpha = alpha;
    x.strokeStyle = color;
    x.lineWidth = Math.max(2, Math.min(W, H) * 0.003);
    for (let i = 1; i <= n; i++) {
      x.beginPath();
      x.arc(cx, cy, s * i * (1 + i * 0.08), 0, Math.PI * 2);
      x.stroke();
    }
    x.restore();
  }
  async function docImg(url) {
    if (!url) return null;
    return new Promise((res) => {
      const im = new Image();
      im.crossOrigin = "anonymous";
      im.onload = () => res(im);
      im.onerror = () => res(null);
      im.src = url;
    });
  }
  async function docLogo(kind) {
    return docImg(svgSrc(logoSvg(kind)));
  }
  function docDrawLogo(x, im, X, Y, h, alignRight) {
    if (!im) return 0;
    const w = h * (im.naturalWidth / im.naturalHeight || 5.4);
    x.drawImage(im, alignRight ? X - w : X, Y, w, h);
    return w;
  }
  function docPill(x, label, X, Y, h, fill, text, stroke) {
    x.font = `700 ${Math.round(h * 0.42)}px ${DOC_SANS}`;
    const w = x.measureText(label.toUpperCase()).width + h * 1.3;
    docRR(x, X, Y, w, h, h / 2, fill, stroke, Math.max(2, h * 0.05));
    x.fillStyle = text;
    x.textBaseline = "middle";
    x.fillText(label.toUpperCase(), X + h * 0.65, Y + h / 2 + 1);
    x.textBaseline = "alphabetic";
    return w;
  }
  function docButton(x, label, X, Y, h) {
    x.font = `700 ${Math.round(h * 0.4)}px ${DOC_SANS}`;
    const w = x.measureText(label).width + h * 1.1;
    docRR(x, X, Y, w, h, h / 2, DOC_C.apricot);
    x.fillStyle = DOC_C.ink;
    x.textBaseline = "middle";
    x.fillText(label, X + h * 0.55, Y + h / 2 + 1);
    x.textBaseline = "alphabetic";
    return { x: X, y: Y, w, h };
  }

  async function docEbook(spec, key, c, opts) {
    const { W, H } = DOC_KINDS.ebook,
      M = 150,
      colX = 150,
      colW = 975,
      top = 150,
      bottom = H - 136;
    const logoW = await docLogo("white");
    const figs = {};
    for (const ch of [...(spec.chapters || []), ...(spec.back || [])])
      for (const b of ch.blocks || [])
        if (b.t === "figure" && !figs[b.n]) {
          figs[b.n] = c.figure ? await c.figure(b.n) : null;
        }
    const pages = [],
      toc = [],
      links = [];
    const newPage = (fn) => {
      const cv = document.createElement("canvas");
      cv.width = W;
      cv.height = H;
      const x = cv.getContext("2d");
      x.fillStyle = DOC_C.white;
      x.fillRect(0, 0, W, H);
      fn?.(x);
      pages.push({ cv, x });
      return x;
    };
    const foot = (x, n) => {
      x.font = `600 17px ${DOC_SANS}`;
      x.fillStyle = DOC_C.mute;
      x.fillText(spec.title || c.title, colX, H - 80);
      x.textAlign = "right";
      x.fillText(String(n), W - M, H - 80);
      x.textAlign = "left";
      x.fillStyle = DOC_C.line;
      x.fillRect(colX, H - 112, W - M - colX, 2);
    };

    newPage((x) => {
      x.fillStyle = DOC_C.pine;
      x.fillRect(0, 0, W, H);
      docRings(x, W, H, DOC_C.white, 0.07);
      docPill(x, "Ebook", M, M, 56, null, DOC_C.fern, DOC_C.fern);
      const t = docBal(x, spec.title || c.title, W - 2 * M - 80, 104, 600, DOC_SERIF);
      t.draw(M, M + 56 + 330, 114, DOC_C.white);
      let y = M + 56 + 330 + t.lines.length * 114 + 30;
      x.fillStyle = DOC_C.fern;
      x.beginPath();
      x.roundRect(M, y, 170, 10, 5);
      x.fill();
      y += 70;
      const s = docWrap(x, spec.subtitle || "", W - 2 * M - 160, 40, 400);
      s.draw(M, y, 56, DOC_C.chalk);
      y += s.lines.length * 56 + 30;
      if (spec.forWho) {
        const f = docWrap(x, spec.forWho, W - 2 * M - 260, 26, 400);
        f.draw(M, y, 38, "rgba(255,255,255,.78)");
      }
      if (c.from) {
        const fw = docWrap(x, `From ${c.from}`, W - 2 * M - 380, 22, 600);
        const ls = fw.lines.slice(0, 2);
        fw.draw(M, H - M - 10 - (ls.length - 1) * 32, 32, "rgba(255,255,255,.85)", null, ls);
      }
      docDrawLogo(x, logoW, W - M, H - M - 52, 52, true);
    });

    const tocPage = pages.length;
    newPage();

    let x = null,
      y = 0,
      pageNo = pages.length;
    const room = (h) => y + h <= bottom;
    const brk = () => {
      x = newPage();
      pageNo = pages.length;
      foot(x, pageNo);
      y = top;
    };
    const ensure = (h) => {
      if (!x || !room(h)) brk();
    };
    const para = (text, size = 24, lh = 38, color = DOC_C.ink, w = colW, X = colX, weight = 400) => {
      const t = docWrap(x, text, w, size, weight);
      let i = 0;
      while (i < t.lines.length) {
        if (!room(lh)) brk();
        const can = Math.max(1, Math.floor((bottom - y) / lh));
        const part = t.lines.slice(i, i + can);
        t.draw(X, y + size, lh, color, DOC_C.pine, part, x);
        y += part.length * lh;
        i += part.length;
      }
    };
    const block = (b) => {
      if (b.t === "h") {
        const t = docWrap(x, b.text, colW, 36, 600, DOC_SERIF);
        ensure(t.lines.length * 44 + 110);
        y += 26;
        t.draw(colX, y + 36, 44, DOC_C.pine, null, null, x);
        y += t.lines.length * 44 + 26;
      } else if (b.t === "p") {
        para(b.text);
        y += 22;
      } else if (b.t === "bullets" || b.t === "steps") {
        (b.items || []).forEach((it, i) => {
          const t = docWrap(x, it, colW - 54, 24, 400);
          ensure(Math.min(3, t.lines.length) * 38 + 10);
          if (b.t === "steps") {
            docRR(x, colX, y + 4, 36, 36, 18, DOC_C.fern);
            x.font = `700 19px ${DOC_SANS}`;
            x.fillStyle = DOC_C.white;
            x.textAlign = "center";
            x.fillText(String(i + 1), colX + 18, y + 29);
            x.textAlign = "left";
          } else {
            x.fillStyle = DOC_C.fern;
            x.beginPath();
            x.arc(colX + 10, y + 16, 6, 0, Math.PI * 2);
            x.fill();
          }
          para(it, 24, 38, DOC_C.ink, colW - 54, colX + 54);
          y += 12;
        });
        y += 14;
      } else if (b.t === "quote") {
        const t = docWrap(x, `“${String(b.text || "").replace(/^["“]|["”]$/g, "")}”`, colW - 60, 36, 500, DOC_SERIF);
        const h = t.lines.length * 48 + (b.who ? 60 : 20);
        ensure(h + 40);
        y += 20;
        x.fillStyle = DOC_C.fern;
        x.fillRect(colX, y, 8, h - 10);
        t.draw(colX + 44, y + 36, 48, DOC_C.pine, null, null, x);
        if (b.who) {
          x.font = `600 21px ${DOC_SANS}`;
          x.fillStyle = DOC_C.mute;
          x.fillText(b.who, colX + 44, y + t.lines.length * 48 + 34);
        }
        y += h + 30;
      } else if (b.t === "tip" || b.t === "takeaways" || b.t === "check") {
        const dark = b.t === "takeaways",
          items = b.t === "tip" ? [b.text] : b.items || [],
          pad = 44,
          iw = colW - 2 * pad - (b.t === "tip" ? 0 : 50);
        const ws = items.map((it) => docWrap(x, it, iw, 23, 400)),
          h = 100 + ws.reduce((s, t) => s + t.lines.length * 36 + 14, 0) + 20;
        ensure(Math.min(h, bottom - top));
        y += 10;
        docRR(x, colX, y, colW, h, 24, dark ? DOC_C.pine : b.t === "tip" ? DOC_C.chalk : DOC_C.paper);
        x.font = `700 20px ${DOC_SANS}`;
        x.fillStyle = dark ? DOC_C.fern : DOC_C.pine;
        x.fillText(
          (b.t === "tip" ? "Try this" : b.t === "takeaways" ? "Key takeaways" : b.title || "Checklist").toUpperCase(),
          colX + pad,
          y + 60,
        );
        let yy = y + 100;
        ws.forEach((t) => {
          if (b.t === "check") {
            docRR(x, colX + pad, yy - 2, 28, 28, 6, DOC_C.white, DOC_C.pine, 2.5);
          } else if (b.t === "takeaways") {
            x.strokeStyle = DOC_C.fern;
            x.lineWidth = 4;
            x.beginPath();
            x.moveTo(colX + pad + 2, yy + 12);
            x.lineTo(colX + pad + 11, yy + 22);
            x.lineTo(colX + pad + 28, yy + 2);
            x.stroke();
          }
          t.draw(
            colX + pad + (b.t === "tip" ? 0 : 50),
            yy + 21,
            36,
            dark ? DOC_C.white : DOC_C.ink,
            dark ? DOC_C.white : DOC_C.pine,
            null,
            x,
          );
          yy += t.lines.length * 36 + 14;
        });
        y += h + 34;
      } else if (b.t === "table") {
        const cols = (b.head || []).length || (b.rows?.[0] || []).length || 1,
          cw = colW / cols;
        const rowH = (r) => 24 + Math.max(...r.map((cell) => docWrap(x, String(cell), cw - 32, 21, 400).lines.length)) * 32;
        const head = b.head || [];
        ensure((head.length ? rowH(head) : 0) + (b.rows?.[0] ? rowH(b.rows[0]) : 0) + 20);
        y += 10;
        const drawRow = (r, hd, i) => {
          const h = rowH(r);
          if (!room(h)) {
            brk();
            if (!hd && head.length) drawRow(head, true, 0);
          }
          x.fillStyle = hd ? DOC_C.pine : i % 2 ? DOC_C.white : DOC_C.paper;
          x.fillRect(colX, y, colW, h);
          r.forEach((cell, k) => {
            const t = docWrap(x, String(cell), cw - 32, 21, hd ? 700 : 400);
            t.draw(colX + k * cw + 16, y + 34, 32, hd ? DOC_C.white : DOC_C.ink, DOC_C.pine);
          });
          y += h;
        };
        if (head.length) drawRow(head, true, 0);
        (b.rows || []).forEach((r, i) => drawRow(r, false, i));
        x.strokeStyle = DOC_C.line;
        x.lineWidth = 2;
        y += 40;
      } else if (b.t === "figure") {
        const im = figs[b.n];
        if (!im) {
          return;
        }
        const w = colW,
          h = Math.min((w * im.naturalHeight) / im.naturalWidth, 640);
        const ww = (h * im.naturalWidth) / im.naturalHeight;
        ensure(h + 90);
        y += 10;
        x.save();
        x.beginPath();
        x.roundRect(colX, y, ww, h, 18);
        x.clip();
        x.drawImage(im, colX, y, ww, h);
        x.restore();
        if (b.caption) {
          x.font = `italic 400 19px ${DOC_SANS}`;
          x.fillStyle = DOC_C.mute;
          const t = docWrap(x, b.caption, colW, 19, 400);
          t.draw(colX, y + h + 34, 28, DOC_C.mute);
          y += t.lines.length * 28;
        }
        y += h + 60;
      } else if (b.t === "stat") {
        ensure(190);
        y += 10;
        x.font = `600 110px ${DOC_SERIF}`;
        x.fillStyle = DOC_C.pine;
        x.fillText(String(b.value || ""), colX, y + 100);
        const vw = x.measureText(String(b.value || "")).width;
        const t = docWrap(x, b.label || "", colW - vw - 50, 24, 600);
        t.draw(colX + vw + 40, y + 52, 34, DOC_C.ink);
        if (b.source) {
          x.font = `400 18px ${DOC_SANS}`;
          x.fillStyle = DOC_C.mute;
          x.fillText(b.source, colX + vw + 40, y + 60 + t.lines.length * 34);
        }
        y += 160;
      }
    };
    const opener = (label, title) => {
      x = newPage();
      pageNo = pages.length;
      foot(x, pageNo);
      const t = docBal(x, title, colW - 60, 62, 600, DOC_SERIF),
        bh = Math.max(440, 110 + 50 + 66 + t.lines.length * 72 + 30);
      x.fillStyle = DOC_C.pine;
      x.fillRect(0, 0, W, bh);
      docRings(x, W, bh, DOC_C.white, 0.07, W * 1.05, bh + 40, 6, 100);
      docPill(x, label, colX, 110, 46, null, DOC_C.fern, DOC_C.fern);
      t.draw(colX, 110 + 46 + 86, 72, DOC_C.white);
      toc.push({ label, title, page: pageNo });
      y = bh + 80;
    };
    (spec.chapters || []).forEach((ch, i) => {
      opener(`Chapter ${i + 1}`, ch.title || "");
      (ch.blocks || []).forEach(block);
    });
    (spec.back || []).forEach((bk) => {
      opener("Next steps", bk.title || "");
      (bk.blocks || []).forEach(block);
    });

    const ctaBtn = spec.cta?.button || c.cta || "Learn more",
      ctaUrl = c.url || "";
    const ch = docWrap(x, spec.cta?.headline || "Take the next step", colW - 120, 52, 600, DOC_SERIF),
      cl = docWrap(x, spec.cta?.line || "", colW - 120, 26, 400),
      panelH = 70 + ch.lines.length * 60 + 24 + cl.lines.length * 40 + 30 + 88 + 60;
    if (x && y + 60 + panelH <= bottom) {
      const py = bottom - panelH;
      docRR(x, colX, py, colW, panelH, 28, DOC_C.pine);
      ch.draw(colX + 60, py + 70 + 40, 60, DOC_C.white);
      cl.draw(colX + 60, py + 70 + ch.lines.length * 60 + 44, 40, DOC_C.chalk);
      const by = py + panelH - 60 - 88,
        bt = docButton(x, ctaBtn, colX + 60, by, 88);
      if (ctaUrl) links.push({ page: pages.length - 1, rect: [bt.x, bt.y, bt.w, bt.h], url: ctaUrl });
      docDrawLogo(x, logoW, colX + colW - 60, by + 88 - 44, 44, true);
    } else
      newPage((x2) => {
        x2.fillStyle = DOC_C.pine;
        x2.fillRect(0, 0, W, H);
        docRings(x2, W, H, DOC_C.white, 0.07);
        const t = docWrap(x2, spec.cta?.headline || "Take the next step", W - 2 * M - 120, 84, 600, DOC_SERIF);
        t.draw(M, 420, 94, DOC_C.white);
        let yy = 420 + t.lines.length * 94 + 30;
        const l = docWrap(x2, spec.cta?.line || "", W - 2 * M - 200, 32, 400);
        l.draw(M, yy, 48, DOC_C.chalk);
        yy += l.lines.length * 48 + 70;
        const bt = docButton(x2, spec.cta?.button || c.cta || "Learn more", M, yy, 104);
        const url = c.url || "";
        if (url) {
          links.push({ page: pages.length - 1, rect: [bt.x, bt.y, bt.w, bt.h], url });
          x2.font = `600 24px ${DOC_SANS}`;
          x2.fillStyle = "rgba(255,255,255,.8)";
          x2.fillText(url.replace(/^https?:\/\//, ""), M, yy + 104 + 60);
        }
        docDrawLogo(x2, logoW, W - M, H - M - 52, 52, true);
      });

    {
      const x2 = pages[tocPage].x;
      foot(x2, tocPage + 1);
      x2.font = `600 72px ${DOC_SERIF}`;
      x2.fillStyle = DOC_C.pine;
      x2.fillText("Contents", colX, 260);
      let yy = 380;
      toc.forEach((e) => {
        x2.font = `700 18px ${DOC_SANS}`;
        x2.fillStyle = DOC_C.fern;
        x2.fillText(e.label.toUpperCase(), colX, yy);
        const t = docWrap(x2, e.title, colW - 120, 30, 600, DOC_SERIF);
        t.draw(colX, yy + 44, 38, DOC_C.pine);
        x2.font = `600 26px ${DOC_SANS}`;
        x2.fillStyle = DOC_C.ink;
        x2.textAlign = "right";
        x2.fillText(String(e.page), colX + colW, yy + 44);
        x2.textAlign = "left";
        yy += 44 + t.lines.length * 38 + 34;
      });
      if (spec.summary) {
        yy += 30;
        x2.fillStyle = DOC_C.line;
        x2.fillRect(colX, yy, colW, 2);
        yy += 80;
        x2.font = `700 18px ${DOC_SANS}`;
        x2.fillStyle = DOC_C.fern;
        x2.fillText("OVERVIEW", colX, yy);
        const sm = docWrap(x2, spec.summary, colW, 26, 400);
        sm.draw(colX, yy + 50, 42, DOC_C.ink, DOC_C.pine, sm.lines.slice(0, Math.max(1, Math.floor((bottom - yy - 50) / 42))));
      }
    }
    return { pages: pages.map((p) => p.cv), links, pt: [612, 792] };
  }

  async function docOnePager(spec, key, c) {
    const { W, H } = DOC_KINDS.onepager,
      M = 96,
      logoW = await docLogo("white");
    for (let body = 24; body >= 19; body -= 1) {
      const cv = document.createElement("canvas");
      cv.width = W;
      cv.height = H;
      const x = cv.getContext("2d"),
        links = [];
      x.fillStyle = DOC_C.white;
      x.fillRect(0, 0, W, H);

      const ht = docBal(x, spec.headline || "", W - 2 * M - 160, 62, 600, DOC_SERIF),
        hs = docWrap(x, spec.sub || "", W - 2 * M - 200, 25, 400);
      const top = 72,
        hb = top + 44 + 86,
        bandH = hb + (ht.lines.length - 1) * 70 + 34 + hs.lines.length * 36 + 48;
      x.fillStyle = DOC_C.pine;
      x.fillRect(0, 0, W, bandH);
      docRings(x, W, bandH, DOC_C.white, 0.07, W * 1.02, bandH * 1.1, 6, 90);
      docPill(x, spec.eyebrow || "Point of view", M, top, 44, null, DOC_C.fern, DOC_C.fern);
      ht.draw(M, hb, 70, DOC_C.white);
      hs.draw(M, hb + (ht.lines.length - 1) * 70 + 58, 36, DOC_C.chalk);
      let y = bandH + 64;
      const lh = Math.round(body * 1.45);

      const cw = (W - 2 * M - 60) / 2;
      let colH = 0;
      [spec.problem, spec.pov].forEach((s, i) => {
        if (!s) return;
        const X = M + i * (cw + 60);
        x.font = `700 ${Math.round(body * 0.8)}px ${DOC_SANS}`;
        x.fillStyle = DOC_C.fern;
        x.fillText(String(s.title || (i ? "Our point of view" : "The problem")).toUpperCase(), X, y);
        const t = docWrap(x, s.text || "", cw, body, 400);
        t.draw(X, y + 24 + body, lh, DOC_C.ink, DOC_C.pine);
        colH = Math.max(colH, 24 + t.lines.length * lh);
      });
      y += colH + 44;

      x.font = `600 34px ${DOC_SERIF}`;
      x.fillStyle = DOC_C.pine;
      x.fillText(`How ${BRAND.name} helps`, M, y + 26);
      y += 50;
      const pts = (spec.points || []).slice(0, 3),
        pw = (W - 2 * M - 2 * 30) / Math.max(1, pts.length);
      const pws = pts.map((p) => ({
        t: docBal(x, p.title || "", pw - 60, 30, 600, DOC_SERIF),
        b: docWrap(x, p.text || "", pw - 60, body, 400),
      }));
      const ph = 28 + 40 + 14 + Math.max(...pws.map((p) => p.t.lines.length * 36 + 12 + p.b.lines.length * lh), 0) + 24;
      pts.forEach((p, i) => {
        const X = M + i * (pw + 30);
        docRR(x, X, y, pw, ph, 22, DOC_C.paper);
        docRR(x, X + 30, y + 28, 40, 40, 20, DOC_C.fern);
        x.font = `700 20px ${DOC_SANS}`;
        x.fillStyle = DOC_C.white;
        x.textAlign = "center";
        x.fillText(String(i + 1), X + 50, y + 55);
        x.textAlign = "left";
        const ty = y + 28 + 40 + 14 + 28;
        pws[i].t.draw(X + 30, ty, 36, DOC_C.pine);
        pws[i].b.draw(X + 30, ty + (pws[i].t.lines.length - 1) * 36 + 12 + lh, lh, DOC_C.ink, DOC_C.pine);
      });
      y += ph + 44;

      const proof = (spec.proof || []).filter((p) => p?.value).slice(0, 3);
      if (proof.length) {
        const sw = proof.length === pts.length ? pw + 30 : (W - 2 * M) / proof.length;
        let ph2 = 0;
        proof.forEach((p, i) => {
          const X = M + i * sw;
          x.font = `600 64px ${DOC_SERIF}`;
          x.fillStyle = DOC_C.pine;
          x.fillText(String(p.value), X, y + 56);
          const t = docWrap(x, p.label || "", sw - 40, Math.round(body * 0.9), 600);
          t.draw(X, y + 56 + 36, lh * 0.95, DOC_C.ink);
          let hh = 56 + 36 + (t.lines.length - 1) * lh * 0.95;
          if (p.source) {
            x.font = `400 ${Math.round(body * 0.75)}px ${DOC_SANS}`;
            x.fillStyle = DOC_C.mute;
            x.fillText(p.source, X, y + hh + lh);
            hh += lh;
          }
          ph2 = Math.max(ph2, hh);
        });
        y += ph2 + 30;
      } else if (spec.quote?.text) {
        const t = docWrap(x, `“${String(spec.quote.text).replace(/^["“]|["”]$/g, "")}”`, W - 2 * M - 60, 32, 500, DOC_SERIF);
        x.fillStyle = DOC_C.fern;
        x.fillRect(M, y, 8, t.lines.length * 44 + 50);
        t.draw(M + 40, y + 34, 44, DOC_C.pine);
        x.font = `600 ${Math.round(body * 0.85)}px ${DOC_SANS}`;
        x.fillStyle = DOC_C.mute;
        x.fillText(spec.quote.who || "", M + 40, y + t.lines.length * 44 + 36);
        y += t.lines.length * 44 + 90;
      }

      const nt = docWrap(x, spec.next?.headline || "", W - 2 * M - 400, 38, 600, DOC_SERIF),
        nx = docWrap(x, spec.next?.text || "", W - 2 * M - 400, Math.round(body * 0.92), 400);
      const barH = 50 + 40 + (nt.lines.length - 1) * 46 + 22 + nx.lines.length * lh + 26 + 72 + 44,
        barY = H - 72 - barH;
      if (y > barY - 30) continue;
      docRR(x, M, barY, W - 2 * M, barH, 26, DOC_C.pine);
      nt.draw(M + 50, barY + 50 + 40, 46, DOC_C.white);
      nx.draw(M + 50, barY + 50 + 40 + (nt.lines.length - 1) * 46 + 22 + lh, lh, DOC_C.chalk);
      const bl = spec.next?.button || c.cta || "Learn more",
        by = barY + barH - 44 - 72;
      const bt = docButton(x, bl, M + 50, by, 72);
      const url = c.url || "";
      if (url) links.push({ page: 0, rect: [bt.x, bt.y, bt.w, bt.h], url });
      docDrawLogo(x, logoW, W - M - 50, by + 72 - 40, 40, true);
      return { pages: [cv], links, pt: [612, 792], bodyPx: body };
    }
    const e = new Error("overflow");
    e.overflow = true;
    throw e;
  }

  const docWords = (v) =>
    typeof v === "string"
      ? v.split(/\s+/).filter(Boolean).length
      : Array.isArray(v)
        ? v.reduce((a, x) => a + docWords(x), 0)
        : v && typeof v === "object"
          ? Object.values(v).reduce((a, x) => a + docWords(x), 0)
          : 0;
  function docClip(t, n) {
    const w = String(t || "")
      .split(/\s+/)
      .filter(Boolean);
    if (w.length <= n) return String(t || "");
    const cut = w.slice(0, n).join(" "),
      stop = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf("? "), cut.lastIndexOf("! "));
    if (stop > cut.length * 0.5) return cut.slice(0, stop + 1);

    const ws = w.slice(0, n);
    while (
      ws.length > 3 &&
      /^(and|or|but|the|a|an|of|to|in|on|for|with|by|at|from|as|that|which|your|our|their|its|is|are|be|so|than|then|when|while|into|onto)$/i.test(
        ws[ws.length - 1].replace(/[^\w]/g, ""),
      )
    )
      ws.pop();
    return ws
      .join(" ")
      .replace(/[,;:\-]+$/, "")
      .replace(/[.!?]*$/, ".");
  }
  function docTrimOnePager(sp, level) {
    const s = JSON.parse(JSON.stringify(sp || {})),
      k = [1, 0.8, 0.65, 0.5][level] || 0.5;
    s.sub = docClip(s.sub, Math.round(14 * k + 2));
    ["problem", "pov"].forEach((f) => {
      if (s[f]) s[f].text = docClip(s[f].text, Math.round(40 * k));
    });
    s.points = (s.points || []).slice(0, 3).map((p) => ({ ...p, text: docClip(p.text, Math.round(22 * k)) }));
    if (level >= 1) {
      s.quote = null;
      s.proof = (s.proof || []).slice(0, 3);
    }
    if (level >= 2) s.proof = (s.proof || []).slice(0, 2);
    if (s.next) s.next.text = docClip(s.next.text, Math.round(16 * k + 2));
    return s;
  }
  async function docFitOnePager(spec, key, c, status = () => {}) {
    let sp = spec;
    for (let round = 0; round < 2; round++) {
      try {
        return await docOnePager(sp, key, c);
      } catch (e) {
        if (!e?.overflow) throw e;
      }
      status("Tightening the copy to fit one page…");
      const words = docWords(sp),
        target = Math.round(Math.min(230, words) * (round ? 0.75 : 0.85));
      try {
        sp =
          (c.tighten &&
            (await c.tighten(
              `This JSON is the copy for a Northwind one-pager and it runs too long for the page. Return the SAME JSON shape with the text tightened to about ${target} words in total (it is about ${words} now). Shorten sentences and the supporting pieces first, keep the headline under 60 characters, keep every approved number with its source, never add facts. No em dashes. Return ONLY JSON.\n\n${JSON.stringify(sp)}`,
            ))) ||
          sp;
      } catch (e) {
        console.warn("Couldn't shorten the one-pager's copy, so it's set smaller instead:", e);
      }
    }
    for (let level = 0; level < 6; level++) {
      try {
        return await docOnePager(docTrimOnePager(sp, Math.min(level, 3)), key, c);
      } catch (e) {
        if (!e?.overflow) throw e;
      }
    }

    return docOnePager({ ...docTrimOnePager(sp, 3), problem: null, quote: null, proof: [] }, key, c);
  }

  async function docInfographic(spec, key, c) {
    const W = 1080,
      M = 76,
      logoW = await docLogo("white");
    const measure = document.createElement("canvas").getContext("2d");
    const ht = docBal(measure, spec.title || "", W - 2 * M - 40, 96, 600, DOC_SERIF),
      hs = docWrap(measure, spec.sub || "", W - 2 * M - 80, 34, 400);
    const headH = M + 66 + 70 + ht.lines.length * 104 + 40 + hs.lines.length * 48 + 70;
    const secs = (spec.sections || []).slice(0, 8),
      cmp = spec.structure === "compare" && spec.compare?.rows?.length ? spec.compare : null;
    const secLay = secs.map((s) => {
      const t = docWrap(measure, s.heading || "", W - 2 * M - 170, 42, 600, DOC_SERIF),
        b = docWrap(measure, s.text || "", W - 2 * M - 170 - (s.stat?.value ? 260 : 0), 30, 400);
      return { s, t, b, h: Math.max(t.lines.length * 50 + 4 + b.lines.length * 44, s.stat?.value ? 150 : 0) + 70 };
    });
    const cmpH = cmp ? 120 + cmp.rows.length * 120 : 0,
      src = docWrap(measure, spec.source || "", W - 2 * M, 24, 400);
    const H = Math.ceil(headH + 70 + secLay.reduce((a, l) => a + l.h, 0) + cmpH + 20 + src.lines.length * 32 + 30 + 300);
    const cv = document.createElement("canvas");
    cv.width = W;
    cv.height = H;
    const x = cv.getContext("2d");
    x.fillStyle = DOC_C.chalk;
    x.fillRect(0, 0, W, H);
    x.fillStyle = DOC_C.pine;
    x.fillRect(0, 0, W, headH);
    docRings(x, W, headH, DOC_C.white, 0.07, W * 1.05, headH * 1.1, 6, 110);
    docPill(x, spec.eyebrow || "Infographic", M, M, 66, null, DOC_C.fern, DOC_C.fern);
    ht.draw(M, M + 66 + 70 + 80, 104, DOC_C.white, null, null, x);
    hs.draw(M, M + 66 + 70 + ht.lines.length * 104 + 60, 48, DOC_C.chalk, null, null, x);
    let y = headH + 70;
    const steps = spec.structure !== "list";
    secLay.forEach((l, i) => {
      const nx = M,
        cx = nx + 50;
      if (steps && i < secLay.length - 1) {
        x.strokeStyle = DOC_C.fern;
        x.lineWidth = 6;
        x.setLineDash([2, 16]);
        x.lineCap = "round";
        x.beginPath();
        x.moveTo(cx, y + 110);
        x.lineTo(cx, y + l.h + 6);
        x.stroke();
        x.setLineDash([]);
      }
      docRR(x, nx, y, 100, 100, 50, DOC_C.pine);
      x.font = `600 46px ${DOC_SERIF}`;
      x.fillStyle = DOC_C.white;
      x.textAlign = "center";
      x.fillText(String(i + 1), cx, y + 66);
      x.textAlign = "left";
      l.t.draw(M + 150, y + 44, 50, DOC_C.pine, null, null, x);
      l.b.draw(M + 150, y + 44 + (l.t.lines.length - 1) * 50 + 52, 44, DOC_C.ink, DOC_C.pine, null, x);
      if (l.s.stat?.value) {
        const sx = W - M - 210,
          sy = y + (l.t.lines.length - 1) * 50 + 70;
        x.fillStyle = DOC_C.fern;
        x.fillRect(sx - 28, sy, 6, 112);
        x.font = `600 76px ${DOC_SERIF}`;
        x.fillStyle = DOC_C.pine;
        x.fillText(String(l.s.stat.value), sx, sy + 66);
        docWrap(x, String(l.s.stat.label || ""), 210, 22, 600).draw(sx, sy + 100, 28, DOC_C.ink, null, null, x);
      }
      y += l.h;
    });
    if (cmp) {
      const cw = (W - 2 * M - 30) / 2;
      [cmp.leftTitle, cmp.rightTitle].forEach((t, k) => {
        docRR(x, M + k * (cw + 30), y, cw, 90, 22, k ? DOC_C.pine : DOC_C.white);
        x.font = `600 40px ${DOC_SERIF}`;
        x.fillStyle = k ? DOC_C.white : DOC_C.pine;
        x.fillText(t || "", M + k * (cw + 30) + 36, y + 60);
      });
      y += 120;
      cmp.rows.forEach((r) => {
        r.slice(0, 2).forEach((cell, k) => {
          const t = docWrap(x, String(cell), cw - 72, 28, 400);
          docRR(x, M + k * (cw + 30), y, cw, 100, 18, DOC_C.white);
          t.draw(M + k * (cw + 30) + 36, y + 44, 38, DOC_C.ink);
        });
        y += 120;
      });
    }
    y += 20;
    src.draw(M, y, 32, DOC_C.mute, null, null, x);
    y += src.lines.length * 32 + 50;

    const fy = H - 300;
    x.fillStyle = DOC_C.pine;
    x.fillRect(0, fy, W, 300);
    const cl = docWrap(x, spec.cta?.line || "", W - 2 * M, 34, 600, DOC_SERIF);
    cl.draw(M, fy + 80, 44, DOC_C.white);
    const bt = docButton(x, spec.cta?.button || c.cta || "Learn more", M, fy + 300 - M - 98, 98);
    docDrawLogo(x, logoW, W - M, fy + 300 - M - 98 + 21, 56, true);
    const url = c.url || "";
    return {
      pages: [cv],
      links: url ? [{ page: 0, rect: [bt.x, bt.y, bt.w, bt.h], url }] : [],
      pt: [612, Math.round((612 * H) / W)],
    };
  }

  async function docPdf(res) {
    const enc = new TextEncoder(),
      parts = [],
      offs = [];
    let len = 0;
    const push = (d) => {
      const b = typeof d === "string" ? enc.encode(d) : d;
      parts.push(b);
      len += b.length;
    };
    const obj = (n, body) => {
      offs[n] = len;
      push(`${n} 0 obj\n`);
      (Array.isArray(body) ? body : [body]).forEach(push);
      push("\nendobj\n");
    };
    push("%PDF-1.4\n%\xE2\xE3\xCF\xD3\n");
    const n = res.pages.length,
      pageIds = [],
      first = 3;
    let next = first;
    const jpgs = [];
    for (const cv of res.pages) {
      const b = await new Promise((r) => cv.toBlob(r, "image/jpeg", 0.9));
      jpgs.push(new Uint8Array(await b.arrayBuffer()));
    }
    const plan = res.pages.map((cv, i) => {
      const ids = { page: next++, content: next++, img: next++, annots: [] };
      (res.links || []).filter((l) => l.page === i).forEach(() => ids.annots.push(next++));
      pageIds.push(ids.page);
      return ids;
    });
    obj(1, "<< /Type /Catalog /Pages 2 0 R >>");
    obj(2, `<< /Type /Pages /Count ${n} /Kids [${pageIds.map((i) => i + " 0 R").join(" ")}] >>`);
    res.pages.forEach((cv, i) => {
      const ids = plan[i],
        [pw, ph] = res.pt,
        sx = pw / cv.width,
        sy = ph / cv.height;
      const pls = (res.links || []).filter((l) => l.page === i);
      obj(
        ids.page,
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pw} ${ph}] /Resources << /XObject << /Im0 ${ids.img} 0 R >> >> /Contents ${ids.content} 0 R${
          ids.annots.length
            ? ` /Annots [${ids.annots.map((a) => a + " 0 R").join(" ")}]`
            : ""
        } >>`,
      );
      const cs = `q ${pw} 0 0 ${ph} 0 0 cm /Im0 Do Q`;
      obj(ids.content, `<< /Length ${cs.length} >>\nstream\n${cs}\nendstream`);
      obj(ids.img, [
        `<< /Type /XObject /Subtype /Image /Width ${cv.width} /Height ${cv.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpgs[i].length} >>\nstream\n`,
        jpgs[i],
        "\nendstream",
      ]);
      pls.forEach((l, k) => {
        const [X, Y, w, h] = l.rect,
          x0 = X * sx,
          y1 = ph - Y * sy,
          x1 = (X + w) * sx,
          y0 = ph - (Y + h) * sy;
        obj(
          ids.annots[k],
          `<< /Type /Annot /Subtype /Link /Rect [${x0.toFixed(1)} ${y0.toFixed(1)} ${x1.toFixed(1)} ${y1.toFixed(1)}] /Border [0 0 0] /A << /S /URI /URI (${l.url.replace(/[()\\]/g, "\\$&")}) >> >>`,
        );
      });
    });
    const xref = len,
      total = next;
    push(`xref\n0 ${total}\n0000000000 65535 f \n`);
    for (let i = 1; i < total; i++) push(`${String(offs[i] || 0).padStart(10, "0")} 00000 n \n`);
    push(`trailer\n<< /Size ${total} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`);
    return new Blob(parts, { type: "application/pdf" });
  }

  g.Docs = {
    KINDS: DOC_KINDS,
    BLOCKS: DOC_BLOCKS,
    prompt: docPrompt,
    ebook: docEbook,
    onepager: docFitOnePager,
    onepagerExact: docOnePager,
    words: docWords,
    clip: docClip,
    infographic: docInfographic,
    pdf: docPdf,
  };
})(window);
