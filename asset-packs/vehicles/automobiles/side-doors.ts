import type { MechanismControl } from "@scenurgy/asset-sdk/mechanisms";
import { mix, type Layout } from "./layout";
import type { Car, Pen, V } from "./mesh";

/** @param d - Resolved roof and belt stations.
 * @returns Whether a fixed rear quarter pane fits behind the rear side light. */
export function hasQuarter(d: Layout): boolean {
  return d.survey?.quarter ?? Math.min(d.pillar - d.rearBase, d.pillar - d.roofRear) > 0.72;
}

/** @param d - Resolved glass feet. @param t - Rear-to-front canopy fraction.
 * @returns Exact Z at the belt in metres. The glasshouse is quadratic, not
 * linear: its halfway knot lands on the B post even with a long coupe door. */
export function beltStation(d: Layout, t: number): number {
  const a = 2 * t - 1;
  const shift = d.pillar - (d.frontBase + d.rearBase) / 2;
  return d.rearBase + (d.frontBase - d.rearBase) * t + shift * (1 - a * a);
}

/** Shared stations in the normalized glasshouse drawing. The two rows meet
 * under the B pillar. The roof rail and the post itself stay on the body. */
export const frontPost = (d: Layout) => d.survey?.frontPost ?? 0.93;
export const rearPost = (quarter: boolean, measured = 0.286) => (quarter ? measured : 0.12);

/** @param car - Validated body and side-door count.
 * @returns Physical door bays in panel order, from tail to nose. Interior
 * cards use that same order, not seat count or the current geometry LOD. */
export function doorBays({ p, d }: Car) {
  const front = { front: true, from: d.pillar, to: beltStation(d, frontPost(d)) };
  if (p.doors === "two") return [front];
  return [
    {
      front: false,
      from: beltStation(d, rearPost(hasQuarter(d), d.survey?.rearPost)),
      to: d.pillar,
    },
    front,
  ];
}

/** @param car - Body datums and physical side convention, +Z forward.
 * @param owners - Surfaces actually emitted at this level of detail.
 * @returns One rigid hinge per built leaf. The rear light of a two-door
 * body is fixed. Never sweep a whole side, a shared paint, or a pillar. */
export function sideDoorControls(car: Car, owners: ReadonlySet<string>): MechanismControl[] {
  const controls: MechanismControl[] = [];
  const bays = doorBays(car);
  for (const [i, bay] of [...bays.entries()].reverse()) {
    for (const sign of [-1, 1]) {
      const side = car.isLeft(sign) ? "left" : "right";
      const id = side + (bay.front ? "FrontDoor" : "RearDoor");
      const glazing = "cabin." + side;
      const roots = [
        id,
        glazing + (bay.front ? ".front" : ".rear"),
        "cabin.interior." + side + "Door" + String(i + 1),
      ];
      if (bay.front) roots.push(glazing + ".mirror");
      // A vertical pin just under the outer skin at the leading seam.
      // Rearward offsets have negative Z, so the two outward opening
      // strokes use opposite signs around Y. 63 degrees leaves the
      // door clear of its neighbour without unfolding it past the wing.
      const pivot: V = [
        sign * (car.d.flank(bay.to, 0.55) - 0.012),
        mix(car.d.floor, car.d.belt, 0.55),
        bay.to,
      ];
      controls.push({
        id,
        label: (bay.front ? "Front " : "Rear ") + side + " door",
        initial: 0,
        durationTicks: 42,
        outputs: [...owners]
          .filter((part) => roots.some((root) => part === root || part.startsWith(root + ".")))
          .sort()
          .map((part) => ({ part, kind: "hinge", pivot, axis: [0, 1, 0], radians: -sign * 1.1 })),
      });
    }
  }
  return controls;
}

/** The door sheet is sampled on these same longitudinal rows at each LOD. */
type Sections = (m: Pen) => number[];
/** Exact outer sheet coordinate, including the curved wheel-house hem. */
type Edge = (z: number) => V;
/** Fractions on the painted side are the same as its interior return.
 * The top lip turns inward, so it fans back to one inside corner. */
type Outline = (
  m: Pen,
  z: number,
) => {
  readonly skin: readonly { readonly t: number; readonly point: V }[];
  readonly lip: readonly V[];
};

/** @param car - Resolved body section. @param id - Exterior door owner.
 * @param sign - Side of the car. @param spans - Shared exterior sampling.
 * @param low - Actual bottom edge of the moving sheet.
 * @param outline - LOD-matched contour from the hem to the rolled shoulder.
 * @param mid - Middle station in metres. The 22 mm return meets the outer
 * face of the padded card (39 mm inset minus 17.5 mm half-thickness).
 * Fold the four edges into the liner so the open leaf has real depth,
 * even at Far and with the optional interior detailing disabled. */
export function doorLining(
  car: Car,
  id: string,
  sign: number,
  spans: Sections,
  low: Edge,
  outline: Outline,
  mid: number,
) {
  const { d } = car;
  const x = sign * (d.glassWidth - 0.022);
  const bottom = (z: number): V => [x, low(z)[1], low(z)[2]];
  const top = (z: number): V => [x, d.belt - 0.012, z];
  const rail = (z: number): V => [sign * d.glassWidth, d.belt, z];
  car.add(id + ".liner", "DoorCard", top(mid), ["plastic", "body", "rubber"], (m) => {
    const rows = spans(m);
    for (const [i, a] of rows.entries()) {
      const b = rows[i + 1];
      if (b === undefined) break;
      m.face("plastic", [-sign, 0, 0], bottom(a), top(a), top(b), bottom(b));
      m.face("rubber", [-sign, 1, 0], top(a), rail(a), rail(b), top(b));
      m.face("body", [0, -1, 0], bottom(a), low(a), low(b), bottom(b));
      // Match the actual rolled shoulder, including the arc knots used by
      // the main sheet. A straight shortcut would leave a thin bright slit.
      for (const end of [-1, 1]) {
        if (end < 0 ? i !== 0 : i !== rows.length - 2) continue;
        const z = end < 0 ? a : b;
        const n: V = [0, 0, end];
        const { skin, lip } = outline(m, z);
        const inside = (k: number): V => [
          x,
          mix(bottom(z)[1], top(z)[1], k),
          mix(bottom(z)[2], top(z)[2], k),
        ];
        for (const [j, v] of skin.entries()) {
          const w = skin[j + 1];
          if (w) m.face("body", n, inside(v.t), v.point, w.point, inside(w.t));
        }
        for (const [j, v] of lip.entries()) {
          const w = lip[j + 1];
          if (w) m.face("body", n, top(z), v, w);
        }
      }
    }
  });
}

/** @param car - Resolved body. @param id - Door next to this fixed threshold.
 * @param sign - Exterior side. @param spans - Actual side seams at this LOD.
 * @param low - Door bottom. @param foot - Rocker or arch bottom. @param mid -
 * Datum in metres. Fold the fixed step inward to the recessed seat support.
 * This stock is neither a movable door child nor part of a wheel. */
export function doorSills(
  car: Car,
  id: string,
  sign: number,
  spans: Sections,
  low: Edge,
  foot: Edge,
  mid: number,
) {
  const { d, p } = car;
  const finish = p.livery === "lower" ? "accent" : p.livery === "blackout" ? "black" : "body";
  const inner = (z: number): V => [sign * (d.half - 0.49), low(z)[1] - 0.014, low(z)[2]];
  car.add(id + "Threshold", "RockerPanel", low(mid), [finish, "plastic"], (m) => {
    const rows = spans(m);
    for (const [i, a] of rows.entries()) {
      const b = rows[i + 1];
      if (b === undefined) break;
      m.face(finish, [sign, 0, 0], foot(a), foot(b), low(b), low(a));
      m.face("plastic", [0, 1, 0], low(a), low(b), inner(b), inner(a));
    }
  });
}

/** @param car - Actual seam layout. @param side - Local side prefix.
 * @param rear - First free station ahead of the wheel. @param front - Last
 * free station before the other wheel. @param size - Requested length.
 * @returns The first sheet with enough space for a complete side vent.
 * Do not hang a scoop across a door cut or leave it suspended in an opening. */
export function ventPlacement(car: Car, side: string, rear: number, front: number, size: number) {
  let from = rear;
  const panels = [];
  for (const bay of doorBays(car)) {
    panels.push({ from, to: Math.min(bay.from, front), id: side + "Vent" });
    from = Math.max(bay.from, rear);
    panels.push({
      from,
      to: Math.min(bay.to, front),
      id: side + (bay.front ? "FrontDoor.vent" : "RearDoor.vent"),
    });
    from = Math.max(bay.to, rear);
  }
  panels.push({ from, to: front, id: side + "Vent" });
  const {
    from: z,
    to,
    id,
  } = panels.find(({ from, to }) => to - from >= size + 0.06) ??
  panels.reduce((a, b) => (b.to - b.from > a.to - a.from ? b : a));
  const length = Math.min(size, (to - z) * 0.82);
  const start = z + Math.min(0.046, (to - z - length) / 2);
  return { id, length, start, center: start + length / 2 };
}
