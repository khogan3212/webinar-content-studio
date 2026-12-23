/* Comparing two versions of a text, line by line or word by word: what changed, where a phrase moved to, and how to
   combine two people's edits. */

// The changes that turn list a into list b: items a[at..end) become `items`. Uses the longest common subsequence.
function listChanges(a, b) {
  let from = 0,
    aEnd = a.length,
    bEnd = b.length;
  while (from < aEnd && from < bEnd && a[from] === b[from]) from++;
  while (aEnd > from && bEnd > from && a[aEnd - 1] === b[bEnd - 1]) {
    aEnd--;
    bEnd--;
  }
  const n = aEnd - from,
    m = bEnd - from,
    same = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1));
  for (let i = n - 1; i >= 0; i--)
    for (let j = m - 1; j >= 0; j--)
      same[i][j] = a[from + i] === b[from + j] ? same[i + 1][j + 1] + 1 : Math.max(same[i + 1][j], same[i][j + 1]);

  const out = [];
  let i = 0,
    j = 0;
  while (i < n || j < m) {
    if (i < n && j < m && a[from + i] === b[from + j]) {
      i++;
      j++;
      continue;
    }
    const at = i,
      to = j;
    while ((i < n || j < m) && !(i < n && j < m && a[from + i] === b[from + j])) {
      if (j < m && (i === n || same[i][j + 1] >= same[i + 1][j])) j++;
      else i++;
    }
    out.push({ at: from + at, end: from + i, to: from + to, items: b.slice(from + to, from + j) });
  }
  return out;
}

// The same, but a run of changed lines that kept its length counts as one change per line.
const lineChanges = (a, b) =>
  listChanges(a.split("\n"), b.split("\n")).flatMap((c) =>
    c.end - c.at === c.items.length ? c.items.map((x, k) => ({ at: c.at + k, end: c.at + k + 1, items: [x] })) : [c],
  );

// Two edits of the same text as one, or null when both changed the same line.
function mergeEdits(base, mine, theirs) {
  const A = lineChanges(base, mine),
    B = lineChanges(base, theirs),
    alike = (x, y) => x.at === y.at && x.end === y.end && x.items.join("\n") === y.items.join("\n"),
    clash = (x, y) => (x.at < y.end && y.at < x.end) || (x.at === y.at && (x.at === x.end) === (y.at === y.end));
  if (A.some((x) => B.some((y) => clash(x, y) && !alike(x, y)))) return null;
  const out = base.split("\n");
  [...A, ...B.filter((y) => !A.some((x) => alike(x, y)))]
    .sort((x, y) => y.at - x.at || y.end - x.end)
    .forEach((c) => out.splice(c.at, c.end - c.at, ...c.items));
  return out.join("\n");
}

const wordsAndMarks = (s) => s.match(/[\p{L}\p{N}'’%$-]+|\s+|[^\s]/gu) || [];

// What a phrase inside one line became when the line was edited, or null when the edit runs across the phrase's edge.
function phraseNow(was, now, phrase) {
  const at = was.indexOf(phrase),
    a = wordsAndMarks(was),
    b = wordsAndMarks(now);
  if (at < 0) return null;
  let start = -1,
    end = -1,
    pos = 0;
  a.forEach((w, i) => {
    if (pos === at) start = i;
    pos += w.length;
    if (pos === at + phrase.length) end = i + 1;
  });
  if (start < 0 || end < 0) return null;
  let from = start,
    to = end;
  for (const c of listChanges(a, b)) {
    const grew = c.items.length - (c.end - c.at);
    if (c.end < start || (c.end === start && c.at < start)) {
      from += grew;
      to += grew;
    } else if (c.at >= start && c.end <= end) to += grew;
    else if (c.at < end) return null;
  }
  return b.slice(from, to).join("").trim();
}
