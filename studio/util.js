/* Small helpers: downloads, names, errors in plain words and Markdown. */

const $ = (s, r = document) => r.querySelector(s);

const esc = (s) =>
  String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const uidOf = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

// A cell of a Markdown table can hold a pipe only as \|, so words are escaped on the way in and read back the same way.
const toCell = (x) => String(x ?? "").replace(/\\?\|/g, "\\|"),
  mdCells = (row) =>
    row
      .trim()
      .replace(/^\||(?<!\\)\|$/g, "")
      .split(/(?<!\\)\|/)
      .map((c) => c.replace(/\\\|/g, "|").trim()),
  isRule = (row) => /^\s*\|[\s:|-]+\|?\s*$/.test(row);

// Runs one thing at a time across every tab, where the browser can.
const withLock = (name, fn) => (globalThis.navigator?.locks ? navigator.locks.request(name, fn) : fn());

const thaw = (o) => {
  try {
    return structuredClone(o);
  } catch {
    return JSON.parse(JSON.stringify(o));
  }
};

function toast(t) {
  const d = document.createElement("div");
  d.className = "toast";
  d.textContent = t;
  document.body.appendChild(d);
  setTimeout(() => d.remove(), 4200);
}

async function save(name, blob) {
  if (!dl) return toast("Downloads aren't ready yet. Try again in a moment.");
  try {
    await dl.save({ filename: name, data: blob });
  } catch (e) {
    if (e?.code !== "cancelled" && e?.name !== "AbortError") toast("The download didn't go through.");
  }
}

const slug = (s) =>
  String(s || "northwind")
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-/, "")
    .slice(0, 48)
    .replace(/-$/, "") || "northwind";

// The file name for one picture of a piece: its title, then the slide or cover it is, then the size.
const fileBase = (job, it) => `${slug(job.title)}-${it.label.replace(/[^\w]+/g, "-").toLowerCase()}`;

const OWN_ERR = ["words", "notmade", "revise"],
  STOP_CODES = [
    "not_granted",
    "rate_limited",
    "refused",
    "cancelled",
    "sampling_disabled",
    "not_declared",
    "capability_disabled",
    "prompt_too_large",
  ];

const ownErr = (msg, code) => Object.assign(new Error(msg), { code });

async function askTwice(p, o, ok = () => true) {
  let last;
  for (let n = 0; n < 2; n++) {
    try {
      const out = await ask(p, o);
      if (ok(out)) return out;
      last = out;
    } catch (e) {
      if (STOP_CODES.includes(e?.code) || n) throw e;
    }
  }
  return last;
}

function sampleErr(e) {
  switch (e && e.code) {
    case "words":
    case "notmade":
    case "revise":
      return e.message;
    case "not_granted":
    case "sampling_disabled":
    case "not_declared":
    case "capability_disabled":
      return "Claude isn't connected. Start server.py, open the address it prints, then try again.";
    case "rate_limited":
      return "The Claude API is limiting requests right now. Wait a minute, then try again.";
    case "prompt_too_large":
      return "That's too much text for one request. Shorten the source material and try again.";
    case "refused":
      return "Claude declined this request. Adjust the brief and try again.";
    case "cancelled":
      return "Stopped.";
    case "needs_claude":
      return e.message;
    default:
      return e && e.message
        ? "Claude didn't finish: " + String(e.message).slice(0, 160)
        : "Claude didn't finish. Try again in a moment.";
  }
}

async function pool(items, n, fn) {
  const out = [];
  let i = 0;
  await Promise.all(
    Array.from({ length: Math.min(n, items.length) }, async () => {
      while (i < items.length) {
        const k = i++;
        out[k] = await fn(items[k], k);
      }
    }),
  );
  return out;
}

function lastFence(text, langs) {
  const re = /```([a-zA-Z]*)[ \t]*\n([\s\S]*?)```/g;
  let m,
    hit = null;
  while ((m = re.exec(text)))
    if (langs.includes(m[1].toLowerCase())) hit = { body: m[2], index: m.index, end: m.index + m[0].length };
  return hit;
}

function parseJSON(s) {
  try {
    return JSON.parse(s);
  } catch {
    try {
      return JSON.parse(String(s).replace(/,\s*([}\]])/g, "$1"));
    } catch {
      return null;
    }
  }
}

function inline(s) {
  return esc(s)
    .replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>")
    .replace(/(^|[^*])\*([^*\n]+)\*/g, "$1<i>$2</i>")
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\[VERIFY[^\]]*\]|\[LINK\]/g, (m) => `<mark>${m}</mark>`)
    .replace(/\[([^\]]+)\]\((https:\/\/[^)\s]+)\)/g, '<a href="$2">$1</a>');
}

function md(src, visHtml) {
  const L = String(src || "")
      .replace(/\r/g, "")
      .split("\n"),
    out = [];
  let i = 0,
    vis = 0;
  while (i < L.length) {
    const l = L[i];
    if (/^```/.test(l)) {
      const b = [];
      i++;
      while (i < L.length && !/^```/.test(L[i])) b.push(L[i++]);
      i++;
      out.push(`<pre><code>${esc(b.join("\n"))}</code></pre>`);
      continue;
    }
    if (/^\s*\|/.test(l)) {
      const rows = [];
      while (i < L.length && /^\s*\|/.test(L[i])) rows.push(L[i++]);
      const cells = mdCells,
        body = rows.filter((r) => !isRule(r));
      out.push(
        `<table><thead><tr>${cells(body[0] || "")
          .map((c) => `<th>${inline(c)}</th>`)
          .join("")}</tr></thead><tbody>${body
          .slice(1)
          .map(
            (r) =>
              `<tr>${cells(r)
                .map((c) => `<td>${inline(c)}</td>`)
                .join("")}</tr>`,
          )
          .join("")}</tbody></table>`,
      );
      continue;
    }
    let m;
    if ((m = l.match(/^(#{1,4})\s+(.*)$/))) {
      const n = m[1].length;
      out.push(`<h${n}>${inline(m[2])}</h${n}>`);
      i++;
      continue;
    }
    if ((m = l.match(/^\s*(?:\*\*)?VISUAL:(?:\*\*)?\s*(.+)$/i))) {
      out.push(visHtml ? visHtml(vis++, m[1]) : `<div class="vis"><b>Visual:</b> ${inline(m[1])}</div>`);
      i++;
      continue;
    }
    if ((m = l.match(/^\s*(?:\*\*)?PLATFORM:(?:\*\*)?\s*(.+)$/i))) {
      out.push(`<div class="plat">${inline(m[1])}</div>`);
      i++;
      continue;
    }
    if (/^\s*>/.test(l)) {
      const b = [];
      while (i < L.length && /^\s*>/.test(L[i])) b.push(L[i++].replace(/^\s*>\s?/, ""));
      out.push(`<blockquote>${inline(b.join(" "))}</blockquote>`);
      continue;
    }
    if (/^\s*([-*]|\d+\.)\s+/.test(l)) {
      const ord = /^\s*\d+\./.test(l),
        b = [];
      while (i < L.length && /^\s*([-*]|\d+\.)\s+/.test(L[i])) b.push(L[i++].replace(/^\s*([-*]|\d+\.)\s+/, ""));
      out.push(
        `<${ord ? "ol" : "ul"}>${b.map((x) => `<li>${inline(x.replace(/^\[ \]\s*/, "☐ ").replace(/^\[x\]\s*/i, "☑ "))}</li>`).join("")}</${ord ? "ol" : "ul"}>`,
      );
      continue;
    }
    if (!l.trim()) {
      i++;
      continue;
    }
    const b = [];
    while (
      i < L.length &&
      L[i].trim() &&
      !/^(#{1,4}\s|```|\s*\||\s*>|\s*([-*]|\d+\.)\s+)/.test(L[i]) &&
      !/^\s*(\*\*)?(VISUAL|PLATFORM):/i.test(L[i])
    )
      b.push(L[i++]);
    if (b.length) out.push(`<p>${inline(b.join(" "))}</p>`);
    else i++;
  }
  return out.join("\n");
}
