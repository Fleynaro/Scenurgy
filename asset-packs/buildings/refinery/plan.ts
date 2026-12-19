import type { Refinery } from "./parameters";

export interface RefineryChild {
  readonly id: string;
  readonly role: "process-row" | "yard-rack" | "tank" | "warehouse" | "workshop";
  readonly x: number;
  readonly z: number;
  /** Reserved dimensions including detail setbacks, metres in site axes. */
  readonly width: number;
  readonly depth: number;
  readonly yaw: number;
}

/** @param p - Decoded site programme.
 * @returns Non-overlapping reservations and a driveable frontage, +Z.
 * Reserve access first: loop lane at both edges, central gate street and
 * a transverse lane behind the halls. The two courts can trade sides
 * without flipping a hall entrance or renumbering the process groups.
 * Even the shortest lease has 65 m available after these deductions:
 * 25 m for the hall apron and at least 39 m for the courts. */
export function refineryPlan(p: Refinery) {
  const { width, depth, lane } = p;
  const x = width / 2,
    z = depth / 2;
  const inset = 2.5 + lane,
    open = depth - 2 * inset - lane;
  const front = Math.max(25, open * p.hallShare);
  const rear = open - front;
  const span = x - inset - lane / 2,
    mid = lane / 2 + span / 2;
  const side = p.storageSide === "east" ? 1 : -1;
  const tankX = side * mid,
    towerX = -tankX;
  const south = -z + inset;
  const children: RefineryChild[] = [];
  const frontage = z - inset - front / 2;
  for (const role of ["warehouse", "workshop"] as const)
    children.push({
      id: role,
      role,
      x: role === "warehouse" ? tankX : towerX,
      z: frontage,
      width: span,
      depth: front,
      yaw: 0,
    });
  const pitch = rear / p.processRows;
  for (let row = 0; row < p.processRows; row++)
    children.push({
      id: "row" + String(row),
      role: "process-row",
      x: towerX,
      z: south + (row + 0.5) * pitch,
      width: span,
      depth: pitch - 1,
      yaw: 0,
    });
  // The first edge gallery faces the cross street; a second one backs
  // onto the perimeter loop. Trade actual court depth for these bands.
  // Even a compact lease keeps at least 70% of the rear area for tanks.
  const edgeDepth = Math.min(p.rackWidth + 2.5, rear * 0.15);
  const yardDepth = rear - p.yardRacks * edgeDepth;
  const yardStart = south + (p.yardRacks === 2 ? edgeDepth : 0);
  for (let i = 0; i < p.yardRacks; i++)
    children.push({
      id: "concourse" + String(i),
      role: "yard-rack",
      x: tankX,
      z: south + (i ? edgeDepth / 2 : rear - edgeDepth / 2),
      width: span,
      depth: edgeDepth,
      yaw: 0,
    });
  // One common curb around the tank yard, not a ring per vessel.
  // Half an offset each way is reserved in the pitch *before* placing
  // either row. A one-row yard needs no offset. This keeps the band of
  // storage inside its existing curb, including a dense four-by-four grid.
  const border = 1.5,
    stagger = p.tankRows > 1 ? p.rowStagger : 0,
    tankWidth = (span - 2 * border) / (p.tankColumns + stagger),
    tankDepth = (yardDepth - 2 * border) / p.tankRows;
  for (let row = 0; row < p.tankRows; row++)
    for (let col = 0; col < p.tankColumns; col++)
      children.push({
        id: "tank" + String(row) + "." + String(col),
        role: "tank",
        x:
          tankX +
          (col + 0.5 - p.tankColumns / 2 + side * (row % 2 ? 0.5 : -0.5) * stagger) * tankWidth,
        z: yardStart + border + (row + 0.5) * tankDepth,
        width: tankWidth - 0.75,
        depth: tankDepth - 0.75,
        yaw: 0,
      });
  return {
    width,
    depth,
    gate: { x: 0, z, width: lane },
    bounds: { min: { x: -x, z: -z }, max: { x, z } },
    tankYard: { x: tankX, z: yardStart + yardDepth / 2, width: span, depth: yardDepth },
    crossing: south + rear + lane / 2,
    children,
  };
}
