import type { Draft } from "@scenurgy/buildings-pack/houses/draft";
import type { Elevation } from "../elevation";
import { turned } from "../historic/relief";
import type { Civic } from "./parameters";

// Single-line fabrication drawings on a 4 × 6 module grid. The metal
// letters have thickness, cast no painted shadows and are not room glass.
// Laying glyphs on a rack keeps lettering independent of every elevation.
const strokes: Readonly<Record<string, string>> = {
  О: "103041453616050110",
  Т: "0040 2026",
  Е: "40000646 0323",
  Л: "06104046",
  Ь: "00063645443303",
  Р: "06003041423303",
  С: "4130100105163645",
  И: "00064046",
  Я: "46401001021343 2306",
  Б: "4000063645443303",
  А: "062046 1333",
  Н: "0006 0343 4046",
  К: "0006 0340 0346",
  Ф: "2026 113142443515030211",
  Ц: "00053530 354546",
  Ч: "000243 4046",
};
function letters(d: Draft, p: Civic, width: number, Y: number, detail: number) {
  if (p.header === "none") return;
  const text = p.header.split(""),
    id = "main.letters",
    span = 0.85 + p.letterGap,
    rise = Math.min(p.letterRise, (width * 0.76) / (text.length * span)),
    pitch = rise * span,
    z = p.depth / 2 - 0.32,
    w = text.length * pitch,
    base = Y + 0.24,
    g = rise * 0.092;
  d.group(id, "RoofSign", [0, base, z], "main");
  for (const t of [0.08, 0.82]) {
    d.box(id + ".rack", "SignRail", "metal", [0, base + rise * t, z - 0.12], [w, 0.043, 0.07], {
      parent: id,
    });
  }
  text.forEach((letter, k) => {
    const x = (k + 0.5 - text.length / 2) * pitch,
      form = strokes[letter];
    if (!form) throw Error("Unsupported letter");
    const owner = id + ".char" + String(k);
    d.box(
      id + ".post" + String(k),
      "SignPost",
      "metal",
      [x, Y + 0.12 + rise * 0.42, z - 0.12],
      [0.054, 0.24 + rise * 0.84, 0.055],
      { parent: id },
    );
    for (const path of form.split(" ")) {
      for (let i = 2; i < path.length; i += 2) {
        const point = (n: number): [number, number, number] => [
          x + ((Number(path[n]) - 2) * rise) / 6,
          base + rise * (1 - Number(path[n + 1]) / 6),
          z,
        ];
        d.beam(owner, "SignLetter", "accent", point(i - 2), point(i), g, 0.2, { parent: id });
      }
    }
    if (!d.level && detail > 1)
      d.beam(
        id + ".brace" + String(k),
        "SupportArm",
        "metal",
        [x, base + rise * 0.69, z - 0.15],
        [x, Y, z - 0.76],
        0.044,
        0.05,
        { parent: id },
      );
  });
}

/** The attic is real opaque stock, not an extra inhabited storey. Mechanical
 * overrun, sign and air outlets share the same roof reference plane. */
export function topStock(d: Draft, p: Civic, width: number, Y: number, detail: number) {
  const y = Y + p.attic,
    deck = y + 0.12,
    id = "main.attic";
  d.box(id, "ServiceAttic", "wall", [0, Y + p.attic / 2, 0], [width, p.attic, p.depth], {
    parent: "main",
  });
  d.box(
    "main.roof",
    "RoofDeck",
    "roof",
    [0, y + 0.06, 0],
    [width + p.coping * 2, 0.12, p.depth + p.coping * 2],
    { parent: "main" },
  );
  if (p.ventEvery && p.attic > 0.5) {
    for (let i = 0; i < p.bays; i += p.ventEvery) {
      const x = (i + 0.5 - p.bays / 2) * p.bayWidth,
        j = id + ".vent" + String(i),
        cy = Y + p.attic * 0.53,
        H = Math.min(0.49, p.attic * 0.6);
      d.box(j, "VentilationSlot", "metal", [x, cy, p.depth / 2 + 0.028], [0.69, H, 0.056], {
        parent: id,
      });
      if (!d.level && detail)
        for (let k = -2; k <= 2; k++)
          d.box(
            j + ".fin",
            "Louvre",
            "trim",
            [x, cy + k * H * 0.17, p.depth / 2 + 0.06],
            [0.65, H * 0.058, 0.044],
            { parent: j },
          );
    }
  }
  if (p.liftBays) {
    const w = Math.min(p.liftBays * p.bayWidth, width * 0.58),
      x = (p.liftPosition - 0.5) * (width * 0.92 - w),
      D = p.depth * 0.32,
      h = p.liftRise;
    d.box("main.lift", "PlantRoom", "panel", [x, deck + h / 2, 0], [w, h, D], { parent: "main" });
    d.box(
      "main.lift.cap",
      "RoofDeck",
      "roof",
      [x, deck + h + 0.075, 0],
      [w + 0.29, 0.15, D + 0.29],
      { parent: "main.lift" },
    );
    if (d.level !== 2) {
      const y = deck + h * 0.51,
        g = h * 0.52;
      d.box(
        "main.lift.slot",
        "VentilationSlot",
        "metal",
        [x, y, D / 2 + 0.02],
        [w * 0.69, g, 0.066],
        { parent: "main.lift" },
      );
      if (!d.level && detail) {
        const n = 4 + detail * 4;
        for (let i = 0; i < n; i++)
          d.box(
            "main.lift.rack",
            "Louvre",
            "trim",
            [x, y + g * ((i + 0.5) / n - 0.5), D / 2 + 0.055],
            [w * 0.688, (g * 0.21) / n, 0.054],
            { parent: "main.lift" },
          );
      }
    }
  }
  letters(d, p, width, deck, detail);
}
/** One captive sheet on each bay of a side gallery. A smoked glass guard
 * has a glass substrate but never an apartment behind it. */
export function galleryDeck(
  e: Elevation,
  p: Civic,
  key: string,
  u: number,
  w: number,
  y: number,
  n: number,
  detail: number,
) {
  const { d } = e,
    t = p.deckDepth,
    h = p.parapet,
    id = key + ".deck";
  d.group(id, "EndGallery", e.at(u, y, t / 2), key);
  e.box(id, id + ".apron", "FloorSlab", "panel", u, y - 0.02, t / 2, w, 0.18, t + 0.09);
  e.box(id, id + ".cap", "Handrail", "metal", u, y + h, t, w, 0.075, 0.076);
  for (const s of [-1, 1]) {
    const x = u + s * (w / 2 - 0.024);
    e.box(
      id,
      id + ".side" + String(s),
      "BalconyGuard",
      p.glassRails ? "tile" : "rail",
      x,
      y + h / 2,
      t / 2,
      0.048,
      h - 0.11,
      t,
    );
    e.box(id, id + ".return" + String(s), "Handrail", "metal", x, y + h, t / 2, 0.059, 0.077, t);
  }
  for (let i = 0; i < n; i++) {
    const x = u + w * ((i + 0.5) / n - 0.5);
    e.box(
      id,
      id + ".guard" + String(i),
      "BalconyGuard",
      p.glassRails ? "tile" : "rail",
      x,
      y + h / 2,
      t,
      w / n - 0.04,
      h - 0.12,
      0.038,
    );
  }
  if (d.level !== 2)
    for (let i = 0; i <= n * 2; i++) {
      const x = u + w * (i / (n * 2) - 0.5);
      e.box(id, id + ".post" + String(i), "CornerPost", "metal", x, y + h / 2, t, 0.057, h, 0.066);
      if (!d.level && detail > 1)
        e.box(
          id,
          id + ".socket" + String(i),
          "GuardSocket",
          "trim",
          x,
          y + 0.115,
          t,
          0.077,
          0.132,
          0.087,
        );
    }
}

/** Shelter the door and its real landing. The optional side columns are
 * kept out of both leaf sweeps by fitting them to the usable apron. */
export function shelter(
  e: Elevation,
  p: Civic,
  key: string,
  x: number,
  width: number,
  z: number,
  detail: number,
) {
  if (!p.canopy) return;
  const { d } = e,
    w = Math.min(p.canopyWidth * p.bayWidth, width),
    t = p.canopy,
    h =
      p.plinth +
      p.groundHeight -
      0.16 -
      Math.min(p.canopyBand, p.groundHeight - p.doorHeight - 0.35),
    id = key + ".shelter",
    g = Math.min(p.canopyBand, p.plinth + p.groundHeight - h - 0.045);
  d.group(id, "EntranceCanopy", e.at(x, h, z), key);
  e.box(id, id + ".plate", "CanopyPanel", "metal", x, h + 0.052, z + t / 2, w, 0.104, t);
  e.box(id, id + ".band", "Fascia", "accent", x, h + g / 2, z + t, w + 0.072, g, 0.118);
  const r = p.postRadius,
    support = !!r && w > p.doorWidth + 2 * r + 0.78 && t > 1.22;
  for (const s of [-1, 1]) {
    const u = x + s * (w / 2 - 0.1 - r);
    e.box(
      id,
      id + ".edge" + String(s),
      "Fascia",
      "accent",
      x + (s * w) / 2,
      h + g / 2,
      z + t / 2,
      0.095,
      g,
      t,
    );
    if (support)
      turned(
        d,
        id,
        id + ".leg" + String(s),
        "Column",
        "metal",
        e.at(u, 0, z + t - 0.2),
        [
          [0, r * 1.17],
          [0.18, r * 1.17],
          [0.21, r],
          [h - 0.16, r],
          [h, r * 1.1],
        ],
        d.level ? 6 : 6 + 5 * detail,
      );
  }
  if (d.level || !detail) return;
  const n = Math.ceil(w / 1.3);
  for (let i = 0; i <= n; i++)
    e.box(
      id,
      id + ".bar",
      "SupportArm",
      "trim",
      x + w * (i / n - 0.5),
      h - 0.042,
      z + t / 2,
      0.064,
      0.091,
      t,
    );
  if (detail > 1)
    e.box(id, id + ".drip", "Drip", "metal", x, h + g - 0.02, z + t + 0.071, w + 0.1, 0.038, 0.07);
}
