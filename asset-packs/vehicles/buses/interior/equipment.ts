import type { Deck } from "../layout";
import type { Bus, V } from "../mesh";
import type { Bank, Span } from "./plan";
import { wall } from "./plan";

/** @param b - Section assembly.
 * @param id - Bank span path. @param deck - Ground or upper level.
 * @param bank - Signed aisle boundary. @param bay - Clear longitudinal span.
 * @returns Nothing. Each run terminates at an obstruction. A rail therefore
 * never invites a pole through a stairwell or a doorway. */
export function overhead(b: Bus, id: string, deck: Deck, bank: Bank, bay: Span): void {
  const { p } = b,
    { side } = bank;
  const run = bay.hi - bay.lo - 0.08;
  if (run < 0.32) return;
  const first = bay.hi - 0.04,
    z = (bay.hi + bay.lo) / 2;
  const y = deck.floor,
    x = bank.x + side * 0.022;
  const rail = Math.min(deck.ceiling - 0.07, y + p.railHeight);
  const enabled = p.handrails === "both" || p.handrails === (side < 0 ? "left" : "right");
  if (enabled) {
    const name = id + "rail";
    b.add(
      name,
      "GrabRail",
      [x, rail, z],
      ["rail"],
      (m) => {
        m.rod("rail", [x, rail, first], [x, rail, first - run], 0.016, m.level ? 4 : 8);
      },
      1,
    );
    const n = Math.ceil(run / p.poleSpacing);
    for (let i = 0; i <= n; i++) {
      const u = first - (i * run) / n,
        key = name + ".post" + String(i);
      b.add(
        key,
        "Stanchion",
        [x, y, u],
        ["rail"],
        (m) => {
          m.rod("rail", [x, y, u], [x, deck.ceiling, u], 0.016, m.level ? 4 : 8, false);
        },
        1,
      );
      if (p.stopButtons && !(i % 2)) {
        const at: V = [x, y + 1.15, u];
        b.add(
          key + ".call",
          "StopButton",
          at,
          ["black", "red"],
          (m) => {
            m.box("black", at, [0.041, 0.107, 0.055]);
            m.box("red", [x, y + 1.164, u + 0.03], [0.03, 0.037, 0.011]);
          },
          0,
        );
      }
    }
    // Place handles in equal cells between stanchions, avoiding a loop
    // threaded through a pole even when pitches are commensurable.
    const loops = Math.floor(run / n / p.strapPitch);
    if (p.straps !== "none")
      for (let i = 0; i < n * loops; i++) {
        const u = first - ((i + 0.5) * run) / (n * loops);
        const apex: V = [x, rail - 0.08, u];
        b.add(
          name + ".strap" + String(i),
          "HandStrap",
          apex,
          ["rubber", "rail"],
          (m) => {
            m.beam("rubber", [x, rail, u], apex, 0.024, 0.012);
            const delta = p.straps === "triangle" ? 0 : 0.061;
            for (const s of [-1, 1])
              m.beam(
                "rail",
                [x, apex[1], u + s * delta],
                [x, rail - 0.18, u + s * 0.061],
                0.014,
                0.014,
              );
            if (delta) m.box("rail", apex, [0.014, 0.014, delta * 2]);
            m.box("rail", [x, rail - 0.18, u], [0.014, 0.014, 0.131]);
          },
          0,
        );
      }
  }
  if (p.luggageRack === "none") return;
  const name = id + "rack";
  const width = Math.min(p.rackWidth, bank.width - 0.082);
  if (width < 0.18) return;
  const cx = side * (wall(b) - width / 2);
  // Leave 1.56 m for the tallest chair on a low deck. The tray occupies
  // the outboard side. Vertical partitions take its weight into the roof.
  const h = Math.min(0.36, deck.ceiling - y - 1.56),
    base = deck.ceiling - h;
  const n = Math.ceil(run / 0.92);
  b.add(
    name,
    "LuggageRack",
    [cx, base, z],
    ["trim", "steel"],
    (m) => {
      m.box("trim", [cx, base + 0.016, z], [width, 0.032, run]);
      for (let i = 0; i <= n; i++)
        m.box("steel", [cx, base + h / 2, first - (run * i) / n], [width, h, 0.019]);
      m.box("steel", [cx - side * (width / 2 - 0.009), base + 0.06, z], [0.018, 0.06, run]);
    },
    1,
  );
  for (let i = 0; i < n; i++) {
    const u = first - ((i + 0.5) * run) / n;
    if (p.luggageRack === "enclosed") {
      const edge = cx - (side * width) / 2;
      b.add(
        name + ".door" + String(i),
        "RackDoor",
        [edge, base + h / 2, u],
        ["trim", "steel"],
        (m) => {
          m.box("trim", [edge, base + h / 2, u], [0.02, h - 0.014, run / n - 0.025]);
          m.box("steel", [edge - side * 0.013, base + 0.09, u], [0.012, 0.026, 0.115]);
        },
        1,
      );
    } else {
      // A local integer hash decouples occupancy from traversal order,
      // changes in lighting or a different number of rail supports.
      const percent = (Math.imul(b.seed + Math.round(u * 100) + side * 13, 2654435761) >>> 0) % 100;
      if (percent >= p.luggage) continue;
      const bag: V = [cx, base + 0.032 + h * 0.29, u];
      const paint = i % 2 ? "fabric" : "dash";
      b.add(
        name + ".case" + String(i),
        "Suitcase",
        bag,
        [paint, "rubber"],
        (m) => {
          m.box(paint, bag, [width * 0.77, h * 0.58, (run / n) * 0.73]);
          m.box("rubber", [cx, bag[1] + h * 0.29, u], [0.038, 0.027, 0.13]);
        },
        0,
      );
    }
  }
}

/** @param b - Assembly. @param id - Deck address.
 * @param deck - Mounting surface. @param bay - Clear ceiling run.
 * @returns Nothing. Lenses use the existing lamp material. No dynamic
 * light source or per-lamp draw is created in the worker. */
export function lights(b: Bus, id: string, deck: Deck, bay: Span): void {
  const { p } = b;
  const run = bay.hi - bay.lo;
  if (p.saloonLights === "none" || run < 0.32) return;
  const n = Math.ceil(run / p.lightSpacing),
    y = deck.ceiling;
  for (let i = 0; i < n; i++) {
    const z = bay.hi - ((i + 0.5) * run) / n;
    const width = p.saloonLights === "panels" ? 0.248 : 0.116;
    b.add(
      id + "light" + String(i),
      "CeilingLamp",
      [0, y, z],
      ["trim", "head"],
      (m) => {
        if (p.saloonLights === "round") {
          m.rod("trim", [0, y, z], [0, y - 0.028, z], 0.131, m.level ? 6 : 14);
          m.rod("head", [0, y - 0.028, z], [0, y - 0.042, z], 0.106, m.level ? 6 : 14);
        } else {
          const length = (run / n) * (p.saloonLights === "strips" ? 0.92 : 0.52);
          m.box("trim", [0, y - 0.014, z], [width, 0.028, length]);
          m.box("head", [0, y - 0.035, z], [width - 0.022, 0.014, length - 0.035]);
        }
      },
      1,
    );
  }
}
