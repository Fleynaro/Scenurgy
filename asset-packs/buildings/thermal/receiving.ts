import type { Draft, Finish, V } from "../houses/draft";
import { pipe } from "../industrial/roundStock";
import type { Thermal, thermalPlan } from "./parameters";

type Plan = ReturnType<typeof thermalPlan>;
type Pad = { side: number; mouth: number; width: number; z: number; length: number };

/** Look in the hall half of the source plan. The roadway runs along both
 * sides. Cutting across it or appropriating an internal hall yard is forbidden:
 * each candidate must be reachable directly from its road-facing edge. */
export function receivingPad(plan: Plan, p: Thermal): Pad | undefined {
  if (p.receiving <= 0) return;
  const halls = plan.children.filter(
    (c) => c.role === "office" || c.role === "workshop" || c.role === "powerhouse",
  );
  const mouth = plan.width / 2 - p.lane - 0.5;
  const first = plan.rackZ + (p.racks ? 4.5 : 1.5) + 1;
  const last = plan.depth / 2 - p.lane - 4.5;
  const ends = [
    ...new Set([
      first,
      last,
      ...halls.flatMap((c) => [c.z - c.depth / 2 - 1.5, c.z + c.depth / 2 + 1.5]),
    ]),
  ]
    .filter((z) => z >= first && z <= last)
    .sort((a, b) => a - b);
  const preferred = p.firstWing === "east" ? 1 : -1;
  const choices: Pad[] = [];
  for (const side of [preferred, -preferred])
    for (let i = 0; i < ends.length - 1; i++)
      for (let j = i + 1; j < ends.length; j++) {
        const low = ends[i]!,
          high = ends[j]!;
        if (high - low < 8) continue;
        const blocks = halls.filter(
          (c) => c.z + c.depth / 2 + 1.5 > low + 0.001 && c.z - c.depth / 2 - 1.5 < high - 0.001,
        );
        const inner = Math.max(
          p.lane / 2 + 2,
          ...blocks.map((c) => side * c.x + c.width / 2 + 1.5),
        );
        const width = Math.min(13.5, mouth - inner),
          length = Math.min(21, high - low - 0.25);
        if (width >= 8.6 && length >= 7.75)
          choices.push({ side, mouth, width, z: (low + high) / 2, length });
      }
  return choices.sort((a, b) => b.width * b.length - a.width * a.length)[0];
}

/** Open receiving shed with separate unloading apron and weather-protected stock.
 * The private street frontage stays open; only the outer edge of the pad meets the lane.
 * This is scenery with no vehicles, people, simulated machinery or utilities. */
export function receivingYard(d: Draft, plan: Plan, p: Thermal) {
  const pad = receivingPad(plan, p);
  if (!pad) return;
  const { side, mouth, width, z, length } = pad;
  const id = "yard.receiving",
    opt = { parent: id, solid: true };
  const pos = (u: number, y: number, v: number): V => [side * (mouth - u), y, z + v];
  d.group(id, "IndustrialHall", pos(width / 2, 0, 0), "yard");
  const box = (
    key: string,
    type: string,
    mat: Finish,
    u: number,
    y: number,
    v: number,
    w: number,
    h: number,
    l: number,
    solid = true,
  ) => d.box(id + "." + key, type, mat, pos(u, y, v), [w, h, l], { parent: id, solid });
  // Top of the full slab exactly matches the ring road's 26 mm exposed top.
  box("apron", "Foundation", "floor", width / 2, 0, 0, width, 0.052, length);
  const open = 3.15,
    inner = width - 0.5,
    middle = (open + inner) / 2,
    shed = inner - open;
  const long = length - 1,
    bayCount = Math.max(2, Math.min(4, Math.floor(long / 3.6)));
  const eave = 3.65,
    pitch = 0.065;
  d.box(id + ".roof", "CladdingPanel", "roof", pos(middle, eave, 0), [shed, 0.16, long], {
    ...opt,
    rotateZ: side * pitch,
  });
  for (let i = 0; i <= bayCount; i++) {
    const v = -long / 2 + 0.24 + ((long - 0.48) * i) / bayCount;
    for (const [suffix, u] of [
      ["outer", open + 0.25],
      ["inner", inner - 0.25],
    ] as const) {
      const h = eave + (middle - u) * pitch - 0.06;
      box("post." + suffix + i, "CanopyColumn", "rail", u, 0.026 + h / 2, v, 0.13, h, 0.13);
      if (!d.level) box("foot." + suffix + i, "Foundation", "floor", u, 0.105, v, 0.32, 0.16, 0.32);
    }
    if (d.level < 2)
      d.beam(
        id + ".rafter" + i,
        "KneeBrace",
        "beam",
        pos(open + 0.13, eave + (middle - open) * pitch - 0.13, v),
        pos(inner - 0.13, eave + (middle - inner) * pitch - 0.13, v),
        0.13,
        0.14,
        opt,
      );
  }
  // Continuous eave channels pick up all rafters; two back braced bays leave the road elevation open.
  for (const u of [open + 0.25, inner - 0.25])
    box(
      "eave" + (u > middle ? "Inner" : "Outer"),
      "CladdingPanel",
      "beam",
      u,
      eave + (middle - u) * pitch - 0.18,
      0,
      0.12,
      0.19,
      long,
    );
  if (d.level < 2)
    for (const end of [-1, 1]) {
      const v = end * (long / 2 - 0.24),
        next = v - (end * (long - 0.48)) / bayCount;
      d.beam(
        id + ".rearBrace" + end,
        "KneeBrace",
        "rail",
        pos(inner - 0.2, 0.23, v),
        pos(inner - 0.2, eave + (middle - inner) * pitch - 0.25, next),
        0.06,
        0.08,
        opt,
      );
      box("guard" + end, "GuardPost", "accent", open - 0.18, 0.51, v, 0.15, 0.98, 0.15);
    }
  // Protected material along the *back* of each bay. The first 3.15 m (and
  // the remainder of each loading bay) stays clear all the way from the street.
  const stations = Math.max(2, Math.min(bayCount, Math.ceil(bayCount * p.receiving)));
  for (let i = 0; i < stations; i++) {
    const v = -long / 2 + (long * (i + 0.5)) / bayCount,
      u = inner - 1.25;
    const roll = (i + (d.random("receiving.stock") > 0.5 ? 1 : 0)) % 2 === 0;
    if (roll) {
      const n = width > 11 && p.receiving > 0.58 ? 2 : 1;
      for (let j = 0; j < n; j++) {
        const key = id + ".reel" + i + "." + j,
          x = u - 2.45 * j;
        const r = 0.68 + 0.28 * d.random(key),
          spool = 1.1;
        d.group(key, "IndustrialHall", pos(x, r + 0.026, v), id);
        // Bearing axis is horizontal. Chocks prevent rolling; the smaller central
        // drum remains supported, not buried in the slab. Windings are raised rings.
        pipe(d, key, ".rimA", "wood", pos(x, r + 0.026, v - spool / 2), 0.11, r, 2);
        pipe(
          d,
          key,
          ".core",
          "dark",
          pos(x, r + 0.026, v - spool / 2 + 0.11),
          spool - 0.22,
          r * 0.73,
          2,
        );
        pipe(d, key, ".rimB", "wood", pos(x, r + 0.026, v + spool / 2 - 0.11), 0.11, r, 2);
        if (d.level < 2) {
          for (const end of [-1, 1]) {
            pipe(
              d,
              key,
              ".hub" + end,
              "metal",
              pos(x, r + 0.026, v + (end * spool) / 2 - (end < 0 ? 0.035 : 0)),
              0.035,
              0.13,
              2,
            );
            const toe = r * 0.56;
            box(
              "chock" + i + "." + j + "." + end,
              "Foundation",
              "wood",
              x + end * toe,
              0.125,
              v,
              0.22,
              0.2,
              spool + 0.2,
            );
          }
          const turns = d.level ? 3 : 7;
          for (let k = 0; k < turns; k++)
            pipe(
              d,
              key,
              ".winding" + k,
              "beam",
              pos(x, r + 0.026, v - 0.4 + (0.76 / turns) * (k + 0.5)),
              0.025,
              r * 0.76,
              2,
            );
        }
      }
    } else {
      const h = 0.68 + 0.38 * d.random("receiving.crate" + i),
        n = width > 10.5 && long > 10 ? 2 : 1;
      for (let j = 0; j < n; j++) {
        const x = u - (j ? 1.7 : 0),
          k = "stack" + i + "." + j;
        box(k + ".runnerL", "Foundation", "wood", x - 0.48, 0.105, v, 0.18, 0.16, 1.3);
        box(k + ".runnerR", "Foundation", "wood", x + 0.48, 0.105, v, 0.18, 0.16, 1.3);
        box(k + ".deck", "CladdingPanel", "wood", x, 0.235, v, 1.4, 0.1, 1.3);
        box(k + ".crate", "CladdingPanel", "wood", x, 0.285 + h / 2, v, 1.3, h, 1.22);
        if (p.receiving > 0.55 && j === 0)
          box(k + ".top", "CladdingPanel", "wood", x, 0.285 + h + 0.25, v - 0.14, 1.1, 0.5, 0.92);
        if (d.level < 2)
          for (const b of [-1, 1])
            box(
              k + ".band" + b,
              "CladdingPanel",
              "metal",
              x,
              0.29 + h / 2,
              v + b * 0.35,
              1.31,
              h + 0.018,
              0.035,
              false,
            );
      }
    }
  }
}
