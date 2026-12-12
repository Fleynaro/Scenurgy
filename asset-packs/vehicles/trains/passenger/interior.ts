import type { Car, V } from "../mesh";
import { baggage, dining, sleeping, staircase } from "./accommodation";
import type { Bay, Layout } from "./layout";
import { centre, mix, span } from "./layout";

/** @param t - Car inventory. @param s - Common floor plan.
 * @param id - Saloon run prefix. @param r - Available longitudinal interval.
 * @param y - Floor surface in metres. Rows are centred in equal pitch cells.
 * The support belongs to a seat bank and each independently usable cushion
 * and backrest pair has a single port on its actual upper surface. */
function seating(t: Car, s: Layout, id: string, r: Bay, y: number) {
  const { p } = t;
  const layout = p.coachSeats === "auto" ? (s.urban ? "longitudinal" : "twoPlusTwo") : p.coachSeats;
  if (layout === "empty") return;
  const longitudinal = layout === "longitudinal";
  // Two wall-facing places usually occupy the length of a forward-facing
  // row. Keep 70 mm clear at either end for partitions and jamb fittings.
  const count = Math.floor((span(r) - 0.14) / (p.seatPitch * (longitudinal ? 0.58 : 1)));
  if (!count) return;
  const pitch = (span(r) - 0.14) / count;
  const height = mix(0.478, 0.843, p.seatHeight / 100);
  const aisle = mix(0.472, 0.835, p.seatAisle / 100);
  for (const side of [-1, 1]) {
    const places =
      layout === "single" || longitudinal || (layout === "twoPlusOne" && side === 1) ? 1 : 2;
    // The half-aisle limit takes precedence over the nominal seat width.
    // Single seats remain next to the window when a car is unusually wide.
    const width = longitudinal ? 0.475 : Math.min(0.582, (s.half - aisle / 2 - 0.106) / places);
    const edge = s.half - 0.106;
    for (let row = 0; row < count; row++) {
      const z = r.a + 0.07 + pitch * (row + 0.5);
      const key = id + (side === 1 ? ".r" : ".l") + String(row);
      const x = side * (edge - (width * places) / 2);
      const depth = longitudinal ? Math.min(0.66, pitch - 0.021) : 0.47;
      const facing =
        p.seatDirection === "back"
          ? -1
          : p.seatDirection === "centre"
            ? row < count / 2
              ? 1
              : -1
            : p.seatDirection === "facing"
              ? row % 2 === 0
                ? 1
                : -1
              : 1;
      t.add(
        key,
        "SeatBase",
        [x, y + 0.17, z],
        ["gunmetal"],
        (m) => {
          m.box("gunmetal", [x, y + 0.17, z], [width * places * 0.573, 0.34, 0.274]);
        },
        1,
      );
      for (let i = 0; i < places; i++) {
        const chair = key + ".s" + String(i),
          u = side * (edge - width * (i + 0.5));
        const at: V = [u, y + 0.395, z];
        const dx = longitudinal ? (side * (width - 0.075)) / 2 : 0;
        const dz = longitudinal ? 0 : (-facing * (depth - 0.075)) / 2;
        // The seat pan meets its plinth at 340 mm. The seat port remains
        // at 450 mm when headrest covers or armrests are switched off.
        t.add(
          chair,
          "Seat",
          at,
          [p.seatTrim],
          (m) => {
            m.box(p.seatTrim, at, [width - 0.018, 0.11, depth]);
            m.box(
              p.seatTrim,
              [u + dx, y + 0.45 + height / 2, z + dz],
              [longitudinal ? 0.075 : width - 0.018, height, longitudinal ? depth : 0.075],
            );
          },
          1,
        );
        t.port(chair, "seat", [u, y + 0.45, z]);
        if (p.seatHeadrests && !longitudinal)
          t.box(
            chair + ".cover",
            "Headrest",
            "canvas",
            [u, y + 0.41 + height, z + dz],
            [width * 0.7, 0.146, 0.099],
            0,
          );
      }
      if (p.seatArmrests && !longitudinal)
        t.box(
          key + ".arm",
          "Armrest",
          "dash",
          [side * (edge - places * width + 0.014), y + 0.611, z],
          [0.042, 0.059, 0.409],
          0,
        );
    }
  }
}

/** @param t - Current car. @param s - Body layout. @param id - Storey path.
 * @param floor - Actual floor height. @param cap - Clear ceiling.
 * A flat light strip shares the central flat roof width. In lower saloons
 * with a stairwell the centre light remains clear of the one-sided flight. */
function overhead(t: Car, s: Layout, id: string, floor: number, cap: number) {
  const { p } = t,
    length = span(s.space),
    z = centre(s.space),
    y = cap - 0.036;
  if (p.coachLights !== "none") {
    const count = p.coachLights === "strips" ? 1 : Math.max(1, Math.floor(length / 2.21));
    for (let i = 0; i < count; i++) {
      const lamp = id + ".lamp" + String(i),
        w = s.space.a + (length * (i + 0.5)) / count;
      t.box(
        lamp,
        "CeilingLight",
        "light",
        [0, y, w],
        [0.138, 0.072, count === 1 ? length - 0.25 : 0.636],
        1,
      );
    }
  }
  if (!p.coachStraps || s.baggage) return;
  const rail = Math.min(y - 0.08, floor + 1.965);
  t.add(
    id + ".rail",
    "Handrail",
    [0, rail, z],
    ["chrome"],
    (m) => {
      m.rod("chrome", [0, rail, s.space.a], [0, rail, s.space.b], 0.018, 7, false);
      for (const end of [s.space.a + 0.12, s.space.b - 0.12])
        m.rod("chrome", [0, rail, end], [0, cap, end], 0.016, 6, false);
    },
    1,
  );
  const count = Math.floor(length / 1.19);
  for (let j = 0; j < count; j++) {
    const at = s.space.a + (length * (j + 0.5)) / count;
    t.add(
      id + ".rail.loop" + String(j),
      "HandStrap",
      [0, rail - 0.099, at],
      ["strap", "lining"],
      (m) => {
        m.box("strap", [0, rail - 0.093, at], [0.024, 0.186, 0.024]);
        m.box("lining", [0, rail - 0.186, at], [0.139, 0.028, 0.028]);
      },
      0,
    );
  }
}

/** @param t - Current vehicle. @param s - Shared doorway and stair layout.
 * The structural upper deck survives the furniture switch. On both decks,
 * cut the same stair reservation from the usable seating intervals. Upper
 * rows can otherwise run past the lower vestibules. */
export function interior(t: Car, s: Layout) {
  const { p } = t;
  for (const [i, storey] of s.floors.entries()) {
    const upper = i === 1;
    const id = "coach.saloon" + String(i),
      floor = storey.y + (upper ? 0 : 0.014);
    t.add(id, "Saloon", [0, floor, centre(s.space)], [], () => {}, -1);
    if (upper) staircase(t, s, id);
    else
      t.box(
        id + ".floor",
        "DeckFloor",
        p.coachFloor,
        [0, floor - 0.007, centre(s.space)],
        [2 * s.half - 0.018, 0.014, span(s.space)],
      );
    if (!p.coachInterior) continue;
    const cap = s.two && !upper ? s.upper - 0.09 : s.top;
    overhead(t, s, id, floor, cap);
    const runs: Bay[] = [];
    for (const r of upper ? [s.space] : s.walls) {
      if (!s.two || s.stair.a >= r.b || s.stair.b <= r.a) {
        runs.push(r);
        continue;
      }
      // Keep a 400 mm landing free at each end of the flight, independent
      // of which side was selected for the actual opening.
      if (s.stair.a - 0.4 > r.a) runs.push({ a: r.a, b: s.stair.a - 0.4 });
      if (s.stair.b + 0.4 < r.b) runs.push({ a: s.stair.b + 0.4, b: r.b });
    }
    for (const [j, r] of runs.entries()) {
      if (span(r) < 0.73) continue;
      // Hierarchy is segmented by side and by run, preserving the physical
      // occurrence even when adjacent rows share one material draw.
      const key = id + ".bay" + String(j);
      t.add(key, "Saloon", [0, floor, centre(r)], [], () => {}, -1);
      switch (t.d.kind) {
        case "sleeper":
          sleeping(t, s, key, r, floor);
          break;
        case "diner":
          dining(t, s, key, r, floor);
          break;
        case "baggage":
          baggage(t, s, key, r, floor);
          break;
        default:
          seating(t, s, key, r, floor);
          if (p.coachRacks)
            for (const side of [-1, 1]) {
              // Keep the shelf under the curved shoulder even in a high
              // dome and carry its outboard edge into the side wall.
              const h = Math.min(storey.cap - 0.093, floor + 1.886),
                x = side * (s.half - 0.226);
              t.add(
                key + (side < 0 ? ".leftRack" : ".rightRack"),
                "LuggageRack",
                [x, h, centre(r)],
                ["lining", "chrome"],
                (m) => {
                  m.box("lining", [x, h, centre(r)], [0.452, 0.04, span(r)]);
                  m.box("chrome", [x - side * 0.21, h + 0.048, centre(r)], [0.032, 0.058, span(r)]);
                },
                1,
              );
            }
      }
    }
  }
}
