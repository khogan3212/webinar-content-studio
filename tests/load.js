// Loads the studio's own files into one scope, the way the page does, so the logic can be tested without a browser.
const vm = require("node:vm"),
  fs = require("node:fs"),
  path = require("node:path");
const ROOT = path.join(__dirname, ".."),
  STUDIO = path.join(ROOT, "studio");

exports.studio = () => {
  const none = () => null,
    page = {
      querySelector: none,
      querySelectorAll: () => [],
      getElementById: none,
      addEventListener() {},
      createElement: () => ({ style: {} }),
    };
  const ctx = vm.createContext({
    console,
    setTimeout,
    clearTimeout,
    setInterval: none,
    URL,
    AbortController,
    Blob,
    TextEncoder,
    structuredClone,
    queueMicrotask,
    document: page,
    addEventListener() {},
  });
  ctx.window = ctx;
  const html = fs.readFileSync(path.join(STUDIO, "index.html"), "utf8");
  for (const [, name] of html.matchAll(/src="([a-z-]+\.js)"/g))
    if (!["runtime.js", "events.js"].includes(name))
      vm.runInContext(fs.readFileSync(path.join(STUDIO, name), "utf8"), ctx, { filename: name });
  // Top-level const and let aren't properties of the context, so read them by running an expression.
  return (expr) => vm.runInContext(expr, ctx);
};
exports.read = (p) => fs.readFileSync(path.join(ROOT, p), "utf8");
