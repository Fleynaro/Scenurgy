import { receivingYard } from "./receiving";
import { serviceApron } from "./apron";
import { pipeYard } from "./pipe-yard";
import type { Draft } from "../houses/draft";
import { bookGate } from "../houses/gallery-motion";
import { pipe } from "../industrial/roundStock";
import type { Thermal, thermalPlan } from "./parameters";

type Plan = ReturnType<typeof thermalPlan>;

/** @param d - One representation. @param plan - Cell boundaries in site metres.
 * @param p - Admitted lane and rack controls. The centre slab supports the
 * drive even where an asymmetric bank leaves clear ground at the origin.
 * Its top is 1 mm below the individual footings to avoid coplanar faces. */
export function yard(d: Draft, plan: Plan, p: Thermal) {
  const x = plan.width / 2,
    z = plan.depth / 2;
  d.group("yard", "IndustrialHall", [0, 0, 0], "building");
  d.box("yard.paving", "Foundation", "stone", [0, -0.08, 0], [plan.width, 0.158, plan.depth], {
    parent: "yard",
    solid: true,
  });
  serviceApron(d, plan, p);
  pipeYard(d, plan, p);
  receivingYard(d, plan, p);
  if (p.racks) rack(d, plan, p);
  if (!p.fence) return;
  const inset = 0.9,
    front = z - inset,
    side = x - inset,
    mouth = p.lane / 2;
  /** @param key - Boundary identity. @param cx - Run midpoint X.
   * @param cz - Run midpoint Z. @param length - Total length.
   * @param vertical - Parallel to Z. Far keeps the same gate aperture
   * and footprint; individual piers and projecting caps are expendable. */
  function run(key: string, cx: number, cz: number, length: number, vertical = false) {
    const n = d.level === 2 ? 1 : Math.ceil(length / 4.5),
      span = length / n;
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) * span - length / 2;
      const id = "yard." + key + String(i),
        opt = { parent: "yard", rotateY: vertical ? Math.PI / 2 : 0 };
      const ax = cx + (vertical ? 0 : t),
        az = cz + (vertical ? t : 0);
      d.box(id, "ExteriorWall", "floor", [ax, 1.09, az], [span, 2.18, 0.15], opt);
      if (d.level === 2) continue;
      d.box(
        id + ".post",
        "WallPier",
        "floor",
        [ax - (vertical ? 0 : span / 2), 1.16, az - (vertical ? span / 2 : 0)],
        [0.25, 2.32, 0.27],
        opt,
      );
      if (!d.level) d.box(id + ".cap", "WallPlate", "trim", [ax, 2.2, az], [span, 0.06, 0.22], opt);
    }
  }
  run("west", -side, 0, 2 * front, true);
  run("east", side, 0, 2 * front, true);
  run("rear", 0, -front, 2 * side);
  for (const sign of [-1, 1]) {
    const name = sign < 0 ? "left" : "right",
      a = mouth + 0.18;
    run(name, (sign * (side + a)) / 2, front, side - a);
    d.box(
      "yard." + name + ".post",
      "DoorJamb",
      "floor",
      [sign * a, 1.41, front],
      [0.36, 2.82, 0.42],
      { parent: "yard", solid: true },
    );
  }
  // Each leaf opens into the court rather than sweeping the public street.
  // Capture exactly the pieces created for this occurrence, never a regex.
  const leaves = [-1, 1].map((sign) => {
    const owner = sign < 0 ? "yard.gate.l" : "yard.gate.r",
      from = d.shapes.length;
    d.group(owner, "ExteriorDoor", [sign * mouth, 0, front], "yard");
    const opt = { parent: owner },
      middle = sign * (mouth / 2 + 0.01);
    d.box(
      owner + ".plate",
      "DoorPanel",
      "panel",
      [middle, 1.17, front],
      [mouth - 0.02, 2.2, 0.1],
      opt,
    );
    if (d.level < 2) {
      d.beam(
        owner + ".bar",
        "KneeBrace",
        "metal",
        [sign * mouth, 0.16, front + 0.07],
        [sign * 0.08, 2.16, front + 0.07],
        0.08,
        0.06,
        opt,
      );
      d.box(
        owner + ".grip",
        "Handrail",
        "dark",
        [sign * 0.19, 1.06, front + 0.11],
        [0.06, 0.43, 0.15],
        opt,
      );
    }
    return {
      from,
      parts: new Set(d.shapes.slice(from).map((s) => s.id)),
      pivot: [sign * mouth, 0, front] as const,
      radians: (-sign * Math.PI) / 2,
    };
  });
  // Gallery presets keep their original defaults. A surveyed world
  // approach can instead mount the leaves in their actual open position.
  bookGate(d, ["yard", "gate"], "Yard entrance", p.gateOpen ? 1 : 0, leaves);
}

/** @param d - One site. @param plan - Reserved rear lane.
 * @param p - Number of parallel runs. The spans are facade scenery only.
 * Every horizontal service line shares the Industrial pipe writer; its
 * support arms are separated by at most one visual module, not per pipe. */
function rack(d: Draft, plan: Plan, p: Thermal) {
  const parent = "rack",
    z = plan.rackZ,
    span = plan.width - 2 * (p.lane + 4),
    n = Math.ceil(span / 13);
  d.group(parent, "PipeRack", [0, 0, z], "building");
  for (let j = 0; j < p.racks; j++)
    pipe(
      d,
      parent,
      ".line" + String(j),
      j % 3 === 1 ? "accent" : "metal",
      [-span / 2, 5.92, z + (j - (p.racks - 1) / 2) * 0.91],
      span,
      0.34,
      0,
    );
  for (let i = 0; i <= n; i++) {
    const x = (i / n - 0.5) * span,
      id = "rack.station" + String(i);
    d.box(id + ".arm", "PipeBent", "rail", [x, 5.44, z], [0.33, 0.3, p.racks * 0.91 + 0.5], {
      parent,
    });
    d.box(id + ".stem", "PipeBent", "rail", [x, 2.65, z], [0.37, 5.3, 0.37], { parent });
    d.box(id + ".shoe", "Foundation", "floor", [x, 0.26, z], [1.14, 0.52, 1.14], { parent });
    if (!d.level)
      for (const s of [-1, 1])
        d.beam(
          id + (s < 0 ? ".l" : ".r"),
          "KneeBrace",
          "metal",
          [x, 4.1, z],
          [x, 5.34, z + s * p.racks * 0.38],
          0.14,
          0.14,
          { parent },
        );
  }
}
