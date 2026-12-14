import type { Finish } from "@scenurgy/buildings-pack/houses/draft";
import type { Elevation } from "../elevation";
import type { ShoppingCentre as P } from "./parameters";

// Uppercase Cyrillic single-line channels in a 3 by 5 grid. The pen lifts
// at spaces. These are category words, not copies of any tenant artwork.
// Signs are geometry because the lettering must remain legible during a
// street close-up without many per-tenant textures or asynchronous fonts.
const strokes: Readonly<Record<string, string>> = {
  А: "MDBFO GI",
  Б: "CAMNLIG",
  В: "MABFIG GILNM",
  Г: "MAC",
  Д: "JBCL JM LO JL",
  Е: "CAMO GI",
  З: "ABFH LN HKL",
  И: "AMCO",
  Й: "AMCO BD",
  К: "AM CGO",
  Л: "MBCO",
  М: "MAHCO",
  Н: "AM GI CO",
  О: "BFLNJDB",
  П: "MACO",
  Р: "MABFIG",
  С: "CBDJNO",
  Т: "AC BN",
  У: "AHC HN",
  Ф: "BN DJLFD",
  Х: "AO MC",
  Ц: "AJLC LO",
  Ч: "AGIC IO",
  Ш: "AMOC BN",
  Ы: "AMNKG CO",
  Ь: "AMNLIHG",
  Я: "OCBDI HM",
};
// Keep category lettering short enough to read on the smallest supported
// cassette. A seeded shop can move floors without acquiring a brand name.
const outlets = [
  "СПОРТ",
  "ДОМ",
  "КИОСК",
  "КАФЕ",
  "МОДА",
  "МЕБЕЛЬ",
  "МАРКЕТ",
  "ЕДА",
  "КНИГИ",
  "ОБУВЬ",
  "АПТЕКА",
  "БАНК",
  "ДЕТИ",
  "ОПТИКА",
  "ЧАСЫ",
  "ПОЧТА",
  "СУМКИ",
  "СВЕТ",
  "КОФЕ",
];

/** Prime-size rotation: no two neighbouring plates get the same label,
 * and a full rack has distinct shop categories even with an unlucky seed.
 * Use the same pitch for both sides, no state shared between LOD builds. */
export function outlet(e: Elevation, ordinal: number): string {
  const start = Math.floor(e.d.random("rack.start") * outlets.length);
  const step = 1 + Math.floor(e.d.random("rack.step") * (outlets.length - 1));
  return outlets[(start + ordinal * step) % outlets.length] ?? "ДОМ";
}

const colours = ["accent", "brick", "mortar", "dark"] as const;

/** A backplate plus raised channel letters in wall coordinates. Each whole
 * letter owns all of its strokes; a detached sign must never lose its trim
 * because another tenant happened to draw the same word. Width dominates
 * the letter pitch on tall pylons; height limits it along a long cornice. */
export function plaque(
  e: Elevation,
  p: P,
  parent: string,
  id: string,
  x: number,
  y: number,
  z: number,
  width: number,
  height: number,
  word: string,
  role?: Finish,
) {
  const { d } = e;
  if (width < 0.24 || height < 0.1) return;
  const text = word;
  const stock = role ?? colours[Math.floor(d.random(id + ".board") * colours.length)] ?? "dark";
  d.group(id, "Sign", e.at(x, y, z), parent);
  const vacant = d.random(id + ".empty") < p.neglect;
  e.box(
    id,
    id + ".case",
    "SignCase",
    vacant ? "trim" : stock,
    x,
    y,
    z + 0.064,
    width,
    height,
    0.128,
  );
  // The standoff reaches to the underlying cassette. Wide media boards
  // instead use independent brackets sized by the frontage function.
  if (z > 0 && z <= 0.06)
    e.box(
      id,
      id + ".seat",
      "SignBrace",
      "metal",
      x,
      y,
      z / 2 - 0.01,
      width * 0.92,
      height * 0.76,
      z + 0.022,
    );
  if (d.level === 2 || vacant) return;
  // Block letters sit 6 mm proud of the enamel face. Normalised station
  // coordinates increase to the right on an exterior viewed from the street.
  const size = Math.min(width / (text.length * 3.2 + 0.6), height / 5.85);
  const ink = d.random(id + ".offline") < p.neglect ? "rail" : "light";
  for (let i = 0; i < text.length; i++) {
    const glyph = strokes[text.charAt(i)];
    if (!glyph) throw new Error("Unknown channel letter " + text.charAt(i));
    const origin = x + (i - (text.length - 1) / 2) * 3.2 * size;
    for (const run of glyph.split(" ")) {
      const station = (j: number) => {
        const k = run.charCodeAt(j) - 65;
        return e.at(origin + size * ((k % 3) - 1), y + size * (2 - Math.floor(k / 3)), z + 0.144);
      };
      for (let j = 1; j < run.length; j++)
        d.beam(
          id + ".l" + String(i + 1),
          "SignLetter",
          ink,
          station(j - 1),
          station(j),
          size * 0.47,
          0.033,
          { parent: id },
        );
    }
  }
}

/** Cantilevered rooftop sign held by actual feet. The sign width never
 * extends over a narrower neighbouring wing. Optional deep frames are
 * visible from behind rather than baked into a flat billboard. */
export function marquee(
  e: Elevation,
  p: P,
  parent: string,
  x: number,
  width: number,
  top: number,
  detail: number,
) {
  if (p.marquee === 0) return;
  const w = width * p.signSpan,
    h = p.marquee;
  const key = parent + ".title";
  // A standing frame crosses the whole sign, including on a ridge
  // where a pair of free legs would stand over the sloping roof.
  if (p.gable && parent === "hall") {
    e.box(parent, key + ".rail", "SignBrace", "metal", x, top, -0.21, w, 0.15, 0.23);
    for (const s of [-1, 1]) {
      const drop = p.gable * p.signSpan * 0.76;
      e.box(
        parent,
        key + ".riser" + String(s + 2),
        "SignPost",
        "metal",
        x + s * w * 0.38,
        top - drop / 2,
        -0.19,
        0.13,
        drop + 0.1,
        0.15,
      );
    }
  }
  for (const s of [-1, 1]) {
    e.box(
      parent,
      key + ".leg" + String(s + 2),
      "SignPost",
      "metal",
      x + s * w * 0.38,
      top + 0.22 + h / 2,
      -0.21,
      0.14,
      h + 0.48,
      0.19,
    );
    if (e.d.level === 0 && detail >= 1)
      e.d.beam(
        key + ".brace" + String(s + 2),
        "SignBrace",
        "metal",
        e.at(x + s * w * 0.38, top + 0.21 + h * 0.72, -0.27),
        e.at(
          x + s * w * 0.38,
          top - (parent !== "hall" ? 0 : p.gable ? p.gable * p.signSpan * 0.76 : p.drumCrown),
          -1.15,
        ),
        0.085,
        0.085,
        { parent },
      );
  }
  plaque(e, p, parent, key, x, top + 0.46 + h / 2, -0.13, w, h, p.title, "dark");
}
