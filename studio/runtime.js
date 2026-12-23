/* What the page runs on: a model to ask, a small database, file storage, downloads and an identity. Everything is kept in
   this browser with IndexedDB. The model is sample mode unless server.py is serving the page, in which case prompts go
   to Claude through it. Swap these five for hosted ones and nothing else in the studio changes. */
const Runtime = (() => {
  const live = document.querySelector('meta[name="studio-live"]')?.content === "1";

  // ---- storage ----
  const done = (r) =>
    new Promise((res, rej) => {
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
  const files = new Map(),
    docs = new Map();
  let idb = null;

  const ready = (async () => {
    try {
      const open = indexedDB.open("webinar-studio", 1);
      open.onupgradeneeded = () => {
        open.result.createObjectStore("docs");
        open.result.createObjectStore("files");
      };
      idb = await done(open);
      const tx = idb.transaction(["docs", "files"]),
        [dk, dv, fk, fv] = await Promise.all([
          done(tx.objectStore("docs").getAllKeys()),
          done(tx.objectStore("docs").getAll()),
          done(tx.objectStore("files").getAllKeys()),
          done(tx.objectStore("files").getAll()),
        ]);
      dk.forEach((k, i) => docs.set(k, dv[i]));
      fk.forEach((k, i) => files.set(k, { ...fv[i], url: URL.createObjectURL(fv[i].blob) }));
      sweep();
    } catch (e) {
      idb = null;
      console.warn("Nothing will be kept after this tab closes: this browser has no storage for the page.", e);
    }
    if (!docs.has(`webinars/${SAMPLE_WEBINAR.id}`)) {
      const { id, ...rec } = SAMPLE_WEBINAR;
      await write(`webinars/${id}`, rec);
    }
  })();

  async function put(store, k, v) {
    if (!idb) return;
    const s = idb.transaction(store, "readwrite").objectStore(store);
    try {
      await done(v === undefined ? s.delete(k) : s.put(v, k));
    } catch (e) {
      if (e?.name === "QuotaExceededError")
        throw Object.assign(new Error("this browser's storage is full"), { code: "quota_exceeded" });
      throw e;
    }
  }

  // Renders that no saved piece points to any more. A day's grace covers pieces still being made in another tab.
  function sweep() {
    const used = [...docs.values()].map((d) => JSON.stringify(d)).join("");
    for (const [id, f] of files)
      if (Date.now() - f.at > 864e5 && !used.includes(id)) {
        URL.revokeObjectURL(f.url);
        files.delete(id);
        put("files", id).catch(() => {});
      }
  }

  // ---- database: documents by path, collections by prefix, live queries ----
  const watchers = new Set(),
    parent = (p) => p.slice(0, p.lastIndexOf("/")),
    tabs = "BroadcastChannel" in window ? new BroadcastChannel("webinar-studio") : null;

  function changed(path) {
    for (const w of watchers) if (w.coll === parent(path)) queueMicrotask(w.fire);
  }
  async function write(path, data) {
    const copy = data === undefined ? undefined : JSON.parse(JSON.stringify(data));
    await put("docs", path, copy);
    if (copy === undefined) docs.delete(path);
    else docs.set(path, copy);
    tabs?.postMessage({ path, data: copy });
    changed(path);
  }
  // Pictures come over with the records that name them, so a piece made in one tab opens whole in another.
  if (tabs)
    tabs.onmessage = async ({ data: m }) => {
      await ready;
      if (m.file) {
        files.set(m.file, { ...m.rec, url: URL.createObjectURL(m.rec.blob) });
        return;
      }
      if (m.data === undefined) docs.delete(m.path);
      else docs.set(m.path, m.data);
      changed(m.path);
    };

  const snap = (path) => ({ id: path.slice(path.lastIndexOf("/") + 1), exists: docs.has(path), data: () => docs.get(path) });
  const doc = (path) => ({
    // Read from storage, in case another tab wrote to it a moment ago.
    get: async () => {
      const now = idb && (await done(idb.transaction("docs").objectStore("docs").get(path)));
      if (now) docs.set(path, now);
      else if (idb) docs.delete(path);
      return snap(path);
    },
    set: (data) => write(path, data),
    delete: () => write(path),
    update: async (part) => {
      if (!docs.has(path)) throw Object.assign(new Error("there is no such record"), { code: "invalid_argument" });
      await write(path, { ...docs.get(path), ...part });
    },
  });
  function collection(coll, sort, max = Infinity) {
    const read = () => {
      let paths = [...docs.keys()].filter((p) => parent(p) === coll);
      if (sort)
        paths.sort((a, b) => ((docs.get(b)[sort.by] || 0) - (docs.get(a)[sort.by] || 0)) * (sort.dir === "desc" ? 1 : -1));
      return { docs: paths.slice(0, max).map((p) => ({ ...snap(p), ref: doc(p) })) };
    };
    return {
      orderBy: (by, dir) => collection(coll, { by, dir }, max),
      limit: (n) => collection(coll, sort, n),
      get: async () => read(),
      add: async (data) => {
        const id = uidOf();
        await write(`${coll}/${id}`, data);
        return { id };
      },
      onSnapshot: (cb) => {
        const w = { coll, fire: () => cb(read()) };
        watchers.add(w);
        queueMicrotask(w.fire);
        return () => watchers.delete(w);
      },
    };
  }

  const assets = {
    async upload(blob) {
      const id = "f" + uidOf(),
        rec = { blob, at: Date.now() };
      await put("files", id, rec);
      files.set(id, { ...rec, url: URL.createObjectURL(blob) });
      tabs?.postMessage({ file: id, rec });
      return { id, url: files.get(id).url };
    },
    url: (id) => files.get(id)?.url || "",
  };

  const downloads = {
    async save({ filename, data }) {
      const url = URL.createObjectURL(data instanceof Blob ? data : new Blob([data]));
      Object.assign(document.createElement("a"), { href: url, download: filename }).click();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    },
  };

  const user = {
    id: async () => "local",
    profiles: async (ids) => Object.fromEntries(ids.map((i) => [i, { name: i === "local" ? "You" : "" }])),
  };

  // ---- Claude, through server.py: the prompt goes up, lines of JSON come back as the answer is written ----
  const base64 = async (blob) => {
    const b = new Uint8Array(await blob.arrayBuffer());
    let s = "";
    for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768));
    return btoa(s);
  };
  async function claude(prompt, { modelTier, images, onText, signal } = {}) {
    const res = await fetch("/api/sample", {
      method: "POST",
      signal,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        prompt,
        tier: modelTier || "complex",
        images: await Promise.all(
          (images || []).map(async (b) => ({ media_type: b.type || "image/png", data: await base64(b) })),
        ),
      }),
    });
    if (!res.ok || !res.body) throw { message: `the local server answered ${res.status}` };
    const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
    let text = "",
      buf = "",
      finished = false;
    for (;;) {
      const { value, done: end } = await reader.read();
      buf += value || "";
      const lines = buf.split("\n");
      buf = lines.pop();
      for (const l of lines.filter(Boolean)) {
        const m = JSON.parse(l);
        if (m.error) throw m.error;
        if (m.done) {
          finished = true;
          if (typeof m.full === "string") text = m.full;
        }
        if (m.text) {
          text += m.text;
          onText?.({ text });
        }
      }
      if (end) break;
    }
    if (!finished) throw { message: "the answer was cut off" };
    return { text };
  }
  claude.limits = () => ({ images: true });

  const badge = document.querySelector("#mode");
  if (badge) {
    badge.hidden = false;
    badge.dataset.live = live ? "1" : "0";
    badge.textContent = live ? "Live" : "Sample";
    badge.title = live
      ? "Prompts go to Claude through the server on this computer."
      : "No model is connected. Copy and layouts are prewritten; drawing, checks and exports are real.";
  }

  const PARTS = {
    sample: () => (live ? claude : SampleMode.sampler),
    db: () => ({ doc, collection }),
    assets: () => assets,
    downloads: () => downloads,
    user: () => user,
  };
  return {
    live,
    use: async (name) => {
      if (!PARTS[name]) return null;
      await ready;
      return PARTS[name]();
    },
  };
})();
