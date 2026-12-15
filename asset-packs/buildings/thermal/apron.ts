import type { Draft } from "../houses/draft";
import type { Thermal, thermalPlan } from "./parameters";

type Plan = ReturnType<typeof thermalPlan>;

/** Shared architectural clearance and cabinet shell limit, in metres.
 * Used by the adjacent pipe survey to fit beside this exact visual stock. */
export const cabinetShoulder = 1.5;
export const cabinetBack = (padDepth: number) => Math.min(5.2, padDepth - 1) / 2;

/** @param d - One site drawing in game metres.
 * @param plan - Cold cells and public access lane.
 * @param p - Admitted station controls.
 * Build a connected service circuit inside the survey margins, not scenic
 * road segments laid through tower pads. Separate tiles meet end to end.
 * The survey reserves lane+2 on every side. Leave two metres at the
 * perimeter for fence and narrow verge; keep another 1.5 m inside for
 * shoulders. Width is therefore lane minus those inner shoulders. */
export function serviceApron(d: Draft, plan: Plan, p: Thermal) {
  const x = plan.width / 2,
    z = plan.depth / 2;
  const edge = 2,
    width = p.lane - 1.5,
    inset = edge + width;
  const opt = { parent: "yard", solid: true };
  // The asphalt sits 26 mm above the concrete: a shallow overlay anchored
  // through the 1 mm grade offset, not a hovering marker or coplanar decal.
  const lane = (name: string, cx: number, cz: number, w: number, l: number) =>
    d.box("yard.lane." + name, "Foundation", "beam", [cx, 0, cz], [w, 0.052, l], opt);
  lane("front", 0, z - edge - width / 2, 2 * (x - edge), width);
  lane("rear", 0, -z + edge + width / 2, 2 * (x - edge), width);
  lane("throat", 0, z - edge / 2, p.lane - 0.16, edge);
  for (const sign of [-1, 1]) {
    const side = sign < 0 ? "west" : "east";
    lane(side, sign * (x - edge - width / 2), 0, width, 2 * (z - inset));
  }
  // The nearest cold tower cell stops 0.6 × lane behind the stack
  // reservation. A single cross-aisle fills that gap, never eating into a
  // cooling cell. In a boiler house without towers the rear leg suffices.
  const bank = plan.children.filter((c) => c.role === "tower");
  const last = Math.max(...bank.map((c) => c.z + c.depth / 2));
  if (bank.length) lane("cross", 0, last + p.lane * 0.3, 2 * (x - inset), p.lane * 0.6);
  if (p.services > 0) cabinets(d, plan, p);
  if (d.level === 2) return;
  // Wheel guards identify the corners, never crossing the gate leaves.
  // A single strip of contrasting paint on each post is only needed close up.
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      const ax = sx * (x - inset - 0.42),
        az = sz * (z - inset - 0.42);
      const id = "yard.corner" + (sx < 0 ? "West" : "East") + (sz < 0 ? "Rear" : "Front");
      d.box(id, "GuardPost", "accent", [ax, 0.56, az], [0.22, 1.12, 0.22], opt);
      if (!d.level)
        d.box(id + ".belt", "CladdingPanel", "trim", [ax, 0.87, az], [0.24, 0.16, 0.24], opt);
    }
}

/** @param d - Site survey. @param plan - Cold child reservations.
 * @param p - A zero service weight leaves only the connected access drive.
 * Fill only the lateral unused portion of the flue strip. Restrict placement
 * to the free margins beside its outermost shafts. The aisle at the front,
 * the rack behind the halls and every tower stand remain unobstructed.
 * A large plant can show detached yards on both flanks while a narrow one
 * skips the equipment entirely. No iterative packing or extra hall builder. */
function cabinets(d: Draft, plan: Plan, p: Thermal) {
  const row = plan.children.filter((c) => c.role === "stack");
  const first = row[0];
  if (!first) return;
  const edge = plan.width / 2 - p.lane - 2;
  const foot = Math.max(...row.map((c) => Math.abs(c.x) + c.width / 2));
  // Leave a 1.5 m shoulder on each side, use 7 m as the shortest bay and
  // never exceed three modules per side even on a very wide double lease.
  const run = edge - foot - 2 * cabinetShoulder;
  if (run < 7) return;
  const bays = Math.min(3, Math.max(1, Math.floor(run / 12)));
  for (const sign of [-1, 1]) {
    const prefix = sign > 0 ? "yard.eastBank" : "yard.westBank";
    const count = Math.min(bays, Math.floor(bays * p.services + d.random(prefix)));
    for (let i = 0; i < count; i++) {
      const id = prefix + String(i);
      const width = Math.min(11, run / bays - 0.7);
      const depth = 2 * cabinetBack(first.depth);
      const x = sign * (foot + cabinetShoulder + ((i + 0.5) * run) / bays),
        z = first.z;
      // Alternate low louvred boxes and paired equipment bays. Their
      // silhouette, vent count and colour stem from address, not LOD.
      const n = d.random(id + ".pair") < 0.48 ? 1 : 2;
      const h = 2.6 + 1.8 * d.random(id + ".height");
      d.group(id, "IndustrialHall", [x, 0, z], "yard");
      const opt = { parent: id };
      d.box(id + ".pad", "Foundation", "floor", [x, 0.16, z], [width, 0.32, depth], {
        ...opt,
        solid: true,
      });
      for (let j = 0; j < n; j++) {
        const part = id + ".cabinet" + String(j),
          ax = x + ((j - (n - 1) / 2) * width) / n;
        const w = width / n - 0.8,
          l = depth - 1;
        d.box(part, "CladdingPanel", j ? "panel" : "metal", [ax, h / 2 + 0.32, z], [w, h, l], {
          ...opt,
          solid: true,
        });
        if (d.level === 2) continue;
        d.box(
          part + ".cap",
          "RoofDeck",
          "roof",
          [ax, h + 0.41, z],
          [w + 0.22, 0.18, l + 0.22],
          opt,
        );
        for (const s of [-1, 1]) {
          const face = part + (s < 0 ? ".rear" : ".front"),
            dz = z + (s * l) / 2;
          const centre = h * 0.5 + 0.32;
          d.box(
            face,
            "VentCurb",
            "dark",
            [ax, centre, dz + s * 0.04],
            [w * 0.72, h * 0.64, 0.08],
            opt,
          );
          if (d.level) continue;
          for (let k = 0; k < 6; k++)
            d.box(
              face + ".blade" + String(k),
              "CladdingPanel",
              "panel",
              [ax, centre + (k - 2.5) * h * 0.1, dz + s * 0.135],
              [w * 0.75, 0.12, 0.19],
              { ...opt, rotateX: s * 0.35 },
            );
        }
      }
    }
  }
}
