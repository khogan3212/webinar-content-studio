/* Drawn stand-ins for a webinar recording: flat people made of circles, camera tiles and a slide. Stage.preview feeds
   the clip template previews, and Stage.record films the two-speaker scene to a real video file with a tone for each
   voice, so the clip tools can be tried without anyone's recording. */
const Stage = (() => {
  const C = BRAND.colors,
    CAST = {
      "Rafi Osei": { skin: "#A9714B", hair: "#2B211D", top: C.fern, wall: "#D6E5DB" },
      "Ines Calder": { skin: "#E5B793", hair: "#7B4A2E", top: C.plum, wall: "#EADFEA" },
      "A guest": { skin: "#C98F68", hair: "#D9D4CB", top: C.apricot, wall: "#E7E3D4" },
    };
  const canvases = {};
  const canvas = (k, w, h) => {
    const c = (canvases[k] ||= document.createElement("canvas"));
    if (c.width !== w) c.width = w;
    if (c.height !== h) c.height = h;
    return c;
  };
  const talking = (name, t) => SAMPLE_CAPTIONS.some(([a, b, who]) => who === name && t >= a && t < b);

  // One camera: a wall, a shelf and a person from the chest up. Returns nothing; faceOf says where the face is.
  function camera(x, name, X, Y, w, h, t, label) {
    const P = CAST[name],
      u = h,
      cx = X + w / 2 + Math.sin(t * 0.7 + name.length) * u * 0.012,
      cy = Y + h * 0.42 + Math.sin(t * 1.1 + name.length) * u * 0.006,
      on = talking(name, t);
    x.save();
    x.beginPath();
    x.rect(X, Y, w, h);
    x.clip();
    x.fillStyle = P.wall;
    x.fillRect(X, Y, w, h);
    x.fillStyle = "rgba(30,75,60,.16)";
    x.fillRect(X + w * 0.05, Y + h * 0.3, w * 0.2, h * 0.02);
    [C.leaf, C.apricot, C.pine].forEach((c, i) => {
      x.fillStyle = c;
      x.globalAlpha = 0.5;
      x.fillRect(X + w * (0.07 + i * 0.05), Y + h * (0.16 + i * 0.02), w * 0.035, h * (0.14 - i * 0.02));
    });
    x.globalAlpha = 1;
    x.fillStyle = P.top;
    x.beginPath();
    x.ellipse(cx, Y + h * 1.05, u * 0.42, u * 0.38, 0, Math.PI, 0);
    x.fill();
    x.fillStyle = P.skin;
    x.fillRect(cx - u * 0.055, cy + u * 0.12, u * 0.11, u * 0.16);
    x.fillStyle = P.hair;
    x.beginPath();
    x.arc(cx, cy - u * 0.025, u * 0.178, 0, Math.PI * 2);
    x.fill();
    x.fillStyle = P.skin;
    x.beginPath();
    x.ellipse(cx, cy + u * 0.02, u * 0.142, u * 0.172, 0, 0, Math.PI * 2);
    x.fill();
    const blink = t % 3.7 < 0.12 ? 0.15 : 1;
    x.fillStyle = C.ink;
    for (const s of [-1, 1]) {
      x.beginPath();
      x.ellipse(cx + s * u * 0.055, cy, u * 0.012, u * 0.016 * blink, 0, 0, Math.PI * 2);
      x.fill();
    }
    const open = on ? 0.35 + 0.65 * Math.abs(Math.sin(t * 11) * Math.sin(t * 5.3)) : 0.08;
    x.fillStyle = "#7A3B3B";
    x.beginPath();
    x.ellipse(cx, cy + u * 0.095, u * 0.038, u * 0.024 * open + u * 0.003, 0, 0, Math.PI * 2);
    x.fill();
    if (label) {
      x.font = `600 ${Math.round(h * 0.045)}px ${BRAND.fonts.body}`;
      const tw = x.measureText(name).width;
      x.fillStyle = "rgba(18,51,42,.8)";
      x.fillRect(X + w * 0.02, Y + h * 0.92, tw + h * 0.05, h * 0.065);
      x.fillStyle = C.white;
      x.textBaseline = "middle";
      x.fillText(name, X + w * 0.02 + h * 0.025, Y + h * 0.954);
    }
    x.restore();
    if (on && label) {
      x.strokeStyle = C.apricot;
      x.lineWidth = Math.max(3, h * 0.01);
      x.strokeRect(X + x.lineWidth / 2, Y + x.lineWidth / 2, w - x.lineWidth, h - x.lineWidth);
    }
  }
  const faceOf = (X, Y, w, h, W, H) => ({
    x: (X + w / 2 - h * 0.18) / W,
    y: (Y + h * 0.215) / H,
    w: (h * 0.36) / W,
    h: (h * 0.4) / H,
  });

  function slide(x, X, Y, w, h, t) {
    x.fillStyle = C.paper;
    x.fillRect(X, Y, w, h);
    x.fillStyle = C.pine;
    x.font = `700 ${Math.round(h * 0.085)}px ${BRAND.fonts.head}`;
    x.textBaseline = "top";
    x.fillText("One sitting on Monday", X + w * 0.07, Y + h * 0.1);
    const load = [4, 3, 4, 2, 3],
      cw = (w * 0.86) / 5;
    load.forEach((n, d) => {
      x.fillStyle = C.mist;
      x.fillRect(X + w * 0.07 + d * cw, Y + h * 0.32, cw * 0.88, h * 0.56);
      for (let k = 0; k < n; k++) {
        if (t * 2 < d + k * 0.4) continue;
        x.fillStyle = d === 0 && k === 0 ? C.apricot : C.fern;
        x.fillRect(X + w * 0.07 + d * cw + cw * 0.08, Y + h * (0.35 + k * 0.13), cw * 0.72, h * 0.095);
      }
    });
  }

  const box = (a, W, H) => ({ x: a[0] / W, y: a[1] / H, w: a[2] / W, h: a[3] / H });
  const SETS = {
    solo: { cams: [["Rafi Osei", 0, 0, 1280, 720]] },
    duo: {
      cams: [
        ["Rafi Osei", 24, 160, 604, 400],
        ["Ines Calder", 652, 160, 604, 400],
      ],
    },
    panel: {
      cams: [
        ["Rafi Osei", 24, 20, 604, 330],
        ["Ines Calder", 652, 20, 604, 330],
        ["A guest", 338, 370, 604, 330],
      ],
    },
    slides: { slide: [20, 90, 940, 540], cams: [["Rafi Osei", 980, 230, 280, 260]] },
  };

  function draw(x, set, t, W, H) {
    const S = SETS[set];
    x.fillStyle = C.forest;
    x.fillRect(0, 0, W, H);
    if (S.slide) slide(x, ...S.slide, t);
    for (const [name, a, b, w, h] of S.cams) camera(x, name, a, b, w, h, t, set !== "solo");
  }

  function sceneFor(set, W, H) {
    const S = SETS[set],
      people = S.cams.map(([name, a, b, w, h]) => ({
        name,
        box: box([a, b, w, h], W, H),
        face: faceOf(a, b, w, h, W, H),
        talks: SAMPLE_CAPTIONS.some((c) => c[2] === name) || set === "panel",
        label: set === "solo" ? null : box([a + w * 0.02, b + h * 0.92, w * 0.42, h * 0.065], W, H),
      }));
    return {
      type: S.slide ? "slides" : set === "solo" ? "solo" : "gallery",
      steady: true,
      slide: S.slide ? box(S.slide, W, H) : null,
      people,
      talk: SAMPLE_CAPTIONS.map(([a, b, who]) => ({ a, b, p: people.findIndex((p) => p.name === who) })).filter((q) => q.p >= 0),
      burned: false,
    };
  }

  const WHOLE_SET = { duo: "duo", panel: "panel", slidecam: "slides", fullrec: "slides" };

  function preview(template, t) {
    const set = WHOLE_SET[template] || "solo",
      { w, h } = SAMPLE_VIDEO,
      cv = canvas(set, w, h);
    draw(cv.getContext("2d"), set, t, w, h);
    return { canvas: cv, scene: sceneFor(set, w, h), face: { cx: 0.5, ey: 0.42, h: 0.4, w: 0.2 } };
  }

  async function record(onSecond) {
    const { w, h, secs, name } = SAMPLE_VIDEO,
      cv = document.createElement("canvas");
    if (!window.MediaRecorder || !cv.captureStream)
      throw new Error("This browser can't record video. Try a current Chrome, Edge or Firefox.");
    cv.width = w;
    cv.height = h;
    const x = cv.getContext("2d"),
      ac = new AudioContext(),
      out = ac.createMediaStreamDestination(),
      stream = cv.captureStream(30);
    await Promise.race([ac.resume().catch(() => {}), sleep(500)]);
    const t0 = ac.currentTime + 0.05;
    for (const [a, b, who] of SAMPLE_CAPTIONS)
      for (let s = a; s < b - 0.1; s += 0.22) {
        const o = ac.createOscillator(),
          g = ac.createGain();
        o.type = "triangle";
        o.frequency.value = (who === "Rafi Osei" ? 130 : 220) * (1 + 0.12 * Math.sin(s * 5));
        g.gain.setValueAtTime(0, t0 + s);
        g.gain.linearRampToValueAtTime(0.12, t0 + s + 0.03);
        g.gain.linearRampToValueAtTime(0, t0 + s + 0.17);
        o.connect(g).connect(out);
        o.start(t0 + s);
        o.stop(t0 + s + 0.2);
      }
    out.stream.getAudioTracks().forEach((tr) => stream.addTrack(tr));
    const type = ["video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm", "video/mp4"].find((q) =>
        MediaRecorder.isTypeSupported(q),
      ),
      rec = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 1500000 }),
      chunks = [];
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    const stopped = new Promise((r) => (rec.onstop = r));
    draw(x, "duo", 0, w, h);
    rec.start(500);
    const p0 = performance.now();
    let last = -1;
    for (;;) {
      const t = (performance.now() - p0) / 1000;
      if (t >= secs) break;
      draw(x, "duo", t, w, h);
      if (Math.floor(t) !== last) onSecond?.((last = Math.floor(t)), secs);
      await sleep(30);
    }
    rec.stop();
    await stopped;
    stream.getTracks().forEach((tr) => tr.stop());
    ac.close().catch(() => {});
    const mime = type.split(";")[0];
    return new File([new Blob(chunks, { type: mime })], name.replace("webm", mime.split("/")[1]), { type: mime });
  }

  return { preview, record, sceneFor };
})();
