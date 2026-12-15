import { identity, type Paint } from "../../../shared/deck-vehicle/identity";

/** Stable public terms. Optical pieces are never named after source material slots. */
export const barc = identity("barc", {
  duct: "Air inlet",
  pod: "Side pod",
  rail: "Exterior rail",
  strake: "Fairing strake",
  saddle: "Cushion",
  rest: "Foot support",
  brace: "Foot link",
  bar: "Handlebar",
  grip: "Rubber grip",
  stripe: "Contrast paint",
  cable: "Flexible cable",
  crown: "Saddle back",
  trim: "Edge strip",
  hub: "Fan hub",
  stud: "Panel fastener",
});
export const barcSymbols = barc.symbols;
export const groups = {
  hull: "body",
  nose: "duct",
  pod: "pod",
  trim: "trim",
  seat: "saddle",
  feet: "rest",
  bars: "bar",
  lines: "cable",
};
type Detail = {
  readonly path: string;
  readonly role: keyof typeof barc.roles;
  readonly paint: Paint;
  readonly last: number;
};
const inventory = new Map<number, Detail>();

/** @param index - Survey island, sorted within each source primitive by area in faces.
 * @param group - Organic hierarchy. @param key - Stable local component name.
 * @param role - Registered semantic type. @param paint - Independent appearance slot.
 * @param last - Last distance level at which this entire island is drawn. */
function piece(
  index: number,
  group: keyof typeof groups,
  key: string,
  role: Detail["role"],
  paint: Paint,
  last = 2,
) {
  if (inventory.has(index)) throw Error("Duplicate BARC component");
  inventory.set(index, { path: group + "." + key, role, paint, last });
}
piece(0, "hull", "spine", "body", "shell");
piece(1, "nose", "shell", "duct", "shell");
piece(4, "seat", "crown", "crown", "detail");
piece(5, "hull", "console", "case", "shell");
piece(6, "hull", "crest", "strake", "shell");
piece(13, "trim", "belt", "stripe", "faded");
piece(14, "nose", "band", "stripe", "faded");
piece(15, "nose", "flash", "stripe", "faded");
piece(16, "hull", "band", "stripe", "faded");
piece(19, "hull", "tip", "stripe", "faded");
piece(20, "seat", "back", "crown", "dark");
piece(21, "seat", "cushion", "saddle", "dark");
piece(24, "seat", "post", "frame", "trim");
piece(25, "seat", "marker", "eye", "light");
piece(30, "hull", "lower", "frame", "trim");
piece(37, "nose", "fan", "hub", "strut");
piece(50, "nose", "throat", "grille", "inset");

// The two fork ends share the same right/left design, not always adjacent IDs.
for (const right of [true, false]) {
  const add = (
    r: number,
    l: number,
    group: keyof typeof groups,
    key: string,
    role: Detail["role"],
    paint: Paint,
    last = 2,
  ) => {
    piece(right ? r : l, group, key + (right ? "Right" : "Left"), role, paint, last);
  };
  add(2, 3, "nose", "cheek", "panel", "detail");
  add(7, 8, "pod", "tab", "frame", "strut");
  add(9, 10, "pod", "rail", "rail", "detail");
  add(11, 12, "hull", "lip", "trim", "strut");
  add(17, 18, "nose", "side", "stripe", "faded");
  add(22, 23, "pod", "ring", "hub", "trim");
  add(26, 27, "pod", "blade", "grille", "strut", 1);
  add(28, 29, "feet", "peg", "rest", "joint");
  add(31, 33, "nose", "front", "rail", "trim");
  add(32, 34, "pod", "front", "rail", "trim");
  add(35, 36, "feet", "carrier", "brace", "strut");
  add(38, 40, "nose", "base", "trim", "trim");
  add(39, 41, "pod", "rim", "trim", "trim");
  add(42, 43, "feet", "anchor", "brace", "trim");
  add(44, 47, "bars", "pivot", "collar", "strut");
  add(45, 48, "bars", "neck", "collar", "trim");
  add(46, 49, "bars", "collar", "collar", "trim");
  add(51, 52, "bars", "lever", "bar", "joint");
  add(53, 54, "feet", "clip", "brace", "trim");
  add(55, 69, "feet", "pin", "stud", "strut", 1);
  add(56, 70, "feet", "rivet", "stud", "strut", 0);
  add(57, 71, "nose", "beam", "rail", "strut");
  add(58, 72, "nose", "collar", "collar", "strut");
  add(59, 73, "nose", "shaft", "rail", "trim");
  add(60, 74, "bars", "hinge", "collar", "strut");
  add(61, 75, "bars", "cuff", "collar", "strut");
  add(62, 76, "bars", "grip", "grip", "joint");
  add(63, 77, "bars", "cap", "collar", "trim");
  add(64, 78, "bars", "elbow", "collar", "trim");
  add(65, 79, "bars", "arm", "bar", "strut");
  add(66, 80, "pod", "beam", "rail", "strut");
  add(67, 81, "pod", "collar", "collar", "strut");
  add(68, 82, "pod", "shaft", "rail", "trim");
  add(83, 93, "nose", "rear", "frame", "strut");
  add(84, 94, "nose", "clip", "stud", "strut", 0);
  add(85, 95, "nose", "stud", "stud", "strut", 0);
  add(86, 96, "bars", "switch", "stud", "joint", 1);
  add(87, 97, "bars", "upper", "bar", "trim");
  add(88, 98, "lines", "inner", "cable", "joint", 1);
  add(89, 99, "lines", "outer", "cable", "joint", 1);
  add(90, 100, "pod", "rear", "frame", "strut");
  add(91, 101, "pod", "clip", "stud", "strut", 0);
  add(92, 102, "pod", "stud", "stud", "strut", 0);
  add(103, 104, "bars", "lower", "bar", "trim");
  add(105, 107, "nose", "line", "cable", "joint", 1);
  add(106, 108, "pod", "line", "cable", "joint", 1);
  add(109, 119, "feet", "tip", "collar", "strut");
  add(110, 120, "nose", "stay", "frame", "trim");
  add(111, 121, "nose", "pad", "frame", "trim");
  add(112, 122, "hull", "pivot", "frame", "strut");
  add(113, 123, "hull", "lever", "frame", "strut");
  add(114, 124, "bars", "bridge", "bar", "strut");
  add(115, 125, "lines", "outerEnd", "collar", "strut", 1);
  add(116, 126, "lines", "innerEnd", "collar", "strut", 1);
  add(117, 127, "pod", "stay", "frame", "trim");
  add(118, 128, "pod", "pad", "frame", "trim");
}
if (inventory.size !== 129) throw Error("BARC island manifest incomplete");

/** @param index - Island ID in the current stock.
 * @returns One drawing owner independent of season, finish and live pose. */
export function describe(index: number) {
  const entry = inventory.get(index);
  if (!entry) throw Error("Unknown BARC island " + String(index));
  return entry;
}
