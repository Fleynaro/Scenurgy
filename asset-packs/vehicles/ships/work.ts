import { mix } from "./layout";
import { sides, sideID, steps, tag, type Ship, type V, type Paint } from "./mesh";

/** @param seed - Pinned cosmetic variation. @param bay - Fore/aft ordinal.
 * @param lane - Transverse ordinal. @param layer - Stack address.
 * @returns A 32-bit integer addressed by stock position, not loop order.
 * Independent draws prevent a new crane from recolouring existing bays. */
function draw(seed: number, bay: number, lane: number, layer: number) {
  const value =
    seed ^
    Math.imul(bay + 1, 0x9e3779b1) ^
    Math.imul(lane + 1, 0x85ebca77) ^
    Math.imul(layer + 1, 0xc2b2ae3d);
  return Math.imul(value ^ (value >>> 16), 0x45d9f3b) >>> 0;
}
/** @param ship - Prepared boat. @param id - Bay/lane address.
 * @param at - Base centre. @param size - One module's available cell.
 * @param bay - Fore/aft index. @param lane - Across-ship ordinal.
 * Place individual boxes, not a textured rectangle. The horizon representation
 * retains the base owner and stack silhouette but cannot advertise absent lids. */
function stack(ship: Ship, id: string, at: V, size: V, bay: number, lane: number) {
  const { p, seed } = ship,
    [x, y, z] = at,
    [w, h, l] = size;
  const n = Math.max(
    1,
    Math.round(p.layers * (1 - (1 - p.loadFill / 100) * (draw(seed, bay, lane, 91) / 0xffffffff))),
  );
  for (let j = 0; j < n; j++) {
    const index = draw(seed, bay, lane, j) % 5,
      paint: Paint = index < 2 ? "load" : index < 4 ? "accent" : "neutral",
      pos: V = [x, y + h * (j + 0.5), z],
      top = j === n - 1,
      outside = lane === 0 || lane === p.lanes - 1,
      detailed = outside || top || bay === 0 || bay === p.bays - 1;
    ship.add(
      id + "x" + tag(j),
      "Container",
      pos,
      detailed ? [paint, "dark"] : [paint],
      (m) => {
        if (m.level === 2) {
          m.box(paint, [x, y + n * h * 0.5, z], [w * 0.984, n * h, l * 0.974]);
          return;
        }
        m.box(paint, pos, [w * 0.974, h * 0.979, l * 0.969]);
        if (m.level || !detailed) return;
        // A small number of dark corrugation reveals read as vertical seams.
        // Put them only on exposed surfaces; hidden container sides must not
        // make a dense hold cost the square of the visible hull perimeter.
        for (const s of sides) {
          if (s < 0 ? lane === 0 : lane === p.lanes - 1) {
            const count = Math.min(8, Math.max(2, Math.floor(l / 1.4)));
            for (let q = 1; q < count; q++) {
              const zz = z + l * (q / count - 0.5) * 0.964,
                x1 = x + s * w * 0.488,
                breadth = l * 0.004;
              m.face(
                "dark",
                [s, 0, 0],
                [x1, pos[1] - 0.43 * h, zz - breadth],
                [x1, pos[1] + 0.43 * h, zz - breadth],
                [x1, pos[1] + 0.43 * h, zz + breadth],
                [x1, pos[1] - 0.43 * h, zz + breadth],
              );
            }
          }
          if (s < 0 ? bay === 0 : bay === p.bays - 1) {
            const end = z + s * l * 0.486;
            m.face(
              "dark",
              [0, 0, s],
              [x - w * 0.011, pos[1] - h * 0.475, end],
              [x + w * 0.011, pos[1] - h * 0.475, end],
              [x + w * 0.011, pos[1] + h * 0.475, end],
              [x - w * 0.011, pos[1] + h * 0.475, end],
            );
          }
        }
      },
      j === 0 ? 2 : 1,
    );
  }
}
/** @param ship - Static assembly. Allocate working equipment to the larger
 * available end. Calculate the minimum available width per bay to avoid
 * boxes hanging over a tapered bow. Doors always retain their landings. */
export function workingDeck(ship: Ship) {
  const { p, d } = ship,
    y = p.freeboard,
    lo = d.workA,
    hi = d.workB;
  if (p.cargo !== "none") {
    ship.add("load", "CargoBed", [0, y, (lo + hi) / 2]);
    const bays = p.cargo === "carDeck" ? 1 : p.bays;
    for (let b = 0; b < bays; b++) {
      const a = mix(lo, hi, b / bays),
        c = mix(lo, hi, (b + 1) / bays),
        z = (a + c) / 2,
        span = Math.min(d.edge(d.station(a)), d.edge(d.station(c))) * (p.cranes ? 1.6 : 1.81),
        n = p.cargo === "hatches" || p.cargo === "carDeck" ? 1 : p.lanes,
        w = span / n,
        l = (c - a) * 0.97,
        h = p.loadHeight;
      for (let lane = 0; lane < n; lane++) {
        const x = (lane - (n - 1) / 2) * w,
          id = "load.bay" + tag(b) + "x" + tag(lane);
        switch (p.cargo) {
          case "containers":
            stack(ship, id, [x, y, z], [w, h, l], b, lane);
            break;
          case "hatches": {
            const height = Math.min(h, w * 0.21, 1.8);
            ship.box(id, "CargoHatch", "load", [0, y + height / 2, z], [w, height, l]);
            ship.box(
              id + ".cover",
              "CargoHatch",
              "neutral",
              [0, y + height, z],
              [w * 1.02, height * 0.18, l * 1.01],
              1,
            );
            break;
          }
          case "carDeck": {
            const height = p.layers * h;
            ship.box(id, "VehicleGarage", "hull", [0, y + height / 2, z], [w, height, l]);
            ship.box(
              id + ".roof",
              "Roof",
              "house",
              [0, y + height, z],
              [w * 1.008, 0.24, l * 1.002],
            );
            ship.box(
              id + ".band",
              "SheerStripe",
              "stripe",
              [0, y + height * 0.82, z],
              [w * 1.005, height * 0.285, l * 1.002],
            );
            break;
          }
          case "tanks": {
            const r = Math.min(w, l) * 0.45;
            ship.rod(id, "Tank", "neutral", [x, y, z], [x, y + h, z], r);
            ship.rod(
              id + ".collar",
              "FunnelBand",
              "accent",
              [x, y + h * 0.79, z],
              [x, y + h * 0.899, z],
              r * 1.02,
              1,
            );
            ship.rod(
              id + ".cap",
              "CargoHatch",
              "dark",
              [x, y + h, z],
              [x, y + h * 1.13, z],
              r * 0.32,
              1,
            );
            break;
          }
          case "pipes": {
            const r = Math.min(0.34, w * 0.29, h * 0.3);
            ship.rod(
              id,
              "Pipe",
              lane % 2 ? "stack" : "rail",
              [x, y + r, z - l * 0.49],
              [x, y + r, z + l * 0.49],
              r,
            );
            for (const s of sides)
              ship.box(
                id + "." + sideID(s),
                "Mount",
                "dark",
                [x, y + r * 0.5, z + s * l * 0.32],
                [r * 2.4, r, l * 0.095],
                1,
              );
            break;
          }
          case "nets": {
            const r = Math.min(l * 0.38, h * 0.46);
            ship.rod(
              id,
              "NetReel",
              "rope",
              [x - w * 0.4, y + r * 1.25, z],
              [x + w * 0.4, y + r * 1.25, z],
              r,
            );
            for (const s of sides)
              ship.rod(
                id + "." + sideID(s),
                "Frame",
                "accent",
                [x + s * w * 0.4, y + r * 1.25, z],
                [x + s * w * 0.45, y + r * 1.25, z],
                r * 1.25,
              );
            break;
          }
        }
      }
      // A single contact enclosure per bay keeps unloaded doors unblocked;
      // the interior of a stack is not presented as walkable space.
      const height =
        p.cargo === "pipes"
          ? Math.min(0.68, w * 0.58, h * 0.6)
          : p.cargo === "nets"
            ? Math.min(l * 0.38, h * 0.46) * 2.5
            : p.cargo === "hatches"
              ? Math.min(h, w * 0.21, 1.8)
              : p.cargo === "tanks"
                ? h
                : p.layers * h;
      ship.solid("load", [0, y + height / 2, z], [span, height, l]);
    }
  }
  for (let i = 0; i < p.cranes; i++) {
    const id = "derrick" + tag(i),
      s = i % 2 ? -1 : 1,
      t = d.station(mix(lo, hi, (i + 0.5) / p.cranes)),
      x = s * d.edge(t) * 0.876,
      z = d.z(t),
      h = p.craneHeight,
      heel: V = [x, y, z],
      top: V = [x, y + h, z],
      end: V = [x - s * h * 0.49, y + h * 0.86, z + h * 0.33];
    ship.rod(id, "Derrick", "stack", heel, top, h * 0.035);
    ship.rod(id + ".boom", "Boom", "stack", [x, y + h * 0.27, z], end, h * 0.026);
    ship.rod(id + ".tie", "Stay", "dark", top, end, h * 0.007, 1);
    ship.rod(id + ".hoist", "Hoist", "dark", end, [end[0], y + h * 0.66, end[2]], h * 0.005, 1);
  }
  if (p.helipad) {
    const z = (lo + hi) / 2,
      r = Math.min((hi - lo) * 0.39, d.edge(d.station(z)) * 0.6),
      base = y + 0.014;
    ship.add(
      "landing",
      "LandingMark",
      [0, base, z],
      ["roof"],
      (m) => {
        const n = steps(m.level, 36, 18, 9);
        const at = (i: number, k: number): V => [
          r * k * Math.cos((2 * Math.PI * i) / n),
          base,
          z + r * k * Math.sin((2 * Math.PI * i) / n),
        ];
        for (let i = 0; i < n; i++)
          m.face("roof", [0, 1, 0], at(i, 1), at(i + 1, 1), at(i + 1, 0.93), at(i, 0.93));
        for (const s of sides) m.box("roof", [s * r * 0.25, base, z], [r * 0.11, 0.01, r]);
        m.box("roof", [0, base, z], [r * 0.39, 0.01, r * 0.11]);
      },
      1,
    );
  }
}
/** @param ship - Assembly. Tenders and paddle wheels share the local
 * beam, not the house's paint or its window count. */
export function boats(ship: Ship) {
  const { p, d } = ship,
    y = p.freeboard;
  for (const s of sides) {
    for (let i = 0; i < p.boats; i++) {
      const id = "tender" + sideID(s) + tag(i),
        z = d.mid + d.room * ((i + 0.5) / p.boats - 0.5),
        l = Math.min(10, (d.room / p.boats) * 0.75),
        q = Math.min(1.45, l * 0.17),
        x = s * (d.span / 2 + q),
        a = y + p.floorHeight * 0.54;
      ship.add(id, "Tender", [x, a, z], ["stack", "roof"], (m) => {
        // Narrow the dinghy's ends and lower the keel to distinguish it from
        // a life-raft box. Keep a separate davit address at both supports.
        const n = steps(m.level, 9, 5, 3);
        const v = (i: number, side: number, top: boolean): V => {
          const t = i / n;
          return [
            x + side * (top ? 1 : 0.42) * q * (1 - 0.92 * (2 * t - 1) ** 2),
            a + (top ? 0.46 : -0.36) * q,
            z + l * (t - 0.5),
          ];
        };
        for (let j = 0; j < n; j++) {
          for (const u of sides)
            m.face(
              "stack",
              [u, -0.26, 0],
              v(j, u, false),
              v(j, u, true),
              v(j + 1, u, true),
              v(j + 1, u, false),
            );
          m.face(
            "roof",
            [0, 1, 0],
            v(j, -1, true),
            v(j + 1, -1, true),
            v(j + 1, 1, true),
            v(j, 1, true),
          );
          m.face(
            "stack",
            [0, -1, 0],
            v(j, -1, false),
            v(j + 1, -1, false),
            v(j + 1, 1, false),
            v(j, 1, false),
          );
        }
      });
      for (const u of sides)
        ship.rod(
          id + "." + sideID(u),
          "Davit",
          "rail",
          [(s * d.span) / 2, y + p.floorHeight, z + u * l * 0.27],
          [x, a, z + u * l * 0.27],
          q * 0.066,
          1,
        );
    }
    if (p.paddle) {
      const r = p.paddleRadius,
        x = s * (p.beam / 2 + r * 0.24),
        a = r * 0.73,
        id = "wheel" + sideID(s);
      // Sample the rim in its YZ plane, not in the fore/aft profile. Each
      // timber paddle is a genuine swept volume rather than a painted spoke.
      const at = (i: number, k: number): V => [
        x,
        a + r * k * Math.cos((2 * Math.PI * i) / p.paddleBlades),
        r * k * Math.sin((2 * Math.PI * i) / p.paddleBlades),
      ];
      ship.rod(id, "PaddleWheel", "trim", [x - r * 0.23, a, 0], [x + r * 0.23, a, 0], r * 0.17);
      for (let j = 0; j < p.paddleBlades; j++)
        ship.add(id + ".blade" + tag(j), "PaddleFloat", at(j, 0.96), ["load", "spar"], (m) => {
          m.beam("load", at(j, 0.1), at(j, 1), r * 0.055, r * 0.05);
          m.beam("load", at(j, 0.8), at(j + 1, 0.8), r * 0.042, r * 0.055);
          const b = at(j, 1);
          m.beam(
            "spar",
            [x - r * 0.22, b[1], b[2]],
            [x + r * 0.22, b[1], b[2]],
            r * 0.13,
            r * 0.16,
          );
        });
      ship.add(id + ".guard", "WheelGuard", [x, a + r, 0], ["house"], (m) => {
        const n = steps(m.level, 20, 10, 5);
        for (let i = 0; i < n; i++) {
          const b = at((i / n - 0.5) * p.paddleBlades * 0.44, 1.115),
            c = at(((i + 1) / n - 0.5) * p.paddleBlades * 0.44, 1.115);
          m.face(
            "house",
            [0, 1, b[2]],
            [x - r * 0.26, b[1], b[2]],
            [x + r * 0.26, b[1], b[2]],
            [x + r * 0.26, c[1], c[2]],
            [x - r * 0.26, c[1], c[2]],
          );
        }
      });
    }
  }
}
