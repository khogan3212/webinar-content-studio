/* Webinars and attachments: the picker, what a webinar adds to a prompt, and reading attached files. */

const TEXT_EXT = /\.(txt|md|markdown|csv|tsv|json|html?|xml|rtf)$/i;

async function docxText(file) {
  const buf = new Uint8Array(await file.arrayBuffer()),
    dv = new DataView(buf.buffer);
  let e = buf.length - 22;
  while (e >= 0 && dv.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error("That file isn't a readable .docx.");
  let p = dv.getUint32(e + 16, true);
  const n = dv.getUint16(e + 10, true),
    td = new TextDecoder();
  for (let i = 0; i < n; i++) {
    const method = dv.getUint16(p + 10, true),
      csize = dv.getUint32(p + 20, true),
      nl = dv.getUint16(p + 28, true),
      xl = dv.getUint16(p + 30, true),
      cl = dv.getUint16(p + 32, true),
      off = dv.getUint32(p + 42, true);
    if (td.decode(buf.subarray(p + 46, p + 46 + nl)) === "word/document.xml") {
      const start = off + 30 + dv.getUint16(off + 26, true) + dv.getUint16(off + 28, true),
        data = buf.subarray(start, start + csize);
      const xml =
        method === 0
          ? data
          : new Uint8Array(
              await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).arrayBuffer(),
            );
      return td
        .decode(xml)
        .replace(/<\/w:p>/g, "\n")
        .replace(/<w:tab\/>/g, "\t")
        .replace(/<[^>]+>/g, "")
        .replace(/&lt;/g, "<")
        .replace(/&gt;/g, ">")
        .replace(/&quot;/g, '"')
        .replace(/&apos;/g, "'")
        .replace(/&amp;/g, "&")
        .replace(/\n{3,}/g, "\n\n")
        .trim();
    }
    p += 46 + nl + xl + cl;
  }
  throw new Error("No text found in that document.");
}

async function attach(files) {
  for (const file of files) {
    const name = file.name || "pasted image",
      type = file.type || "";
    try {
      if (type.startsWith("image/")) st.pending.push({ kind: "image", name, blob: file, thumb: URL.createObjectURL(file) });
      else if (type.startsWith("video/")) {
        st.pending.push({ kind: "video", name, blob: file });
        for (const j of st.jobs) j.tplFrame = null;
      } else if (/\.(srt|vtt)$/i.test(name)) st.pending.push({ kind: "caps", name, text: await file.text() });
      else if (/\.docx$/i.test(name)) st.pending.push({ kind: "text", name, text: await docxText(file) });
      else if (TEXT_EXT.test(name) || type.startsWith("text/"))
        st.pending.push({ kind: "text", name, text: (await file.text()).replace(/<script[\s\S]*?<\/script>/gi, "") });
      else if (/\.pdf$/i.test(name) || type === "application/pdf")
        toast("I can't read PDFs here yet. Paste the text into the chat, or attach it as .docx or .txt.");
      else toast(`I can't read ${name}. Attach images, video, .docx, .txt, .md, .csv, .srt or .vtt.`);
    } catch (e) {
      toast(String(e.message || e));
    }
  }
  drawThread();
  $("#say").focus();
}

const sourceText = (alone) =>
  [webSource(alone), ...st.docs.map((d) => `## From ${d.name}\n${d.text}`)].filter(Boolean).join("\n\n").slice(0, 60000);

const webOf = () => st.web && st.webs.find((w) => w.id === st.web.id);

function webLabel() {
  const w = webOf();
  if (!w) return "";
  const t = st.web.theme && (w.themes || []).find((x) => x.id === st.web.theme),
    m = st.web.moment != null && (w.moments || [])[st.web.moment];
  return `${w.title}${t ? ` · ${t.title}` : m ? ` · Clip: ${m.title}` : ""}`;
}

function webChip() {
  const w = webOf();
  if (!w) return "";
  const t = st.web.theme && (w.themes || []).find((x) => x.id === st.web.theme),
    m = st.web.moment != null && (w.moments || [])[st.web.moment];
  return t ? `${t.title} · ${w.title}` : m ? `Clip: ${m.title} · ${w.title}` : w.title;
}

function webSource(alone) {
  const w = webOf();
  if (!w) return "";
  const t = st.web.theme && (w.themes || []).find((x) => x.id === st.web.theme),
    m = st.web.moment != null && (w.moments || [])[st.web.moment];
  const th = (x) =>
    [
      `### Theme: ${x.title} (${x.type})`,
      x.hook && `Hook: ${x.hook}`,
      x.quote?.text &&
        `Verbatim quote: "${x.quote.text}" (${x.quote.speaker}${x.quote.timestamp && !alone ? `, ${x.quote.timestamp}` : ""})`,
      x.dataPoint && `Data point: ${x.dataPoint}`,
      x.caseStudy && `Approved proof: ${x.caseStudy}`,
      x.visualHook && `Visual idea: ${x.visualHook}`,
    ]
      .filter(Boolean)
      .join("\n");
  if (alone)
    return [
      `## The strategy to draw on`,
      `Expert(s): ${w.speakers}. Audience: ${w.audience || w.persona}. `,
      `Thesis: ${w.thesis}`,
      `Summary: ${w.summary}`,
      t
        ? `\nTHE TEAMMATE PICKED THIS THEME. Build the piece around it:\n${th(t)}`
        : m
          ? `\nTHE TEAMMATE PICKED THIS MOMENT. Build the piece around it:\n### ${m.title}\nHook: ${m.hook}\nExpert: ${m.speaker}`
          : "\nNo single theme picked: choose the strongest theme below for the request.",
      `\n### All themes\n${(w.themes || [])
        .map((x) => (x === t ? "" : th(x)))
        .filter(Boolean)
        .join("\n\n")}`,
    ].join("\n");
  return [
    `## From the webinar library: "${w.title}"`,
    `Speaker(s): ${w.speakers}. Audience: ${w.audience || w.persona}. `,
    `Thesis: ${w.thesis}`,
    `Summary: ${w.summary}`,
    `CTA: "${w.cta || "Watch the recording"}" leading to ${w.ctaUrl || "[LINK]"} (this is an on-demand recording: never ask people to register or sign up).`,
    `Recording: ${w.url}`,
    t
      ? `\nTHE TEAMMATE PICKED THIS THEME. Build the piece around it:\n${th(t)}`
      : m
        ? `\nTHE TEAMMATE PICKED THIS CLIP MOMENT. Build the piece around it:\n### ${m.title}\nHook: ${m.hook}\nSpeaker: ${m.speaker}${
          m.start
            ? `\nIn the recording: ${m.start} to ${m.end}`
            : "\nIn and out points aren't set yet."
        }`
        : "\nNo single theme picked: choose the strongest theme below for the request.",
    `\n### All themes in this webinar\n${(w.themes || [])
      .map((x) => (x === t ? "" : th(x)))
      .filter(Boolean)
      .join("\n\n")}`,
  ].join("\n");
}

function drawWpick() {
  const el = $("#wpick");
  if (!el) return;
  if (!st.wp) {
    el.hidden = true;
    el.innerHTML = "";
    return;
  }
  el.hidden = false;
  const head = (title, back) =>
    `<div class="wp-head">${
      back
        ? `<button type="button" class="ic sm" data-act="wpback" aria-label="Back to webinars">‹</button>`
        : ""
    }<b>${esc(title)}</b><button type="button" class="ic sm" data-act="wpclose" aria-label="Close the webinar picker">×</button></div>`;
  if (st.wp.step === "list") {
    el.innerHTML =
      head("Pick a webinar") +
      (st.webs.length
        ? `<div class="wp-list">${
          st.webs.map((w) => `<button type="button" class="wp-row" data-act="wpweb" data-id="${esc(w.id)}"><b>${esc(w.title)}</b><span>${esc(w.speakers || "")} · ${(w.themes || []).length} themes${
            (w.moments || []).length
              ? ` · ${w.moments.length} clip moments`
              : ""
          }</span></button>`).join("")
        }</div>`
        : `<p class="hint">${db ? "No webinars yet. Add one with a transcript." : "The webinar library isn't available in this browser."}</p>`);
    return;
  }
  const w = st.webs.find((x) => x.id === st.wp.id);
  if (!w) {
    st.wp = { step: "list" };
    return drawWpick();
  }
  el.innerHTML =
    head(w.title, true) +
    `<div class="wp-list"><button type="button" class="wp-row" data-act="wpall"><b>The whole webinar</b><span>Claude picks the strongest theme for what you ask</span></button>
    <div class="wp-sec">Content themes</div>${
      (w.themes || []).map((t) => `<button type="button" class="wp-row" data-act="wptheme" data-t="${esc(t.id)}"><b>${esc(t.title)}</b><span>${esc(t.type || "")}${t.hook ? ` · ${esc(t.hook.slice(0, 90))}` : ""}</span></button>`).join("")
    }
    ${
      (w.moments || []).length
        ? `<div class="wp-sec">Clip moments</div>${
          w.id === SAMPLE_WEBINAR.id
            ? `<button type="button" class="wp-row" data-act="wpsample"><b>Attach the sample recording</b><span>Films a 16-second drawn conversation in this tab, with captions</span></button>`
            : ""
        }${
          w.moments.map((m, i) => `<button type="button" class="wp-row" data-act="wpmoment" data-i="${i}"><b>${esc(m.title)}</b><span>${m.start ? `${esc(m.start)}–${esc(m.end)} · ` : ""}${esc((m.hook || "").slice(0, 90))}</span></button>`).join("")
        }`
        : ""
    }</div>`;
}

function setWeb(v) {
  st.web = v;
  st.wp = null;
  drawWpick();
  drawAttached();
  syncComposer();
  $("#say").focus();
}

// Browser recordings carry no length, so duration reads Infinity until the player has been sent past the end.
async function realLength(v) {
  if (v.duration === Infinity) {
    v.currentTime = 1e7;
    await new Promise((r) => {
      v.ondurationchange = () => Number.isFinite(v.duration) && r();
      v.onseeked = r;
      setTimeout(r, 4000);
    });
    if (!Number.isFinite(v.duration)) return v.currentTime < 1e6 ? v.currentTime : 0;
  }
  return v.duration || 0;
}

// Film the drawn recording once, keep it for the session, and attach it with its captions as if it had been uploaded.
async function attachSampleVideo() {
  if (attachSampleVideo.busy) return;
  attachSampleVideo.busy = true;
  const note = $("#gohint");
  try {
    const f = (attachSampleVideo.file ||= await Stage.record((s, n) => {
      note.textContent = `Filming the sample recording: ${s}s of ${n}s`;
    }));
    st.pending = st.pending.filter((x) => x.kind !== "video" && x.kind !== "caps");
    await attach([f, new File([SAMPLE_VTT], "sample-recording.vtt", { type: "text/vtt" })]);
    if (!st.picked.size && !$("#say").value) $("#say").value = "Speaker clip: What changed at Tidewater, 0:00 to 0:16";
  } catch (e) {
    toast(String(e?.message || e));
  } finally {
    attachSampleVideo.busy = false;
    syncComposer();
  }
}

async function ingest(files) {
  const fresh = [];
  for (const f of files) {
    if (f.kind === "image") {
      let url = f.thumb,
        kept = false;
      if (assets) {
        try {
          const a = await assets.upload(f.blob);
          url = a.url;
          kept = true;
        } catch {
          toast(`${f.name} works in this tab, but it couldn't be stored, so it won't be here after a reload.`);
        }
      }
      st.uploads.push({ desc: `Uploaded image: ${f.name}`, url, blob: f.blob, kept });
      fresh.push({ n: allPhotos().length - 1, blob: f.blob, name: f.name });
    } else if (f.kind === "text") st.docs.push({ name: f.name, text: f.text });
    else if (f.kind === "caps") st.clip.capText = f.text;
    else if (f.kind === "video") {
      if (st.clip.url) URL.revokeObjectURL(st.clip.url);
      st.clip = { file: f.blob, url: URL.createObjectURL(f.blob), dur: 0, cues: [], capText: st.clip.capText, name: f.name };
      const v = document.createElement("video");
      v.preload = "metadata";
      v.src = st.clip.url;
      await new Promise((r) => {
        v.onloadedmetadata = r;
        v.onerror = r;
        setTimeout(r, 5000);
      });
      st.clip.dur = await realLength(v);
    }
  }
  if (fresh.length) await loadPhotos();
  return fresh;
}
