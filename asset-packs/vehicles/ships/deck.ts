import { tier } from "./house";
import { middle, sideID, sides, steps, tag, type Ship, type V } from "./mesh";

/** @param ship - Working ship. Surface rails sweep with the sheer, not a
 * box around the design beam. Handrails and posts are deliberately separate
 * Vision targets. No cross-rail is drawn over the fore or aft approaches. */
export function fitDeck(ship: Ship) {
  const { p, d } = ship,
    y = p.freeboard;
  for (const s of sides) {
    const id = "rim" + sideID(s);
    const at = (t: number, h = 0): V => [s * d.edge(t) * 0.988, d.top(t) + h, d.z(t)];
    ship.add(id, "Railing", at(0.5));
    if (p.rail !== "none") {
      if (p.rail === "bulwark")
        ship.add(id + ".screen", "Bulkhead", at(0.5, p.railHeight / 2), ["hull", "trim"], (m) => {
          const n = steps(m.level, 60, 30, 10);
          for (let i = 0; i < n; i++) {
            const a = i / n,
              b = (i + 1) / n;
            m.face("hull", [s, 0, 0], at(a), at(b), at(b, p.railHeight), at(a, p.railHeight));
            if (m.level < 2) m.beam("trim", at(a, p.railHeight), at(b, p.railHeight), 0.095, 0.075);
          }
        });
      else {
        const thick = p.rail === "timber" ? 0.095 : 0.036;
        for (let j = 0; j < p.rails; j++) {
          const h = p.railHeight * (1 - j / p.rails);
          ship.add(
            id + ".course" + tag(j),
            "Railing",
            at(0.5, h),
            ["rail"],
            (m) => {
              const n = steps(m.level, 60, 30, 10);
              for (let i = 0; i < n; i++)
                m.beam("rail", at(i / n, h), at((i + 1) / n, h), thick, thick);
            },
            j ? 0 : 1,
          );
        }
        for (let j = 0; j <= p.stanchions; j++) {
          const t = j / p.stanchions;
          ship.box(
            id + ".post" + tag(j),
            "Stanchion",
            "rail",
            at(t, p.railHeight / 2),
            [thick, p.railHeight, thick],
            j % 3 === 0 ? 1 : 0,
          );
        }
      }
    }
    for (let j = 0; j < p.bollards; j++) {
      const t = 0.12 + (0.76 * (j + 0.5)) / p.bollards,
        [x, , z] = at(t),
        owner = id + ".cleat" + tag(j),
        a: V = [x * 0.94, y, z],
        h = Math.min(0.6, p.beam * 0.035);
      ship.add(
        owner,
        "Bollard",
        a,
        ["dark", "trim"],
        (m) => {
          m.rod("dark", a, [a[0], y + h, z], h * 0.38, 8);
          m.rod("trim", [a[0], y + h, z], [a[0], y + 1.19 * h, z], h * 0.53, 8);
        },
        0,
      );
      ship.ports.push({ id: owner, at: [a[0], y + h, z], axis: 0, kind: "mooring" });
    }
    for (let j = 0; j < p.fenders; j++) {
      const t = 0.14 + (0.72 * (j + 0.5)) / p.fenders,
        [x, , z] = at(t),
        r = Math.min(0.42, p.freeboard * 0.13, p.beam * 0.056),
        a: V = [x + s * r, y - r * 3, z],
        b: V = [x + s * r, y - r * 0.25, z];
      ship.rod(id + ".fender" + tag(j), "Fender", "rubber", a, b, r, 1);
      ship.rod(
        id + ".fender" + tag(j) + ".line",
        "Stay",
        "rope",
        b,
        at(t, p.railHeight * 0.72),
        0.016,
        0,
      );
    }
    if (p.lights)
      ship.box(
        id + ".light",
        "NavigationLight",
        s < 0 ? "red" : "green",
        at(0.76, p.railHeight),
        [0.12, 0.12, 0.24],
        1,
      );
    // Extend an oar from the shell to a broad blade. This is a static pose;
    // port and starboard share a stroke, not an animation or powered joint.
    for (let j = 0; j < p.oars; j++) {
      const t = 0.18 + (0.62 * (j + 0.5)) / p.oars,
        [x, , z] = at(t),
        l = p.oarLength,
        a: V = [x, y + 0.18, z],
        b: V = [x + s * l, 0, z - l * 0.18];
      ship.add(
        id + ".oar" + tag(j),
        "Oar",
        middle(a, b),
        ["spar", "trim"],
        (m) => {
          m.beam("spar", a, b, 0.065, 0.065);
          m.beam("trim", b, [b[0] + s * l * 0.21, -y * 0.2, b[2] - 0.038 * l], 0.22, 0.045);
        },
        1,
      );
    }
    const rise = s < 0 ? p.poop : p.forecastle;
    if (rise > 0) {
      // The end tenth was excluded from the deckhouse and threshold reservations.
      // A stepped end therefore cannot silently cover a requested entrance.
      const t = s < 0 ? 0.06 : 0.94;
      ship.add(
        s < 0 ? "quarter" : "castle",
        s < 0 ? "Quarterdeck" : "Forecastle",
        [0, d.top(t), d.z(t)],
        ["hull", "deck", "trim"],
        (m) => {
          const n = steps(m.level, 12, 6, 3);
          const q = (i: number, side: number, u: number): V => {
            const v = (s < 0 ? 0 : 0.9) + (0.1 * i) / n;
            return [side * d.edge(v) * 0.97, d.top(v) + u * rise, d.z(v)];
          };
          for (let i = 0; i < n; i++) {
            m.face("deck", [0, 1, 0], q(i, -1, 1), q(i, 1, 1), q(i + 1, 1, 1), q(i + 1, -1, 1));
            for (const side of sides) {
              m.face(
                "hull",
                [side, 0, 0],
                q(i, side, 0),
                q(i, side, 1),
                q(i + 1, side, 1),
                q(i + 1, side, 0),
              );
              m.beam("trim", q(i, side, 1), q(i + 1, side, 1), 0.125, 0.12);
            }
          }
          for (const side of sides) {
            const i = side < 0 ? 0 : n;
            m.face("hull", [0, 0, side], q(i, -1, 0), q(i, -1, 1), q(i, 1, 1), q(i, 1, 0));
          }
        },
      );
    }
  }
  if (p.terrace) {
    const width = d.edge(0) * 1.93;
    ship.box(
      "terrace",
      "SwimPlatform",
      "deck",
      [0, d.top(0) - 0.12, -(p.length + p.terraceDepth) / 2],
      [width, 0.24, p.terraceDepth],
    );
    for (const s of sides)
      ship.rod(
        "terrace." + sideID(s),
        "Mount",
        "trim",
        [s * width * 0.37, d.top(0) - 0.21, -p.length / 2 - p.terraceDepth * 0.85],
        [s * width * 0.37, d.top(0) - 0.5, -p.length / 2 + p.length * 0.024],
        0.048,
        1,
      );
  }
}
/** @param ship - Vessel. @returns Roof or open-deck mount. A profile shared
 * by steam, travel and sailing requests also admits vessels without a bridge. */
export function roofStation(ship: Ship) {
  const { p } = ship;
  if (!p.decks) return { half: p.beam * 0.27, y: p.freeboard, z: 0, length: p.length * 0.6 };
  const t = tier(ship, p.decks - 1);
  return { ...t, y: t.y + p.floorHeight };
}
/** @param ship - Empty prepared roof. Funnel collars retain cross section as
 * the axis leans: use a single affine generator instead of arbitrarily rotated rings. */
export function fitRoof(ship: Ship) {
  const { p } = ship,
    { half, y, z, length } = roofStation(ship);
  for (let i = 0; i < p.funnels; i++) {
    const id = "stack" + tag(i),
      start = z + length * (((i + 0.5) * 0.72) / p.funnels - 0.46),
      at = (t: number): V => [
        0,
        y + p.stackHeight * t,
        start - Math.tan((Math.PI * p.stackRake) / 180) * p.stackHeight * t,
      ];
    ship.rod(id, "Stack", "stack", at(0), at(1), p.stackWidth / 2);
    ship.rod(id + ".lip", "FunnelBand", "dark", at(0.84), at(1.01), p.stackWidth * 0.52);
    for (let j = 0; j < p.stackBands; j++) {
      const u = 0.79 - j * 0.115;
      ship.rod(
        id + ".stripe" + tag(j),
        "FunnelBand",
        j % 2 ? "band" : "house",
        at(u - 0.055),
        at(u),
        p.stackWidth * 0.505,
        1,
      );
    }
  }
  if (p.arch !== "none") {
    const root = z + length * (p.funnels ? 0.38 : 0.08),
      h = p.towerHeight,
      r = Math.min(half * 0.72, h * 0.38),
      top: V = [0, y + h, root - h * 0.16],
      lattice = p.arch === "lattice",
      base: V = [0, y, root];
    ship.add("top", "Tower", base);
    for (const s of sides) {
      const start: V = [s * r, y, root],
        end: V = [s * r * 0.4, top[1], top[2]];
      ship.add("top." + sideID(s), "Arch", middle(start, end), ["house", "trim"], (m) => {
        if (p.arch === "plain") m.rod("trim", start, end, Math.min(r * 0.13, 0.16), 6);
        else {
          m.beam(
            "house",
            start,
            end,
            r * (lattice ? 0.07 : 0.19),
            Math.min(length * 0.3, h * 0.22),
          );
          if (p.arch === "tower") m.face("house", [0, 0, 1], base, start, end, top);
          if (lattice && m.level !== 2)
            for (let j = 0; j < 5; j++) {
              const at = (t: number, sign: number): V => [
                sign * r * (1 - 0.6 * t),
                y + t * h,
                root - t * h * 0.16,
              ];
              m.beam("trim", at(j / 5, s), at((j + 1) / 5, -s), 0.08, 0.07);
            }
        }
      });
    }
    ship.box("top.beam", "Arch", "house", top, [
      r * 1.55,
      h * 0.07,
      Math.min(length * 0.3, h * 0.2),
    ]);
    for (let j = 0; j < p.antennae; j++) {
      const x = r * (((j + 0.5) * 1.3) / p.antennae - 0.65);
      ship.rod(
        "top.whip" + tag(j),
        "Whip",
        "trim",
        [x, top[1], top[2]],
        [x, y + h * (1.18 + 0.08 * (j % 3)), top[2] - 0.04 * h],
        Math.min(0.052, h * 0.007),
        1,
      );
    }
    for (let j = 0; j < p.domes; j++) {
      const x = r * (((j + 0.5) * 1.25) / p.domes - 0.625),
        rad = Math.min((r * 0.5) / p.domes, h * 0.17),
        at: V = [x, top[1] + h * 0.035, top[2]];
      ship.add("top.dome" + tag(j), "Dome", at, ["roof"], (m) => {
        const n = steps(m.level, 12, 8, 5),
          bands = steps(m.level, 5, 3, 1);
        const point = (i: number, k: number): V => {
          const a = (2 * Math.PI * i) / n,
            b = (Math.PI * k) / (2 * bands);
          return [
            x + rad * Math.cos(a) * Math.cos(b),
            at[1] + rad * Math.sin(b),
            at[2] + rad * Math.sin(a) * Math.cos(b),
          ];
        };
        for (let i = 0; i < n; i++)
          for (let k = 0; k < bands; k++) {
            const a = point(i, k),
              b = point(i + 1, k),
              c = point(i + 1, k + 1);
            m.face(
              "roof",
              [a[0] - x, rad * 0.25, a[2] - at[2]],
              a,
              b,
              c,
              k + 1 === bands ? undefined : point(i, k + 1),
            );
          }
      });
    }
  }
  if (p.awning) {
    const b = z - 0.27 * length,
      h = 2.15;
    ship.box("shade", "Awning", "sail", [0, y + h, b], [half * 1.82, 0.08, length * 0.38]);
    for (const a of sides)
      for (const s of sides) {
        const x = s * half * 0.84,
          l = b + a * length * 0.16;
        ship.rod(
          "shade." + sideID(s) + sideID(a),
          "Mount",
          "trim",
          [x, y, l],
          [x, y + h, l],
          0.045,
          1,
        );
      }
  }
}
