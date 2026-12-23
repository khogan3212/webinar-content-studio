// Drives an installed Chrome over its debugging protocol, and serves the studio to it. Nothing to install.
const { spawn } = require("node:child_process"),
  fs = require("node:fs"),
  http = require("node:http"),
  os = require("node:os"),
  path = require("node:path");
const STUDIO = path.join(__dirname, "..", "studio");

exports.chromePath = () =>
  [
    process.env.CHROME_PATH,
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/usr/bin/google-chrome",
    "/usr/bin/google-chrome-stable",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
    `${process.env.PROGRAMFILES}\\Google\\Chrome\\Application\\chrome.exe`,
  ].find((p) => p && fs.existsSync(p));

const sleep = (exports.sleep = (ms) => new Promise((r) => setTimeout(r, ms)));

// Chrome's helper processes can keep writing for a moment after it exits. A leftover temporary folder is not a failure.
const removeProfile = async (dir) => {
  for (let i = 0; i < 20; i++) {
    try {
      return fs.rmSync(dir, { recursive: true, force: true });
    } catch {
      await new Promise((r) => setTimeout(r, 250));
    }
  }
};

const until = (exports.until = async (what, check, seconds = 30) => {
  const end = Date.now() + seconds * 1000;
  for (;;) {
    const v = await check();
    if (v) return v;
    if (Date.now() > end) throw new Error(`Waited ${seconds}s for ${what}`);
    await sleep(100);
  }
});

// Serves studio/ the way a static host would. With `sample`, the page is in live mode and that function answers its prompts.
exports.serve = async (sample) => {
  const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css" };
  const server = http.createServer((req, res) => {
    if (req.method === "POST") return sample(req, res);
    const file = path.join(STUDIO, path.normalize(new URL(req.url, "http://x").pathname).replace(/[\\/]$/, "/index.html"));
    if (!file.startsWith(STUDIO) || !fs.existsSync(file)) return res.writeHead(404).end();
    let body = fs.readFileSync(file);
    if (sample && file.endsWith("index.html"))
      body = body.toString().replace('name="studio-live" content="0"', 'name="studio-live" content="1"');
    res.writeHead(200, { "Content-Type": types[path.extname(file)] || "application/octet-stream" }).end(body);
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  return {
    url: `http://127.0.0.1:${server.address().port}/`,
    close: () => {
      server.closeAllConnections();
      server.close();
    },
  };
};

exports.launch = async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "studio-test-")),
    proc = spawn(
      exports.chromePath(),
      [
        "--headless=new",
        "--remote-debugging-port=0",
        `--user-data-dir=${path.join(dir, "profile")}`,
        "--window-size=1400,1000",
        "--no-first-run",
        "--disable-background-networking",
        "--disable-component-update",
        "--disable-extensions",
        "--autoplay-policy=no-user-gesture-required",
        ...(process.env.CI ? ["--no-sandbox"] : []), // Hosted runners don't allow Chrome's own sandbox.
        "about:blank",
      ],
      { stdio: ["ignore", "ignore", "pipe"] },
    );
  process.on("exit", () => proc.kill()); // Even when a test run is cut short.
  const address = await new Promise((yes, no) => {
    let said = "";
    proc.stderr.on("data", (d) => {
      said += d;
      const m = said.match(/DevTools listening on (ws:\S+)/);
      if (m) yes(m[1]);
    });
    proc.on("error", no);
    proc.on("exit", () => no(new Error(`Chrome didn't start: ${said.slice(-500)}`)));
  });
  const ws = new WebSocket(address),
    waiting = new Map(),
    pages = new Map();
  await new Promise((yes, no) => ((ws.onopen = yes), (ws.onerror = no)));
  let last = 0;
  const send = (method, params = {}, sessionId) =>
    new Promise((yes, no) => {
      waiting.set(++last, { yes, no, method });
      ws.send(JSON.stringify({ id: last, method, params, sessionId }));
    });
  ws.onmessage = ({ data }) => {
    const m = JSON.parse(data);
    if (!m.id) return pages.get(m.sessionId)?.(m);
    const w = waiting.get(m.id);
    waiting.delete(m.id);
    if (m.error) w.no(new Error(`${w.method}: ${m.error.message}`));
    else w.yes(m.result);
  };

  // A page with its own storage and downloads folder, or another tab beside one.
  const open = async (url, beside) => {
    const browserContextId = beside || (await send("Target.createBrowserContext")).browserContextId,
      { targetId } = await send("Target.createTarget", { url: "about:blank", browserContextId }),
      { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true }),
      downloads = fs.mkdtempSync(path.join(dir, "downloads-")),
      errors = [],
      call = (method, params) => send(method, params, sessionId);
    pages.set(sessionId, (m) => {
      if (m.method === "Runtime.exceptionThrown") {
        const x = m.params.exceptionDetails;
        errors.push(x.exception?.description || x.text);
      }
      if (m.method === "Page.javascriptDialogOpening") call("Page.handleJavaScriptDialog", { accept: true });
    });
    await call("Runtime.enable");
    await call("Page.enable");
    await send("Browser.setDownloadBehavior", { behavior: "allow", downloadPath: downloads, browserContextId });
    await call("Page.navigate", { url });

    // Runs an expression in the page. The studio's scripts share one scope, so it can name anything they declare.
    const run = async (expression) => {
      const r = await call("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true, userGesture: true });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
      return r.result.value;
    };
    const ready = () => until("the studio to start", () => run(`document.readyState === "complete" && !$("#go")?.disabled`).catch(() => 0)),
      // The studio is briefly idle between two steps of one request, so it has to stay that way.
      idle = async (seconds = 40) => {
        let quiet = 0;
        await until(
          "the studio to finish",
          async () => (quiet = (await run("!running && !isBusy() && !st.queue.length")) ? quiet + 1 : 0) >= 5,
          seconds,
        );
      },
      click = async (selector) => {
        await until(selector, () => run(`!!document.querySelector(${JSON.stringify(selector)})`), 10);
        await run(`document.querySelector(${JSON.stringify(selector)}).click()`);
      },
      send_ = async (text) => {
        if (text != null) await run(`$("#say").value = ${JSON.stringify(text)}`);
        await click("#go");
      };
    await ready();
    // Count the messages being answered, to know when one is done with.
    const count = () => run(`{
      window.running = 0;
      const answer = converse;
      converse = async (...a) => {
        running++;
        try {
          return await answer(...a);
        } finally {
          running--;
        }
      };
    } 0`);
    await count();
    return {
      run,
      ready,
      idle,
      click,
      errors,
      send: send_,
      say: async (text) => {
        await send_(text);
        await idle();
      },
      tab: () => open(url, browserContextId),
      reload: async () => {
        await call("Page.reload");
        await until("the old page to go", () => run("typeof running === 'undefined'").catch(() => 0));
        await ready();
        await count();
      },
      front: () => call("Page.bringToFront"),
      lastReply: () => run(`st.thread.filter((m) => m.who === "ai").at(-1)?.text || ""`),
      files: () => fs.readdirSync(downloads).filter((f) => !f.endsWith(".crdownload")),
      download: async (end, seconds = 30) => {
        const find = () => fs.readdirSync(downloads).find((f) => f.endsWith(end));
        return fs.readFileSync(path.join(downloads, await until(`a ${end} download`, find, seconds)));
      },
      close: () => send("Target.disposeBrowserContext", { browserContextId }),
    };
  };
  const close = async () => {
    const gone = new Promise((r) => proc.on("exit", r));
    proc.kill();
    await gone;
    await removeProfile(dir);
  };
  return { open, close };
};

// The files in one of the studio's zips, which it stores uncompressed.
exports.unzip = (buf) => {
  const files = {};
  for (let at = 0; buf.readUInt32LE(at) === 0x04034b50; ) {
    const size = buf.readUInt32LE(at + 18),
      n = buf.readUInt16LE(at + 26),
      from = at + 30 + n + buf.readUInt16LE(at + 28);
    files[buf.toString("utf8", at + 30, at + 30 + n)] = buf.subarray(from, from + size);
    at = from + size;
  }
  return files;
};
