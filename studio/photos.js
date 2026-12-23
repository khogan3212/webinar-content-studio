/* The picture library the prompts can choose from. A real brand kit would list photographs here; these three are flat
   scenes drawn for this project. Each needs a url and a plain description, because Claude picks by the description. */
BRAND.photos = (() => {
  const C = BRAND.colors,
    svg = (inner) =>
      "data:image/svg+xml;charset=utf-8," +
      encodeURIComponent(
        `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="900" viewBox="0 0 1200 900">${inner}</svg>`,
      ),
    rect = (x, y, w, h, fill, r = 0) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}"/>`,
    dot = (x, y, r, fill) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"/>`,
    wheel = (x, y, r) => dot(x, y, r, C.ink) + dot(x, y, r * 0.45, C.mist);

  const shop =
    rect(0, 0, 1200, 900, "#E9EFE6") +
    rect(0, 700, 1200, 200, C.mist) +
    rect(180, 170, 840, 530, C.pine, 10) +
    Array.from(
      { length: 7 },
      (_, i) => `<path d="M${180 + i * 120} 250h120v50a60 60 0 0 1-120 0z" fill="${i % 2 ? C.chalk : C.fern}"/>`,
    ).join("") +
    rect(240, 390, 400, 250, "#CFE3D6", 8) +
    rect(710, 390, 210, 310, C.forest, 8) +
    rect(740, 420, 150, 150, "#CFE3D6", 6) +
    dot(735, 610, 9, C.apricot) +
    rect(280, 560, 90, 80, C.apricot, 6) +
    rect(390, 520, 110, 120, C.leaf, 6) +
    rect(520, 580, 80, 60, C.lilac, 6);

  const van =
    rect(0, 0, 1200, 900, "#DCE9E1") +
    `<path d="M0 560L170 420 330 540 520 380 760 560 960 440 1200 580V900H0z" fill="${C.fern}" opacity=".55"/>` +
    rect(0, 640, 1200, 260, "#5B6B64") +
    Array.from({ length: 6 }, (_, i) => rect(40 + i * 210, 765, 110, 12, C.chalk, 6)).join("") +
    `<path d="M300 330h400a16 16 0 0 1 16 16v290H284V346a16 16 0 0 1 16-16z" fill="${C.chalk}"/>` +
    `<path d="M716 420h110a30 30 0 0 1 27 17l62 120a30 30 0 0 1 3 13v66H716z" fill="${C.pine}"/>` +
    `<path d="M744 452h74l50 96H744z" fill="#CFE3D6"/>` +
    rect(330, 440, 260, 26, C.apricot, 13) +
    rect(330, 490, 170, 18, C.mist, 9) +
    wheel(410, 640, 62) +
    wheel(800, 640, 62);

  const bench =
    rect(0, 0, 1200, 900, "#F0E7F0") +
    rect(90, 150, 1020, 18, C.stone, 6) +
    rect(90, 330, 1020, 18, C.stone, 6) +
    [
      [130, 60, 110, 90, C.fern],
      [270, 30, 90, 120, C.apricot],
      [400, 80, 160, 70, C.leaf],
      [820, 50, 120, 100, C.plum],
      [160, 220, 150, 110, C.lilac],
      [350, 250, 100, 80, C.pine],
      [700, 210, 180, 120, C.fern],
      [920, 260, 90, 70, C.apricot],
    ]
      .map(([x, y, w, h, c]) => rect(x, y, w, h, c, 6))
      .join("") +
    rect(0, 640, 1200, 60, "#B98A5E") +
    rect(0, 700, 1200, 200, "#8F6845") +
    rect(420, 440, 330, 200, "#D9B48A", 6) +
    rect(570, 440, 30, 200, C.apricot) +
    rect(470, 520, 90, 60, C.white, 4) +
    rect(840, 600, 200, 40, C.pine, 8);

  return [
    {
      desc: "A small shop front with a striped awning and parcels in the window",
      tags: "shop, street",
      url: svg(shop),
      focus: "the window",
    },
    { desc: "A delivery van on an open road with low hills behind it", tags: "van, road", url: svg(van), focus: "the van" },
    {
      desc: "A packing bench with one taped box and shelves of parcels",
      tags: "packing, stockroom",
      url: svg(bench),
      focus: "the box",
    },
  ];
})();
