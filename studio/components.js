/* The seed component library. A component is a function (ctx, K, o) that paints itself inside a box and animates from
   K.t; designs call it as K.lib.name({...}). The library stores source text, because each part is compiled inside the
   sandboxed iframe and travels inside exported HTML5 ads, so a part may only use ctx, K and o (and K.lib for others).
   Parts must draw something sensible with no options at all: testComp runs them that way at three sizes. */
const SEEDS = (() => {
  const seed = (name, kind, desc, opts, sample, fn) => ({
    name,
    kind,
    seed: true,
    desc,
    opts,
    sample,
    code: typeof fn === "string" ? fn : fn.toString(),
  });

  const headline = function (ctx, K, o) {
    var x = o.x == null ? K.W * 0.08 : o.x,
      y = o.y == null ? K.H * 0.12 : o.y,
      f = K.fit(o.text || "Headline", K.head, o.w || K.W * 0.84, o.lines || 3, o.size || K.M * 0.11, o.min || K.M * 0.05),
      p = K.ease.out(K.at(o.at || 0, 0.5));
    ctx.save();
    ctx.globalAlpha *= p;
    ctx.translate(0, (1 - p) * f.z * 0.4);
    ctx.font = K.head(f.z);
    ctx.fillStyle = o.color || K.C.pine;
    ctx.textBaseline = "top";
    f.lines.forEach(function (l, i) {
      ctx.fillText(l, x, y + i * f.z * 1.12);
    });
    ctx.restore();
    return { z: f.z, h: (f.lines.length - 1) * f.z * 1.12 + f.z };
  };

  const body = function (ctx, K, o) {
    var x = o.x == null ? K.W * 0.08 : o.x,
      y = o.y == null ? K.H * 0.5 : o.y,
      font = function (z) {
        return K.body(z, o.weight || 400);
      },
      f = K.fit(o.text || "Supporting line", font, o.w || K.W * 0.84, o.lines || 3, o.size || K.M * 0.05, o.min || K.M * 0.03),
      p = K.ease.out(K.at(o.at || 0, 0.5));
    ctx.save();
    ctx.globalAlpha *= p;
    ctx.font = font(f.z);
    ctx.fillStyle = o.color || K.C.stone;
    ctx.textBaseline = "top";
    f.lines.forEach(function (l, i) {
      ctx.fillText(l, x, y + i * f.z * 1.32);
    });
    ctx.restore();
    return { z: f.z, h: (f.lines.length - 1) * f.z * 1.32 + f.z };
  };

  const cta = function (ctx, K, o) {
    var p = K.ease.back(K.at(o.at || 0, 0.5)),
      z = o.size || K.M * 0.045,
      x = o.x == null ? K.W * 0.08 : o.x,
      y = o.y == null ? K.H * 0.8 : o.y,
      s = K.button(o.label || "See a plan", x, y, z, { dry: true });
    ctx.save();
    ctx.globalAlpha *= K.clamp(p);
    ctx.translate(x + s.w / 2, y + s.h / 2);
    ctx.scale(0.9 + 0.1 * p, 0.9 + 0.1 * p);
    ctx.translate(-x - s.w / 2, -y - s.h / 2);
    K.button(o.label || "See a plan", x, y, z, { fill: o.fill, ink: o.ink });
    ctx.restore();
    return s;
  };

  const chip = function (ctx, K, o) {
    var z = o.size || K.M * 0.035,
      x = o.x == null ? K.W * 0.08 : o.x,
      y = o.y == null ? K.H * 0.08 : o.y,
      text = o.text || "Label";
    ctx.save();
    ctx.globalAlpha *= K.ease.out(K.at(o.at || 0, 0.4));
    ctx.font = K.body(z, 700);
    var w = ctx.measureText(text).width + z * 1.6,
      h = z * 2;
    ctx.fillStyle = o.fill || K.C.mist;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, h / 2);
    ctx.fill();
    ctx.fillStyle = o.ink || K.C.pine;
    ctx.textBaseline = "middle";
    ctx.fillText(text, x + z * 0.8, y + h / 2 + z * 0.05);
    ctx.restore();
    return { w: w, h: h };
  };

  const checklist = function (ctx, K, o) {
    var items = o.items || ["List every order", "Group stops by area", "Confirm each window"],
      x = o.x == null ? K.W * 0.08 : o.x,
      y = o.y == null ? K.H * 0.3 : o.y,
      z = o.size || K.M * 0.05,
      w = o.w || K.W - x * 2,
      gap = o.gap || z * 0.9;
    items.forEach(function (it, i) {
      var p = K.ease.out(K.at((o.at || 0) + i * 0.25, 0.4)),
        f = K.fit(
          it,
          function (q) {
            return K.body(q, 700);
          },
          w - z * 1.9,
          2,
          z,
          z * 0.7,
        );
      ctx.save();
      ctx.globalAlpha *= p;
      ctx.fillStyle = o.tick || K.C.fern;
      ctx.beginPath();
      ctx.arc(x + z * 0.6, y + z * 0.5, z * 0.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = o.mark || K.C.white;
      ctx.lineWidth = z * 0.14;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.beginPath();
      ctx.moveTo(x + z * 0.33, y + z * 0.52);
      ctx.lineTo(x + z * 0.53, y + z * 0.72);
      ctx.lineTo(x + z * 0.88, y + z * 0.3);
      ctx.stroke();
      ctx.font = K.body(f.z, 700);
      ctx.fillStyle = o.color || K.C.ink;
      ctx.textBaseline = "top";
      f.lines.forEach(function (l, j) {
        ctx.fillText(l, x + z * 1.7, y + j * f.z * 1.25);
      });
      ctx.restore();
      y += Math.max(z * 1.2, f.lines.length * f.z * 1.25) + gap;
    });
    return { bottom: y - gap };
  };

  const compareBars = function (ctx, K, o) {
    var x = o.x == null ? K.W * 0.1 : o.x,
      y = o.y == null ? K.H * 0.2 : o.y,
      w = o.w || K.W * 0.8,
      h = o.h || K.H * 0.6,
      a = o.a || 14,
      b = o.b || 5,
      n = Math.max(a, b),
      gapRow = h * 0.1,
      cols = 1,
      cell = 0,
      rowsOf = function (v) {
        return Math.ceil(v / cols);
      };
    // The grid that gives the largest parcels.
    for (var c = 1; c <= n; c++) {
      var size = Math.min(w / c, (h - gapRow) / (Math.ceil(a / c) + Math.ceil(b / c)));
      if (size > cell) {
        cell = size;
        cols = c;
      }
    }
    var s = cell * 0.74,
      x0 = x + (w - cell * cols) / 2,
      y0 = y + (h - gapRow - cell * (rowsOf(a) + rowsOf(b))) / 2;
    var parcel = function (X, Y, fill, tape, p) {
      if (p <= 0) return;
      ctx.save();
      ctx.globalAlpha *= p;
      ctx.translate(X + s / 2, Y + s / 2);
      ctx.scale(0.6 + 0.4 * p, 0.6 + 0.4 * p);
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.roundRect(-s / 2, -s / 2, s, s, s * 0.14);
      ctx.fill();
      ctx.fillStyle = tape;
      ctx.fillRect(-s * 0.09, -s / 2, s * 0.18, s * 0.5);
      ctx.restore();
    };
    for (var i = 0; i < a; i++)
      parcel(
        x0 + (i % cols) * cell,
        y0 + Math.floor(i / cols) * cell,
        o.base || K.C.fern,
        o.tape || "rgba(18,51,42,.35)",
        K.ease.out(K.at((o.at || 0) + i * 0.05, 0.35)),
      );
    var y1 = y0 + rowsOf(a) * cell + gapRow;
    ctx.save();
    ctx.globalAlpha *= 0.45;
    ctx.fillStyle = o.line || o.base || K.C.fern;
    ctx.fillRect(x0, y1 - gapRow / 2 - cell * 0.13 - 1, cell * cols - cell * 0.26, Math.max(1.5, K.M * 0.003));
    ctx.restore();
    for (var j = 0; j < b; j++)
      parcel(
        x0 + (j % cols) * cell,
        y1 + Math.floor(j / cols) * cell,
        o.hi || K.C.apricot,
        o.tape || "rgba(18,51,42,.35)",
        K.ease.out(K.at((o.at || 0) + 0.9 + j * 0.08, 0.35)),
      );
  };

  const routeLine = function (ctx, K, o) {
    var x = o.x == null ? K.W * 0.1 : o.x,
      y = o.y == null ? K.H * 0.2 : o.y,
      w = o.w || K.W * 0.8,
      h = o.h || K.H * 0.6,
      n = o.stops || 5,
      rnd = K.rnd(o.seed || 7),
      m = Math.min(w, h),
      tall = h > w * 1.25,
      r = Math.max(2.5, Math.min(m * 0.075, (tall ? h : w) / n / 5)),
      pts = [];
    for (var i = 0; i < n; i++) {
      var u = i / (n - 1),
        v = 0.5 + (i % 2 ? 1 : -1) * (0.2 + rnd() * 0.22);
      pts.push(
        tall
          ? [x + r * 1.6 + v * (w - r * 3.2), y + r * 1.6 + u * (h - r * 3.2)]
          : [x + r * 1.6 + u * (w - r * 3.2), y + r * 1.6 + v * (h - r * 3.2)],
      );
    }
    var at = function (u) {
      var k = Math.min(n - 2, Math.floor(u)),
        f = K.ease.inOut(u - k),
        g = u - k,
        a = pts[k],
        b = pts[k + 1];
      return tall ? [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * g] : [a[0] + (b[0] - a[0]) * g, a[1] + (b[1] - a[1]) * f];
    };
    var path = function (to) {
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (var q = 0.05; q < to; q += 0.05) {
        var c = at(q);
        ctx.lineTo(c[0], c[1]);
      }
      var e = at(Math.max(0, to - 0.0001));
      ctx.lineTo(e[0], e[1]);
    };
    var p = o.progress == null ? K.ease.inOut(K.at(o.at || 0, o.secs || 2.4)) : K.clamp(o.progress),
      go = p * (n - 1);
    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.lineWidth = Math.max(1.5, r * 0.5);
    ctx.strokeStyle = o.track || "rgba(111,185,143,.35)";
    path(n - 1);
    ctx.stroke();
    if (go > 0.01) {
      ctx.strokeStyle = o.line || K.C.fern;
      path(go);
      ctx.stroke();
    }
    pts.forEach(function (c, i) {
      var on = go >= i - 0.02,
        last = i === n - 1;
      ctx.fillStyle = on ? (last ? o.hi || K.C.apricot : o.dot || K.C.fern) : o.off || "#A9CDB8";
      ctx.beginPath();
      ctx.arc(c[0], c[1], last ? r * 1.35 : r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = o.core || K.C.white;
      ctx.beginPath();
      ctx.arc(c[0], c[1], (last ? r * 1.35 : r) * 0.42, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.restore();
  };

  const weekBoard = function (ctx, K, o) {
    var x = o.x == null ? K.W * 0.1 : o.x,
      y = o.y == null ? K.H * 0.15 : o.y,
      w = o.w || K.W * 0.8,
      h = o.h || K.H * 0.7,
      load = o.load || [4, 3, 4, 2, 3],
      n = load.length,
      gap = w * 0.025,
      cw = (w - gap * (n - 1)) / n,
      z = Math.min(cw * 0.26, h * 0.1),
      names = o.names || ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"],
      label = o.labels !== false && z >= (o.minLabel || 11),
      top = label ? z * 1.7 : 0,
      most = Math.max.apply(null, load),
      hi = o.day == null ? 0 : o.day,
      slot = (h - top) / Math.max(4, most);
    for (var d = 0; d < n; d++) {
      var X = x + d * (cw + gap);
      ctx.save();
      ctx.globalAlpha *= K.ease.out(K.at((o.at || 0) + d * 0.08, 0.4));
      if (label) {
        ctx.font = K.body(z, 700);
        ctx.fillStyle = o.ink || K.C.stone;
        ctx.textBaseline = "top";
        ctx.textAlign = "center";
        ctx.fillText(names[d] || "", X + cw / 2, y);
        ctx.textAlign = "left";
      }
      ctx.fillStyle = o.card || "rgba(111,185,143,.2)";
      ctx.beginPath();
      ctx.roundRect(X, y + top, cw, h - top, cw * 0.1);
      ctx.fill();
      ctx.restore();
      for (var k = 0; k < load[d]; k++) {
        var p = K.ease.out(K.at((o.at || 0) + 0.4 + d * 0.22 + k * 0.1, 0.4));
        if (p <= 0) continue;
        ctx.save();
        ctx.globalAlpha *= p;
        ctx.fillStyle = d === hi && k === 0 ? o.hi || K.C.apricot : o.fill || K.C.fern;
        ctx.beginPath();
        ctx.roundRect(
          X + cw * 0.1,
          y + top + slot * k + slot * 0.14 - (1 - p) * slot * 0.5,
          cw * 0.8,
          slot * 0.72,
          Math.min(cw, slot) * 0.12,
        );
        ctx.fill();
        ctx.restore();
      }
    }
  };

  const windowDial = function (ctx, K, o) {
    var x = o.x == null ? K.W * 0.1 : o.x,
      y = o.y == null ? K.H * 0.1 : o.y,
      w = o.w || K.W * 0.8,
      h = o.h || K.H * 0.8,
      r = Math.min(w, h) / 2,
      cx = x + w / 2,
      cy = y + h / 2,
      from = o.from == null ? 10 : o.from,
      hours = o.hours || 2,
      p = K.ease.inOut(K.at((o.at || 0) + 0.3, 1.2)),
      a0 = (from / 12) * Math.PI * 2 - Math.PI / 2,
      a1 = a0 + (hours / 12) * Math.PI * 2 * p;
    ctx.save();
    ctx.globalAlpha *= K.ease.out(K.at(o.at || 0, 0.4));
    ctx.fillStyle = o.face || K.C.white;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = r * 0.07;
    ctx.strokeStyle = o.rim || K.C.fern;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.96, 0, Math.PI * 2);
    ctx.stroke();
    if (p > 0) {
      ctx.fillStyle = o.hi || K.C.apricot;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, r * 0.8, a0, a1);
      ctx.closePath();
      ctx.fill();
    }
    ctx.strokeStyle = o.ink || K.C.pine;
    ctx.lineCap = "round";
    for (var i = 0; i < 12; i++) {
      var a = (i / 12) * Math.PI * 2;
      ctx.lineWidth = r * (i % 3 ? 0.025 : 0.045);
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * r * 0.76, cy + Math.sin(a) * r * 0.76);
      ctx.lineTo(cx + Math.cos(a) * r * 0.84, cy + Math.sin(a) * r * 0.84);
      ctx.stroke();
    }
    ctx.lineWidth = r * 0.06;
    [
      [a0, 0.5],
      [a1, 0.68],
    ].forEach(function (q) {
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(q[0]) * r * q[1], cy + Math.sin(q[0]) * r * q[1]);
      ctx.stroke();
    });
    ctx.fillStyle = o.ink || K.C.pine;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.07, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };

  const windowFrame = function (ctx, K, o) {
    var x = o.x == null ? K.W * 0.08 : o.x,
      y = o.y == null ? K.H * 0.1 : o.y,
      w = o.w || K.W * 0.84,
      h = o.h || K.H * 0.8,
      bar = Math.max(10, Math.min(h * 0.09, w * 0.05)),
      r = bar * 0.35;
    ctx.save();
    ctx.shadowColor = "rgba(18,51,42,.25)";
    ctx.shadowBlur = bar * 0.8;
    ctx.shadowOffsetY = bar * 0.25;
    ctx.fillStyle = o.page || K.C.white;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.fill();
    ctx.restore();
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.clip();
    ctx.fillStyle = o.bar || K.C.mist;
    ctx.fillRect(x, y, w, bar);
    [K.C.apricot, K.C.fern, K.C.lilac].forEach(function (c, i) {
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.arc(x + bar * (0.6 + i * 0.6), y + bar / 2, bar * 0.17, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.restore();
    return { x: x, y: y + bar, w: w, h: h - bar };
  };

  const sceneBrowser = function (ctx, K, o) {
    // One planning screen: orders on the left, the week in the middle. o.step 0 sorts orders, 1 drags them, 2 is the plan.
    var B = K.lib.windowFrame({ x: o.x, y: o.y, w: o.w, h: o.h }),
      step = o.step == null ? Math.min(2, Math.floor(K.t / 1.5)) : o.step,
      p = o.progress == null ? K.ease.inOut(K.at(step * 1.5, 1.2)) : K.ease.inOut(o.progress),
      pad = B.w * 0.03,
      z = Math.max(o.minText || 9, B.h * 0.045),
      lw = B.w * 0.28,
      X = B.x + pad,
      Y = B.y + pad,
      H = B.h - pad * 2,
      names = ["Orders", "This plan", "Thursday"],
      quiet = ctx.__quiet;
    ctx.__quiet = true;
    var word = function (s, x, y, size, color, bold) {
      ctx.font = K.body(size, bold ? 700 : 400);
      ctx.fillStyle = color;
      ctx.textBaseline = "top";
      ctx.fillText(s, x, y);
    };
    ctx.save();
    ctx.beginPath();
    ctx.rect(B.x, B.y, B.w, B.h);
    ctx.clip();
    word(names[0], X, Y, z, K.C.pine, 1);
    var rowY = Y + z * 1.8,
      n = 6,
      rh = (H - z * 1.8) / n,
      rnd = K.rnd(11),
      picked = step === 0 ? Math.floor(p * 5.99) : 5;
    for (var i = 0; i < n; i++) {
      var gone = step > 1 || (step === 1 && p > i / n);
      ctx.fillStyle = gone ? "rgba(221,230,224,.45)" : i === picked && step === 0 ? "#DDF0E4" : K.C.paper;
      ctx.beginPath();
      ctx.roundRect(X, rowY + i * rh, lw, rh * 0.82, rh * 0.14);
      ctx.fill();
      ctx.fillStyle = gone ? K.C.mist : [K.C.fern, K.C.leaf, K.C.plum][i % 3];
      ctx.beginPath();
      ctx.arc(X + rh * 0.4, rowY + i * rh + rh * 0.41, rh * 0.14, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = gone ? "rgba(102,117,110,.25)" : "rgba(102,117,110,.55)";
      ctx.beginPath();
      ctx.roundRect(X + rh * 0.75, rowY + i * rh + rh * 0.32, lw * (0.38 + rnd() * 0.3), rh * 0.18, rh * 0.09);
      ctx.fill();
    }
    var bx = X + lw + pad,
      bw = B.x + B.w - pad - bx,
      days = 5,
      g = bw * 0.02,
      cw = (bw - g * (days - 1)) / days,
      load = [2, 3, 2, 4, 2],
      cur = [0, 0];
    word(step === 2 ? names[2] : names[1], bx, Y, z, K.C.pine, 1);
    if (step < 2) {
      var k = 0,
        total = 13,
        done = step === 0 ? 0 : p * total;
      for (var d = 0; d < days; d++) {
        var cx = bx + d * (cw + g);
        ctx.fillStyle = K.C.chalk;
        ctx.beginPath();
        ctx.roundRect(cx, rowY, cw, H - z * 1.8, cw * 0.08);
        ctx.fill();
        for (var j = 0; j < load[d]; j++, k++) {
          var q = K.clamp(done - k);
          if (q <= 0) continue;
          var ey = rowY + rh * 0.12 + j * rh * 0.95;
          ctx.save();
          ctx.globalAlpha *= q;
          ctx.fillStyle = d === 3 && j === 0 ? K.C.apricot : K.C.fern;
          ctx.beginPath();
          ctx.roundRect(cx + cw * 0.1, ey, cw * 0.8, rh * 0.72, rh * 0.12);
          ctx.fill();
          ctx.restore();
          cur = [cx + cw * 0.6, ey + rh * 0.5];
        }
      }
    } else {
      ctx.fillStyle = "#E4EFE8";
      ctx.beginPath();
      ctx.roundRect(bx, rowY, bw, H - z * 1.8, rh * 0.15);
      ctx.fill();
      K.lib.routeLine({
        x: bx + bw * 0.05,
        y: rowY + H * 0.05,
        w: bw * 0.9,
        h: (H - z * 1.8) * 0.88,
        stops: 6,
        seed: 4,
        progress: p,
        line: K.C.pine,
        dot: K.C.leaf,
      });
      cur = [bx + bw * (0.1 + 0.75 * p), rowY + H * 0.62];
    }
    if (step === 0) cur = [X + lw * 0.7, rowY + (0.45 + p * 5) * rh];
    ctx.restore();
    ctx.__quiet = quiet;
    var c = Math.max(9, B.h * 0.06);
    ctx.save();
    ctx.translate(cur[0], cur[1]);
    ctx.scale(c / 20, c / 20);
    ctx.fillStyle = K.C.forest;
    ctx.strokeStyle = K.C.white;
    ctx.lineWidth = 2;
    ctx.lineJoin = "round";
    var arrow = K.P("M0 0L0 19L5 14.6L8.6 22.4L12.2 20.8L8.7 13.2L15 13Z");
    ctx.fill(arrow);
    ctx.stroke(arrow);
    ctx.restore();
  };

  const sceneChart = function (ctx, K, o) {
    var x = o.x == null ? K.W * 0.1 : o.x,
      y = o.y == null ? K.H * 0.15 : o.y,
      w = o.w || K.W * 0.8,
      h = o.h || K.H * 0.7,
      v = o.values || [14, 12, 11, 8, 7, 6, 5, 5],
      n = v.length,
      max = Math.max.apply(null, v),
      gap = (w / n) * 0.28,
      bw = w / n - gap;
    v.forEach(function (q, i) {
      var p = K.ease.out(K.at((o.at || 0) + i * 0.12, 0.6)),
        bh = (h * 0.94 * q * p) / max;
      ctx.fillStyle = i === n - 1 ? o.hi || K.C.apricot : o.fill || K.C.fern;
      ctx.beginPath();
      ctx.roundRect(x + i * (bw + gap) + gap / 2, y + h * 0.96 - bh, bw, bh, [bw * 0.12, bw * 0.12, 0, 0]);
      ctx.fill();
    });
    ctx.fillStyle = o.ink || K.C.fern;
    ctx.fillRect(x, y + h * 0.965, w, Math.max(1.5, K.M * 0.004));
  };

  const sceneRoute = function (ctx, K, o) {
    var x = o.x == null ? K.W * 0.08 : o.x,
      y = o.y == null ? K.H * 0.12 : o.y,
      w = o.w || K.W * 0.84,
      h = o.h || K.H * 0.76,
      m = Math.min(w, h),
      rnd = K.rnd(o.seed || 21),
      r = o.radius == null ? m * 0.06 : o.radius;
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.clip();
    ctx.fillStyle = o.land || "#DCE9E1";
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = o.road || K.C.white;
    ctx.lineWidth = m * 0.05;
    var cols = Math.max(2, Math.round(w / (m * 0.42))),
      rows = Math.max(2, Math.round(h / (m * 0.42)));
    for (var i = 1; i < cols; i++) {
      ctx.beginPath();
      ctx.moveTo(x + (w * i) / cols, y);
      ctx.lineTo(x + (w * i) / cols + m * 0.05 * (rnd() - 0.5), y + h);
      ctx.stroke();
    }
    for (var j = 1; j < rows; j++) {
      ctx.beginPath();
      ctx.moveTo(x, y + (h * j) / rows);
      ctx.lineTo(x + w, y + (h * j) / rows + m * 0.05 * (rnd() - 0.5));
      ctx.stroke();
    }
    ctx.fillStyle = o.park || "#BFDCC9";
    ctx.beginPath();
    ctx.roundRect(x + (w / cols) * 0.18, y + (h / rows) * 0.18, (w / cols) * 0.64, (h / rows) * 0.64, m * 0.04);
    ctx.fill();
    ctx.restore();
    K.lib.routeLine({
      x: x + w * 0.06,
      y: y + h * 0.1,
      w: w * 0.88,
      h: h * 0.8,
      stops: o.stops || 6,
      seed: o.seed || 5,
      at: o.at,
      secs: o.secs,
      progress: o.progress,
      line: o.line || K.C.pine,
      dot: o.dot || K.C.leaf,
      track: "rgba(30,75,60,.25)",
      hi: o.hi,
    });
  };

  const phoneFrame = function (ctx, K, o) {
    var h = o.h || K.H * 0.8,
      w = o.w || Math.min(h * 0.5, K.W * 0.8),
      x = o.x == null ? (K.W - w) / 2 : o.x,
      y = o.y == null ? (K.H - h) / 2 : o.y,
      b = w * 0.045,
      p = K.ease.back(K.at((o.at || 0) + 0.4, 0.6));
    ctx.save();
    ctx.fillStyle = o.shell || K.C.forest;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, w * 0.14);
    ctx.fill();
    ctx.fillStyle = o.screen || K.C.chalk;
    ctx.beginPath();
    ctx.roundRect(x + b, y + b, w - b * 2, h - b * 2, w * 0.1);
    ctx.fill();
    ctx.fillStyle = o.shell || K.C.forest;
    ctx.beginPath();
    ctx.roundRect(x + w * 0.36, y + b * 1.8, w * 0.28, b * 0.9, b);
    ctx.fill();
    var bubble = function (by, bh, bw, fill, q) {
      if (q <= 0) return;
      ctx.save();
      ctx.globalAlpha *= K.clamp(q);
      ctx.translate(0, (1 - q) * bh * 0.4);
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.roundRect(x + b * 2.4, by, bw, bh, w * 0.06);
      ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,.75)";
      for (var i = 0; i < 2; i++) {
        ctx.beginPath();
        ctx.roundRect(x + b * 4, by + bh * (0.28 + i * 0.3), bw * (0.7 - i * 0.25), bh * 0.13, bh * 0.06);
        ctx.fill();
      }
      ctx.restore();
    };
    bubble(y + h * 0.18, h * 0.16, w * 0.68, o.fill || K.C.fern, p);
    bubble(y + h * 0.38, h * 0.16, w * 0.76, o.hi || K.C.apricot, K.ease.back(K.at((o.at || 0) + 1, 0.6)));
    ctx.restore();
  };

  const photoFrame = function (ctx, K, o) {
    var x = o.x == null ? K.W * 0.1 : o.x,
      y = o.y == null ? K.H * 0.1 : o.y,
      w = o.w || K.W * 0.8,
      h = o.h || K.H * 0.8,
      r = o.radius == null ? Math.min(w, h) * 0.05 : o.radius,
      img = K.photo(o.photo);
    if (img) return K.cover(img, x, y, w, h, r, o.fx, o.fy);
    K.lib.sceneRoute({ x: x, y: y, w: w, h: h, radius: r, at: o.at });
  };

  const waveform = function (ctx, K, o) {
    var x = o.x == null ? K.W * 0.1 : o.x,
      y = o.y == null ? K.H * 0.35 : o.y,
      w = o.w || K.W * 0.8,
      h = o.h || K.H * 0.3,
      n = o.bars || Math.max(12, Math.round(w / Math.max(6, K.M * 0.02))),
      rnd = K.rnd(o.seed || 3),
      p = o.progress == null ? K.at(o.at || 0, 3) : o.progress,
      bw = w / n;
    for (var i = 0; i < n; i++) {
      var env = Math.sin(((i + 0.5) / n) * Math.PI) * 0.6 + 0.4,
        a = h * (0.15 + 0.85 * rnd() * env);
      ctx.fillStyle = i / n < p ? o.hi || K.C.apricot : o.fill || "rgba(111,185,143,.6)";
      ctx.beginPath();
      ctx.roundRect(x + i * bw + bw * 0.2, y + (h - a) / 2, bw * 0.6, a, bw * 0.3);
      ctx.fill();
    }
  };

  const transcriptStrip = function (ctx, K, o) {
    var x = o.x == null ? K.W * 0.12 : o.x,
      y = o.y == null ? K.H * 0.15 : o.y,
      w = o.w || K.W * 0.76,
      h = o.h || K.H * 0.7,
      n = o.lines || 7,
      pick = o.pick || [2, 4],
      rnd = K.rnd(o.seed || 9),
      rh = h / n;
    for (var i = 0; i < n; i++) {
      var on = i >= pick[0] && i < pick[1],
        p = K.ease.out(K.at((o.at || 0) + i * 0.08, 0.4)),
        q = K.ease.inOut(K.at((o.at || 0) + 0.9, 0.7)),
        lw = w * (0.55 + rnd() * 0.45);
      ctx.save();
      ctx.globalAlpha *= p;
      if (on) {
        ctx.fillStyle = o.hi || K.C.apricot;
        ctx.beginPath();
        ctx.roundRect(x - rh * 0.25, y + i * rh, (w + rh * 0.5) * q, rh, rh * 0.18);
        ctx.fill();
      }
      ctx.fillStyle = on && q > 0.5 ? o.ink || K.C.pine : o.fill || K.C.fern;
      ctx.beginPath();
      ctx.roundRect(x, y + i * rh + rh * 0.32, lw, rh * 0.36, rh * 0.18);
      ctx.fill();
      ctx.restore();
    }
  };

  const shopFront = function (ctx, K, o) {
    var w = o.w || K.W * 0.7,
      h = o.h || K.H * 0.7,
      x = o.x == null ? (K.W - w) / 2 : o.x,
      y = o.y == null ? (K.H - h) / 2 : o.y,
      s = Math.min(w / 100, h / 80),
      p = K.ease.out(K.at(o.at || 0, 0.6));
    ctx.save();
    ctx.translate(x + w / 2 - 50 * s, y + h - 80 * s * (0.9 + 0.1 * p));
    ctx.scale(s, s * (0.9 + 0.1 * p));
    var box = function (c, a, b, d, e, r) {
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.roundRect(a, b, d, e, r || 0);
      ctx.fill();
    };
    box(o.wall || K.C.leaf, 6, 8, 88, 72, 3);
    for (var i = 0; i < 8; i++) {
      ctx.fillStyle = i % 2 ? K.C.chalk : o.awning || K.C.apricot;
      ctx.beginPath();
      ctx.moveTo(2 + i * 12, 20);
      ctx.lineTo(14 + i * 12, 20);
      ctx.lineTo(14 + i * 12, 30);
      ctx.arc(8 + i * 12, 30, 6, 0, Math.PI);
      ctx.closePath();
      ctx.fill();
    }
    box(K.C.chalk, 14, 42, 40, 26, 2);
    box(K.C.forest, 64, 42, 20, 38, 2);
    box(K.C.chalk, 68, 46, 12, 14, 1);
    box(K.C.fern, 19, 56, 10, 12, 1);
    box(K.C.apricot, 32, 52, 13, 16, 1);
    ctx.restore();
  };

  const routeTexture = function (ctx, K, o) {
    var n = o.lines || 5,
      gap = o.gap || K.M * 0.07,
      R = gap * 1.2;
    ctx.save();
    ctx.globalAlpha *= o.alpha || 0.18;
    ctx.strokeStyle = o.color || K.C.fern;
    ctx.lineWidth = Math.max(1, K.M * 0.004);
    for (var i = 0; i < n; i++) {
      var X = K.W * 0.62 + i * gap,
        Y = K.H * 0.34 - i * gap;
      ctx.beginPath();
      ctx.moveTo(X, -5);
      ctx.lineTo(X, Y - R);
      ctx.arcTo(X, Y, X + R, Y, R);
      ctx.lineTo(K.W + 5, Y);
      ctx.stroke();
    }
    ctx.restore();
  };

  // The charts module is one function, so its source can be wrapped into a self-contained part.
  const fromCharts = (call) => `function (ctx, K, o) {
  ${chartKit.toString()}
  var kit = chartKit(ctx, K, o.at || 0, ${JSON.stringify(CHART_NEEDS)}, ${JSON.stringify(DIAGRAM_NEEDS)}),
    A = { x: o.x == null ? K.W * 0.08 : o.x, y: o.y == null ? K.H * 0.08 : o.y, w: o.w || K.W * 0.84, h: o.h || K.H * 0.84 },
    T = { bg: o.bg || K.C.white, head: o.ink || (o.dark ? K.C.white : K.C.pine), sub: o.sub || (o.dark ? K.C.mist : K.C.grey), logo: o.dark ? "white" : "color" };
  ${call}
}`;

  return [
    seed(
      "dataChart",
      "chart",
      "A chart drawn to scale from numbers in the copy: donut, delta (before and after), columns, line, funnel or waffle.",
      "kind, items:[{label,value,display}], change, source, x, y, w, h, dark, at",
      '{kind:"delta",dark:ink===K.C.white,items:[{label:"Before",value:14},{label:"After",value:5}]}',
      fromCharts(
        `kit.drawChart(ctx, { chart: { kind: o.kind || "delta", items: o.items || [{ label: "Before", value: 14 }, { label: "After", value: 5 }], change: o.change || "", source: o.source || "" }, layout: "chart" }, A, T, Math.min(A.w, A.h) * 1.32);`,
      ),
    ),
    seed(
      "diagram",
      "diagram",
      "How parts connect: cycle, venn, hub, timeline or matrix, with short labels.",
      "kind, nodes:[{label,sub}], center, highlight, axes, x, y, w, h, dark, at",
      '{kind:"timeline",dark:ink===K.C.white,nodes:[{label:"List"},{label:"Group"},{label:"Route"},{label:"Tell"}]}',
      fromCharts(
        `kit.drawDiagram(ctx, { diagram: { kind: o.kind || "timeline", nodes: o.nodes || [{ label: "List" }, { label: "Group" }, { label: "Route" }], center: o.center || "", highlight: o.highlight, axes: o.axes } }, A, T, Math.min(A.w, A.h) * 1.32);`,
      ),
    ),
    seed(
      "weekBoard",
      "ui",
      "Five day columns that fill with stops, one of them picked out.",
      "load:[stops per day], day (picked), names, labels, ink, card, fill, hi, x, y, w, h, at",
      "{ink:ink}",
      weekBoard,
    ),
    seed(
      "windowFrame",
      "ui",
      "A plain app window. Returns the box inside it to draw in.",
      "x, y, w, h, page, bar",
      "{}",
      windowFrame,
    ),
    seed(
      "phoneFrame",
      "ui",
      "A phone with two short messages arriving.",
      "x, y, w, h, shell, screen, fill, hi, at",
      '{shell:ink===K.C.white?"#0B241D":K.C.pine}',
      phoneFrame,
    ),
    seed(
      "sceneBrowser",
      "scene",
      "A planning screen in a window: orders are read, dropped onto the week, then become a route. The cursor does each step.",
      "step 0-2, progress 0-1, x, y, w, h",
      "{x:K.W*.14,y:K.H*.1,w:K.W*.72,h:K.H*.8}",
      sceneBrowser,
    ),
    seed(
      "sceneRoute",
      "scene",
      "A small map with a route driven stop by stop.",
      "stops, seed, progress, x, y, w, h, land, road, park, line, dot, hi, at, secs",
      "{}",
      sceneRoute,
    ),
    seed(
      "sceneChart",
      "scene",
      "Bars that fall week by week, the last one picked out.",
      "values, x, y, w, h, fill, hi, ink, at",
      "{}",
      sceneChart,
    ),
    seed(
      "routeLine",
      "motif",
      "The brand's route: a line that visits each stop and ends on the apricot one.",
      "stops, seed, progress, line, dot, track, hi, x, y, w, h, at, secs",
      "{}",
      routeLine,
    ),
    seed(
      "compareBars",
      "illustration",
      "Two amounts counted out as parcels, drawn one for one.",
      "a, b, base, hi, tape, x, y, w, h, at",
      "{}",
      compareBars,
    ),
    seed(
      "windowDial",
      "illustration",
      "A clock face with a delivery window filled in.",
      "from (hour), hours, face, rim, hi, ink, x, y, w, h, at",
      "{}",
      windowDial,
    ),
    seed("shopFront", "vector", "A small shop front with a striped awning.", "wall, awning, x, y, w, h, at", "{}", shopFront),
    seed(
      "waveform",
      "motif",
      "A strip of speech with the played part picked out.",
      "bars, progress, fill, hi, x, y, w, h, at",
      "{}",
      waveform,
    ),
    seed(
      "transcriptStrip",
      "illustration",
      "Lines of a transcript with the useful part highlighted.",
      "lines, pick:[from,to], fill, hi, x, y, w, h, at",
      "{}",
      transcriptStrip,
    ),
    seed(
      "photoFrame",
      "layout",
      "The chosen picture cropped into a rounded frame, or a map when there is none.",
      "photo, x, y, w, h, radius, fx, fy",
      "{}",
      photoFrame,
    ),
    seed(
      "headline",
      "type",
      "A headline fitted to its box. Returns its size and height.",
      "text, x, y, w, lines, size, min, color, at",
      '{text:"Plan the week first",color:ink}',
      headline,
    ),
    seed(
      "body",
      "type",
      "Supporting text fitted to its box. Returns its size and height.",
      "text, x, y, w, lines, size, min, weight, color, at",
      '{text:"Every stop has a day and a window.",y:K.H*.35,size:K.M*.09,color:ink}',
      body,
    ),
    seed(
      "checklist",
      "type",
      "Short points with ticks that land one by one.",
      "items, x, y, w, size, gap, color, tick, at",
      "{y:K.H*.2,size:K.M*.1,color:ink}",
      checklist,
    ),
    seed(
      "cta",
      "type",
      "The brand button with a small entrance. Returns its size.",
      "label, x, y, size, fill, ink, at",
      "{y:K.H*.4,size:K.M*.1}",
      cta,
    ),
    seed("chip", "type", "A pill label.", "text, x, y, size, fill, ink, at", "{y:K.H*.4,size:K.M*.09}", chip),
    seed(
      "routeTexture",
      "texture",
      "Fine route lines in the top right corner, for quiet grounds.",
      "lines, gap, color, alpha",
      "{alpha:.7}",
      routeTexture,
    ),
  ];
})();
