import type { V } from "@scenurgy/buildings-pack/houses/draft";
import { point, between, type Shop } from "./stock";

/** @param s - Single survey. @param bay - Axial index. @param i - Plan index.
 * @param a - Lower node on a leg. @param b - Corresponding upper node.
 * @param landing - A deck occupies the start of this bay.
 * @param parent - Owner. Feeds and climbing rails splice at bay lines, not as
 * one top-to-bottom stick that could bridge a broken bay. */
function services(s: Shop, bay: number, i: number, a: V, b: V, parent: string, landing: boolean) {
  const { d, p, detail } = s,
    angle = s.yaw + i * s.step,
    g = s.node(bay).g,
    change = s.node(bay + 1).g - g;
  const edge = (t: number) => (g + change * t) * 0.5;
  // The straight leg's chord determines all offsets. Rungs never drift
  // because of nonlinear tower taper or a changing width in the next bay.
  const at = (t: number, u: number, v: number): V => {
    const [x, y, z] = between(a, b, t),
      sn = Math.sin(angle),
      cs = Math.cos(angle);
    return [x + cs * u + sn * v, y, z - sn * u + cs * v];
  };
  const path = parent + ".access" + String(i);
  if (i < p.feeders && detail >= 0) {
    d.beam(
      path + ".feed",
      "FeederBundle",
      "dark",
      at(0, 0, -edge(0) - 0.025),
      at(1, 0, -edge(1) - 0.025),
      0.13,
      0.09,
      { parent },
    );
    if (detail >= 2)
      for (const t of [0.25, 0.5, 0.75])
        d.beam(
          path + ".clamp" + String(t * 4),
          "CableClamp",
          "metal",
          at(t, 0, -edge(t) - 0.025),
          at(t, 0, 0),
          0.08,
          0.15,
          { parent },
        );
  }
  if (i !== 0 || !p.ladder || detail < 0) return;
  const half = Math.max(0.15, p.ladder / 2),
    offset = (t: number) => edge(t) + 0.14;
  // A rung under a service lid cannot be reached. Trim the upper
  // run to grade on the plate and resume with one full step of rise.
  const start = landing ? p.slab / (b[1] - a[1]) : 0;
  if (start >= 1) return;
  for (const side of [-1, 1]) {
    d.beam(
      path + ".stile" + String(side),
      "LadderRail",
      "metal",
      at(start, side * half, offset(start)),
      at(1, side * half, offset(1)),
      0.054,
      0.047,
      { parent },
    );
  }
  // Round to an integral count for even spacing; omit the top duplicate.
  const steps = Math.max(1, Math.round(((1 - start) * (b[1] - a[1])) / p.rung));
  for (let j = 0; j < steps; j++) {
    const t = start + ((1 - start) * j) / steps;
    if ((!landing || j > 0) && (detail >= 1 || j === (landing ? 1 : 0)))
      d.beam(
        path + ".step" + String(j),
        "LadderRung",
        "metal",
        at(t, -half, offset(t)),
        at(t, half, offset(t)),
        0.034,
        0.036,
        { parent },
      );
    if ((j === 0 && !landing) || (detail >= 1 && j % 9 === (landing ? 1 : 0)))
      d.beam(
        path + ".shoe" + String(j),
        "LadderBracket",
        "metal",
        at(t, 0, 0),
        at(t, 0, offset(t)),
        0.07,
        0.07,
        { parent },
      );
  }
}

/** @param s - Survey. @param index - Vertical bay.
 * @param landing - Whether a service deck sits on the lower ring.
 * @returns Nothing. Every side joins the same lower/upper nodes as its
 * neighbours. A crossed panel can be reduced to alternating diagonals;
 * diamond and V webs keep the tie junctions their braces actually touch. */
export function frame(s: Shop, index: number, landing: boolean) {
  const { d, p, detail } = s,
    lo = s.node(index),
    hi = s.node(index + 1);
  const parent = "bay" + String(index),
    role = s.band((lo.y + hi.y) / 2);
  d.group(parent, "TowerBay", [0, (lo.y + hi.y) / 2, 0], "building");
  const cast = (index + 0.5) / p.stages < p.concrete;
  for (let i = 0; i < p.sides; i++) {
    const a = s.yaw + (i + index * p.clock) * s.step,
      b = a + s.step,
      path = parent + ".leg" + String(i);
    // A ruled hyperboloid consists of two sets of straight, counter-wound
    // generators between the SAME two rings. Re-index by whole stations so
    // each crown weld receives both systems. Keep sweeps short of a diameter.
    const shift = Math.min(p.twist, Math.max(1, Math.floor(0.3 * p.sides)));
    const up = a + (shift + p.clock) * s.step;
    const back = point(a + (p.clock - shift) * s.step, hi.r, hi.y);
    const p0 = point(a, lo.r, lo.y),
      p1 = point(up, hi.r, hi.y),
      q0 = point(b, lo.r, lo.y),
      q1 = point(up + s.step, hi.r, hi.y);
    if (index === 0) {
      const w = Math.min(p.pad, p.base * Math.sin(s.step / 2) * 1.7);
      d.box(
        "foot" + String(i),
        "Foundation",
        "stone",
        point(a, p.base, p.foot / 2),
        [w, p.foot, w],
        { solid: true, rotateY: a },
      );
      if (detail >= 0) {
        d.box(path + ".sole", "BasePlate", "metal", p0, [w * 0.82, 0.14, w * 0.82], {
          rotateY: a,
          parent,
        });
        if (detail >= 2)
          for (let j = 0; j < 4; j++) {
            const [x, y, z] = point(a + Math.PI / 4 + (j * Math.PI) / 2, 0.45 * w, 0.13);
            d.box(
              path + ".pin" + String(j),
              "AnchorNut",
              "dark",
              [p0[0] + x, p0[1] + y, p0[2] + z],
              [0.12, 0.17, 0.12],
              { parent, rotateY: a },
            );
          }
      }
    }
    const g = lo.g;
    d.beam(path, "TowerLeg", cast ? "wall" : role, p0, p1, g, g, { solid: true, parent });
    if (p.gusset && detail >= 0) {
      const size = g * (1 + 0.6 * p.gusset);
      d.box(path + ".joint", "JointCollar", "metal", p1, [size, size * 0.69, size], {
        rotateY: up,
        parent,
      });
      if (detail >= 2) {
        // The seam straps cross the node and actually meet both chord ends.
        d.box(
          path + ".strap",
          "SpliceStrap",
          role,
          point(up, hi.r + 0.45 * size, hi.y),
          [0.69 * size, 1.58 * size, 0.15 * size],
          { rotateY: up, parent },
        );
      }
    }
    const width = g * p.belt;
    d.beam(path + ".belt", "TieBeam", role, p1, q1, width, width, { parent });
    if (!index) d.beam(path + ".bottom", "TieBeam", role, p0, q0, width, width, { parent });
    if (detail >= 0)
      for (let j = 1; j <= p.intermediate; j++) {
        const t = j / (p.intermediate + 1);
        d.beam(
          path + ".tie" + String(j),
          "TieBeam",
          role,
          between(p0, p1, t),
          between(q0, q1, t),
          width * 0.56,
          width * 0.56,
          { parent },
        );
      }
    const finish = d.random(path + ".paint") < p.contrast ? role : "metal";
    const brace = (j: number, from: V, to: V) => {
      d.beam(path + ".web" + String(j), "Truss", finish, from, to, g * p.web, g * p.web * 0.78, {
        parent,
      });
    };
    const center = between(p1, q1);
    if (shift) {
      d.beam(
        path + ".reverse",
        "TowerLeg",
        cast ? "wall" : finish,
        p0,
        back,
        g * p.web,
        g * p.web,
        { solid: true, parent },
      );
    } else if (p.brace === "diamond") {
      const l = between(p0, p1),
        r = between(q0, q1),
        bottom = between(p0, q0);
      brace(0, l, center);
      brace(1, r, center);
      brace(2, bottom, l);
      brace(3, bottom, r);
    } else if (p.brace === "chevron") {
      brace(0, p0, center);
      brace(1, q0, center);
    } else {
      if (index % 2 === 0 || (p.brace === "cross" && detail > -2)) brace(0, p0, q1);
      if (index % 2 !== 0 || (p.brace === "cross" && detail > -2)) brace(1, q0, p1);
    }
    // Straight service rails belong to a continuous chord path. The
    // counter-wound cage has no straight ladder plane across the ring.
    if (!shift && !p.clock) services(s, index, i, p0, p1, parent, landing);
  }
  if (p.core) {
    // Use the apothem of the leg polygon rather than its circumradius. The
    // nominal shaft can never occupy the angle between two slender legs.
    const radius = (r: number) => Math.max(0.15, r * p.core * Math.cos(s.step / 2));
    if (!index)
      d.box(
        "pierBase",
        "Foundation",
        "stone",
        [0, p.foot / 2, 0],
        [2 * radius(lo.r), p.foot, 2 * radius(lo.r)],
        { solid: true },
      );
    s.drum(
      parent + ".pier",
      "Pier",
      "wall",
      lo.y,
      hi.y - lo.y,
      radius(lo.r),
      radius(hi.r),
      parent,
      s.segments,
      true,
    );
  }
}
