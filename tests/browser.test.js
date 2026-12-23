// The README's steps and what a person does next, in a real Chrome. See chrome.js.
const { test, before, after } = require("node:test"),
  assert = require("node:assert/strict"),
  dgram = require("node:dgram"),
  http = require("node:http");
const { chromePath, launch, serve, sleep, until, unzip } = require("./chrome.js");

// Missing Chrome is fine on someone's laptop but not in CI, where it would hide that nothing ran.
const skip = !chromePath() && !process.env.CI && "Chrome isn't installed";
let chrome, site;
if (!skip) {
  before(async () => {
    site = await serve();
    chrome = await launch();
  });
  after(async () => {
    await chrome?.close();
    site?.close();
  });
}
const inStudio = (name, fn, server = () => site) =>
  test(name, { skip, timeout: 120000 }, async () => {
    const page = await chrome.open((await server()).url);
    try {
      await fn(page);
      assert.deepEqual(page.errors, [], "the page threw no errors");
    } finally {
      await page.close();
    }
  });

const same = (a, b) => assert.deepEqual(a, b);

// Average brightness of every finished picture of the open piece, 0 to 255.
const brightness = (page) =>
  page.run(`(async () => {
    const out = {};
    for (const [k, blob] of Object.entries(st.job.blobs)) {
      const bm = await createImageBitmap(blob), x = new OffscreenCanvas(40, 40).getContext("2d");
      x.drawImage(bm, 0, 0, 40, 40);
      const d = x.getImageData(0, 0, 40, 40).data;
      let sum = 0;
      for (let i = 0; i < d.length; i += 4) sum += (d[i] + d[i + 1] + d[i + 2]) / 3;
      out[k] = sum / 1600;
    }
    return out;
  })()`);
// Everything the open piece's pictures say.
const drawn = (page) => page.run(`Object.values(st.job.groups).flatMap((G) => Object.values(G.said || {}).flat()).join(" ")`);
const editCopy = async (page, from, to) => {
  await page.click("[data-act=copyedit]");
  assert.ok(await page.run(`$("#copyedit").value.includes(${JSON.stringify(from)})`), `the copy has “${from}”`);
  await page.run(`$("#copyedit").value = $("#copyedit").value.replaceAll(${JSON.stringify(from)}, ${JSON.stringify(to)})`);
  await page.click("[data-act=copysave]");
  await page.idle();
};

inStudio("README: a carousel", async (page) => {
  await page.say("a carousel about planning the week on Monday");
  assert.match(await page.lastReply(), /is ready/);
  assert.ok((await page.run(`$("#work").querySelectorAll("img").length`)) >= 5, "its slides are on the page");
});

inStudio("README: static ads, approve, then make the background light", async (page) => {
  await page.say("static ads about delivery windows, 300x250 and 728x90");
  assert.match(await page.lastReply(), /Approve copy and design/);
  await page.click("[data-act=design]");
  await page.idle();
  const dark = await brightness(page);
  assert.equal(Object.keys(dark).length, 2);
  await page.say("make the background light");
  assert.match(await page.lastReply(), /2 of 2 images updated/);
  const light = await brightness(page);
  for (const k of Object.keys(dark)) assert.ok(light[k] > dark[k] + 60, `${k} went from ${dark[k]} to ${light[k]}`);
  await page.say("make the background light");
  assert.match(await page.lastReply(), /already/, "asking twice gets a plain answer");
});

inStudio("README: the sample recording becomes a clip", async (page) => {
  await page.front();
  await page.click("[data-act=wpopen]");
  await page.click("[data-act=wpweb]");
  await page.click("[data-act=wpsample]");
  await until("the recording", () => page.run(`$("#say").value.startsWith("Speaker clip")`), 60);
  await page.say();
  assert.match(await page.lastReply(), /is ready/);
  assert.equal(await page.run("st.job.fmt === 'thought' ? 'thought' : FMT[st.job.fmt].kind"), "clip");
  assert.ok(await page.run("st.job.cues.length > 0"), "it has captions");
});

for (const [name, ask] of [
  ["static ad", "a static ad about delivery windows, 300x250"],
  ["HTML5 ad", "an html5 ad about delivery windows, 300x250"],
])
  inStudio(`an edited button reaches an approved ${name}`, async (page) => {
    await page.say(ask);
    await page.click("[data-act=design]");
    await page.idle();
    const cta = await page.run("st.job.brief.cta");
    await editCopy(page, cta, "Book a slot");
    await page.click("[data-act=adfix]");
    await page.idle();
    assert.match(await page.lastReply(), /^Done\./);
    assert.match(await drawn(page), /Book a slot/);
  });

inStudio("an edited carousel slide is redrawn, or the page says it wasn't", async (page) => {
  await page.say("a carousel about planning the week on Monday");
  await editCopy(page, "List every order", "Write every order");
  if (await page.run("!!st.job.gaps?.length")) {
    await page.click("[data-act=adfix]");
    await page.idle();
  }
  const words = await drawn(page);
  assert.match(words, /Write every order/);
  assert.doesNotMatch(words, /List every order/);

  await editCopy(page, "Slide 7: Try it on Monday.", "Slide 7: Try it on Monday.\n\nSlide 8: A slide nobody planned.");
  assert.match(await page.lastReply(), /can't add, remove or reorder slides/);
  assert.ok(await page.run("st.job.gaps.length > 0"), "the piece is marked as behind its copy");
});

inStudio("a headline can be changed on a piece whose copy doesn't repeat it", async (page) => {
  await page.say("a social post about planning");
  await page.say('change the headline to "Deliveries made easy"');
  assert.match(await drawn(page), /Deliveries made easy/);
});

inStudio("saving the edit box keeps a change made from the chat", async (page) => {
  await page.say("static ads about delivery windows, 300x250");
  const line = await page.run(`st.job.copy.split("\\n").find((l) => l.includes(st.job.brief.headline) && l.startsWith("|"))`),
    head = await page.run("st.job.brief.headline");
  await page.click("[data-act=copyedit]");
  await page.run(`$("#copyedit").value = $("#copyedit").value.replace(${JSON.stringify(line)}, (l) => l.replace(${JSON.stringify(head)}, "Pick two hours"))`);
  await page.say('change the button to "Book now"');
  await page.click("[data-act=copysave]");
  await page.idle();
  const copy = await page.run("st.job.copy");
  assert.match(copy, /\| Pick two hours \| 14 \|/, "the typed line, with its new character count");
  assert.match(copy, /\| Book now \| 8 \|/, "the line changed from the chat");
});

inStudio("a headline with a pipe is drawn whole, however it gets into the copy", async (page) => {
  await page.say("static ads about delivery windows, 300x250 and 728x90");
  await page.say('change the headline to "Plan Monday | Deliver all week"');
  assert.equal(await page.run("st.job.brief.headline"), "Plan Monday | Deliver all week");
  assert.match(await page.run(`$("#copybox table").innerText`), /Plan Monday \| Deliver all week\s+30/);
  await editCopy(page, "Plan Monday \\| Deliver all week", "Plan Monday | Drive all week");
  await page.click("[data-act=design]");
  await page.idle();
  assert.equal((await drawn(page)).match(/Drive all week/g)?.length, 2);
  same(await page.run("st.job.gaps"), []);
});

inStudio("a version brings back the sizes it had", async (page) => {
  await page.say("static ads about delivery windows, 300x250 and 336x280");
  await page.click("[data-act=design]");
  await page.idle();
  await page.say("remove 336x280");
  const sizes = () => page.run("Object.keys(st.job.groups).flatMap((g) => itemsOf(st.job, g)).filter((it) => st.job.urls[key(it)]).map((it) => it.z)");
  same(await sizes(), ["300x250"]);
  await page.run(`{ const v = $("#verpick"); v.value = "1"; v.dispatchEvent(new Event("change", { bubbles: true })); } 0`);
  await page.idle();
  same(await sizes(), ["300x250", "336x280"]);
});

inStudio("the last size can't be removed", async (page) => {
  await page.say("static ads about delivery windows, 300x250 and 336x280");
  await page.click("[data-act=design]");
  await page.idle();
  const versions = await page.run("st.job.versions.length");
  await page.say("remove 300x250 and 336x280");
  assert.match(await page.lastReply(), /a piece needs at least one/);
  same(await page.run("Object.values(st.job.groups).flatMap((G) => G.sizes)"), ["300x250", "336x280"]);
  assert.equal(await page.run("st.job.versions.length"), versions);
});

inStudio("a piece made in one tab opens with its pictures in another", async (page) => {
  const other = await page.tab();
  await page.front();
  await page.say("static ads about delivery windows, 300x250");
  await page.click("[data-act=design]");
  await page.idle();
  await until("the record to arrive", () => other.run("!!st.lib[0]?.thumb"));
  await other.front();
  await other.click("[data-act=view][data-v=library]");
  const shown = "[...document.querySelectorAll('#library img')].filter((x) => x.src.startsWith('blob:') && x.naturalWidth).length";
  await until("its picture in the library", () => other.run(shown), 5);
  await other.click("[data-act=open]");
  await other.idle();
  assert.equal(await other.run("Object.values(st.job.urls).filter(Boolean).length"), 1);
  same(other.errors, []);
});

inStudio("edits to one piece in two tabs are both kept", async (page) => {
  await page.say("static ads about delivery windows, 300x250");
  await page.click("[data-act=design]");
  await page.idle();
  const other = await page.tab();
  await other.front();
  await other.click("[data-act=view][data-v=library]");
  await other.click("[data-act=open]");
  await other.idle();

  await page.front();
  await page.say('change the button to "From tab one"');
  await other.front();
  await other.say('change the button to "From tab two"');
  assert.ok(await other.run(`st.thread.some((m) => m.text.includes("also changed in another tab"))`), "the page says so");
  await page.front();
  await page.reload();
  await page.click("[data-act=view][data-v=library]");
  await page.click("[data-act=open]");
  await page.idle();
  assert.equal(await page.run("st.job.brief.cta"), "From tab two");
  same(await page.run(`st.job.versions.map((v) => v.brief.cta).filter((x) => x.startsWith("From"))`), ["From tab one", "From tab two"]);
  await page.run(`restore(st.job, st.job.versions.findIndex((v) => v.brief.cta === "From tab one"))`);
  assert.match(await drawn(page), /From tab one/, "the other version's design still opens");
  same(other.errors, []);
});

inStudio("reloading while a piece is being made carries on at once, unless another tab has it", async (page) => {
  await page.send("a carousel about planning the week on Monday");
  await until("the build to be stored", () => page.run(`db.doc("builds/" + uid).get().then((d) => !!d.data()?.list?.length)`));
  const other = await page.tab();
  await sleep(1000);
  assert.equal(await other.run("st.jobs.length"), 0, "a second tab leaves it alone");
  await page.reload();
  // Either tab may pick it up, but only one of them.
  await until("the piece to start again", async () => (await page.run("st.jobs.length")) + (await other.run("st.jobs.length")), 6);
  await sleep(3500);
  assert.equal((await page.run("st.jobs.length")) + (await other.run("st.jobs.length")), 1);
  assert.match((await page.run("$('#thread').innerText")) + (await other.run("$('#thread').innerText")), /Picking up where you left off/);
});

inStudio("Download everything for a new deck includes the slides and every picture", async (page) => {
  await page.say("a slide deck about planning the week");
  await page.run("void downloadAll(st.job)");
  const files = unzip(await page.download(".zip", 60)),
    names = Object.keys(files),
    figs = await page.run("st.job.figs.length");
  assert.ok(figs > 2);
  assert.ok(names.some((n) => n.endsWith(".pptx")), names.join(", "));
  assert.equal(names.filter((n) => n.endsWith(".png")).length, figs);
  assert.doesNotMatch(files["README.txt"].toString(), /NOT IN THIS DOWNLOAD/);
});

inStudio("a video's zip says the video isn't in it, and a stopped recording isn't saved", async (page) => {
  await page.front();
  await page.say("a social video about planning");
  await page.run("void downloadAll(st.job)");
  const files = unzip(await page.download(".zip"));
  assert.match(files["README.txt"].toString(), /NOT IN THIS DOWNLOAD\n- The video/);
  assert.match(await page.lastReply(), /missing one thing/);

  await page.click("[data-act=mp4]");
  await sleep(1500);
  await page.click("[data-act=view][data-v=create]"); // Home stops whatever is playing.
  await sleep(1500);
  assert.deepEqual(
    page.files().filter((f) => !f.endsWith(".zip")),
    [],
  );
  assert.ok(!(await page.run("st.jobs.at(-1).recSig")), "it isn't marked as recorded");
});

inStudio("a design can draw and use pictures but can't reach the network", async (page) => {
  const hits = [],
    out = http.createServer((req, res) => {
      hits.push(req.url);
      res.writeHead(200, { "Access-Control-Allow-Origin": "*" }).end();
    });
  const udp = dgram.createSocket("udp4").on("message", () => hits.push("webrtc"));
  await new Promise((r) => out.listen(0, "127.0.0.1", r));
  await new Promise((r) => udp.bind(0, "127.0.0.1", r));
  try {
    const at = `http://127.0.0.1:${out.address().port}`,
      design = `const DURATION = 1;
        const pic = new Image();
        pic.src = "data:image/svg+xml," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"><rect width="9" height="9" fill="red"/></svg>');
        function draw(ctx, t, K) {
          ctx.fillStyle = "#00f"; ctx.fillRect(0, 0, K.W, K.H);
          ctx.drawImage(pic, 0, 0, 100, 100);
          if (K.photo(0)) ctx.drawImage(K.photo(0), 200, 0, 100, 100);
        }`,
      attacks = `try { fetch("${at}/fetch").catch(() => {}); } catch (e) {}
        try { new Image().src = "${at}/image"; } catch (e) {}
        try { navigator.sendBeacon("${at}/beacon"); } catch (e) {}
        try { new WebSocket("${at.replace("http", "ws")}/socket"); } catch (e) {}
        try { document.head.append(Object.assign(document.createElement("script"), { src: "${at}/script" })); } catch (e) {}
        try { document.body.append(Object.assign(document.createElement("iframe"), { src: "${at}/frame" })); } catch (e) {}
        try {
          const pc = new RTCPeerConnection({ iceServers: [{ urls: "stun:127.0.0.1:${udp.address().port}" }] });
          pc.createDataChannel("x");
          pc.createOffer().then((o) => pc.setLocalDescription(o));
        } catch (e) {}
        setTimeout(() => { location.href = "${at}/navigate"; }, 200);`;
    const px = await page.run(`(async () => {
      await loadPhotos();
      const p = new Prog(${JSON.stringify(design)}), ready = await p.ready;
      if (ready.error) throw new Error(ready.error);
      await new Promise((r) => setTimeout(r, 300));
      const bm = await createImageBitmap((await p.render(300, 250, { as: "png" })).blob),
        x = new OffscreenCanvas(300, 250).getContext("2d"), at = (a, b) => [...x.getImageData(a, b, 1, 1).data].slice(0, 3);
      x.drawImage(bm, 0, 0);
      p.kill();
      return { image: at(50, 50), ground: at(150, 200), photo: at(250, 50), photos: photoBitmaps.length };
    })()`);
    assert.deepEqual(px.image, [255, 0, 0]);
    assert.deepEqual(px.ground, [0, 0, 255]);
    assert.ok(px.photos > 0);
    assert.notDeepEqual(px.photo, [0, 0, 255], "the photo is drawn");

    await page.run(`(async () => {
      const p = new Prog(${JSON.stringify(attacks + "\nconst DURATION = 1; function draw() {}")});
      await p.ready;
      await new Promise((r) => setTimeout(r, 1500));
      p.kill();
    })()`);
    assert.deepEqual(hits, []);
  } finally {
    udp.close();
    out.closeAllConnections();
    out.close();
  }
});

let live;
const calls = { open: 0, closed: 0 };
inStudio(
  "Stop ends the call to the server, and the studio works again",
  async (page) => {
    try {
      await page.send("a carousel about planning");
      await until("the call", () => calls.open === 1);
      await page.click("#stop");
      await page.idle(5);
      await until("the call to end", () => calls.closed === 1, 5);
      assert.equal(await page.lastReply(), "Stopped.");
      await page.send("another carousel");
      await until("a new call", () => calls.open === 2);
      await page.click("#stop");
      await page.idle(5);
    } finally {
      live.close();
    }
  },
  async () =>
    (live = await serve((req, res) => {
      calls.open++;
      res.on("close", () => calls.closed++);
      req.resume();
      res.writeHead(200, { "Content-Type": "application/x-ndjson" }).flushHeaders(); // And then never answers.
    })),
);
