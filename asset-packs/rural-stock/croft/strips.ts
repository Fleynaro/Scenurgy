import { variation } from "../workshop/settings";
import { sides } from "../workshop/stock";
import type { Frame } from "./frame";
import { toft } from "./profile";

/** @param f - Completed courtyard. The reserved centre is a *real* gap,
 * not a closed gate with a swinging icon. Its posts flank the passage;
 * each neighbouring panel terminates on the outer, not the inner face. */
function boundary(f: Frame, t: ReturnType<typeof toft>) {
  const p = f.p,
    half = p.width / 2 - 0.18,
    gap = p.gateWidth / 2;
  for (const k of sides) {
    const label = k > 0 ? "r" : "l",
      pier = gap + 0.115;
    f.box("gate.post." + label, "post", [k * pier, 0.714, t.gate], [0.208, 1.428, 0.22], {
      end: [0.173, 0.17],
    });
    f.box("gate.base." + label, "sole", [k * pier, 0.17, t.gate], [0.23, 0.34, 0.25]);
    const run = half - pier - 0.08,
      x = k * (pier + 0.08 + run / 2);
    const stations = Math.ceil(run / 2.55);
    for (let n = 1; n <= stations; n++) {
      const at = k * (pier + 0.08 + (n * run) / stations);
      f.box("pale." + label + "." + String(n), "post", [at, 0.512, t.gate], [0.135, 1.024, 0.14], {
        last: n === stations ? 2 : 1,
      });
    }
    if (!p.wattle)
      f.box("boundary." + label, "rubble", [x, 0.34, t.gate], [run, 0.68, 0.305], {
        end: [run, 0.22],
      });
    const nRails = p.wattle ? (p.detail > 0 ? 6 : 3) : 1;
    for (let i = 0; i < nRails; i++) {
      const y = p.wattle ? 0.22 + (0.64 * i) / (nRails - 1) : 0.685;
      f.box(
        "wattle." + label + "." + String(i),
        p.wattle ? (i % 2 ? "willow" : "rail") : "sole",
        [x, y, t.gate + (p.wattle ? (i % 2 ? 0.033 : -0.033) : 0)],
        [run, p.wattle ? 0.075 : 0.12, p.wattle ? 0.058 : 0.282],
        { last: i === 0 || i === nRails - 1 ? 2 : i === 2 ? 1 : 0 },
      );
    }
    // Narrow boundary marks at rear, apart from the public roadside.
    const span = t.gate - t.tail;
    const count = Math.max(2, Math.ceil(span / 4.6));
    for (let i = 0; i < count; i++) {
      const z = t.tail + ((i + 0.5) * span) / count;
      f.box(
        "grip." + label + "." + String(i),
        "post",
        [k * half, 0.474, t.tail + (i * span) / count],
        [0.105, 0.948, 0.11],
        { last: 1 },
      );
      f.box(
        "hedge." + label + "." + String(i),
        "rail",
        [k * half, 0.77, z],
        [0.067, 0.105, span / count],
        {
          last: 1,
        },
      );
      if (p.detail > 0.5)
        f.box(
          "stake." + label + "." + String(i),
          "willow",
          [k * half, 0.42, z],
          [0.055, 0.078, span / count],
          { last: 0 },
        );
    }
  }
}

/** @param f - The beds behind the buildings. A fallow plot keeps earth
 * and access; planting is patchy within a shared sowing district. A snow
 * cover buries tender crops before raised stubble and the ridge. */
function beds(f: Frame, t: ReturnType<typeof toft>) {
  const p = f.p;
  const margin = 1.33;
  for (const k of sides) {
    const head = k === Math.sign(t.house.x) ? t.head : t.spareHead;
    const length = head - t.tail,
      mid = (head + t.tail) / 2;
    const side = k > 0 ? "east" : "west",
      width = p.width / 2 - 0.44 - margin;
    const n = Math.min(
      7,
      Math.max(2, Math.round(width / (0.91 + variation(p.layoutSeed, side) * 0.42))),
    );
    const dx = width / n;
    for (let i = 0; i < n; i++) {
      const tag = "croft." + side + "." + String(i),
        x = k * (margin + (i + 0.5) * dx);
      const r = (name: string) => variation(p.layoutSeed, tag + name);
      const d = length - 0.62 * r("short");
      f.box(
        tag + ".ridge",
        p.snow > 0.73 ? "snow" : "loam",
        [x, 0.059, mid],
        [dx * 0.92, 0.118, d],
        { end: [dx * 0.69, d - 0.12] },
      );
      if (p.cultivation === 0 || r("fallow") > p.cultivation || p.snow > 0.83) continue;
      const grain = r("variety") < 0.48;
      const h = (grain ? 0.36 : 0.17) * (0.76 + 0.56 * r("shoot")) * (1 - p.snow * 0.8);
      const plant = grain ? "husk" : i % 2 ? "stalk" : "leaf";
      f.sow(tag + ".seed", plant, [x, 0.115, mid], [dx, h, d - 0.08]);
    }
  }
}

/** @param f - Ground installation. Soil ribs and wattle are wholly in
 * the grant. Packed grade, gate, cross-walks and farm head survive every
 * representation, regardless of optional dressing or sowing density. */
export function yard(f: Frame) {
  const { p } = f,
    t = toft(p);
  const yard = p.depth / 2 - 0.33 - t.head;
  const y = 0.06;
  f.box("yard.earth", "loam", [0, 0.025, t.head + yard / 2], [p.width - 0.64, 0.07, yard]);
  const track = p.depth / 2 - t.tail;
  f.box("gate.passage", "path", [0, 0.04, t.tail + track / 2], [t.passage, 0.08, track]);
  if (p.detail > 0) {
    for (const k of sides) {
      f.box(
        k < 0 ? "rut.left" : "rut.right",
        "loam",
        [k * 0.592, 0.078, t.tail + track / 2],
        [0.088, 0.01, track - 0.08],
        { last: 1 },
      );
    }
  }
  for (const unit of [t.house, t.byre]) {
    if (!unit) continue;
    const distance = Math.abs(unit.x) - unit.width / 2 + 0.41;
    const run = distance - t.passage / 2;
    f.box(
      unit === t.house ? "walk.house" : "walk.byre",
      "path",
      [Math.sign(unit.x) * (distance - run / 2), 0.04, unit.z],
      [run, 0.08, unit === t.house ? 1.23 : 1.76],
    );
  }
  boundary(f, t);
  beds(f, t);
  // Pavement-width timber is unconvincing in a working garth. Stack
  // short splits off to the opposite side, away from either threshold.
  if (p.detail > 0.62 && !t.byre) {
    const x = (p.houseRight ? -1 : 1) * (p.width / 2 - 1.68),
      z = t.spareHead + 1.17;
    for (let i = 0; i < 3; i++) {
      const h = y + 0.11 + i * 0.173;
      for (let j = 0; j < 4 - i; j++) {
        const at = z + (j - (3 - i) * 0.5) * 0.19;
        f.member(
          "split." + String(i) + "." + String(j),
          i % 2 ? "rail" : "post",
          [x - 0.92, h, at],
          [x + 0.92, h, at],
          0.194,
          0.194,
          { round: true, across: [0, 1, 0], last: 1 },
        );
      }
    }
  }
}
