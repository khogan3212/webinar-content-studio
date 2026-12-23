/* A zip writer and a canvas context that writes SVG instead of pixels. */

function makeZip(files) {
  const crcT = (makeZip.t ||= Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  }));
  const crc = (b) => {
    let c = 0xffffffff;
    for (const v of b) c = crcT[(c ^ v) & 255] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const enc = new TextEncoder(),
    parts = [],
    cen = [];
  let off = 0;
  for (const f of files) {
    const name = enc.encode(f.name),
      data = typeof f.data === "string" ? enc.encode(f.data) : f.data,
      cr = crc(data);
    const lh = new DataView(new ArrayBuffer(30));
    lh.setUint32(0, 0x04034b50, true);
    lh.setUint16(4, 20, true);
    lh.setUint16(6, 0x0800, true);
    lh.setUint32(14, cr, true);
    lh.setUint32(18, data.length, true);
    lh.setUint32(22, data.length, true);
    lh.setUint16(26, name.length, true);
    lh.setUint16(10, 0, true);
    lh.setUint16(12, 0x5a21, true);
    const ch = new DataView(new ArrayBuffer(46));
    ch.setUint32(0, 0x02014b50, true);
    ch.setUint16(4, 20, true);
    ch.setUint16(6, 20, true);
    ch.setUint16(8, 0x0800, true);
    ch.setUint16(14, 0x5a21, true);
    ch.setUint32(16, cr, true);
    ch.setUint32(20, data.length, true);
    ch.setUint32(24, data.length, true);
    ch.setUint16(28, name.length, true);
    ch.setUint32(42, off, true);
    parts.push(new Uint8Array(lh.buffer), name, data);
    cen.push(new Uint8Array(ch.buffer), name);
    off += 30 + name.length + data.length;
  }
  const cenLen = cen.reduce((a, b) => a + b.length, 0),
    end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, files.length, true);
  end.setUint16(10, files.length, true);
  end.setUint32(12, cenLen, true);
  end.setUint32(16, off, true);
  return new Blob([...parts, ...cen, new Uint8Array(end.buffer)], { type: "application/zip" });
}

class SvgCtx {
  constructor(W, H) {
    this.W = W;
    this.H = H;
    this.out = [];
    this.defs = [];
    this.n = 0;
    this.stack = [];
    this.path = "";
    this.m = [1, 0, 0, 1, 0, 0];
    this.clipId = null;
    this.clipUp = {};
    this.dash = [];
    this.lineDashOffset = 0;
    Object.assign(this, {
      fillStyle: "#000",
      strokeStyle: "#000",
      lineWidth: 1,
      lineCap: "butt",
      lineJoin: "miter",
      globalAlpha: 1,
      font: "10px sans-serif",
      textBaseline: "alphabetic",
      textAlign: "start",
    });
    this.meas = document.createElement("canvas").getContext("2d");
  }
  save() {
    this.stack.push({
      m: [...this.m],
      clipId: this.clipId,
      fillStyle: this.fillStyle,
      strokeStyle: this.strokeStyle,
      lineWidth: this.lineWidth,
      lineCap: this.lineCap,
      lineJoin: this.lineJoin,
      globalAlpha: this.globalAlpha,
      font: this.font,
      textBaseline: this.textBaseline,
      textAlign: this.textAlign,
      dash: this.dash,
      lineDashOffset: this.lineDashOffset,
    });
  }
  restore() {
    const s = this.stack.pop();
    if (s) Object.assign(this, s);
  }
  mul(n) {
    const [a, b, c, d, e, f] = this.m;
    this.m = [
      a * n[0] + c * n[1],
      b * n[0] + d * n[1],
      a * n[2] + c * n[3],
      b * n[2] + d * n[3],
      a * n[4] + c * n[5] + e,
      b * n[4] + d * n[5] + f,
    ];
  }
  translate(x, y) {
    this.mul([1, 0, 0, 1, x, y]);
  }
  scale(x, y) {
    this.mul([x, 0, 0, y, 0, 0]);
  }
  rotate(a) {
    const c = Math.cos(a),
      s = Math.sin(a);
    this.mul([c, s, -s, c, 0, 0]);
  }
  transform(a, b, c, d, e, f) {
    this.mul([a, b, c, d, e, f]);
  }
  setTransform(a, b, c, d, e, f) {
    if (a && typeof a === "object") ({ a, b, c, d, e, f } = a);
    this.m = a == null ? [1, 0, 0, 1, 0, 0] : [a, b, c, d, e, f];
  }
  resetTransform() {
    this.m = [1, 0, 0, 1, 0, 0];
  }
  getTransform() {
    return typeof DOMMatrix !== "undefined"
      ? new DOMMatrix(this.m)
      : { a: this.m[0], b: this.m[1], c: this.m[2], d: this.m[3], e: this.m[4], f: this.m[5] };
  }
  setLineDash(d) {
    this.dash = Array.isArray(d) ? d.slice() : [];
  }
  getLineDash() {
    return this.dash.slice();
  }
  rotated() {
    return Math.abs(this.m[1]) > 1e-6 || Math.abs(this.m[2]) > 1e-6;
  }
  pt(x, y) {
    const [a, b, c, d, e, f] = this.m;
    return [+(a * x + c * y + e).toFixed(2), +(b * x + d * y + f).toFixed(2)];
  }
  sc() {
    return Math.sqrt(Math.abs(this.m[0] * this.m[3] - this.m[1] * this.m[2]));
  }

  even() {
    const [a, b, c, d] = this.m,
      sx = Math.hypot(a, b),
      sy = Math.hypot(c, d);
    return a * d - b * c > 0 && Math.abs(sx - sy) < sx * 1e-3 && Math.abs(a * c + b * d) < sx * sy * 1e-3;
  }
  beginPath() {
    this.path = "";
  }
  closePath() {
    this.path += "Z";
  }
  moveTo(x, y) {
    this.path += `M${this.pt(x, y)}`;
  }
  lineTo(x, y) {
    this.path += `${this.path ? "L" : "M"}${this.pt(x, y)}`;
  }
  bezierCurveTo(a, b, c, d, x, y) {
    this.path += `C${this.pt(a, b)} ${this.pt(c, d)} ${this.pt(x, y)}`;
  }
  quadraticCurveTo(a, b, x, y) {
    this.path += `Q${this.pt(a, b)} ${this.pt(x, y)}`;
  }
  rect(x, y, w, h) {
    this.moveTo(x, y);
    this.lineTo(x + w, y);
    this.lineTo(x + w, y + h);
    this.lineTo(x, y + h);
    this.closePath();
  }
  roundRect(x, y, w, h, r = 0) {
    const q = Array.isArray(r)
      ? r.length >= 4
        ? r.slice(0, 4)
        : r.length === 2
          ? [r[0], r[1], r[0], r[1]]
          : [r[0], r[0], r[0], r[0]]
      : [r, r, r, r];
    const [tl, tr, br, bl] = q.map((v) => Math.max(0, Math.min(Number(v) || 0, w / 2, h / 2))),
      k = this.sc();
    if (!this.even()) {
      const P = Math.PI,
        E = (rad, ex, ey, a) => {
          if (rad) this.ellipse(ex, ey, rad, rad, 0, a, a + P / 2);
        };
      this.moveTo(x + tl, y);
      this.lineTo(x + w - tr, y);
      E(tr, x + w - tr, y + tr, -P / 2);
      this.lineTo(x + w, y + h - br);
      E(br, x + w - br, y + h - br, 0);
      this.lineTo(x + bl, y + h);
      E(bl, x + bl, y + h - bl, P / 2);
      this.lineTo(x, y + tl);
      E(tl, x + tl, y + tl, P);
      this.closePath();
      return;
    }
    const A = (rad, px, py) =>
      rad ? `A${+(rad * k).toFixed(2)} ${+(rad * k).toFixed(2)} 0 0 1 ${this.pt(px, py)}` : `L${this.pt(px, py)}`;
    this.path += `M${this.pt(x + tl, y)}L${this.pt(x + w - tr, y)}${A(tr, x + w, y + tr)}L${this.pt(x + w, y + h - br)}${A(br, x + w - br, y + h)}L${this.pt(x + bl, y + h)}${A(bl, x, y + h - bl)}L${this.pt(x, y + tl)}${A(tl, x + tl, y)}Z`;
  }
  arc(cx, cy, r, a0, a1, ccw) {
    if (!this.even()) return this.ellipse(cx, cy, r, r, 0, a0, a1, ccw);
    const R = +(r * this.sc()).toFixed(2),
      P = (a) => this.pt(cx + r * Math.cos(a), cy + r * Math.sin(a));
    let sweep = ccw ? a0 - a1 : a1 - a0;
    if (sweep >= Math.PI * 2 - 1e-6) {
      const mid = a0 + Math.PI;
      this.path += `${this.path ? "L" : "M"}${P(a0)}A${R} ${R} 0 1 1 ${P(mid)}A${R} ${R} 0 1 1 ${P(a0)}`;
      return;
    }
    sweep = ((sweep % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
    this.path += `${this.path ? "L" : "M"}${P(a0)}A${R} ${R} 0 ${sweep > Math.PI ? 1 : 0} ${ccw ? 0 : 1} ${P(a1)}`;
  }
  ellipse(cx, cy, rx, ry, rot, a0, a1, ccw) {
    const cr = Math.cos(rot || 0),
      sr = Math.sin(rot || 0),
      E = (t) => [cx + rx * Math.cos(t) * cr - ry * Math.sin(t) * sr, cy + rx * Math.cos(t) * sr + ry * Math.sin(t) * cr];
    const D = (t) => [-rx * Math.sin(t) * cr - ry * Math.cos(t) * sr, -rx * Math.sin(t) * sr + ry * Math.cos(t) * cr];
    let sweep = ccw ? a0 - a1 : a1 - a0;
    if (sweep > Math.PI * 2) sweep = Math.PI * 2;
    else if (sweep < 0) sweep = ((sweep % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2) || Math.PI * 2;
    const n = Math.max(1, Math.ceil(sweep / (Math.PI / 2) - 1e-9)),
      step = ((ccw ? -1 : 1) * sweep) / n,
      k = (4 / 3) * Math.tan(step / 4);
    const p0 = E(a0);
    this.path += `${this.path ? "L" : "M"}${this.pt(p0[0], p0[1])}`;
    for (let i = 0; i < n; i++) {
      const t0 = a0 + step * i,
        t1 = t0 + step,
        q0 = E(t0),
        q1 = E(t1),
        d0 = D(t0),
        d1 = D(t1);
      this.path += `C${this.pt(q0[0] + k * d0[0], q0[1] + k * d0[1])} ${this.pt(q1[0] - k * d1[0], q1[1] - k * d1[1])} ${this.pt(q1[0], q1[1])}`;
    }
  }
  paint(c) {
    if (c && typeof c === "object" && c.stops && c.radial) {
      const id = "g" + ++this.n,
        [cx, cy] = this.pt(c.x1, c.y1),
        [fx, fy] = this.pt(c.x0, c.y0),
        k = this.sc();
      this.defs.push(
        `<radialGradient id="${id}" gradientUnits="userSpaceOnUse" cx="${cx}" cy="${cy}" r="${+(c.r1 * k).toFixed(2)}" fx="${fx}" fy="${fy}" fr="${+(c.r0 * k).toFixed(2)}">${c.stops
          .map(([o, col]) => {
            const [cc, a] = svgColor(col);
            return `<stop offset="${o}" stop-color="${cc}" stop-opacity="${a}"/>`;
          })
          .join("")}</radialGradient>`,
      );
      return [`url(#${id})`, 1];
    }
    if (c && typeof c === "object" && c.stops) {
      const id = "g" + ++this.n,
        [x1, y1] = this.pt(c.x0, c.y0),
        [x2, y2] = this.pt(c.x1, c.y1);
      this.defs.push(
        `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}">${c.stops
          .map(([o, col]) => {
            const [cc, a] = svgColor(col);
            return `<stop offset="${o}" stop-color="${cc}" stop-opacity="${a}"/>`;
          })
          .join("")}</linearGradient>`,
      );
      return [`url(#${id})`, 1];
    }
    return svgColor(c);
  }

  paintFor(p, c) {
    if (!p || !p._d) return this.paint(c);
    const keep = this.m,
      [a, b, d, e, f, g] = p._m || [1, 0, 0, 1, 0, 0],
      q = a * e - b * d || 1;
    this.m = [e / q, -b / q, -d / q, a / q, (d * g - e * f) / q, (b * f - a * g) / q];
    try {
      return this.paint(c);
    } finally {
      this.m = keep;
    }
  }
  pathM(p) {
    const keep = this.m;
    if (p._m) this.mul(p._m);
    const m = this.m;
    this.m = keep;
    return m;
  }
  clipAttr() {
    return this.clipId ? ` clip-path="url(#${this.clipId})"` : "";
  }

  emit(el) {
    for (let c = this.clipUp[this.clipId]; c; c = this.clipUp[c]) el = `<g clip-path="url(#${c})">${el}</g>`;
    this.out.push(el);
  }
  clipWrap(el) {
    return this.clipId ? `<g clip-path="url(#${this.clipId})">${el}</g>` : el;
  }
  fill(p, rule) {
    if (typeof p === "string") {
      rule = p;
      p = null;
    }
    this.okPath(p);
    const [col, a] = this.paintFor(p, this.fillStyle),
      op = +(a * this.globalAlpha).toFixed(3);
    if (op <= 0) return;
    const r = rule === "evenodd" ? ` fill-rule="evenodd"` : "";
    if (p && p._d)
      this.emit(
        this.clipWrap(
          `<path d="${p._d}" transform="matrix(${this.pathM(p)
            .map((v) => +v.toFixed(4))
            .join(" ")})" fill="${col}"${op < 1 ? ` fill-opacity="${op}"` : ""}${r}/>`,
        ),
      );
    else if (this.path)
      this.emit(`<path d="${this.path}" fill="${col}"${op < 1 ? ` fill-opacity="${op}"` : ""}${r}${this.clipAttr()}/>`);
  }
  stroke(p) {
    this.okPath(p);
    if (p && p._m) this.okPath({});
    const [col, a] = this.paintFor(p, this.strokeStyle),
      op = +(a * this.globalAlpha).toFixed(3);
    if (op <= 0) return;
    const d = p && p._d ? p._d : this.path,
      tr = p && p._d ? ` transform="matrix(${this.m.join(" ")})"` : "",
      ks = p && p._d ? 1 : this.sc(),
      w = +(this.lineWidth * ks).toFixed(2);
    const da = this.dash.length
      ? ` stroke-dasharray="${this.dash.map((v) => +(v * ks).toFixed(2)).join(" ")}"${this.lineDashOffset ? ` stroke-dashoffset="${+(this.lineDashOffset * ks).toFixed(2)}"` : ""}`
      : "";
    const el = `<path d="${d}"${tr} fill="none" stroke="${col}" stroke-width="${w}" stroke-linecap="${this.lineCap}" stroke-linejoin="${this.lineJoin}"${da}${op < 1 ? ` stroke-opacity="${op}"` : ""}`;
    this.emit(tr ? this.clipWrap(el + "/>") : el + `${this.clipAttr()}/>`);
  }
  fillRect(x, y, w, h) {
    const keep = this.path;
    this.beginPath();
    this.rect(x, y, w, h);
    this.fill();
    this.path = keep;
  }
  strokeRect(x, y, w, h) {
    const keep = this.path;
    this.beginPath();
    this.rect(x, y, w, h);
    this.stroke();
    this.path = keep;
  }
  clearRect(x, y, w, h) {
    const [a, b] = this.pt(x, y),
      [c, d] = this.pt(x + w, y + h);
    if (Math.min(a, c) <= 0 && Math.min(b, d) <= 0 && Math.max(a, c) >= this.W && Math.max(b, d) >= this.H) this.out = [];
  }
  arcTo(x1, y1, x2, y2, r) {
    const last = (this.path.match(/-?\d+(?:\.\d+)?/g) || []).slice(-2).map(Number),
      [a, b, c, d, e, f] = this.m,
      det = a * d - b * c;
    if (last.length < 2 || !det) return this.lineTo(x1, y1);
    const px = (d * (last[0] - e) - c * (last[1] - f)) / det,
      py = (a * (last[1] - f) - b * (last[0] - e)) / det,
      l1 = Math.hypot(px - x1, py - y1),
      l2 = Math.hypot(x2 - x1, y2 - y1);
    if (!r || l1 < 1e-6 || l2 < 1e-6) return this.lineTo(x1, y1);
    const ux = (px - x1) / l1,
      uy = (py - y1) / l1,
      vx = (x2 - x1) / l2,
      vy = (y2 - y1) / l2,
      cross = ux * vy - uy * vx;
    if (Math.abs(cross) < 1e-6) return this.lineTo(x1, y1);
    const half = Math.acos(Math.max(-1, Math.min(1, ux * vx + uy * vy))) / 2,
      k = r / Math.tan(half),
      bl = Math.hypot(ux + vx, uy + vy),
      q = r / Math.sin(half),
      cx = x1 + ((ux + vx) / bl) * q,
      cy = y1 + ((uy + vy) / bl) * q;
    this.arc(
      cx,
      cy,
      r,
      Math.atan2(y1 + uy * k - cy, x1 + ux * k - cx),
      Math.atan2(y1 + vy * k - cy, x1 + vx * k - cx),
      cross > 0,
    );
  }

  okPath(p) {
    if (p && typeof p === "object" && p._d == null) throw new Error("this Path2D can't be turned into vectors");
  }
  clip(p) {
    this.okPath(p);
    const id = "c" + ++this.n;
    this.defs.push(
      p && p._d
        ? `<clipPath id="${id}"><path d="${p._d}" transform="matrix(${this.pathM(p)
            .map((v) => +v.toFixed(4))
            .join(" ")})"/></clipPath>`
        : `<clipPath id="${id}"><path d="${this.path}"/></clipPath>`,
    );
    this.clipUp[id] = this.clipId;
    this.clipId = id;
  }
  measureText(t) {
    this.meas.font = this.font;
    return this.meas.measureText(t);
  }
  fillText(t, x, y) {
    const [col, a] = this.paint(this.fillStyle),
      op = +(a * this.globalAlpha).toFixed(3);
    if (op <= 0 || !String(t).length) return;
    this.meas.font = this.font;
    const mt = this.meas.measureText(t),
      asc = mt.fontBoundingBoxAscent ?? mt.actualBoundingBoxAscent,
      desc = mt.fontBoundingBoxDescent ?? mt.actualBoundingBoxDescent;
    const by =
      this.textBaseline === "top"
        ? y + asc
        : this.textBaseline === "middle"
          ? y + (asc - desc) / 2
          : this.textBaseline === "bottom"
            ? y - desc
            : y;
    if (this.rotated()) {
      const f0 = this.font.match(/^(?:(italic)\s+)?(?:(\d{3}|bold|normal)\s+)?([\d.]+)px\s+(.+)$/) || [],
        anc = this.textAlign === "center" ? "middle" : this.textAlign === "right" || this.textAlign === "end" ? "end" : "start";
      this.emit(
        `<text x="${+x.toFixed(2)}" y="${+by.toFixed(2)}" transform="matrix(${this.m.map((v) => +v.toFixed(4)).join(" ")})" font-family="${esc(f0[4] || "sans-serif")}" font-size="${Number(f0[3] || 10)}" font-weight="${f0[2] || 400}"${anc !== "start" ? ` text-anchor="${anc}"` : ""} fill="${col}"${op < 1 ? ` fill-opacity="${op}"` : ""} xml:space="preserve">${esc(t)}</text>`.replace(
          /^/,
          "",
        ),
      );
      this.out[this.out.length - 1] = this.clipWrap(this.out[this.out.length - 1]);
      return;
    }
    const [px, py] = this.pt(x, by),
      f = this.font.match(/^(?:(italic)\s+)?(?:(\d{3}|bold|normal)\s+)?([\d.]+)px\s+(.+)$/) || [];
    const size = +(Number(f[3] || 10) * this.sc()).toFixed(2),
      anchor = this.textAlign === "center" ? "middle" : this.textAlign === "right" || this.textAlign === "end" ? "end" : "start";
    this.emit(
      `<text x="${px}" y="${py}" font-family="${esc(f[4] || "sans-serif")}" font-size="${size}" font-weight="${f[2] || 400}"${
        anchor !== "start"
          ? ` text-anchor="${anchor}"`
          : ""
      } fill="${col}"${op < 1 ? ` fill-opacity="${op}"` : ""}${this.clipAttr()} xml:space="preserve">${esc(t)}</text>`,
    );
  }
  strokeText(t, x, y) {
    const out = this.out,
      fs = this.fillStyle;
    this.out = [];
    this.fillStyle = this.strokeStyle;
    this.fillText(t, x, y);
    const els = this.out;
    this.out = out;
    this.fillStyle = fs;
    const w = +(this.lineWidth * (this.rotated() ? 1 : this.sc())).toFixed(2);
    for (const el of els)
      this.out.push(
        el
          .replace(
            /(<text\b[^>]*?) fill="([^"]*)"/,
            `$1 fill="none" stroke="$2" stroke-width="${w}" stroke-linejoin="${this.lineJoin}"`,
          )
          .replace(" fill-opacity=", " stroke-opacity="),
      );
  }
  createLinearGradient(x0, y0, x1, y1) {
    const g = { x0, y0, x1, y1, stops: [] };
    g.addColorStop = (o, c) => g.stops.push([o, c]);
    return g;
  }
  createRadialGradient(x0, y0, r0, x1, y1, r1) {
    const g = { radial: true, x0, y0, r0, x1, y1, r1, stops: [] };
    g.addColorStop = (o, c) => g.stops.push([o, c]);
    return g;
  }
  drawImage(im, sx, sy, sw, sh, dx, dy, dw, dh) {
    if (dx === undefined) {
      const iw = im.naturalWidth || im.videoWidth || im.width,
        ih = im.naturalHeight || im.videoHeight || im.height;
      [dx, dy, dw, dh, sx, sy, sw, sh] = [sx, sy, sw ?? iw, sh ?? ih, 0, 0, iw, ih];
    }

    const s = this.sc(),
      cw = Math.max(1, Math.round(dw * s)),
      ch = Math.max(1, Math.round(dh * s)),
      cv = document.createElement("canvas");
    cv.width = cw;
    cv.height = ch;
    cv.getContext("2d").drawImage(im, sx, sy, sw, sh, 0, 0, cw, ch);
    let href = "";
    try {
      const d = cv.getContext("2d").getImageData(0, 0, cw, ch).data;
      let clear = false;
      for (let i = 3; i < d.length && !clear; i += 4) clear = d[i] < 255;
      href = cv.toDataURL(clear ? "image/png" : "image/jpeg", 0.88);
    } catch {
      return;
    }
    const [px, py] = this.pt(dx, dy),
      [ma, , , md] = this.m;
    if (this.rotated() || ma <= 0 || Math.abs(ma - md) > Math.abs(ma) * 1e-3) {
      this.emit(
        this.clipWrap(
          `<image x="${+dx.toFixed(2)}" y="${+dy.toFixed(2)}" width="${+dw.toFixed(2)}" height="${+dh.toFixed(2)}" transform="matrix(${this.m.map((v) => +v.toFixed(4)).join(" ")})" href="${href}" preserveAspectRatio="none"${
            this.globalAlpha < 1
              ? ` opacity="${+this.globalAlpha.toFixed(3)}"`
              : ""
          }/>`,
        ),
      );
      return;
    }
    this.emit(
      `<image x="${px}" y="${py}" width="${cw}" height="${ch}" href="${href}" preserveAspectRatio="none"${
        this.globalAlpha < 1
          ? ` opacity="${+this.globalAlpha.toFixed(3)}"`
          : ""
      }${this.clipAttr()}/>`,
    );
  }
  toSVG() {
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${this.W}" height="${this.H}" viewBox="0 0 ${this.W} ${this.H}">${
      this.defs.length
        ? `<defs>${this.defs.join("")}</defs>`
        : ""
    }${this.out.join("")}</svg>`;
  }
}

function svgColor(c) {
  const s = String(c || "#000").trim(),
    m = s.match(/^rgba?\(([^)]+)\)$/i);
  if (m) {
    const p = m[1]
      .split(/[\s,/]+/)
      .filter(Boolean)
      .map(Number);
    return [`rgb(${p[0]},${p[1]},${p[2]})`, p.length > 3 ? p[3] : 1];
  }
  if (/^#[0-9a-f]{8}$/i.test(s)) return [s.slice(0, 7), parseInt(s.slice(7), 16) / 255];
  return [s, 1];
}

function wrapText(x, text, maxW) {
  const out = [];
  let line = "";
  for (const w of String(text).split(/\s+/).filter(Boolean)) {
    const t = line ? line + " " + w : w;
    if (x.measureText(t).width <= maxW || !line) line = t;
    else {
      out.push(line);
      line = w;
    }
  }
  if (line) out.push(line);
  return out;
}

function fitText(x, text, font, maxW, maxLines, big, small) {
  for (let z = big; z >= small; z -= Math.max(1, Math.round(z * 0.06))) {
    x.font = font(z);
    const lines = wrapText(x, text, maxW);
    if (lines.length <= maxLines) return { z, lines };
  }
  x.font = font(small);
  const lines = wrapText(x, text, maxW);
  if (lines.length > maxLines) {
    lines.length = maxLines;
    lines[maxLines - 1] = lines[maxLines - 1].replace(/\s*\S*$/, "") + "…";
  }
  return { z: small, lines };
}
