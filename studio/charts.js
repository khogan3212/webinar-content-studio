/* Six charts and five diagrams that animate in and draw to scale. Everything lives in one function because the studio
   hands its source to a sandboxed design as the library parts K.lib.dataChart and K.lib.diagram (see components.js),
   and the same source travels inside exported HTML5 ads. */

// How many items each chart and how many labels each diagram can hold: [fewest, most].
const CHART_NEEDS = { donut: [1, 1], delta: [2, 2], columns: [2, 6], line: [3, 8], funnel: [3, 5], waffle: [1, 1] };
const DIAGRAM_NEEDS = { cycle: [3, 5], venn: [2, 3], hub: [3, 6], timeline: [3, 6], matrix: [4, 4] };

function chartKit(ctx, K, start, CHART_NEEDS, DIAGRAM_NEEDS) {
  const HF = (z) => K.head(z),
    BF = (z, bold) => K.body(z, bold ? 700 : 400),
    done = K.t >= K.dur - 0.001,
    fitText = (x, text, font, w, lines, big, small) => K.fit(text, font, w, lines, big, small);
  const animAt = (s, d) => (done ? 1 : K.ease.out((K.t - (start || 0) - s) / d));
  const stage = (x, s, d, rise, fn) => {
    const p = animAt(s, d);
    x.save();
    x.globalAlpha *= p;
    if (rise) x.translate(0, (1 - p) * rise * K.M);
    fn();
    x.restore();
  };

  function chartInk(T) {
    const dark = T.logo === "white";
    return dark
      ? {
          hi: K.C.apricot,
          base: K.C.fern,
          track: "rgba(255,255,255,0.14)",
          grid: "rgba(255,255,255,0.12)",
          ink: T.head,
          sub: T.sub,
          onHi: K.C.pine,
        }
      : T.bg === K.C.chalk
        ? {
            hi: K.C.pine,
            base: K.C.plum,
            track: "rgba(30,75,60,0.12)",
            grid: "rgba(30,75,60,0.12)",
            ink: T.head,
            sub: T.sub,
            onHi: K.C.white,
          }
        : {
            hi: K.C.pine,
            base: K.C.fern,
            track: "rgba(30,75,60,0.1)",
            grid: "rgba(30,75,60,0.1)",
            ink: T.head,
            sub: T.sub,
            onHi: K.C.white,
          };
  }
  const chartItems = (sp, n) =>
    ((sp.chart && sp.chart.items) || [])
      .filter((i) => i && isFinite(Number(i.value)))
      .slice(0, n)
      .map((i) => ({ label: String(i.label || ""), value: Number(i.value), display: String(i.display || i.value) }));
  const chartZ = (M) => Math.max(12, Math.round(M * 0.032)),
    chartMin = (M) => Math.max(11, Math.round(M * 0.022));
  function chartText(x, s, X, Y, font, color, align) {
    x.font = font;
    x.fillStyle = color;
    x.textAlign = align || "left";
    x.textBaseline = "top";
    x.fillText(s, X, Y);
    x.textAlign = "left";
  }

  function chartLabel(x, s, X, Y, w, z, color, lines, align, bold) {
    if (!s) return 0;
    const f = fitText(x, s, (q) => BF(q, bold), w, lines || 2, z, Math.max(11, Math.round(z * 0.8)));
    f.lines.forEach((l, k) => chartText(x, l, X, Y + k * f.z * 1.3, BF(f.z, bold), color, align));
    return f.lines.length * f.z * 1.3;
  }
  function chartSource(x, sp, A, M, C) {
    const s = sp.chart?.source || sp.source;
    if (!s) return 0;
    const z = Math.max(11, Math.round(M * 0.022));
    x.save();
    x.globalAlpha = 0.8;
    chartLabel(x, s, A.x, A.y + A.h - z * 1.3, A.w, z, C.sub, 1);
    x.restore();
    return z * 1.8;
  }

  function drawDonut(x, sp, A0, T, M) {
    const C = chartInk(T),
      it = chartItems(sp, 1)[0];
    if (!it) return;
    const A = { ...A0, h: A0.h - chartSource(x, sp, A0, M, C) },
      wide = A.w > A.h * 1.5,
      z = chartZ(M);
    const r = (Math.min(wide ? A.h : A.h - z * 5.4, wide ? A.w * 0.42 : A.w * 0.8) / 2) * 0.94,
      cx = wide ? A.x + r + M * 0.01 : A.x + A.w / 2,
      cy = A.y + r + (wide ? (A.h - 2 * r) / 2 : 0);
    const th = r * 0.24,
      v = Math.max(0, Math.min(100, it.value)),
      p = animAt(0.3, 0.9);
    stage(x, 0.2, 0.4, 0, () => {
      x.strokeStyle = C.track;
      x.lineWidth = th;
      x.beginPath();
      x.arc(cx, cy, r - th / 2, 0, Math.PI * 2);
      x.stroke();
    });
    x.save();
    x.strokeStyle = C.hi;
    x.lineWidth = th;
    x.lineCap = "round";
    const a0 = -Math.PI / 2;
    if (v > 0 && p > 0) {
      x.beginPath();
      x.arc(cx, cy, r - th / 2, a0, a0 + Math.PI * 2 * (v / 100) * p);
      x.stroke();
    }
    x.restore();
    stage(x, 0.55, 0.5, 0.03, () => {
      const f = fitText(x, it.display, HF, (r - th) * 1.5, 1, r * 0.62, z);
      chartText(x, f.lines[0], cx, cy - f.z * 0.58, HF(f.z), C.ink, "center");
    });
    stage(x, 0.75, 0.5, 0.03, () => {
      if (wide) {
        const lx = cx + r + M * 0.06,
          lw = A.x + A.w - lx,
          lz = Math.round(z * 1.2);
        const f = fitText(x, it.label, (q) => BF(q, true), lw, 4, lz, chartMin(M));
        chartLabel(x, it.label, lx, cy - f.lines.length * f.z * 0.65, lw, lz, C.ink, 4, "left", true);
      } else chartLabel(x, it.label, cx, cy + r + z * 0.8, Math.min(A.w, r * 3), Math.round(z * 1.35), C.ink, 3, "center", true);
    });
  }

  function drawDelta(x, sp, A0, T, M) {
    const C = chartInk(T),
      its = chartItems(sp, 2);
    if (its.length < 2) return;
    const A = { ...A0, h: A0.h - chartSource(x, sp, A0, M, C) },
      z = chartZ(M),
      max = Math.max(its[0].value, its[1].value, 1e-9);
    const nz = Math.round(Math.min(M * 0.07, A.h * 0.13)),
      labH = z * 1.3 * 2 + z * 0.6,
      topH = nz * 1.35,
      colH = Math.max(20, A.h - topH - labH);
    const slot = Math.min(A.w / 2, M * 0.36),
      cw = slot * 0.56,
      x0 = A.x + ((A.w - slot * 2) / 2) * (A.w > A.h * 1.5 ? 0.35 : 1),
      base = A.y + topH + colH;
    const p = animAt(0.3, 0.8);
    its.forEach((it, k) => {
      const on = k === 1,
        h = Math.max(cw * 0.25, (colH * it.value) / max),
        cx = x0 + slot * k + slot / 2,
        hp = h * (on ? p : Math.min(1, p * 1.4));
      stage(x, 0.2 + k * 0.1, 0.4, 0, () => {
        x.fillStyle = on ? C.hi : C.base;
        x.beginPath();
        x.roundRect(cx - cw / 2, base - hp, cw, hp, [cw * 0.14, cw * 0.14, 0, 0]);
        x.fill();
      });
      stage(x, 0.6 + k * 0.15, 0.45, 0.03, () => {
        const f = fitText(x, it.display, HF, slot * 0.98, 1, nz, z);
        chartText(x, f.lines[0], cx, base - h - f.z * 1.25, HF(f.z), on ? C.ink : C.sub, "center");
      });
      stage(x, 0.35 + k * 0.1, 0.45, 0.02, () =>
        chartLabel(x, it.label, cx, base + z * 0.6, slot * 0.96, z, C.sub, 2, "center", on),
      );
    });
    stage(x, 0.2, 0.4, 0, () => {
      x.strokeStyle = C.grid;
      x.lineWidth = Math.max(1, M * 0.003);
      x.beginPath();
      x.moveTo(x0, base);
      x.lineTo(x0 + slot * 2, base);
      x.stroke();
    });

    const ch = String(sp.chart?.change || "");
    if (!ch) return;
    stage(x, 1.0, 0.5, 0.03, () => {
      const h0 = Math.max(cw * 0.25, (colH * its[0].value) / max),
        y0 = base - h0 - nz * 1.6,
        ax = x0 + slot * 0.5 + cw * 0.55,
        bx = x0 + slot * 1.5 - cw * 0.55,
        f = fitText(x, ch, HF, slot * 0.9, 1, Math.round(z * 1.5), chartMin(M));
      const ay = Math.max(A.y + f.z * 1.6, Math.min(y0, base - Math.max(cw * 0.25, (colH * its[1].value) / max) * 0.5));
      x.strokeStyle = C.ink;
      x.lineWidth = Math.max(1.5, M * 0.004);
      x.beginPath();
      x.moveTo(ax, ay);
      x.quadraticCurveTo((ax + bx) / 2, ay - M * 0.05, bx, ay);
      x.stroke();
      const hs = M * 0.016;
      x.beginPath();
      x.moveTo(bx - hs, ay - hs * 0.9);
      x.lineTo(bx, ay);
      x.lineTo(bx - hs * 1.1, ay + hs * 0.5);
      x.stroke();
      chartText(x, f.lines[0], (ax + bx) / 2, ay - M * 0.05 - f.z * 1.15, HF(f.z), C.ink, "center");
    });
  }

  function drawColumns(x, sp, A0, T, M) {
    const C = chartInk(T),
      its = chartItems(sp, 6);
    if (its.length < 2) return;
    const A = { ...A0, h: A0.h - chartSource(x, sp, A0, M, C) },
      n = its.length,
      z = chartZ(M),
      max = Math.max(...its.map((i) => i.value), 1e-9);
    const hl = sp.chart?.highlight
      ? Math.max(0, Math.min(n - 1, sp.chart.highlight - 1))
      : its.reduce((b, i, k) => (i.value > its[b].value ? k : b), 0);
    const slot = Math.min(A.w / n, M * 0.3),
      cw = slot * 0.62,
      x0 = A.x + (A.w - slot * n) / 2,
      vz = Math.round(Math.min(z * 1.5, slot * 0.3));
    const labLines = n > 4 ? 3 : 2,
      labH = z * 1.3 * labLines + z * 0.5,
      colH = Math.max(20, A.h - labH - vz * 1.6),
      base = A.y + vz * 1.6 + colH,
      p = animAt(0.3, 0.9);
    stage(x, 0.2, 0.4, 0, () => {
      x.strokeStyle = C.grid;
      x.lineWidth = Math.max(1, M * 0.003);
      x.beginPath();
      x.moveTo(x0, base);
      x.lineTo(x0 + slot * n, base);
      x.stroke();
    });
    its.forEach((it, k) => {
      const on = k === hl,
        h = Math.max(cw * 0.2, (colH * it.value) / max),
        cx = x0 + slot * k + slot / 2,
        hp = h * Math.max(0, Math.min(1, p * 1.25 - k * 0.06));
      x.fillStyle = on ? C.hi : C.base;
      x.beginPath();
      x.roundRect(cx - cw / 2, base - hp, cw, hp, [cw * 0.14, cw * 0.14, 0, 0]);
      x.fill();
      stage(x, 0.6 + k * 0.06, 0.4, 0.02, () => {
        const f = fitText(
          x,
          it.display,
          (q) => (on ? HF(q) : BF(q, true)),
          slot * 0.98,
          1,
          on ? Math.round(vz * 1.15) : vz,
          chartMin(M),
        );
        chartText(x, f.lines[0], cx, base - h - f.z * 1.3, on ? HF(f.z) : BF(f.z, true), on ? C.ink : C.sub, "center");
      });
      stage(x, 0.3 + k * 0.05, 0.4, 0.02, () =>
        chartLabel(x, it.label, cx, base + z * 0.5, slot * 0.94, z, on ? C.ink : C.sub, labLines, "center", on),
      );
    });
  }

  function drawLine(x, sp, A0, T, M) {
    const C = chartInk(T),
      its = chartItems(sp, 8);
    if (its.length < 3) return;
    const A = { ...A0, h: A0.h - chartSource(x, sp, A0, M, C) },
      n = its.length,
      z = chartZ(M),
      vals = its.map((i) => i.value);
    const lo = Math.min(...vals),
      hi = Math.max(...vals),
      span = hi - lo || 1,
      mn = lo - span * 0.15,
      mx = hi + span * 0.1;
    const labH = z * 1.3 * 2 + z * 0.4,
      vz = Math.round(z * 1.4),
      padX = Math.min(A.w * 0.08, M * 0.06),
      top = A.y + vz * 1.8,
      bot = A.y + A.h - labH,
      pw = A.w - padX * 2;
    const pts = its.map((it, k) => [A.x + padX + (pw * k) / (n - 1), bot - ((bot - top) * (it.value - mn)) / (mx - mn)]);
    stage(x, 0.15, 0.4, 0, () => {
      x.strokeStyle = C.grid;
      x.lineWidth = Math.max(1, M * 0.0025);
      [0, 0.5, 1].forEach((g) => {
        const y = top + (bot - top) * g;
        x.beginPath();
        x.moveTo(A.x, y);
        x.lineTo(A.x + A.w, y);
        x.stroke();
      });
    });
    const p = animAt(0.3, 1.0),
      upto = p * (n - 1),
      lw = Math.max(2.5, M * 0.008),
      dark = T.logo === "white",
      stroke = dark ? C.base : K.C.pine;
    const at = (u) => {
      const k = Math.min(n - 2, Math.floor(u)),
        f = u - k;
      return [pts[k][0] + (pts[k + 1][0] - pts[k][0]) * f, pts[k][1] + (pts[k + 1][1] - pts[k][1]) * f];
    };
    if (upto > 0) {
      const path = pts.filter((_, k) => k <= upto);
      const end = at(upto);
      x.save();
      const g = x.createLinearGradient(0, top, 0, bot);
      g.addColorStop(0, dark ? "rgba(111,185,143,0.32)" : "rgba(111,185,143,0.28)");
      g.addColorStop(1, "rgba(111,185,143,0)");
      x.fillStyle = g;
      x.beginPath();
      x.moveTo(pts[0][0], bot);
      path.forEach((q) => x.lineTo(q[0], q[1]));
      x.lineTo(end[0], end[1]);
      x.lineTo(end[0], bot);
      x.closePath();
      x.fill();
      x.strokeStyle = stroke;
      x.lineWidth = lw;
      x.lineJoin = "round";
      x.lineCap = "round";
      x.beginPath();
      x.moveTo(pts[0][0], pts[0][1]);
      path.forEach((q) => x.lineTo(q[0], q[1]));
      x.lineTo(end[0], end[1]);
      x.stroke();
      x.restore();
    }
    const every = n > 5 && pw / n < z * 5 ? 2 : 1;
    its.forEach((it, k) => {
      const last = k === n - 1,
        show = k <= upto + 0.01;
      if (show) {
        x.fillStyle = last ? K.C.apricot : stroke;
        x.beginPath();
        x.arc(pts[k][0], pts[k][1], last ? lw * 2.2 : lw * 1.15, 0, Math.PI * 2);
        x.fill();
        if (last && !dark) {
          x.strokeStyle = K.C.pine;
          x.lineWidth = Math.max(1.5, lw * 0.5);
          x.stroke();
        }
      }

      if (last || k === 0 || (n <= 5 && pw / n > z * 4))
        stage(x, 0.45 + k * 0.12, 0.4, 0.02, () => {
          const f = fitText(
            x,
            it.display,
            (q) => (last ? HF(q) : BF(q, true)),
            (pw / n) * 1.6,
            1,
            last ? Math.round(vz * 1.2) : z,
            chartMin(M),
          );
          x.font = last ? HF(f.z) : BF(f.z, true);
          const tw = x.measureText(f.lines[0]).width;
          chartText(
            x,
            f.lines[0],
            Math.min(A.x + A.w - tw / 2, Math.max(A.x + tw / 2, pts[k][0])),
            pts[k][1] - f.z * 1.6,
            last ? HF(f.z) : BF(f.z, true),
            last ? C.ink : C.sub,
            "center",
          );
        });
      if ((k % every === 0 || last) && it.label)
        stage(x, 0.25 + k * 0.05, 0.4, 0, () => {
          x.font = BF(z);
          const f = fitText(x, it.label, (q) => BF(q, last), (pw / n) * every * 0.98, 2, z, chartMin(M)),
            tw = Math.max(...f.lines.map((l) => ((x.font = BF(f.z, last)), x.measureText(l).width)));
          const cx = Math.min(A.x + A.w - tw / 2, Math.max(A.x + tw / 2, pts[k][0]));
          f.lines.forEach((l, j) =>
            chartText(x, l, cx, bot + z * 0.5 + j * f.z * 1.3, BF(f.z, last), last ? C.ink : C.sub, "center"),
          );
        });
    });
  }

  function drawFunnel(x, sp, A0, T, M) {
    const C = chartInk(T),
      its = chartItems(sp, 5);
    if (its.length < 2) return;
    const A = { ...A0, h: A0.h - chartSource(x, sp, A0, M, C) },
      n = its.length,
      z = chartZ(M),
      gap = Math.max(3, M * 0.008);
    const fw = A.w * (A.w > A.h * 1.4 ? 0.42 : 0.5),
      bh = Math.min((A.h - gap * (n - 1)) / n, M * 0.16),
      y0 = A.y + (A.h - (bh * n + gap * (n - 1))) * 0.4;
    const max = Math.max(...its.map((i) => i.value), 1e-9),
      w = (v) => fw * (0.3 + 0.7 * Math.sqrt(Math.max(0, v) / max)),
      cx = A.x + fw / 2,
      tx = A.x + fw + M * 0.045,
      tw = A.x + A.w - tx;
    its.forEach((it, k) => {
      const on = k === n - 1,
        y = y0 + k * (bh + gap),
        wt = w(it.value),
        wb = k < n - 1 ? Math.max(w(its[k + 1].value), fw * 0.3) : wt * 0.82;
      stage(x, 0.25 + k * 0.14, 0.45, 0.03, () => {
        x.fillStyle = on ? C.hi : C.base;
        x.globalAlpha *= on ? 1 : 0.55 + (0.45 * (k + 1)) / n;
        x.beginPath();
        x.moveTo(cx - wt / 2, y);
        x.lineTo(cx + wt / 2, y);
        x.lineTo(cx + wb / 2, y + bh);
        x.lineTo(cx - wb / 2, y + bh);
        x.closePath();
        x.fill();
        x.globalAlpha = 1;
        const vz = Math.round(Math.min(bh * 0.5, z * (on ? 1.9 : 1.45))),
          f = fitText(x, it.display, (q) => (on ? HF(q) : BF(q, true)), tw * 0.5, 1, vz, chartMin(M));
        x.font = on ? HF(f.z) : BF(f.z, true);
        const vw = x.measureText(f.lines[0]).width;
        chartText(x, f.lines[0], tx, y + (bh - f.z) / 2, on ? HF(f.z) : BF(f.z, true), on ? C.ink : C.sub);
        const lw = tw - vw - M * 0.025,
          lz = Math.round(Math.min(z, bh * 0.36));
        if (lw > z * 3) {
          const lf = fitText(x, it.label, (q) => BF(q, on), lw, 2, lz, chartMin(M));
          lf.lines.forEach((l, j) =>
            chartText(
              x,
              l,
              tx + vw + M * 0.025,
              y + (bh - lf.lines.length * lf.z * 1.25) / 2 + j * lf.z * 1.25 + lf.z * 0.05,
              BF(lf.z, on),
              on ? C.ink : C.sub,
            ),
          );
        }
      });
    });
  }

  function drawWaffle(x, sp, A0, T, M) {
    const C = chartInk(T),
      it = chartItems(sp, 1)[0];
    if (!it) return;
    const A = { ...A0, h: A0.h - chartSource(x, sp, A0, M, C) },
      z = chartZ(M),
      tens = sp.chart?.unit === "of10" || (it.value <= 10 && !/%/.test(it.display)),
      cols = 10,
      rows = tens ? 1 : 10;
    const wide = A.w > A.h * 1.3,
      gw = tens ? A.w : Math.min(wide ? A.w * 0.5 : A.w, wide ? A.h : A.h - z * 7.6),
      cell = gw / cols,
      gap = cell * 0.14,
      gx = wide ? A.x : A.x + (A.w - gw) / 2,
      gy = A.y + (tens ? z * 5.5 : 0);
    const fill = Math.round(Math.max(0, Math.min(tens ? 10 : 100, it.value))),
      p = animAt(0.3, 1.0);
    for (let r = 0; r < rows; r++)
      for (let c = 0; c < cols; c++) {
        const k = r * cols + c,
          on = k < fill * Math.min(1, p * 1.15);
        stage(x, 0.15 + (k / (rows * cols)) * 0.3, 0.25, 0, () => {
          x.fillStyle = k < fill && on ? C.hi : C.track;
          x.beginPath();
          x.roundRect(
            gx + c * cell + gap / 2,
            gy + r * cell + gap / 2,
            cell - gap,
            cell - gap,
            (cell - gap) * (tens ? 0.5 : 0.2),
          );
          x.fill();
        });
      }
    stage(x, 0.6, 0.5, 0.03, () => {
      if (wide && !tens) {
        const lx = gx + gw + M * 0.06,
          lw = A.x + A.w - lx,
          f = fitText(x, it.display, HF, lw, 1, Math.min(M * 0.13, gw * 0.34), z),
          lz = Math.round(z * 1.15);
        const maxL = Math.max(1, Math.min(4, Math.floor((gw - f.z * 1.25) / (lz * 1.3)))),
          lf = fitText(x, it.label, (q) => BF(q, true), lw, maxL, lz, chartMin(M));
        const bh = f.z * 1.25 + lf.lines.length * lf.z * 1.3,
          ty = gy + Math.max(0, (gw - bh) / 2);
        chartText(x, f.lines[0], lx, ty, HF(f.z), C.ink);
        lf.lines.forEach((l, k) => chartText(x, l, lx, ty + f.z * 1.25 + k * lf.z * 1.3, BF(lf.z, true), C.ink));
      } else if (tens) {
        const f = fitText(x, it.display, HF, A.w * 0.35, 1, Math.min(M * 0.1, z * 3.6), z);
        chartText(x, f.lines[0], A.x, A.y, HF(f.z), C.ink);
        x.font = HF(f.z);
        const nx = A.x + x.measureText(f.lines[0]).width + M * 0.03;
        chartLabel(x, it.label, nx, A.y + f.z * 0.1, A.x + A.w - nx, Math.round(z * 1.1), C.ink, 3, "left", true);
      } else {
        const f = fitText(x, it.display, HF, gw, 1, z * 2.4, z),
          ty = gy + gw + z * 0.5;
        chartText(x, f.lines[0], gx, ty, HF(f.z), C.ink);
        chartLabel(x, it.label, gx, ty + f.z * 1.15, gw, Math.round(z * 1.1), C.ink, 2, "left", true);
      }
    });
  }

  const CHART_DRAW = {
    donut: drawDonut,
    delta: drawDelta,
    columns: drawColumns,
    line: drawLine,
    funnel: drawFunnel,
    waffle: drawWaffle,
  };
  function drawChart(x, sp, A, T, M) {
    const f = CHART_DRAW[sp.chart?.kind || sp.layout];
    if (f) f(x, sp, A, T, M);
  }

  function chartOk(sp) {
    const k = sp.chart?.kind || sp.layout,
      n = chartItems(sp, 9).length,
      r = CHART_NEEDS[k];
    return !!r && n >= r[0];
  }

  const diagramNodes = (sp, n) =>
    ((sp.diagram && sp.diagram.nodes) || [])
      .filter((d) => d && String(d.label || "").trim())
      .slice(0, n || 9)
      .map((d) => ({ label: String(d.label).trim(), sub: String(d.sub || "").trim() }));

  const diagramFits = (sp, W, H) => {
    const k = sp.diagram?.kind || sp.layout;
    if (!["venn", "hub"].includes(k)) return true;
    return Math.min(W, H) >= 300 && !(k === "venn" && diagramNodes(sp, 3).length === 3 && H < W * 0.75);
  };
  function diagramOk(sp) {
    const k = sp.diagram?.kind || sp.layout,
      r = DIAGRAM_NEEDS[k];
    if (!r || diagramNodes(sp).length < r[0]) return false;
    return k !== "hub" || !!String(sp.diagram.center || "").trim();
  }
  const diagramHi = (sp, n, dflt) => {
    const h = Number(sp.diagram?.highlight);
    return h >= 1 && h <= n ? h - 1 : dflt;
  };
  function diagramArrow(x, X, Y, ang, s, color) {
    x.save();
    x.fillStyle = color;
    x.translate(X, Y);
    x.rotate(ang);
    x.beginPath();
    x.moveTo(s * 0.35, 0);
    x.lineTo(-s * 0.65, -s * 0.55);
    x.lineTo(-s * 0.65, s * 0.55);
    x.closePath();
    x.fill();
    x.restore();
  }

  function diagramDot(x, cx, cy, r, on, C, T, M, label) {
    x.save();
    x.beginPath();
    x.arc(cx, cy, r, 0, Math.PI * 2);
    if (on) {
      x.fillStyle = C.hi;
      x.fill();
    } else {
      x.fillStyle = T.bg;
      x.fill();
      x.strokeStyle = C.base;
      x.lineWidth = Math.max(2, M * 0.005);
      x.stroke();
    }
    if (label) {
      const f = fitText(x, label, (q) => BF(q, true), r * 1.5, 1, Math.round(r * 0.95), Math.max(10, Math.round(r * 0.6)));
      x.font = BF(f.z, true);
      x.fillStyle = on ? C.onHi : C.ink;
      x.textAlign = "center";
      x.textBaseline = "middle";
      x.fillText(f.lines[0], cx, cy + f.z * 0.04);
    }
    x.restore();
  }

  function diagramText(x, n, X, Y, w, z, C, align, lines, color, dry) {
    const lf = fitText(x, n.label, (q) => BF(q, true), w, lines || 2, z, Math.min(z, Math.max(11, Math.round(z * 0.8))));
    const sz = Math.max(11, Math.round(lf.z * 0.85)),
      sf0 = n.sub ? fitText(x, n.sub, (q) => BF(q), w, 1, sz, 11) : null,
      sf = sf0 && !/…$/.test(sf0.lines[0]) ? sf0 : null;
    const h = lf.lines.length * lf.z * 1.25 + (sf ? sf.z * 1.35 : 0);
    if (!dry) {
      lf.lines.forEach((l, k) => chartText(x, l, X, Y + k * lf.z * 1.25, BF(lf.z, true), color || C.ink, align));
      if (sf) chartText(x, sf.lines[0], X, Y + lf.lines.length * lf.z * 1.25 + sf.z * 0.15, BF(sf.z), C.sub, align);
    }
    return h;
  }

  function drawCycle(x, sp, A0, T, M) {
    const C = chartInk(T),
      nodes = diagramNodes(sp, 5);
    if (nodes.length < 3) return;
    const A = { ...A0, h: A0.h - chartSource(x, sp, A0, M, C) },
      n = nodes.length,
      z = chartZ(M),
      lz = Math.round(z * 1.1),
      hi = diagramHi(sp, n, -1);
    const lw = Math.min(A.w * 0.24, lz * 6.5),
      lineH = lz * 1.25 * 2 + lz * 0.8;
    const R = Math.min((A.w - 2 * lw - M * 0.06) / 2, (A.h - 2 * lineH) / 2);
    const lwStroke = Math.max(2, M * 0.005),
      center = String(sp.diagram?.center || "").trim();
    if (A.w > A.h * 2.2 && A.w / n >= lz * 7) {
      const slot = A.w / n,
        nr = Math.max(z * 0.9, Math.min(M * 0.045, slot * 0.11, A.h * 0.11)),
        cz = Math.max(11, Math.round(z * 0.95)),
        lane = nr * 1.2 + (center ? cz * 1.6 : 0);
      const labH = Math.max(...nodes.map((nd) => diagramText(x, nd, 0, 0, slot * 0.88, lz, C, "center", 2, null, true))),
        blockH = lane + nr * 2 + M * 0.02 + labH;
      const cy = A.y + Math.max(0, (A.h - blockH) / 2) + lane + nr,
        xs = nodes.map((_, k) => A.x + slot * (k + 0.5)),
        ry = cy - nr - lane + (center ? cz * 0.8 : nr * 0.4);
      for (let k = 0; k < n - 1; k++) {
        const p = animAt(0.35 + k * 0.16, 0.4);
        if (p <= 0) continue;
        const a = xs[k] + nr * 1.5,
          b = a + (xs[k + 1] - nr * 1.5 - a) * p;
        x.save();
        x.strokeStyle = C.base;
        x.lineWidth = lwStroke;
        x.beginPath();
        x.moveTo(a, cy);
        x.lineTo(b - nr * 0.3, cy);
        x.stroke();
        x.restore();
        diagramArrow(x, b, cy, 0, Math.max(8, nr * 0.6), C.base);
      }
      stage(x, 0.35 + (n - 1) * 0.16, 0.5, 0, () => {
        x.save();
        x.strokeStyle = C.base;
        x.lineWidth = lwStroke;
        x.lineJoin = "round";
        x.beginPath();
        x.moveTo(xs[n - 1], cy - nr * 1.3);
        x.lineTo(xs[n - 1], ry);
        x.lineTo(xs[0], ry);
        x.lineTo(xs[0], cy - nr * 1.6);
        x.stroke();
        x.restore();
        diagramArrow(x, xs[0], cy - nr * 1.25, Math.PI / 2, Math.max(8, nr * 0.6), C.base);
        if (center) {
          const f = fitText(x, center, (q) => BF(q, true), (xs[n - 1] - xs[0]) * 0.8, 1, cz, 11);
          x.font = BF(f.z, true);
          const w = x.measureText(f.lines[0]).width + f.z * 1.2;
          x.save();
          x.fillStyle = T.bg;
          x.fillRect((xs[0] + xs[n - 1]) / 2 - w / 2, ry - f.z * 0.8, w, f.z * 1.6);
          x.restore();
          chartText(x, f.lines[0], (xs[0] + xs[n - 1]) / 2, ry - f.z * 0.55, BF(f.z, true), C.ink, "center");
        }
      });
      nodes.forEach((nd, k) =>
        stage(x, 0.2 + k * 0.16, 0.4, 0.02, () => {
          diagramDot(x, xs[k], cy, nr, k === hi, C, T, M, String(k + 1));
          diagramText(x, nd, xs[k], cy + nr + M * 0.02, slot * 0.88, lz, C, "center", 2);
        }),
      );
      return;
    }
    if (lw < lz * 5 || R < M * 0.13 || A.w < A.h * 0.5) {
      const nr = Math.max(z * 0.95, Math.min(M * 0.04, (A.h / n) * 0.22)),
        lane = nr * 1.4,
        dx = A.x + lane + nr,
        rowH = Math.min(A.h / n, nr * 2 + lz * 1.25 * 3 + z * 0.4);
      const y0 = A.y + (A.h - rowH * n) / 2 + nr,
        tx = dx + nr + M * 0.03,
        tw = A.x + A.w - tx;
      stage(x, 0.2, 0.6, 0, () => {
        x.save();
        x.strokeStyle = C.base;
        x.lineWidth = lwStroke;
        x.lineJoin = "round";
        const yb = y0 + (n - 1) * rowH,
          p = animAt(0.9, 0.7);
        x.beginPath();
        x.moveTo(dx, y0 + nr);
        x.lineTo(dx, yb - nr);
        x.stroke();
        if (p > 0) {
          x.globalAlpha *= p;
          x.beginPath();
          x.moveTo(dx - nr, yb);
          x.lineTo(A.x + lwStroke, yb);
          x.lineTo(A.x + lwStroke, y0);
          x.lineTo(dx - nr - nr * 0.45, y0);
          x.stroke();
          diagramArrow(x, dx - nr - nr * 0.1, y0, 0, nr * 0.6, C.base);
        }
        x.restore();
      });
      nodes.forEach((nd, k) => {
        const cy = y0 + k * rowH;
        stage(x, 0.25 + k * 0.15, 0.4, 0.02, () => {
          diagramDot(x, dx, cy, nr, k === hi, C, T, M, String(k + 1));
          const h = diagramText(x, nd, tx, 0, tw, lz, C, "left", 2, null, true);
          diagramText(x, nd, tx, cy - Math.min(h / 2, nr * 0.9), tw, lz, C, "left", 2);
        });
      });
      return;
    }
    const cx = A.x + A.w / 2,
      cy = A.y + A.h / 2,
      nr = Math.max(z * 1.0, Math.min(M * 0.045, R * 0.17)),
      a0 = -Math.PI / 2,
      step = (Math.PI * 2) / n,
      gap = (nr * 1.7) / R;
    for (let k = 0; k < n; k++) {
      const s = a0 + k * step + gap,
        e = a0 + (k + 1) * step - gap,
        p = animAt(0.35 + k * 0.16, 0.45);
      if (p <= 0) continue;
      const ee = s + (e - s) * p;
      x.save();
      x.strokeStyle = C.base;
      x.lineWidth = lwStroke;
      x.lineCap = "round";
      x.beginPath();
      x.arc(cx, cy, R, s, ee);
      x.stroke();
      x.restore();
      if (p > 0.6)
        diagramArrow(x, cx + R * Math.cos(ee), cy + R * Math.sin(ee), ee + Math.PI / 2, Math.max(8, nr * 0.62), C.base);
    }
    const inner = R - nr * 1.6;
    if (center && inner > z * 2.4)
      stage(x, 0.9, 0.5, 0.02, () => {
        const f = fitText(x, center, HF, inner * 1.5, 3, Math.round(Math.min(inner * 0.42, M * 0.06)), chartMin(M)),
          lh = f.z * 1.1;
        f.lines.forEach((l, k) => chartText(x, l, cx, cy - (f.lines.length * lh) / 2 + k * lh, HF(f.z), C.ink, "center"));
      });
    nodes.forEach((nd, k) => {
      const a = a0 + k * step,
        px = cx + R * Math.cos(a),
        py = cy + R * Math.sin(a),
        ca = Math.cos(a),
        sa = Math.sin(a);
      stage(x, 0.2 + k * 0.16, 0.4, 0.02, () => {
        diagramDot(x, px, py, nr, k === hi, C, T, M, String(k + 1));
        const g = nr + M * 0.018,
          side = Math.abs(ca) > 0.3,
          w = side ? (ca > 0 ? A.x + A.w - (px + g) : px - g - A.x) : Math.min(lw * 1.6, A.w);
        const h = diagramText(x, nd, 0, 0, w, lz, C, "left", 2, null, true);
        if (side) diagramText(x, nd, ca > 0 ? px + g : px - g, py - h / 2, w, lz, C, ca > 0 ? "left" : "right", 2);
        else diagramText(x, nd, px, sa < 0 ? py - g - h : py + g, w, lz, C, "center", 2);
      });
    });
  }

  function drawVenn(x, sp, A0, T, M) {
    const C = chartInk(T),
      nodes = diagramNodes(sp, 3);
    if (nodes.length < 2) return;
    const z = chartZ(M),
      lz = Math.round(z * 1.15),
      n = nodes.length,
      center = String(sp.diagram?.center || "").trim();
    let A = { ...A0, h: A0.h - chartSource(x, sp, A0, M, C) };

    const pz = Math.round(Math.min(z * 1.15, M * 0.04)),
      pillH = center ? pz * 2.4 : 0,
      fill = T.logo === "white" ? 0.22 : 0.16;

    const side = n === 3 && center && A.w > A.h * 1.3,
      sideW = side ? Math.min(A.w * 0.36, pz * 12) : 0;
    let R =
        n === 2
          ? Math.min(A.h / 2, A.w / 3.1)
          : Math.min((A.w - sideW - (side ? M * 0.04 : 0)) / 3, (A.h - (center && !side ? pillH + z : 0)) / 2.87),
      d = n === 2 ? R * 1.1 : R;
    let lens = null;
    if (n === 2 && center) {
      x.save();
      const f = fitText(x, center, (q) => BF(q, true), (2 * R - d) * 0.82, 3, Math.round(Math.min(lz, R * 0.17)), chartMin(M));
      x.restore();
      const ok = f.lines.length * f.z * 1.25 <= R * 1.1 && !/…$/.test(f.lines[f.lines.length - 1]);
      if (ok) lens = f;
      else {
        R = Math.min((A.h - pillH - z) / 2, A.w / 3.1);
        d = R * 1.1;
      }
    }
    R *= 0.98;
    d = n === 2 ? R * 1.1 : R;
    const pillBelow = center && !lens && !side,
      blockH = (n === 2 ? 2 * R : R * 2 + d * 0.866) + (pillBelow ? pillH + z : 0);
    const cx = side ? A.x + (A.w - sideW - M * 0.04 - 3 * R) / 2 + 1.5 * R : A.x + A.w / 2,
      top = A.y + Math.max(0, (A.h - blockH) / 2);
    const cs =
      n === 2
        ? [
            [cx - d / 2, top + R],
            [cx + d / 2, top + R],
          ]
        : [
            [cx - d / 2, top + R],
            [cx + d / 2, top + R],
            [cx, top + R + d * 0.866],
          ];
    const gx = cs.reduce((s, c) => s + c[0], 0) / n,
      gy = cs.reduce((s, c) => s + c[1], 0) / n;
    cs.forEach((c, k) =>
      stage(x, 0.2 + k * 0.15, 0.5, 0, () => {
        x.save();
        x.beginPath();
        x.arc(c[0], c[1], R, 0, Math.PI * 2);
        x.globalAlpha *= fill;
        x.fillStyle = C.base;
        x.fill();
        x.globalAlpha /= fill;
        x.strokeStyle = C.base;
        x.lineWidth = Math.max(2, M * 0.004);
        x.stroke();
        x.restore();
      }),
    );
    if (center)
      stage(x, 0.75, 0.5, 0, () => {
        x.save();
        cs.forEach((c) => {
          x.beginPath();
          x.arc(c[0], c[1], R, 0, Math.PI * 2);
          x.clip();
        });
        x.fillStyle = C.hi;
        x.fillRect(cx - R * 2, top - R, R * 4, R * 4);
        x.restore();
      });
    nodes.forEach((nd, k) =>
      stage(x, 0.35 + k * 0.15, 0.45, 0.02, () => {
        const c = cs[k];
        let ux = c[0] - gx,
          uy = c[1] - gy;
        const ul = Math.hypot(ux, uy) || 1;
        ux /= ul;
        uy /= ul;
        const lx = c[0] + ux * R * (n === 2 ? 0.45 : 0.46),
          ly = c[1] + uy * R * (n === 2 ? 0 : 0.42),
          w = R * (n === 2 ? 0.88 : 0.72),
          z3 = n === 2 ? lz : Math.round(Math.min(lz, R * 0.15));
        const h = diagramText(x, nd, 0, 0, w, z3, C, "center", 3, null, true);
        diagramText(x, nd, lx, ly - h / 2, w, z3, C, "center", 3);
      }),
    );
    if (!center) return;
    if (lens)
      stage(x, 0.95, 0.5, 0.02, () => {
        const lh = lens.z * 1.25;
        lens.lines.forEach((l, k) =>
          chartText(x, l, cx, top + R - (lens.lines.length * lh) / 2 + k * lh, BF(lens.z, true), C.onHi, "center"),
        );
      });
    else if (side)
      stage(x, 0.95, 0.5, 0.02, () => {
        const f = fitText(x, center, (q) => BF(q, true), sideW - pz * 1.6, 2, pz, chartMin(M)),
          ph2 = f.lines.length * f.z * 1.25 + f.z * 1.2,
          px = A.x + A.w - sideW,
          py = gy - ph2 / 2;
        x.save();
        x.strokeStyle = C.hi;
        x.lineWidth = Math.max(2, M * 0.004);
        x.beginPath();
        x.moveTo(gx, gy);
        x.lineTo(px, gy);
        x.stroke();
        x.beginPath();
        x.arc(gx, gy, Math.max(3, M * 0.008), 0, Math.PI * 2);
        x.fillStyle = C.ink;
        x.fill();
        x.fillStyle = C.hi;
        x.beginPath();
        x.roundRect(px, py, sideW, ph2, Math.min(ph2 / 2, pz * 1.2));
        x.fill();
        x.restore();
        f.lines.forEach((l, k) =>
          chartText(x, l, px + sideW / 2, py + f.z * 0.6 + k * f.z * 1.25, BF(f.z, true), C.onHi, "center"),
        );
      });
    else
      stage(x, 0.95, 0.5, 0.02, () => {
        const my = n === 2 ? top + R : gy,
          py = top + blockH - pillH,
          f = fitText(x, center, (q) => BF(q, true), A.w * 0.9 - pz * 2, 1, pz, chartMin(M));
        x.font = BF(f.z, true);
        const pw = Math.min(A.w, x.measureText(f.lines[0]).width + f.z * 2.2);
        x.save();
        x.strokeStyle = C.hi;
        x.lineWidth = Math.max(2, M * 0.004);
        x.beginPath();
        x.moveTo(cx, my);
        x.lineTo(cx, py);
        x.stroke();
        x.beginPath();
        x.arc(cx, my, Math.max(3, M * 0.008), 0, Math.PI * 2);
        x.fillStyle = C.ink;
        x.fill();
        x.fillStyle = C.hi;
        x.beginPath();
        x.roundRect(cx - pw / 2, py, pw, pillH, pillH / 2);
        x.fill();
        x.restore();
        chartText(x, f.lines[0], cx, py + (pillH - f.z) / 2, BF(f.z, true), C.onHi, "center");
      });
  }

  function drawHub(x, sp, A0, T, M) {
    const C = chartInk(T),
      nodes = diagramNodes(sp, 6),
      center = String(sp.diagram?.center || "").trim();
    if (nodes.length < 3 || !center) return;
    const A = { ...A0, h: A0.h - chartSource(x, sp, A0, M, C) },
      n = nodes.length,
      z = chartZ(M),
      lz = Math.round(z * 1.05),
      wide = A.w > A.h * 1.3,
      narrow = A.w < A.h * 0.8;
    const pw = Math.min(A.w * (narrow ? 0.46 : 0.3), lz * 9.5),
      padP = lz * 0.55,
      ph = lz * 1.25 * 2 + padP * 2;
    const cx = A.x + A.w / 2,
      cy = A.y + A.h / 2,
      rx0 = A.w / 2 - pw / 2,
      ry0 = A.h / 2 - ph / 2;

    const rx = Math.min(rx0, Math.max(ry0 * 2, pw)),
      ry = Math.min(ry0, Math.max(rx0 * 1.25, ph * 1.6));
    const a0 = -Math.PI / 2 + (wide ? Math.PI / n : 0),
      rc = Math.max(z * 2.2, Math.min(Math.min(rx, ry) * (narrow ? 0.5 : 0.62), M * 0.15));
    const pts = nodes.map((_, k) => {
      const a = a0 + (k * Math.PI * 2) / n;
      return [cx + rx * Math.cos(a), cy + ry * Math.sin(a)];
    });
    pts.forEach((p, k) => {
      const q = animAt(0.35 + k * 0.08, 0.4);
      if (q <= 0) return;
      x.save();
      x.strokeStyle = C.base;
      x.globalAlpha *= 0.8;
      x.lineWidth = Math.max(2, M * 0.004);
      x.beginPath();
      x.moveTo(cx, cy);
      x.lineTo(cx + (p[0] - cx) * q, cy + (p[1] - cy) * q);
      x.stroke();
      x.restore();
    });

    const hubFill = C.hi === K.C.apricot ? C.base : C.hi;
    stage(x, 0.15, 0.5, 0, () => {
      x.save();
      x.fillStyle = hubFill;
      x.beginPath();
      x.arc(cx, cy, rc, 0, Math.PI * 2);
      x.fill();
      x.restore();
      const f = fitText(x, center, HF, rc * 1.55, 3, Math.round(Math.min(rc * 0.36, M * 0.06)), chartMin(M)),
        lh = f.z * 1.1;
      f.lines.forEach((l, k) =>
        chartText(x, l, cx, cy - (f.lines.length * lh) / 2 + k * lh + f.z * 0.04, HF(f.z), C.onHi, "center"),
      );
    });
    const card = T.logo === "white" ? "rgba(255,255,255,0.1)" : K.C.white;
    nodes.forEach((nd, k) =>
      stage(x, 0.45 + k * 0.08, 0.4, 0.02, () => {
        const [px, py] = pts[k],
          h = diagramText(x, nd, 0, 0, pw - padP * 2, lz, C, "center", 2, null, true),
          bh = Math.max(ph * 0.7, h + padP * 2);
        x.save();
        x.fillStyle = T.bg;
        x.beginPath();
        x.roundRect(px - pw / 2, py - bh / 2, pw, bh, Math.min(bh / 2, M * 0.03));
        x.fill();
        x.fillStyle = card;
        x.fill();
        x.strokeStyle = C.base;
        x.lineWidth = Math.max(1.5, M * 0.003);
        x.stroke();
        x.restore();
        diagramText(x, nd, px, py - h / 2, pw - padP * 2, lz, C, "center", 2);
      }),
    );
  }

  function drawTimeline(x, sp, A0, T, M) {
    const C = chartInk(T),
      nodes = diagramNodes(sp, 6);
    if (nodes.length < 3) return;
    const A = { ...A0, h: A0.h - chartSource(x, sp, A0, M, C) },
      n = nodes.length,
      z = chartZ(M),
      lz = Math.round(z * 1.05),
      hi = diagramHi(sp, n, n - 1),
      slot = A.w / n;
    const lw = Math.max(2, M * 0.005),
      p = animAt(0.25, 0.9),
      dotR = (k, r) => (k === hi ? r * 1.35 : r);
    const fillOf = (k) => (k === hi ? "hi" : k < hi ? "base" : "ring");
    const mark = (cx, cy, r, k) => {
      x.save();
      x.beginPath();
      x.arc(cx, cy, dotR(k, r), 0, Math.PI * 2);
      const f = fillOf(k);
      if (f === "ring") {
        x.fillStyle = T.bg;
        x.fill();
        x.strokeStyle = C.base;
        x.lineWidth = lw;
        x.stroke();
      } else {
        x.fillStyle = f === "hi" ? C.hi : C.base;
        x.fill();
      }
      x.restore();
    };
    if (A.w >= A.h * 1.05 && slot >= lz * 5.2) {
      const r = Math.max(z * 0.5, Math.min(M * 0.018, slot * 0.08)),
        tz = Math.max(11, Math.round(z * 0.95)),
        hasSub = nodes.some((q) => q.sub);
      const labH = Math.max(
        ...nodes.map((nd) => diagramText(x, { label: nd.label }, 0, 0, slot * 0.9, lz, C, "center", 3, null, true)),
      );
      const blockH = (hasSub ? tz * 1.5 : 0) + r * 2.7 + M * 0.025 + labH,
        ly = A.y + Math.max(0, (A.h - blockH) * 0.45) + (hasSub ? tz * 1.5 : 0) + r * 1.35;
      const xs = nodes.map((_, k) => A.x + slot * (k + 0.5));
      x.save();
      x.strokeStyle = C.track;
      x.lineWidth = lw;
      x.beginPath();
      x.moveTo(xs[0], ly);
      x.lineTo(xs[n - 1], ly);
      x.stroke();
      x.strokeStyle = C.base;
      x.beginPath();
      x.moveTo(xs[0], ly);
      x.lineTo(xs[0] + (xs[hi] - xs[0]) * p, ly);
      x.stroke();
      x.restore();
      nodes.forEach((nd, k) =>
        stage(x, 0.2 + k * 0.12, 0.4, 0.02, () => {
          mark(xs[k], ly, r, k);
          if (nd.sub) {
            const f = fitText(x, nd.sub, (q) => BF(q, true), slot * 0.9, 1, tz, 11);
            chartText(
              x,
              f.lines[0],
              xs[k],
              ly - dotR(k, r) - tz * 0.4 - f.z * 1.1,
              BF(f.z, true),
              k === hi ? C.ink : C.sub,
              "center",
            );
          }
          diagramText(
            x,
            { label: nd.label },
            xs[k],
            ly + r * 1.35 + M * 0.025,
            slot * 0.9,
            lz,
            C,
            "center",
            3,
            k === hi ? C.ink : C.sub,
          );
        }),
      );
      return;
    }

    const lzV = A.h > A.w * 0.9 && A.w >= lz * 12 ? Math.round(z * 1.35) : lz,
      r = Math.max(z * 0.5, M * (lzV > lz ? 0.022 : 0.016)),
      lx = A.x + r * 1.35,
      tx = lx + r * 1.35 + M * 0.035,
      tw = A.x + A.w - tx;
    const hs = nodes.map((nd) => diagramText(x, nd, 0, 0, tw, lzV, C, "left", 2, null, true) + (nd.sub ? lzV * 0.25 : 0)),
      rowH = Math.min((A.h - hs[n - 1]) / Math.max(1, n - 1), Math.max(...hs) + z * (lzV > lz ? 2.6 : 1.4));
    const y0 = A.y + Math.max(0, (A.h - rowH * (n - 1) - hs[n - 1]) / 2),
      ys = nodes.map((_, k) => y0 + k * rowH);
    x.save();
    x.strokeStyle = C.track;
    x.lineWidth = lw;
    x.beginPath();
    x.moveTo(lx, ys[0] + lzV * 0.6);
    x.lineTo(lx, ys[n - 1] + lzV * 0.6);
    x.stroke();
    x.strokeStyle = C.base;
    x.beginPath();
    x.moveTo(lx, ys[0] + lzV * 0.6);
    x.lineTo(lx, ys[0] + lzV * 0.6 + (ys[hi] - ys[0]) * p);
    x.stroke();
    x.restore();
    nodes.forEach((nd, k) =>
      stage(x, 0.2 + k * 0.12, 0.4, 0.02, () => {
        mark(lx, ys[k] + lzV * 0.6, r, k);

        if (nd.sub) {
          const f = fitText(x, nd.sub, (q) => BF(q, true), tw, 1, Math.max(11, Math.round(lzV * 0.9)), 11);
          chartText(x, f.lines[0], tx, ys[k], BF(f.z, true), k === hi ? C.ink : C.sub);
          diagramText(x, { label: nd.label }, tx, ys[k] + f.z * 1.4, tw, lzV, C, "left", 2, k === hi ? C.ink : C.sub);
        } else diagramText(x, { label: nd.label }, tx, ys[k], tw, lzV, C, "left", 2, k === hi ? C.ink : C.sub);
      }),
    );
  }

  function drawMatrix(x, sp, A0, T, M) {
    const C = chartInk(T),
      nodes = diagramNodes(sp, 4);
    if (nodes.length < 4) return;
    const A = { ...A0, h: A0.h - chartSource(x, sp, A0, M, C) },
      z = chartZ(M),
      hi = diagramHi(sp, 4, 1),
      ax = sp.diagram?.axes || {};
    const xa = String(ax.x || "").trim(),
      ya = String(ax.y || "").trim(),
      az = Math.max(11, Math.round(z * 0.95)),
      lw = Math.max(2, M * 0.004);
    const left = ya ? az * 1.9 : 0,
      bot = xa ? az * 1.9 : 0;
    let gw = A.w - left,
      gh = A.h - bot;
    gw = Math.min(gw, gh * 2.4);
    gh = Math.min(gh, gw * 1.15);
    const gx = A.x + left,
      gy = A.y + Math.max(0, (A.h - bot - gh) / 2),
      gap = Math.max(4, M * 0.012),
      cw = (gw - gap) / 2,
      ch = (gh - gap) / 2,
      pad = Math.min(cw, ch) * 0.1;
    const lz = Math.round(Math.min(z * 1.25, ch * 0.2, cw * 0.13));
    nodes.forEach((nd, k) =>
      stage(x, 0.2 + k * 0.12, 0.45, 0.02, () => {
        const X = gx + (k % 2) * (cw + gap),
          Y = gy + Math.floor(k / 2) * (ch + gap),
          on = k === hi;
        x.save();
        x.fillStyle = on ? C.hi : C.track;
        x.beginPath();
        x.roundRect(X, Y, cw, ch, Math.min(M * 0.02, ch * 0.12));
        x.fill();
        x.restore();
        const lf = fitText(x, nd.label, (q) => BF(q, true), cw - pad * 2, 3, lz, Math.max(11, Math.round(lz * 0.75)));
        lf.lines.forEach((l, j) => chartText(x, l, X + pad, Y + pad + j * lf.z * 1.25, BF(lf.z, true), on ? C.onHi : C.ink));
        if (nd.sub) {
          const sy = Y + pad + lf.lines.length * lf.z * 1.25 + lf.z * 0.3,
            sz = Math.max(11, Math.round(lf.z * 0.82)),
            room = Math.floor((Y + ch - pad - sy) / (sz * 1.3));
          const sf = room >= 1 ? fitText(x, nd.sub, (q) => BF(q), cw - pad * 2, Math.min(3, room), sz, 11) : null;
          if (sf && !/…$/.test(sf.lines[sf.lines.length - 1])) {
            sf.lines.forEach((l, j) => chartText(x, l, X + pad, sy + j * sf.z * 1.3, BF(sf.z), on ? C.onHi : C.sub));
          }
        }
      }),
    );

    stage(x, 0.7, 0.5, 0, () => {
      x.save();
      x.strokeStyle = C.sub;
      x.globalAlpha *= 0.85;
      x.lineWidth = lw;
      const s = Math.max(8, az * 0.7);
      if (xa) {
        const y = gy + gh + az * 0.55;
        x.beginPath();
        x.moveTo(gx, y);
        x.lineTo(gx + gw - s * 0.4, y);
        x.stroke();
        diagramArrow(x, gx + gw, y, 0, s, C.sub);
        const f = fitText(x, xa, (q) => BF(q, true), gw * 0.7, 1, az, 11);
        chartText(x, f.lines[0], gx + gw, y + az * 0.35, BF(f.z, true), C.sub, "right");
      }
      if (ya) {
        const X = gx - az * 0.55;
        x.beginPath();
        x.moveTo(X, gy + gh);
        x.lineTo(X, gy + s * 0.4);
        x.stroke();
        diagramArrow(x, X, gy, -Math.PI / 2, s, C.sub);
        const f = fitText(x, ya, (q) => BF(q, true), gh * 0.7, 1, az, 11);
        x.translate(X - az * 0.35, gy + f.z * 0.1);
        x.rotate(-Math.PI / 2);
        chartText(x, f.lines[0], -s * 0.6, -f.z, BF(f.z, true), C.sub, "right");
      }
      x.restore();
    });
  }

  const DIAGRAM_DRAW = { cycle: drawCycle, venn: drawVenn, hub: drawHub, timeline: drawTimeline, matrix: drawMatrix };
  function drawDiagram(x, sp, A, T, M) {
    const f = DIAGRAM_DRAW[sp.diagram?.kind || sp.layout];
    if (f) f(x, sp, A, T, M);
  }

  return { drawChart, drawDiagram, chartOk, diagramOk, diagramFits };
}
