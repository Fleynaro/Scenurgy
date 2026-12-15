import type { Thermal } from "./parameters";

/** Centred parcel in site-local metres. Width and depth follow site axes,
 * even for side halls that face ±X. Positive yaw turns +Z towards +X. */
export interface ThermalChild {
  readonly id: string;
  readonly role: "powerhouse" | "workshop" | "office" | "stack" | "tower";
  readonly x: number;
  readonly z: number;
  readonly width: number;
  readonly depth: number;
  readonly yaw: number;
}

/** @param p - Admitted physical controls.
 * @returns Deterministic reservations and the public opening, cold and
 * independent of drawing tier, meshes, weather or smoke. Reserve wall
 * relief before fitting the side wings. Vary the rear-bank alignment by
 * half a pitch; the wider bank decides the kerb and neither clips a lane. */
export function thermalPlan(p: Thermal) {
  const children: ThermalChild[] = [];
  const side = p.firstWing === "east" ? 1 : -1;
  // Allow 2 m of projection per flank of every hall, eight in front of
  // the workshop pair for individual aprons. The side wings point inward.
  const hallW = p.hallSpan + 4,
    hallD = p.hallDepth + 6,
    wingW = 26,
    wingD = 25;
  const left = p.wings === 2 || (p.wings === 1 && side < 0) ? wingW + p.lane : 0;
  const right = p.wings === 2 || (p.wings === 1 && side > 0) ? wingW + p.lane : 0;
  // Keep the central aisle on x=0 even with just one annex. Offset the
  // primary hall by at most a quarter span to preserve a gate sightline.
  const centre = Math.sign(left - right) * Math.min(hallW / 4, Math.abs(left - right) / 2);
  const halls = hallW + 2 * Math.max(left - centre, right + centre);
  const pad = p.stackRadius * 2.6 + 3,
    stackPitch = pad + p.lane;
  const step = p.diameter + 6,
    bankPitch = step + p.lane * 0.6;
  const rows = p.doubleRow && p.towers > 1 ? 2 : p.towers ? 1 : 0;
  const columns = Math.ceil(p.towers / Math.max(1, rows));
  const bank = rows
    ? step + (columns - 1 + (rows === 2 && p.towers % 2 === 0 ? 0.5 : 0)) * bankPitch
    : 0;
  const inset = p.lane + 2;
  const width = 2 * inset + Math.max(halls, bank, p.stacks * stackPitch - p.lane);
  const rackDepth = p.racks ? 9 : 3;
  const depth = 2 * inset + Math.max(hallD, wingD) + rackDepth + pad + rows * bankPitch;
  const x = width / 2,
    z = depth / 2,
    front = z - inset;
  children.push({
    id: "main",
    role: "powerhouse",
    x: centre,
    z: front - hallD / 2,
    width: hallW,
    depth: hallD,
    yaw: 0,
  });
  for (let i = 0; i < p.wings; i++) {
    const sign = i === 0 ? side : -side;
    const role = i === 0 ? "workshop" : "office";
    children.push({
      id: role,
      role,
      x: centre + sign * (hallW / 2 + p.lane + wingW / 2),
      z: front - wingD / 2,
      width: wingW,
      depth: wingD,
      yaw: (-sign * Math.PI) / 2,
    });
  }
  const rackZ = front - Math.max(hallD, wingD) - rackDepth / 2;
  const stackZ = rackZ - rackDepth / 2 - pad / 2;
  const span = Math.min(
    width - 2 * inset - pad,
    Math.max(hallW * 0.85, (p.stacks - 1) * stackPitch),
  );
  for (let i = 0; i < p.stacks; i++)
    children.push({
      id: "stack" + String(i),
      role: "stack",
      x: p.stacks === 1 ? 0 : span * (i / (p.stacks - 1) - 0.5),
      z: stackZ,
      width: pad,
      depth: pad,
      yaw: 0,
    });
  for (let i = 0; i < p.towers; i++) {
    const row = i < columns ? 0 : 1;
    const count = row ? p.towers - columns : columns;
    // Odd populations stagger automatically as the shorter row is centred.
    const offset = rows === 2 && p.towers % 2 === 0 ? (row ? 0.25 : -0.25) : 0;
    const bx = ((i % columns) - (count - 1) / 2 + offset) * bankPitch;
    children.push({
      id: "tower" + String(i),
      role: "tower",
      x: bx,
      z: -z + inset + step / 2 + row * bankPitch,
      width: step,
      depth: step,
      yaw: 0,
    });
  }
  return {
    width,
    depth,
    gate: { x: 0, z, width: p.lane },
    bounds: { min: { x: -x, z: -z }, max: { x, z } },
    rackZ,
    children,
  };
}
