/* The component library and the picture library, and what a design program may call. */

function allComps() {
  const m = new Map();
  for (const c of SEEDS) m.set(c.name, c);
  for (const c of [...st.comps].reverse())
    if (c.name && c.code) {
      const b = m.get(c.name);
      m.set(
        c.name,
        !b ? c : b.builtAt && (c.editedAt || c.at || 0) < b.builtAt ? newer(c, b) : { ...c, sample: c.sample ?? b.sample },
      );
    }
  return [...m.values()];
}

function newer(c, b) {
  return {
    ...c,
    code: b.code,
    desc: b.desc,
    opts: b.opts,
    sample: b.sample,
    builtAt: b.builtAt,
    versions: [
      ...compVersions(c),
      { code: b.code, desc: b.desc, opts: b.opts, note: "Updated with the shared library", at: b.builtAt, by: null },
    ].slice(-20),
  };
}

const usedComps = (code) => [...new Set([...String(code).matchAll(/K\.lib\.([A-Za-z_$][\w$]*)/g)].map((m) => m[1]))];

function compClosure(code) {
  const all = new Map(allComps().map((c) => [c.name, c])),
    out = new Map(),
    q = usedComps(code);
  while (q.length) {
    const n = q.shift();
    if (out.has(n) || !all.has(n)) continue;
    out.set(n, all.get(n));
    q.push(...usedComps(all.get(n).code));
  }
  return [...out.values()];
}

function compCatalog(only) {
  const list = allComps()
    .filter((c) => !only || only.includes(c.name))
    .sort((a, b) => (b.seed ? 0 : 1) - (a.seed ? 0 : 1) || (b.uses || 0) - (a.uses || 0));
  return list
    .map((c) => `- K.lib.${c.name}({${c.opts}}) [${c.kind || "part"}${c.seed ? "" : ", made here"}]: ${c.desc}`)
    .join("\n");
}

async function countUses(code) {
  if (!db) return;
  for (const n of usedComps(code)) {
    const c = st.comps.find((x) => x.name === n && x.id);
    if (!c) continue;
    try {
      await db.doc(`components/${c.id}`).update({ uses: (c.uses || 0) + 1, lastUsed: Date.now() });
    } catch (e) {
      console.warn("Couldn't count a component's use:", e);
    }
  }
}

async function harvest(job, g, hint = "") {
  const G = job.groups[g];
  job.harvestedCodes ||= [];
  if (!G?.code || !db || (!hint && job.harvestedCodes.includes(G.code))) return;
  job.harvestedCodes.push(G.code);
  const s = step(job, "Looking for new components to add to the library");
  try {
    const have = allComps().map((c) => c.name);
    const text = await ask(
      `You keep Northwind's Webinar Studio component library: reusable canvas parts that designs call as K.lib.name(o).
A design just shipped. Find the parts of it that are genuinely new and reusable in other designs (a motif, a diagram, an illustration, a UI widget, a transition, a texture, a type treatment) and are NOT already covered by the library.

# THE LIBRARY ALREADY HAS
${compCatalog()}

# THE SHIPPED PROGRAM (${FMT[job.fmt].label}: ${G.concept || job.title})
\`\`\`js
${G.code}
\`\`\`

# HOW A COMPONENT IS WRITTEN
function(ctx, K, o){ ... } where o carries everything it needs: o.x, o.y, o.w, o.h for its box (default to sensible values derived from K.W, K.H, K.M), o.start (seconds) for when its entrance begins, colours as options defaulting to K.C values, any words as options (never hard-code the design's copy). It animates itself with K.at, K.ease and K.t, draws only inside its box, saves and restores ctx state, and may call other K.lib parts. No globals, no top-level helpers outside the function, no Math.random (use K.rnd(seed)).

Answer with one \`\`\`json block: {"components":[{"name":"camelCaseName (not one of: ${have.join(", ")})","kind":"motif|diagram|illustration|ui|chart|texture|type|motion|layout|background","desc":"one sentence: what it draws and when to use it","opts":"its options with defaults, short","sample":"a JS object expression (it may use K and ink, where ink is the readable text colour for the preview background) giving options that show the part off in a library preview, e.g. {text:'Plan Monday, deliver all week', color:ink}","code":"function(ctx, K, o){ ... }"}]}
${
  hint
    ? `The teammate asked for this: "${hint}". Extract what they point to, even if it overlaps the library a little (give it a distinct name).\n`
    : ""
}Return 0 to 3 components. Return {"components":[]} if nothing is new enough to be worth keeping.`,
      { tier: "default", task: "harvest" },
    );
    const jf = lastFence(text, ["json"]),
      v = (jf && parseJSON(jf.body)) || {},
      keep = [];
    for (const c of (v.components || []).slice(0, 3)) {
      if (
        !c ||
        !/^[A-Za-z_$][\w$]{2,40}$/.test(c.name || "") ||
        have.includes(c.name) ||
        !/^\s*function\s*\(/.test(c.code || "") ||
        String(c.code).length > 12000
      )
        continue;
      if (await testComp(c)) keep.push(c);
    }
    for (const c of keep) {
      const doc = {
        name: c.name,
        kind: String(c.kind || "part").slice(0, 20),
        desc: String(c.desc || "").slice(0, 300),
        opts: String(c.opts || "").slice(0, 300),
        code: c.code,
        sample: String(c.sample || "").slice(0, 600),
        uses: 1,
        by: uid || null,
        from: (job.title || "").slice(0, 120),
        fmt: job.fmt,
        at: Date.now(),
      };
      try {
        await db.collection("components").add(doc);
      } catch (e) {
        toast(`${doc.name} works in this tab, but it didn't save to the library: ${sampleErr(e)}`);
      }
    }
    done(
      s,
      "done",
      keep.length
        ? `Added ${keep.map((c) => c.name).join(", ")} to the component library`
        : "No new components this time (the library already covers this design)",
    );
    return keep;
  } catch (e) {
    done(s, "fail", "Couldn't update the component library: " + sampleErr(e));
    return [];
  }
}

async function buildComponent(desc) {
  if (!db) {
    say("ai", "The component library isn't available in this browser.");
    return;
  }
  st.talking = true;
  drawThread();
  try {
    const have = allComps().map((c) => c.name);
    const text = await ask(
      `You keep Northwind's Webinar Studio component library: reusable, animated canvas parts that designs call as K.lib.name(o).
A teammate asked for a new component: "${desc}"

# THE LIBRARY ALREADY HAS
${compCatalog()}

${kitDoc()}

# HOW A COMPONENT IS WRITTEN
function(ctx, K, o){ ... } where o carries everything it needs: o.x, o.y, o.w, o.h for its box (default to sensible values from K.W, K.H, K.M), o.start (seconds) for its entrance, colours as options defaulting to K.C values, any words as options. It animates itself with K.at, K.ease and K.t, stays inside its box, saves and restores ctx state, and may call other K.lib parts. Make it on-brand and good enough to ship, and give it options that let it look different each time it's used.

Answer with one \`\`\`json block: {"name":"camelCaseName (not one of: ${have.join(", ")})","kind":"motif|diagram|illustration|ui|chart|texture|type|motion|layout|background","desc":"one sentence: what it draws and when to use it","opts":"its options with defaults, short","sample":"a JS object expression (it may use K and ink, where ink is the readable text colour for the preview background) giving options that show the part off in a library preview, e.g. {text:'Plan Monday, deliver all week', color:ink}","code":"function(ctx, K, o){ ... }","reply":"one friendly sentence telling them what you built and how designs will use it"}`,
      { tier: "default", task: "component" },
    );
    const jf = lastFence(text, ["json"]),
      c = (jf && parseJSON(jf.body)) || {};
    if (!/^[A-Za-z_$][\w$]{2,40}$/.test(c.name || "") || have.includes(c.name) || !/^\s*function\s*\(/.test(c.code || ""))
      throw { message: "I couldn't write a clean component for that. Could you describe it another way?" };
    if (!(await testComp(c)))
      throw { message: "The component I wrote didn't render cleanly, so I didn't add it. Try describing it differently?" };
    await db.collection("components").add({
      name: c.name,
      kind: String(c.kind || "part").slice(0, 20),
      desc: String(c.desc || "").slice(0, 300),
      opts: String(c.opts || "").slice(0, 300),
      code: c.code,
      sample: String(c.sample || "").slice(0, 600),
      uses: 0,
      by: uid || null,
      from: "a teammate's request",
      at: Date.now(),
    });
    st.talking = false;
    say(
      "ai",
      `${c.reply || `Built ${c.name}.`} It's in the component library as K.lib.${c.name}, so every new design can use it.`,
    );
  } catch (e) {
    st.talking = false;
    say("ai", e?.message || sampleErr(e));
  }
}

async function testComp(c) {
  const prog = `const DURATION = 3;\nfunction draw(ctx, t, K){ ctx.fillStyle = K.C.pine; ctx.fillRect(0, 0, K.W, K.H); K.lib[${JSON.stringify(c.name)}]({}); }`;
  let p = null;
  try {
    p = await loadProg(prog, [...allComps(), { name: c.name, code: c.code }]);
    for (const [W, H] of [
      [1080, 1080],
      [300, 250],
      [1920, 1080],
    ])
      for (const t of [0.6, 3]) await p.render(W, H, { as: "bitmap", t }).then((r) => r.bitmap?.close?.());
    return true;
  } catch {
    return false;
  } finally {
    p?.kill();
  }
}

function allPhotos() {
  return [...BRAND.photos.map((p) => ({ ...p, url: p.url })), ...st.uploads];
}

async function loadPhotos() {
  const list = allPhotos();
  for (let i = photoBitmaps.length; i < list.length; i++) {
    try {
      const im = new Image();
      im.src = list[i].url;
      await im.decode();
      photoBitmaps[i] = await createImageBitmap(im);
    } catch {
      photoBitmaps[i] = null;
    }
  }
}
