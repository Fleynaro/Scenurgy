import type { Car, Paint, V } from "../mesh";
import type { Bay, Layout } from "./layout";
import { centre, mix, span } from "./layout";

/** @param t - Active car. @param s - Saloon bounds. @param id - Cabins root.
 * @param r - Run clear of boarding points. @param y - Deck surface.
 * Compartment berths run across the body. Their ends reserve a corridor
 * along +X. The pair at each level leaves a sitting bay below the window. */
export function sleeping(t: Car, s: Layout, id: string, r: Bay, y: number) {
  const { p } = t;
  const count = Math.floor(span(r) / p.berthPitch);
  if (!count) return;
  const step = span(r) / count;
  const x0 = -s.half + 0.1,
    x1 = Math.min(s.half - 0.54, x0 + 2.06);
  const mid = (x0 + x1) / 2;
  for (let j = 0; j < count; j++) {
    const key = id + ".room" + String(j),
      z = r.a + step * j;
    // One shared end partition per cabin and a partial sliding panel along
    // the passage. A central gap remains open to the compartment.
    t.add(
      key,
      "Compartment",
      [mid, y, z + step / 2],
      ["wood", "lining"],
      (m) => {
        m.box("wood", [mid, (s.eave + y) / 2, z + 0.024], [x1 - x0, s.eave - y, 0.048]);
        if (j === count - 1)
          m.box("wood", [mid, (s.eave + y) / 2, r.b - 0.024], [x1 - x0, s.eave - y, 0.048]);
        for (const sign of [-1, 1]) {
          const end = z + step / 2 + sign * step * 0.35;
          m.box("lining", [x1 + 0.024, (s.eave + y) / 2, end], [0.048, s.eave - y, 0.3 * step]);
        }
      },
      1,
    );
    for (const sign of [-1, 1]) {
      const at = z + step / 2 + sign * (step / 2 - 0.397);
      const address = key + (sign < 0 ? ".aft" : ".front");
      for (let k = 0; k < (p.berthCount === "four" ? 2 : 1); k++) {
        const bed = address + String(k),
          h = y + 0.438 + k * 0.894;
        t.add(
          bed,
          "Berth",
          [mid, h, at],
          ["wood", "canvas"],
          (m) => {
            m.box("wood", [mid, h - 0.099, at], [x1 - x0, 0.079, 0.658]);
            m.box("canvas", [mid, h, at], [x1 - x0, 0.12, 0.65]);
          },
          1,
        );
        if (k === 0) t.port(bed, "seat", [mid, h + 0.06, at]);
        if (p.berthPillows)
          t.box(
            bed + ".pillow",
            "Pillow",
            "canvas",
            [x0 + 0.228, h + 0.109, at],
            [0.384, 0.098, 0.502],
            0,
          );
      }
    }
    if (p.berthCount === "four" && p.berthLadders) {
      const x = x1 - 0.082,
        w = z + step / 2;
      t.add(
        key + ".ladder",
        "BerthLadder",
        [x, y + 0.631, w],
        ["chrome"],
        (m) => {
          for (const sign of [-1, 1])
            m.box("chrome", [x, y + 0.624, w + sign * 0.165], [0.028, 1.248, 0.028]);
          for (let j = 1; j <= 4; j++) m.box("chrome", [x, y + 0.266 * j, w], [0.028, 0.028, 0.33]);
        },
        0,
      );
    }
  }
}

/** @param t - Diner car. @param s - Interior half width.
 * @param id - Run prefix. @param r - Available length. @param y - Floor.
 * Fit complete booths only. Reserving the first module for a kitchen is
 * conditional on room for at least one full table beyond it. */
export function dining(t: Car, s: Layout, id: string, r: Bay, y: number) {
  const { p } = t,
    serve = p.dinerCounter && r === s.long && span(r) >= 3.35;
  const begin = r.a + (serve ? 1.33 : 0);
  if (serve) {
    t.add(
      id + ".counter",
      "ServiceCounter",
      [-0.55, y + 0.86, r.a + 0.624],
      ["steel", "wood"],
      (m) => {
        m.box("wood", [-0.55, y + 0.461, r.a + 0.624], [0.65, 0.922, 1.117]);
        m.box("steel", [-0.55, y + 0.95, r.a + 0.624], [0.702, 0.056, 1.218]);
      },
      1,
    );
  }
  const count = Math.floor((r.b - begin) / 1.98);
  if (!count) return;
  const pitch = (r.b - begin) / count,
    half = Math.min(pitch * 0.36, 0.894);
  for (const side of [-1, 1]) {
    const w = s.half - 0.406,
      x = side * (s.half - 0.095 - w / 2);
    for (let j = 0; j < count; j++) {
      const booth = id + (side < 0 ? ".l" : ".r") + String(j),
        z = begin + pitch * (j + 0.5);
      t.add(booth, "DiningBooth", [x, y, z], [], () => {}, -1);
      const top: V = [x, y + 0.761, z];
      t.add(
        booth + ".table",
        "DiningTable",
        top,
        [p.dinerTables, "steel"],
        (m) => {
          m.box(p.dinerTables, top, [w * 0.929, 0.058, 0.573]);
          m.box("steel", [x, y + 0.366, z], [0.113, 0.732, 0.113]);
        },
        1,
      );
      for (const direction of [-1, 1]) {
        const chair = booth + (direction < 0 ? ".rear" : ".front");
        const at: V = [x, y + 0.402, z + direction * half];
        t.add(
          chair,
          "Seat",
          at,
          [p.seatTrim, "wood"],
          (m) => {
            m.box(p.seatTrim, at, [w, 0.124, 0.449]);
            m.box(p.seatTrim, [x, y + 0.745, at[2] + direction * 0.183], [w, 0.683, 0.087]);
            m.box("wood", [x, y + 0.17, at[2]], [w * 0.818, 0.34, 0.343]);
          },
          1,
        );
        t.port(chair, "seat", [x, y + 0.464, at[2]]);
      }
      if (p.dinerLamps) {
        const xLamp = x + side * w * 0.33;
        t.add(
          booth + ".lamp",
          "TableLamp",
          [xLamp, y + 0.962, z],
          ["brass", "light"],
          (m) => {
            m.rod("brass", [xLamp, y + 0.79, z], [xLamp, y + 0.997, z], 0.013, 5);
            m.rod("light", [xLamp, y + 0.992, z], [xLamp, y + 1.105, z], 0.084, 8);
          },
          0,
        );
      }
    }
  }
}

/** @param t - Baggage car. @param s - Roof and wall clearance.
 * @param id - Luggage compartment. @param r - Free run. @param y - Floor.
 * Rows of supported shelving flank an open aisle. Case widths are packed
 * into equal slots. Alternating handles and finishes help distinguish them. */
export function baggage(t: Car, s: Layout, id: string, r: Bay, y: number) {
  const { p } = t;
  const levels = p.baggageRacks,
    count = Math.floor(span(r) / 1.22);
  if (!levels || !count) return;
  const pitch = (s.eave - y - 0.088) / levels,
    step = span(r) / count;
  for (const side of [-1, 1]) {
    const key = id + (side < 0 ? ".left" : ".right"),
      x = side * (s.half - 0.397);
    for (let j = 0; j < levels; j++) {
      const rack = key + String(j),
        h = y + 0.068 + pitch * j;
      t.add(
        rack,
        "LuggageRack",
        [x, h, centre(r)],
        ["steel"],
        (m) => {
          m.box("steel", [x, h, centre(r)], [0.657, 0.043, span(r)]);
          for (const z of [r.a + 0.032, r.b - 0.032])
            m.box("steel", [x, h - 0.045 + pitch / 2, z], [0.592, pitch, 0.038]);
        },
        1,
      );
      if (p.baggageCases)
        for (let i = 0; i < count; i++) {
          const z = r.a + step * (i + 0.5),
            height = Math.min(0.383, pitch * 0.734);
          const paint: Paint = (i + j) % 2 === 0 ? "cargo" : "canvas";
          t.add(
            rack + ".case" + String(i),
            "LuggageCase",
            [x, h + 0.022 + height / 2, z],
            [paint, "strap"],
            (m) => {
              m.box(paint, [x, h + 0.022 + height / 2, z], [0.509, height, 0.744]);
              m.box("strap", [x, h + 0.054 + height, z], [0.035, 0.066, 0.193]);
            },
            0,
          );
        }
    }
  }
}

/** @param t - Double-deck car. @param s - Floor plan. @param id - Upper storey.
 * A U-shaped slab has an actual stair opening. All treads rise by the same
 * amount. Their last top coincides with the upper landing, never above it. */
export function staircase(t: Car, s: Layout, id: string) {
  const { p } = t,
    { upper, base, stair, half } = s;
  const side = p.stairSide === "left" ? -1 : 1;
  const w = 0.72,
    x = side * (half - 0.094 - w / 2);
  const rise = upper - base,
    steps = Math.ceil(rise / 0.197),
    tread = span(stair) / steps;
  const lo = x - w / 2,
    hi = x + w / 2;
  const floor = id + ".floor",
    fy = upper - 0.045;
  t.add(floor, "DeckFloor", [0, fy, centre(s.space)], [p.coachFloor], (m) => {
    // Four axis-aligned panels form the exact complement of the stairwell.
    for (const [a, b] of [
      [s.space.a, stair.a],
      [stair.b, s.space.b],
    ] as const) {
      m.box(p.coachFloor, [0, fy, (a + b) / 2], [2 * half - 0.028, 0.09, b - a]);
    }
    for (const [a, b] of [
      [-half + 0.014, lo],
      [hi, half - 0.014],
    ] as const) {
      m.box(p.coachFloor, [(a + b) / 2, fy, centre(stair)], [b - a, 0.09, span(stair)]);
    }
  });
  const key = floor + ".stairs";
  t.add(
    key,
    "Stair",
    [x, base + rise / 2, centre(stair)],
    ["steel"],
    (m) => {
      const drop = rise / steps;
      m.beam("steel", [x, base, stair.a], [x, upper - drop, stair.b], w * 0.88, 0.091);
    },
    1,
  );
  for (let j = 0; j < steps; j++) {
    const h = base + (rise * (j + 1)) / steps;
    t.box(
      key + ".step" + String(j),
      "StairTread",
      p.coachFloor,
      [x, h - 0.034, stair.a + tread * (j + 0.5)],
      [w, 0.068, tread],
      1,
    );
  }
  if (p.stairRails)
    for (const sign of [-1, 1]) {
      const u = x + sign * (w / 2 - 0.029);
      t.add(
        key + (sign < 0 ? ".left" : ".right"),
        "Handrail",
        [u, base + rise / 2 + 0.814, centre(stair)],
        ["chrome"],
        (m) => {
          m.rod("chrome", [u, base + 0.814, stair.a], [u, upper + 0.814, stair.b], 0.023, 7);
          for (const f of [0.09, 0.5, 0.91]) {
            const z = mix(stair.a, stair.b, f),
              h = base + f * rise;
            m.rod("chrome", [u, h, z], [u, h + 0.814, z], 0.016, 6, false);
          }
        },
        1,
      );
    }
}
