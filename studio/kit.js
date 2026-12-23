/* The canvas kit. KIT is what a design program draws with, RUNNER runs one program inside a sandboxed iframe and
   measures the result, and Prog is the page's handle on that iframe. KIT and RUNNER are written in plain functions
   because their source is stringified: into the iframe here, and into the HTML5 ads the studio exports. */
function KIT(ENV) {
  var PAL = ENV.colors;
  function P(d) {
    var p = new Path2D(d);
    p._d = d;
    return p;
  }
  var logo = {};
  for (var k in ENV.logos) {
    logo[k] = {
      vb: ENV.logos[k].vb,
      paths: ENV.logos[k].paths.map(function (q) {
        return { p: P(q.d), fill: q.fill, rule: q.rule };
      }),
    };
  }
  function cl(v) {
    return Math.max(0, Math.min(1, v));
  }
  var E = {
    linear: cl,
    out: function (p) {
      return 1 - Math.pow(1 - cl(p), 3);
    },
    out4: function (p) {
      return 1 - Math.pow(1 - cl(p), 4);
    },
    in: function (p) {
      return Math.pow(cl(p), 3);
    },
    inOut: function (p) {
      p = cl(p);
      return p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
    },
    back: function (p) {
      p = cl(p);
      var c1 = 1.4,
        c3 = c1 + 1;
      return 1 + c3 * Math.pow(p - 1, 3) + c1 * Math.pow(p - 1, 2);
    },
  };
  return function make(ctx, W, H, t, dur, X) {
    X = X || {};
    var K = {
      W: W,
      H: H,
      M: Math.min(W, H),
      t: t,
      dur: dur,
      C: PAL,
      ease: E,
      clamp: cl,
      slide: X.slide || 0,
      slides: X.slides || 0,
      frame: X.frame || 0,
      frameName: X.frameName || "",
      video: X.video || null,
      vt: X.vt || 0,
      cue: X.cue || "",
      clip: X.clip || null,
      speaker: X.speaker || "",
      photos: ENV.photoInfo || [],
    };
    K.head = function (z, w) {
      return (w || 700) + " " + Math.round(z) + "px " + ENV.fonts.head;
    };
    K.body = function (z, w) {
      return (w || 600) + " " + Math.round(z) + "px " + ENV.fonts.body;
    };
    K.at = function (s, d) {
      return cl((t - s) / (d || 1));
    };
    K.lerp = function (a, b, p) {
      return a + (b - a) * p;
    };
    K.wrap = function (text, maxW) {
      return wrapText(ctx, String(text == null ? "" : text), maxW);
    };
    K.fit = function (text, font, maxW, maxLines, big, small) {
      return fitText(
        ctx,
        String(text == null ? "" : text),
        font,
        maxW,
        maxLines || 2,
        Math.round(big),
        Math.round(small || big * 0.5),
      );
    };
    K.logoW = function (kind, h) {
      var L = logo[kind === "white" ? "white" : "color"];
      return (L.vb[2] * h) / L.vb[3];
    };
    K.logo = function (kind, x, y, h) {
      var L = logo[kind === "white" ? "white" : "color"],
        s = h / L.vb[3];
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(s, s);
      ctx.translate(-L.vb[0], -L.vb[1]);
      for (var i = 0; i < L.paths.length; i++) {
        ctx.fillStyle = L.paths[i].fill;
        ctx.fill(L.paths[i].p, L.paths[i].rule);
      }
      ctx.restore();
      return L.vb[2] * s;
    };
    K.photo = function (i) {
      var ph = X.photos || [];
      if (i == null) i = X.pick;
      return i == null ? null : ph[i] || null;
    };
    K.photoMeta = function (i) {
      if (i == null) i = X.pick;
      var m = i == null ? null : (ENV.photoInfo || [])[i];
      return m || null;
    };
    K.cover = function (img, x, y, w, h, r, fx, fy) {
      if (!img) return;
      var iw = img.width,
        ih = img.height,
        s = Math.max(w / iw, h / ih),
        sw = w / s,
        sh = h / s;
      var sx = (iw - sw) * (fx == null ? 0.5 : fx),
        sy = (ih - sh) * (fy == null ? 0.5 : fy);
      ctx.save();
      ctx.beginPath();
      if (r) ctx.roundRect(x, y, w, h, r);
      else ctx.rect(x, y, w, h);
      ctx.clip();
      ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
      ctx.restore();
    };
    K.button = function (label, x, y, z, o) {
      o = o || {};
      ctx.save();
      ctx.font = K.body(z, 700);
      var tw = ctx.measureText(label).width,
        h = Math.round(z * 2.4),
        w = Math.round(tw + z * 2.2);
      if (!o.dry) {
        ctx.fillStyle = o.fill || PAL.apricot;
        ctx.beginPath();
        ctx.roundRect(x, y, w, h, h / 2);
        ctx.fill();
        ctx.fillStyle = o.ink || PAL.ink;
        ctx.textBaseline = "middle";
        ctx.textAlign = "left";
        ctx.fillText(label, x + z * 1.1, y + h / 2 + z * 0.04);
      }
      ctx.restore();
      return { w: w, h: h };
    };
    K.rnd = function (seed) {
      var a = seed >>> 0 || 1;
      return function () {
        a |= 0;
        a = (a + 0x6d2b79f5) | 0;
        var r = Math.imul(a ^ (a >>> 15), 1 | a);
        r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
        return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
      };
    };
    K.P = P;
    K.lib = {};
    var L = typeof LIB === "object" && LIB ? LIB : {};
    for (var n in L)
      (function (n, fn) {
        K.lib[n] = function (o) {
          try {
            return fn(ctx, K, o || {});
          } catch (e) {
            throw new Error("K.lib." + n + ": " + ((e && e.message) || e));
          }
        };
      })(n, L[n]);
    return K;
  };
}

function RUNNER() {
  var make = KIT(ENV),
    photos = [],
    ready = Promise.resolve();

  (function () {
    var Base = window.Path2D;
    class RecPath extends Base {
      constructor(d) {
        super(...(d === undefined ? [] : [d]));
        var r = (this._r = Object.create(SvgCtx.prototype));
        r.m = [1, 0, 0, 1, 0, 0];
        r.pt = function (x, y) {
          return [+Number(x).toFixed(4), +Number(y).toFixed(4)];
        };
        r.path = typeof d === "string" ? d : d && d._d != null ? d._d : "";
        this._d = d && typeof d === "object" && d._d == null ? null : r.path;
        this._m = (d && d._m) || null;
      }
      addPath(p, m) {
        super.addPath(p, m);
        var id = !m || m.isIdentity,
          r = this._r;
        if (this._d == null || p._d == null) this._d = null;
        else if (!this._d) {
          r.path = this._d = p._d;
          this._m = id ? p._m || null : p._m ? (this._d = null) : [m.a, m.b, m.c, m.d, m.e, m.f];
        } else if (id && !this._m && !p._m) this._d = r.path += p._d;
        else this._d = null;
      }
    }
    [
      "moveTo",
      "lineTo",
      "bezierCurveTo",
      "quadraticCurveTo",
      "rect",
      "roundRect",
      "arc",
      "ellipse",
      "arcTo",
      "closePath",
    ].forEach(function (k) {
      RecPath.prototype[k] = function () {
        Base.prototype[k].apply(this, arguments);
        if (this._m) this._d = null;
        this._r[k].apply(this._r, arguments);
        if (this._d != null) this._d = this._r.path;
      };
    });
    window.Path2D = RecPath;
  })();
  function post(m, tr) {
    parent.postMessage(m, "*", tr || []);
  }
  function where(err) {
    var m = String((err && err.stack) || "").match(/srcdoc:(\d+):(\d+)/);
    return m ? " (line " + Math.max(1, Number(m[1]) - PROG_LINE) + ")" : "";
  }
  function check(ctx, W, H, s, warn, minOver) {
    var ft = ctx.fillText.bind(ctx),
      minPx = minOver || (W <= 350 || H <= 120 ? 10 : Math.max(12, Math.min(W, H) * 0.018));
    ctx.fillText = function (str, x, y, mw) {
      try {
        if (!ctx.__quiet && ctx.globalAlpha > 0.2 && String(str).trim()) {
          var px = parseFloat((/(\d+(?:\.\d+)?)px/.exec(ctx.font) || [0, 10])[1]),
            tm = ctx.getTransform(),
            k = Math.sqrt(Math.abs(tm.a * tm.d - tm.b * tm.c)) / s,
            w = ctx.measureText(str).width;
          var al = ctx.textAlign,
            x0 = al === "center" ? x - w / 2 : al === "right" || al === "end" ? x - w : x,
            bl = ctx.textBaseline;
          var y0 = bl === "top" ? y : bl === "middle" ? y - px / 2 : bl === "bottom" ? y - px : y - px * 0.8,
            y1 = y0 + px;
          var a = tm.transformPoint ? tm.transformPoint(new DOMPoint(x0, y0)) : { x: x0, y: y0 },
            b = tm.transformPoint ? tm.transformPoint(new DOMPoint(x0 + w, y1)) : { x: x0 + w, y: y1 };
          var L = Math.min(a.x, b.x) / s,
            R = Math.max(a.x, b.x) / s,
            T = Math.min(a.y, b.y) / s,
            B = Math.max(a.y, b.y) / s,
            label = String(str).slice(0, 40);
          if (L < -2 || R > W + 2 || T < -2 || B > H + 2) warn.push("Text runs off the frame: \u201c" + label + "\u201d");
          else if (L < 4 || R > W - 4) warn.push("Text touches the edge: \u201c" + label + "\u201d");
          if (px * k < minPx - 0.5)
            warn.push(
              "Text is " + Math.round(px * k) + "px, too small to read at " + W + "x" + H + ": \u201c" + label + "\u201d",
            );
          if (typeof ctx.fillStyle === "string")
            (ctx.__texts = ctx.__texts || []).push({
              str: String(str),
              x: x,
              y: y,
              mw: mw,
              font: ctx.font,
              al: ctx.textAlign,
              bl: ctx.textBaseline,
              tm: tm,
              a: ctx.globalAlpha,
              label: label,
              box: { L: L, R: R, T: T, B: B },
              px: px * k,
              rot: Math.abs(tm.b) > 0.01 * Math.abs(tm.a),
            });
        }
      } catch (e) {
        console.warn("One line's size and place weren't checked:", e);
      }
      return ft(str, x, y, mw);
    };
  }

  function layout(T, logo, W, H, std, warn) {
    try {
      var M = Math.min(W, H),
        thin = W / H >= 3 || H / W >= 3 || M < 120,
        mg = Math.max(thin ? 4 : 8, M * (thin ? std.banner : std.margin)),
        r = function (v) {
          return Math.round(v);
        };
      var items = (T || [])
        .filter(function (t) {
          return !t.rot && t.a > 0.6 && t.box;
        })
        .map(function (t) {
          return { b: t.box, px: t.px, al: t.al, label: t.label };
        });
      if (logo) items.push({ b: logo, px: 0, al: "logo", label: "the logo" });
      if (!std.house) {
        items.forEach(function (it) {
          var b = it.b,
            d = Math.min(b.L, W - b.R, b.T, H - b.B);
          if (d >= 0 && d < mg * 0.7)
            warn.push(
              "Too close to the edge (" +
                r(d) +
                "px; keep " +
                r(mg) +
                "px clear on every side): " +
                (it.al === "logo" ? "the logo" : "\u201c" + it.label + "\u201d"),
            );
        });

        var lefts = items.filter(function (it) {
          return it.al === "left" || it.al === "start" || it.al === "logo";
        });
        for (var i = 0; i < lefts.length; i++)
          for (var j = i + 1; j < lefts.length; j++) {
            var a = lefts[i].b,
              b = lefts[j].b,
              dx = Math.abs(a.L - b.L);
            var stacked = Math.min(Math.abs(a.T - b.B), Math.abs(b.T - a.B)) < M * 0.25;
            if (stacked && dx > Math.max(2, M * 0.004) && dx < M * 0.015)
              warn.push(
                "Left edges nearly line up but don't (" +
                  r(a.L) +
                  "px vs " +
                  r(b.L) +
                  "px): put \u201c" +
                  lefts[i].label +
                  "\u201d and \u201c" +
                  lefts[j].label +
                  "\u201d on one exact edge",
              );
          }
      }

      var tx = items.filter(function (it) {
        return it.al !== "logo";
      });
      for (var p0 = 0; p0 < tx.length; p0++)
        for (var q0 = p0 + 1; q0 < tx.length; q0++) {
          var p = tx[p0],
            q = tx[q0],
            A = p.b,
            B = q.b;
          var ox = Math.min(A.R, B.R) - Math.max(A.L, B.L),
            oy = Math.min(A.B, B.B) - Math.max(A.T, B.T);
          if (ox > 2 && oy > Math.min(p.px, q.px) * 0.25 && p.label !== q.label)
            warn.push("Text overlaps text: \u201c" + p.label + "\u201d and \u201c" + q.label + "\u201d");
          else if (ox > 2 && Math.abs(p.px - q.px) > Math.min(p.px, q.px) * 0.25) {
            var gap = Math.max(A.T, B.T) - Math.min(A.B, B.B);
            if (gap >= -1 && gap < Math.min(p.px, q.px) * 0.45)
              warn.push(
                "Crowded: \u201c" +
                  p.label +
                  "\u201d sits " +
                  r(Math.max(0, gap)) +
                  "px from \u201c" +
                  q.label +
                  "\u201d (give it at least " +
                  r(Math.min(p.px, q.px) * 0.6) +
                  "px)",
              );
          }
        }
    } catch (e) {
      console.warn("The layout wasn't checked:", e);
    }
  }

  function covered(ctx, cv, warn, redraw) {
    var T = ctx.__texts || [];
    if (!T.length) return;
    try {
      var W = cv.width,
        H = cv.height,
        fin = ctx.getImageData(0, 0, W, H).data,
        bare = new OffscreenCanvas(W, H),
        b = bare.getContext("2d", { willReadFrequently: true });
      b.fillText = function () {};
      b.strokeText = function () {};
      redraw(b);
      var bg = b.getImageData(0, 0, W, H).data;
      var x = new OffscreenCanvas(W, H).getContext("2d", { willReadFrequently: true });
      T.forEach(function (r) {
        x.setTransform(1, 0, 0, 1, 0, 0);
        x.clearRect(0, 0, W, H);
        x.setTransform(r.tm);
        x.font = r.font;
        x.textAlign = r.al;
        x.textBaseline = r.bl;
        x.fillStyle = "#000";
        x.fillText(r.str, r.x, r.y, r.mw);
        var m = x.getImageData(0, 0, W, H).data,
          n = 0,
          seen = 0;
        for (var i = 3; i < m.length; i += 4 * 3)
          if (m[i] > 220) {
            n++;
            if (Math.abs(fin[i - 3] - bg[i - 3]) + Math.abs(fin[i - 2] - bg[i - 2]) + Math.abs(fin[i - 1] - bg[i - 1]) > 45)
              seen++;
          }
        if (n > 20 && seen / n < 0.5)
          warn.push("Text is hidden (drawn over, or the same colour as what's behind it): \u201c" + r.label + "\u201d");
      });
    } catch (e) {
      console.warn("Hidden text wasn't checked:", e);
    }
  }

  function timing(W, H, hold, X, blank) {
    var s = Math.min(1, (blank ? 120 : 240) / Math.max(W, H)),
      D = PROG.dur;
    var shot = function (t, rec) {
      var cv = new OffscreenCanvas(Math.max(1, Math.round(W * s)), Math.max(1, Math.round(H * s))),
        c = cv.getContext("2d", { willReadFrequently: true });
      c.scale(s, s);
      if (rec) {
        var ft = c.fillText.bind(c);
        c.fillText = function (str, x, y, mw) {
          if (String(str).trim() && !c.__quiet) {
            var px = parseFloat((/(\d+(?:\.\d+)?)px/.exec(c.font) || [0, 10])[1]),
              tm = c.getTransform();
            (c.__t = c.__t || []).push({
              s: String(str),
              px: (px * Math.sqrt(Math.abs(tm.a * tm.d - tm.b * tm.c))) / s,
              a: c.globalAlpha,
            });
          }
          return ft(str, x, y, mw);
        };
      }
      PROG.draw(c, t, make(c, W, H, t, D, X));
      return { c: c, cv: cv };
    };
    if (blank) {
      var B = [],
        prev = -1;
      for (var b = 0.4; b < D - 0.3; b += 0.1) {
        var f0 = shot(b, false),
          d = f0.c.getImageData(0, 0, f0.cv.width, f0.cv.height).data,
          n = 0,
          k = 0;
        for (var j = 0; j < d.length; j += 16) {
          k++;
          if (Math.abs(d[j] - d[0]) + Math.abs(d[j + 1] - d[1]) + Math.abs(d[j + 2] - d[2]) < 30) n++;
        }
        if (n / k > 0.995) {
          if (b - prev > 0.15) B.push(Math.round(b * 10) / 10);
          prev = b;
        }
      }
      return { dur: D, blank: B.slice(0, 6) };
    }
    var fin = shot(D, true),
      big = Math.max.apply(
        null,
        (fin.c.__t || [{ px: 0 }]).map(function (o) {
          return o.px;
        }),
      ),
      headA = {};
    (fin.c.__t || [])
      .filter(function (o) {
        return o.px >= big * 0.85;
      })
      .forEach(function (o) {
        headA[o.s] = Math.max(headA[o.s] || 0, o.a);
      });
    var heads = Object.keys(headA);
    var ready = null;
    for (var t = 0; t <= D + 0.001; t += 0.25) {
      var f = shot(t, true).c.__t || [];
      if (
        heads.length &&
        heads.every(function (h) {
          return f.some(function (o) {
            return o.s === h && o.a >= headA[h] * 0.95;
          });
        })
      ) {
        ready = t;
        break;
      }
    }
    var diff = function (a, b) {
      var x = a.c.getImageData(0, 0, a.cv.width, a.cv.height).data,
        y = b.c.getImageData(0, 0, b.cv.width, b.cv.height).data,
        n = 0;
      for (var i = 0; i < x.length; i += 16)
        if (Math.abs(x[i] - y[i]) + Math.abs(x[i + 1] - y[i + 1]) + Math.abs(x[i + 2] - y[i + 2]) > 24) n++;
      return n / (x.length / 16);
    };
    var still = D;
    for (var u = D - 0.25; u >= 0; u -= 0.25) {
      if (diff(shot(u, false), fin) > 0.01) break;
      still = u;
    }
    return { dur: D, ready: ready, still: still, hold: hold || 1 };
  }
  function svgPatch(c) {
    c.isPointInPath = function () {
      return false;
    };
  }
  window.addEventListener("message", function (e) {
    var m = e.data;
    if (!m || !m.op) return;
    (async function () {
      try {
        if (m.op === "photos") {
          photos = m.photos || [];
          return post({ rid: m.rid, ok: 1 });
        }
        await ready;
        if (!window.PROG || !PROG.draw) throw new Error(window.__err || "The program has no draw(ctx, t, K) function.");
        var W = m.W,
          H = m.H,
          s = m.scale || 1,
          t = m.t == null ? PROG.dur : Math.min(m.t, PROG.dur),
          X = m.extra || {},
          warn = [];
        X.photos = photos;
        if (m.op === "timing") return post({ rid: m.rid, timing: timing(W, H, m.hold, X, m.blank) });
        if (m.as === "svg") {
          var sv = new SvgCtx(W, H);
          svgPatch(sv);
          PROG.draw(sv, t, make(sv, W, H, t, PROG.dur, X));
          return post({ rid: m.rid, svg: sv.toSVG() });
        }
        var cv = new OffscreenCanvas(Math.round(W * s), Math.round(H * s)),
          ctx = cv.getContext("2d", { willReadFrequently: !!m.check });
        ctx.scale(s, s);
        if (m.check) check(ctx, W, H, s, warn, m.minPx);
        var said = [],
          rec = function (n) {
            var f0 = ctx[n];
            ctx[n] = function (str) {
              if (String(str).trim() && ctx.globalAlpha > 0.2 && said[said.length - 1] !== String(str)) said.push(String(str));
              return f0.apply(ctx, arguments);
            };
          };
        rec("fillText");
        rec("strokeText");
        var KK = make(ctx, W, H, t, PROG.dur, X);
        if (m.check) {
          var lg = KK.logo;
          KK.logo = function (k, x, y, h) {
            var w = KK.logoW(k, h),
              tm = ctx.getTransform(),
              p0 = tm.transformPoint(new DOMPoint(x, y)),
              p1 = tm.transformPoint(new DOMPoint(x + w, y + h)),
              MM = Math.min(W, H);
            if (ctx.globalAlpha > 0.6)
              ctx.__logo = {
                L: Math.min(p0.x, p1.x) / s,
                R: Math.max(p0.x, p1.x) / s,
                T: Math.min(p0.y, p1.y) / s,
                B: Math.max(p0.y, p1.y) / s,
              };
            if (m.logo && MM > 300 && (h > MM * m.logo.max || h < MM * m.logo.min))
              warn.push(
                "The logo is too " +
                  (h > MM * m.logo.max ? "big" : "small") +
                  " (" +
                  Math.round(h) +
                  "px tall): the standard is about " +
                  Math.round(MM * m.logo.size) +
                  "px",
              );
            return lg(k, x, y, h);
          };
          var bt = KK.button;
          KK.button = function (label, x, y, z, o) {
            var r = bt.apply(this, arguments);
            try {
              var tm = ctx.getTransform();
              ctx.save();
              ctx.font = KK.body(z, 700);
              var tw = ctx.measureText(label).width;
              ctx.restore();
              var h = Math.round(z * 2.4),
                w = Math.round(tw + z * 2.2),
                p0 = tm.transformPoint(new DOMPoint(x, y)),
                p1 = tm.transformPoint(new DOMPoint(x + w, y + h));
              if (ctx.globalAlpha > 0.6)
                ctx.__btn = {
                  L: Math.min(p0.x, p1.x) / s,
                  R: Math.max(p0.x, p1.x) / s,
                  T: Math.min(p0.y, p1.y) / s,
                  B: Math.max(p0.y, p1.y) / s,
                };
            } catch (e) {
              console.warn("The button's place wasn't noted:", e);
            }
            return r;
          };
        }
        PROG.draw(ctx, t, KK);
        if (m.check && m.std) layout(ctx.__texts, ctx.__logo, W, H, m.std, warn);

        if (m.check && m.std && !m.std.house) {
          var Lg = ctx.__logo,
            Bt = ctx.__btn,
            MM2 = Math.min(W, H);
          if (
            Lg &&
            MM2 > 300 &&
            W / H < 3 &&
            Lg.B < H * 0.25 &&
            (ctx.__texts || []).some(function (q) {
              return q.box && q.box.T < H * 0.22 && q.box.R < Lg.L;
            })
          )
            warn.push("The logo shares the top row with the headline: put it bottom right, level with the button");
          if (Lg && Bt && MM2 > 300 && W / H < 3 && Lg.T > H * 0.6 && Bt.T > H * 0.6 && Math.abs(Lg.B - Bt.B) > MM2 * 0.015)
            warn.push(
              "The button's bottom (" +
                Math.round(Bt.B) +
                "px) and the logo's bottom (" +
                Math.round(Lg.B) +
                "px) don't line up: put them on one baseline",
            );
        }
        if (m.check && m.std)
          covered(ctx, cv, warn, function (b) {
            b.scale(s, s);
            PROG.draw(b, t, make(b, W, H, t, PROG.dur, X));
          });
        if (X.video && X.video.close) X.video.close();
        if (m.as === "png") {
          var b = await cv.convertToBlob({ type: "image/png" });
          post({
            rid: m.rid,
            blob: b,
            said: said,
            warn: warn
              .filter(function (v, i, a) {
                return a.indexOf(v) === i;
              })
              .slice(0, 12),
          });
        } else {
          var bm = cv.transferToImageBitmap();
          post({ rid: m.rid, bitmap: bm }, [bm]);
        }
      } catch (err) {
        post({ rid: m.rid, error: String((err && err.message) || err) + where(err) });
      }
    })();
  });
  post({
    ready: 1,
    dur: window.PROG && PROG.dur,
    slides: window.PROG && PROG.slides,
    error: window.__err || (!window.PROG || !PROG.draw ? "The program has no draw(ctx, t, K) function." : null),
  });
}

const KIT_SRC = [wrapText, fitText, KIT].map((f) => f.toString()).join("\n");

const SVG_SRC = `const esc = ${esc.toString()};\n${svgColor.toString()}\n${SvgCtx.toString()}`;

const safeCode = (c) =>
  String(c)
    .replace(/<\/script/gi, "<\\/script")
    .replace(/<!--/g, "<\\!--");

function photoInfo() {
  return allPhotos().map((p, i) => ({
    i,
    desc: p.desc,
    ...(p.focus ? { focus: p.focus } : {}),
    ...(p.keep ? { keep: p.keep } : {}),
  }));
}

// What a design may know about the brand, embedded in its sandbox and in exported ads.
const envJson = (photos) =>
  JSON.stringify({ logos: LOGO_ENV, colors: BRAND.colors, fonts: BRAND.fonts, photoInfo: photos }).replace(/</g, "\\u003c");

const libScripts = (comps) =>
  `<script>var LIB={};<\/script>` +
  comps.map((c) => `<script>try{LIB[${JSON.stringify(c.name)}]=(${safeCode(c.code)});}catch(e){}<\/script>`).join("");

// A design is a program someone else wrote, so its frame may run scripts and draw but not load or send anything. Browsers
// don't apply a CSP to WebRTC, so that is taken away before the design runs.
const RUNNER_CSP = "default-src 'none'; script-src 'unsafe-inline'; img-src data: blob:",
  NO_WEBRTC = `["RTCPeerConnection","webkitRTCPeerConnection"].forEach(function(k){Object.defineProperty(window,k,{value:undefined})});`;

function runnerDoc(code, comps = allComps()) {
  const pre = `<!DOCTYPE html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${RUNNER_CSP}"></head><body><script>${NO_WEBRTC}window.__err=null;window.onerror=function(m,s,l){window.__err=String(m)+(l?" (line "+Math.max(1,l-PROG_LINE)+")":"");};<\/script>${libScripts(comps)}<script>${KIT_SRC}\n${SVG_SRC}\nvar ENV=${envJson(photoInfo())};<\/script><script>\nvar PROG=(function(){\n`;
  const lines = pre.split("\n").length - 1;
  return (
    pre.replace("window.__err=null;", `var PROG_LINE=${lines};window.__err=null;`) +
    `${safeCode(code)}\n;return {draw:typeof draw==="function"?draw:null,dur:typeof DURATION==="number"&&DURATION>0?DURATION:5,slides:typeof SLIDES==="number"?SLIDES:0};})();\n<\/script><script>(${RUNNER.toString()})();<\/script></body></html>`
  );
}

const RUNNERS = new Map();

window.addEventListener("message", (e) => {
  const r = RUNNERS.get(e.source);
  if (r) r.onmsg(e.data);
});

class Prog {
  constructor(code, comps) {
    this.code = code;
    this.rid = 0;
    this.wait = {};
    this.dead = false;
    const f = (this.frame = document.createElement("iframe"));
    f.setAttribute("sandbox", "allow-scripts");
    f.setAttribute("aria-hidden", "true");
    f.tabIndex = -1;
    f.style.cssText = "position:fixed;left:-4000px;top:0;width:40px;height:40px;border:0;visibility:hidden";
    this.ready = new Promise((res) => {
      this._ready = res;
      setTimeout(() => res({ error: "The design didn't load in time." }), 15000);
    });
    f.srcdoc = runnerDoc(code, comps);
    document.body.appendChild(f);
    RUNNERS.set(f.contentWindow, this);
  }
  onmsg(m) {
    if (m.ready) {
      this.dur = m.dur;
      this.slides = m.slides;
      this.err = m.error;
      if (!m.error && photoBitmaps.length) this.call({ op: "photos", photos: photoBitmaps }).catch(() => {});
      this._ready({ error: m.error, dur: m.dur });
      return;
    }
    const w = this.wait[m.rid];
    if (!w) return;
    delete this.wait[m.rid];
    clearTimeout(w.to);
    m.error ? w.rej(new Error(m.error)) : w.res(m);
  }
  call(msg, ms = 12000) {
    if (this.dead) return Promise.reject(new Error("This design was closed."));
    const rid = ++this.rid;
    return new Promise((res, rej) => {
      this.wait[rid] = {
        res,
        rej,
        to: setTimeout(() => {
          delete this.wait[rid];
          rej(new Error("Drawing took too long (an endless loop?)"));
          this.kill();
        }, ms),
      };
      const tr = msg.extra?.video ? [msg.extra.video] : [];
      this.frame.contentWindow.postMessage({ ...msg, rid }, "*", tr);
    });
  }
  render(W, H, opt = {}) {
    return this.call(
      {
        op: "render",
        W,
        H,
        t: opt.t,
        scale: opt.scale || 1,
        as: opt.as || "png",
        check: !!opt.check,
        std: opt.std,
        minPx: opt.minPx,
        logo: opt.logo,
        extra: opt.extra || {},
      },
      opt.ms || 12000,
    );
  }
  timing(W, H, opt = {}) {
    return this.call(
      { op: "timing", W, H, hold: opt.hold, blank: !!opt.blank, extra: opt.extra || {} },
      opt.blank ? 60000 : 30000,
    ).then((m) => m.timing);
  }
  kill() {
    this.dead = true;
    RUNNERS.delete(this.frame.contentWindow);
    this.frame.remove();
  }
}
