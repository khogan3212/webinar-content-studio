/* Clip timing and captions: caption files to timed cues, and frames read out of the recording. */

function clipTiming(job) {
  return { intro: 1.6, dur: job.req.clipDur || 20, outro: 3.2 };
}

function parseCaps(text, offset) {
  const of = capWho(text),
    out = [],
    toS = (s) => {
      const m = s
        .trim()
        .replace(",", ".")
        .match(/(?:(\d+):)?(\d+):(\d+(?:\.\d+)?)/);
      return m ? Number(m[1] || 0) * 3600 + Number(m[2]) * 60 + Number(m[3]) : NaN;
    };
  for (const block of String(text)
    .replace(/\r/g, "")
    .split(/\n\s*\n/)) {
    const m = block.match(/([\d:.,]+)\s*-->\s*([\d:.,]+)[^\n]*\n([\s\S]+)/);
    if (!m) continue;
    const a = toS(m[1]) - offset,
      b = toS(m[2]) - offset;
    if (isNaN(a) || isNaN(b)) continue;
    out.push({
      a,
      b,
      text: of(m[3])
        .text.replace(/<[^>]+>/g, "")
        .replace(/\n/g, " ")
        .trim(),
    });
  }
  return out;
}

function cueAt(job, vt) {
  const c = (job.cues || []).find((q) => vt >= q.a && vt < q.b + 0.1);
  return c ? c.text : "";
}

async function clipFrameAt(p) {
  if (!st.clip.url) return null;
  const v = (st.clip.probe ||= Object.assign(document.createElement("video"), {
    muted: true,
    playsInline: true,
    src: st.clip.url,
  }));
  if (v.readyState < 1)
    await new Promise((r) => {
      v.onloadedmetadata = r;
      setTimeout(r, 5000);
    });
  const job = st.job,
    a = job?.req.clipIn || 0,
    d = job?.req.clipDur || st.clip.dur || 10,
    vt = d * p;
  v.currentTime = a + vt;
  await new Promise((r) => {
    v.onseeked = r;
    setTimeout(r, 3000);
  });
  try {
    return { bm: await createImageBitmap(v), vt };
  } catch {
    return null;
  }
}
