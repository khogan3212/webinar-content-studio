/* Lessons: lasting rules learned from feedback. Someone has to approve one before it reaches the prompts. */

const scopeName = (sc) => (sc === "all" ? "All formats" : FMT[sc]?.label || sc);

const lessonState = (l) => {
  if (!l.pending)
    return l.active === false
      ? "off"
      : st.lessons.some((x) => x.replaces === l.id && lessonState(x) === "added")
        ? "replaced"
        : "active";
  const r = st.lessonRevs.filter((v) => v.lesson === l.id).sort((a, b) => b.at - a.at)[0];
  return r ? r.verdict : "pending";
};

const lessonLive = (l) => {
  const s = lessonState(l);
  return s === "active" || s === "added";
};

const lessonWords = (t) =>
  new Set(
    String(t)
      .toLowerCase()
      .replace(/[^a-z0-9%]+/g, " ")
      .split(" ")
      .filter((w) => w.length > 2),
  );

const sameLesson = (a, b) => {
  const A = lessonWords(a),
    B = lessonWords(b);
  if (!A.size || !B.size) return false;
  let n = 0;
  for (const w of A) if (B.has(w)) n++;
  return n / (A.size + B.size - n) >= 0.75;
};

function lessonsFor(f) {
  return st.lessons.filter((l) => lessonLive(l) && (l.scope === "all" || l.scope === f.key)).slice(0, 30);
}

function lessonsList(f, ids) {
  return lessonsFor(f)
    .map((l) => `- ${ids ? `[${l.id}] ` : ""}(${scopeName(l.scope)}) ${l.text}`)
    .join("\n");
}

function lessonsBlock(f, how) {
  const t = lessonsList(f);
  return t ? `\n# WHAT THE TEAM HAS TAUGHT THE STUDIO (from real feedback; ${how})\n${t}\n` : "";
}

async function learn(job, f, L, said) {
  if (!db || !L || typeof L !== "object") return;
  const t = String(L.text || "")
    .trim()
    .replace(/\s+/g, " ")
    .slice(0, 280);
  if (t.length < 12) return;
  const scope = L.scope === "all" ? "all" : f.key,
    old = L.replaces && st.lessons.find((x) => x.id === L.replaces && lessonLive(x));
  if (st.lessons.some((x) => x !== old && sameLesson(x.text, t)) || (old && old.text.trim().toLowerCase() === t.toLowerCase()))
    return;
  try {
    await db.collection("lessons").add({
      text: t,
      scope,
      by: uid || null,
      at: Date.now(),
      from: job.title || "",
      said: String(said || "").slice(0, 300),
      active: false,
      pending: true,
      ...(old ? { replaces: old.id } : {}),
    });
    say(
      "ai",
      `Suggested a lesson for every future ${scope === "all" ? "piece" : f.label.toLowerCase()}: \u201c${t.replace(/\.$/, "")}\u201d. It waits under Lessons until you add it or turn it down.`,
      job,
    );
  } catch (e) {
    console.warn("Couldn't save a suggested lesson:", e);
  }
}

function styleRow(job) {
  const list = houseStyles(FMT[job.fmt]),
    dis = job.busy ? " disabled" : "";
  const chips = list
    .map(
      (x) =>
        `<span class="stchip"><button class="chip sm" data-act="style" data-style="${esc(x.key)}" aria-pressed="${job.house === x.key}" title="${esc(x.desc || "")}"${dis}>${esc(x.name)}</button>${
          !x.built && x.by && x.by === uid
            ? (st.styleDel === x.id ? `<button class="chip sm" data-act="styledelyes" data-id="${esc(x.id)}">Remove for good</button><button class="chip sm" data-act="styledelno">Keep</button>` : `<button class="stx" data-act="styledel" data-id="${esc(x.id)}" aria-label="Remove the ${esc(x.name)} house style">×</button>`)
            : ""
        }</span>`,
    )
    .join("");
  return `<div class="vers"><span class="hint">Style</span>${chips}<button class="chip sm" data-act="style" data-style="fresh" aria-pressed="${!job.house}" title="Claude designs a new look from scratch, different each time"${dis}>New design</button>${
    !job.house && job.groups[job.primary]?.code
      ? `<button class="chip sm ghostchip" data-act="mkhouse"${dis}>☆ Make this a house style</button>`
      : ""
  }</div>`;
}

function drawLessons() {
  const el = $("#lessons");
  if (!el) return;
  if (!db) {
    el.innerHTML = `<h2>Lessons</h2><p class="note">Lessons are saved in this browser, and it isn't letting the studio store anything.</p>`;
    return;
  }
  const groups = {};
  for (const l of st.lessons) if (lessonLive(l) || lessonState(l) === "off") (groups[l.scope] ||= []).push(l);
  const wait = st.lessons.filter((l) => lessonState(l) === "pending"),
    nDenied = st.lessons.filter((l) => lessonState(l) === "denied").length;
  const waitItem = (l) => {
    const was = l.replaces && st.lessons.find((x) => x.id === l.replaces);
    return `<li class="lesson pend"><p>${esc(l.text)}</p><span class="hint">${esc(scopeName(l.scope))}${l.from ? ` · from feedback on ${esc(l.from)}` : ""}${
      l.said
        ? ` · they said “${esc(l.said.slice(0, 140))}”`
        : ""
    }${
      was
        ? ` · would replace: “${esc(was.text.slice(0, 120))}”`
        : ""
    }</span>
      <div class="row"><button class="btn sm" data-act="lok" data-id="${esc(l.id)}">Add lesson</button><button class="btn sm ghost" data-act="lno" data-id="${esc(l.id)}">Turn down</button></div></li>`;
  };
  const order = Object.keys(groups).sort((a, b) =>
    a === "all" ? -1 : b === "all" ? 1 : scopeName(a).localeCompare(scopeName(b)),
  );
  const item = (l) =>
    st.lessonEdit === l.id
      ? `<li class="lesson"><textarea id="lessonedit" rows="3" aria-label="Edit this lesson">${esc(l.text)}</textarea><div class="row"><button class="btn sm" data-act="lsave" data-id="${esc(l.id)}">Save</button><button class="btn sm ghost" data-act="lcancel">Cancel</button></div></li>`
      : `<li class="lesson"><p>${esc(l.text)}</p><span class="hint">${esc(st.names[l.by] || "Someone")}${l.from ? ` · from feedback on ${esc(l.from)}` : ""} · ${
        new Date(l.updatedAt || l.at).toLocaleDateString(undefined, { month: "short", day: "numeric" })
      }</span>
      <div class="row">${
        st.lessonDel === l.id
          ? `<button class="btn sm" data-act="ldelyes" data-id="${esc(l.id)}">Delete for good</button><button class="btn sm ghost" data-act="ldelno">Keep</button>`
          : `<button class="btn sm ghost" data-act="ledit" data-id="${esc(l.id)}">Edit</button><button class="btn sm ghost" data-act="ldel" data-id="${esc(l.id)}">Delete</button>`
      }</div></li>`;
  el.innerHTML = `<h2>What the studio has learned</h2>
    <p class="hint" style="margin:6px 0 0;max-width:720px">When feedback on a piece applies every time, Claude saves it here as a lesson. Every new piece of that format reads these while it writes, designs and critiques. Edit or delete any lesson to change how the studio works for everyone.</p>
    <div class="cbox"><label class="hint" for="lessonnew">Add a lesson yourself</label><textarea id="lessonnew" rows="2" placeholder="e.g. Static ads: keep the headline to 6 words or fewer"></textarea>
      <div class="row"><select id="lessonscope" aria-label="Which formats it applies to"><option value="all">All formats</option>${
        FORMATS.map((f) => `<option value="${esc(f.key)}">${esc(f.label)}</option>`).join("")
      }</select><button class="btn sm" data-act="ladd">Add lesson</button></div></div>
    ${
      wait.length
        ? `<h3 class="lscope">Waiting for review <span class="hint">${wait.length}</span></h3><p class="hint" style="margin:4px 0 0;max-width:720px">Claude suggested these from feedback. Nothing changes until someone adds one. A lesson turned down is never suggested again.</p><ul class="lessons">${wait.map(waitItem).join("")}</ul>`
        : ""
    }
    ${
      order.length
        ? order.map((sc) => `<h3 class="lscope">${esc(scopeName(sc))} <span class="hint">${groups[sc].length}</span></h3><ul class="lessons">${groups[sc].map(item).join("")}</ul>`).join("")
        : `<p class="hint" style="margin-top:22px">No lessons yet. Give feedback on a piece and the lasting parts show up here to review.</p>`
    }${
      nDenied
        ? `<p class="hint" style="margin-top:22px">${nDenied} suggested lesson${nDenied === 1 ? "" : "s"} turned down, kept so ${nDenied === 1 ? "it isn't" : "they aren't"} suggested again.</p>`
        : ""
    }`;
}
